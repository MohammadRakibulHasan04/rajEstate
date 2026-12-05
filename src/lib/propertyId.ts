/* ------------------------------------------------------------------
   PROPERTY ID UTILITIES
   Human-readable unique reference code: 3 uppercase letters followed
   by a 6-digit number between 100000 and 900000 (e.g. "JNP482915").
------------------------------------------------------------------- */

export const PROPERTY_ID_PREFIX = 'JNP';
export const PROPERTY_ID_MIN = 100000;
export const PROPERTY_ID_MAX = 900000;

const PROPERTY_ID_RE = /^[A-Z]{3}[0-9]{6}$/;

/** Normalises user or stored input to uppercase alphanumeric (e.g. "jnp-482915" → "JNP482915"). */
export function normalizePropertyId(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().toUpperCase().replace(/[\s-]+/g, '');
}

/** Validates 3 uppercase letters followed by an integer in [100000, 900000]. */
export function isValidPropertyId(raw?: string | null): boolean {
  const value = normalizePropertyId(raw);
  if (!PROPERTY_ID_RE.test(value)) return false;
  const num = Number(value.slice(3));
  return Number.isInteger(num) && num >= PROPERTY_ID_MIN && num <= PROPERTY_ID_MAX;
}

/** Unbiased random integer in [min, max] inclusive. */
function randomIntInclusive(min: number, max: number): number {
  const range = max - min + 1;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const maxUint32 = 0xffffffff;
    const limit = maxUint32 - ((maxUint32 + 1) % range);
    const buf = new Uint32Array(1);
    let r = 0;
    do {
      crypto.getRandomValues(buf);
      r = buf[0]!;
    } while (r > limit);
    return min + (r % range);
  }
  return min + Math.floor(Math.random() * range);
}

/** Generates a random readable property ID: 3 letters + number in [100000, 900000]. */
export function generatePropertyId(prefix = PROPERTY_ID_PREFIX): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  const num = randomIntInclusive(PROPERTY_ID_MIN, PROPERTY_ID_MAX);
  return `${cleanPrefix}${num}`;
}

/**
 * Deterministic fallback for legacy Firestore documents that have not yet
 * been backfilled with a stored `propertyId` field.
 */
export function fallbackPropertyId(seedKey: string, prefix = PROPERTY_ID_PREFIX): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X');
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const range = PROPERTY_ID_MAX - PROPERTY_ID_MIN + 1;
  const num = PROPERTY_ID_MIN + ((hash >>> 0) % range);
  return `${cleanPrefix}${num}`;
}

/** Returns the readable Property ID to display on public & admin UI. */
export function displayPropertyId(listing: { id?: string; propertyId?: string }): string {
  const stored = normalizePropertyId(listing.propertyId);
  if (stored) return stored;
  if (listing.id) return fallbackPropertyId(listing.id);
  return '';
}
