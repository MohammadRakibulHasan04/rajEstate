/* ------------------------------------------------------------------
   OWNERS DATA LAYER (Firestore: /owners)
   Single shared subscription + memory/sessionStorage cache so cards,
   property pages, owner pages, and the admin studio stay synced
   without duplicating Firestore listeners.
------------------------------------------------------------------- */
import { useEffect, useState } from 'react';
import { handleFirestoreError, lazySubscribe, loadFirebase, OperationType } from './firebase';
import { Owner, OwnerType } from '../types/owner';
import { SEED_OWNERS } from '../data/seedOwners';
import { isValidEmail, isValidPhone } from './contact';
import { isImageUrl, isSafeHttpUrl } from './media';
import { slugify } from './format';

const COL = 'owners';
const LISTINGS_COL = 'listings';
const SESSION_CACHE_KEY = 'jonopod_owners_cache_v1';
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

/** Firestore rejects `undefined`; a JSON round-trip strips it. */
function clean<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

/**
 * Normalizes a web/social URL: accepts full http(s) URLs and prepends https://
 * when an admin enters a bare domain (e.g. "www.barakah.com.bd").
 */
export function normalizeExternalUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed; // let validation reject javascript:, mailto:, etc.
  if (trimmed.includes('.') && !/\s/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/** Suggests a clean URL slug from the owner's name. */
export function suggestOwnerSlug(name: string): string {
  return slugify(name);
}

/** Suggests a URL slug from the name, falling back to a unique slug for non-Latin names. */
export function generateOwnerSlug(name: string): string {
  return slugify(name) || `owner-${Date.now().toString(36)}`;
}

/** Extracts 1–2 uppercase initials for monogram avatars. */
export function ownerInitials(name?: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'JP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function optStr(v: unknown, maxLen?: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!t) return undefined;
  return maxLen ? t.slice(0, maxLen) : t;
}

function optInt(v: unknown, min: number, max: number): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return undefined;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return undefined;
  return rounded;
}

function fromDoc(id: string, data: Record<string, unknown>): Owner {
  const type: OwnerType = data.type === 'individual' ? 'individual' : 'company';
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const slug = typeof data.slug === 'string' ? data.slug.trim() : slugify(name);

  const tagline = optStr(data.tagline, 200);
  const roleLabel = optStr(data.roleLabel, 80);
  const logoUrl = optStr(data.logoUrl, 2000);
  const coverUrl = optStr(data.coverUrl, 2000);
  const bio = optStr(data.bio, 3000);
  const phone = optStr(data.phone, 30);
  const whatsapp = optStr(data.whatsapp, 30);
  const email = optStr(data.email, 160);
  const website = optStr(data.website, 500);
  const facebook = optStr(data.facebook, 500);
  const hours = optStr(data.hours, 120);
  const location = optStr(data.location, 120);
  const address = optStr(data.address, 300);
  const registrationNo = optStr(data.registrationNo, 120);
  const establishedYear = optInt(data.establishedYear, 1900, 2100);
  const completedProjects = optInt(data.completedProjects, 0, 10000);

  return {
    id,
    slug,
    type,
    name,
    ...(tagline ? { tagline } : {}),
    ...(roleLabel ? { roleLabel } : {}),
    ...(logoUrl ? { logoUrl } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    ...(bio ? { bio } : {}),
    verified: Boolean(data.verified),
    ...(phone ? { phone } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    ...(email ? { email } : {}),
    ...(website ? { website } : {}),
    ...(facebook ? { facebook } : {}),
    ...(hours ? { hours } : {}),
    ...(location ? { location } : {}),
    ...(address ? { address } : {}),
    ...(registrationNo ? { registrationNo } : {}),
    ...(establishedYear !== undefined ? { establishedYear } : {}),
    ...(completedProjects !== undefined ? { completedProjects } : {}),
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
  };
}

export function sanitizeOwner(owner: Owner): Owner {
  const type: OwnerType = owner.type === 'individual' ? 'individual' : 'company';
  const name = owner.name.trim().slice(0, 160);
  const slug = slugify(owner.slug) || slugify(name);

  const tagline = optStr(owner.tagline, 200);
  const roleLabel = optStr(owner.roleLabel, 80);
  const logoUrl = optStr(owner.logoUrl, 2000);
  const coverUrl = optStr(owner.coverUrl, 2000);
  const bio = optStr(owner.bio, 3000);
  const phone = optStr(owner.phone, 30);
  const whatsapp = optStr(owner.whatsapp, 30);
  const email = optStr(owner.email, 160);
  const website = normalizeExternalUrl(owner.website)?.slice(0, 500);
  const facebook = normalizeExternalUrl(owner.facebook)?.slice(0, 500);
  const hours = optStr(owner.hours, 120);
  const location = optStr(owner.location, 120);
  const address = optStr(owner.address, 300);
  const registrationNo = optStr(owner.registrationNo, 120);
  const establishedYear = optInt(owner.establishedYear, 1900, 2100);
  const completedProjects = optInt(owner.completedProjects, 0, 10000);

  return {
    id: owner.id,
    slug,
    type,
    name,
    ...(tagline ? { tagline } : {}),
    ...(roleLabel ? { roleLabel } : {}),
    ...(logoUrl ? { logoUrl } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    ...(bio ? { bio } : {}),
    verified: Boolean(owner.verified),
    ...(phone ? { phone } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    ...(email ? { email } : {}),
    ...(website ? { website } : {}),
    ...(facebook ? { facebook } : {}),
    ...(hours ? { hours } : {}),
    ...(location ? { location } : {}),
    ...(address ? { address } : {}),
    ...(registrationNo ? { registrationNo } : {}),
    ...(establishedYear !== undefined ? { establishedYear } : {}),
    ...(completedProjects !== undefined ? { completedProjects } : {}),
    createdAt: owner.createdAt,
    updatedAt: owner.updatedAt,
    createdBy: owner.createdBy,
  };
}

export interface OwnerValidationIssue {
  target: string;
  message: string;
}

export function validateOwner(owner: Owner): OwnerValidationIssue[] {
  const issues: OwnerValidationIssue[] = [];
  const add = (target: string, message: string) => issues.push({ target, message });

  if (owner.type !== 'individual' && owner.type !== 'company') {
    add('owner-identity', 'Owner type must be Individual or Real Estate Company.');
  }

  if (!owner.name.trim()) add('owner-identity', 'Owner name is required.');
  else if (owner.name.trim().length > 160) add('owner-identity', 'Owner name must be 160 characters or fewer.');

  const resolvedSlug = owner.slug.trim();
  if (!resolvedSlug) {
    add('owner-identity', 'URL slug is required.');
  } else if (!SLUG_RE.test(resolvedSlug)) {
    add('owner-identity', 'URL slug may only use lowercase letters, numbers and hyphens (max 80).');
  }

  if (owner.tagline?.trim() && owner.tagline.trim().length > 200) {
    add('owner-identity', 'Tagline must be 200 characters or fewer.');
  }
  if (owner.roleLabel?.trim() && owner.roleLabel.trim().length > 80) {
    add('owner-identity', 'Role label must be 80 characters or fewer.');
  }
  if (owner.logoUrl?.trim() && !isImageUrl(owner.logoUrl)) {
    add('owner-branding', 'Logo / photo must be a valid https:// link or /path on this site.');
  }
  if (owner.coverUrl?.trim() && !isImageUrl(owner.coverUrl)) {
    add('owner-branding', 'Cover banner must be a valid https:// link or /path on this site.');
  }
  if (owner.bio?.trim() && owner.bio.trim().length > 3000) {
    add('owner-about', 'About description must be 3,000 characters or fewer.');
  }
  if (owner.establishedYear !== undefined && owner.establishedYear !== null) {
    const maxYear = new Date().getFullYear() + 1;
    if (typeof owner.establishedYear !== 'number' || Number.isNaN(owner.establishedYear) || owner.establishedYear < 1900 || owner.establishedYear > maxYear) {
      add('owner-about', `Established year must be between 1900 and ${maxYear}.`);
    }
  }
  if (owner.completedProjects !== undefined && owner.completedProjects !== null) {
    if (typeof owner.completedProjects !== 'number' || Number.isNaN(owner.completedProjects) || owner.completedProjects < 0 || owner.completedProjects > 10000) {
      add('owner-about', 'Completed projects must be between 0 and 10,000.');
    }
  }
  if (owner.phone?.trim() && !isValidPhone(owner.phone)) {
    add('owner-contact', 'Phone number looks invalid. Use 10–15 digits, e.g. +880 1712-345678.');
  }
  if (owner.whatsapp?.trim() && !isValidPhone(owner.whatsapp)) {
    add('owner-contact', 'WhatsApp number looks invalid.');
  }
  if (owner.email?.trim() && !isValidEmail(owner.email)) {
    add('owner-contact', 'Email address looks invalid.');
  }
  if (owner.website?.trim() && !isSafeHttpUrl(normalizeExternalUrl(owner.website))) {
    add('owner-contact', 'Website must be a valid https:// link.');
  }
  if (owner.facebook?.trim() && !isSafeHttpUrl(normalizeExternalUrl(owner.facebook))) {
    add('owner-contact', 'Facebook link must be a valid https:// link.');
  }

  return issues;
}

/* ── Smart In-Memory + Session Cache ───────────────────────────── */

interface OwnersSnapshot {
  owners: Owner[];
  ownersById: Map<string, Owner>;
  loading: boolean;
  fromSeed: boolean;
  error: string | null;
}

interface OwnersCache {
  list: Owner[] | null;
  fromSeed: boolean;
  byId: Map<string, Owner>;
  bySlug: Map<string, Owner>;
  hasFirestoreData: boolean;
  error: string | null;
}

const cache: OwnersCache = {
  list: null,
  fromSeed: false,
  byId: new Map(),
  bySlug: new Map(),
  hasFirestoreData: false,
  error: null,
};

function sortOwners(list: Owner[]): Owner[] {
  return [...list].sort((a, b) => {
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function rebuildMaps(list: Owner[]) {
  cache.byId.clear();
  cache.bySlug.clear();
  for (const o of list) {
    if (o.id) cache.byId.set(o.id, o);
    if (o.slug) cache.bySlug.set(o.slug, o);
  }
}

function currentSnapshot(loading: boolean): OwnersSnapshot {
  const owners = cache.list ?? [];
  return {
    owners,
    ownersById: new Map(cache.byId),
    loading,
    fromSeed: cache.fromSeed,
    error: cache.error,
  };
}

function persistSessionCache() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({
        list: cache.list,
        fromSeed: cache.fromSeed,
        hasFirestoreData: cache.hasFirestoreData,
      })
    );
  } catch {
    // ignore storage quota / privacy errors
  }
}

// Hydrate cache on module load from seeds + sessionStorage
(() => {
  rebuildMaps(SEED_OWNERS);
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.list)) {
      cache.hasFirestoreData = Boolean(parsed.hasFirestoreData);
      cache.fromSeed = Boolean(parsed.fromSeed);
      cache.list = parsed.list;
      rebuildMaps(parsed.list);
    }
  } catch {
    // ignore
  }
})();

/* ── Shared Subscription ───────────────────────────────────────── */

const subscribers = new Set<(s: OwnersSnapshot) => void>();
const deletedListeners = new Set<(ownerId: string) => void>();
let ownersUnsub: (() => void) | null = null;
let urgentRequested = false;

/** Allows other caches (e.g. listings) to clear dangling references immediately on owner delete. */
export function onOwnerDeleted(listener: (ownerId: string) => void): () => void {
  deletedListeners.add(listener);
  return () => deletedListeners.delete(listener);
}

function notifySubscribers() {
  const snap = currentSnapshot(false);
  subscribers.forEach((cb) => cb(snap));
}

function upsertInCache(item: Owner, previousSlug?: string) {
  cache.hasFirestoreData = true;
  cache.fromSeed = false;
  if (previousSlug && previousSlug !== item.slug) {
    cache.bySlug.delete(previousSlug);
  }
  const base = (cache.list ?? []).filter(
    (o) => o.id !== item.id && !(o.id.startsWith('seed-') && (o.slug === item.slug || o.slug === previousSlug))
  );
  const next = sortOwners([...base, item]);
  cache.list = next;
  rebuildMaps(next);
  persistSessionCache();
  notifySubscribers();
}

function removeFromCache(id: string) {
  cache.hasFirestoreData = true;
  cache.fromSeed = false;
  const next = (cache.list ?? []).filter((o) => o.id !== id);
  cache.list = next;
  rebuildMaps(next);
  persistSessionCache();
  notifySubscribers();
  deletedListeners.forEach((fn) => fn(id));
}

function ensureOwnersSubscription(urgent = false) {
  if (ownersUnsub && (!urgent || urgentRequested)) return;
  if (ownersUnsub && urgent && !urgentRequested) {
    ownersUnsub();
    ownersUnsub = null;
  }
  if (urgent) urgentRequested = true;
  ownersUnsub = lazySubscribe(
    (fb) =>
      fb.onSnapshot(
        fb.collection(fb.db, COL),
        (snap) => {
          cache.error = null;
          const docs = snap.docs.map((d) => fromDoc(d.id, d.data() as Record<string, unknown>));
          if (docs.length > 0) {
            cache.hasFirestoreData = true;
            cache.fromSeed = false;
            const sorted = sortOwners(docs);
            cache.list = sorted;
            rebuildMaps(sorted);
            persistSessionCache();
            notifySubscribers();
          } else if (cache.hasFirestoreData) {
            cache.fromSeed = false;
            cache.list = [];
            rebuildMaps([]);
            persistSessionCache();
            notifySubscribers();
          } else {
            cache.fromSeed = true;
            const sorted = sortOwners(SEED_OWNERS);
            cache.list = sorted;
            rebuildMaps(sorted);
            persistSessionCache();
            notifySubscribers();
          }
        },
        (err) => {
          cache.error = err.message;
          console.warn('Owners collection unavailable, using seeds:', err.message);
          if (!cache.list) {
            cache.fromSeed = true;
            const sorted = sortOwners(SEED_OWNERS);
            cache.list = sorted;
            rebuildMaps(sorted);
          }
          notifySubscribers();
        }
      ),
    urgent
  );
}

/* ── React Hooks ───────────────────────────────────────────────── */

/** Live list + O(1) map of all owners, backed by one shared Firestore listener. */
export function useOwners(urgent = false): OwnersSnapshot {
  const [state, setState] = useState<OwnersSnapshot>(() =>
    cache.list
      ? currentSnapshot(false)
      : { owners: [], ownersById: new Map(cache.byId), loading: true, fromSeed: false, error: cache.error }
  );

  useEffect(() => {
    subscribers.add(setState);
    ensureOwnersSubscription(urgent);
    if (cache.list) {
      setState(currentSnapshot(false));
    }
    return () => {
      subscribers.delete(setState);
    };
  }, [urgent]);

  return state;
}

/** O(1) lookup of one owner by document ID via the shared owners subscription. */
export function useOwnerById(id: string | undefined, urgent = false): { owner: Owner | null; loading: boolean } {
  const { ownersById, loading } = useOwners(urgent);
  if (!id?.trim()) return { owner: null, loading: false };
  const owner = ownersById.get(id) ?? null;
  return { owner, loading: !owner && loading };
}

/** Live lookup of one owner by URL slug (used on /owner/:slug). */
export function useOwnerBySlug(slug: string): { owner: Owner | null; loading: boolean } {
  const { owners, loading } = useOwners(true);
  const normalized = slug.trim().toLowerCase();
  const hit =
    owners.find((o) => o.slug.toLowerCase() === normalized) ??
    cache.bySlug.get(normalized) ??
    (!cache.hasFirestoreData ? SEED_OWNERS.find((o) => o.slug.toLowerCase() === normalized) : undefined) ??
    null;

  return { owner: hit, loading: !hit && loading };
}

/** Synchronous cache lookup (useful inside utilities or memo computations). */
export function getCachedOwner(id: string | undefined): Owner | undefined {
  if (!id) return undefined;
  return cache.byId.get(id);
}

/* ── Writes ────────────────────────────────────────────────────── */

export async function isOwnerSlugTaken(slug: string, exceptId?: string): Promise<boolean> {
  const cleanSlug = slugify(slug);
  if (!cleanSlug) return false;
  try {
    const fb = await loadFirebase();
    const snap = await fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('slug', '==', cleanSlug), fb.limit(2)));
    return snap.docs.some((d) => d.id !== exceptId);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL);
  }
}

function buildOwnerPayload(owner: Owner, now: string): Record<string, unknown> {
  const { id: _id, ...rest } = sanitizeOwner(owner);
  return clean({
    ...rest,
    updatedAt: now,
  });
}

/** Creates or updates an owner in Firestore. Returns the document id. */
export async function saveOwner(owner: Owner, uid: string): Promise<string> {
  const now = new Date().toISOString();
  const sanitized = sanitizeOwner(owner);
  const existingDocId = sanitized.id && !sanitized.id.startsWith('seed-') ? sanitized.id : undefined;
  const prevSlug = existingDocId ? cache.byId.get(existingDocId)?.slug : undefined;

  const fb = await loadFirebase();
  const targetRef = existingDocId ? fb.doc(fb.db, COL, existingDocId) : fb.doc(fb.collection(fb.db, COL));
  const docId = targetRef.id;

  const basePayload = buildOwnerPayload({ ...sanitized, id: docId }, now);
  const payload = existingDocId ? basePayload : { ...basePayload, createdAt: now, createdBy: uid };

  try {
    await fb.setDoc(targetRef, payload);
    const saved = fromDoc(docId, payload);
    if (sanitized.id && sanitized.id.startsWith('seed-')) {
      cache.byId.delete(sanitized.id);
    }
    upsertInCache(saved, prevSlug);
    return docId;
  } catch (err) {
    handleFirestoreError(err, existingDocId ? OperationType.UPDATE : OperationType.CREATE, existingDocId ? `${COL}/${existingDocId}` : COL);
  }
}

/**
 * Deletes an owner and cleanly unlinks `ownerId` from every listing referencing
 * them so no listing is ever left with a dangling owner reference.
 */
export async function deleteOwner(id: string): Promise<void> {
  try {
    if (id && !id.startsWith('seed-')) {
      const fb = await loadFirebase();
      const targetRef = fb.doc(fb.db, COL, id);
      const linkedSnap = await fb.getDocs(
        fb.query(fb.collection(fb.db, LISTINGS_COL), fb.where('ownerId', '==', id))
      );

      if (!linkedSnap.empty) {
        const now = new Date().toISOString();
        const docs = linkedSnap.docs;
        // Commit in chunks safely below Firestore's 500-write batch limit
        const CHUNK = 400;
        for (let i = 0; i < docs.length; i += CHUNK) {
          const batch = fb.writeBatch(fb.db);
          const slice = docs.slice(i, i + CHUNK);
          for (const d of slice) {
            batch.update(fb.doc(fb.db, LISTINGS_COL, d.id), {
              ownerId: fb.deleteField(),
              updatedAt: now,
            });
          }
          if (i + CHUNK >= docs.length) {
            batch.delete(targetRef);
          }
          await batch.commit();
        }
      } else {
        await fb.deleteDoc(targetRef);
      }
    }
    removeFromCache(id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COL}/${id}`);
  }
}

/**
 * Ensures a seed owner id (e.g. `seed-owner-barakah`) is materialized as a real
 * Firestore owner document before being stored on a live listing. Returns real
 * document ids untouched.
 */
export async function ensureOwnerPersisted(ownerId: string, uid: string): Promise<string> {
  if (!ownerId || !ownerId.startsWith('seed-')) return ownerId;
  const seed = SEED_OWNERS.find((o) => o.id === ownerId);
  if (!seed) return ownerId;
  const fb = await loadFirebase();
  const existingSnap = await fb.getDocs(
    fb.query(fb.collection(fb.db, COL), fb.where('slug', '==', seed.slug), fb.limit(1))
  );
  if (!existingSnap.empty) return existingSnap.docs[0].id;
  return saveOwner({ ...seed, id: '' }, uid);
}

/**
 * Seeds initial owners into Firestore if their slugs do not yet exist.
 * Returns a map from seed owner id → real Firestore document id so seeded
 * listings point at valid owner documents.
 */
export async function seedOwners(uid: string, which: Owner[] = SEED_OWNERS): Promise<Map<string, string>> {
  const idMap = new Map<string, string>();
  const fb = await loadFirebase();
  for (const o of which) {
    const existingSnap = await fb.getDocs(
      fb.query(fb.collection(fb.db, COL), fb.where('slug', '==', o.slug), fb.limit(1))
    );
    if (!existingSnap.empty) {
      idMap.set(o.id, existingSnap.docs[0].id);
      continue;
    }
    const newId = await saveOwner({ ...o, id: '' }, uid);
    idMap.set(o.id, newId);
  }
  return idMap;
}
