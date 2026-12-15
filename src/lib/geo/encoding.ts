import { decode, encode } from '@googlemaps/polyline-codec';
import turfCircle from '@turf/circle';
import turfSimplify from '@turf/simplify';
import { lineString, polygon as turfPolygon } from '@turf/helpers';
import type { Feature, LineString, Polygon, Position } from 'geojson';
import type { LatLng, MapGeometry } from '../../types/geo';
import { MAP_LIMITS } from '../../types/geo';
import { centroidOfPoints, isValidLatLng, roundLatLng } from './measure';

/* ------------------------------------------------------------------
   GEOMETRY ENCODING & GEOJSON HELPERS
   Firestore rejects nested arrays (like GeoJSON `[[lng, lat], ...]`).
   We encode paths and closed polygon rings using precision-6 Google
   polylines (~11 cm precision), simplifying long paths automatically
   so documents stay small and fast.
------------------------------------------------------------------- */

export const POLYLINE_PRECISION = 6;

/** Encode an array of LatLng points to a precision-6 polyline string. */
export function encodeLatLngPath(points: LatLng[]): string {
  const clean = points.filter(isValidLatLng).map((p) => [p.lat, p.lng] as [number, number]);
  if (clean.length === 0) return '';
  return encode(clean, POLYLINE_PRECISION);
}

/** Decode a precision-6 polyline string into LatLng points. */
export function decodeLatLngPath(encoded: string): LatLng[] {
  if (!encoded || typeof encoded !== 'string') return [];
  try {
    const tuples = decode(encoded, POLYLINE_PRECISION);
    const out: LatLng[] = [];
    for (const [lat, lng] of tuples) {
      if (isValidLatLng({ lat, lng })) {
        out.push({ lat, lng });
      }
    }
    return out;
  } catch {
    return [];
  }
}

/** Convert LatLng[] to GeoJSON Position[] ([lng, lat]). */
export function latLngsToPositions(points: LatLng[]): Position[] {
  return points.map((p) => [p.lng, p.lat]);
}

/** Convert GeoJSON Position[] ([lng, lat]) to LatLng[]. */
export function positionsToLatLngs(positions: Position[]): LatLng[] {
  const out: LatLng[] = [];
  for (const pos of positions) {
    if (Array.isArray(pos) && pos.length >= 2) {
      const pt = { lat: Number(pos[1]), lng: Number(pos[0]) };
      if (isValidLatLng(pt)) out.push(roundLatLng(pt));
    }
  }
  return out;
}

/**
 * Simplify a route or line path so it stays compact in Firestore
 * (≤ MAP_LIMITS.MAX_ROUTE_POINTS vertices) while preserving road shape.
 */
export function simplifyLatLngPath(points: LatLng[], maxPoints: number = MAP_LIMITS.MAX_ROUTE_POINTS): LatLng[] {
  if (points.length <= 2) return points.map(roundLatLng);
  let tolerance = 0.00002; // ~2.2 m
  let current = points;

  for (let pass = 0; pass < 6; pass++) {
    if (current.length <= maxPoints && pass > 0) break;
    try {
      const simplified = turfSimplify(lineString(latLngsToPositions(current)), {
        tolerance,
        highQuality: true,
      });
      const next = positionsToLatLngs(simplified.geometry.coordinates);
      if (next.length >= 2) {
        current = next;
      }
    } catch {
      break;
    }
    if (current.length <= maxPoints) break;
    tolerance *= 2;
  }

  // Final hard downsample safeguard if still above maxPoints
  if (current.length > maxPoints) {
    const step = (current.length - 1) / (maxPoints - 1);
    const sampled: LatLng[] = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      sampled.push(current[Math.round(i * step)]);
    }
    sampled.push(current[current.length - 1]);
    return sampled.map(roundLatLng);
  }
  return current.map(roundLatLng);
}

/** Ensure a polygon ring is closed (first == last) with at least 4 coordinates. */
export function closeRing(points: LatLng[]): LatLng[] {
  const valid = points.filter(isValidLatLng).map(roundLatLng);
  if (valid.length < 3) return [];
  const first = valid[0];
  const last = valid[valid.length - 1];
  if (first.lat === last.lat && first.lng === last.lng) {
    return valid;
  }
  return [...valid, first];
}

/** Encode a GeoJSON LineString coordinates array into a simplified precision-6 polyline. */
export function encodeGeoJsonLine(positions: Position[], maxPoints: number = MAP_LIMITS.MAX_ROUTE_POINTS): string {
  const simplified = simplifyLatLngPath(positionsToLatLngs(positions), maxPoints);
  return encodeLatLngPath(simplified);
}

/** Encode a GeoJSON Polygon outer ring into a precision-6 polyline string. */
export function encodeGeoJsonPolygonRing(ringPositions: Position[]): string {
  const closed = closeRing(positionsToLatLngs(ringPositions));
  if (closed.length < 4) return '';
  return encodeLatLngPath(closed);
}

/** Decode an encoded polygon ring into a GeoJSON Polygon feature. */
export function decodePolygonFeature(ringEncoded: string, props: Record<string, unknown> = {}): Feature<Polygon> | null {
  const ring = closeRing(decodeLatLngPath(ringEncoded));
  if (ring.length < 4) return null;
  return turfPolygon([latLngsToPositions(ring)], props);
}

/** Decode an encoded line into a GeoJSON LineString feature. */
export function decodeLineFeature(pathEncoded: string, props: Record<string, unknown> = {}): Feature<LineString> | null {
  const pts = decodeLatLngPath(pathEncoded);
  if (pts.length < 2) return null;
  return lineString(latLngsToPositions(pts), props);
}

/** Build a GeoJSON circle polygon centered at `center` with `radiusM` meters. */
export function buildCirclePolygon(
  center: LatLng,
  radiusM: number,
  steps = 72,
  props: Record<string, unknown> = {}
): Feature<Polygon> {
  const circle = turfCircle([center.lng, center.lat], Math.max(10, radiusM) / 1000, {
    steps,
    units: 'kilometers',
  });
  return {
    ...circle,
    properties: props,
  };
}

/**
 * Build an inverted exterior mask polygon (a generous regional box minus
 * the radius circle) so areas outside the editor-configured radius appear
 * softly dimmed without hitting antimeridian or polar tile-clipping artifacts.
 */
export function buildExteriorMaskPolygon(center: LatLng, radiusM: number, steps = 72): Feature<Polygon> {
  const circle = buildCirclePolygon(center, radiusM, steps);
  const hole = [...circle.geometry.coordinates[0]].reverse();
  const span = 2.0; // ~220 km in every direction around center
  const west = Math.max(-179.5, center.lng - span);
  const east = Math.min(179.5, center.lng + span);
  const south = Math.max(-84.5, center.lat - span);
  const north = Math.min(84.5, center.lat + span);
  const outer: Position[] = [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
  return turfPolygon([outer, hole], { role: 'radius-mask' });
}

/** Convert any MapGeometry into a representative LatLng anchor point (for routing, distances, labels). */
export function geometryAnchor(geom: MapGeometry): LatLng | null {
  switch (geom.type) {
    case 'point':
      return isValidLatLng(geom.at) ? geom.at : null;
    case 'circle':
      return isValidLatLng(geom.at) ? geom.at : null;
    case 'line': {
      const pts = decodeLatLngPath(geom.path);
      if (!pts.length) return null;
      return pts[Math.floor(pts.length / 2)];
    }
    case 'polygon': {
      const pts = decodeLatLngPath(geom.ring);
      if (pts.length < 3) return null;
      // Exclude duplicate closing vertex for unbiased centroid
      const open =
        pts.length > 3 &&
        pts[0].lat === pts[pts.length - 1].lat &&
        pts[0].lng === pts[pts.length - 1].lng
          ? pts.slice(0, -1)
          : pts;
      return centroidOfPoints(open);
    }
  }
}

/** Collect all LatLng points belonging to a geometry (useful for fitting map bounds). */
export function geometryPoints(geom: MapGeometry): LatLng[] {
  switch (geom.type) {
    case 'point':
      return isValidLatLng(geom.at) ? [geom.at] : [];
    case 'circle': {
      const poly = buildCirclePolygon(geom.at, geom.radiusM, 16);
      return positionsToLatLngs(poly.geometry.coordinates[0]);
    }
    case 'line':
      return decodeLatLngPath(geom.path);
    case 'polygon':
      return decodeLatLngPath(geom.ring);
  }
}
