import { getGoogleMapsTilesKey, getMapTilerKey } from './config';

/* ------------------------------------------------------------------
   GOOGLE MAP TILES API SESSION MANAGER & 3-TIER CIRCUIT BREAKER
   Cascade order:
   1. Google Map Tiles API (`google`) — crisp 2x Retina Satellite & Roadmap
   2. MapTiler (`maptiler`)           — vector Streets/Light & Hybrid Satellite
   3. OpenFreeMap + Esri (`open`)     — keyless fallback (always available)

   If Google hits quota (HTTP 429), billing/referrer error (HTTP 403),
   or network failure, the circuit breaker trips cleanly for 15 minutes
   and automatically downgrades to MapTiler (or Open/Esri) with zero
   broken tiles or repeated failed requests.
------------------------------------------------------------------- */

export type TileProviderTier = 'google' | 'maptiler' | 'open';
export type GoogleMapKind = 'roadmap' | 'satellite';

interface CachedSession {
  session: string;
  expiryMs: number;
  tileWidth: number;
}

const SESSION_STORAGE_PREFIX = 'jonopod_google_tile_session_v1_';
const BREAKER_STORAGE_PREFIX = 'jonopod_tile_breaker_v1_';
const BREAKER_COOLDOWN_MS = 15 * 60_000; // 15 minutes
const EXPIRY_SAFETY_MARGIN_MS = 5 * 60_000; // refresh 5 min before expiry

const memorySessions = new Map<string, CachedSession>();
const inFlightSessions = new Map<string, Promise<CachedSession | null>>();
const memoryBreakers = new Map<TileProviderTier, number>();

function keyFingerprint(key: string): string {
  return key.slice(-8);
}

/* ── Circuit Breaker Helpers ────────────────────────────────────── */

export function isTierBlocked(tier: TileProviderTier): boolean {
  if (tier === 'open') return false;
  const now = Date.now();
  const memUntil = memoryBreakers.get(tier) || 0;
  if (memUntil > now) return true;

  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(`${BREAKER_STORAGE_PREFIX}${tier}`);
      const until = raw ? Number(raw) : 0;
      if (Number.isFinite(until) && until > now) {
        memoryBreakers.set(tier, until);
        return true;
      }
    } catch {
      // ignore storage errors
    }
  }
  return false;
}

export function tripTierCircuitBreaker(tier: TileProviderTier, reason?: string): void {
  if (tier === 'open') return;
  const until = Date.now() + BREAKER_COOLDOWN_MS;
  memoryBreakers.set(tier, until);
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(`${BREAKER_STORAGE_PREFIX}${tier}`, String(until));
    } catch {
      // ignore
    }
  }
  if (reason) {
    console.warn(`[GIS Map] Switched off "${tier}" tile provider (${reason}); falling back automatically.`);
  }
}

export function resetTileCircuitBreakers(): void {
  memoryBreakers.clear();
  memorySessions.clear();
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(`${BREAKER_STORAGE_PREFIX}google`);
      sessionStorage.removeItem(`${BREAKER_STORAGE_PREFIX}maptiler`);
    } catch {
      // ignore
    }
  }
}

/** Return the ordered list of currently eligible provider tiers. */
export function getAvailableTileTiers(): TileProviderTier[] {
  const tiers: TileProviderTier[] = [];
  if (getGoogleMapsTilesKey() && !isTierBlocked('google')) {
    tiers.push('google');
  }
  if (getMapTilerKey() && !isTierBlocked('maptiler')) {
    tiers.push('maptiler');
  }
  tiers.push('open');
  return tiers;
}

/* ── Google Map Tiles `createSession` Client ────────────────────── */

function readCachedSession(cacheKey: string): CachedSession | null {
  const now = Date.now();
  const mem = memorySessions.get(cacheKey);
  if (mem && mem.expiryMs - EXPIRY_SAFETY_MARGIN_MS > now) {
    return mem;
  }

  if (typeof sessionStorage !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(`${SESSION_STORAGE_PREFIX}${cacheKey}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedSession;
        if (parsed?.session && typeof parsed.expiryMs === 'number' && parsed.expiryMs - EXPIRY_SAFETY_MARGIN_MS > now) {
          memorySessions.set(cacheKey, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function writeCachedSession(cacheKey: string, data: CachedSession): void {
  memorySessions.set(cacheKey, data);
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(`${SESSION_STORAGE_PREFIX}${cacheKey}`, JSON.stringify(data));
    } catch {
      // ignore
    }
  }
}

export function clearGoogleTileSessionCache(): void {
  memorySessions.clear();
  if (typeof sessionStorage !== 'undefined') {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SESSION_STORAGE_PREFIX)) {
          sessionStorage.removeItem(k);
        }
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Fetch or reuse a Google Map Tiles API 2D session token.
 * Uses `scaleFactor2x` + `highDpi: true` (512x512 Retina tiles rendered at 256 CSS px)
 * for sharp zoom-in quality over Bangladesh while conserving tile quota.
 * Returns `null` (and trips the circuit breaker) on quota/auth/network failure.
 */
export async function getGoogleTileSession(kind: GoogleMapKind): Promise<CachedSession | null> {
  const apiKey = getGoogleMapsTilesKey();
  if (!apiKey || isTierBlocked('google')) return null;

  const cacheKey = `${kind}_${keyFingerprint(apiKey)}`;
  const cached = readCachedSession(cacheKey);
  if (cached) return cached;

  const existingPromise = inFlightSessions.get(cacheKey);
  if (existingPromise) return existingPromise;

  const body =
    kind === 'satellite'
      ? {
          mapType: 'satellite',
          layerTypes: ['layerRoadmap'],
          scale: 'scaleFactor2x',
          highDpi: true,
          language: 'en-US',
          region: 'BD',
        }
      : {
          mapType: 'roadmap',
          scale: 'scaleFactor2x',
          highDpi: true,
          language: 'en-US',
          region: 'BD',
        };

  const promise = (async (): Promise<CachedSession | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(
        `https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        tripTierCircuitBreaker('google', `createSession HTTP ${res.status}`);
        return null;
      }

      const json = (await res.json()) as {
        session?: string;
        expiry?: string | number;
        tileWidth?: number;
      };

      if (!json.session) {
        tripTierCircuitBreaker('google', 'missing session token');
        return null;
      }

      // Google returns expiry as Unix epoch seconds string (e.g. "1798537275") or ISO string
      let expiryMs = Date.now() + 12 * 3600_000;
      if (json.expiry !== undefined) {
        const asNum = Number(json.expiry);
        if (Number.isFinite(asNum) && asNum > 1_000_000_000) {
          expiryMs = asNum < 10_000_000_000 ? asNum * 1000 : asNum;
        } else {
          const parsedDate = Date.parse(String(json.expiry));
          if (Number.isFinite(parsedDate)) expiryMs = parsedDate;
        }
      }

      const result: CachedSession = {
        session: json.session,
        expiryMs,
        tileWidth: typeof json.tileWidth === 'number' ? json.tileWidth : 512,
      };
      writeCachedSession(cacheKey, result);
      return result;
    } catch (err) {
      tripTierCircuitBreaker('google', err instanceof Error ? err.message : 'network error');
      return null;
    } finally {
      clearTimeout(timer);
      inFlightSessions.delete(cacheKey);
    }
  })();

  inFlightSessions.set(cacheKey, promise);
  return promise;
}
