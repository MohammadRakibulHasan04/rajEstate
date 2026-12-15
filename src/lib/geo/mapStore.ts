import { useEffect, useState } from 'react';
import type { ListingMap, PublicListingMap } from '../../types/geo';
import { handleFirestoreError, loadFirebase, OperationType } from '../firebase';
import { buildPublicSnapshot, normalizeListingMap } from './mapModel';
import { getSeedDraftMap, getSeedPublicMap } from './seedMaps';

/* ------------------------------------------------------------------
   FIRESTORE MAP STORE & CACHE
   Collections:
   - `listingMaps/{listingId}` : full admin draft (hidden items + notes)
   - `publicMaps/{listingId}`  : sanitized public snapshot (visible only)
------------------------------------------------------------------- */

export const DRAFT_MAPS_COL = 'listingMaps';
export const PUBLIC_MAPS_COL = 'publicMaps';

const publicCache = new Map<string, PublicListingMap | null>();
const draftCache = new Map<string, ListingMap | null>();
const LOCAL_DRAFT_PREFIX = 'jonopod_gis_map_draft_v1_';

/** Recursively strip undefined values so Firestore never rejects writes. */
function stripUndefined<T>(val: T): T {
  if (Array.isArray(val)) return val.map(stripUndefined) as unknown as T;
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return val;
}

/**
 * React hook for public visitors (and synced previews) to load the
 * sanitized `publicMaps/{listingId}` snapshot.
 * - Never touches the admin-only `listingMaps` collection.
 * - Gracefully handles missing docs or permission errors by returning `null`
 *   (so the UI falls back smoothly to `ProximityRings`).
 */
export function usePublicListingMap(
  listingId: string | undefined,
  enabled = true
): { map: PublicListingMap | null; loading: boolean } {
  const [state, setState] = useState<{ map: PublicListingMap | null; loading: boolean }>(() => {
    if (!enabled || !listingId) return { map: null, loading: false };
    if (publicCache.has(listingId)) {
      return { map: publicCache.get(listingId) ?? null, loading: false };
    }
    const seed = getSeedPublicMap(listingId);
    if (seed) return { map: seed, loading: false };
    return { map: null, loading: true };
  });

  useEffect(() => {
    if (!enabled || !listingId) {
      setState({ map: null, loading: false });
      return;
    }

    let cancelled = false;
    const seed = getSeedPublicMap(listingId);

    if (publicCache.has(listingId)) {
      setState({ map: publicCache.get(listingId) ?? null, loading: false });
    } else if (seed) {
      setState({ map: seed, loading: false });
    } else {
      setState({ map: null, loading: true });
    }

    // Seed listings live purely locally until saved to Firestore under a real doc ID
    if (listingId.startsWith('seed-')) {
      return;
    }

    loadFirebase()
      .then((fb) => fb.getDoc(fb.doc(fb.db, PUBLIC_MAPS_COL, listingId)))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const normalized = normalizeListingMap(snap.data());
          const pub = normalized ? buildPublicSnapshot(normalized) : null;
          publicCache.set(listingId, pub);
          setState({ map: pub, loading: false });
        } else {
          publicCache.set(listingId, null);
          setState({ map: null, loading: false });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Public GIS map fetch skipped/failed, falling back to legacy view:', err?.message || err);
        setState({ map: seed ?? null, loading: false });
      });

    return () => {
      cancelled = true;
    };
  }, [listingId, enabled]);

  return state;
}

/**
 * Admin-only fetch of the full draft `listingMaps/{listingId}`.
 * Falls back to `publicMaps/{listingId}` or bundled seed maps if no draft exists.
 */
export async function fetchDraftListingMap(listingId: string): Promise<ListingMap | null> {
  if (!listingId) return null;
  if (listingId.startsWith('seed-')) {
    return getSeedDraftMap(listingId);
  }
  if (draftCache.has(listingId)) {
    const cached = draftCache.get(listingId);
    return cached ? structuredClone(cached) : null;
  }

  try {
    const fb = await loadFirebase();
    const draftSnap = await fb.getDoc(fb.doc(fb.db, DRAFT_MAPS_COL, listingId));
    if (draftSnap.exists()) {
      const normalized = normalizeListingMap(draftSnap.data());
      draftCache.set(listingId, normalized);
      return normalized ? structuredClone(normalized) : null;
    }
    const pubSnap = await fb.getDoc(fb.doc(fb.db, PUBLIC_MAPS_COL, listingId));
    if (pubSnap.exists()) {
      const normalized = normalizeListingMap(pubSnap.data());
      draftCache.set(listingId, normalized);
      return normalized ? structuredClone(normalized) : null;
    }
    draftCache.set(listingId, null);
    return null;
  } catch (err) {
    console.warn('Draft GIS map load failed:', err);
    return null;
  }
}

/**
 * Atomically write BOTH `listingMaps/{listingId}` (full admin draft) and
 * `publicMaps/{listingId}` (sanitized visitor snapshot) in one Firestore batch.
 */
export async function saveListingMapDocs(
  listingId: string,
  draft: ListingMap,
  uid: string
): Promise<{ draft: ListingMap; publicSnapshot: PublicListingMap }> {
  if (!listingId || listingId.startsWith('seed-')) {
    throw new Error('Cannot save GIS map before the listing has a Firestore ID.');
  }

  const now = new Date().toISOString();
  const normalizedDraft = normalizeListingMap({
    ...draft,
    updatedAt: now,
    updatedBy: uid || 'admin',
  });
  if (!normalizedDraft) {
    throw new Error('Map data is invalid and cannot be saved.');
  }
  const publicSnapshot = buildPublicSnapshot(normalizedDraft);

  try {
    const fb = await loadFirebase();
    const batch = fb.writeBatch(fb.db);
    batch.set(fb.doc(fb.db, DRAFT_MAPS_COL, listingId), stripUndefined(normalizedDraft));
    batch.set(fb.doc(fb.db, PUBLIC_MAPS_COL, listingId), stripUndefined(publicSnapshot));
    await batch.commit();

    draftCache.set(listingId, structuredClone(normalizedDraft));
    publicCache.set(listingId, structuredClone(publicSnapshot));
    clearLocalMapDraft(listingId);

    return { draft: normalizedDraft, publicSnapshot };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${DRAFT_MAPS_COL}/${listingId}`);
  }
}

/** Atomically remove both draft and public GIS map documents for a listing. */
export async function deleteListingMapDocs(listingId: string): Promise<void> {
  if (!listingId || listingId.startsWith('seed-')) return;
  try {
    const fb = await loadFirebase();
    const batch = fb.writeBatch(fb.db);
    batch.delete(fb.doc(fb.db, DRAFT_MAPS_COL, listingId));
    batch.delete(fb.doc(fb.db, PUBLIC_MAPS_COL, listingId));
    await batch.commit();
    draftCache.set(listingId, null);
    publicCache.set(listingId, null);
    clearLocalMapDraft(listingId);
  } catch (err) {
    // Ignore delete failures if rules haven't been published yet during listing cleanup
    console.warn(`Could not delete GIS map docs for ${listingId}:`, err);
  }
}

/** Duplicate a listing's GIS map onto another listing ID (used by Duplicate & Copy from Project). */
export async function copyListingMapDocs(
  sourceListingId: string,
  targetListingId: string,
  uid: string
): Promise<ListingMap | null> {
  if (!sourceListingId || !targetListingId || targetListingId.startsWith('seed-')) return null;
  const sourceDraft = await fetchDraftListingMap(sourceListingId);
  if (!sourceDraft) return null;
  const { draft } = await saveListingMapDocs(targetListingId, sourceDraft, uid);
  return draft;
}

/** Update in-memory caches immediately (e.g., after in-session preview). */
export function invalidateMapCache(listingId: string) {
  draftCache.delete(listingId);
  publicCache.delete(listingId);
}

/* ── LocalStorage Crash-Recovery Drafts ────────────────────────── */

export function readLocalMapDraft(key: string): ListingMap | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_DRAFT_PREFIX}${key}`);
    if (!raw) return null;
    return normalizeListingMap(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeLocalMapDraft(key: string, map: ListingMap): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${LOCAL_DRAFT_PREFIX}${key}`, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function clearLocalMapDraft(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(`${LOCAL_DRAFT_PREFIX}${key}`);
  } catch {
    // ignore
  }
}
