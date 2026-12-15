import type { DiscoveredPoi, GeocodeResult, LatLng, PoiCategory, RouteLeg, TravelMode } from '../../types/geo';
import { MAP_LIMITS } from '../../types/geo';
import { loadFirebase } from '../firebase';
import { encodeGeoJsonLine } from './encoding';
import { estimateDurationS, haversineDistanceM, isValidLatLng, roundLatLng } from './measure';

/* ------------------------------------------------------------------
   CLIENT GEO PROVIDER ABSTRACTION
   All editor network calls go through our admin-authenticated Vercel
   serverless routes (`/api/geo/*`) first so keys stay server-side.
   If `/api/geo/*` is unavailable (e.g., static `vite preview` without
   serverless middleware), falls back cleanly to zero-key open endpoints
   (FOSSGIS OSRM, Overpass, Photon) so the editor remains operational.
------------------------------------------------------------------- */

async function getAdminToken(): Promise<string | null> {
  try {
    const fb = await loadFirebase();
    const user = fb.auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

const FOSSGIS_URLS: Record<TravelMode, string> = {
  walk: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
  drive: 'https://routing.openstreetmap.de/routed-car/route/v1/driving',
  cycle: 'https://routing.openstreetmap.de/routed-bike/route/v1/bike',
};

async function directRouteFallback(origin: LatLng, destination: LatLng, mode: TravelMode): Promise<RouteLeg | null> {
  const base = FOSSGIS_URLS[mode];
  const url = `${base}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    routes?: Array<{ distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }>;
  };
  const route = data.routes?.[0];
  const coords = route?.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const distanceM = Math.round(route.distance ?? haversineDistanceM(origin, destination));
  const rawDuration = route.duration ?? estimateDurationS(distanceM, mode);
  const durationS = Math.max(60, mode === 'cycle' ? Math.round(rawDuration * 1.25) : Math.round(rawDuration));
  const path = encodeGeoJsonLine(coords, MAP_LIMITS.MAX_ROUTE_POINTS);
  if (!path) return null;
  return {
    mode,
    distanceM,
    durationS,
    path,
    provider: 'osrm',
    computedAt: new Date().toISOString(),
  };
}

/** Compute a road/walk/rickshaw pathway from property center to a destination. */
export async function computeRoute(
  origin: LatLng,
  destination: LatLng,
  mode: TravelMode
): Promise<RouteLeg | null> {
  const token = await getAdminToken();
  if (token) {
    try {
      const res = await fetch('/api/geo/route', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ origin, destination, mode }),
      });
      if (res.ok) {
        const json = (await res.json()) as { route?: RouteLeg };
        if (json.route) return json.route;
      }
      if (res.status !== 404 && res.status !== 405 && res.status < 500) {
        // Explicit client/auth error
        const errBody = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 429) {
          throw new Error(errBody?.error || 'Routing request denied.');
        }
      }
    } catch (err) {
      if (err instanceof Error && /denied|rate|limit/i.test(err.message)) throw err;
      // Fallback below for local static preview
    }
  }

  try {
    return await directRouteFallback(origin, destination, mode);
  } catch {
    return null;
  }
}

/** Discover nearby real OSM locations within `radiusM` of `center`. */
export async function discoverNearbyPois(
  center: LatLng,
  radiusM: number,
  categories: PoiCategory[]
): Promise<DiscoveredPoi[]> {
  const token = await getAdminToken();
  if (token) {
    try {
      const res = await fetch('/api/geo/pois', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ center, radiusM, categories }),
      });
      if (res.ok) {
        const json = (await res.json()) as { pois?: DiscoveredPoi[] };
        return json.pois ?? [];
      }
      if (res.status === 401 || res.status === 429) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || 'Discovery request failed.');
      }
    } catch (err) {
      if (err instanceof Error && /auth|rate|limit/i.test(err.message)) throw err;
    }
  }

  // Fallback directly to Overpass API (public OSM, CORS enabled) when serverless API isn't mounted
  const safeRadius = Math.min(MAP_LIMITS.MAX_RADIUS_M, Math.max(MAP_LIMITS.MIN_RADIUS_M, Math.round(radiusM)));
  const cats: PoiCategory[] = categories.length ? categories : ['school', 'hospital', 'mosque', 'market', 'park', 'transit'];
  const clauseMap: Record<PoiCategory, string[]> = {
    school: ['["amenity"~"^(school|kindergarten)$"]'],
    university: ['["amenity"~"^(university|college)$"]'],
    hospital: ['["amenity"~"^(hospital|clinic|doctors)$"]'],
    pharmacy: ['["amenity"="pharmacy"]'],
    mosque: ['["amenity"="place_of_worship"]'],
    market: ['["amenity"="marketplace"]', '["shop"~"^(supermarket|mall)$"]'],
    park: ['["leisure"~"^(park|garden|playground)$"]'],
    transit: ['["amenity"="bus_station"]', '["public_transport"="station"]'],
    'bus-stop': ['["highway"="bus_stop"]'],
    rail: ['["railway"~"^(station|halt)$"]'],
    bank: ['["amenity"~"^(bank|atm)$"]'],
    restaurant: ['["amenity"~"^(restaurant|cafe)$"]'],
    fuel: ['["amenity"="fuel"]'],
    police: ['["amenity"="police"]'],
    govt: ['["office"="government"]', '["amenity"~"^(townhall|post_office)$"]'],
    other: ['["tourism"~"^(attraction|museum)$"]'],
  };
  const clauses = new Set<string>();
  for (const cat of cats) {
    for (const f of clauseMap[cat] || []) {
      clauses.add(`nwr${f}(around:${safeRadius},${center.lat},${center.lng});`);
    }
  }
  const q = `[out:json][timeout:14];(${Array.from(clauses).join('')});out center tags 120;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: `data=${encodeURIComponent(q)}`,
  });
  if (!res.ok) throw new Error('Unable to reach OpenStreetMap discovery service.');
  const json = (await res.json()) as {
    elements?: Array<{
      type: string;
      id: number;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  };
  const seen = new Set<string>();
  const out: DiscoveredPoi[] = [];
  for (const el of json.elements || []) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const at = roundLatLng({ lat, lng });
    if (!isValidLatLng(at)) continue;
    const rawEn = (tags['name:en'] || '').trim();
    const rawName = (tags.name || '').trim();
    const rawBn = (tags['name:bn'] || '').trim();
    const isBn = /[\u0980-\u09FF]/.test(rawName);
    const name = rawEn || (!isBn ? rawName : '') || rawBn || rawName;
    const nameBn = rawBn || (isBn && rawName !== name ? rawName : undefined);
    if (!name) continue;
    const cat: PoiCategory =
      tags.amenity === 'university' || tags.amenity === 'college'
        ? cats.includes('university') ? 'university' : 'school'
        : tags.amenity === 'school' || tags.amenity === 'kindergarten'
          ? 'school'
          : tags.amenity === 'hospital' || tags.amenity === 'clinic' || tags.amenity === 'doctors'
            ? 'hospital'
            : tags.amenity === 'pharmacy'
              ? cats.includes('pharmacy') ? 'pharmacy' : 'hospital'
              : tags.amenity === 'place_of_worship'
                ? 'mosque'
                : tags.amenity === 'marketplace' || tags.shop === 'supermarket' || tags.shop === 'mall'
                  ? 'market'
                  : tags.leisure === 'park' || tags.leisure === 'garden' || tags.leisure === 'playground'
                    ? 'park'
                    : tags.railway === 'station' || tags.railway === 'halt'
                      ? cats.includes('rail') ? 'rail' : 'transit'
                      : tags.highway === 'bus_stop'
                        ? cats.includes('bus-stop') ? 'bus-stop' : 'transit'
                        : tags.amenity === 'bank' || tags.amenity === 'atm'
                          ? 'bank'
                          : tags.amenity === 'restaurant' || tags.amenity === 'cafe'
                            ? 'restaurant'
                            : tags.amenity === 'fuel'
                              ? 'fuel'
                              : tags.amenity === 'police'
                                ? 'police'
                                : tags.office === 'government'
                                  ? 'govt'
                                  : 'other';
    const key = `${name.toLowerCase()}|${cat}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      ref: `osm:${el.type}/${el.id}`,
      name: name.slice(0, 120),
      ...(nameBn ? { nameBn: nameBn.slice(0, 120) } : {}),
      category: cat,
      at,
      distanceM: Math.round(haversineDistanceM(center, at)),
      source: 'osm',
    });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

/** Search addresses and landmarks (biased around optional center coordinates). */
export async function geocodeAddress(query: string, bias?: LatLng): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const token = await getAdminToken();
  if (token) {
    try {
      const qs = new URLSearchParams({ q });
      if (bias && isValidLatLng(bias)) {
        qs.set('lat', String(bias.lat));
        qs.set('lng', String(bias.lng));
      }
      const res = await fetch(`/api/geo/geocode?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { results?: GeocodeResult[] };
        return json.results ?? [];
      }
    } catch {
      // fallback below
    }
  }

  try {
    const biasParams = bias && isValidLatLng(bias) ? `&lat=${bias.lat}&lon=${bias.lng}` : '&lat=24.3745&lon=88.6042';
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6${biasParams}`);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: { name?: string; street?: string; district?: string; city?: string; country?: string };
      }>;
    };
    const out: GeocodeResult[] = [];
    for (const f of json.features || []) {
      const c = f.geometry?.coordinates;
      if (!c || c.length < 2) continue;
      const at = roundLatLng({ lat: c[1], lng: c[0] });
      if (!isValidLatLng(at)) continue;
      const p = f.properties || {};
      const label = p.name || p.street || p.district || p.city || q;
      const sub = [p.street, p.district, p.city, p.country].filter((s) => s && s !== label).slice(0, 3).join(', ');
      out.push({ label, sublabel: sub || undefined, at });
    }
    return out;
  } catch {
    return [];
  }
}
