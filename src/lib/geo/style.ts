import type React from 'react';
import {
  Building,
  Building2,
  Bus,
  Fuel,
  GraduationCap,
  HeartPulse,
  Landmark,
  MapPin,
  MoonStar,
  Pill,
  Shield,
  ShoppingBag,
  TrainFront,
  Trees,
  Utensils,
} from 'lucide-react';
import type { StyleSpecification } from 'maplibre-gl';
import type { BasemapStyleId, PoiCategory } from '../../types/geo';
import { POI_CATEGORIES } from '../../types/geo';
import { getGoogleMapsTilesKey, getMapTilerKey } from './config';
import {
  clearGoogleTileSessionCache,
  getGoogleTileSession,
  isTierBlocked,
  tripTierCircuitBreaker,
  type GoogleMapKind,
  type TileProviderTier,
} from './googleTiles';

/* ------------------------------------------------------------------
   MAP STYLING, BASEMAP PROVIDER DEFINITIONS & CATEGORY VISUALS
   Harmonized with Jonopod's Architectural Light Atelier palette:
   - Bronze accent: #9A6B3B / #855B30
   - Charcoal ink:  #181512
   - Vellum ground: #FAF6EE / #F6F2EA
------------------------------------------------------------------- */

export const BRAND_MAP_COLORS = {
  propertyAccent: '#9A6B3B',
  propertyAccentDark: '#6E4924',
  propertyHalo: '#C89B62',
  ink: '#181512',
  vellum: '#FAF6EE',
  routePrimary: '#855B30',
  routeCasing: '#FFFFFF',
  routeHighlight: '#D4A56A',
  radiusStroke: '#9A6B3B',
  radiusMask: '#181512',
  annotationDefault: '#2B6CB0',
} as const;

export const POI_ICONS: Record<PoiCategory, React.FC<{ className?: string }>> = {
  school: GraduationCap,
  university: GraduationCap,
  hospital: HeartPulse,
  pharmacy: Pill,
  mosque: MoonStar,
  market: ShoppingBag,
  park: Trees,
  transit: Bus,
  'bus-stop': Bus,
  rail: TrainFront,
  bank: Landmark,
  restaurant: Utensils,
  fuel: Fuel,
  police: Shield,
  govt: Building,
  other: MapPin,
};

export function getCategoryIcon(category?: PoiCategory): React.FC<{ className?: string }> {
  return (category && POI_ICONS[category]) || MapPin;
}

export function getCategoryColor(category?: PoiCategory, customColor?: string): string {
  if (customColor && /^#[0-9a-fA-F]{3,8}$/.test(customColor.trim())) {
    return customColor.trim();
  }
  return (category && POI_CATEGORIES[category]?.color) || POI_CATEGORIES.other.color;
}

/**
 * Satellite hybrid style combining Esri World Imagery (high-res aerial tiles
 * over Bangladesh, keyless with attribution) + Esri World Transportation &
 * World Boundaries and Places transparent overlays, plus OpenFreeMap glyphs
 * so route distance badges and custom annotation labels render cleanly over
 * satellite imagery too.
 */
export function buildEsriSatelliteStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Jonopod Satellite Hybrid',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'esri-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
      },
      'esri-roads': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri',
      },
      'esri-places': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri',
      },
    },
    layers: [
      {
        id: 'esri-imagery-layer',
        type: 'raster',
        source: 'esri-imagery',
        minzoom: 0,
        maxzoom: 22,
      },
      {
        id: 'esri-roads-layer',
        type: 'raster',
        source: 'esri-roads',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-opacity': 0.78,
        },
      },
      {
        id: 'esri-places-layer',
        type: 'raster',
        source: 'esri-places',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-opacity': 0.92,
        },
      },
    ],
  };
}

/** Reliable keyless Esri World Street Map fallback if vector tiles fail to load. */
export function buildOsmRasterFallbackStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Esri Street Fallback',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'esri-streets': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Tiles © Esri — Sources: Esri, HERE, Garmin, OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'esri-streets-layer',
        type: 'raster',
        source: 'esri-streets',
        minzoom: 0,
        maxzoom: 22,
      },
    ],
  };
}

/**
 * Build a MapLibre raster StyleSpecification backed by Google Map Tiles API 2D tiles.
 * Google returns 512x512 Retina tiles (`scaleFactor2x` + `highDpi: true`); setting
 * `tileSize: 256` tells MapLibre to render all 512 pixels into 256 CSS px for
 * razor-sharp 2x HiDPI imagery while conserving tile quota up to zoom 20.
 */
export function buildGoogle2DTileStyle(
  kind: GoogleMapKind,
  sessionToken: string,
  apiKey: string
): StyleSpecification {
  const sourceId = kind === 'satellite' ? 'google-satellite-hybrid' : 'google-roadmap';
  return {
    version: 8,
    name: kind === 'satellite' ? 'Google Satellite Hybrid' : 'Google Roadmap',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      [sourceId]: {
        type: 'raster',
        tiles: [
          `https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(sessionToken)}&key=${encodeURIComponent(apiKey)}`,
        ],
        tileSize: 256,
        maxzoom: 20,
        attribution: 'Map data © Google',
      },
    },
    layers: [
      {
        id: `${sourceId}-layer`,
        type: 'raster',
        source: sourceId,
        minzoom: 0,
        maxzoom: 22,
      },
    ],
  };
}

/** Resolve synchronous non-Google basemap style for a specific fallback tier (`maptiler` or `open`). */
export function resolveFallbackBasemapStyle(
  basemap: BasemapStyleId,
  tier: 'maptiler' | 'open'
): string | StyleSpecification {
  if (tier === 'maptiler') {
    const maptilerKey = getMapTilerKey();
    if (maptilerKey && !isTierBlocked('maptiler')) {
      switch (basemap) {
        case 'satellite':
          return `https://api.maptiler.com/maps/hybrid/style.json?key=${encodeURIComponent(maptilerKey)}`;
        case 'light':
          return `https://api.maptiler.com/maps/dataviz-light/style.json?key=${encodeURIComponent(maptilerKey)}`;
        case 'streets':
        default:
          return `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(maptilerKey)}`;
      }
    }
  }

  switch (basemap) {
    case 'satellite':
      return buildEsriSatelliteStyle();
    case 'light':
      return 'https://tiles.openfreemap.org/styles/positron';
    case 'streets':
    default:
      return 'https://tiles.openfreemap.org/styles/liberty';
  }
}

/** Synchronous style resolver (MapTiler → OpenFreeMap/Esri). Used for non-async fallback paths. */
export function resolveBasemapStyle(basemap: BasemapStyleId): string | StyleSpecification {
  if (getMapTilerKey() && !isTierBlocked('maptiler')) {
    return resolveFallbackBasemapStyle(basemap, 'maptiler');
  }
  return resolveFallbackBasemapStyle(basemap, 'open');
}

export interface ResolvedBasemap {
  style: string | StyleSpecification;
  tier: TileProviderTier;
}

/**
 * 3-Tier Async Basemap Resolver:
 * - Option A (`google`): Google Map Tiles API for `streets` (Roadmap) & `satellite` (Satellite Hybrid).
 *   (`light` / Architectural stays vector so Map Studio's Pick Building always has vector building footprints.)
 * - Option B (`maptiler`): Automatic fallback when Google is unconfigured, over quota, or fails.
 * - Option C (`open`): Keyless OpenFreeMap (streets/light) & Esri World Imagery (satellite).
 */
export async function resolveBasemapStyleWithFallback(
  basemap: BasemapStyleId
): Promise<ResolvedBasemap> {
  // Option A: Google Map Tiles API for Satellite & Streets
  if (basemap !== 'light') {
    const googleKey = getGoogleMapsTilesKey();
    if (googleKey && !isTierBlocked('google')) {
      const kind: GoogleMapKind = basemap === 'satellite' ? 'satellite' : 'roadmap';
      const session = await getGoogleTileSession(kind);
      if (session) {
        return {
          style: buildGoogle2DTileStyle(kind, session.session, googleKey),
          tier: 'google',
        };
      }
    }
  }

  // Option B: MapTiler fallback
  if (getMapTilerKey() && !isTierBlocked('maptiler')) {
    return {
      style: resolveFallbackBasemapStyle(basemap, 'maptiler'),
      tier: 'maptiler',
    };
  }

  // Option C: OpenFreeMap / Esri keyless fallback
  return {
    style: resolveFallbackBasemapStyle(basemap, 'open'),
    tier: 'open',
  };
}

/**
 * Given a runtime failure on `failedTier`, trip its circuit breaker and
 * return the next lower fallback tier's style (`google` → `maptiler` → `open` → Esri raster).
 */
export function stepDownBasemapTier(
  basemap: BasemapStyleId,
  failedTier: TileProviderTier,
  reason: string
): ResolvedBasemap {
  if (failedTier === 'google') {
    clearGoogleTileSessionCache();
    tripTierCircuitBreaker('google', reason);
    if (getMapTilerKey() && !isTierBlocked('maptiler')) {
      return {
        style: resolveFallbackBasemapStyle(basemap, 'maptiler'),
        tier: 'maptiler',
      };
    }
    return {
      style: resolveFallbackBasemapStyle(basemap, 'open'),
      tier: 'open',
    };
  }

  if (failedTier === 'maptiler') {
    tripTierCircuitBreaker('maptiler', reason);
    return {
      style: resolveFallbackBasemapStyle(basemap, 'open'),
      tier: 'open',
    };
  }

  return {
    style: basemap === 'satellite' ? buildEsriSatelliteStyle() : buildOsmRasterFallbackStyle(),
    tier: 'open',
  };
}

export const TILE_PROVIDER_LABELS: Record<TileProviderTier, string> = {
  google: 'Google Maps',
  maptiler: 'MapTiler',
  open: 'OpenFreeMap / Esri',
};

/**
 * Determine whether a MapLibre `error` event genuinely belongs to `activeTier`
 * and warrants stepping down to the next fallback provider.
 * Critically ignores stale/in-flight errors from a previous provider (e.g.,
 * leftover `tile.googleapis.com` 429 responses arriving right after we already
 * switched to MapTiler) so a burst of parallel tile errors never double-steps.
 */
export function shouldStepDownForError(params: {
  activeTier: TileProviderTier;
  styleReady: boolean;
  sourceId?: string;
  url?: string;
  message?: string;
  status?: number;
}): boolean {
  const { activeTier, styleReady, sourceId = '', url = '', message = '', status } = params;
  const combined = `${url} ${message}`;
  const isFromGoogle = sourceId.startsWith('google-') || /tile\.googleapis\.com/i.test(combined);
  const isFromMaptiler = /api\.maptiler\.com|maptiler/i.test(combined);

  if (activeTier === 'google') {
    if (isFromMaptiler) return false;
    return (
      isFromGoogle ||
      status === 429 ||
      status === 403 ||
      status === 401 ||
      status === 400 ||
      (typeof status === 'number' && status >= 500) ||
      (!styleReady && /quota|forbidden|429|403|Failed to fetch/i.test(combined))
    );
  }

  if (activeTier === 'maptiler') {
    // Never let a leftover in-flight Google 429/403 falsely trip MapTiler!
    if (isFromGoogle) return false;
    const isAuthOrQuota = status === 401 || status === 402 || status === 403 || status === 429;
    if (isFromMaptiler && (isAuthOrQuota || (typeof status === 'number' && status >= 500))) {
      return true;
    }
    return !styleReady && (isAuthOrQuota || /style|tile|fetch|network|404|Failed/i.test(message));
  }

  // activeTier === 'open'
  if (isFromGoogle || isFromMaptiler) return false;
  return !styleReady && /style|tile|fetch|network|404|403|Failed/i.test(message);
}

export const BASEMAP_OPTIONS: { id: BasemapStyleId; label: string }[] = [
  { id: 'streets', label: 'Streets' },
  { id: 'light', label: 'Architectural' },
  { id: 'satellite', label: 'Satellite' },
];

export const ANNOTATION_COLOR_SWATCHES = [
  { label: 'Bronze', value: '#9A6B3B' },
  { label: 'Blueprint', value: '#2B6CB0' },
  { label: 'Park Green', value: '#2F7A52' },
  { label: 'Crimson', value: '#C53030' },
  { label: 'Plum', value: '#7B4B94' },
  { label: 'Teal', value: '#0F766E' },
  { label: 'Slate', value: '#475569' },
  { label: 'Amber', value: '#B45309' },
] as const;

export { Building2 };
