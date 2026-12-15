import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureMapLibreWorker, maplibregl } from '../../../lib/geo/maplibre';
import {
  TerraDraw,
  TerraDrawCircleMode,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  TerraDrawRenderMode,
  TerraDrawSelectMode,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { Feature, FeatureCollection, LineString, Point, Polygon, Position } from 'geojson';
import {
  AlertTriangle,
  Building2,
  Check,
  Circle as CircleIcon,
  Compass,
  Crosshair,
  Eye,
  Layers,
  Loader2,
  MapPin,
  MousePointer2,
  Pentagon,
  Redo2,
  Route,
  Save,
  Square,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type { NearbyPlace } from '../../../types/listing';
import {
  MAP_LIMITS,
  type BasemapStyleId,
  type LatLng,
  type ListingMap,
  type MapFeature,
  type MapGeometry,
  type TravelMode,
} from '../../../types/geo';
import {
  buildCirclePolygon,
  buildExteriorMaskPolygon,
  decodeLatLngPath,
  decodeLineFeature,
  decodePolygonFeature,
  encodeGeoJsonLine,
  encodeGeoJsonPolygonRing,
  encodeLatLngPath,
  geometryAnchor,
  latLngsToPositions,
  positionsToLatLngs,
} from '../../../lib/geo/encoding';
import {
  buildPublicSnapshot,
  buildStraightFallbackRoute,
  createFeatureId,
  estimateDocBytes,
  markRoutesStaleIfMoved,
  validateListingMap,
} from '../../../lib/geo/mapModel';
import {
  estimateDurationS,
  formatDistance,
  haversineDistanceM,
  pathLengthM,
  roundLatLng,
  selectRouteLeg,
} from '../../../lib/geo/measure';
import { computeRoute } from '../../../lib/geo/provider';
import { writeLocalMapDraft } from '../../../lib/geo/mapStore';
import {
  BRAND_MAP_COLORS,
  getCategoryColor,
  resolveBasemapStyleWithFallback,
  shouldStepDownForError,
  stepDownBasemapTier,
  TILE_PROVIDER_LABELS,
} from '../../../lib/geo/style';
import { getGoogleMapsTilesKey } from '../../../lib/geo/config';
import { resetTileCircuitBreakers, type TileProviderTier } from '../../../lib/geo/googleTiles';
import { PublicMapViewer } from '../../map/PublicMapViewer';
import { DiscoverPanel } from './DiscoverPanel';
import { InspectorPanel } from './InspectorPanel';
import { LayersPanel } from './LayersPanel';
import { useMapHistory } from './useMapHistory';

export type StudioTool =
  | 'select'
  | 'pin'
  | 'poi'
  | 'pick-building'
  | 'polygon'
  | 'rectangle'
  | 'line'
  | 'circle'
  | 'label'
  | 'footprint'
  | 'edit-route'
  | 'edit-geometry';

export interface MapStudioProps {
  initialMap: ListingMap;
  listingId?: string;
  propertyTitle: string;
  address?: string;
  cityHint?: string;
  legacyNearby?: NearbyPlace[];
  /** True when the listing already exists in Firestore and supports direct Save Map Now. */
  canSaveDirectly?: boolean;
  onApply: (nextMap: ListingMap) => void;
  onSaveDirectly?: (nextMap: ListingMap) => Promise<void>;
  onClose: () => void;
  onToast: (msg: string, tone?: 'ok' | 'error' | 'info') => void;
}

const SRC_MASK = 'studio-mask';
const SRC_RADIUS = 'studio-radius';
const SRC_FOOTPRINT = 'studio-footprint';
const SRC_ANN_POLY = 'studio-ann-poly';
const SRC_ANN_LINE = 'studio-ann-line';
const SRC_BLDG_HOVER = 'studio-bldg-hover';
const SRC_ROUTE = 'studio-route';
const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

type ActiveEditSession =
  | { kind: 'route'; featureId: string; mode: TravelMode }
  | { kind: 'geometry'; featureId: string }
  | null;

function extractPolygonOuterRing(geom: { type: string; coordinates?: unknown }): Position[] | null {
  if (geom.type === 'Polygon') {
    const coords = geom.coordinates as Position[][];
    return Array.isArray(coords?.[0]) && coords[0].length >= 4 ? coords[0] : null;
  }
  if (geom.type === 'MultiPolygon') {
    const coords = geom.coordinates as Position[][][];
    return Array.isArray(coords?.[0]?.[0]) && coords[0][0].length >= 4 ? coords[0][0] : null;
  }
  return null;
}

/**
 * Full-screen GIS Map Studio for admin editors.
 * Supports:
 * - Placing & dragging the property pin, searching addresses, pasting Google Maps links
 * - Setting the surrounding neighborhood radius & tracing the property plot outline
 * - Discovering real nearby OSM locations & importing legacy nearby places
 * - Clicking any basemap building to capture its exact footprint as a named structure annotation
 * - Drawing custom polygons, rectangles, lines/roads, zones, labels, and POIs via Terra Draw
 * - Enlisting / deselecting items for visitors, reordering, batch route computation,
 *   manual vertex-level pathway editing, travel time overrides, undo/redo, and Visitor Preview
 */
export const MapStudio: React.FC<MapStudioProps> = ({
  initialMap,
  listingId,
  propertyTitle,
  address,
  cityHint,
  legacyNearby,
  canSaveDirectly = false,
  onApply,
  onSaveDirectly,
  onClose,
  onToast,
}) => {
  const history = useMapHistory<ListingMap>(initialMap);
  const draft = history.state;

  const [leftTab, setLeftTab] = useState<'layers' | 'discover'>('layers');
  const [tool, setTool] = useState<StudioTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visitorPreview, setVisitorPreview] = useState(false);
  const [editSession, setEditSession] = useState<ActiveEditSession>(null);
  const [computingRoutes, setComputingRoutes] = useState<{ done: number; total: number } | null>(null);
  const [savingDirect, setSavingDirect] = useState(false);
  const [showIssues, setShowIssues] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const propertyMarkerRef = useRef<maplibregl.Marker | null>(null);
  const poiMarkersRef = useRef<Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>>(new Map());
  const hoveredBuildingRef = useRef<Feature<Polygon> | null>(null);
  const styleReadyRef = useRef(false);
  const fallbackAppliedRef = useRef(false);
  const activeTierRef = useRef<TileProviderTier>('open');
  const lastStepDownAtRef = useRef(0);
  const styleReqIdRef = useRef(0);
  const [activeTier, setActiveTier] = useState<TileProviderTier>('open');
  const [mapReadyTick, setMapReadyTick] = useState(0);

  // Refs for latest state & callbacks inside MapLibre / TerraDraw event listeners
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const editSessionRef = useRef(editSession);
  editSessionRef.current = editSession;
  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;
  const commitDraft = history.commit;

  const selectedFeature = useMemo(
    () => draft.features.find((f) => f.id === selectedId) ?? null,
    [draft.features, selectedId]
  );

  const issues = useMemo(() => validateListingMap(draft), [draft]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const docKb = useMemo(() => Math.round(estimateDocBytes(draft) / 1024), [draft]);

  // Autosave draft locally for crash recovery
  const draftKey = listingId || 'new';
  useEffect(() => {
    const t = setTimeout(() => writeLocalMapDraft(draftKey, draft), 900);
    return () => clearTimeout(t);
  }, [draft, draftKey]);

  /* ── Draft Mutation Helpers ─────────────────────────────────────── */

  const moveCenter = useCallback(
    (nextCenter: LatLng) => {
      history.commit((prev) => markRoutesStaleIfMoved(prev, nextCenter));
      const map = mapRef.current;
      if (map) {
        map.easeTo({ center: [nextCenter.lng, nextCenter.lat], duration: 450 });
      }
    },
    [history]
  );

  const changeRadius = useCallback(
    (radiusM: number, commitStep = true) => {
      const clamped = Math.min(MAP_LIMITS.MAX_RADIUS_M, Math.max(MAP_LIMITS.MIN_RADIUS_M, Math.round(radiusM)));
      if (commitStep) {
        history.commit((prev) => ({ ...prev, radiusM: clamped }));
      } else {
        history.replace((prev) => ({ ...prev, radiusM: clamped }));
      }
    },
    [history]
  );

  const updateFeature = useCallback(
    (featureId: string, patch: Partial<MapFeature>) => {
      history.commit((prev) => ({
        ...prev,
        features: prev.features.map((f) => (f.id === featureId ? { ...f, ...patch } : f)),
      }));
    },
    [history]
  );

  const deleteFeature = useCallback(
    (featureId: string) => {
      history.commit((prev) => ({
        ...prev,
        features: prev.features.filter((f) => f.id !== featureId).map((f, i) => ({ ...f, order: i })),
      }));
      setSelectedId((cur) => (cur === featureId ? null : cur));
    },
    [history]
  );

  const toggleFeatureVisible = useCallback(
    (featureId: string) => {
      history.commit((prev) => ({
        ...prev,
        features: prev.features.map((f) => (f.id === featureId ? { ...f, visible: !f.visible } : f)),
      }));
    },
    [history]
  );

  const bulkVisibility = useCallback(
    (visible: boolean) => {
      history.commit((prev) => ({
        ...prev,
        features: prev.features.map((f) => ({ ...f, visible })),
      }));
      onToast(visible ? 'All items enlisted for visitors.' : 'All items hidden from visitors.', 'info');
    },
    [history, onToast]
  );

  const reorderFeature = useCallback(
    (featureId: string, dir: -1 | 1) => {
      history.commit((prev) => {
        const target = prev.features.find((f) => f.id === featureId);
        if (!target) return prev;
        const sameKindIndices = prev.features
          .map((f, idx) => (f.kind === target.kind ? idx : -1))
          .filter((idx) => idx >= 0);
        const pos = sameKindIndices.findIndex((idx) => prev.features[idx].id === featureId);
        const swapPos = pos + dir;
        if (pos < 0 || swapPos < 0 || swapPos >= sameKindIndices.length) return prev;
        const next = [...prev.features];
        const a = sameKindIndices[pos];
        const b = sameKindIndices[swapPos];
        [next[a], next[b]] = [next[b], next[a]];
        return { ...prev, features: next.map((f, i) => ({ ...f, order: i })) };
      });
    },
    [history]
  );

  const addFeatures = useCallback(
    (added: MapFeature[]) => {
      if (!added.length) return;
      history.commit((prev) => {
        const merged = [...prev.features, ...added].slice(0, MAP_LIMITS.MAX_DRAFT_FEATURES);
        return { ...prev, features: merged.map((f, i) => ({ ...f, order: i })) };
      });
    },
    [history]
  );

  /* ── Routing Computations ──────────────────────────────────────── */

  const computeSingleRoute = useCallback(
    async (featureId: string, mode: TravelMode) => {
      const feat = draftRef.current.features.find((f) => f.id === featureId);
      if (!feat) return;
      const anchor = geometryAnchor(feat.geometry);
      if (!anchor) return;
      try {
        const leg = await computeRoute(draftRef.current.center, anchor, mode);
        if (leg) {
          history.commit((prev) => ({
            ...prev,
            features: prev.features.map((f) =>
              f.id === featureId
                ? {
                    ...f,
                    primaryMode: f.primaryMode || mode,
                    routes: { ...f.routes, [mode]: leg },
                  }
                : f
            ),
          }));
          onToast(`Computed ${mode} pathway (${formatDistance(leg.distanceM)}).`, 'ok');
        } else {
          // Graceful fallback so editor still gets an editable path
          const fallback = buildStraightFallbackRoute(draftRef.current.center, anchor, mode);
          history.commit((prev) => ({
            ...prev,
            features: prev.features.map((f) =>
              f.id === featureId
                ? { ...f, primaryMode: f.primaryMode || mode, routes: { ...f.routes, [mode]: fallback } }
                : f
            ),
          }));
          onToast('Road routing returned no path; created direct line that you can edit manually.', 'info');
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Route calculation failed.', 'error');
      }
    },
    [history, onToast]
  );

  const computeAllModesForFeature = useCallback(
    async (featureId: string) => {
      const feat = draftRef.current.features.find((f) => f.id === featureId);
      if (!feat) return;
      const anchor = geometryAnchor(feat.geometry);
      if (!anchor) return;
      const modes: TravelMode[] = ['walk', 'cycle', 'drive'];
      const results: Partial<Record<TravelMode, NonNullable<MapFeature['routes']>[TravelMode]>> = {};
      for (const m of modes) {
        try {
          const leg = await computeRoute(draftRef.current.center, anchor, m);
          if (leg) results[m] = leg;
        } catch {
          // continue remaining modes
        }
      }
      if (Object.keys(results).length > 0) {
        history.commit((prev) => ({
          ...prev,
          features: prev.features.map((f) =>
            f.id === featureId ? { ...f, routes: { ...f.routes, ...results } } : f
          ),
        }));
        onToast(`Computed ${Object.keys(results).length} travel modes for ${feat.name || 'location'}.`, 'ok');
      } else {
        onToast('Could not compute road routes for this location.', 'error');
      }
    },
    [history, onToast]
  );

  const handleBatchComputeRoutes = useCallback(
    async (onlyStaleOrMissing: boolean) => {
      const targets = draftRef.current.features.filter((f) => {
        if (!f.visible || f.kind !== 'poi') return false;
        if (!onlyStaleOrMissing) return true;
        const leg = selectRouteLeg(f);
        return !leg || leg.provider === 'straight' || leg.stale;
      });
      if (!targets.length) {
        onToast('All enlisted locations already have up-to-date pathways.', 'info');
        return;
      }

      setComputingRoutes({ done: 0, total: targets.length });
      const center = draftRef.current.center;
      const updates = new Map<string, Partial<Record<TravelMode, NonNullable<MapFeature['routes']>[TravelMode]>>>();

      for (let i = 0; i < targets.length; i++) {
        const feat = targets[i];
        const anchor = geometryAnchor(feat.geometry);
        if (anchor) {
          const dist = haversineDistanceM(center, anchor);
          const modesToCompute: TravelMode[] = dist <= 950 ? ['walk', 'drive'] : ['drive', 'cycle'];
          const legs: Partial<Record<TravelMode, NonNullable<MapFeature['routes']>[TravelMode]>> = {};
          for (const m of modesToCompute) {
            try {
              const leg = await computeRoute(center, anchor, m);
              if (leg) legs[m] = leg;
            } catch {
              // skip failed mode
            }
          }
          if (Object.keys(legs).length > 0) {
            updates.set(feat.id, legs);
          }
        }
        setComputingRoutes({ done: i + 1, total: targets.length });
      }

      if (updates.size > 0) {
        history.commit((prev) => ({
          ...prev,
          features: prev.features.map((f) => {
            const add = updates.get(f.id);
            if (!add) return f;
            return {
              ...f,
              primaryMode: f.primaryMode || (add.drive ? 'drive' : 'walk'),
              routes: { ...f.routes, ...add },
            };
          }),
        }));
        onToast(`Computed pathways for ${updates.size} of ${targets.length} enlisted locations.`, 'ok');
      } else {
        onToast('Routing service could not compute paths right now.', 'error');
      }
      setComputingRoutes(null);
    },
    [history, onToast]
  );

  /* ── Build Studio GeoJSON Layers ───────────────────────────────── */

  const radiusFc = useMemo<FeatureCollection<Polygon>>(
    () => ({ type: 'FeatureCollection', features: [buildCirclePolygon(draft.center, draft.radiusM, 80)] }),
    [draft.center, draft.radiusM]
  );

  const maskFc = useMemo<FeatureCollection<Polygon>>(
    () => ({ type: 'FeatureCollection', features: [buildExteriorMaskPolygon(draft.center, draft.radiusM, 80)] }),
    [draft.center, draft.radiusM]
  );

  const footprintFc = useMemo<FeatureCollection<Polygon>>(() => {
    if (!draft.footprint) return EMPTY_FC as FeatureCollection<Polygon>;
    const poly = decodePolygonFeature(draft.footprint, { role: 'footprint' });
    return { type: 'FeatureCollection', features: poly ? [poly] : [] };
  }, [draft.footprint]);

  const { annPolysFc, annLinesFc } = useMemo(() => {
    const polys: Feature<Polygon>[] = [];
    const lines: Feature<LineString>[] = [];
    const editingId = editSession?.kind === 'geometry' ? editSession.featureId : null;

    for (const f of draft.features) {
      if (f.id === editingId) continue; // rendered by Terra Draw while editing vertices
      if (f.kind !== 'annotation') continue;
      const color = getCategoryColor(f.category, f.style?.color);
      const isSelected = f.id === selectedId;
      const opacity = f.visible ? f.style?.fillOpacity ?? 0.24 : 0.1;

      if (f.geometry.type === 'polygon') {
        const poly = decodePolygonFeature(f.geometry.ring, {
          id: f.id,
          color,
          fillOpacity: isSelected ? Math.min(0.45, opacity + 0.12) : opacity,
          strokeWidth: isSelected ? 3.5 : 2,
        });
        if (poly) polys.push(poly);
      } else if (f.geometry.type === 'circle') {
        polys.push(
          buildCirclePolygon(f.geometry.at, f.geometry.radiusM, 48, {
            id: f.id,
            color,
            fillOpacity: isSelected ? 0.34 : opacity,
            strokeWidth: isSelected ? 3.5 : 2,
          })
        );
      } else if (f.geometry.type === 'line') {
        const line = decodeLineFeature(f.geometry.path, {
          id: f.id,
          color,
          strokeWidth: isSelected ? 5 : f.style?.strokeWidth ?? 3.5,
          opacity: f.visible ? 0.95 : 0.45,
        });
        if (line) lines.push(line);
      }
    }
    return {
      annPolysFc: { type: 'FeatureCollection', features: polys } as FeatureCollection<Polygon>,
      annLinesFc: { type: 'FeatureCollection', features: lines } as FeatureCollection<LineString>,
    };
  }, [draft.features, selectedId, editSession]);

  const activeRouteFc = useMemo<FeatureCollection<LineString>>(() => {
    if (!selectedFeature || editSession?.kind === 'route') {
      return EMPTY_FC as FeatureCollection<LineString>;
    }
    const leg = selectRouteLeg(selectedFeature);
    if (!leg) return EMPTY_FC as FeatureCollection<LineString>;
    const pts = decodeLatLngPath(leg.path);
    if (pts.length < 2) return EMPTY_FC as FeatureCollection<LineString>;
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: latLngsToPositions(pts) },
          properties: { color: BRAND_MAP_COLORS.routePrimary },
        },
      ],
    };
  }, [selectedFeature, editSession]);

  /* ── Sync Studio Sources & Layers ──────────────────────────────── */

  const syncStudioLayers = useCallback(
    (map: maplibregl.Map) => {
      if (!styleReadyRef.current) return;

      try {
        const ensure = (id: string, data: FeatureCollection) => {
          const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
          if (src) src.setData(data);
          else map.addSource(id, { type: 'geojson', data });
        };

        ensure(SRC_MASK, maskFc);
        ensure(SRC_RADIUS, radiusFc);
        ensure(SRC_FOOTPRINT, footprintFc);
        ensure(SRC_ANN_POLY, annPolysFc);
        ensure(SRC_ANN_LINE, annLinesFc);
        ensure(SRC_ROUTE, activeRouteFc);
        ensure(SRC_BLDG_HOVER, EMPTY_FC);

        if (!map.getLayer('studio-mask-fill')) {
          map.addLayer({
            id: 'studio-mask-fill',
            type: 'fill',
            source: SRC_MASK,
            paint: { 'fill-color': '#181512', 'fill-opacity': draft.view.basemap === 'satellite' ? 0.34 : 0.14 },
          });
        } else {
          map.setPaintProperty('studio-mask-fill', 'fill-opacity', draft.view.basemap === 'satellite' ? 0.34 : 0.14);
        }
        if (!map.getLayer('studio-radius-line')) {
          map.addLayer({
            id: 'studio-radius-line',
            type: 'line',
            source: SRC_RADIUS,
            paint: { 'line-color': BRAND_MAP_COLORS.radiusStroke, 'line-width': 2, 'line-dasharray': [4, 3] },
          });
        }
        if (!map.getLayer('studio-footprint-fill')) {
          map.addLayer({
            id: 'studio-footprint-fill',
            type: 'fill',
            source: SRC_FOOTPRINT,
            paint: { 'fill-color': BRAND_MAP_COLORS.propertyAccent, 'fill-opacity': 0.3 },
          });
        }
        if (!map.getLayer('studio-footprint-line')) {
          map.addLayer({
            id: 'studio-footprint-line',
            type: 'line',
            source: SRC_FOOTPRINT,
            paint: { 'line-color': BRAND_MAP_COLORS.propertyAccentDark, 'line-width': 2.5 },
          });
        }
        if (!map.getLayer('studio-ann-fill')) {
          map.addLayer({
            id: 'studio-ann-fill',
            type: 'fill',
            source: SRC_ANN_POLY,
            paint: {
              'fill-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.annotationDefault],
              'fill-opacity': ['coalesce', ['get', 'fillOpacity'], 0.22],
            },
          });
        }
        if (!map.getLayer('studio-ann-outline')) {
          map.addLayer({
            id: 'studio-ann-outline',
            type: 'line',
            source: SRC_ANN_POLY,
            paint: {
              'line-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.annotationDefault],
              'line-width': ['coalesce', ['get', 'strokeWidth'], 2],
            },
          });
        }
        if (!map.getLayer('studio-ann-line')) {
          map.addLayer({
            id: 'studio-ann-line',
            type: 'line',
            source: SRC_ANN_LINE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.propertyAccent],
              'line-width': ['coalesce', ['get', 'strokeWidth'], 3.5],
              'line-opacity': ['coalesce', ['get', 'opacity'], 0.95],
            },
          });
        }
        if (!map.getLayer('studio-route-casing')) {
          map.addLayer({
            id: 'studio-route-casing',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 },
          });
        }
        if (!map.getLayer('studio-route-line')) {
          map.addLayer({
            id: 'studio-route-line',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': BRAND_MAP_COLORS.routePrimary, 'line-width': 4.5 },
          });
        }
        if (!map.getLayer('studio-bldg-hover-fill')) {
          map.addLayer({
            id: 'studio-bldg-hover-fill',
            type: 'fill',
            source: SRC_BLDG_HOVER,
            paint: { 'fill-color': '#9A6B3B', 'fill-opacity': 0.42 },
          });
        }
        if (!map.getLayer('studio-bldg-hover-line')) {
          map.addLayer({
            id: 'studio-bldg-hover-line',
            type: 'line',
            source: SRC_BLDG_HOVER,
            paint: { 'line-color': '#593A1C', 'line-width': 2.5 },
          });
        }
      } catch (err) {
        console.warn('MapStudio layer sync deferred:', err);
      }
    },
    [maskFc, radiusFc, footprintFc, annPolysFc, annLinesFc, activeRouteFc, draft.view.basemap]
  );

  const syncLayersRef = useRef(syncStudioLayers);
  syncLayersRef.current = syncStudioLayers;

  /* ── Initialize Terra Draw Helper ──────────────────────────────── */

  const initTerraDraw = useCallback(
    (map: maplibregl.Map) => {
      if (drawRef.current) {
        try {
          drawRef.current.stop();
        } catch {
          // ignore
        }
        drawRef.current = null;
      }

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawRenderMode({ modeName: 'static', styles: {} }),
          new TerraDrawSelectMode({
            flags: {
              polygon: {
                feature: {
                  draggable: true,
                  coordinates: { midpoints: true, draggable: true, deletable: true },
                },
              },
              linestring: {
                feature: {
                  draggable: true,
                  coordinates: { midpoints: true, draggable: true, deletable: true },
                },
              },
              point: {
                feature: { draggable: true },
              },
            },
          }),
          new TerraDrawPolygonMode({
            styles: {
              fillColor: '#2B6CB0',
              fillOpacity: 0.25,
              outlineColor: '#1E4E8C',
              outlineWidth: 2.5,
            },
          }),
          new TerraDrawRectangleMode({
            styles: {
              fillColor: '#9A6B3B',
              fillOpacity: 0.25,
              outlineColor: '#6E4924',
              outlineWidth: 2.5,
            },
          }),
          new TerraDrawLineStringMode({
            styles: {
              lineStringColor: '#9A6B3B',
              lineStringWidth: 4,
            },
          }),
          new TerraDrawCircleMode({
            styles: {
              fillColor: '#2F7A52',
              fillOpacity: 0.22,
              outlineColor: '#2F7A52',
              outlineWidth: 2.5,
            },
          }),
          new TerraDrawPointMode(),
        ],
      });

      draw.start();
      draw.setMode('static');

      draw.on('finish', (finishedId) => {
        const activeTool = toolRef.current;
        if (activeTool === 'edit-route' || activeTool === 'edit-geometry') return;
        const snap = draw.getSnapshotFeature(finishedId);
        if (!snap) return;

        // Extract geometry & remove temporary drawing from Terra Draw
        draw.removeFeatures([finishedId]);
        draw.setMode('static');
        setTool('select');

        if (activeTool === 'footprint') {
          const ring = extractPolygonOuterRing(snap.geometry);
          if (ring) {
            const encoded = encodeGeoJsonPolygonRing(ring);
            if (encoded) {
              commitDraft((prev) => ({ ...prev, footprint: encoded }));
              onToastRef.current('Property plot outline captured.', 'ok');
            }
          }
          return;
        }

        let createdGeom: MapGeometry | null = null;
        let defaultName = 'Annotated Structure';
        let defaultColor = '#2B6CB0';

        if (activeTool === 'line' && snap.geometry.type === 'LineString') {
          const encoded = encodeGeoJsonLine(snap.geometry.coordinates as Position[]);
          if (encoded) {
            createdGeom = { type: 'line', path: encoded };
            defaultName = 'Road / Pathway';
            defaultColor = '#9A6B3B';
          }
        } else if (activeTool === 'circle' && snap.geometry.type === 'Polygon') {
          const ring = extractPolygonOuterRing(snap.geometry);
          if (ring) {
            const pts = positionsToLatLngs(ring);
            if (pts.length >= 4) {
              const open = pts.slice(0, -1);
              const avgLat = open.reduce((s, p) => s + p.lat, 0) / open.length;
              const avgLng = open.reduce((s, p) => s + p.lng, 0) / open.length;
              const c = roundLatLng({ lat: avgLat, lng: avgLng });
              const radiusM = Math.max(15, Math.round(haversineDistanceM(c, open[0])));
              createdGeom = { type: 'circle', at: c, radiusM };
              defaultName = 'Highlighted Zone';
              defaultColor = '#2F7A52';
            }
          }
        } else {
          const ring = extractPolygonOuterRing(snap.geometry);
          if (ring) {
            const encoded = encodeGeoJsonPolygonRing(ring);
            if (encoded) {
              createdGeom = { type: 'polygon', ring: encoded };
              defaultName = activeTool === 'rectangle' ? 'Annotated Building' : 'Annotated Area';
              defaultColor = activeTool === 'rectangle' ? '#9A6B3B' : '#2B6CB0';
            }
          }
        }

        if (createdGeom) {
          const newId = createFeatureId('ann');
          const feat: MapFeature = {
            id: newId,
            kind: 'annotation',
            geometry: createdGeom,
            name: defaultName,
            style: { color: defaultColor, fillOpacity: 0.24, strokeWidth: 2.5 },
            visible: true,
            order: draftRef.current.features.length,
            source: { kind: 'manual' },
          };
          commitDraft((prev) => ({
            ...prev,
            features: [...prev.features, feat],
          }));
          setSelectedId(newId);
          onToastRef.current('Annotation added — customize its name and visibility in the Inspector.', 'ok');
        }
      });

      drawRef.current = draw;
    },
    [commitDraft]
  );

  const initTerraDrawRef = useRef(initTerraDraw);
  initTerraDrawRef.current = initTerraDraw;

  /* ── Mount MapLibre Canvas ONCE (Skipped while Visitor Preview is active) ── */

  useEffect(() => {
    if (visitorPreview || !mapContainerRef.current) return;

    ensureMapLibreWorker();
    styleReadyRef.current = false;
    fallbackAppliedRef.current = false;

    let cancelled = false;
    let map: maplibregl.Map | null = null;
    let styleFallbackTimer: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    const container = mapContainerRef.current;

    const applyStepDown = (targetMap: maplibregl.Map, reason: string) => {
      const now = Date.now();
      if (now - lastStepDownAtRef.current < 1800) return;

      const failedTier = activeTierRef.current;
      if (failedTier === 'open' && fallbackAppliedRef.current) return;
      if (failedTier === 'open') fallbackAppliedRef.current = true;

      lastStepDownAtRef.current = now;
      const next = stepDownBasemapTier(draftRef.current.view.basemap, failedTier, reason);
      activeTierRef.current = next.tier;
      setActiveTier(next.tier);
      styleReadyRef.current = false;
      try {
        drawRef.current?.stop();
      } catch {
        // ignore
      }
      drawRef.current = null;
      try {
        targetMap.setStyle(next.style);
        onToastRef.current(`Switched basemap to ${TILE_PROVIDER_LABELS[next.tier]} (${reason}).`, 'info');
      } catch {
        // ignore
      }
    };

    resolveBasemapStyleWithFallback(draftRef.current.view.basemap)
      .then((resolved) => {
        if (cancelled || !mapContainerRef.current) return;
        activeTierRef.current = resolved.tier;
        setActiveTier(resolved.tier);

        map = new maplibregl.Map({
          container,
          style: resolved.style,
          center: [draftRef.current.center.lng, draftRef.current.center.lat],
          zoom: draftRef.current.view.zoom || 15,
          minZoom: 10,
          maxZoom: 21,
          attributionControl: { compact: true },
        });

        const instance = map;
        mapRef.current = instance;
        instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        instance.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');

        const handleStyleLoad = () => {
          styleReadyRef.current = true;
          syncLayersRef.current(instance);
          initTerraDrawRef.current(instance);
          instance.resize();
          setMapReadyTick((n) => n + 1);
        };

        instance.on('style.load', handleStyleLoad);

        styleFallbackTimer = window.setTimeout(() => {
          if (!styleReadyRef.current) {
            applyStepDown(instance, 'style load timeout');
          }
        }, 8000);

        resizeObserver =
          typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(() => {
                try {
                  instance.resize();
                } catch {
                  // ignore
                }
              })
            : null;
        resizeObserver?.observe(container);

        // Building footprint picker hover handler
        instance.on('mousemove', (e) => {
          if (toolRef.current !== 'pick-building' || !styleReadyRef.current) {
            if (hoveredBuildingRef.current) {
              hoveredBuildingRef.current = null;
              (instance.getSource(SRC_BLDG_HOVER) as maplibregl.GeoJSONSource | undefined)?.setData(EMPTY_FC);
            }
            return;
          }

          const buildingLayerIds = instance
            .getStyle()
            .layers.filter((l) => /building/i.test(l.id) && (l.type === 'fill' || l.type === 'fill-extrusion'))
            .map((l) => l.id);

          if (!buildingLayerIds.length) {
            instance.getCanvas().style.cursor = 'not-allowed';
            return;
          }

          const hits = instance.queryRenderedFeatures(e.point, { layers: buildingLayerIds });
          const first = hits.find((h) => h.geometry.type === 'Polygon' || h.geometry.type === 'MultiPolygon');
          const ring = first ? extractPolygonOuterRing(first.geometry) : null;

          if (ring) {
            instance.getCanvas().style.cursor = 'pointer';
            const polyFeature: Feature<Polygon> = {
              type: 'Feature',
              geometry: { type: 'Polygon', coordinates: [ring] },
              properties: { name: String(first?.properties?.name || '') },
            };
            hoveredBuildingRef.current = polyFeature;
            (instance.getSource(SRC_BLDG_HOVER) as maplibregl.GeoJSONSource | undefined)?.setData({
              type: 'FeatureCollection',
              features: [polyFeature],
            });
          } else {
            instance.getCanvas().style.cursor = 'crosshair';
            hoveredBuildingRef.current = null;
            (instance.getSource(SRC_BLDG_HOVER) as maplibregl.GeoJSONSource | undefined)?.setData(EMPTY_FC);
          }
        });

        // Map click handler for: pin move, add POI, drop Label, pick building, select annotation
        instance.on('click', (e) => {
          const currentTool = toolRef.current;
          const clickedPt = roundLatLng({ lat: e.lngLat.lat, lng: e.lngLat.lng });

          if (currentTool === 'pin') {
            commitDraft((prev) => markRoutesStaleIfMoved(prev, clickedPt));
            setTool('select');
            onToastRef.current('Property pin updated. Drag the pin anytime to fine-tune.', 'ok');
            return;
          }

          if (currentTool === 'poi' || currentTool === 'label') {
            const newId = createFeatureId(currentTool === 'poi' ? 'poi' : 'lbl');
            const feat: MapFeature = {
              id: newId,
              kind: currentTool === 'poi' ? 'poi' : 'annotation',
              geometry: { type: 'point', at: clickedPt },
              name: currentTool === 'poi' ? 'New Nearby Location' : 'Map Label',
              category: currentTool === 'poi' ? 'other' : undefined,
              style: currentTool === 'label' ? { color: '#9A6B3B', labelAlways: true } : undefined,
              visible: true,
              order: draftRef.current.features.length,
              source: { kind: 'manual' },
              primaryMode: haversineDistanceM(draftRef.current.center, clickedPt) <= 750 ? 'walk' : 'drive',
            };
            commitDraft((prev) => ({ ...prev, features: [...prev.features, feat] }));
            setSelectedId(newId);
            setTool('select');
            onToastRef.current(
              currentTool === 'poi'
                ? 'Custom location placed — name it & compute its pathway in the Inspector.'
                : 'Label dropped — customize text in the Inspector.',
              'ok'
            );
            return;
          }

          if (currentTool === 'pick-building') {
            const hasBuildingLayers = instance
              .getStyle()
              .layers.some((l) => /building/i.test(l.id) && (l.type === 'fill' || l.type === 'fill-extrusion'));
            if (!hasBuildingLayers) {
              onToastRef.current('Switch basemap to "Architectural" (vector) to auto-pick building footprints, or trace directly with Polygon (G) / Rectangle (R).', 'info');
              return;
            }
            const hovered = hoveredBuildingRef.current;
            if (!hovered) {
              onToastRef.current('Zoom in and click directly on a building footprint to annotate it.', 'info');
              return;
            }
            const ring = extractPolygonOuterRing(hovered.geometry);
            if (!ring) return;
            const encoded = encodeGeoJsonPolygonRing(ring);
            if (!encoded) return;
            const bName = String(hovered.properties?.name || '').trim() || 'Annotated Building';
            const newId = createFeatureId('bldg');
            const feat: MapFeature = {
              id: newId,
              kind: 'annotation',
              geometry: { type: 'polygon', ring: encoded },
              name: bName,
              style: { color: '#9A6B3B', fillOpacity: 0.3, strokeWidth: 2.5 },
              visible: true,
              order: draftRef.current.features.length,
              source: { kind: 'basemap-building' },
            };
            commitDraft((prev) => ({ ...prev, features: [...prev.features, feat] }));
            setSelectedId(newId);
            setTool('select');
            hoveredBuildingRef.current = null;
            (instance.getSource(SRC_BLDG_HOVER) as maplibregl.GeoJSONSource | undefined)?.setData(EMPTY_FC);
            onToastRef.current(`Captured building "${bName}". Rename or adjust style in the Inspector.`, 'ok');
            return;
          }

          if (currentTool === 'select') {
            const clickableLayers = ['studio-ann-fill', 'studio-ann-line'].filter((id) => Boolean(instance.getLayer(id)));
            if (clickableLayers.length) {
              const hits = instance.queryRenderedFeatures(e.point, { layers: clickableLayers });
              const hitId = hits[0]?.properties?.id;
              if (typeof hitId === 'string') {
                setSelectedId(hitId);
              }
            }
          }
        });

        instance.on('error', (e) => {
          const errEvent = e as { sourceId?: string; error?: { status?: number; url?: string; message?: string } };
          const status = errEvent.error?.status;
          const url = String(errEvent.error?.url || '');
          const msg = String(errEvent.error?.message || '');
          const sourceId = String(errEvent.sourceId || '');
          const tier = activeTierRef.current;

          if (
            shouldStepDownForError({
              activeTier: tier,
              styleReady: styleReadyRef.current,
              sourceId,
              url,
              message: msg,
              status,
            })
          ) {
            applyStepDown(instance, `${TILE_PROVIDER_LABELS[tier]} HTTP ${status || 'error'}`);
          }
        });
      })
      .catch(() => {
        // ignore
      });

    return () => {
      cancelled = true;
      if (styleFallbackTimer !== null) window.clearTimeout(styleFallbackTimer);
      resizeObserver?.disconnect();
      try {
        drawRef.current?.stop();
      } catch {
        // ignore
      }
      drawRef.current = null;
      propertyMarkerRef.current?.remove();
      poiMarkersRef.current.forEach(({ marker }) => marker.remove());
      poiMarkersRef.current.clear();
      map?.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
  }, [visitorPreview, commitDraft]);

  // Switch basemap cleanly when editor selects Streets / Light / Satellite
  const prevBasemapRef = useRef<BasemapStyleId>(draft.view.basemap);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || visitorPreview || prevBasemapRef.current === draft.view.basemap) return;
    prevBasemapRef.current = draft.view.basemap;
    const reqId = ++styleReqIdRef.current;
    styleReadyRef.current = false;
    fallbackAppliedRef.current = false;
    try {
      drawRef.current?.stop();
    } catch {
      // ignore
    }
    drawRef.current = null;

    resolveBasemapStyleWithFallback(draft.view.basemap).then((resolved) => {
      if (reqId !== styleReqIdRef.current || mapRef.current !== map) return;
      activeTierRef.current = resolved.tier;
      setActiveTier(resolved.tier);
      map.setStyle(resolved.style);
    });
  }, [draft.view.basemap, visitorPreview]);

  // Sync GeoJSON sources whenever draft / selection updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || visitorPreview || !styleReadyRef.current) return;
    syncStudioLayers(map);
  }, [syncStudioLayers, visitorPreview, mapReadyTick]);

  // Sync Terra Draw active mode with toolbar selection
  useEffect(() => {
    const draw = drawRef.current;
    const map = mapRef.current;
    if (!map || visitorPreview) return;

    const canvas = map.getCanvas();
    if (tool === 'pin' || tool === 'poi' || tool === 'label' || tool === 'pick-building') {
      canvas.style.cursor = 'crosshair';
    } else if (tool === 'select') {
      canvas.style.cursor = '';
    }

    if (!draw || !draw.enabled) return;
    if (tool === 'edit-route' || tool === 'edit-geometry') {
      return; // handled explicitly by startEditRoute / startEditGeometry
    }

    draw.clear();
    switch (tool) {
      case 'polygon':
      case 'footprint':
        draw.setMode('polygon');
        break;
      case 'rectangle':
        draw.setMode('rectangle');
        break;
      case 'line':
        draw.setMode('linestring');
        break;
      case 'circle':
        draw.setMode('circle');
        break;
      default:
        draw.setMode('static');
        break;
    }
  }, [tool, visitorPreview, mapReadyTick]);

  /* ── Sync Draggable Property Pin & POI Markers ─────────────────── */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || visitorPreview) return;

    propertyMarkerRef.current?.remove();
    const el = document.createElement('div');
    el.className = 'gis-property-beacon cursor-grab active:cursor-grabbing';
    el.title = 'Drag to reposition property pin';
    el.innerHTML = `
      <div class="gis-property-pulse"></div>
      <div class="gis-property-core">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/>
        </svg>
      </div>
      <span class="gis-property-tag">Property Pin (drag)</span>
    `;

    const marker = new maplibregl.Marker({ element: el, anchor: 'center', draggable: true })
      .setLngLat([draft.center.lng, draft.center.lat])
      .addTo(map);

    marker.on('dragend', () => {
      const lngLat = marker.getLngLat();
      const next = roundLatLng({ lat: lngLat.lat, lng: lngLat.lng });
      commitDraft((prev) => markRoutesStaleIfMoved(prev, next));
    });

    propertyMarkerRef.current = marker;
  }, [draft.center.lat, draft.center.lng, visitorPreview, mapReadyTick, commitDraft]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || visitorPreview) return;

    const existing = poiMarkersRef.current;
    const activeIds = new Set<string>();
    const editingId = editSession?.kind === 'geometry' ? editSession.featureId : null;

    for (const f of draft.features) {
      if (f.id === editingId) continue;
      if (f.kind !== 'poi' && f.geometry.type !== 'point') continue;
      const anchor = geometryAnchor(f.geometry);
      if (!anchor) continue;

      activeIds.add(f.id);
      const color = getCategoryColor(f.category, f.style?.color);
      const isSelected = selectedId === f.id;

      const prev = existing.get(f.id);
      if (prev) {
        prev.marker.setLngLat([anchor.lng, anchor.lat]);
        prev.el.dataset.selected = isSelected ? 'true' : 'false';
        prev.el.dataset.hidden = f.visible ? 'false' : 'true';
        prev.el.style.setProperty('--pin-color', color);
        const chip = prev.el.querySelector('.gis-poi-chip');
        if (chip) chip.textContent = (f.name || 'Unnamed').slice(0, 26);
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gis-poi-pin';
      btn.dataset.selected = isSelected ? 'true' : 'false';
      btn.dataset.hidden = f.visible ? 'false' : 'true';
      btn.style.setProperty('--pin-color', color);
      btn.innerHTML = `
        <span class="gis-poi-dot"></span>
        <span class="gis-poi-chip">${(f.name || 'Unnamed').replace(/[<>&"']/g, '').slice(0, 26)}</span>
      `;
      btn.addEventListener('click', (ev) => {
        if (toolRef.current !== 'select') return;
        ev.stopPropagation();
        setSelectedId(f.id);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center', draggable: true })
        .setLngLat([anchor.lng, anchor.lat])
        .addTo(map);

      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        const nextAt = roundLatLng({ lat: ll.lat, lng: ll.lng });
        commitDraft((prev) => ({
          ...prev,
          features: prev.features.map((item) =>
            item.id === f.id && item.geometry.type === 'point'
              ? {
                  ...item,
                  geometry: { type: 'point', at: nextAt },
                  routes: item.routes
                    ? Object.fromEntries(
                        Object.entries(item.routes).map(([m, leg]) => [
                          m,
                          leg ? { ...leg, stale: true } : leg,
                        ])
                      )
                    : undefined,
                }
              : item
          ),
        }));
      });

      existing.set(f.id, { marker, el: btn });
    }

    for (const [id, entry] of existing.entries()) {
      if (!activeIds.has(id)) {
        entry.marker.remove();
        existing.delete(id);
      }
    }
  }, [draft.features, selectedId, editSession, visitorPreview, mapReadyTick, commitDraft]);

  /* ── Manual Route & Shape Vertex Editing via Terra Draw ────────── */

  const startEditRoute = (featureId: string, mode: TravelMode) => {
    const draw = drawRef.current;
    const feat = draft.features.find((f) => f.id === featureId);
    const leg = feat?.routes?.[mode];
    if (!draw || !feat || !leg) return;

    const pts = decodeLatLngPath(leg.path);
    if (pts.length < 2) return;

    draw.clear();
    const res = draw.addFeatures([
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: latLngsToPositions(pts) },
        properties: { mode: 'linestring' },
      },
    ]);
    const addedId = res[0]?.id;
    draw.setMode('select');
    if (addedId !== undefined) {
      draw.selectFeature(addedId);
    }
    setEditSession({ kind: 'route', featureId, mode });
    setTool('edit-route');
    onToast('Drag route vertices or midpoints to adjust the pathway, then click Save Edit.', 'info');
  };

  const startEditGeometry = (featureId: string) => {
    const draw = drawRef.current;
    const feat = draft.features.find((f) => f.id === featureId);
    if (!draw || !feat) return;

    let geoFeat: { type: 'Feature'; geometry: Polygon | LineString | Point; properties: { mode: string } } | null = null;
    if (feat.geometry.type === 'polygon') {
      const poly = decodePolygonFeature(feat.geometry.ring);
      if (poly) geoFeat = { type: 'Feature', geometry: poly.geometry, properties: { mode: 'polygon' } };
    } else if (feat.geometry.type === 'line') {
      const line = decodeLineFeature(feat.geometry.path);
      if (line) geoFeat = { type: 'Feature', geometry: line.geometry, properties: { mode: 'linestring' } };
    } else if (feat.geometry.type === 'point') {
      geoFeat = {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [feat.geometry.at.lng, feat.geometry.at.lat] },
        properties: { mode: 'point' },
      };
    }
    if (!geoFeat) return;

    draw.clear();
    const res = draw.addFeatures([geoFeat as never]);
    const addedId = res[0]?.id;
    draw.setMode('select');
    if (addedId !== undefined) {
      draw.selectFeature(addedId);
    }
    setEditSession({ kind: 'geometry', featureId });
    setTool('edit-geometry');
    onToast('Drag vertices or shape to reshape, then click Save Edit.', 'info');
  };

  const finishActiveEdit = (save: boolean) => {
    const draw = drawRef.current;
    const session = editSessionRef.current;
    if (save && draw && session) {
      const snap = draw.getSnapshot().find((f) => !f.properties?.selectionPoint && !f.properties?.midPoint);
      if (snap) {
        if (session.kind === 'route' && snap.geometry.type === 'LineString') {
          const pts = positionsToLatLngs(snap.geometry.coordinates as Position[]);
          if (pts.length >= 2) {
            const distM = Math.max(10, Math.round(pathLengthM(pts)));
            const encoded = encodeLatLngPath(pts);
            history.commit((prev) => ({
              ...prev,
              features: prev.features.map((f) => {
                if (f.id !== session.featureId) return f;
                const oldLeg = f.routes?.[session.mode];
                return {
                  ...f,
                  routes: {
                    ...f.routes,
                    [session.mode]: {
                      mode: session.mode,
                      distanceM: distM,
                      durationS: estimateDurationS(distM, session.mode),
                      path: encoded,
                      provider: 'manual',
                      computedAt: new Date().toISOString(),
                      ...(oldLeg?.minutesOverride ? { minutesOverride: oldLeg.minutesOverride } : {}),
                    },
                  },
                };
              }),
            }));
            onToast(`Manual pathway saved (${formatDistance(distM)}).`, 'ok');
          }
        } else if (session.kind === 'geometry') {
          let nextGeom: MapGeometry | null = null;
          if (snap.geometry.type === 'Polygon') {
            const ring = extractPolygonOuterRing(snap.geometry);
            const enc = ring ? encodeGeoJsonPolygonRing(ring) : '';
            if (enc) nextGeom = { type: 'polygon', ring: enc };
          } else if (snap.geometry.type === 'LineString') {
            const enc = encodeGeoJsonLine(snap.geometry.coordinates as Position[]);
            if (enc) nextGeom = { type: 'line', path: enc };
          } else if (snap.geometry.type === 'Point') {
            const [lng, lat] = snap.geometry.coordinates as Position;
            nextGeom = { type: 'point', at: roundLatLng({ lat, lng }) };
          }
          if (nextGeom) {
            updateFeature(session.featureId, { geometry: nextGeom });
            onToast('Shape updated.', 'ok');
          }
        }
      }
    }
    draw?.clear();
    draw?.setMode('static');
    setEditSession(null);
    setTool('select');
  };

  /* ── Keyboard Shortcuts ────────────────────────────────────────── */

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (inInput) return;
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
        return;
      }

      if (e.key === 'Escape') {
        if (editSessionRef.current) {
          finishActiveEdit(false);
        } else if (toolRef.current !== 'select') {
          setTool('select');
        } else if (visitorPreview) {
          setVisitorPreview(false);
        }
        return;
      }

      if (inInput || visitorPreview || editSessionRef.current) return;

      switch (e.key.toLowerCase()) {
        case 'v':
          setTool('select');
          break;
        case 'm':
          setTool('pin');
          break;
        case 'p':
          setTool('poi');
          break;
        case 'b':
          setTool('pick-building');
          break;
        case 'g':
          setTool('polygon');
          break;
        case 'r':
          setTool('rectangle');
          break;
        case 'l':
          setTool('line');
          break;
        case 'c':
          setTool('circle');
          break;
        case 't':
          setTool('label');
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, visitorPreview]);

  /* ── Apply / Save Handlers ─────────────────────────────────────── */

  const prepareFinalDraft = (): ListingMap | null => {
    if (errorCount > 0) {
      setShowIssues(true);
      onToast(`Please fix ${errorCount} map validation error${errorCount === 1 ? '' : 's'} first.`, 'error');
      return null;
    }
    const map = mapRef.current;
    const zoom = map ? Math.round(map.getZoom() * 10) / 10 : draft.view.zoom;
    return {
      ...draft,
      view: { ...draft.view, zoom },
      updatedAt: new Date().toISOString(),
    };
  };

  const handleApplyAndClose = () => {
    const final = prepareFinalDraft();
    if (!final) return;
    onApply(final);
    onClose();
  };

  const handleSaveDirect = async () => {
    if (!onSaveDirectly) return;
    const final = prepareFinalDraft();
    if (!final) return;
    setSavingDirect(true);
    try {
      await onSaveDirectly(final);
      onApply(final);
      onToast('GIS map saved & published snapshot updated.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save GIS map.', 'error');
    } finally {
      setSavingDirect(false);
    }
  };

  const TOOLBAR_ITEMS: { id: StudioTool; label: string; keyHint: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'select', label: 'Select', keyHint: 'V', icon: MousePointer2 },
    { id: 'pin', label: 'Property Pin', keyHint: 'M', icon: Crosshair },
    { id: 'poi', label: 'Add Location', keyHint: 'P', icon: MapPin },
    { id: 'pick-building', label: 'Pick Building', keyHint: 'B', icon: Building2 },
    { id: 'polygon', label: 'Polygon', keyHint: 'G', icon: Pentagon },
    { id: 'rectangle', label: 'Rectangle', keyHint: 'R', icon: Square },
    { id: 'line', label: 'Road / Line', keyHint: 'L', icon: Route },
    { id: 'circle', label: 'Zone Circle', keyHint: 'C', icon: CircleIcon },
    { id: 'label', label: 'Label', keyHint: 'T', icon: Type },
  ];

  const previewSnapshot = useMemo(() => buildPublicSnapshot(draft), [draft]);

  return (
    <div
      className="fixed inset-0 z-[160] bg-[#FAF6EE] flex flex-col text-[#181512]"
      role="dialog"
      aria-modal="true"
      aria-label="GIS Map Studio"
    >
      {/* ── Top Studio Header & Drawing Toolbar ─────────────────── */}
      <header className="bg-white border-b border-[#181512]/12 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Brand & Undo/Redo */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-2 pr-2 border-r border-[#181512]/10">
            <span className="w-8 h-8 rounded-xl bg-[#9A6B3B] text-white flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#181512] truncate max-w-[160px] sm:max-w-[220px]">
                Map Studio · {propertyTitle || 'Property'}
              </div>
              <div className="text-[10px] font-mono text-[#786F63] flex items-center gap-1.5">
                <span>
                  {previewSnapshot.features.length} enlisted · {docKb} KB · {TILE_PROVIDER_LABELS[activeTier]}
                </span>
                {activeTier !== 'google' && draft.view.basemap !== 'light' && Boolean(getGoogleMapsTilesKey()) && (
                  <button
                    type="button"
                    onClick={() => {
                      resetTileCircuitBreakers();
                      const map = mapRef.current;
                      if (!map) return;
                      const reqId = ++styleReqIdRef.current;
                      styleReadyRef.current = false;
                      fallbackAppliedRef.current = false;
                      try {
                        drawRef.current?.stop();
                      } catch {
                        // ignore
                      }
                      drawRef.current = null;
                      resolveBasemapStyleWithFallback(draft.view.basemap).then((resolved) => {
                        if (reqId !== styleReqIdRef.current || mapRef.current !== map) return;
                        activeTierRef.current = resolved.tier;
                        setActiveTier(resolved.tier);
                        map.setStyle(resolved.style);
                      });
                    }}
                    className="underline text-[#9A6B3B] hover:text-[#593A1C] cursor-pointer"
                    title="Clear 15-min fallback cooldown and retry Google Map Tiles API"
                  >
                    Retry Google
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!history.canUndo}
              onClick={history.undo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-lg border border-[#181512]/12 bg-white hover:bg-[#FAF6EE] disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!history.canRedo}
              onClick={history.redo}
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 rounded-lg border border-[#181512]/12 bg-white hover:bg-[#FAF6EE] disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: GIS Authoring Tools */}
        {!visitorPreview && !editSession && (
          <div className="flex items-center gap-1 overflow-x-auto py-0.5 no-scrollbar">
            {TOOLBAR_ITEMS.map(({ id, label, keyHint, icon: Icon }) => {
              const active = tool === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  title={`${label} (${keyHint})`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#181512] border-[#181512] text-white shadow-xs'
                      : 'bg-white border-[#181512]/12 text-[#3D362E] hover:border-[#9A6B3B]/50 hover:bg-[#FAF6EE]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#E5D2B3]' : 'text-[#9A6B3B]'}`} />
                  <span className="hidden xl:inline">{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Right: Preview, Validation, Save & Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          {(errorCount > 0 || warningCount > 0) && (
            <button
              type="button"
              onClick={() => setShowIssues((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono inline-flex items-center gap-1 border cursor-pointer ${
                errorCount > 0
                  ? 'bg-red-50 border-red-500/30 text-red-700'
                  : 'bg-amber-50 border-amber-500/30 text-amber-800'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {errorCount > 0 ? `${errorCount} err` : `${warningCount} warn`}
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(editSession)}
            onClick={() => setVisitorPreview((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 ${
              visitorPreview
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'bg-white border-[#181512]/15 text-[#181512] hover:border-[#9A6B3B]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {visitorPreview ? 'Back to Editor' : 'Visitor Preview'}
          </button>

          {canSaveDirectly && onSaveDirectly && (
            <button
              type="button"
              disabled={savingDirect || Boolean(editSession)}
              onClick={handleSaveDirect}
              className="px-3 py-1.5 rounded-lg bg-[#9A6B3B] text-white text-xs font-medium hover:bg-[#855B30] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {savingDirect ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Now
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(editSession)}
            onClick={handleApplyAndClose}
            className="px-3 py-1.5 rounded-lg bg-[#181512] text-white text-xs font-medium hover:bg-[#2E2822] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Apply &amp; Close
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#181512]/12 bg-white text-[#5C5346] hover:text-[#181512] cursor-pointer"
            title="Discard session & close"
            aria-label="Close Map Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Validation Drawer if open */}
      {showIssues && issues.length > 0 && (
        <div className="bg-white border-b border-[#181512]/12 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <ul className="space-y-1">
            {issues.map((issue, idx) => (
              <li
                key={idx}
                className={`flex items-center gap-2 ${issue.severity === 'error' ? 'text-red-700' : 'text-amber-800'}`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{issue.message}</span>
                {issue.featureId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(issue.featureId!);
                      setShowIssues(false);
                    }}
                    className="underline font-medium cursor-pointer"
                  >
                    Inspect
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setShowIssues(false)} className="text-[#786F63] hover:text-[#181512] cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ── Main Studio Workspace ───────────────────────────────── */}
      {visitorPreview ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#FAF6EE]">
          <div className="max-w-6xl mx-auto space-y-3">
            <div className="rounded-xl border border-emerald-700/25 bg-emerald-500/[0.07] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
              <span>
                <strong>Visitor Preview:</strong> Showing ONLY the {previewSnapshot.features.length} enlisted item{previewSnapshot.features.length === 1 ? '' : 's'} with camera locked inside the {formatDistance(previewSnapshot.radiusM)} radius. Hidden drafts and internal notes are completely excluded.
              </span>
              <button
                type="button"
                onClick={() => setVisitorPreview(false)}
                className="font-mono text-[11px] uppercase tracking-wider underline cursor-pointer"
              >
                Exit Preview
              </button>
            </div>
            <PublicMapViewer
              mapData={previewSnapshot}
              propertyTitle={propertyTitle || 'Property'}
              address={address}
              previewMode
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_1fr] xl:grid-cols-[340px_1fr_320px]">
          {/* Left Panel: Layers & Discover */}
          <aside className="bg-white border-r border-[#181512]/10 flex flex-col min-h-0 max-h-[38vh] lg:max-h-none overflow-hidden">
            <div className="grid grid-cols-2 border-b border-[#181512]/10 bg-[#FAF6EE]/80 shrink-0">
              <button
                type="button"
                onClick={() => setLeftTab('layers')}
                className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 cursor-pointer transition-colors ${
                  leftTab === 'layers'
                    ? 'border-[#9A6B3B] text-[#181512] bg-white'
                    : 'border-transparent text-[#6E6559] hover:text-[#181512]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#9A6B3B]" />
                Layers &amp; Setup
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('discover')}
                className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 cursor-pointer transition-colors ${
                  leftTab === 'discover'
                    ? 'border-[#9A6B3B] text-[#181512] bg-white'
                    : 'border-transparent text-[#6E6559] hover:text-[#181512]'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#9A6B3B]" />
                Discover Nearby
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {leftTab === 'layers' ? (
                <LayersPanel
                  map={draft}
                  selectedId={selectedId}
                  computingRoutes={computingRoutes}
                  onSelectFeature={(id) => {
                    setSelectedId(id);
                    const f = draft.features.find((x) => x.id === id);
                    const anchor = f ? geometryAnchor(f.geometry) : null;
                    if (anchor && mapRef.current) {
                      mapRef.current.easeTo({ center: [anchor.lng, anchor.lat], duration: 400 });
                    }
                  }}
                  onMoveCenter={moveCenter}
                  onChangeRadius={changeRadius}
                  onChangeBasemap={(basemap) => history.commit((prev) => ({ ...prev, view: { ...prev.view, basemap } }))}
                  onToggleAllowSatellite={(allowSatelliteToggle) =>
                    history.commit((prev) => ({ ...prev, view: { ...prev.view, allowSatelliteToggle } }))
                  }
                  onStartPinMode={() => {
                    setTool('pin');
                    onToast('Click anywhere on the map to move the property pin.', 'info');
                  }}
                  onStartFootprintMode={() => {
                    setTool('footprint');
                    onToast('Click corners around the property plot to trace its outline (double-click to finish).', 'info');
                  }}
                  onClearFootprint={() => {
                    history.commit((prev) => {
                      const next = { ...prev };
                      delete next.footprint;
                      return next;
                    });
                    onToast('Property plot outline cleared.', 'info');
                  }}
                  onToggleFeatureVisible={toggleFeatureVisible}
                  onBulkVisibility={bulkVisibility}
                  onReorderFeature={reorderFeature}
                  onDeleteFeature={deleteFeature}
                  onBatchComputeRoutes={handleBatchComputeRoutes}
                  onToast={onToast}
                />
              ) : (
                <DiscoverPanel
                  center={draft.center}
                  radiusM={draft.radiusM}
                  existingFeatures={draft.features}
                  legacyNearby={legacyNearby}
                  cityHint={cityHint}
                  onAddFeatures={addFeatures}
                  onToast={onToast}
                />
              )}
            </div>
          </aside>

          {/* Center Map Canvas */}
          <div className="relative min-h-[360px] h-full bg-[#EAE3D7]">
            <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

            {activeTier === 'google' && (
              <div
                className="pointer-events-none absolute left-2.5 bottom-10 z-10 px-2 py-0.5 rounded bg-white/88 backdrop-blur-xs border border-[#181512]/10 text-[10px] font-semibold tracking-tight text-[#3C4043] shadow-xs select-none"
                aria-label="Powered by Google Maps"
              >
                Google
              </div>
            )}

            {/* Contextual Tool Instruction Pill */}
            {tool !== 'select' && !editSession && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#181512]/92 text-[#FAF6EE] px-4 py-2 rounded-full shadow-lg flex items-center gap-3 text-xs">
                <span>
                  {tool === 'pin' && 'Click anywhere on the map to place the property pin'}
                  {tool === 'poi' && 'Click the map to drop a custom nearby location'}
                  {tool === 'label' && 'Click the map to place a standalone text label'}
                  {tool === 'pick-building' && 'Hover & click any building footprint on the map to annotate it'}
                  {tool === 'polygon' && 'Click points to trace a structure or area (click first point to close)'}
                  {tool === 'rectangle' && 'Click and drag to draw a rectangular building or plot'}
                  {tool === 'line' && 'Click along the road/pathway to draw a line (click last point to finish)'}
                  {tool === 'circle' && 'Click center and drag outward to draw a circular zone'}
                  {tool === 'footprint' && 'Trace the property plot boundary polygon (click first point to finish)'}
                </span>
                <button
                  type="button"
                  onClick={() => setTool('select')}
                  className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10.5px] font-mono uppercase cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Active Vertex Edit Banner */}
            {editSession && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-emerald-900 text-white px-4 py-2 rounded-full shadow-lg flex items-center gap-3 text-xs">
                <span>
                  {editSession.kind === 'route'
                    ? 'Editing pathway vertices — drag nodes or midpoints to customize route'
                    : 'Editing shape — drag vertices or move shape'}
                </span>
                <button
                  type="button"
                  onClick={() => finishActiveEdit(true)}
                  className="px-2.5 py-1 rounded-full bg-white text-emerald-950 font-semibold text-[11px] hover:bg-emerald-50 cursor-pointer"
                >
                  Save Edit
                </button>
                <button
                  type="button"
                  onClick={() => finishActiveEdit(false)}
                  className="px-2 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Right Panel: Feature Inspector (always mounted on xl, overlay drawer on <xl when selected) */}
          {selectedFeature ? (
            <aside className="border-l border-[#181512]/10 bg-white min-h-0 overflow-hidden xl:static fixed right-0 top-[53px] bottom-0 w-[320px] max-w-[92vw] z-30 shadow-2xl xl:shadow-none">
              <InspectorPanel
                feature={selectedFeature}
                center={draft.center}
                onUpdate={(patch) => updateFeature(selectedFeature.id, patch)}
                onComputeRoute={(mode) => computeSingleRoute(selectedFeature.id, mode)}
                onComputeAllModes={() => computeAllModesForFeature(selectedFeature.id)}
                onStartEditRoute={(mode) => startEditRoute(selectedFeature.id, mode)}
                onDeleteRoute={(mode) => {
                  const nextRoutes = { ...selectedFeature.routes };
                  delete nextRoutes[mode];
                  updateFeature(selectedFeature.id, {
                    routes: Object.keys(nextRoutes).length ? nextRoutes : undefined,
                  });
                }}
                onStartEditGeometry={() => startEditGeometry(selectedFeature.id)}
                onDuplicate={() => {
                  const copyId = createFeatureId('feat');
                  const copy: MapFeature = {
                    ...structuredClone(selectedFeature),
                    id: copyId,
                    name: `${selectedFeature.name} (Copy)`.slice(0, 120),
                    order: draft.features.length,
                  };
                  addFeatures([copy]);
                  setSelectedId(copyId);
                }}
                onDelete={() => deleteFeature(selectedFeature.id)}
                onClose={() => setSelectedId(null)}
              />
            </aside>
          ) : (
            <aside className="hidden xl:flex flex-col items-center justify-center p-6 bg-white border-l border-[#181512]/10 text-center text-[#6E6559]">
              <MapPin className="w-8 h-8 text-[#9A6B3B]/45 mb-3" />
              <p className="text-sm font-medium text-[#181512]">No item selected</p>
              <p className="text-xs mt-1.5 leading-relaxed max-w-[230px]">
                Click any pin, structure, or list row to inspect its name, visibility, styling, and precomputed pathways.
              </p>
              <div className="mt-5 w-full rounded-xl bg-[#FAF6EE] border border-[#181512]/[0.08] p-3 text-left text-[11px] space-y-1">
                <div className="font-mono uppercase tracking-wider text-[10px] text-[#855B30] mb-1">Quick Shortcuts</div>
                <div><kbd className="font-mono bg-white px-1 rounded border border-[#181512]/15">P</kbd> Add custom location</div>
                <div><kbd className="font-mono bg-white px-1 rounded border border-[#181512]/15">B</kbd> Click basemap building</div>
                <div><kbd className="font-mono bg-white px-1 rounded border border-[#181512]/15">G</kbd> Draw structure polygon</div>
                <div><kbd className="font-mono bg-white px-1 rounded border border-[#181512]/15">L</kbd> Draw road / pathway</div>
                <div><kbd className="font-mono bg-white px-1 rounded border border-[#181512]/15">Ctrl+Z</kbd> Undo change</div>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
};

export default MapStudio;
