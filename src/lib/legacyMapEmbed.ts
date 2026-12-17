/* ------------------------------------------------------------------
   LEGACY GOOGLE MAPS ROUTE & EMBED HELPERS
   Pure utilities for parsing pasted Google Maps links, iframe snippets,
   coordinates (decimal or DMS), or place names into legacy no-key
   Google Maps iframe URLs:
     https://maps.google.com/maps?saddr=FROM&daddr=TO&dirflg=...&output=embed
   Keeps the newer GIS Map Studio completely separate and untouched.
------------------------------------------------------------------- */
import type { Listing, NearbyPlace } from '../types/listing';
import { extractEmbedSrc, isSafeHttpUrl } from './media';

export type LegacyTravelMode = 'drive' | 'walk';
export type LegacyMapType = 'm' | 'k';

export interface ParsedMapPoint {
  /** Ready to pass as `saddr`, `daddr`, or `q` in `maps.google.com/maps?...&output=embed`. */
  query: string;
  /** Pinpoint coordinates when extracted from the link or input. */
  coords?: { lat: number; lng: number };
  /** Human-readable place name if available. */
  label?: string;
  /** True when the input is a shortened Google Maps link (`maps.app.goo.gl` / `goo.gl/maps`). */
  isShortLink?: boolean;
  /** Detected short URL when `isShortLink` is true. */
  shortUrl?: string;
  /** Populated when a directions URL (`/maps/dir/From/To` or `saddr=&daddr=`) is pasted. */
  routeEndpoints?: { from: string; to: string };
}

const SHORT_MAP_HOST_RE = /^(?:maps\.app\.goo\.gl|goo\.gl|g\.co)$/i;
const GOOGLE_HOST_RE = /^(?:(?:www|maps|m)\.)?google\.[a-z.]{2,6}$/i;
const MY_MAPS_PATH_RE = /^\/maps\/d(?:\/u\/\d+)?\/(?:embed|viewer|edit|kml)\b/i;
const MAPS_ENGINE_HOST_RE = /^mapsengine\.google\.[a-z.]{2,6}$/i;
const UNSAFE_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file):/i;

/**
 * Extracts and normalizes a Google My Maps embed URL (`google.com/maps/d/embed?mid=...`).
 * Accepts full `<iframe>` snippets, `/maps/d/embed`, `/maps/d/viewer`, `/maps/d/edit`,
 * `/maps/d/u/0/...`, or legacy `mapsengine.google.com/map/...` links.
 */
export function parseGoogleMyMapsEmbedUrl(raw?: string): string | null {
  if (!raw?.trim()) return null;
  if (!isSafeLegacyMapInput(raw)) return null;
  const extracted = extractEmbedSrc(raw).trim();
  const found = extractEmbeddedHttpUrl(extracted);
  const candidate = found ? found.url : extracted;
  if (!isSafeHttpUrl(candidate)) return null;

  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase();
    const isMyMaps =
      (GOOGLE_HOST_RE.test(host) && MY_MAPS_PATH_RE.test(u.pathname)) ||
      (MAPS_ENGINE_HOST_RE.test(host) && /^\/map\/(?:embed|viewer|edit)\b/i.test(u.pathname));
    if (!isMyMaps) return null;

    const mid = (u.searchParams.get('mid') || '').trim();
    if (!mid) return null;

    const out = new URL('https://www.google.com/maps/d/embed');
    out.searchParams.set('mid', mid);
    for (const keep of ['ehbc', 'noprof', 'll', 'z', 'hl']) {
      const val = u.searchParams.get(keep)?.trim();
      if (val) out.searchParams.set(keep, val);
    }
    return out.toString();
  } catch {
    return null;
  }
}

/** True when the input is a Google My Maps link or `<iframe>` snippet. */
export function isGoogleMyMapsUrl(raw?: string): boolean {
  return parseGoogleMyMapsEmbedUrl(raw) !== null;
}

function isValidLatLngPair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function formatCoords(lat: number, lng: number): string {
  const rLat = Number(lat.toFixed(6));
  const rLng = Number(lng.toFixed(6));
  return `${rLat},${rLng}`;
}

function parseDecimalCoords(text: string): { lat: number; lng: number } | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return isValidLatLngPair(lat, lng) ? { lat, lng } : null;
}

/** Parses DMS coordinates such as `24°22'45.1"N 88°37'22.1"E`. */
function parseDmsCoords(text: string): { lat: number; lng: number } | null {
  const re =
    /(\d{1,3})\s*[°º]\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:\.\d+)?)\s*["″”]?\s*([NS])[\s,]+(\d{1,3})\s*[°º]\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:\.\d+)?)\s*["″”]?\s*([EW])/i;
  const m = text.trim().match(re);
  if (!m) return null;
  let lat = Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600;
  let lng = Number(m[5]) + Number(m[6]) / 60 + Number(m[7]) / 3600;
  if (m[4].toUpperCase() === 'S') lat = -lat;
  if (m[8].toUpperCase() === 'W') lng = -lng;
  return isValidLatLngPair(lat, lng) ? { lat, lng } : null;
}

function safeDecodeSegment(raw: string): string {
  const replaced = raw.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(replaced).trim();
  } catch {
    return replaced.trim();
  }
}

/** Finds an embedded http(s) URL inside pasted share text (e.g. mobile Google Maps share). */
function extractEmbeddedHttpUrl(text: string): { url: string; prefixLabel?: string } | null {
  const m = text.match(/https?:\/\/[^\s"'<>]+/i);
  if (!m) return null;
  const url = m[0].replace(/[),.;]+$/, '');
  const before = text.slice(0, m.index).replace(/[\s\-–—|:]+$/g, '').trim();
  return { url, ...(before ? { prefixLabel: before } : {}) };
}

/** True when the string looks like a shortened Google Maps share URL that needs server redirect expansion. */
export function isShortGoogleMapsUrl(raw?: string): boolean {
  if (!raw?.trim()) return false;
  const candidate = extractEmbedSrc(raw);
  const found = extractEmbeddedHttpUrl(candidate);
  if (!found) return false;
  try {
    const u = new URL(found.url);
    return (u.protocol === 'https:' || u.protocol === 'http:') && SHORT_MAP_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

/** True when a user-supplied legacy map input is safe (rejects javascript:/data: schemes). */
export function isSafeLegacyMapInput(raw?: string): boolean {
  if (!raw?.trim()) return true;
  const extracted = extractEmbedSrc(raw);
  if (UNSAFE_SCHEME_RE.test(raw) || UNSAFE_SCHEME_RE.test(extracted)) return false;
  return true;
}

function parseGoogleMapsUrl(u: URL, prefixLabel?: string): ParsedMapPoint | null {
  const host = u.hostname.toLowerCase();

  // Short share links: maps.app.goo.gl / goo.gl/maps / g.co
  if (SHORT_MAP_HOST_RE.test(host)) {
    return {
      query: prefixLabel || '',
      ...(prefixLabel ? { label: prefixLabel } : {}),
      isShortLink: true,
      shortUrl: u.toString(),
    };
  }

  if (!GOOGLE_HOST_RE.test(host)) {
    return null;
  }

  // Google My Maps links represent full multi-layer maps, not a single From/To point
  if (MY_MAPS_PATH_RE.test(u.pathname)) {
    return null;
  }

  const fullUrl = u.toString();
  const pathname = u.pathname;

  // 1. Directions query parameters: ?saddr=...&daddr=... or /maps/dir/?api=1&origin=...&destination=...
  const saddr = (u.searchParams.get('saddr') || u.searchParams.get('origin') || '').trim();
  const daddr = (u.searchParams.get('daddr') || u.searchParams.get('destination') || '').trim();
  if (saddr && daddr) {
    const fromParsed = parseDecimalCoords(saddr);
    return {
      query: fromParsed ? formatCoords(fromParsed.lat, fromParsed.lng) : saddr,
      ...(fromParsed ? { coords: fromParsed } : { label: saddr }),
      routeEndpoints: { from: saddr, to: daddr },
    };
  }

  // 2. Path-based directions: /maps/dir/Origin/Destination/...
  const dirMatch = pathname.match(/\/maps\/dir\/([^/]+)\/([^/]+)/i);
  if (dirMatch) {
    const segFrom = safeDecodeSegment(dirMatch[1]);
    const segTo = safeDecodeSegment(dirMatch[2]);
    if (segFrom && segTo && !segFrom.startsWith('@') && !segTo.startsWith('@') && !segFrom.startsWith('data=')) {
      const fromCoords = parseDecimalCoords(segFrom) || parseDmsCoords(segFrom);
      return {
        query: fromCoords ? formatCoords(fromCoords.lat, fromCoords.lng) : segFrom,
        ...(fromCoords ? { coords: fromCoords } : { label: segFrom }),
        routeEndpoints: { from: segFrom, to: segTo },
      };
    }
  }

  // 3. Extract human-readable place name if present in /maps/place/<name> or /maps/search/<name> or pb !2s<name>
  let placeLabel: string | undefined = prefixLabel;
  const placeSegMatch = pathname.match(/\/maps\/(?:place|search)\/([^/]+)/i);
  if (placeSegMatch) {
    const decoded = safeDecodeSegment(placeSegMatch[1]);
    if (decoded && !decoded.startsWith('@') && !decoded.startsWith('data=')) {
      // If the segment itself is DMS or decimal coords, parse it as coords rather than display label
      if (!parseDecimalCoords(decoded) && !parseDmsCoords(decoded)) {
        placeLabel = decoded;
      }
    }
  }

  // 4. Google Maps embed `pb=` parameter: `!2d<lng>!3d<lat>` and optional `!2s<place>`
  const pb = u.searchParams.get('pb');
  if (pb) {
    const pbLabelMatch = pb.match(/!2s([^!]+)/);
    if (pbLabelMatch && !placeLabel) {
      const decoded = safeDecodeSegment(pbLabelMatch[1]);
      if (decoded && !/^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(decoded)) {
        placeLabel = decoded;
      }
    }
    const pbCoordMatch = pb.match(/!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/);
    if (pbCoordMatch) {
      const lng = Number(pbCoordMatch[1]);
      const lat = Number(pbCoordMatch[2]);
      if (isValidLatLngPair(lat, lng)) {
        return {
          query: formatCoords(lat, lng),
          coords: { lat, lng },
          ...(placeLabel ? { label: placeLabel } : {}),
        };
      }
    }
  }

  // 5. Exact pin coordinates inside Google Maps data parameter: `!8m2!3d<lat>!4d<lng>` (preferred) or last `!3d<lat>!4d<lng>`
  const pin8m2 = fullUrl.match(/!8m2!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin8m2) {
    const lat = Number(pin8m2[1]);
    const lng = Number(pin8m2[2]);
    if (isValidLatLngPair(lat, lng)) {
      return {
        query: formatCoords(lat, lng),
        coords: { lat, lng },
        ...(placeLabel ? { label: placeLabel } : {}),
      };
    }
  }

  const all3d4d = Array.from(fullUrl.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g));
  if (all3d4d.length > 0) {
    const last = all3d4d[all3d4d.length - 1];
    const lat = Number(last[1]);
    const lng = Number(last[2]);
    if (isValidLatLngPair(lat, lng)) {
      return {
        query: formatCoords(lat, lng),
        coords: { lat, lng },
        ...(placeLabel ? { label: placeLabel } : {}),
      };
    }
  }

  // 6. Query parameters: q, query, ll, center, destination, daddr, saddr
  for (const key of ['q', 'query', 'll', 'center', 'destination', 'daddr', 'saddr']) {
    const val = (u.searchParams.get(key) || '').trim();
    if (!val) continue;
    const dec = parseDecimalCoords(val) || parseDmsCoords(val);
    if (dec) {
      return {
        query: formatCoords(dec.lat, dec.lng),
        coords: dec,
        ...(placeLabel ? { label: placeLabel } : {}),
      };
    }
    // Strip optional "loc:" prefix used by some Google Maps links (e.g. ?q=loc:24.37,88.62)
    if (/^loc:/i.test(val)) {
      const locDec = parseDecimalCoords(val.slice(4));
      if (locDec) {
        return {
          query: formatCoords(locDec.lat, locDec.lng),
          coords: locDec,
          ...(placeLabel ? { label: placeLabel } : {}),
        };
      }
    }
    return {
      query: val,
      label: placeLabel || val,
    };
  }

  // 7. DMS or decimal coordinates directly in `/maps/place/<coords>`
  if (placeSegMatch) {
    const decoded = safeDecodeSegment(placeSegMatch[1]);
    const segCoords = parseDecimalCoords(decoded) || parseDmsCoords(decoded);
    if (segCoords) {
      return {
        query: formatCoords(segCoords.lat, segCoords.lng),
        coords: segCoords,
        ...(placeLabel ? { label: placeLabel } : {}),
      };
    }
  }

  // 8. Viewport coordinates `@lat,lng,zoom`
  const atMatch = fullUrl.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/);
  const isSearchPath = /\/maps\/search\//i.test(pathname);
  if (atMatch && !isSearchPath) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLngPair(lat, lng)) {
      return {
        query: formatCoords(lat, lng),
        coords: { lat, lng },
        ...(placeLabel ? { label: placeLabel } : {}),
      };
    }
  }

  // 9. Named place or search segment fallback
  if (placeLabel) {
    return {
      query: placeLabel,
      label: placeLabel,
    };
  }

  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLngPair(lat, lng)) {
      return {
        query: formatCoords(lat, lng),
        coords: { lat, lng },
      };
    }
  }

  return null;
}

/**
 * Parses any user-supplied Google Maps link, iframe snippet, coordinates,
 * or plain location name into a clean legacy-embed-ready endpoint.
 */
export function parseGoogleMapInput(raw?: string): ParsedMapPoint | null {
  if (!raw || !raw.trim()) return null;
  if (!isSafeLegacyMapInput(raw)) return null;

  const trimmed = extractEmbedSrc(raw).trim();
  if (!trimmed) return null;

  // Direct decimal or DMS coordinates
  const directCoords = parseDecimalCoords(trimmed) || parseDmsCoords(trimmed);
  if (directCoords) {
    return {
      query: formatCoords(directCoords.lat, directCoords.lng),
      coords: directCoords,
    };
  }

  // Check if input is or contains an http(s) URL
  const embedded = extractEmbeddedHttpUrl(trimmed);
  if (embedded) {
    if (isGoogleMyMapsUrl(embedded.url)) return null;
    try {
      const u = new URL(embedded.url);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        const parsed = parseGoogleMapsUrl(u, embedded.prefixLabel);
        if (parsed) return parsed;
      }
    } catch {
      // fall through to plain text if URL was malformed
    }
  }

  // Plain address or landmark name (e.g. "Rajshahi Railway Station", "Shaheb Bazar, Rajshahi")
  return {
    query: trimmed,
    label: trimmed,
  };
}

function mercatorY(lat: number): number {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const rad = (clamped * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

export interface LegacyRouteZoomOptions {
  /** Approximate iframe dimensions in CSS pixels (used to ensure full route + UI card fit). */
  viewport?: { width: number; height: number };
  /** Optional travel time in minutes (used to estimate span when endpoints lack coordinates). */
  estimatedMinutes?: number;
  /** Travel mode for time-based fallback distance estimation. */
  mode?: LegacyTravelMode;
}

/**
 * Computes an integer Google Maps `z=` zoom level that guarantees the entire
 * route (plus road curvature and Google's top-left directions overlay card)
 * fits comfortably inside the iframe without clipping.
 */
export function computeLegacyRouteZoom(
  fromCoords?: { lat: number; lng: number },
  toCoords?: { lat: number; lng: number },
  opts?: LegacyRouteZoomOptions
): number {
  const viewW = Math.max(240, opts?.viewport?.width ?? 760);
  const viewH = Math.max(240, opts?.viewport?.height ?? 560);

  // Reserve generous margins for Google's top-left directions card, A/B markers, and road detours
  const usableW = Math.max(120, Math.min(viewW * 0.5, viewW - 220));
  const usableH = Math.max(110, Math.min(viewH * 0.44, viewH - 250));
  const DETOUR_FACTOR = 1.55;

  if (fromCoords && toCoords) {
    let dx = Math.abs(toCoords.lng - fromCoords.lng) / 360;
    if (dx > 0.5) dx = 1 - dx;
    const dy = Math.abs(mercatorY(toCoords.lat) - mercatorY(fromCoords.lat));
    const diag = Math.hypot(dx, dy);

    if (diag < 1e-7) return 16;

    // Give near-horizontal or near-vertical routes cross-axis breathing room for road bends
    const effX = Math.max(dx, diag * 0.35);
    const effY = Math.max(dy, diag * 0.35);

    const zX = Math.log2(usableW / (effX * 256 * DETOUR_FACTOR));
    const zY = Math.log2(usableH / (effY * 256 * DETOUR_FACTOR));
    const zoom = Math.floor(Math.min(zX, zY));
    return Math.max(4, Math.min(16, zoom));
  }

  // Fallback when endpoints are plain place names without coordinates
  if (typeof opts?.estimatedMinutes === 'number' && Number.isFinite(opts.estimatedMinutes) && opts.estimatedMinutes > 0) {
    const metersPerMin = opts.mode === 'walk' ? 85 : 480;
    const estDistM = Math.max(150, opts.estimatedMinutes * metersPerMin);
    const metersPerPxZ0 = 156543.03392 * 0.91; // ~24° latitude
    const minUsablePx = Math.min(usableW, usableH);
    const zoom = Math.floor(Math.log2((minUsablePx * metersPerPxZ0) / (estDistM * DETOUR_FACTOR)));
    return Math.max(9, Math.min(15, zoom));
  }

  // Safe city-wide default for plain-text routes without coordinates or travel time
  return viewW < 480 ? 12 : 13;
}

/**
 * Builds the legacy no-API-key Google Maps directions iframe URL:
 *   https://maps.google.com/maps?saddr=FROM&daddr=TO&dirflg=d|w&z=ZOOM&output=embed
 */
export function buildLegacyRouteEmbedUrl(
  fromRaw?: string,
  toRaw?: string,
  opts?: {
    mode?: LegacyTravelMode;
    mapType?: LegacyMapType;
    zoom?: number;
    viewport?: { width: number; height: number };
    estimatedMinutes?: number;
  }
): string | null {
  const from = parseGoogleMapInput(fromRaw);
  const to = parseGoogleMapInput(toRaw);
  if (!from || !to || from.isShortLink || to.isShortLink || !from.query || !to.query) {
    return null;
  }

  const zoom =
    typeof opts?.zoom === 'number' && Number.isFinite(opts.zoom)
      ? Math.max(3, Math.min(20, Math.round(opts.zoom)))
      : computeLegacyRouteZoom(from.coords, to.coords, {
          viewport: opts?.viewport,
          estimatedMinutes: opts?.estimatedMinutes,
          mode: opts?.mode,
        });

  const params = new URLSearchParams();
  params.set('saddr', from.query);
  params.set('daddr', to.query);
  if (opts?.mode === 'walk') {
    params.set('dirflg', 'w');
  } else if (opts?.mode === 'drive') {
    params.set('dirflg', 'd');
  }
  if (opts?.mapType === 'k') {
    params.set('t', 'k');
  }
  params.set('z', String(zoom));
  params.set('output', 'embed');

  return `https://maps.google.com/maps?${params.toString()}`;
}

/**
 * Builds a legacy single-pin Google Maps embed URL (`?q=...&output=embed`).
 */
export function buildLegacyPinEmbedUrl(
  locationRaw?: string,
  opts?: { mapType?: LegacyMapType }
): string | null {
  const parsed = parseGoogleMapInput(locationRaw);
  if (!parsed || parsed.isShortLink || !parsed.query) return null;

  const params = new URLSearchParams();
  params.set('q', parsed.query);
  if (opts?.mapType === 'k') {
    params.set('t', 'k');
  }
  params.set('output', 'embed');
  return `https://maps.google.com/maps?${params.toString()}`;
}

/**
 * Normalizes a legacy `mapEmbedUrl` into an iframe-safe embed URL.
 * - Keeps existing `/maps/embed?...` and `?output=embed` URLs as-is.
 * - Converts pasted regular Google Maps share links into an embeddable URL.
 */
export function normalizeLegacyEmbedUrl(
  rawUrl?: string,
  opts?: { mapType?: LegacyMapType; viewport?: { width: number; height: number } }
): string | null {
  if (!rawUrl?.trim()) return null;
  const src = extractEmbedSrc(rawUrl);
  if (!isSafeHttpUrl(src)) return null;

  // Google My Maps embed / viewer / edit links (e.g. google.com/maps/d/embed?mid=...)
  const myMapsUrl = parseGoogleMyMapsEmbedUrl(src);
  if (myMapsUrl) {
    return myMapsUrl;
  }

  try {
    const u = new URL(src);
    const host = u.hostname.toLowerCase();
    const isGoogle = GOOGLE_HOST_RE.test(host);

    if (isGoogle) {
      // Already a proper embed endpoint
      if (u.pathname.includes('/maps/embed')) {
        const pb = u.searchParams.get('pb');
        if (pb && /!5e[01]\b/.test(pb)) {
          u.searchParams.set('pb', pb.replace(/!5e[01]\b/, opts?.mapType === 'k' ? '!5e1' : '!5e0'));
        }
        return u.toString();
      }
      if (u.searchParams.get('output') === 'embed') {
        if (opts?.mapType === 'k') {
          u.searchParams.set('t', 'k');
        } else {
          u.searchParams.delete('t');
        }
        // Ensure legacy route embeds without explicit zoom fit the full route cleanly
        const saddr = u.searchParams.get('saddr')?.trim();
        const daddr = u.searchParams.get('daddr')?.trim();
        if (saddr && daddr && !u.searchParams.get('z')) {
          const fromParsed = parseGoogleMapInput(saddr);
          const toParsed = parseGoogleMapInput(daddr);
          const z = computeLegacyRouteZoom(fromParsed?.coords, toParsed?.coords, {
            viewport: opts?.viewport,
          });
          u.searchParams.set('z', String(z));
        }
        return u.toString();
      }
      // Regular Google Maps URL pasted into embed field → convert cleanly
      const parsed = parseGoogleMapInput(src);
      if (parsed?.routeEndpoints) {
        return buildLegacyRouteEmbedUrl(parsed.routeEndpoints.from, parsed.routeEndpoints.to, {
          mapType: opts?.mapType,
          viewport: opts?.viewport,
        });
      }
      if (parsed && !parsed.isShortLink && parsed.query) {
        return buildLegacyPinEmbedUrl(parsed.query, opts);
      }
      return null;
    }
  } catch {
    return null;
  }

  return src;
}

/**
 * Builds an external clickable Google Maps Directions URL for turn-by-turn navigation.
 */
export function buildExternalDirectionsUrl(
  fromRaw?: string,
  toRaw?: string,
  mode: LegacyTravelMode = 'drive'
): string | null {
  const from = parseGoogleMapInput(fromRaw);
  const to = parseGoogleMapInput(toRaw);
  if (!from || !to || from.isShortLink || to.isShortLink || !from.query || !to.query) {
    return null;
  }

  const params = new URLSearchParams();
  params.set('api', '1');
  params.set('origin', from.query);
  params.set('destination', to.query);
  params.set('travelmode', mode === 'walk' ? 'walking' : 'driving');
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Resolves the property's origin ("From") input for legacy route rendering.
 * Priority: explicit `location.mapFrom` -> parsed `location.mapEmbedUrl` ->
 * canonical `location.geo` -> address/area/city string.
 */
export function resolveLegacyPropertyFrom(listing: Listing): string | undefined {
  if (listing.location.mapFrom?.trim()) {
    return listing.location.mapFrom.trim();
  }
  if (listing.location.mapEmbedUrl?.trim()) {
    const fromEmbed = parseGoogleMapInput(listing.location.mapEmbedUrl);
    if (fromEmbed && !fromEmbed.isShortLink && fromEmbed.query) {
      return fromEmbed.query;
    }
  }
  if (
    listing.location.geo &&
    Number.isFinite(listing.location.geo.lat) &&
    Number.isFinite(listing.location.geo.lng)
  ) {
    return formatCoords(listing.location.geo.lat, listing.location.geo.lng);
  }
  const parts = [listing.location.address, listing.location.area, listing.location.city]
    .map((s) => s?.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

/**
 * Resolves a nearby place's destination ("To") input for legacy route rendering.
 * Uses the admin's pasted Google Maps link (`place.mapUrl`) when set, falling back
 * to `"Place Name, City"`.
 */
export function resolveNearbyDestination(place: NearbyPlace, city?: string): string | undefined {
  if (place.mapUrl?.trim()) {
    return place.mapUrl.trim();
  }
  const name = place.name.trim();
  if (!name) return undefined;
  const cleanCity = city?.trim();
  if (cleanCity && !name.toLowerCase().includes(cleanCity.toLowerCase())) {
    return `${name}, ${cleanCity}`;
  }
  return name;
}

/** Short display summary of a parsed Google Maps input for admin feedback badges. */
export function summarizeParsedPoint(parsed: ParsedMapPoint | null): string | null {
  if (!parsed) return null;
  if (parsed.isShortLink) return 'Short link (expand to extract exact pin)';
  if (parsed.routeEndpoints) {
    return `Route: ${parsed.routeEndpoints.from} → ${parsed.routeEndpoints.to}`;
  }
  if (parsed.coords) {
    const coordStr = `${parsed.coords.lat.toFixed(5)}, ${parsed.coords.lng.toFixed(5)}`;
    return parsed.label ? `${parsed.label} (${coordStr})` : `Pin: ${coordStr}`;
  }
  return parsed.label || parsed.query;
}
