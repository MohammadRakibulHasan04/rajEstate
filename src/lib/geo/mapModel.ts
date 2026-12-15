import type { Listing, NearbyPlace } from '../../types/listing';
import {
  DEFAULT_MAP_CENTER,
  MAP_LIMITS,
  POI_CATEGORIES,
  type BasemapStyleId,
  type FeatureKind,
  type FeatureSourceKind,
  type LatLng,
  type ListingMap,
  type MapFeature,
  type MapGeometry,
  type PoiCategory,
  type PublicListingMap,
  type PublicMapFeature,
  type RouteLeg,
  type RouteProvider,
  type TravelMode,
} from '../../types/geo';
import { isSectionSyncedWithProject } from '../sections';
import { decodeLatLngPath, encodeLatLngPath, geometryAnchor } from './encoding';
import {
  defaultZoomForRadius,
  estimateDurationS,
  haversineDistanceM,
  isValidLatLng,
  roundLatLng,
  routeEffectiveMinutes,
  selectRouteLeg,
} from './measure';

/* ------------------------------------------------------------------
   GIS MAP MODEL: NORMALIZATION, PUBLIC SNAPSHOT, DERIVATION & VALIDATION
   Pure functions shared across the editor, visitor viewer, store, and tests.
------------------------------------------------------------------- */

const VALID_BASEMAPS = new Set<BasemapStyleId>(['streets', 'light', 'satellite']);
const VALID_MODES = new Set<TravelMode>(['walk', 'drive', 'cycle']);
const VALID_PROVIDERS = new Set<RouteProvider>(['ors', 'osrm', 'manual', 'google', 'straight']);
const VALID_SOURCES = new Set<FeatureSourceKind>(['manual', 'osm', 'google', 'basemap-building', 'legacy-import']);
const VALID_CATEGORIES = new Set<string>(Object.keys(POI_CATEGORIES));

export function createFeatureId(prefix = 'feat'): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultListingMap(
  center: LatLng = DEFAULT_MAP_CENTER,
  uid = 'admin',
  opts?: { radiusM?: number; basemap?: BasemapStyleId }
): ListingMap {
  const safeCenter = isValidLatLng(center) ? roundLatLng(center) : DEFAULT_MAP_CENTER;
  const radiusM = clampRadius(opts?.radiusM ?? MAP_LIMITS.DEFAULT_RADIUS_M);
  return {
    schemaVersion: 1,
    enabled: true,
    center: safeCenter,
    radiusM,
    view: {
      zoom: defaultZoomForRadius(radiusM),
      bearing: 0,
      pitch: 0,
      basemap: opts?.basemap && VALID_BASEMAPS.has(opts.basemap) ? opts.basemap : 'streets',
      allowSatelliteToggle: true,
    },
    features: [],
    updatedAt: new Date().toISOString(),
    updatedBy: uid || 'admin',
  };
}

export function clampRadius(radiusM: unknown): number {
  const n = typeof radiusM === 'number' && Number.isFinite(radiusM) ? Math.round(radiusM) : MAP_LIMITS.DEFAULT_RADIUS_M;
  return Math.min(MAP_LIMITS.MAX_RADIUS_M, Math.max(MAP_LIMITS.MIN_RADIUS_M, n));
}

function cleanStr(v: unknown, maxLen: number): string {
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
}

function cleanOptStr(v: unknown, maxLen: number): string | undefined {
  const s = cleanStr(v, maxLen);
  return s ? s : undefined;
}

function normalizeGeometry(raw: unknown): MapGeometry | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  switch (g.type) {
    case 'point': {
      if (!isValidLatLng(g.at)) return null;
      return { type: 'point', at: roundLatLng(g.at) };
    }
    case 'circle': {
      if (!isValidLatLng(g.at)) return null;
      const r = typeof g.radiusM === 'number' && Number.isFinite(g.radiusM) ? Math.min(5000, Math.max(5, Math.round(g.radiusM))) : 30;
      return { type: 'circle', at: roundLatLng(g.at), radiusM: r };
    }
    case 'line': {
      const path = typeof g.path === 'string' ? g.path.trim() : '';
      if (!path || decodeLatLngPath(path).length < 2) return null;
      return { type: 'line', path };
    }
    case 'polygon': {
      const ring = typeof g.ring === 'string' ? g.ring.trim() : '';
      if (!ring || decodeLatLngPath(ring).length < 4) return null;
      return { type: 'polygon', ring };
    }
    default:
      return null;
  }
}

function normalizeRouteLeg(raw: unknown, mode: TravelMode): RouteLeg | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const path = typeof r.path === 'string' ? r.path.trim() : '';
  if (!path || decodeLatLngPath(path).length < 2) return null;
  const distanceM = typeof r.distanceM === 'number' && Number.isFinite(r.distanceM) && r.distanceM >= 0 ? Math.round(r.distanceM) : 0;
  const durationS =
    typeof r.durationS === 'number' && Number.isFinite(r.durationS) && r.durationS > 0
      ? Math.round(r.durationS)
      : estimateDurationS(distanceM, mode);
  const provider: RouteProvider =
    typeof r.provider === 'string' && VALID_PROVIDERS.has(r.provider as RouteProvider)
      ? (r.provider as RouteProvider)
      : 'osrm';
  const minutesOverride =
    typeof r.minutesOverride === 'number' && Number.isFinite(r.minutesOverride) && r.minutesOverride >= 1
      ? Math.min(180, Math.round(r.minutesOverride))
      : undefined;

  return {
    mode,
    distanceM,
    durationS,
    path,
    provider,
    computedAt: cleanStr(r.computedAt, 40) || new Date().toISOString(),
    ...(minutesOverride !== undefined ? { minutesOverride } : {}),
    ...(r.stale === true ? { stale: true } : {}),
  };
}

function normalizeFeature(raw: unknown, index: number): MapFeature | null {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as Record<string, unknown>;
  const geometry = normalizeGeometry(f.geometry);
  if (!geometry) return null;

  const id = cleanStr(f.id, 80) || createFeatureId('feat');
  const kind: FeatureKind = f.kind === 'annotation' ? 'annotation' : 'poi';
  const name = cleanStr(f.name, 120);
  const nameBn = cleanOptStr(f.nameBn, 120);
  const category =
    typeof f.category === 'string' && VALID_CATEGORIES.has(f.category)
      ? (f.category as PoiCategory)
      : kind === 'poi'
        ? 'other'
        : undefined;
  const description = cleanOptStr(f.description, 300);
  const note = cleanOptStr(f.note, 500);

  let style: MapFeature['style'] | undefined;
  if (f.style && typeof f.style === 'object') {
    const st = f.style as Record<string, unknown>;
    const color = cleanOptStr(st.color, 24);
    const fillOpacity =
      typeof st.fillOpacity === 'number' && Number.isFinite(st.fillOpacity)
        ? Math.min(1, Math.max(0, st.fillOpacity))
        : undefined;
    const strokeWidth =
      typeof st.strokeWidth === 'number' && Number.isFinite(st.strokeWidth)
        ? Math.min(10, Math.max(1, st.strokeWidth))
        : undefined;
    const nextStyle: NonNullable<MapFeature['style']> = {
      ...(color ? { color } : {}),
      ...(fillOpacity !== undefined ? { fillOpacity } : {}),
      ...(strokeWidth !== undefined ? { strokeWidth } : {}),
      ...(st.dashed === true ? { dashed: true } : {}),
      ...(st.labelAlways === true ? { labelAlways: true } : {}),
    };
    if (Object.keys(nextStyle).length > 0) style = nextStyle;
  }

  const rawSource = f.source && typeof f.source === 'object' ? (f.source as Record<string, unknown>) : {};
  const sourceKind: FeatureSourceKind =
    typeof rawSource.kind === 'string' && VALID_SOURCES.has(rawSource.kind as FeatureSourceKind)
      ? (rawSource.kind as FeatureSourceKind)
      : 'manual';
  const sourceRef = cleanOptStr(rawSource.ref, 120);

  let routes: Partial<Record<TravelMode, RouteLeg>> | undefined;
  if (f.routes && typeof f.routes === 'object') {
    const rObj = f.routes as Record<string, unknown>;
    const parsed: Partial<Record<TravelMode, RouteLeg>> = {};
    for (const mode of ['walk', 'drive', 'cycle'] as TravelMode[]) {
      const leg = normalizeRouteLeg(rObj[mode], mode);
      if (leg) parsed[mode] = leg;
    }
    if (Object.keys(parsed).length > 0) routes = parsed;
  }

  const primaryMode: TravelMode | undefined =
    typeof f.primaryMode === 'string' && VALID_MODES.has(f.primaryMode as TravelMode)
      ? (f.primaryMode as TravelMode)
      : undefined;

  return {
    id,
    kind,
    geometry,
    name,
    ...(nameBn ? { nameBn } : {}),
    ...(category ? { category } : {}),
    ...(description ? { description } : {}),
    ...(note ? { note } : {}),
    ...(style ? { style } : {}),
    visible: f.visible !== false,
    order: typeof f.order === 'number' && Number.isFinite(f.order) ? Math.round(f.order) : index,
    source: {
      kind: sourceKind,
      ...(sourceRef ? { ref: sourceRef } : {}),
    },
    ...(routes ? { routes } : {}),
    ...(primaryMode ? { primaryMode } : {}),
  };
}

/** Defensively normalize untrusted Firestore or localStorage map data. */
export function normalizeListingMap(raw: unknown, fallbackCenter: LatLng = DEFAULT_MAP_CENTER): ListingMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const center = isValidLatLng(d.center) ? roundLatLng(d.center) : isValidLatLng(fallbackCenter) ? roundLatLng(fallbackCenter) : DEFAULT_MAP_CENTER;
  const radiusM = clampRadius(d.radiusM);

  const rawView = d.view && typeof d.view === 'object' ? (d.view as Record<string, unknown>) : {};
  const zoom =
    typeof rawView.zoom === 'number' && Number.isFinite(rawView.zoom)
      ? Math.min(20, Math.max(10, rawView.zoom))
      : defaultZoomForRadius(radiusM);
  const basemap: BasemapStyleId =
    typeof rawView.basemap === 'string' && VALID_BASEMAPS.has(rawView.basemap as BasemapStyleId)
      ? (rawView.basemap as BasemapStyleId)
      : 'streets';

  const footprint =
    typeof d.footprint === 'string' && decodeLatLngPath(d.footprint.trim()).length >= 4
      ? d.footprint.trim()
      : undefined;

  const rawFeatures = Array.isArray(d.features) ? d.features : [];
  const seenIds = new Set<string>();
  const features: MapFeature[] = [];
  for (let i = 0; i < rawFeatures.length && features.length < MAP_LIMITS.MAX_DRAFT_FEATURES; i++) {
    const feat = normalizeFeature(rawFeatures[i], i);
    if (!feat) continue;
    let id = feat.id;
    while (seenIds.has(id)) id = createFeatureId('feat');
    seenIds.add(id);
    features.push({ ...feat, id });
  }
  features.sort((a, b) => a.order - b.order);

  return {
    schemaVersion: 1,
    enabled: d.enabled !== false,
    center,
    ...(footprint ? { footprint } : {}),
    radiusM,
    view: {
      zoom,
      bearing: typeof rawView.bearing === 'number' && Number.isFinite(rawView.bearing) ? rawView.bearing : 0,
      pitch: typeof rawView.pitch === 'number' && Number.isFinite(rawView.pitch) ? Math.min(60, Math.max(0, rawView.pitch)) : 0,
      basemap,
      allowSatelliteToggle: rawView.allowSatelliteToggle !== false,
    },
    features,
    updatedAt: cleanStr(d.updatedAt, 40) || new Date().toISOString(),
    updatedBy: cleanStr(d.updatedBy, 128) || 'admin',
  };
}

/**
 * Produce the sanitized public snapshot written to `publicMaps/{listingId}`.
 * Guarantees:
 * - ONLY `visible === true` features with non-empty names are included
 * - Internal editor `note` fields are ALWAYS stripped
 * - Capped at `MAP_LIMITS.MAX_PUBLIC_FEATURES`
 */
export function buildPublicSnapshot(draft: ListingMap): PublicListingMap {
  const visibleFeatures: PublicMapFeature[] = draft.features
    .filter((f) => f.visible && (f.name.trim().length > 0 || (f.nameBn && f.nameBn.trim().length > 0)))
    .sort((a, b) => a.order - b.order)
    .slice(0, MAP_LIMITS.MAX_PUBLIC_FEATURES)
    .map((f, idx) => {
      const { note: _stripNote, ...rest } = f;
      return {
        ...rest,
        visible: true,
        order: idx,
      };
    });

  return {
    schemaVersion: 1,
    enabled: draft.enabled,
    center: roundLatLng(draft.center),
    ...(draft.footprint ? { footprint: draft.footprint } : {}),
    radiusM: clampRadius(draft.radiusM),
    view: {
      zoom: draft.view.zoom,
      bearing: 0,
      pitch: 0,
      basemap: draft.view.basemap,
      allowSatelliteToggle: draft.view.allowSatelliteToggle !== false,
    },
    features: visibleFeatures,
    updatedAt: draft.updatedAt || new Date().toISOString(),
    updatedBy: draft.updatedBy || 'admin',
  };
}

/** Straight-line distance in meters from property center to a feature's anchor. */
export function featureDistanceFromCenterM(feature: Pick<MapFeature, 'geometry'>, center: LatLng): number {
  const anchor = geometryAnchor(feature.geometry);
  if (!anchor) return 0;
  return Math.round(haversineDistanceM(center, anchor));
}

/**
 * Build a clean straight-line fallback RouteLeg when an editor hasn't computed
 * a road route yet (or wants instant display for a nearby landmark).
 */
export function buildStraightFallbackRoute(
  center: LatLng,
  dest: LatLng,
  mode: TravelMode = 'walk'
): RouteLeg {
  const distanceM = Math.max(10, Math.round(haversineDistanceM(center, dest)));
  return {
    mode,
    distanceM,
    durationS: estimateDurationS(distanceM, mode),
    path: encodeLatLngPath([center, dest]),
    provider: 'straight',
    computedAt: new Date().toISOString(),
  };
}

/**
 * Derive the legacy `Listing.nearby` array from visible POIs in the GIS map.
 * Keeps SEO SSR, llms-full.txt, completeness score, and rollback 100% synced.
 */
export function deriveNearbyFromMap(map: ListingMap | PublicListingMap): NearbyPlace[] {
  const visiblePois = map.features
    .filter((f) => f.visible && f.kind === 'poi' && f.name.trim())
    .sort((a, b) => a.order - b.order)
    .slice(0, 20);

  return visiblePois.map((poi) => {
    const meta = poi.category ? POI_CATEGORIES[poi.category] : POI_CATEGORIES.other;
    const leg = selectRouteLeg(poi);
    let minutes: number;
    let mode: 'walk' | 'drive';

    if (leg) {
      minutes = routeEffectiveMinutes(leg);
      mode = leg.mode === 'walk' ? 'walk' : 'drive';
    } else {
      const dist = featureDistanceFromCenterM(poi, map.center);
      const inferredMode: TravelMode = dist <= 800 ? 'walk' : 'drive';
      minutes = Math.max(1, Math.round(estimateDurationS(dist * 1.25, inferredMode) / 60));
      mode = inferredMode === 'walk' ? 'walk' : 'drive';
    }

    return {
      name: poi.name.trim(),
      type: meta?.nearbyType ?? 'other',
      minutes: Math.min(120, Math.max(1, minutes)),
      mode,
    };
  });
}

/**
 * When the editor moves the property pin significantly (>15 m), mark auto-computed
 * routes as `stale` so the editor gets a clear prompt to recalculate them.
 */
export function markRoutesStaleIfMoved(map: ListingMap, nextCenter: LatLng): ListingMap {
  const movedM = haversineDistanceM(map.center, nextCenter);
  const rounded = roundLatLng(nextCenter);
  if (movedM < MAP_LIMITS.STALE_MOVE_THRESHOLD_M) {
    return { ...map, center: rounded };
  }

  return {
    ...map,
    center: rounded,
    features: map.features.map((f) => {
      if (!f.routes) return f;
      const updatedRoutes: Partial<Record<TravelMode, RouteLeg>> = {};
      for (const [k, leg] of Object.entries(f.routes) as [TravelMode, RouteLeg | undefined][]) {
        if (!leg) continue;
        updatedRoutes[k] = leg.provider === 'manual' ? leg : { ...leg, stale: true };
      }
      return { ...f, routes: updatedRoutes };
    }),
  };
}

/** Estimate serialized JSON size in bytes (for Firestore 1 MiB safety check). */
export function estimateDocBytes(obj: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(obj)).length;
  } catch {
    return JSON.stringify(obj).length;
  }
}

export interface MapValidationIssue {
  severity: 'error' | 'warning';
  message: string;
  featureId?: string;
}

/** Validate a ListingMap draft before saving. */
export function validateListingMap(map: ListingMap): MapValidationIssue[] {
  const issues: MapValidationIssue[] = [];

  if (!isValidLatLng(map.center)) {
    issues.push({ severity: 'error', message: 'Property coordinates are invalid.' });
  }
  if (map.radiusM < MAP_LIMITS.MIN_RADIUS_M || map.radiusM > MAP_LIMITS.MAX_RADIUS_M) {
    issues.push({
      severity: 'error',
      message: `Radius must be between ${MAP_LIMITS.MIN_RADIUS_M}m and ${MAP_LIMITS.MAX_RADIUS_M}m.`,
    });
  }
  if (map.features.length > MAP_LIMITS.MAX_DRAFT_FEATURES) {
    issues.push({
      severity: 'error',
      message: `Too many features (${map.features.length}). Maximum is ${MAP_LIMITS.MAX_DRAFT_FEATURES}.`,
    });
  }

  const visible = map.features.filter((f) => f.visible);
  if (visible.length > MAP_LIMITS.MAX_PUBLIC_FEATURES) {
    issues.push({
      severity: 'error',
      message: `Too many enlisted (visible) items (${visible.length}). Maximum shown to visitors is ${MAP_LIMITS.MAX_PUBLIC_FEATURES}.`,
    });
  }

  for (const f of visible) {
    if (!f.name.trim() && !f.nameBn?.trim()) {
      issues.push({
        severity: 'error',
        message: 'An enlisted location or annotation is missing a name.',
        featureId: f.id,
      });
    }
    const dist = featureDistanceFromCenterM(f, map.center);
    if (dist > map.radiusM * 1.15) {
      issues.push({
        severity: 'warning',
        message: `"${f.name || 'Untitled'}" is outside the ${map.radiusM} m radius (${dist} m away).`,
        featureId: f.id,
      });
    }
  }

  const staleCount = visible.filter(
    (f) => f.routes && Object.values(f.routes).some((r) => r?.stale)
  ).length;
  if (staleCount > 0) {
    issues.push({
      severity: 'warning',
      message: `${staleCount} enlisted location${staleCount === 1 ? '' : 's'} have outdated routes after moving the property pin.`,
    });
  }

  const bytes = estimateDocBytes(map);
  if (bytes > 950_000) {
    issues.push({
      severity: 'error',
      message: `Map document is too large (${Math.round(bytes / 1024)} KB). Reduce routes or features below 950 KB.`,
    });
  } else if (bytes > MAP_LIMITS.APPROX_DOC_WARN_BYTES) {
    issues.push({
      severity: 'warning',
      message: `Map document is getting large (${Math.round(bytes / 1024)} KB / 1,024 KB limit).`,
    });
  }

  return issues;
}

/**
 * Determine which listing document ID owns the GIS map for a given listing.
 * Linked single units with `syncWithProject: true` on the `location` section
 * automatically read their parent project's map.
 */
export function resolveMapListingId(listing: Listing): string {
  if (listing.kind === 'single' && listing.parent?.id && isSectionSyncedWithProject(listing, 'location')) {
    return listing.parent.id;
  }
  return listing.id;
}
