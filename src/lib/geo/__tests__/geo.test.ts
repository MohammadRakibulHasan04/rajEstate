import { describe, expect, it } from 'vitest';
import {
  buildCirclePolygon,
  buildExteriorMaskPolygon,
  closeRing,
  decodeLatLngPath,
  encodeGeoJsonPolygonRing,
  encodeLatLngPath,
  geometryAnchor,
  simplifyLatLngPath,
} from '../encoding';
import {
  buildPublicSnapshot,
  createDefaultListingMap,
  deriveNearbyFromMap,
  markRoutesStaleIfMoved,
  normalizeListingMap,
  resolveMapListingId,
  validateListingMap,
} from '../mapModel';
import {
  boundsForRadius,
  formatDistance,
  formatDurationMinutes,
  haversineDistanceM,
  parseCoordinatesInput,
  routeEffectiveMinutes,
} from '../measure';
import { SEED_DRAFT_MAPS, SEED_PUBLIC_MAPS } from '../seedMaps';
import { isTierBlocked, resetTileCircuitBreakers, tripTierCircuitBreaker } from '../googleTiles';
import { buildGoogle2DTileStyle, shouldStepDownForError, stepDownBasemapTier } from '../style';
import { emptyListing } from '../../../types/listing';
import type { MapFeature } from '../../../types/geo';

describe('GIS geometry encoding & decoding', () => {
  it('round-trips LatLng paths accurately at precision 6', () => {
    const pts = [
      { lat: 24.379211, lng: 88.622845 },
      { lat: 24.380612, lng: 88.621401 },
      { lat: 24.382109, lng: 88.613222 },
    ];
    const encoded = encodeLatLngPath(pts);
    expect(encoded.length).toBeGreaterThan(5);
    const decoded = decodeLatLngPath(encoded);
    expect(decoded).toHaveLength(3);
    for (let i = 0; i < pts.length; i++) {
      expect(decoded[i].lat).toBeCloseTo(pts[i].lat, 5);
      expect(decoded[i].lng).toBeCloseTo(pts[i].lng, 5);
    }
  });

  it('closes polygon rings and computes centroid anchors', () => {
    const open = [
      { lat: 24.38, lng: 88.62 },
      { lat: 24.38, lng: 88.622 },
      { lat: 24.382, lng: 88.622 },
      { lat: 24.382, lng: 88.62 },
    ];
    const closed = closeRing(open);
    expect(closed).toHaveLength(5);
    expect(closed[0]).toEqual(closed[4]);

    const ring = encodeGeoJsonPolygonRing(open.map((p) => [p.lng, p.lat]));
    const anchor = geometryAnchor({ type: 'polygon', ring });
    expect(anchor).not.toBeNull();
    expect(anchor!.lat).toBeCloseTo(24.381, 3);
    expect(anchor!.lng).toBeCloseTo(88.621, 3);
  });

  it('simplifies long paths within maxPoints budget', () => {
    const dense = Array.from({ length: 1200 }, (_, i) => ({
      lat: 24.37 + i * 0.00001,
      lng: 88.60 + Math.sin(i / 25) * 0.0002,
    }));
    const simplified = simplifyLatLngPath(dense, 120);
    expect(simplified.length).toBeLessThanOrEqual(120);
    expect(simplified.length).toBeGreaterThanOrEqual(2);
  });

  it('creates valid circle and exterior mask polygons', () => {
    const center = { lat: 24.3792, lng: 88.6228 };
    const circle = buildCirclePolygon(center, 1500);
    expect(circle.geometry.type).toBe('Polygon');
    expect(circle.geometry.coordinates[0].length).toBeGreaterThan(20);

    const mask = buildExteriorMaskPolygon(center, 1500);
    expect(mask.geometry.type).toBe('Polygon');
    expect(mask.geometry.coordinates).toHaveLength(2); // outer world + inner radius hole
  });
});

describe('GIS measurements & Google Maps coordinate parser', () => {
  it('calculates realistic haversine distances in Rajshahi', () => {
    // Padma R/A to RUET (~1.8 km)
    const d = haversineDistanceM({ lat: 24.3792, lng: 88.6228 }, { lat: 24.3636, lng: 88.6283 });
    expect(d).toBeGreaterThan(1650);
    expect(d).toBeLessThan(2000);
  });

  it('parses raw coordinates and Google Maps URL formats', () => {
    expect(parseCoordinatesInput('24.3792, 88.6228')).toEqual({ lat: 24.3792, lng: 88.6228 });
    expect(parseCoordinatesInput('https://www.google.com/maps/@24.3792,88.6228,17z')).toEqual({
      lat: 24.3792,
      lng: 88.6228,
    });
    expect(
      parseCoordinatesInput(
        'https://www.google.com/maps/place/RUET/@24.3635,88.6280,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d24.363612!4d88.628341'
      )
    ).toEqual({ lat: 24.363612, lng: 88.628341 });
    expect(parseCoordinatesInput('https://maps.google.com/?q=24.3745,88.6042')).toEqual({
      lat: 24.3745,
      lng: 88.6042,
    });
    expect(parseCoordinatesInput('not a coordinate')).toBeNull();
  });

  it('formats distances, durations, and bounds cleanly', () => {
    expect(formatDistance(342)).toBe('340 m');
    expect(formatDistance(1350)).toBe('1.35 km');
    expect(formatDurationMinutes(7)).toBe('7 min');
    expect(formatDurationMinutes(75)).toBe('1 hr 15 min');

    const [[west, south], [east, north]] = boundsForRadius({ lat: 24.3792, lng: 88.6228 }, 1000, 1.5);
    expect(west).toBeLessThan(88.6228);
    expect(east).toBeGreaterThan(88.6228);
    expect(south).toBeLessThan(24.3792);
    expect(north).toBeGreaterThan(24.3792);
  });
});

describe('Public snapshot isolation, nearby derivation & stale route detection', () => {
  it('excludes hidden features and strips admin-only internal notes from public snapshots', () => {
    const draft = createDefaultListingMap({ lat: 24.3792, lng: 88.6228 }, 'admin-1');
    const visiblePoi: MapFeature = {
      id: 'poi-1',
      kind: 'poi',
      geometry: { type: 'point', at: { lat: 24.3805, lng: 88.6215 } },
      name: 'Padma Jame Mosque',
      nameBn: 'পদ্মা জামে মসজিদ',
      category: 'mosque',
      description: 'Public description',
      note: 'SECRET ADMIN NOTE — DO NOT LEAK',
      visible: true,
      order: 0,
      source: { kind: 'manual' },
      primaryMode: 'walk',
      routes: {
        walk: {
          mode: 'walk',
          distanceM: 280,
          durationS: 210,
          path: encodeLatLngPath([
            { lat: 24.3792, lng: 88.6228 },
            { lat: 24.3805, lng: 88.6215 },
          ]),
          provider: 'osrm',
          computedAt: '2026-12-15T00:00:00Z',
          minutesOverride: 4,
        },
      },
    };
    const hiddenPoi: MapFeature = {
      id: 'poi-secret',
      kind: 'poi',
      geometry: { type: 'point', at: { lat: 24.381, lng: 88.622 } },
      name: 'Unverified Competitor Plot',
      category: 'other',
      note: 'Internal competitor check',
      visible: false,
      order: 1,
      source: { kind: 'manual' },
    };
    draft.features = [visiblePoi, hiddenPoi];

    const snap = buildPublicSnapshot(draft);
    expect(snap.features).toHaveLength(1);
    expect(snap.features[0].id).toBe('poi-1');
    expect('note' in snap.features[0]).toBe(false);
    expect(JSON.stringify(snap)).not.toContain('SECRET ADMIN NOTE');
    expect(JSON.stringify(snap)).not.toContain('Unverified Competitor Plot');

    // Legacy nearby derivation respects minutesOverride and excludes hidden POIs
    const nearby = deriveNearbyFromMap(draft);
    expect(nearby).toHaveLength(1);
    expect(nearby[0]).toEqual({
      name: 'Padma Jame Mosque',
      type: 'mosque',
      minutes: 4,
      mode: 'walk',
    });
    expect(routeEffectiveMinutes(visiblePoi.routes!.walk!)).toBe(4);
  });

  it('marks auto-computed routes stale when property pin moves >15m, keeping manual routes intact', () => {
    const draft = createDefaultListingMap({ lat: 24.3792, lng: 88.6228 });
    const path = encodeLatLngPath([
      { lat: 24.3792, lng: 88.6228 },
      { lat: 24.381, lng: 88.621 },
    ]);
    draft.features = [
      {
        id: 'p1',
        kind: 'poi',
        geometry: { type: 'point', at: { lat: 24.381, lng: 88.621 } },
        name: 'School',
        category: 'school',
        visible: true,
        order: 0,
        source: { kind: 'osm' },
        routes: {
          drive: { mode: 'drive', distanceM: 500, durationS: 120, path, provider: 'osrm', computedAt: '2026-12-15T00:00:00Z' },
          walk: { mode: 'walk', distanceM: 450, durationS: 360, path, provider: 'manual', computedAt: '2026-12-15T00:00:00Z' },
        },
      },
    ];

    // Tiny move (< 15m) should NOT mark stale
    const tiny = markRoutesStaleIfMoved(draft, { lat: 24.37921, lng: 88.62281 });
    expect(tiny.features[0].routes?.drive?.stale).toBeUndefined();

    // Large move (~200m) marks OSRM route stale, preserves manual route
    const moved = markRoutesStaleIfMoved(draft, { lat: 24.3812, lng: 88.6228 });
    expect(moved.features[0].routes?.drive?.stale).toBe(true);
    expect(moved.features[0].routes?.walk?.stale).toBeUndefined();
  });

  it('sanitizes hostile/malformed documents defensively and validates constraints', () => {
    const hostile = {
      schemaVersion: 1,
      center: { lat: 24.379, lng: 88.622 },
      radiusM: 99999, // above max → should clamp to 5000
      view: { zoom: 99, basemap: 'evil-style' },
      features: [
        { id: 'bad', kind: 'poi', geometry: { type: 'point', at: { lat: 999, lng: 0 } }, name: 'Invalid Coord', visible: true },
        { id: 'good', kind: 'poi', geometry: { type: 'point', at: { lat: 24.38, lng: 88.62 } }, name: '', visible: true },
      ],
    };
    const normalized = normalizeListingMap(hostile);
    expect(normalized).not.toBeNull();
    expect(normalized!.radiusM).toBe(5000);
    expect(normalized!.view.basemap).toBe('streets');
    expect(normalized!.features).toHaveLength(1); // bad coord dropped

    const issues = validateListingMap(normalized!);
    expect(issues.some((i) => i.severity === 'error' && i.featureId === 'good')).toBe(true);
  });

  it('resolves parent project map ID for synced child unit listings', () => {
    const child = {
      ...emptyListing('u'),
      id: 'unit-3a',
      kind: 'single' as const,
      parent: { id: 'proj-1', unitId: 'u-3a' },
      sections: [{ id: 'location' as const, type: 'location' as const, enabled: true, syncWithProject: true }],
    };
    expect(resolveMapListingId(child)).toBe('proj-1');

    const unsyncedChild = {
      ...child,
      sections: [{ id: 'location' as const, type: 'location' as const, enabled: true, syncWithProject: false }],
    };
    expect(resolveMapListingId(unsyncedChild)).toBe('unit-3a');
  });

  it('ships valid Rajshahi seed maps with zero validation errors', () => {
    for (const [id, map] of Object.entries(SEED_DRAFT_MAPS)) {
      const issues = validateListingMap(map);
      expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
      expect(SEED_PUBLIC_MAPS[id].features.length).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('3-tier tile provider cascade (Google → MapTiler → Open/Esri)', () => {
  it('builds a valid 2x Retina Google 2D tile style specification', () => {
    const style = buildGoogle2DTileStyle('satellite', 'sess-123', 'key-abc');
    expect(style.version).toBe(8);
    expect(style.glyphs).toContain('tiles.openfreemap.org');
    const src = style.sources['google-satellite-hybrid'] as { tiles: string[]; tileSize: number; maxzoom: number };
    expect(src.tileSize).toBe(256);
    expect(src.maxzoom).toBe(20);
    expect(src.tiles[0]).toContain('session=sess-123');
    expect(src.tiles[0]).toContain('key=key-abc');
  });

  it('trips circuit breakers and steps down cleanly from google → maptiler/open → Esri raster', () => {
    resetTileCircuitBreakers();
    expect(isTierBlocked('google')).toBe(false);
    expect(isTierBlocked('maptiler')).toBe(false);

    // Step down from Google on HTTP 429 quota exceeded
    const afterGoogle = stepDownBasemapTier('satellite', 'google', 'HTTP 429 quota exceeded');
    expect(isTierBlocked('google')).toBe(true);
    expect(afterGoogle.tier === 'maptiler' || afterGoogle.tier === 'open').toBe(true);

    // Step down from MapTiler → Open/Esri
    const afterMaptiler = stepDownBasemapTier('satellite', 'maptiler', 'HTTP 402 quota');
    expect(isTierBlocked('maptiler')).toBe(true);
    expect(afterMaptiler.tier).toBe('open');
    expect(typeof afterMaptiler.style).toBe('object');

    // Open tier is never blocked
    tripTierCircuitBreaker('open', 'ignored');
    expect(isTierBlocked('open')).toBe(false);
    resetTileCircuitBreakers();
  });

  it('ignores leftover in-flight Google 429 errors after already switching to MapTiler', () => {
    expect(
      shouldStepDownForError({
        activeTier: 'maptiler',
        styleReady: false,
        sourceId: 'google-satellite-hybrid',
        url: 'https://tile.googleapis.com/v1/2dtiles/14/12224/6995',
        status: 429,
      })
    ).toBe(false);

    expect(
      shouldStepDownForError({
        activeTier: 'maptiler',
        styleReady: true,
        url: 'https://api.maptiler.com/tiles/satellite-v2/14/12224/6995.jpg',
        status: 429,
      })
    ).toBe(true);
  });
});
