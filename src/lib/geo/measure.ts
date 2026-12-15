import type { LatLng, MapFeature, MapGeometry, RouteLeg, TravelMode } from '../../types/geo';
import { TRAVEL_MODE_META } from '../../types/geo';

/* ------------------------------------------------------------------
   PURE GEODESIC MEASUREMENT, FORMATTING & GOOGLE MAPS URL PARSING
   Zero heavy dependencies — safe to use anywhere (SSR, client, tests).
------------------------------------------------------------------- */

const EARTH_RADIUS_M = 6_371_008.8;
const DEG_TO_RAD = Math.PI / 180;

export function isValidLatLng(p: unknown): p is LatLng {
  if (!p || typeof p !== 'object') return false;
  const { lat, lng } = p as Record<string, unknown>;
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -85.05 &&
    lat <= 85.05 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Round coordinates to 6 decimal places (~11 cm precision). */
export function roundLatLng(p: LatLng): LatLng {
  return {
    lat: Math.round(p.lat * 1e6) / 1e6,
    lng: Math.round(p.lng * 1e6) / 1e6,
  };
}

/** Haversine great-circle distance in meters between two LatLng points. */
export function haversineDistanceM(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compute total path distance in meters for a sequence of LatLng coordinates. */
export function pathLengthM(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceM(points[i - 1], points[i]);
  }
  return total;
}

/** Estimate travel duration in seconds from distance and mode when routing API doesn't supply it. */
export function estimateDurationS(distanceM: number, mode: TravelMode): number {
  const speedKmh = TRAVEL_MODE_META[mode].defaultSpeedKmh;
  const speedMs = (speedKmh * 1000) / 3600;
  return Math.max(60, Math.round(distanceM / speedMs));
}

/** Effective display minutes for a route leg (honoring admin minutesOverride). */
export function routeEffectiveMinutes(leg: RouteLeg): number {
  if (typeof leg.minutesOverride === 'number' && Number.isFinite(leg.minutesOverride) && leg.minutesOverride > 0) {
    return Math.round(leg.minutesOverride);
  }
  return Math.max(1, Math.round(leg.durationS / 60));
}

/** Format distance cleanly in m (< 1 km) or km (>= 1 km). */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 950) {
    const rounded = meters < 100 ? Math.round(meters / 5) * 5 : Math.round(meters / 10) * 10;
    return `${Math.max(10, rounded)} m`;
  }
  const km = meters / 1000;
  return km >= 10 ? `${km.toFixed(1)} km` : `${km.toFixed(2).replace(/0$/, '')} km`;
}

/** Format travel duration in minutes or hr + min. */
export function formatDurationMinutes(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} hr ${rem} min` : `${h} hr`;
}

/** Compute a bounding box [[west, south], [east, north]] around center + radiusM * multiplier. */
export function boundsForRadius(center: LatLng, radiusM: number, multiplier = 1): [[number, number], [number, number]] {
  const r = Math.max(100, radiusM * multiplier);
  const dLat = (r / EARTH_RADIUS_M) * (180 / Math.PI);
  const cosLat = Math.max(0.1, Math.cos(center.lat * DEG_TO_RAD));
  const dLng = dLat / cosLat;
  return [
    [Math.max(-180, center.lng - dLng), Math.max(-85, center.lat - dLat)],
    [Math.min(180, center.lng + dLng), Math.min(85, center.lat + dLat)],
  ];
}

/** Pick an initial zoom level suitable for viewing a circle of `radiusM`. */
export function defaultZoomForRadius(radiusM: number): number {
  if (radiusM <= 400) return 16.2;
  if (radiusM <= 750) return 15.4;
  if (radiusM <= 1200) return 14.8;
  if (radiusM <= 2000) return 14.1;
  if (radiusM <= 3500) return 13.4;
  return 12.7;
}

/**
 * Parse a Google Maps URL, embed src, or raw `lat, lng` coordinate string.
 * Supports:
 * - `24.3792, 88.6225`
 * - `https://www.google.com/maps/@24.3792,88.6225,17z`
 * - `https://www.google.com/maps/place/.../@24.3792,88.6225,...!3d24.3795!4d88.6229`
 * - `https://maps.google.com/?q=24.3792,88.6225`
 * - `https://www.google.com/maps/embed?pb=!1m18!...!2d88.6225!3d24.3792...`
 */
export function parseCoordinatesInput(raw: string): LatLng | null {
  const s = raw.trim();
  if (!s) return null;

  // 1) Raw coordinate pair: "24.3792, 88.6225" or "24.3792 88.6225"
  const rawMatch = /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(s);
  if (rawMatch) {
    const pt = { lat: Number(rawMatch[1]), lng: Number(rawMatch[2]) };
    return isValidLatLng(pt) ? roundLatLng(pt) : null;
  }

  // 2) Google Maps place pin (!3dLAT!4dLNG) — most accurate exact pin in place URLs
  const pinMatch = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(s);
  if (pinMatch) {
    const pt = { lat: Number(pinMatch[1]), lng: Number(pinMatch[2]) };
    if (isValidLatLng(pt)) return roundLatLng(pt);
  }

  // 3) Google Maps embed pb format (!2dLNG!3dLAT)
  const embedMatch = /!2d(-?\d{1,3}\.\d+)!3d(-?\d{1,2}\.\d+)/.exec(s);
  if (embedMatch) {
    const pt = { lat: Number(embedMatch[2]), lng: Number(embedMatch[1]) };
    if (isValidLatLng(pt)) return roundLatLng(pt);
  }

  // 4) @lat,lng in URL path
  const atMatch = /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(s);
  if (atMatch) {
    const pt = { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
    if (isValidLatLng(pt)) return roundLatLng(pt);
  }

  // 5) Query parameters q=lat,lng, ll=lat,lng, query=lat,lng, destination=lat,lng
  const queryMatch = /[?&](?:q|ll|query|destination|center)=(-?\d{1,2}\.\d+)(?:,|%2C)(-?\d{1,3}\.\d+)/i.exec(s);
  if (queryMatch) {
    const pt = { lat: Number(queryMatch[1]), lng: Number(queryMatch[2]) };
    if (isValidLatLng(pt)) return roundLatLng(pt);
  }

  return null;
}

/** Build a Google Maps external navigation link from property to destination. */
export function buildGoogleMapsDirectionsUrl(origin: LatLng, dest: LatLng, mode: TravelMode = 'drive'): string {
  const travelmode = mode === 'walk' ? 'walking' : mode === 'cycle' ? 'bicycling' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest.lat},${dest.lng}&travelmode=${travelmode}`;
}

/** Pick the active route leg for a feature given a preferred mode, falling back cleanly. */
export function selectRouteLeg(
  feature: Pick<MapFeature, 'routes' | 'primaryMode'>,
  preferredMode?: TravelMode
): RouteLeg | null {
  const routes = feature.routes;
  if (!routes) return null;
  if (preferredMode && routes[preferredMode]) return routes[preferredMode]!;
  if (feature.primaryMode && routes[feature.primaryMode]) return routes[feature.primaryMode]!;
  return routes.drive || routes.walk || routes.cycle || null;
}

/** Get the representative anchor point for a geometry when coordinates are already decoded externally. */
export function centroidOfPoints(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  let lat = 0;
  let lng = 0;
  for (const p of points) {
    lat += p.lat;
    lng += p.lng;
  }
  return roundLatLng({ lat: lat / points.length, lng: lng / points.length });
}

/** Format a geometry type into a human-friendly badge label. */
export function geometryLabel(geom: MapGeometry): string {
  switch (geom.type) {
    case 'point':
      return 'Pin';
    case 'line':
      return 'Pathway';
    case 'polygon':
      return 'Structure / Area';
    case 'circle':
      return 'Zone';
  }
}
