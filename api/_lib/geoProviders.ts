import type { DiscoveredPoi, GeocodeResult, LatLng, PoiCategory, RouteLeg, TravelMode } from '../../src/types/geo';
import { MAP_LIMITS } from '../../src/types/geo';
import { encodeGeoJsonLine } from '../../src/lib/geo/encoding';
import { estimateDurationS, haversineDistanceM, isValidLatLng, roundLatLng } from '../../src/lib/geo/measure';

/* ------------------------------------------------------------------
   SERVER-SIDE GEO PROVIDERS (ROUTING, OVERPASS POI DISCOVERY, GEOCODING)
   - Automatically uses OpenRouteService when `ORS_API_KEY` is set
   - Automatically falls back to zero-key FOSSGIS OSRM (dedicated car,
     foot, and bike profiles on live OSM roads), Overpass API, and Photon
   - Includes tight timeouts, failover mirrors, and short TTL caches
------------------------------------------------------------------- */

function readEnv(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[key]?.trim() || '';
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'JonopodPropertiesGIS/1.0 (+https://jonopodproperties.com)',
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/* ── 1. ROUTING ─────────────────────────────────────────────────── */

const ORS_PROFILES: Record<TravelMode, string> = {
  walk: 'foot-walking',
  drive: 'driving-car',
  cycle: 'cycling-regular',
};

const FOSSGIS_URLS: Record<TravelMode, string> = {
  walk: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
  drive: 'https://routing.openstreetmap.de/routed-car/route/v1/driving',
  cycle: 'https://routing.openstreetmap.de/routed-bike/route/v1/bike',
};

async function routeViaOrs(origin: LatLng, dest: LatLng, mode: TravelMode, apiKey: string): Promise<RouteLeg | null> {
  const profile = ORS_PROFILES[mode];
  const url = `https://api.openrouteservice.org/v2/directions/${profile}/geojson`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        coordinates: [
          [origin.lng, origin.lat],
          [dest.lng, dest.lat],
        ],
        instructions: false,
      }),
    },
    9000
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number][] };
      properties?: { summary?: { distance?: number; duration?: number } };
    }>;
  };
  const feat = data.features?.[0];
  const coords = feat?.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const distanceM = Math.round(feat.properties?.summary?.distance ?? haversineDistanceM(origin, dest));
  const durationS = Math.round(feat.properties?.summary?.duration ?? estimateDurationS(distanceM, mode));
  const path = encodeGeoJsonLine(coords, MAP_LIMITS.MAX_ROUTE_POINTS);
  if (!path) return null;
  return {
    mode,
    distanceM,
    durationS: Math.max(60, durationS),
    path,
    provider: 'ors',
    computedAt: new Date().toISOString(),
  };
}

async function routeViaFossgisOsrm(origin: LatLng, dest: LatLng, mode: TravelMode): Promise<RouteLeg | null> {
  const base = FOSSGIS_URLS[mode];
  const coordsParam = `${origin.lng},${origin.lat};${dest.lng},${dest.lat}`;
  const url = `${base}/${coordsParam}?overview=full&geometries=geojson`;
  const res = await fetchWithTimeout(url, {}, 9000);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    code?: string;
    routes?: Array<{
      distance?: number;
      duration?: number;
      geometry?: { coordinates?: [number, number][] };
    }>;
  };
  const route = data.routes?.[0];
  const coords = route?.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const distanceM = Math.round(route.distance ?? haversineDistanceM(origin, dest));
  // OSRM bike speeds are slightly higher than urban rickshaw; blend gently for cycle
  const rawDuration = route.duration ?? estimateDurationS(distanceM, mode);
  const adjustedDuration = mode === 'cycle' ? Math.round(rawDuration * 1.25) : Math.round(rawDuration);
  const path = encodeGeoJsonLine(coords, MAP_LIMITS.MAX_ROUTE_POINTS);
  if (!path) return null;
  return {
    mode,
    distanceM,
    durationS: Math.max(60, adjustedDuration),
    path,
    provider: 'osrm',
    computedAt: new Date().toISOString(),
  };
}

export async function computeRouteServer(
  origin: LatLng,
  dest: LatLng,
  mode: TravelMode
): Promise<RouteLeg | null> {
  if (!isValidLatLng(origin) || !isValidLatLng(dest)) return null;
  const dist = haversineDistanceM(origin, dest);
  if (dist > 35_000) {
    throw new Error('Destination is too far from the property (>35 km).');
  }

  const orsKey = readEnv('ORS_API_KEY');
  if (orsKey) {
    try {
      const orsLeg = await routeViaOrs(origin, dest, mode, orsKey);
      if (orsLeg) return orsLeg;
    } catch {
      // fall through to FOSSGIS OSRM
    }
  }

  try {
    const osrmLeg = await routeViaFossgisOsrm(origin, dest, mode);
    if (osrmLeg) return osrmLeg;
  } catch {
    // ignore
  }
  return null;
}

/* ── 2. OVERPASS POI DISCOVERY ──────────────────────────────────── */

const CATEGORY_OVERPASS_FILTERS: Record<PoiCategory, string[]> = {
  school: ['["amenity"~"^(school|kindergarten)$"]'],
  university: ['["amenity"~"^(university|college)$"]'],
  hospital: ['["amenity"~"^(hospital|clinic|doctors)$"]'],
  pharmacy: ['["amenity"="pharmacy"]'],
  mosque: ['["amenity"="place_of_worship"]["religion"="muslim"]', '["amenity"="place_of_worship"]'],
  market: ['["amenity"="marketplace"]', '["shop"~"^(supermarket|mall|department_store)$"]'],
  park: ['["leisure"~"^(park|garden|playground|stadium)$"]'],
  transit: ['["amenity"="bus_station"]', '["public_transport"="station"]'],
  'bus-stop': ['["highway"="bus_stop"]', '["amenity"="bus_station"]'],
  rail: ['["railway"~"^(station|halt)$"]'],
  bank: ['["amenity"~"^(bank|atm)$"]'],
  restaurant: ['["amenity"~"^(restaurant|cafe|fast_food)$"]'],
  fuel: ['["amenity"="fuel"]'],
  police: ['["amenity"="police"]'],
  govt: ['["office"="government"]', '["amenity"~"^(townhall|courthouse|post_office)$"]'],
  other: ['["tourism"~"^(attraction|museum|viewpoint)$"]', '["amenity"="community_centre"]'],
};

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const poiCache = new Map<string, { items: DiscoveredPoi[]; expiresAt: number }>();

function classifyOsmTags(tags: Record<string, string>, requested: Set<PoiCategory>): PoiCategory {
  const amenity = tags.amenity || '';
  const shop = tags.shop || '';
  const leisure = tags.leisure || '';
  const railway = tags.railway || '';
  const highway = tags.highway || '';
  const office = tags.office || '';

  if (amenity === 'university' || amenity === 'college') return requested.has('university') ? 'university' : 'school';
  if (amenity === 'school' || amenity === 'kindergarten') return 'school';
  if (amenity === 'hospital' || amenity === 'clinic' || amenity === 'doctors') return 'hospital';
  if (amenity === 'pharmacy') return requested.has('pharmacy') ? 'pharmacy' : 'hospital';
  if (amenity === 'place_of_worship') return 'mosque';
  if (amenity === 'marketplace' || ['supermarket', 'mall', 'department_store'].includes(shop)) return 'market';
  if (['park', 'garden', 'playground', 'stadium'].includes(leisure)) return 'park';
  if (railway === 'station' || railway === 'halt') return requested.has('rail') ? 'rail' : 'transit';
  if (highway === 'bus_stop') return requested.has('bus-stop') ? 'bus-stop' : 'transit';
  if (amenity === 'bus_station' || tags.public_transport === 'station') return 'transit';
  if (amenity === 'bank' || amenity === 'atm') return 'bank';
  if (['restaurant', 'cafe', 'fast_food'].includes(amenity)) return 'restaurant';
  if (amenity === 'fuel') return 'fuel';
  if (amenity === 'police') return 'police';
  if (office === 'government' || ['townhall', 'courthouse', 'post_office'].includes(amenity)) return 'govt';
  return 'other';
}

export async function discoverPoisServer(
  center: LatLng,
  radiusM: number,
  categories: PoiCategory[]
): Promise<DiscoveredPoi[]> {
  if (!isValidLatLng(center)) return [];
  const safeRadius = Math.min(MAP_LIMITS.MAX_RADIUS_M, Math.max(MAP_LIMITS.MIN_RADIUS_M, Math.round(radiusM)));
  const cats: PoiCategory[] = categories.length ? categories : ['school', 'hospital', 'mosque', 'market', 'park', 'transit'];
  const cacheKey = `${center.lat.toFixed(3)},${center.lng.toFixed(3)}:${safeRadius}:${[...cats].sort().join(',')}`;

  const cached = poiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const filterClauses = new Set<string>();
  for (const cat of cats) {
    for (const f of CATEGORY_OVERPASS_FILTERS[cat] || []) {
      filterClauses.add(`nwr${f}(around:${safeRadius},${center.lat},${center.lng});`);
    }
  }

  const query = `[out:json][timeout:14];(${Array.from(filterClauses).join('')});out center tags 180;`;

  let elements: Array<{
    type: string;
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
  }> = [];

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: `data=${encodeURIComponent(query)}`,
        },
        14_000
      );
      if (!res.ok) continue;
      const json = (await res.json()) as { elements?: typeof elements };
      if (Array.isArray(json.elements)) {
        elements = json.elements;
        break;
      }
    } catch {
      // try mirror
    }
  }

  const requestedSet = new Set<PoiCategory>(cats);
  const seenKey = new Set<string>();
  const out: DiscoveredPoi[] = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const at = roundLatLng({ lat, lng });
    if (!isValidLatLng(at)) continue;

    const rawEn = (tags['name:en'] || '').trim();
    const rawName = (tags.name || '').trim();
    const rawBn = (tags['name:bn'] || '').trim();
    const isRawBangla = /[\u0980-\u09FF]/.test(rawName);
    const name = rawEn || (!isRawBangla ? rawName : '') || rawBn || rawName;
    const nameBn = rawBn || (isRawBangla && rawName !== name ? rawName : undefined);
    if (!name) continue;

    const category = classifyOsmTags(tags, requestedSet);
    const dedupe = `${name.toLowerCase().replace(/\s+/g, ' ')}|${category}`;
    if (seenKey.has(dedupe)) continue;
    seenKey.add(dedupe);

    const distanceM = Math.round(haversineDistanceM(center, at));
    if (distanceM > safeRadius * 1.05) continue;

    const addressHint = [tags['addr:street'], tags['addr:suburb'], tags['addr:city']].filter(Boolean).join(', ') || undefined;
    out.push({
      ref: `osm:${el.type}/${el.id}`,
      name: name.slice(0, 120),
      ...(nameBn ? { nameBn: nameBn.slice(0, 120) } : {}),
      category,
      at,
      distanceM,
      source: 'osm',
      ...(addressHint ? { addressHint } : {}),
    });
  }

  out.sort((a, b) => a.distanceM - b.distanceM);
  const trimmed = out.slice(0, 120);
  poiCache.set(cacheKey, { items: trimmed, expiresAt: Date.now() + 5 * 60_000 });
  return trimmed;
}

/* ── 3. GEOCODING (SEARCH) ──────────────────────────────────────── */

export async function geocodeServer(
  query: string,
  bias?: LatLng
): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  // Prefer MapTiler Geocoding if key is present
  const maptilerKey = readEnv('MAPTILER_KEY') || readEnv('VITE_MAPTILER_KEY');
  if (maptilerKey) {
    try {
      const prox = bias && isValidLatLng(bias) ? `&proximity=${bias.lng},${bias.lat}` : '';
      const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(q)}.json?key=${encodeURIComponent(maptilerKey)}&country=bd&limit=6${prox}`;
      const res = await fetchWithTimeout(url, {}, 7000);
      if (res.ok) {
        const json = (await res.json()) as {
          features?: Array<{ text?: string; place_name?: string; center?: [number, number] }>;
        };
        const results = (json.features || [])
          .filter((f) => Array.isArray(f.center) && f.center.length >= 2)
          .map((f) => ({
            label: f.text || f.place_name || q,
            sublabel: f.place_name && f.place_name !== f.text ? f.place_name : undefined,
            at: roundLatLng({ lat: f.center![1], lng: f.center![0] }),
          }))
          .filter((r) => isValidLatLng(r.at));
        if (results.length > 0) return results;
      }
    } catch {
      // fall through to Photon
    }
  }

  // Zero-key primary: Photon (fast, OSM-based, location bias)
  try {
    const biasParams = bias && isValidLatLng(bias) ? `&lat=${bias.lat}&lon=${bias.lng}` : '&lat=24.3745&lon=88.6042';
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6${biasParams}`;
    const res = await fetchWithTimeout(url, {}, 7000);
    if (res.ok) {
      const json = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: { name?: string; street?: string; district?: string; city?: string; state?: string; country?: string };
        }>;
      };
      const out: GeocodeResult[] = [];
      for (const f of json.features || []) {
        const coords = f.geometry?.coordinates;
        if (!coords || coords.length < 2) continue;
        const at = roundLatLng({ lat: coords[1], lng: coords[0] });
        if (!isValidLatLng(at)) continue;
        const p = f.properties || {};
        const label = p.name || p.street || p.district || p.city || q;
        const subParts = [p.street, p.district, p.city, p.state, p.country].filter((s) => s && s !== label);
        out.push({ label, sublabel: subParts.slice(0, 3).join(', ') || undefined, at });
      }
      if (out.length > 0) return out;
    }
  } catch {
    // fall through to Nominatim
  }

  // Fallback: Nominatim (OpenStreetMap)
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=bd&limit=6&q=${encodeURIComponent(q)}`;
    const res = await fetchWithTimeout(url, {}, 7000);
    if (res.ok) {
      const json = (await res.json()) as Array<{ display_name?: string; name?: string; lat?: string; lon?: string }>;
      return json
        .map((item) => {
          const at = roundLatLng({ lat: Number(item.lat), lng: Number(item.lon) });
          return {
            label: item.name || (item.display_name || q).split(',')[0],
            sublabel: item.display_name,
            at,
          };
        })
        .filter((r) => isValidLatLng(r.at));
    }
  } catch {
    // ignore
  }

  return [];
}
