/* ------------------------------------------------------------------
   FIRESTORE PUBLIC REST READER FOR VERCEL SERVERLESS FUNCTIONS
   Reads strictly public data permitted by firestore.rules:
   - /listings where publish == 'published'
   - /owners (public profiles)
   Uses native fetch with tight timeouts and graceful fallback to
   published seed data so SEO/LLM endpoints never fail or hang.
------------------------------------------------------------------- */
import type {
  AmenityItem,
  CoreSpecs,
  Fact,
  Listing,
  ListingSection,
  MediaImage,
  Milestone,
  NearbyPlace,
  OverviewVisual,
  Unit,
  VerificationEvent,
} from '../../src/types/listing';
import type { Owner, OwnerType } from '../../src/types/owner';
import { SEED_LISTINGS } from '../../src/data/seedListings';
import { SEED_OWNERS } from '../../src/data/seedOwners';
import { withLinkedUnits, withParent } from '../../src/lib/hierarchy';
import { formatFacings, parseFacings, resolveFacings } from '../../src/lib/facing';
import { slugify } from '../../src/lib/format';
import { normalizeOrigin } from '../../src/lib/seoSchema';

const DEFAULT_PROJECT_ID = 'realestate-raj2026';
const DEFAULT_DB_ID = '(default)';
const FETCH_TIMEOUT_MS = 4500;

function readEnv(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[key]?.trim() || '';
}

function getFirestoreConfig() {
  const projectId = readEnv('VITE_FIREBASE_PROJECT_ID') || readEnv('FIREBASE_PROJECT_ID') || DEFAULT_PROJECT_ID;
  const databaseId = readEnv('VITE_FIREBASE_FIRESTORE_DATABASE_ID') || DEFAULT_DB_ID;
  return { projectId, databaseId };
}

/** Resolves the canonical public origin for sitemap, robots, llms.txt, and rendered HTML. */
export function resolveRequestOrigin(request: Request): string {
  const explicit = readEnv('VITE_SITE_URL') || readEnv('SITE_URL');
  if (explicit) return normalizeOrigin(explicit);

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim();
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (host) {
    return normalizeOrigin(`${proto}://${host}`);
  }

  const vercelProd = readEnv('VERCEL_PROJECT_PRODUCTION_URL') || readEnv('VERCEL_URL');
  if (vercelProd) return normalizeOrigin(vercelProd);

  try {
    return normalizeOrigin(new URL(request.url).origin);
  } catch {
    return '';
  }
}

/* ── Firestore REST Value Decoder ─────────────────────────────── */

type FsValue = {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  mapValue?: { fields?: Record<string, FsValue> };
  arrayValue?: { values?: FsValue[] };
};

interface FsDocument {
  name: string;
  fields?: Record<string, FsValue>;
  createTime?: string;
  updateTime?: string;
}

function decodeFsValue(val: FsValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('mapValue' in val) return decodeFsFields(val.mapValue?.fields);
  if ('arrayValue' in val) return (val.arrayValue?.values ?? []).map(decodeFsValue);
  return undefined;
}

function decodeFsFields(fields?: Record<string, FsValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFsValue(v);
  }
  return out;
}

function docIdFromName(name: string): string {
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ── Safe Document Normalization ──────────────────────────────── */

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v.trim() : fallback;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function normalizeListingDoc(id: string, raw: Record<string, unknown>, fallbackTime?: string): Listing | null {
  const slug = str(raw.slug);
  const title = str(raw.title);
  const publish = raw.publish === 'published' ? 'published' : raw.publish === 'archived' ? 'archived' : 'draft';
  if (!slug || publish !== 'published') return null;

  const rawCore = (raw.core && typeof raw.core === 'object' ? raw.core : {}) as CoreSpecs;
  const facings = resolveFacings(rawCore);
  const core: CoreSpecs = {
    ...rawCore,
    ...(facings.length ? { facings, facing: formatFacings(facings) } : {}),
  };

  const rawLoc = (raw.location && typeof raw.location === 'object' ? raw.location : {}) as Record<string, unknown>;
  const rawPrice = (raw.price && typeof raw.price === 'object' ? raw.price : {}) as Record<string, unknown>;
  const rawMedia = (raw.media && typeof raw.media === 'object' ? raw.media : {}) as Record<string, unknown>;
  const rawHero = (rawMedia.hero && typeof rawMedia.hero === 'object' ? rawMedia.hero : {}) as MediaImage;
  const rawTrust = (raw.trust && typeof raw.trust === 'object' ? raw.trust : {}) as Record<string, unknown>;
  const rawContact = (raw.contact && typeof raw.contact === 'object' ? raw.contact : {}) as Record<string, unknown>;
  const rawSeo = (raw.seo && typeof raw.seo === 'object' ? raw.seo : undefined) as Listing['seo'];
  const rawParent = (raw.parent && typeof raw.parent === 'object' ? raw.parent : undefined) as Listing['parent'];

  const rawUnits = Array.isArray(raw.units) ? (raw.units as Partial<Unit>[]) : [];
  const units: Unit[] = rawUnits.map((u, idx) => {
    const uFacings = Array.isArray(u.facings) ? parseFacings(u.facings) : parseFacings(u.facing);
    return {
      id: str(u.id) || `u-${idx + 1}`,
      code: str(u.code),
      floor: Math.max(0, num(u.floor) ?? 1),
      sizeSqft: Math.max(0, num(u.sizeSqft) ?? 0),
      beds: Math.max(0, num(u.beds) ?? 0),
      baths: Math.max(0, num(u.baths) ?? 0),
      balconies: Math.max(0, num(u.balconies) ?? 0),
      facing: formatFacings(uFacings),
      facings: uFacings,
      price: Math.max(0, num(u.price) ?? 0),
      status: u.status === 'booked' || u.status === 'sold' ? u.status : 'available',
      ...(str(u.floorPlanUrl) ? { floorPlanUrl: str(u.floorPlanUrl) } : {}),
    };
  });

  const rawAmenities = Array.isArray(raw.amenities) ? raw.amenities : [];
  const amenities: AmenityItem[] = rawAmenities
    .map((a): AmenityItem | null => {
      if (typeof a === 'string' && a.trim()) return { label: a.trim() };
      if (a && typeof a === 'object') {
        const obj = a as Record<string, unknown>;
        const label = str(obj.label);
        if (!label) return null;
        return {
          label,
          ...(str(obj.detail) ? { detail: str(obj.detail) } : {}),
        };
      }
      return null;
    })
    .filter((a): a is AmenityItem => a !== null);

  const validCategories = new Set(['apartment', 'duplex', 'penthouse', 'house', 'commercial', 'land']);
  const category = validCategories.has(str(raw.category)) ? (str(raw.category) as Listing['category']) : 'apartment';
  const validConstruction = new Set(['upcoming', 'ongoing', 'ready']);
  const construction = validConstruction.has(str(raw.construction))
    ? (str(raw.construction) as Listing['construction'])
    : 'ready';

  return {
    id,
    ...(str(raw.propertyId) ? { propertyId: str(raw.propertyId) } : {}),
    slug,
    kind: raw.kind === 'project' ? 'project' : 'single',
    ...(rawParent?.id ? { parent: { id: str(rawParent.id), ...(str(rawParent.unitId) ? { unitId: str(rawParent.unitId) } : {}) } } : {}),
    ...(str(raw.ownerId) ? { ownerId: str(raw.ownerId) } : {}),
    category,
    publish: 'published',
    construction,
    featured: Boolean(raw.featured),
    title: title || slug,
    ...(raw.titleMode === 'price' ? { titleMode: 'price' } : { titleMode: 'name' }),
    summary: str(raw.summary),
    location: {
      area: str(rawLoc.area),
      city: str(rawLoc.city) || 'Rajshahi',
      address: str(rawLoc.address),
      ...(str(rawLoc.mapEmbedUrl) ? { mapEmbedUrl: str(rawLoc.mapEmbedUrl) } : {}),
      ...(str(rawLoc.mapFrom) ? { mapFrom: str(rawLoc.mapFrom) } : {}),
      ...(str(rawLoc.mapTo) ? { mapTo: str(rawLoc.mapTo) } : {}),
      ...(rawLoc.geo &&
      typeof rawLoc.geo === 'object' &&
      typeof (rawLoc.geo as { lat?: unknown }).lat === 'number' &&
      typeof (rawLoc.geo as { lng?: unknown }).lng === 'number'
        ? { geo: { lat: (rawLoc.geo as { lat: number }).lat, lng: (rawLoc.geo as { lng: number }).lng } }
        : {}),
    },
    price: {
      amount: Math.max(0, num(rawPrice.amount) ?? 0),
      ...(num(rawPrice.maxAmount) ? { maxAmount: num(rawPrice.maxAmount) } : {}),
      ...(str(rawPrice.label) ? { label: str(rawPrice.label) } : {}),
      negotiable: Boolean(rawPrice.negotiable),
    },
    core,
    facts: Array.isArray(raw.facts) ? (raw.facts as Fact[]) : [],
    units,
    media: {
      hero: {
        url: str(rawHero.url),
        ...(str(rawHero.caption) ? { caption: str(rawHero.caption) } : {}),
        ...(str(rawHero.room) ? { room: str(rawHero.room) } : {}),
      },
      gallery: Array.isArray(rawMedia.gallery) ? (rawMedia.gallery as MediaImage[]) : [],
      floorPlans: Array.isArray(rawMedia.floorPlans) ? (rawMedia.floorPlans as MediaImage[]) : [],
      ...(rawMedia.satelliteImage && typeof rawMedia.satelliteImage === 'object'
        ? { satelliteImage: rawMedia.satelliteImage as MediaImage }
        : {}),
      ...(Array.isArray(rawMedia.overviewVisuals)
        ? { overviewVisuals: rawMedia.overviewVisuals as OverviewVisual[] }
        : {}),
      ...(str(rawMedia.videoUrl) ? { videoUrl: str(rawMedia.videoUrl) } : {}),
    },
    nearby: Array.isArray(raw.nearby) ? (raw.nearby as NearbyPlace[]) : [],
    amenities,
    verification: Array.isArray(raw.verification) ? (raw.verification as VerificationEvent[]) : [],
    ...(Array.isArray(raw.sections) ? { sections: raw.sections as ListingSection[] } : {}),
    trust: {
      developer: str(rawTrust.developer),
      ...(str(rawTrust.rajukApproval) ? { rajukApproval: str(rawTrust.rajukApproval) } : {}),
      ...(str(rawTrust.landTitle) ? { landTitle: str(rawTrust.landTitle) } : {}),
      milestones: Array.isArray(rawTrust.milestones) ? (rawTrust.milestones as Milestone[]) : [],
    },
    contact: {
      phone: str(rawContact.phone),
      ...(str(rawContact.name) ? { name: str(rawContact.name) } : {}),
      ...(str(rawContact.designation) ? { designation: str(rawContact.designation) } : {}),
      ...(str(rawContact.company) ? { company: str(rawContact.company) } : {}),
      ...(str(rawContact.whatsapp) ? { whatsapp: str(rawContact.whatsapp) } : {}),
      ...(str(rawContact.email) ? { email: str(rawContact.email) } : {}),
      ...(str(rawContact.hours) ? { hours: str(rawContact.hours) } : {}),
      ...(str(rawContact.address) ? { address: str(rawContact.address) } : {}),
    },
    ...(rawSeo ? { seo: rawSeo } : {}),
    createdAt: str(raw.createdAt) || fallbackTime || new Date().toISOString(),
    updatedAt: str(raw.updatedAt) || fallbackTime || new Date().toISOString(),
    createdBy: '',
  };
}

function normalizeOwnerDoc(id: string, raw: Record<string, unknown>, fallbackTime?: string): Owner | null {
  const name = str(raw.name);
  if (!name) return null;
  const slug = str(raw.slug) || slugify(name);
  if (!slug) return null;
  const type: OwnerType = raw.type === 'individual' ? 'individual' : 'company';

  return {
    id,
    slug,
    type,
    name,
    ...(str(raw.tagline) ? { tagline: str(raw.tagline) } : {}),
    ...(str(raw.roleLabel) ? { roleLabel: str(raw.roleLabel) } : {}),
    ...(str(raw.logoUrl) ? { logoUrl: str(raw.logoUrl) } : {}),
    ...(str(raw.coverUrl) ? { coverUrl: str(raw.coverUrl) } : {}),
    ...(str(raw.bio) ? { bio: str(raw.bio) } : {}),
    verified: Boolean(raw.verified),
    ...(str(raw.phone) ? { phone: str(raw.phone) } : {}),
    ...(str(raw.whatsapp) ? { whatsapp: str(raw.whatsapp) } : {}),
    ...(str(raw.email) ? { email: str(raw.email) } : {}),
    ...(str(raw.website) ? { website: str(raw.website) } : {}),
    ...(str(raw.facebook) ? { facebook: str(raw.facebook) } : {}),
    ...(str(raw.hours) ? { hours: str(raw.hours) } : {}),
    ...(str(raw.location) ? { location: str(raw.location) } : {}),
    ...(str(raw.address) ? { address: str(raw.address) } : {}),
    ...(num(raw.establishedYear) ? { establishedYear: Math.round(num(raw.establishedYear)!) } : {}),
    ...(str(raw.registrationNo) ? { registrationNo: str(raw.registrationNo) } : {}),
    ...(num(raw.completedProjects) !== undefined ? { completedProjects: Math.round(num(raw.completedProjects)!) } : {}),
    createdAt: str(raw.createdAt) || fallbackTime || new Date().toISOString(),
    updatedAt: str(raw.updatedAt) || fallbackTime || new Date().toISOString(),
    createdBy: '',
  };
}

/** Resolves project/unit inheritance so every listing has accurate price, location, and units. */
export function resolveListingHierarchy(rawListings: Listing[]): Listing[] {
  const childrenByParent = new Map<string, Listing[]>();
  for (const l of rawListings) {
    if (l.parent?.id) {
      childrenByParent.set(l.parent.id, [...(childrenByParent.get(l.parent.id) ?? []), l]);
    }
  }

  const projectsResolved = new Map<string, Listing>();
  for (const l of rawListings) {
    if (l.kind === 'project') {
      projectsResolved.set(l.id, withLinkedUnits(l, childrenByParent.get(l.id) ?? []));
    }
  }

  return rawListings
    .map((l) => {
      if (l.kind === 'project') return projectsResolved.get(l.id) ?? l;
      if (l.parent?.id) return withParent(l, projectsResolved.get(l.parent.id) ?? null);
      return l;
    })
    .sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}

/* ── Public Live Fetchers ─────────────────────────────────────── */

export interface PublicCatalogData {
  listings: Listing[];
  owners: Owner[];
  ownersById: Map<string, Owner>;
  fromSeed: boolean;
}

export async function fetchPublicCatalog(): Promise<PublicCatalogData> {
  const { projectId, databaseId } = getFirestoreConfig();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  const listingsPromise = fetchJsonWithTimeout<Array<{ document?: FsDocument }>>(`${baseUrl}:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'listings' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'publish' },
            op: 'EQUAL',
            value: { stringValue: 'published' },
          },
        },
      },
    }),
  });

  const ownersPromise = (async () => {
    const docs: FsDocument[] = [];
    let pageToken = '';
    for (let page = 0; page < 5; page++) {
      const qs = pageToken ? `?pageSize=200&pageToken=${encodeURIComponent(pageToken)}` : '?pageSize=200';
      const data = await fetchJsonWithTimeout<{ documents?: FsDocument[]; nextPageToken?: string }>(
        `${baseUrl}/owners${qs}`
      );
      if (!data) return null;
      if (Array.isArray(data.documents)) docs.push(...data.documents);
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    return docs;
  })();

  const [rawListingRows, rawOwnerDocs] = await Promise.all([listingsPromise, ownersPromise]);

  let listings: Listing[] = [];
  let fromSeed = false;

  if (Array.isArray(rawListingRows)) {
    listings = rawListingRows
      .map((row) => row.document)
      .filter((doc): doc is FsDocument => Boolean(doc?.name))
      .map((doc) => normalizeListingDoc(docIdFromName(doc.name), decodeFsFields(doc.fields), doc.updateTime))
      .filter((l): l is Listing => l !== null);
  }

  if (listings.length === 0) {
    listings = resolveListingHierarchy(SEED_LISTINGS.filter((l) => l.publish === 'published'));
    fromSeed = true;
  } else {
    listings = resolveListingHierarchy(listings);
  }

  let owners: Owner[] = [];
  if (Array.isArray(rawOwnerDocs)) {
    owners = rawOwnerDocs
      .map((doc) => normalizeOwnerDoc(docIdFromName(doc.name), decodeFsFields(doc.fields), doc.updateTime))
      .filter((o): o is Owner => o !== null);
  }
  if (owners.length === 0 && fromSeed) {
    owners = [...SEED_OWNERS];
  }

  const ownersById = new Map<string, Owner>(owners.map((o) => [o.id, o]));
  return { listings, owners, ownersById, fromSeed };
}
