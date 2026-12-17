/* ------------------------------------------------------------------
   LISTINGS DATA LAYER (Firestore: /listings)
------------------------------------------------------------------- */
import { useEffect, useState } from 'react';
import { handleFirestoreError, lazySubscribe, loadFirebase, OperationType } from './firebase';
import { CoreSpecs, Fact, Listing, MediaImage, OverviewVisual, PublishState, Unit, VerificationEvent } from '../types/listing';
import { normalizeAmenities } from './amenities';
import { formatFacings, parseFacings, resolveFacings } from './facing';
import { SEED_LISTINGS } from '../data/seedListings';
import { TourInquiry } from '../types/property';
import {
  applyProjectFloorSpecs,
  draftFromUnit,
  findUnitIndex,
  hydrateLegacyFromUnit,
  linkedUnit,
  syncUnitFromListing,
  unitSyncedFieldsEqual,
  withLinkedUnits,
  withParent,
} from './hierarchy';
import { normalizeContact } from './contact';
import { clearAllSectionSync, normalizeSections } from './sections';
import { customFacts, fallbackListingName } from './significance';
import { fallbackPropertyId, generatePropertyId, isValidPropertyId, normalizePropertyId } from './propertyId';
import { ensureOwnerPersisted, onOwnerDeleted, seedOwners } from './owners';
import { prepareDuplicateListing, resolveUniqueCopySlug, withSlugSuffix } from './listingCopy';
import { isValidLatLng, roundLatLng } from './geo/measure';
import { copyListingMapDocs, deleteListingMapDocs } from './geo/mapStore';

const COL = 'listings';

/** Firestore rejects `undefined`; a JSON round-trip strips it. */
function clean<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function normalizeCore(raw: unknown): CoreSpecs {
  if (!raw || typeof raw !== 'object') return {};
  const c = raw as CoreSpecs;
  const { facing: _dropFacing, facings: _dropFacings, handover: rawHandover, floorSummary: rawFloorSummary, ...rest } = c;
  const facings = resolveFacings(c);
  const handover = typeof rawHandover === 'string' && rawHandover.trim() ? rawHandover.trim() : undefined;
  const floorSummary = typeof rawFloorSummary === 'string' && rawFloorSummary.trim() ? rawFloorSummary.trim() : undefined;
  return {
    ...rest,
    ...(floorSummary ? { floorSummary } : {}),
    ...(handover ? { handover } : {}),
    ...(facings.length ? { facings, facing: formatFacings(facings) } : {}),
  };
}

function normalizeUnit(u: Partial<Unit>, fallbackBalconies?: number): Unit {
  const baths = Math.max(0, typeof u.baths === 'number' && !Number.isNaN(u.baths) ? u.baths : Number(u.baths) || 0);
  const rawBalc = u.balconies;
  const balconies = Math.max(
    0,
    typeof rawBalc === 'number' && !Number.isNaN(rawBalc)
      ? rawBalc
      : rawBalc !== undefined && rawBalc !== null && String(rawBalc).trim() !== ''
        ? Number(rawBalc) || 0
        : fallbackBalconies ?? (baths > 0 ? baths : 2)
  );
  const facings = Array.isArray(u.facings)
    ? parseFacings(u.facings)
    : typeof u.facing === 'string'
      ? parseFacings(u.facing)
      : ['South'];
  return {
    id: String(u.id || ''),
    code: String(u.code || ''),
    floor: Math.max(0, typeof u.floor === 'number' && !Number.isNaN(u.floor) ? u.floor : Number(u.floor) || 1),
    sizeSqft: Math.max(0, typeof u.sizeSqft === 'number' && !Number.isNaN(u.sizeSqft) ? u.sizeSqft : Number(u.sizeSqft) || 0),
    beds: Math.max(0, typeof u.beds === 'number' && !Number.isNaN(u.beds) ? u.beds : Number(u.beds) || 0),
    baths,
    balconies,
    facing: formatFacings(facings),
    facings,
    price: Math.max(0, typeof u.price === 'number' && !Number.isNaN(u.price) ? u.price : Number(u.price) || 0),
    status: u.status === 'booked' || u.status === 'sold' ? u.status : 'available',
    ...(u.floorPlanUrl ? { floorPlanUrl: String(u.floorPlanUrl) } : {}),
  };
}

export function normalizeVerification(raw: unknown): VerificationEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: VerificationEvent[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const v = item as Record<string, unknown>;
    const label = typeof v.label === 'string' ? v.label : '';
    const note = typeof v.note === 'string' ? v.note : '';
    const date = typeof v.date === 'string' ? v.date : '';
    const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `ver-${idx + 1}`;
    out.push({
      id,
      label,
      checked: Boolean(v.checked),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(date.trim() ? { date: date.trim() } : {}),
    });
  });
  return out;
}

export function normalizeOverviewVisuals(raw: unknown): OverviewVisual[] {
  if (!Array.isArray(raw)) return [];
  const out: OverviewVisual[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const v = item as Record<string, unknown>;
    const title = typeof v.title === 'string' ? v.title.trim() : '';
    const url = typeof v.url === 'string' ? v.url.trim() : '';
    const caption = typeof v.caption === 'string' ? v.caption.trim() : '';
    const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim() : `ov-${idx + 1}`;
    if (!title && !url) return;
    out.push({
      id,
      title,
      url,
      ...(caption ? { caption } : {}),
    });
  });
  return out;
}

function fromDoc(id: string, data: Record<string, unknown>): Listing {
  const l = data as unknown as Listing;
  const rawContact = normalizeContact(l.contact);
  const contact = {
    ...rawContact,
    ...(rawContact.email === 'info@aura.com.bd' ? { email: 'info@jonopodproperties.com' } : {}),
  };
  const seo = l.seo
    ? {
        ...l.seo,
        title: l.seo.title ? l.seo.title.replace(/\|\s*AURA\b/gi, '| Jonopod Properties') : l.seo.title,
        description: l.seo.description ? l.seo.description.replace(/\bwith AURA\b/gi, 'with Jonopod Properties') : l.seo.description,
      }
    : undefined;
  const propertyId =
    typeof l.propertyId === 'string' && l.propertyId.trim()
      ? normalizePropertyId(l.propertyId)
      : fallbackPropertyId(id);
  const ownerId = typeof l.ownerId === 'string' && l.ownerId.trim() ? l.ownerId.trim() : undefined;
  return {
    ...l,
    id,
    propertyId,
    ...(ownerId ? { ownerId } : { ownerId: undefined }),
    title: typeof l.title === 'string' ? l.title : '',
    titleMode: l.titleMode === 'price' ? 'price' : 'name',
    summary: typeof l.summary === 'string' ? l.summary : '',
    facts: Array.isArray(l.facts) ? l.facts : [],
    units: Array.isArray(l.units) ? l.units.map((u) => normalizeUnit(u, l.core?.balconies)) : [],
    chapters: Array.isArray(l.chapters) ? l.chapters : [],
    nearby: Array.isArray(l.nearby) ? l.nearby : [],
    amenities: normalizeAmenities(l.amenities),
    verification: normalizeVerification(l.verification),
    sections: normalizeSections(l.sections),
    media: {
      hero: l.media?.hero || { url: '' },
      gallery: Array.isArray(l.media?.gallery) ? l.media.gallery : [],
      floorPlans: Array.isArray(l.media?.floorPlans) ? l.media.floorPlans : [],
      ...(l.media?.satelliteImage?.url ? { satelliteImage: l.media.satelliteImage } : {}),
      ...(Array.isArray(l.media?.overviewVisuals) && l.media.overviewVisuals.length
        ? { overviewVisuals: normalizeOverviewVisuals(l.media.overviewVisuals) }
        : {}),
      videoUrl: l.media?.videoUrl,
    },
    location: l.location || { area: '', city: 'Dhaka', address: '' },
    price: {
      amount: typeof l.price?.amount === 'number' && !Number.isNaN(l.price.amount) ? l.price.amount : Number(l.price?.amount) || 0,
      ...(typeof l.price?.maxAmount === 'number' && l.price.maxAmount > 0
        ? { maxAmount: l.price.maxAmount }
        : Number(l.price?.maxAmount) > 0
          ? { maxAmount: Number(l.price?.maxAmount) }
          : {}),
      negotiable: Boolean(l.price?.negotiable),
      ...(typeof l.price?.label === 'string' && l.price.label.trim() ? { label: l.price.label.trim() } : {}),
    },
    core: normalizeCore(l.core),
    trust: {
      ...(l.trust || {}),
      developer: typeof l.trust?.developer === 'string' ? l.trust.developer : '',
      milestones: Array.isArray(l.trust?.milestones) ? l.trust.milestones : [],
    },
    contact,
    ...(seo ? { seo } : {}),
  };
}

/**
 * Normalises a listing before it is written:
 * - photos from legacy editorial chapters are moved into the gallery so none are lost
 * - deprecated fields (Bangla titles, tagline, chapters, Bangla captions) are dropped
 * - only admin-written specifications are stored; core facts are derived at runtime
 * - contact, sections and amenities are trimmed and validated
 */
export function sanitizeListing(l: Listing): Listing {
  const { titleBn: _t, taglineBn: _g, chapters, propertyId: rawPropertyId, ownerId: rawOwnerId, ...rest } = l;
  const normalizedPropertyId = normalizePropertyId(rawPropertyId);
  const cleanOwnerId = typeof rawOwnerId === 'string' && rawOwnerId.trim() ? rawOwnerId.trim().slice(0, 128) : undefined;
  const stripCaption = ({ captionBn: _c, ...img }: MediaImage): MediaImage => ({ ...img, url: img.url.trim() });

  const hero = stripCaption(l.media.hero);
  const seen = new Set<string>(hero.url ? [hero.url] : []);
  const gallery: MediaImage[] = [];
  for (const img of l.media.gallery.map(stripCaption)) {
    if (!img.url || seen.has(img.url)) continue;
    seen.add(img.url);
    gallery.push(img);
  }
  for (const ch of chapters ?? []) {
    const url = ch?.imageUrl?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    gallery.push({ url, room: ch.kicker?.replace(/^The\s+/i, '') || undefined, caption: ch.titleEn || undefined });
  }

  const { areaBn: _a, geo: rawGeo, mapEmbedUrl: rawMapEmbed, mapFrom: rawMapFrom, mapTo: rawMapTo, ...location } = l.location;
  const cleanGeo = isValidLatLng(rawGeo) ? roundLatLng(rawGeo) : undefined;
  const cleanMapEmbedUrl = rawMapEmbed?.trim() || undefined;
  const cleanMapFrom = rawMapFrom?.trim() || undefined;
  const cleanMapTo = rawMapTo?.trim() || undefined;
  const facts: Fact[] = customFacts(l).map((f) => ({ key: f.key, label: f.label.trim(), value: f.value.trim(), tier: 'reference' }));
  const rawSat = l.media.satelliteImage;
  const satelliteImage = rawSat?.url?.trim() ? stripCaption(rawSat) : undefined;
  const overviewVisuals = normalizeOverviewVisuals(l.media.overviewVisuals).filter((v) => v.url);

  const titleMode = l.titleMode === 'price' ? 'price' : 'name';
  const trimmedTitle = l.title.trim();
  const resolvedTitle = trimmedTitle || (titleMode === 'price' ? fallbackListingName(l) : '');

  return {
    ...rest,
    ...(normalizedPropertyId ? { propertyId: normalizedPropertyId } : {}),
    ...(cleanOwnerId ? { ownerId: cleanOwnerId } : {}),
    title: resolvedTitle,
    titleMode,
    summary: l.summary.trim(),
    price: {
      amount: Math.max(0, Number(l.price?.amount) || 0),
      ...(Number(l.price?.maxAmount) > 0 ? { maxAmount: Math.max(0, Number(l.price?.maxAmount) || 0) } : {}),
      negotiable: Boolean(l.price?.negotiable),
      ...(l.price?.label?.trim() ? { label: l.price.label.trim() } : {}),
    },
    location: {
      ...location,
      area: location.area.trim(),
      city: location.city.trim(),
      address: location.address.trim(),
      ...(cleanMapEmbedUrl ? { mapEmbedUrl: cleanMapEmbedUrl } : {}),
      ...(cleanMapFrom ? { mapFrom: cleanMapFrom } : {}),
      ...(cleanMapTo ? { mapTo: cleanMapTo } : {}),
      ...(cleanGeo ? { geo: cleanGeo } : {}),
    },
    core: normalizeCore(l.core),
    units: Array.isArray(l.units) ? l.units.map((u) => normalizeUnit(u, l.core?.balconies)) : [],
    facts,
    media: {
      hero,
      gallery,
      floorPlans: l.media.floorPlans.map(stripCaption).filter((p) => p.url),
      ...(satelliteImage ? { satelliteImage } : {}),
      ...(overviewVisuals.length ? { overviewVisuals } : {}),
      ...(l.media.videoUrl?.trim() ? { videoUrl: l.media.videoUrl.trim() } : {}),
    },
    nearby: l.nearby
      .filter((p) => p.name.trim())
      .map((p) => ({
        name: p.name.trim(),
        type: p.type,
        minutes: p.minutes,
        mode: p.mode,
        ...(p.mapUrl?.trim() ? { mapUrl: p.mapUrl.trim() } : {}),
      })),
    amenities: normalizeAmenities(l.amenities).filter((a) => a.label.trim()),
    verification: normalizeVerification(l.verification)
      .map((v) => ({
        ...v,
        label: v.label.trim(),
        ...(v.note?.trim() ? { note: v.note.trim() } : {}),
        ...(v.date?.trim() ? { date: v.date.trim() } : {}),
      }))
      .filter((v) => v.label),
    trust: { ...l.trust, milestones: l.trust.milestones.filter((m) => m.label.trim()) },
    sections:
      l.kind === 'single' && l.parent?.id
        ? normalizeSections(l.sections)
        : clearAllSectionSync(normalizeSections(l.sections)),
    contact: normalizeContact(l.contact),
  };
}

export const PUBLISHED_SEEDS = SEED_LISTINGS.filter((l) => l.publish === 'published');

/* ── Smart In-Memory + Session Cache ───────────────────────────── */

const SESSION_CACHE_KEY = 'jonopod_listings_cache_v4';

interface ListingsCache {
  published: { listings: Listing[]; fromSeed: boolean } | null;
  all: Listing[] | null;
  byId: Map<string, Listing>;
  bySlug: Map<string, Listing>;
  childrenByParent: Map<string, Listing[]>;
  inquiries: TourInquiry[] | null;
  hasFirestoreData: boolean;
}

const cache: ListingsCache = {
  published: null,
  all: null,
  byId: new Map(),
  bySlug: new Map(),
  childrenByParent: new Map(),
  inquiries: null,
  hasFirestoreData: false,
};

function indexListing(l: Listing) {
  if (!l) return;
  if (l.id) cache.byId.set(l.id, l);
  if (l.slug) cache.bySlug.set(l.slug, l);
}

function indexListings(list: Listing[]) {
  list.forEach(indexListing);
}

function rebuildParentIndex(list: Listing[]) {
  cache.childrenByParent.clear();
  const map = new Map<string, Listing[]>();
  for (const l of list) {
    if (l.parent?.id) {
      map.set(l.parent.id, [...(map.get(l.parent.id) ?? []), l]);
    }
  }
  for (const [k, v] of map.entries()) {
    cache.childrenByParent.set(k, v);
  }
}

function persistSessionCache() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const payload = {
      published: cache.published,
      items: Array.from(cache.byId.values()),
      hasFirestoreData: cache.hasFirestoreData,
    };
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota / privacy errors
  }
}

// Hydrate cache on module load from seeds + sessionStorage
(() => {
  indexListings(SEED_LISTINGS);
  rebuildParentIndex(SEED_LISTINGS);
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.hasFirestoreData) {
      cache.hasFirestoreData = true;
      for (const [k, v] of cache.byId.entries()) {
        if (k.startsWith('seed-')) {
          cache.byId.delete(k);
          if (cache.bySlug.get(v.slug)?.id === k) cache.bySlug.delete(v.slug);
        }
      }
    }
    if (Array.isArray(parsed?.items)) {
      indexListings(parsed.items);
      rebuildParentIndex(parsed.items);
    }
    if (parsed?.published && Array.isArray(parsed.published.listings)) {
      cache.published = parsed.published;
      indexListings(parsed.published.listings);
    }
  } catch {
    // ignore
  }
})();

function getCachedBySlug(slug: string, isAdmin: boolean): Listing | null {
  const hit = cache.bySlug.get(slug);
  if (hit && (hit.publish === 'published' || isAdmin)) {
    return hit;
  }
  return null;
}

function getCachedChildren(parentId: string | undefined, isAdmin: boolean): Listing[] | null {
  if (!parentId) return [];
  const hit = cache.childrenByParent.get(parentId);
  if (!hit) return null;
  return isAdmin ? hit : hit.filter((l) => l.publish === 'published');
}

/* ── Shared Published Subscription ─────────────────────────────── */

type PublishedState = { listings: Listing[]; loading: boolean; fromSeed: boolean };
const publishedSubscribers = new Set<(s: PublishedState) => void>();
let publishedUnsub: (() => void) | null = null;
let publishedUrgent = false;

function notifyPublished(next: PublishedState) {
  publishedSubscribers.forEach((cb) => cb(next));
}

/** Keeps all cache layers and live subscribers consistent after a write/delete. */
function upsertInCache(item: Listing, previousSlug?: string) {
  cache.hasFirestoreData = true;
  if (previousSlug && previousSlug !== item.slug) {
    cache.bySlug.delete(previousSlug);
  }
  // Remove any seed placeholder sharing the same slug
  for (const [k, v] of cache.byId.entries()) {
    if (k.startsWith('seed-') && (v.slug === item.slug || v.slug === previousSlug)) {
      cache.byId.delete(k);
    }
  }
  indexListing(item);

  if (cache.all) {
    const filtered = cache.all.filter(
      (l) => l.id !== item.id && !(l.id.startsWith('seed-') && (l.slug === item.slug || l.slug === previousSlug))
    );
    cache.all = sortListings([...filtered, item]);
  }

  const basePublished = cache.published?.fromSeed ? [] : (cache.published?.listings ?? []);
  const withoutCurrent = basePublished.filter(
    (l) => l.id !== item.id && !(l.id.startsWith('seed-') && (l.slug === item.slug || l.slug === previousSlug))
  );
  const nextPublished = item.publish === 'published' ? sortListings([...withoutCurrent, item]) : sortListings(withoutCurrent);
  cache.published = { listings: nextPublished, fromSeed: false };
  notifyPublished({ listings: nextPublished, loading: false, fromSeed: false });

  rebuildParentIndex(Array.from(cache.byId.values()));
  persistSessionCache();
}

function removeFromCache(id: string) {
  cache.hasFirestoreData = true;
  const prev = cache.byId.get(id);
  cache.byId.delete(id);
  if (prev?.slug) {
    cache.bySlug.delete(prev.slug);
    for (const [k, v] of cache.byId.entries()) {
      if (k.startsWith('seed-') && v.slug === prev.slug) {
        cache.byId.delete(k);
      }
    }
  }
  if (cache.all) {
    cache.all = cache.all.filter((l) => l.id !== id && !(prev?.slug && l.id.startsWith('seed-') && l.slug === prev.slug));
  }
  if (cache.published) {
    const nextPub = cache.published.listings.filter(
      (l) => l.id !== id && !(prev?.slug && l.id.startsWith('seed-') && l.slug === prev.slug)
    );
    cache.published = { listings: nextPub, fromSeed: false };
    notifyPublished({ listings: nextPub, loading: false, fromSeed: false });
  }
  cache.childrenByParent.delete(id);
  rebuildParentIndex(Array.from(cache.byId.values()));
  persistSessionCache();
}

// Keep listings cache immediately consistent whenever an owner is deleted
onOwnerDeleted((deletedOwnerId) => {
  let changed = false;
  const stripOwner = (l: Listing): Listing => {
    if (l.ownerId !== deletedOwnerId) return l;
    changed = true;
    const { ownerId: _drop, ...rest } = l;
    return rest;
  };
  for (const [docId, item] of cache.byId.entries()) {
    if (item.ownerId === deletedOwnerId) {
      const next = stripOwner(item);
      cache.byId.set(docId, next);
      if (next.slug) cache.bySlug.set(next.slug, next);
    }
  }
  if (!changed) return;
  if (cache.all) {
    cache.all = cache.all.map(stripOwner);
  }
  if (cache.published) {
    const nextPub = cache.published.listings.map(stripOwner);
    cache.published = { ...cache.published, listings: nextPub };
    notifyPublished({ listings: nextPub, loading: false, fromSeed: cache.published.fromSeed });
  }
  rebuildParentIndex(Array.from(cache.byId.values()));
  persistSessionCache();
});

function ensurePublishedSubscription(urgent = false) {
  if (publishedUnsub && (!urgent || publishedUrgent)) return;
  if (publishedUnsub && urgent && !publishedUrgent) {
    publishedUnsub();
    publishedUnsub = null;
  }
  if (urgent) publishedUrgent = true;
  publishedUnsub = lazySubscribe((fb) => fb.onSnapshot(
    fb.query(fb.collection(fb.db, COL), fb.where('publish', '==', 'published')),
    (snap) => {
      const list = snap.docs.map((d) => fromDoc(d.id, d.data()));
      if (list.length) {
        cache.hasFirestoreData = true;
        const sorted = sortListings(list);
        cache.published = { listings: sorted, fromSeed: false };
        indexListings(sorted);
        rebuildParentIndex(Array.from(cache.byId.values()));
        persistSessionCache();
        notifyPublished({ listings: sorted, loading: false, fromSeed: false });
      } else if (cache.hasFirestoreData || (cache.all && cache.all.length > 0)) {
        cache.published = { listings: [], fromSeed: false };
        persistSessionCache();
        notifyPublished({ listings: [], loading: false, fromSeed: false });
      } else {
        cache.published = { listings: PUBLISHED_SEEDS, fromSeed: true };
        indexListings(PUBLISHED_SEEDS);
        rebuildParentIndex(PUBLISHED_SEEDS);
        persistSessionCache();
        notifyPublished({ listings: PUBLISHED_SEEDS, loading: false, fromSeed: true });
      }
    },
    (err) => {
      console.warn('Published listings unavailable, using seeds:', err.message);
      if (!cache.published) {
        cache.published = { listings: PUBLISHED_SEEDS, fromSeed: true };
      }
      notifyPublished({ listings: cache.published.listings, loading: false, fromSeed: cache.published.fromSeed });
    }
  ), urgent);
}

/* ── Reads ─────────────────────────────────────────────────────── */

/**
 * Public listings. Serves instantly from memory/session cache when
 * navigating back, while staying live via a shared Firestore listener.
 */
export function usePublishedListings(urgent = false) {
  const [state, setState] = useState<PublishedState>(() =>
    cache.published
      ? { listings: cache.published.listings, loading: false, fromSeed: cache.published.fromSeed }
      : { listings: [], loading: true, fromSeed: false }
  );

  useEffect(() => {
    publishedSubscribers.add(setState);
    ensurePublishedSubscription(urgent);
    if (cache.published) {
      setState({ listings: cache.published.listings, loading: false, fromSeed: cache.published.fromSeed });
    }
    return () => {
      publishedSubscribers.delete(setState);
    };
  }, [urgent]);

  return state;
}

/** Admin: every listing in any state. */
export function useAllListings(enabled: boolean) {
  const [state, setState] = useState<{ listings: Listing[]; loading: boolean; error: string | null }>(() =>
    cache.all
      ? { listings: cache.all, loading: false, error: null }
      : { listings: [], loading: enabled, error: null }
  );

  useEffect(() => {
    if (!enabled) {
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
      return;
    }
    if (cache.all) {
      setState({ listings: cache.all, loading: false, error: null });
    }
    return lazySubscribe((fb) => fb.onSnapshot(
      fb.collection(fb.db, COL),
      (snap) => {
        const docs = snap.docs.map((d) => fromDoc(d.id, d.data()));
        // Backfill missing propertyId fields on legacy Firestore documents for admins.
        for (const d of snap.docs) {
          const rawPid = d.data()?.propertyId;
          if (typeof rawPid === 'string' && isValidPropertyId(rawPid)) continue;
          if (backfilledPropertyIds.has(d.id)) continue;
          backfilledPropertyIds.add(d.id);
          void (async () => {
            try {
              const pid = await generateUniquePropertyId(d.id, fallbackPropertyId(d.id));
              await fb.updateDoc(fb.doc(fb.db, COL, d.id), { propertyId: pid });
            } catch {
              // Legacy doc may require full sanitize via Editor save
            }
          })();
        }
        if (docs.length > 0) {
          cache.hasFirestoreData = true;
          for (const [k, v] of cache.byId.entries()) {
            if (k.startsWith('seed-')) {
              cache.byId.delete(k);
              if (cache.bySlug.get(v.slug)?.id === k) {
                cache.bySlug.delete(v.slug);
              }
            }
          }
        }
        const sorted = sortListings(docs);
        cache.all = sorted;
        indexListings(sorted);
        rebuildParentIndex(sorted);
        if (cache.hasFirestoreData) {
          const pub = sorted.filter((l) => l.publish === 'published');
          cache.published = { listings: pub, fromSeed: false };
          notifyPublished({ listings: pub, loading: false, fromSeed: false });
        }
        persistSessionCache();
        setState({ listings: sorted, loading: false, error: null });
      },
      (err) => setState((prev) => ({ listings: prev.listings, loading: false, error: err.message }))
    ), true);
  }, [enabled]);

  return state;
}

function sortListings(list: Listing[]) {
  return [...list].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

/**
 * Loads one listing by slug. Renders immediately from cache if already
 * loaded from the showcase or a previous visit, and updates live.
 */
export function useListingBySlug(slug: string, isAdmin: boolean) {
  const [state, setState] = useState<{ listing: Listing | null; loading: boolean }>(() => {
    const cached = getCachedBySlug(slug, isAdmin);
    return cached ? { listing: cached, loading: false } : { listing: null, loading: true };
  });

  useEffect(() => {
    const cached = getCachedBySlug(slug, isAdmin);
    if (cached) {
      setState({ listing: cached, loading: false });
    } else {
      setState({ listing: null, loading: true });
    }

    return lazySubscribe((fb) => fb.onSnapshot(
      fb.query(
        fb.collection(fb.db, COL),
        ...(isAdmin
          ? [fb.where('slug', '==', slug), fb.limit(1)]
          : [fb.where('slug', '==', slug), fb.where('publish', '==', 'published'), fb.limit(1)])
      ),
      (snap) => {
        if (!snap.empty) {
          const docItem = fromDoc(snap.docs[0].id, snap.docs[0].data());
          upsertInCache(docItem);
          setState({ listing: docItem, loading: false });
        } else {
          // Only fall back to seeds if Firestore has not been populated/mutated
          const knownInCache = cache.bySlug.get(slug);
          const blockedByStatus = knownInCache && !knownInCache.id.startsWith('seed-') && knownInCache.publish !== 'published' && !isAdmin;
          const allowSeed = !cache.hasFirestoreData && !blockedByStatus;
          const seed = allowSeed
            ? SEED_LISTINGS.find((l) => l.slug === slug && (l.publish === 'published' || isAdmin))
            : undefined;
          setState({ listing: seed ?? null, loading: false });
        }
      },
      (err) => {
        console.warn('Listing lookup failed, trying cache/seed:', err.message);
        const seed = !cache.hasFirestoreData
          ? SEED_LISTINGS.find((l) => l.slug === slug && (l.publish === 'published' || isAdmin))
          : undefined;
        setState({ listing: getCachedBySlug(slug, isAdmin) ?? seed ?? null, loading: false });
      }
    ), !cached);
  }, [slug, isAdmin]);

  return state;
}

export function useListingById(id: string | null) {
  const [state, setState] = useState<{ listing: Listing | null; loading: boolean }>(() => {
    if (!id) return { listing: null, loading: false };
    const cached = cache.byId.get(id);
    return cached ? { listing: cached, loading: false } : { listing: null, loading: true };
  });

  useEffect(() => {
    if (!id) {
      setState({ listing: null, loading: false });
      return;
    }
    const cached = cache.byId.get(id);
    if (cached) {
      setState({ listing: cached, loading: false });
    } else {
      setState({ listing: null, loading: true });
    }
    return lazySubscribe((fb) => fb.onSnapshot(
      fb.doc(fb.db, COL, id),
      (snap) => {
        if (snap.exists()) {
          const item = fromDoc(snap.id, snap.data());
          upsertInCache(item);
          setState({ listing: item, loading: false });
        } else {
          const seed = SEED_LISTINGS.find((l) => l.id === id) ?? null;
          setState({ listing: seed, loading: false });
        }
      },
      () => setState({ listing: cache.byId.get(id) ?? null, loading: false })
    ), true);
  }, [id]);
  return state;
}

/**
 * Public-safe lookup of a project by id (used by apartment pages).
 * Serves immediately from cache when available.
 */
export function useParentListing(id: string | undefined) {
  const [state, setState] = useState<{ listing: Listing | null; loading: boolean }>(() => {
    if (!id) return { listing: null, loading: false };
    const cached = cache.byId.get(id);
    return cached ? { listing: cached, loading: false } : { listing: null, loading: true };
  });

  useEffect(() => {
    if (!id) {
      setState({ listing: null, loading: false });
      return;
    }
    const cached = cache.byId.get(id);
    if (cached) {
      setState({ listing: cached, loading: false });
    } else {
      setState((s) => ({ ...s, loading: true }));
    }
    const seed = SEED_LISTINGS.find((l) => l.id === id) ?? null;
    return lazySubscribe((fb) => fb.onSnapshot(
      fb.doc(fb.db, COL, id),
      (snap) => {
        if (snap.exists()) {
          const item = fromDoc(snap.id, snap.data());
          upsertInCache(item);
          setState({ listing: item, loading: false });
        } else {
          setState({ listing: seed, loading: false });
        }
      },
      () => setState({ listing: cache.byId.get(id) ?? seed, loading: false })
    ), !cached);
  }, [id]);
  return state;
}

/**
 * Apartment listings that belong to a project. Serves immediately from cache
 * when available and stays synced via Firestore.
 */
export function useChildListings(parentId: string | undefined, isAdmin: boolean) {
  const [state, setState] = useState<{ listings: Listing[]; loading: boolean }>(() => {
    if (!parentId) return { listings: [], loading: false };
    const cached = getCachedChildren(parentId, isAdmin);
    return cached ? { listings: cached, loading: false } : { listings: [], loading: true };
  });

  useEffect(() => {
    if (!parentId) {
      setState({ listings: [], loading: false });
      return;
    }
    const cached = getCachedChildren(parentId, isAdmin);
    if (cached) {
      setState({ listings: cached, loading: false });
    }
    const seeds = SEED_LISTINGS.filter(
      (l) => l.parent?.id === parentId && (l.publish === 'published' || isAdmin)
    );
    return lazySubscribe((fb) => fb.onSnapshot(
      fb.query(
        fb.collection(fb.db, COL),
        ...(isAdmin
          ? [fb.where('parent.id', '==', parentId)]
          : [fb.where('parent.id', '==', parentId), fb.where('publish', '==', 'published')])
      ),
      (snap) => {
        const list = snap.docs.map((d) => fromDoc(d.id, d.data()));
        const resolved = list.length ? list : (!cache.hasFirestoreData ? seeds : []);
        indexListings(resolved);
        cache.childrenByParent.set(parentId, resolved);
        persistSessionCache();
        setState({ listings: resolved, loading: false });
      },
      (err) => {
        console.warn('Child listings unavailable, using cache/seeds:', err.message);
        setState({ listings: cached ?? seeds, loading: false });
      }
    ), !cached);
  }, [parentId, isAdmin]);
  return state;
}

/* ── Writes ────────────────────────────────────────────────────── */

const backfilledPropertyIds = new Set<string>();
const reservedPropertyIds = new Set<string>();
const reservedSlugs = new Set<string>();

function isPropertyIdInCache(propertyId: string, exceptId?: string): boolean {
  const normalized = normalizePropertyId(propertyId);
  if (!normalized) return false;
  for (const [docId, item] of cache.byId.entries()) {
    if (docId === exceptId || docId.startsWith('seed-')) continue;
    if (normalizePropertyId(item.propertyId) === normalized) return true;
  }
  return false;
}

export async function isPropertyIdTaken(propertyId: string, exceptId?: string): Promise<boolean> {
  const normalized = normalizePropertyId(propertyId);
  if (!normalized) return false;
  const fb = await loadFirebase();
  const snap = await fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('propertyId', '==', normalized), fb.limit(2)));
  return snap.docs.some((d) => d.id !== exceptId);
}

/**
 * Generates a random unique readable Property ID (3 letters + 100000–900000),
 * verifying against both local cache and Firestore.
 */
export async function generateUniquePropertyId(exceptId?: string, preferred?: string): Promise<string> {
  const pref = normalizePropertyId(preferred);
  if (
    pref &&
    isValidPropertyId(pref) &&
    !reservedPropertyIds.has(pref) &&
    !isPropertyIdInCache(pref, exceptId) &&
    !(await isPropertyIdTaken(pref, exceptId))
  ) {
    reservedPropertyIds.add(pref);
    return pref;
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const candidate = generatePropertyId();
    if (reservedPropertyIds.has(candidate) || isPropertyIdInCache(candidate, exceptId)) continue;
    if (!(await isPropertyIdTaken(candidate, exceptId))) {
      reservedPropertyIds.add(candidate);
      return candidate;
    }
  }
  throw new Error('Could not generate a unique Property ID. Please try again.');
}

export async function isSlugTaken(slug: string, exceptId?: string): Promise<boolean> {
  const fb = await loadFirebase();
  const snap = await fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('slug', '==', slug), fb.limit(2)));
  return snap.docs.some((d) => d.id !== exceptId);
}

/**
 * Checks Firestore for another single apartment listing already linked to the
 * same project unit, enforcing a strict 1-to-1 single-source-of-truth link.
 */
export async function isUnitLinkTaken(
  parentId: string,
  unitId: string,
  exceptId?: string,
  unitCode?: string
): Promise<Listing | null> {
  if (!parentId || !unitId || parentId.startsWith('seed-')) return null;
  const fb = await loadFirebase();
  const snap = await fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('parent.id', '==', parentId)));
  const targetIdLower = unitId.toLowerCase();
  const targetCodeLower = unitCode?.trim().toLowerCase();
  for (const d of snap.docs) {
    if (d.id === exceptId) continue;
    const item = fromDoc(d.id, d.data());
    const linked = item.parent?.unitId?.trim();
    if (!linked) continue;
    const linkedLower = linked.toLowerCase();
    if (linked === unitId || linkedLower === targetIdLower || (targetCodeLower && linkedLower === targetCodeLower)) {
      return item;
    }
  }
  return null;
}

/** Builds a clean, schema-valid Firestore payload without the top-level `id` field. */
function buildDocumentPayload(listing: Listing, now: string): Record<string, unknown> {
  const { id: _id, propertyId: rawPid, ...rest } = sanitizeListing(listing);
  const normalizedPid = normalizePropertyId(rawPid);
  const validPid = normalizedPid && isValidPropertyId(normalizedPid) ? normalizedPid : undefined;
  return clean({
    ...rest,
    ...(validPid ? { propertyId: validPid } : {}),
    updatedAt: now,
  });
}

/**
 * Creates or updates a listing. Returns the document id.
 * - Saving a single listing linked to a project enforces project-owned floor
 *   specs (`core.totalFloors` from the project, and `core.floor` from the
 *   linked unit row) and atomically syncs unit-level specs (size, beds, baths,
 *   balconies, facing, price) back to the parent project's matching `units` row.
 * - Saving a project enforces linked single listings as the source of truth
 *   for unit-level specs, atomically propagates updated project `totalFloors`
 *   and unit `floor` down to all linked child documents, and cleanly clears
 *   dangling `unitId` links if any unit row was removed.
 */
export async function saveListing(listing: Listing, uid: string): Promise<string> {
  const now = new Date().toISOString();
  const prevSlug = listing.id ? cache.byId.get(listing.id)?.slug : undefined;
  let sanitizedInput = sanitizeListing(listing);
  if (sanitizedInput.ownerId?.startsWith('seed-')) {
    const persistedOwnerId = await ensureOwnerPersisted(sanitizedInput.ownerId, uid);
    sanitizedInput = { ...sanitizedInput, ownerId: persistedOwnerId };
  }
  const existingDocId = sanitizedInput.id && !sanitizedInput.id.startsWith('seed-') ? sanitizedInput.id : undefined;
  const requestedPid = normalizePropertyId(sanitizedInput.propertyId);
  const propertyId =
    requestedPid && isValidPropertyId(requestedPid) && !(await isPropertyIdTaken(requestedPid, existingDocId))
      ? requestedPid
      : await generateUniquePropertyId(existingDocId);

  const fb = await loadFirebase();
  const targetRef = existingDocId ? fb.doc(fb.db, COL, existingDocId) : fb.doc(fb.collection(fb.db, COL));
  const docId = targetRef.id;

  try {
    /* ── Case A: Linked single listing → inherit project floor/totalFloors & sync unit specs to parent ── */
    if (
      sanitizedInput.kind === 'single' &&
      sanitizedInput.parent?.id &&
      !sanitizedInput.parent.id.startsWith('seed-')
    ) {
      const parentId = sanitizedInput.parent.id;
      const parentRef = fb.doc(fb.db, COL, parentId);
      const parentSnap = await fb.getDoc(parentRef);

      let childToSave: Listing = { ...sanitizedInput, id: docId, propertyId };
      let parentPayload: Record<string, unknown> | null = null;
      let updatedParentDoc: Listing | null = null;

      if (parentSnap.exists()) {
        const parentDoc = fromDoc(parentSnap.id, parentSnap.data());
        if (parentDoc.kind === 'project') {
          if (childToSave.parent?.unitId) {
            const uIdx = findUnitIndex(parentDoc.units, childToSave.parent.unitId);
            if (uIdx >= 0) {
              const prevUnit = parentDoc.units[uIdx];
              if (childToSave.parent.unitId !== prevUnit.id) {
                childToSave = { ...childToSave, parent: { id: parentId, unitId: prevUnit.id } };
              }
              const nextUnit = syncUnitFromListing(prevUnit, childToSave);
              if (!unitSyncedFieldsEqual(prevUnit, nextUnit)) {
                const nextUnits = parentDoc.units.map((u, i) => (i === uIdx ? nextUnit : u));
                parentPayload = buildDocumentPayload({ ...parentDoc, units: nextUnits, updatedAt: now }, now);
                updatedParentDoc = fromDoc(parentId, parentPayload);
              }
            }
          }
          // Enforce project-owned floor (from linked unit) & totalFloors (from project) in the saved document.
          childToSave = applyProjectFloorSpecs(childToSave, updatedParentDoc ?? parentDoc);
        }
      }

      const baseChildPayload = buildDocumentPayload(childToSave, now);
      const childPayload = existingDocId ? baseChildPayload : { ...baseChildPayload, createdAt: now, createdBy: uid };

      if (parentPayload && updatedParentDoc) {
        const batch = fb.writeBatch(fb.db);
        batch.set(targetRef, childPayload);
        batch.set(parentRef, parentPayload);
        await batch.commit();
      } else {
        await fb.setDoc(targetRef, childPayload);
      }

      const savedChild = fromDoc(docId, childPayload);
      if (sanitizedInput.id && sanitizedInput.id.startsWith('seed-')) {
        cache.byId.delete(sanitizedInput.id);
      }
      upsertInCache(savedChild, prevSlug);
      if (updatedParentDoc) {
        upsertInCache(updatedParentDoc);
      }
      return docId;
    }

    /* ── Case B: Existing project → protect linked units, propagate floor/totalFloors & clean removed links ── */
    if (sanitizedInput.kind === 'project' && existingDocId) {
      const [prevProjectSnap, childrenSnap] = await Promise.all([
        fb.getDoc(targetRef),
        fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('parent.id', '==', existingDocId))),
      ]);
      const prevProjectDoc = prevProjectSnap.exists() ? fromDoc(prevProjectSnap.id, prevProjectSnap.data()) : null;
      const children = childrenSnap.docs.map((d) => fromDoc(d.id, d.data()));

      // Single listings are authoritative for unit-level specs; project remains authoritative for floor & totalFloors.
      const syncedProject = withLinkedUnits({ ...sanitizedInput, id: docId, propertyId }, children);

      // Update linked children atomically:
      // 1) If a linked unit row was deleted, unlink `unitId` while preserving legacy specs + latest floor/totalFloors.
      // 2) Otherwise, propagate project-owned `totalFloors` and linked unit `floor` down to each child document.
      const childUpdates: { ref: ReturnType<typeof fb.doc>; payload: Record<string, unknown>; item: Listing }[] = [];
      for (const child of children) {
        const linkedUid = child.parent?.unitId;
        if (linkedUid && findUnitIndex(syncedProject.units, linkedUid) < 0) {
          const prevUnit = prevProjectDoc ? linkedUnit(child, prevProjectDoc) : undefined;
          const hydrated = prevUnit ? hydrateLegacyFromUnit(child, prevUnit) : child;
          const unlinkedChild: Listing = {
            ...hydrated,
            parent: { id: existingDocId },
            core: {
              ...hydrated.core,
              ...(prevUnit && hydrated.core.floor === undefined ? { floor: prevUnit.floor } : {}),
              totalFloors: syncedProject.core.totalFloors,
              floorSummary: syncedProject.core.floorSummary,
            },
            updatedAt: now,
          };
          const cPayload = buildDocumentPayload(unlinkedChild, now);
          childUpdates.push({
            ref: fb.doc(fb.db, COL, child.id),
            payload: cPayload,
            item: fromDoc(child.id, cPayload),
          });
          continue;
        }

        const syncedChild = applyProjectFloorSpecs(child, syncedProject);
        if (syncedChild !== child) {
          const cPayload = buildDocumentPayload({ ...syncedChild, updatedAt: now }, now);
          childUpdates.push({
            ref: fb.doc(fb.db, COL, child.id),
            payload: cPayload,
            item: fromDoc(child.id, cPayload),
          });
        }
      }

      const projectPayload = buildDocumentPayload(syncedProject, now);
      if (childUpdates.length > 0) {
        const batch = fb.writeBatch(fb.db);
        batch.set(targetRef, projectPayload);
        for (const u of childUpdates) {
          batch.set(u.ref, u.payload);
        }
        await batch.commit();
      } else {
        await fb.setDoc(targetRef, projectPayload);
      }

      const savedProject = fromDoc(docId, projectPayload);
      upsertInCache(savedProject, prevSlug);
      for (const u of childUpdates) {
        upsertInCache(u.item);
      }
      return docId;
    }

    /* ── Case C: Standalone single listing or newly created project ── */
    const basePayload = buildDocumentPayload({ ...sanitizedInput, id: docId, propertyId }, now);
    const payload = existingDocId ? basePayload : { ...basePayload, createdAt: now, createdBy: uid };
    await fb.setDoc(targetRef, payload);

    const saved = fromDoc(docId, payload);
    if (sanitizedInput.id && sanitizedInput.id.startsWith('seed-')) {
      cache.byId.delete(sanitizedInput.id);
    }
    upsertInCache(saved, prevSlug);
    return docId;
  } catch (err) {
    handleFirestoreError(err, existingDocId ? OperationType.UPDATE : OperationType.CREATE, existingDocId ? `${COL}/${existingDocId}` : COL);
  }
}

export async function setPublishState(id: string, publish: PublishState, uid = 'admin'): Promise<string> {
  const now = new Date().toISOString();
  try {
    const prev = cache.byId.get(id);
    if (id.startsWith('seed-') && prev) {
      return await saveListing({ ...prev, publish }, uid);
    }
    if (prev) {
      // Sanitize and write full document so legacy documents also pass strict schema rules
      return await saveListing({ ...prev, publish, updatedAt: now }, prev.createdBy || uid);
    }
    const fb = await loadFirebase();
    await fb.updateDoc(fb.doc(fb.db, COL, id), { publish, updatedAt: now });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL}/${id}`);
  }
}

export async function publishListing(id: string, uid = 'admin'): Promise<string> {
  return setPublishState(id, 'published', uid);
}

export async function unpublishListing(id: string, uid = 'admin'): Promise<string> {
  return setPublishState(id, 'draft', uid);
}

export async function archiveListing(id: string, uid = 'admin'): Promise<string> {
  return setPublishState(id, 'archived', uid);
}

export async function deleteListing(id: string) {
  try {
    if (id && !id.startsWith('seed-')) {
      const fb = await loadFirebase();
      const targetRef = fb.doc(fb.db, COL, id);
      const [targetSnap, childrenSnap] = await Promise.all([
        fb.getDoc(targetRef),
        fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('parent.id', '==', id))),
      ]);

      if (!childrenSnap.empty) {
        const now = new Date().toISOString();
        const projectDoc = targetSnap.exists() ? fromDoc(targetSnap.id, targetSnap.data()) : null;
        const batch = fb.writeBatch(fb.db);
        batch.delete(targetRef);
        const unlinkedChildren: Listing[] = [];

        for (const d of childrenSnap.docs) {
          const child = fromDoc(d.id, d.data());
          const prevUnit = projectDoc ? linkedUnit(child, projectDoc) : undefined;
          const hydrated = prevUnit ? hydrateLegacyFromUnit(child, prevUnit) : child;
          const { parent: _dropParent, ...standalone } = hydrated;
          const cPayload = buildDocumentPayload({ ...standalone, updatedAt: now }, now);
          batch.set(fb.doc(fb.db, COL, child.id), cPayload);
          unlinkedChildren.push(fromDoc(child.id, cPayload));
        }

        await batch.commit();
        await deleteListingMapDocs(id);
        removeFromCache(id);
        for (const c of unlinkedChildren) {
          upsertInCache(c);
        }
        return;
      }

      await fb.deleteDoc(targetRef);
      await deleteListingMapDocs(id);
    }
    removeFromCache(id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COL}/${id}`);
  }
}

export interface DuplicateListingOptions {
  /** Optional already-loaded parent project (used as fallback if the parent doc was deleted). */
  parentProject?: Listing | null;
  /** Optional already-loaded child listings (for projects) so unit specs stay authoritative. */
  projectChildren?: Listing[];
}

export interface DuplicateListingResult {
  id: string;
  listing: Listing;
  /** Set when a linked unit page was copied and detached from its exclusive unit slot. */
  detachedUnitCode?: string;
  /** Set when a linked listing's parent did not exist in Firestore and inherited fields were materialized standalone. */
  detachedParent?: boolean;
}

/**
 * Atomically reserves `candidate` in memory before checking Firestore so concurrent
 * copy requests in the same session can never pick the same slug.
 */
async function tryReserveSlug(candidate: string): Promise<boolean> {
  if (reservedSlugs.has(candidate)) return false;
  reservedSlugs.add(candidate);
  try {
    const taken = await isSlugTaken(candidate);
    if (taken) {
      reservedSlugs.delete(candidate);
      return false;
    }
    return true;
  } catch (err) {
    reservedSlugs.delete(candidate);
    throw err;
  }
}

/**
 * Creates a deep-cloned, self-consistent draft duplicate of any listing:
 * - Generates a unique URL slug (avoiding `-copy-copy` chains and concurrent races)
 *   and a brand-new unique Property ID.
 * - Preserves all specs, media, sections, amenities, verification, and contact details.
 * - For linked single properties: resolves the live parent project from Firestore,
 *   preserves unit floor/facing/specs before detaching `unitId` (1-to-1 unit rule),
 *   and falls back cleanly to a standalone draft if the parent no longer exists.
 * - For multi-unit projects: folds linked single-page unit specs into the copied unit
 *   rows and assigns fresh unit IDs.
 */
export async function duplicateListing(
  l: Listing,
  uid: string,
  options: DuplicateListingOptions = {}
): Promise<DuplicateListingResult> {
  const fb = await loadFirebase();

  let persistedParent: Listing | null = null;
  let fallbackParent: Listing | null = options.parentProject ?? null;
  let projectChildren: Listing[] | undefined = options.projectChildren;

  if (l.kind === 'single' && l.parent?.id) {
    const parentId = l.parent.id;
    if (parentId.startsWith('seed-')) {
      fallbackParent =
        fallbackParent ?? cache.byId.get(parentId) ?? SEED_LISTINGS.find((s) => s.id === parentId) ?? null;
      if (fallbackParent?.slug) {
        const snap = await fb.getDocs(
          fb.query(fb.collection(fb.db, COL), fb.where('slug', '==', fallbackParent.slug), fb.limit(1))
        );
        if (!snap.empty) {
          const found = fromDoc(snap.docs[0].id, snap.docs[0].data());
          if (found.kind === 'project') persistedParent = found;
        }
      }
    } else {
      const parentSnap = await fb.getDoc(fb.doc(fb.db, COL, parentId));
      if (parentSnap.exists()) {
        const found = fromDoc(parentSnap.id, parentSnap.data());
        if (found.kind === 'project') persistedParent = found;
      } else {
        fallbackParent = fallbackParent ?? cache.byId.get(parentId) ?? null;
      }
    }
  } else if (l.kind === 'project' && !projectChildren) {
    if (l.id && !l.id.startsWith('seed-')) {
      const cachedKids = cache.childrenByParent.get(l.id);
      if (cachedKids) {
        projectChildren = cachedKids;
      } else {
        const snap = await fb.getDocs(fb.query(fb.collection(fb.db, COL), fb.where('parent.id', '==', l.id)));
        projectChildren = snap.docs.map((d) => fromDoc(d.id, d.data()));
      }
    } else if (l.id && l.id.startsWith('seed-')) {
      projectChildren = SEED_LISTINGS.filter((s) => s.parent?.id === l.id);
    }
  }

  const knownListings = cache.all ?? Array.from(cache.byId.values());
  const existingTitles = knownListings
    .filter((item) => !cache.hasFirestoreData || !item.id.startsWith('seed-'))
    .map((item) => item.title)
    .filter(Boolean);

  const slugSource =
    l.kind === 'single' && (persistedParent || fallbackParent)
      ? withParent(l, persistedParent ?? fallbackParent)
      : l;
  const slug = await resolveUniqueCopySlug(slugSource, async (candidate) => !(await tryReserveSlug(candidate)));
  try {
    const prepared = prepareDuplicateListing(l, {
      uid,
      slug,
      persistedParent,
      fallbackParent,
      projectChildren,
      existingTitles,
    });
    const id = await saveListing(prepared.listing, uid);
    if (l.id) {
      copyListingMapDocs(l.id, id, uid).catch((err) => {
        console.warn('Could not copy GIS map for duplicated listing:', err);
      });
    }
    const saved = cache.byId.get(id) ?? { ...prepared.listing, id };
    return {
      id,
      listing: saved,
      ...(prepared.detachedUnitCode ? { detachedUnitCode: prepared.detachedUnitCode } : {}),
      ...(prepared.detachedParent ? { detachedParent: prepared.detachedParent } : {}),
    };
  } finally {
    reservedSlugs.delete(slug);
  }
}

/** Creates a draft apartment page for one unit of a project. Returns the new id. */
export async function createUnitListing(project: Listing, unit: Unit, uid: string): Promise<string> {
  if (project.id && !project.id.startsWith('seed-')) {
    const existing = await isUnitLinkTaken(project.id, unit.id, undefined, unit.code);
    if (existing) {
      throw new Error(`Unit ${unit.code} is already linked to "${existing.title}".`);
    }
  }
  const draft = draftFromUnit(project, unit, uid);
  let slug = draft.slug;
  let n = 2;
  while (await isSlugTaken(slug)) slug = withSlugSuffix(draft.slug, `-${n++}`);
  return saveListing({ ...draft, slug }, uid);
}

export async function seedListings(
  uid: string,
  which: Listing[] = SEED_LISTINGS
): Promise<{ seeded: number; skipped: number }> {
  // Seed owners first so seeded listings link to real Firestore owner document ids.
  const ownerIdMap = await seedOwners(uid);
  // Projects first so apartments can be re-pointed at the real document ids.
  const ordered = [...which].sort((a, b) => Number(!!a.parent) - Number(!!b.parent));
  const idMap = new Map<string, string>();
  const fb = await loadFirebase();
  let seeded = 0;
  let skipped = 0;
  for (const l of ordered) {
    const existingSnap = await fb.getDocs(
      fb.query(fb.collection(fb.db, COL), fb.where('slug', '==', l.slug), fb.limit(1))
    );
    if (!existingSnap.empty) {
      idMap.set(l.id, existingSnap.docs[0].id);
      skipped++;
      continue;
    }
    const parent = l.parent ? { ...l.parent, id: idMap.get(l.parent.id) ?? l.parent.id } : undefined;
    const ownerId = l.ownerId ? (ownerIdMap.get(l.ownerId) ?? l.ownerId) : undefined;
    const newId = await saveListing({ ...l, id: '', parent, ownerId }, uid);
    idMap.set(l.id, newId);
    seeded++;
  }
  return { seeded, skipped };
}

/* ── Inquiries (admin inbox) ───────────────────────────────────── */

const LOCAL_INQUIRIES_KEY = 'jonopod_contact_inquiries';

function safeStr(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function timestampToIso(raw: unknown): string {
  if (raw && typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: unknown }).toDate === 'function') {
    const d = (raw as { toDate: () => Date }).toDate();
    if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
  }
  return '';
}

function fromInquiryDoc(id: string, raw: Record<string, unknown>): TourInquiry {
  const status = raw.status === 'confirmed' || raw.status === 'completed' ? raw.status : 'pending';
  const tourType =
    raw.tourType === 'virtual-3d' || raw.tourType === 'architectural-consultation'
      ? raw.tourType
      : 'in-person';
  const intent =
    raw.intent === 'sell' || raw.intent === 'buy' || raw.intent === 'general' ? raw.intent : undefined;
  const source =
    raw.source === 'contact-section' || raw.source === 'property-page' || raw.source === 'modal'
      ? raw.source
      : undefined;
  const location = safeStr(raw.location);
  const propertySpec = safeStr(raw.propertySpec);
  const userId = safeStr(raw.userId);
  const createdAt = timestampToIso(raw.serverTimestamp) || safeStr(raw.createdAt);

  return {
    id,
    propertyId: safeStr(raw.propertyId),
    propertyTitle: safeStr(raw.propertyTitle),
    ...(userId ? { userId } : {}),
    fullName: safeStr(raw.fullName) || 'Unnamed',
    email: safeStr(raw.email),
    phone: safeStr(raw.phone),
    tourType,
    preferredDate: safeStr(raw.preferredDate),
    message: safeStr(raw.message),
    status,
    createdAt,
    ...(intent ? { intent } : {}),
    ...(location ? { location } : {}),
    ...(propertySpec ? { propertySpec } : {}),
    ...(source ? { source } : {}),
  };
}

function readLocalInquiries(): TourInquiry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_INQUIRIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((item, idx) => fromInquiryDoc(safeStr(item.id) || `local-${idx}`, item));
  } catch {
    return [];
  }
}

function mergeInquiries(remote: TourInquiry[], local: TourInquiry[]): TourInquiry[] {
  const keyOf = (i: TourInquiry) => `${safeStr(i.fullName)}|${safeStr(i.phone)}|${safeStr(i.createdAt).slice(0, 16)}`;
  const remoteKeys = new Set(remote.map(keyOf));
  const uniqueLocal = local.filter((l) => !remoteKeys.has(keyOf(l)));
  return [...remote, ...uniqueLocal].sort((a, b) =>
    safeStr(b.createdAt).localeCompare(safeStr(a.createdAt))
  );
}

const inquirySubscribers = new Set<
  React.Dispatch<React.SetStateAction<{ items: TourInquiry[]; loading: boolean; error: string | null }>>
>();

function notifyInquiries(items: TourInquiry[]) {
  cache.inquiries = items;
  inquirySubscribers.forEach((fn) => fn({ items, loading: false, error: null }));
}

export function useInquiries(enabled: boolean) {
  const [state, setState] = useState<{ items: TourInquiry[]; loading: boolean; error: string | null }>(() =>
    cache.inquiries
      ? { items: cache.inquiries, loading: false, error: null }
      : { items: readLocalInquiries(), loading: enabled, error: null }
  );
  useEffect(() => {
    if (!enabled) {
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
      return;
    }
    inquirySubscribers.add(setState);
    if (cache.inquiries) {
      setState({ items: cache.inquiries, loading: false, error: null });
    }
    const unsub = lazySubscribe((fb) => fb.onSnapshot(
      fb.collection(fb.db, 'inquiries'),
      (snap) => {
        const remote = snap.docs.map((d) => fromInquiryDoc(d.id, d.data() as Record<string, unknown>));
        const items = mergeInquiries(remote, readLocalInquiries());
        notifyInquiries(items);
      },
      (err) => {
        const local = readLocalInquiries();
        setState((prev) => ({
          items: prev.items.length > 0 ? prev.items : local,
          loading: false,
          error: err.message,
        }));
      }
    ), true);
    return () => {
      inquirySubscribers.delete(setState);
      unsub();
    };
  }, [enabled]);
  return state;
}

export async function setInquiryStatus(id: string, status: TourInquiry['status']) {
  if (cache.inquiries) {
    notifyInquiries(cache.inquiries.map((item) => (item.id === id ? { ...item, status } : item)));
  }
  if (id.startsWith('local-')) {
    try {
      const list = readLocalInquiries().map((item) =>
        item.id === id ? { ...item, status } : item
      );
      localStorage.setItem(LOCAL_INQUIRIES_KEY, JSON.stringify(list));
    } catch {
      // ignore localStorage errors
    }
    return;
  }
  try {
    const fb = await loadFirebase();
    await fb.updateDoc(fb.doc(fb.db, 'inquiries', id), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `inquiries/${id}`);
  }
}

export async function deleteInquiry(id: string) {
  if (cache.inquiries) {
    notifyInquiries(cache.inquiries.filter((item) => item.id !== id));
  }
  if (id.startsWith('local-')) {
    try {
      const list = readLocalInquiries().filter((item) => item.id !== id);
      localStorage.setItem(LOCAL_INQUIRIES_KEY, JSON.stringify(list));
    } catch {
      // ignore localStorage errors
    }
    return;
  }
  try {
    const fb = await loadFirebase();
    await fb.deleteDoc(fb.doc(fb.db, 'inquiries', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `inquiries/${id}`);
  }
}
