/* ------------------------------------------------------------------
   FACING / ORIENTATION UTILITIES
   Single canonical representation for single- and multi-facing units
   and multi-unit projects across frontend editors, display views,
   sync logic, and Firestore persistence.

   Canonical storage:
   - `facings: string[]` (structured, deduplicated array, e.g. ["South", "East"])
   - `facing: string`    (derived display mirror, e.g. "South, East")
------------------------------------------------------------------- */

export const FACING_OPTIONS = [
  'South',
  'South-East',
  'East',
  'North-East',
  'North',
  'North-West',
  'West',
  'South-West',
] as const;

export const MAX_FACINGS = 12;
export const MAX_FACING_ITEM_LENGTH = 40;
export const MAX_FACING_STRING_LENGTH = 160;

const CANONICAL_BY_LOWER = new Map<string, string>(
  FACING_OPTIONS.map((f) => [f.toLowerCase(), f])
);

const COMPASS_ORDER = new Map<string, number>(
  FACING_OPTIONS.map((f, i) => [f.toLowerCase(), i])
);

/** Normalises one facing token to canonical compass casing when known. */
function normalizeToken(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_FACING_ITEM_LENGTH);
  if (!cleaned) return '';
  const direct = CANONICAL_BY_LOWER.get(cleaned.toLowerCase());
  if (direct) return direct;
  // Support space-separated compound compass names like "south east" -> "South-East"
  const hyphenated = CANONICAL_BY_LOWER.get(cleaned.toLowerCase().replace(/\s+/g, '-'));
  if (hyphenated) return hyphenated;
  return cleaned;
}

/**
 * Splits a facing string (e.g. "South, East", "South / North-East", "South & West")
 * or normalises a string array into a deduplicated, bounded list of facings.
 * Deliberately preserves hyphens so compound directions like "South-East" stay intact.
 */
export function parseFacings(raw?: string | readonly string[] | null): string[] {
  if (!raw) return [];
  const rawTokens: string[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item !== 'string') continue;
      for (const part of item.split(/[,/&+|·;]|\band\b/i)) {
        rawTokens.push(part);
      }
    }
  } else if (typeof raw === 'string') {
    for (const part of raw.split(/[,/&+|·;]|\band\b/i)) {
      rawTokens.push(part);
    }
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (const token of rawTokens) {
    const norm = normalizeToken(token);
    if (!norm) continue;
    const key = norm.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(norm);
    if (out.length >= MAX_FACINGS) break;
  }
  return out.sort((a, b) => {
    const oa = COMPASS_ORDER.get(a.toLowerCase()) ?? 99;
    const ob = COMPASS_ORDER.get(b.toLowerCase()) ?? 99;
    if (oa !== ob) return oa - ob;
    return 0;
  });
}

/**
 * Resolves the canonical facing list from an object carrying `facings` and/or
 * legacy `facing`. When `facings` is an array (including `[]`), it is authoritative.
 */
export function resolveFacings(source?: { facings?: readonly string[]; facing?: string } | null): string[] {
  if (!source) return [];
  if (Array.isArray(source.facings)) {
    return parseFacings(source.facings);
  }
  return parseFacings(source.facing);
}

/** Formats one or more facings as a clean comma-separated string ("South, East"). */
export function formatFacings(raw?: string | readonly string[] | null): string {
  const list = parseFacings(raw);
  if (!list.length) return '';
  return list.join(', ').slice(0, MAX_FACING_STRING_LENGTH);
}

/** Formats facings for natural English display ("South & East", "South, East & West"). */
export function formatFacingsReadable(raw?: string | readonly string[] | null): string {
  const list = parseFacings(raw);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} & ${list[1]}`;
  return `${list.slice(0, -1).join(', ')} & ${list[list.length - 1]}`;
}

/** Compares two facing lists case-insensitively after canonical ordering. */
export function facingsEqual(a: readonly string[], b: readonly string[]): boolean {
  const normA = parseFacings(a);
  const normB = parseFacings(b);
  if (normA.length !== normB.length) return false;
  return normA.every((v, i) => v.toLowerCase() === normB[i].toLowerCase());
}

/** Aggregates unique facings across multiple units (sorted in compass order, custom last). */
export function aggregateUnitFacings(units: readonly { facings?: readonly string[]; facing?: string }[]): string[] {
  const seen = new Set<string>();
  const all: string[] = [];
  for (const u of units) {
    for (const f of resolveFacings(u)) {
      const key = f.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(f);
      if (all.length >= MAX_FACINGS) break;
    }
    if (all.length >= MAX_FACINGS) break;
  }
  return all.sort((a, b) => {
    const oa = COMPASS_ORDER.get(a.toLowerCase()) ?? 99;
    const ob = COMPASS_ORDER.get(b.toLowerCase()) ?? 99;
    if (oa !== ob) return oa - ob;
    return a.localeCompare(b);
  });
}

/** Toggles a direction inside a facing list, keeping canonical compass ordering for standard directions. */
export function toggleFacing(current: readonly string[], target: string): string[] {
  const normTarget = normalizeToken(target);
  if (!normTarget) return parseFacings(current);
  const list = parseFacings(current);
  const key = normTarget.toLowerCase();
  const exists = list.some((x) => x.toLowerCase() === key);
  const next = exists ? list.filter((x) => x.toLowerCase() !== key) : [...list, normTarget];
  return parseFacings(next);
}
