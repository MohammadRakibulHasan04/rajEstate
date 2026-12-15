/* ------------------------------------------------------------------
   GIS MAP FEATURE FLAG & PROVIDER CONFIGURATION
   Instant rollback switch:
   - Set `VITE_ENABLE_GIS_MAP=false` in `.env` (or flip
     `GIS_MAP_FEATURE_FLAG = false` below) to revert both the public
     property page and admin editor back to the original ProximityRings
     + Google Maps embed iframe view without losing any saved data.
------------------------------------------------------------------- */

/** Master compile-time kill-switch for instant rollback. */
export const GIS_MAP_FEATURE_FLAG = true;

/** Runtime check combining the code switch and optional env override. */
export function isGisMapEnabled(): boolean {
  if (!GIS_MAP_FEATURE_FLAG) return false;
  try {
    const raw = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ENABLE_GIS_MAP;
    if (typeof raw === 'string' && raw.trim().toLowerCase() === 'false') {
      return false;
    }
  } catch {
    // non-Vite runtime (e.g. Node SSR / unit tests)
  }
  return true;
}

/** Optional Google Map Tiles API key (Option A primary basemap: crisp Satellite & Roadmap). */
export function getGoogleMapsTilesKey(): string {
  try {
    return ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_GOOGLE_MAPS_TILES_KEY || '').trim();
  } catch {
    return '';
  }
}

/** Optional MapTiler key (Option B fallback basemap & geocoding). */
export function getMapTilerKey(): string {
  try {
    return ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_MAPTILER_KEY || '').trim();
  } catch {
    return '';
  }
}

/** Allowed presets for the editor radius slider and visitor ring filter. */
export const RADIUS_PRESETS_M = [500, 1000, 1500, 2000, 3000, 5000] as const;

/** Visitor-facing sub-radius filter steps (filtered to <= editor's radiusM). */
export const VISITOR_RING_STEPS_M = [500, 1000, 2000, 3000] as const;
