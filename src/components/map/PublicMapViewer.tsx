import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureMapLibreWorker, maplibregl } from '../../lib/geo/maplibre';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  LocateFixed,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Route,
  Satellite,
} from 'lucide-react';
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import {
  POI_CATEGORIES,
  type BasemapStyleId,
  type PoiCategory,
  type PublicListingMap,
  type PublicMapFeature,
  type RouteLeg,
  type TravelMode,
} from '../../types/geo';
import {
  buildCirclePolygon,
  buildExteriorMaskPolygon,
  decodeLatLngPath,
  decodeLineFeature,
  decodePolygonFeature,
  geometryAnchor,
  geometryPoints,
  latLngsToPositions,
} from '../../lib/geo/encoding';
import { featureDistanceFromCenterM } from '../../lib/geo/mapModel';
import {
  boundsForRadius,
  formatDistance,
  formatDurationMinutes,
  routeEffectiveMinutes,
  selectRouteLeg,
} from '../../lib/geo/measure';
import {
  BRAND_MAP_COLORS,
  getCategoryColor,
  resolveBasemapStyleWithFallback,
  shouldStepDownForError,
  stepDownBasemapTier,
} from '../../lib/geo/style';
import type { TileProviderTier } from '../../lib/geo/googleTiles';
import { PoiList } from './PoiList';
import { RouteCard } from './RouteCard';

export interface PublicMapViewerProps {
  mapData: PublicListingMap;
  propertyTitle: string;
  address?: string;
  /** Optional preview badge shown inside admin Map Studio Visitor Preview. */
  previewMode?: boolean;
  /** Called if WebGL is unsupported or MapLibre crashes so the parent can fall back cleanly. */
  onFallback?: () => void;
}

const SRC_RADIUS = 'gis-src-radius';
const SRC_MASK = 'gis-src-mask';
const SRC_FOOTPRINT = 'gis-src-footprint';
const SRC_ANN_POLY = 'gis-src-ann-poly';
const SRC_ANN_LINE = 'gis-src-ann-line';
const SRC_ANN_LABEL = 'gis-src-ann-label';
const SRC_ROUTE = 'gis-src-route';
const SRC_ROUTE_MID = 'gis-src-route-mid';

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

function isWebGlSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * Production read-only visitor GIS map viewer.
 * - Limited visitor access: bounded camera, no editing controls, only
 *   enlisted (public) locations and annotations exist in memory.
 * - Clicking any location or structure draws the exact precomputed pathway
 *   (or direct sightline), displays road distance & duration, and supports
 *   instant walk / rickshaw / drive switching.
 */
export const PublicMapViewer: React.FC<PublicMapViewerProps> = ({
  mapData,
  propertyTitle,
  address,
  previewMode = false,
  onFallback,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const propertyMarkerRef = useRef<maplibregl.Marker | null>(null);
  const poiMarkersRef = useRef<Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>>(new Map());
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const styleReadyRef = useRef(false);
  const initialFitDoneRef = useRef(false);
  const fallbackStyleAppliedRef = useRef(false);
  const activeTierRef = useRef<TileProviderTier>('open');
  const lastStepDownAtRef = useRef(0);
  const styleReqIdRef = useRef(0);
  const dashAnimRef = useRef<number | null>(null);
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  const [basemap, setBasemap] = useState<BasemapStyleId>(mapData.view.basemap || 'streets');
  const basemapRef = useRef<BasemapStyleId>(basemap);
  basemapRef.current = basemap;
  const [activeTier, setActiveTier] = useState<TileProviderTier>('open');
  const [activeCategory, setActiveCategory] = useState<PoiCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [preferredMode, setPreferredMode] = useState<TravelMode | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    setBasemap(mapData.view.basemap || 'streets');
  }, [mapData.view.basemap]);

  // Category chips computed strictly from enlisted POIs
  const categoryCounts = useMemo(() => {
    const counts = new Map<PoiCategory, number>();
    for (const f of mapData.features) {
      if (f.kind !== 'poi') continue;
      const cat = f.category || 'other';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return counts;
  }, [mapData.features]);

  const filteredFeatures = useMemo(() => {
    if (activeCategory === 'all') return mapData.features;
    return mapData.features.filter((f) => {
      if (f.kind === 'poi') {
        return (f.category || 'other') === activeCategory;
      }
      return !f.category || f.category === activeCategory;
    });
  }, [mapData.features, activeCategory]);

  const selectedFeature: PublicMapFeature | null = useMemo(
    () => mapData.features.find((f) => f.id === selectedId) ?? null,
    [mapData.features, selectedId]
  );

  const activeLeg: RouteLeg | null = useMemo(() => {
    if (!selectedFeature) return null;
    return selectRouteLeg(selectedFeature, preferredMode ?? undefined);
  }, [selectedFeature, preferredMode]);

  const activeMode: TravelMode = activeLeg?.mode ?? selectedFeature?.primaryMode ?? 'drive';

  // Announce selection changes to screen readers
  useEffect(() => {
    if (!selectedFeature) {
      setLiveAnnouncement('');
      return;
    }
    if (activeLeg) {
      setLiveAnnouncement(
        `Pathway to ${selectedFeature.name}: ${formatDistance(activeLeg.distanceM)}, ${formatDurationMinutes(routeEffectiveMinutes(activeLeg))}.`
      );
    } else {
      const dist = featureDistanceFromCenterM(selectedFeature, mapData.center);
      setLiveAnnouncement(`${selectedFeature.name}: ${formatDistance(dist)} from property.`);
    }
  }, [selectedFeature, activeLeg, mapData.center]);

  /* ── Build GeoJSON data for static & dynamic layers ────────────── */

  const radiusFc = useMemo<FeatureCollection<Polygon>>(
    () => ({
      type: 'FeatureCollection',
      features: [buildCirclePolygon(mapData.center, mapData.radiusM, 80)],
    }),
    [mapData.center, mapData.radiusM]
  );

  const maskFc = useMemo<FeatureCollection<Polygon>>(
    () => ({
      type: 'FeatureCollection',
      features: [buildExteriorMaskPolygon(mapData.center, mapData.radiusM, 80)],
    }),
    [mapData.center, mapData.radiusM]
  );

  const footprintFc = useMemo<FeatureCollection<Polygon>>(() => {
    if (!mapData.footprint) return EMPTY_FC as FeatureCollection<Polygon>;
    const poly = decodePolygonFeature(mapData.footprint, { role: 'footprint' });
    return { type: 'FeatureCollection', features: poly ? [poly] : [] };
  }, [mapData.footprint]);

  const { annPolysFc, annLinesFc, annLabelsFc } = useMemo(() => {
    const polys: Feature<Polygon>[] = [];
    const lines: Feature<LineString>[] = [];
    const labels: Feature<Point>[] = [];

    for (const f of filteredFeatures) {
      if (f.kind !== 'annotation') continue;
      const color = getCategoryColor(f.category, f.style?.color);
      const isSelected = f.id === selectedId;
      const isHovered = f.id === hoveredId;

      if (f.geometry.type === 'polygon') {
        const poly = decodePolygonFeature(f.geometry.ring, {
          id: f.id,
          name: f.name,
          color,
          fillOpacity: isSelected ? Math.min(0.45, (f.style?.fillOpacity ?? 0.22) + 0.14) : f.style?.fillOpacity ?? 0.2,
          strokeWidth: isSelected ? 3.5 : isHovered ? 2.8 : f.style?.strokeWidth ?? 2,
        });
        if (poly) polys.push(poly);
      } else if (f.geometry.type === 'circle') {
        const poly = buildCirclePolygon(f.geometry.at, f.geometry.radiusM, 48, {
          id: f.id,
          name: f.name,
          color,
          fillOpacity: isSelected ? 0.34 : f.style?.fillOpacity ?? 0.18,
          strokeWidth: isSelected ? 3.2 : f.style?.strokeWidth ?? 2,
        });
        polys.push(poly);
      } else if (f.geometry.type === 'line') {
        const line = decodeLineFeature(f.geometry.path, {
          id: f.id,
          name: f.name,
          color,
          strokeWidth: isSelected ? 5.5 : isHovered ? 4.5 : f.style?.strokeWidth ?? 3.5,
        });
        if (line) lines.push(line);
      }

      if (f.geometry.type !== 'point' && f.name.trim()) {
        const anchor = geometryAnchor(f.geometry);
        if (anchor) {
          labels.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [anchor.lng, anchor.lat] },
            properties: { id: f.id, name: f.name, color },
          });
        }
      }
    }

    return {
      annPolysFc: { type: 'FeatureCollection', features: polys } as FeatureCollection<Polygon>,
      annLinesFc: { type: 'FeatureCollection', features: lines } as FeatureCollection<LineString>,
      annLabelsFc: { type: 'FeatureCollection', features: labels } as FeatureCollection<Point>,
    };
  }, [filteredFeatures, selectedId, hoveredId]);

  const { routeFc, routeMidFc, routeCoords } = useMemo(() => {
    if (!selectedFeature) {
      return {
        routeFc: EMPTY_FC as FeatureCollection<LineString>,
        routeMidFc: EMPTY_FC as FeatureCollection<Point>,
        routeCoords: [] as { lat: number; lng: number }[],
      };
    }

    const accent = getCategoryColor(selectedFeature.category, selectedFeature.style?.color);
    let pts: { lat: number; lng: number }[] = [];
    let isRoad = false;
    let badgeText = '';

    if (activeLeg) {
      pts = decodeLatLngPath(activeLeg.path);
      isRoad = activeLeg.provider !== 'straight';
      badgeText = `${formatDistance(activeLeg.distanceM)} · ${formatDurationMinutes(routeEffectiveMinutes(activeLeg))}`;
    } else {
      const anchor = geometryAnchor(selectedFeature.geometry);
      if (anchor) {
        pts = [mapData.center, anchor];
        badgeText = `${formatDistance(featureDistanceFromCenterM(selectedFeature, mapData.center))} direct`;
      }
    }

    if (pts.length < 2) {
      return {
        routeFc: EMPTY_FC as FeatureCollection<LineString>,
        routeMidFc: EMPTY_FC as FeatureCollection<Point>,
        routeCoords: [],
      };
    }

    const mid = pts[Math.floor(pts.length / 2)];
    return {
      routeFc: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: latLngsToPositions(pts) },
            properties: {
              color: isRoad ? BRAND_MAP_COLORS.routePrimary : accent,
              isRoad: isRoad ? 1 : 0,
            },
          },
        ],
      } as FeatureCollection<LineString>,
      routeMidFc: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [mid.lng, mid.lat] },
            properties: { label: badgeText },
          },
        ],
      } as FeatureCollection<Point>,
      routeCoords: pts,
    };
  }, [selectedFeature, activeLeg, mapData.center]);

  /* ── Install / refresh custom sources and layers onto MapLibre ─── */

  const syncCustomLayers = useCallback(
    (map: maplibregl.Map) => {
      if (!styleReadyRef.current) return;

      try {
        const ensureSource = (id: string, data: FeatureCollection) => {
          const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
          if (src) {
            src.setData(data);
          } else {
            map.addSource(id, { type: 'geojson', data });
          }
        };

        ensureSource(SRC_MASK, maskFc);
        ensureSource(SRC_RADIUS, radiusFc);
        ensureSource(SRC_FOOTPRINT, footprintFc);
        ensureSource(SRC_ANN_POLY, annPolysFc);
        ensureSource(SRC_ANN_LINE, annLinesFc);
        ensureSource(SRC_ANN_LABEL, annLabelsFc);
        ensureSource(SRC_ROUTE, routeFc);
        ensureSource(SRC_ROUTE_MID, routeMidFc);

        if (!map.getLayer('gis-mask-fill')) {
          map.addLayer({
            id: 'gis-mask-fill',
            type: 'fill',
            source: SRC_MASK,
            paint: {
              'fill-color': BRAND_MAP_COLORS.radiusMask,
              'fill-opacity': basemap === 'satellite' ? 0.38 : 0.16,
            },
          });
        } else {
          map.setPaintProperty('gis-mask-fill', 'fill-opacity', basemap === 'satellite' ? 0.38 : 0.16);
        }

        if (!map.getLayer('gis-radius-line')) {
          map.addLayer({
            id: 'gis-radius-line',
            type: 'line',
            source: SRC_RADIUS,
            paint: {
              'line-color': BRAND_MAP_COLORS.radiusStroke,
              'line-width': 2,
              'line-dasharray': [4, 3],
              'line-opacity': 0.82,
            },
          });
        }

        if (!map.getLayer('gis-footprint-fill')) {
          map.addLayer({
            id: 'gis-footprint-fill',
            type: 'fill',
            source: SRC_FOOTPRINT,
            paint: {
              'fill-color': BRAND_MAP_COLORS.propertyAccent,
              'fill-opacity': 0.28,
            },
          });
        }
        if (!map.getLayer('gis-footprint-line')) {
          map.addLayer({
            id: 'gis-footprint-line',
            type: 'line',
            source: SRC_FOOTPRINT,
            paint: {
              'line-color': BRAND_MAP_COLORS.propertyAccentDark,
              'line-width': 2.5,
            },
          });
        }

        if (!map.getLayer('gis-ann-fill')) {
          map.addLayer({
            id: 'gis-ann-fill',
            type: 'fill',
            source: SRC_ANN_POLY,
            paint: {
              'fill-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.annotationDefault],
              'fill-opacity': ['coalesce', ['get', 'fillOpacity'], 0.2],
            },
          });
        }
        if (!map.getLayer('gis-ann-outline')) {
          map.addLayer({
            id: 'gis-ann-outline',
            type: 'line',
            source: SRC_ANN_POLY,
            paint: {
              'line-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.annotationDefault],
              'line-width': ['coalesce', ['get', 'strokeWidth'], 2],
            },
          });
        }
        if (!map.getLayer('gis-ann-line-casing')) {
          map.addLayer({
            id: 'gis-ann-line-casing',
            type: 'line',
            source: SRC_ANN_LINE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#FFFFFF',
              'line-width': ['+', ['coalesce', ['get', 'strokeWidth'], 3.5], 2.5],
              'line-opacity': 0.85,
            },
          });
        }
        if (!map.getLayer('gis-ann-line')) {
          map.addLayer({
            id: 'gis-ann-line',
            type: 'line',
            source: SRC_ANN_LINE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.propertyAccent],
              'line-width': ['coalesce', ['get', 'strokeWidth'], 3.5],
            },
          });
        }

        // Active route pathway layers
        if (!map.getLayer('gis-route-casing')) {
          map.addLayer({
            id: 'gis-route-casing',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#FFFFFF',
              'line-width': 9,
              'line-opacity': 0.92,
            },
          });
        }
        if (!map.getLayer('gis-route-line')) {
          map.addLayer({
            id: 'gis-route-line',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['coalesce', ['get', 'color'], BRAND_MAP_COLORS.routePrimary],
              'line-width': 5,
              'line-opacity': 0.95,
            },
          });
        }
        if (!map.getLayer('gis-route-dash')) {
          map.addLayer({
            id: 'gis-route-dash',
            type: 'line',
            source: SRC_ROUTE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#FFFDF8',
              'line-width': 2.5,
              'line-dasharray': [0, 3, 2],
              'line-opacity': 0.9,
            },
          });
        }

        // Labels for annotations and route distance midpoint (only if vector style provides glyphs)
        const hasGlyphs = Boolean(map.getStyle()?.glyphs);
        if (hasGlyphs) {
          if (!map.getLayer('gis-ann-label-layer')) {
            map.addLayer({
              id: 'gis-ann-label-layer',
              type: 'symbol',
              source: SRC_ANN_LABEL,
              layout: {
                'text-field': ['get', 'name'],
                'text-font': ['Noto Sans Regular'],
                'text-size': 9.5,
                'text-offset': [0, 1],
                'text-anchor': 'top',
                'text-max-width': 11,
              },
              paint: {
                'text-color': '#181512',
                'text-halo-color': '#FFFFFF',
                'text-halo-width': 1.8,
              },
            });
          }
          if (!map.getLayer('gis-route-mid-label')) {
            map.addLayer({
              id: 'gis-route-mid-label',
              type: 'symbol',
              source: SRC_ROUTE_MID,
              layout: {
                'text-field': ['get', 'label'],
                'text-font': ['Noto Sans Regular'],
                'text-size': 11.5,
                'text-allow-overlap': true,
                'text-ignore-placement': true,
              },
              paint: {
                'text-color': '#181512',
                'text-halo-color': '#FFFDF9',
                'text-halo-width': 2.5,
              },
            });
          }
        }
      } catch (err) {
        console.warn('PublicMapViewer layer sync deferred:', err);
      }
    },
    [maskFc, radiusFc, footprintFc, annPolysFc, annLinesFc, annLabelsFc, routeFc, routeMidFc, basemap]
  );

  const syncLayersRef = useRef(syncCustomLayers);
  syncLayersRef.current = syncCustomLayers;

  /* ── Initialize MapLibre Instance ──────────────────────────────── */

  useEffect(() => {
    if (!containerRef.current) return;
    if (!isWebGlSupported()) {
      onFallbackRef.current?.();
      return;
    }

    ensureMapLibreWorker();
    styleReadyRef.current = false;
    initialFitDoneRef.current = false;
    fallbackStyleAppliedRef.current = false;

    let cancelled = false;
    let map: maplibregl.Map | null = null;
    let styleFallbackTimer: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let onContextLost: (() => void) | null = null;

    const container = containerRef.current;
    const radiusBounds = boundsForRadius(mapData.center, mapData.radiusM, 1.06);
    const maxPanBounds = boundsForRadius(mapData.center, mapData.radiusM, 1.75);

    const applyStepDown = (targetMap: maplibregl.Map, reason: string) => {
      const now = Date.now();
      // Ignore rapid burst errors from residual in-flight tiles of a previous style
      if (now - lastStepDownAtRef.current < 1800) return;

      const failedTier = activeTierRef.current;
      if (failedTier === 'open' && fallbackStyleAppliedRef.current) return;
      if (failedTier === 'open') fallbackStyleAppliedRef.current = true;

      lastStepDownAtRef.current = now;
      const next = stepDownBasemapTier(basemapRef.current, failedTier, reason);
      activeTierRef.current = next.tier;
      setActiveTier(next.tier);
      styleReadyRef.current = false;
      try {
        targetMap.setStyle(next.style);
      } catch {
        onFallbackRef.current?.();
      }
    };

    resolveBasemapStyleWithFallback(basemapRef.current)
      .then((resolved) => {
        if (cancelled || !containerRef.current) return;
        activeTierRef.current = resolved.tier;
        setActiveTier(resolved.tier);

        try {
          map = new maplibregl.Map({
            container,
            style: resolved.style,
            bounds: radiusBounds,
            fitBoundsOptions: { padding: 32 },
            minZoom: 10,
            maxZoom: 21,
            maxBounds: maxPanBounds,
            dragRotate: false,
            pitchWithRotate: false,
            touchPitch: false,
            cooperativeGestures: !previewMode,
            attributionControl: { compact: true },
          });
        } catch {
          onFallbackRef.current?.();
          return;
        }

        const instance = map;
        mapRef.current = instance;
        instance.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');

        const handleStyleLoad = () => {
          styleReadyRef.current = true;
          syncLayersRef.current(instance);
          instance.resize();
          if (!initialFitDoneRef.current) {
            initialFitDoneRef.current = true;
            instance.fitBounds(radiusBounds, { padding: 32, duration: 0 });
          }
          setMapReady(true);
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

        // Click handlers for annotation polygons & lines
        const handleAnnClick = (e: maplibregl.MapLayerMouseEvent) => {
          const featId = e.features?.[0]?.properties?.id;
          if (typeof featId === 'string') {
            setSelectedId(featId);
            setPreferredMode(null);
          }
        };
        const setPointer = () => {
          instance.getCanvas().style.cursor = 'pointer';
        };
        const clearPointer = () => {
          instance.getCanvas().style.cursor = '';
        };

        for (const layerId of ['gis-ann-fill', 'gis-ann-line']) {
          instance.on('click', layerId, handleAnnClick);
          instance.on('mouseenter', layerId, setPointer);
          instance.on('mouseleave', layerId, clearPointer);
        }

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
            applyStepDown(instance, `HTTP ${status || 'error'} on ${tier}`);
          }
        });

        onContextLost = () => onFallbackRef.current?.();
        instance.getCanvas().addEventListener('webglcontextlost', onContextLost);
      })
      .catch(() => {
        if (!cancelled) onFallbackRef.current?.();
      });

    return () => {
      cancelled = true;
      if (styleFallbackTimer !== null) window.clearTimeout(styleFallbackTimer);
      resizeObserver?.disconnect();
      if (dashAnimRef.current) cancelAnimationFrame(dashAnimRef.current);
      if (map && onContextLost) {
        map.getCanvas().removeEventListener('webglcontextlost', onContextLost);
      }
      propertyMarkerRef.current?.remove();
      poiMarkersRef.current.forEach(({ marker }) => marker.remove());
      poiMarkersRef.current.clear();
      map?.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
    // Intentionally mounted once per mapData identity; basemap & data updates handled by dedicated effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapData.center.lat, mapData.center.lng, mapData.radiusM, previewMode]);

  // Switch basemap cleanly without recreating map instance (with Google → MapTiler → Open cascade)
  const prevBasemapRef = useRef<BasemapStyleId>(basemap);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevBasemapRef.current === basemap) return;
    prevBasemapRef.current = basemap;
    const reqId = ++styleReqIdRef.current;
    styleReadyRef.current = false;
    fallbackStyleAppliedRef.current = false;

    resolveBasemapStyleWithFallback(basemap).then((resolved) => {
      if (reqId !== styleReqIdRef.current || mapRef.current !== map) return;
      activeTierRef.current = resolved.tier;
      setActiveTier(resolved.tier);
      map.setStyle(resolved.style);
    });
  }, [basemap]);

  // Keep GeoJSON sources synced whenever filters, selection, or route change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    syncCustomLayers(map);
  }, [syncCustomLayers]);

  // Subtle animated directional dashes along active route (respects reduced motion)
  useEffect(() => {
    if (dashAnimRef.current) {
      cancelAnimationFrame(dashAnimRef.current);
      dashAnimRef.current = null;
    }
    const map = mapRef.current;
    if (!map || !selectedFeature || routeCoords.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const dashSeq: number[][] = [
      [0, 3, 2],
      [0.5, 3, 1.5],
      [1, 3, 1],
      [1.5, 3, 0.5],
      [2, 3, 0],
      [0, 0.5, 2, 2.5],
      [0, 1, 2, 2],
      [0, 1.5, 2, 1.5],
      [0, 2, 2, 1],
      [0, 2.5, 2, 0.5],
    ];
    let step = 0;
    let lastTs = 0;

    const tick = (ts: number) => {
      if (ts - lastTs > 95) {
        lastTs = ts;
        if (styleReadyRef.current && map.getLayer('gis-route-dash')) {
          try {
            map.setPaintProperty('gis-route-dash', 'line-dasharray', dashSeq[step]);
          } catch {
            // ignore during style switch
          }
        }
        step = (step + 1) % dashSeq.length;
      }
      dashAnimRef.current = requestAnimationFrame(tick);
    };
    dashAnimRef.current = requestAnimationFrame(tick);
    return () => {
      if (dashAnimRef.current) cancelAnimationFrame(dashAnimRef.current);
    };
  }, [selectedFeature, routeCoords.length, basemap]);

  /* ── Sync Property Pin & Interactive POI Markers ───────────────── */

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    propertyMarkerRef.current?.remove();
    const el = document.createElement('div');
    el.className = 'gis-property-beacon';
    el.setAttribute('aria-label', `Property location: ${propertyTitle}`);
    el.innerHTML = `
      <div class="gis-property-pulse"></div>
      <div class="gis-property-core">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/>
        </svg>
      </div>
      <span class="gis-property-tag">${propertyTitle.replace(/[<>&"']/g, '').slice(0, 28)}</span>
    `;
    propertyMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([mapData.center.lng, mapData.center.lat])
      .addTo(map);
  }, [mapData.center.lat, mapData.center.lng, propertyTitle, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const existing = poiMarkersRef.current;
    const activeIds = new Set<string>();

    for (const f of filteredFeatures) {
      if (f.kind !== 'poi' && f.geometry.type !== 'point') continue;
      const anchor = geometryAnchor(f.geometry);
      if (!anchor) continue;

      activeIds.add(f.id);
      const color = getCategoryColor(f.category, f.style?.color);
      const isSelected = selectedId === f.id;
      const isHovered = hoveredId === f.id;
      const leg = selectRouteLeg(f);
      const badge = leg ? `${routeEffectiveMinutes(leg)}m` : formatDistance(featureDistanceFromCenterM(f, mapData.center));

      const prev = existing.get(f.id);
      if (prev) {
        prev.marker.setLngLat([anchor.lng, anchor.lat]);
        prev.el.dataset.selected = isSelected ? 'true' : 'false';
        prev.el.dataset.hovered = isHovered ? 'true' : 'false';
        prev.el.style.zIndex = isSelected ? '30' : isHovered ? '20' : '10';
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gis-poi-pin';
      btn.dataset.alwaysLabel = 'true';
      btn.dataset.selected = isSelected ? 'true' : 'false';
      btn.dataset.hovered = isHovered ? 'true' : 'false';
      btn.style.setProperty('--pin-color', color);
      btn.setAttribute('aria-label', `${f.name} (${badge})`);
      btn.innerHTML = `
        <span class="gis-poi-dot"></span>
        <span class="gis-poi-chip">${f.name.replace(/[<>&"']/g, '').slice(0, 28)}</span>
      `;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setSelectedId(f.id);
        setPreferredMode(null);
      });
      btn.addEventListener('mouseenter', () => setHoveredId(f.id));
      btn.addEventListener('mouseleave', () => setHoveredId((cur) => (cur === f.id ? null : cur)));

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([anchor.lng, anchor.lat])
        .addTo(map);
      existing.set(f.id, { marker, el: btn });
    }

    for (const [id, entry] of existing.entries()) {
      if (!activeIds.has(id)) {
        entry.marker.remove();
        existing.delete(id);
      }
    }
  }, [filteredFeatures, selectedId, hoveredId, mapData.center, mapReady]);

  /* ── Smooth Camera Framing on Selection ────────────────────────── */

  const fitSelectedFeature = useCallback(
    (feature: PublicMapFeature, coords: { lat: number; lng: number }[]) => {
      const map = mapRef.current;
      if (!map) return;

      const pts = coords.length >= 2 ? coords : [mapData.center, ...geometryPoints(feature.geometry)];
      if (pts.length < 2) {
        const anchor = geometryAnchor(feature.geometry);
        if (anchor) {
          map.easeTo({ center: [anchor.lng, anchor.lat], zoom: 16, duration: 550 });
        }
        return;
      }

      const bounds = new maplibregl.LngLatBounds();
      for (const p of pts) bounds.extend([p.lng, p.lat]);
      map.fitBounds(bounds, {
        padding: { top: 70, right: 64, bottom: 180, left: 64 },
        maxZoom: 16.8,
        duration: 650,
      });
    },
    [mapData.center]
  );

  useEffect(() => {
    if (selectedFeature) {
      fitSelectedFeature(selectedFeature, routeCoords);
    }
  }, [selectedFeature, routeCoords, fitSelectedFeature]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    setSelectedId(null);
    const bounds = boundsForRadius(mapData.center, mapData.radiusM, 1.06);
    map.fitBounds(bounds, { padding: 32, duration: 550 });
  };

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ zoom: Math.min(21, Math.max(10, map.getZoom() + delta)), duration: 250 });
  };

  const toggleFullscreen = async () => {
    const el = mapWrapRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const totalPois = mapData.features.filter((f) => f.kind === 'poi').length;
  const allowSat = mapData.view.allowSatelliteToggle !== false;

  return (
    <div
      ref={mapWrapRef}
      className={`rounded-2xl border border-[#181512]/12 bg-[#FAF6EE]/50 overflow-hidden shadow-[0_18px_50px_-34px_rgba(24,21,18,0.28)] ${
        isFullscreen ? 'bg-white flex flex-col h-screen rounded-none border-0' : ''
      }`}
    >
      {/* Screen-reader live region */}
      <div className="sr-only" role="status" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Compact Top Bar: Radius Pill + Category Filters */}
      <div className="px-3.5 py-2.5 bg-white border-b border-[#181512]/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#855B30] bg-[#9A6B3B]/10 border border-[#9A6B3B]/25 px-2.5 py-1 rounded-full shrink-0">
            <Route className="w-3 h-3" />
            {formatDistance(mapData.radiusM)} Radius
          </span>
          {previewMode && (
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-600/10 text-emerald-800 border border-emerald-700/25 shrink-0">
              Visitor Preview
            </span>
          )}
          {address && categoryCounts.size === 0 && (
            <span className="text-xs text-[#6E6559] truncate hidden sm:inline">{address}</span>
          )}
        </div>

        {categoryCounts.size > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full" role="tablist" aria-label="Filter nearby places by category">
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'all'}
              onClick={() => setActiveCategory('all')}
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#9A6B3B] border-[#9A6B3B] text-white'
                  : 'bg-white border-[#181512]/12 text-[#4A433B] hover:border-[#9A6B3B]/45'
              }`}
            >
              All ({totalPois})
            </button>
            {Array.from(categoryCounts.entries()).map(([cat, count]) => {
              const meta = POI_CATEGORIES[cat];
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(isActive ? 'all' : cat)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                    isActive
                      ? 'text-white border-transparent'
                      : 'bg-white border-[#181512]/12 text-[#4A433B] hover:border-[#181512]/30'
                  }`}
                  style={isActive ? { backgroundColor: meta.color } : undefined}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: isActive ? '#FFFFFF' : meta.color }}
                  />
                  <span>{meta.label}</span>
                  <span className={`font-mono text-[10px] ${isActive ? 'text-white/80' : 'text-[#8C8275]'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Stacked View: Full-Width Map on Top + Location List Below */}
      <div className={`flex flex-col ${isFullscreen ? 'flex-1 min-h-0' : ''}`}>
        {/* Interactive Map Viewport */}
        <div
          ref={mapViewportRef}
          className={`relative w-full bg-[#EAE3D7] ${
            isFullscreen ? 'flex-1 min-h-[360px]' : 'h-[400px] sm:h-[470px] lg:h-[520px]'
          }`}
        >
          <div ref={containerRef} className="absolute inset-0 w-full h-full" />

          {/* Google Maps branding compliance badge when Option A (Google Map Tiles API) is active */}
          {activeTier === 'google' && (
            <div
              className="pointer-events-none absolute left-2.5 bottom-10 z-10 px-2 py-0.5 rounded bg-white/88 backdrop-blur-xs border border-[#181512]/10 text-[10px] font-semibold tracking-tight text-[#3C4043] shadow-xs select-none"
              aria-label="Powered by Google Maps"
            >
              Google
            </div>
          )}

          {/* Top-Right Compact Controls */}
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
            {allowSat && (
              <button
                type="button"
                onClick={() => setBasemap((b) => (b === 'satellite' ? mapData.view.basemap === 'satellite' ? 'streets' : mapData.view.basemap : 'satellite'))}
                className="w-8 h-8 rounded-xl bg-white/95 backdrop-blur-md border border-[#181512]/14 shadow-sm flex items-center justify-center text-[#181512] hover:bg-[#FAF6EE] transition-colors cursor-pointer"
                title={basemap === 'satellite' ? 'Switch to Streets Map' : 'Switch to Satellite View'}
                aria-label={basemap === 'satellite' ? 'Switch to Streets Map' : 'Switch to Satellite View'}
              >
                {basemap === 'satellite' ? <MapIcon className="w-3.5 h-3.5 text-[#9A6B3B]" /> : <Satellite className="w-3.5 h-3.5" />}
              </button>
            )}

            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#181512]/14 shadow-sm overflow-hidden flex flex-col divide-y divide-[#181512]/10">
              <button
                type="button"
                onClick={() => handleZoom(1)}
                className="w-8 h-7 flex items-center justify-center text-[#181512] hover:bg-[#FAF6EE] cursor-pointer"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleZoom(-1)}
                className="w-8 h-7 flex items-center justify-center text-[#181512] hover:bg-[#FAF6EE] cursor-pointer"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleRecenter}
              className="w-8 h-8 rounded-xl bg-white/95 backdrop-blur-md border border-[#181512]/14 shadow-sm flex items-center justify-center text-[#181512] hover:bg-[#FAF6EE] cursor-pointer"
              title="Reset view to full radius"
              aria-label="Reset view to full radius"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#9A6B3B]" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-xl bg-white/95 backdrop-blur-md border border-[#181512]/14 shadow-sm flex items-center justify-center text-[#181512] hover:bg-[#FAF6EE] cursor-pointer"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Floating Selected Route & Location Card */}
          {selectedFeature && (
            <div className="absolute left-3 right-3 bottom-9 sm:right-auto sm:left-3 sm:bottom-9 z-20">
              <RouteCard
                feature={selectedFeature}
                center={mapData.center}
                activeMode={activeMode}
                activeLeg={activeLeg}
                onSelectMode={(mode) => setPreferredMode(mode)}
                onClose={() => setSelectedId(null)}
              />
            </div>
          )}
        </div>

        {/* Synced Location List Below the Map */}
        <div className={`bg-white border-t border-[#181512]/[0.09] ${isFullscreen ? 'max-h-[34vh] overflow-y-auto shrink-0' : ''}`}>
          <button
            type="button"
            onClick={() => setListOpen((v) => !v)}
            className="w-full px-4 py-2.5 border-b border-[#181512]/[0.07] flex items-center justify-between bg-[#FAF6EE]/55 hover:bg-[#FAF6EE] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#9A6B3B]" />
              <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#3D362E] font-medium">
                Nearby Locations ({filteredFeatures.length})
              </span>
            </div>
            <span className="text-[#786F63]">
              {listOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {listOpen && (
            <PoiList
              features={filteredFeatures}
              center={mapData.center}
              selectedId={selectedId}
              hoveredId={hoveredId}
              onSelect={(id) => {
                setSelectedId(id);
                setPreferredMode(null);
                // Smoothly bring the map back into view if user clicked a row far down the list
                if (mapViewportRef.current) {
                  const rect = mapViewportRef.current.getBoundingClientRect();
                  if (rect.top < 0 || rect.bottom > window.innerHeight) {
                    mapViewportRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }
              }}
              onHover={setHoveredId}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default PublicMapViewer;
