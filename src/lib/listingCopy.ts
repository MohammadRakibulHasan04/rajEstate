/* ------------------------------------------------------------------
   PURE LISTING DUPLICATION ENGINE
   Centralises all copy/duplicate rules for single properties, linked
   project unit pages, and multi-unit projects so Dashboard, Editor,
   and data layer produce 100% consistent, schema-valid draft copies.
------------------------------------------------------------------- */
import { CoreSpecs, Listing, ListingSection, MediaImage, Unit } from '../types/listing';
import { normalizeAmenities } from './amenities';
import { formatFacings, MAX_FACINGS, MAX_FACING_STRING_LENGTH, parseFacings, resolveFacings } from './facing';
import { slugify } from './format';
import { hydrateLegacyFromUnit, linkedUnit, withLinkedUnits, withParent } from './hierarchy';
import { clearAllSectionSync, initSectionSyncForLinkedListing, normalizeSections } from './sections';
import { displayTitle, fallbackListingName, hasCustomName, isPriceAsTitle, suggestSlug } from './significance';

const MAX_TITLE_LEN = 160;
const MAX_SLUG_LEN = 80;
const MAX_COPY_ATTEMPTS = 200;

let idSeq = 0;

/** Collision-safe id generator even across tight synchronous loops (e.g. cloning 500 units). */
export function freshSubId(prefix: string): string {
  idSeq = (idSeq + 1) % 1_000_000;
  return `${prefix}-${Date.now().toString(36)}-${idSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Appends a suffix while keeping the slug strictly valid (`^[a-z0-9-]{1,80}$`). */
export function withSlugSuffix(base: string, suffix: string, max = MAX_SLUG_LEN): string {
  const cleanSuffix = suffix
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-');
  const cleanBase = slugify(base || '') || 'property';
  const maxHead = Math.max(1, max - cleanSuffix.length);
  const head = cleanBase.slice(0, maxHead).replace(/-+$/, '') || 'property';
  const combined = `${head}${cleanSuffix}`.replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, max);
  return combined || 'property-copy';
}

/**
 * Strips one or more trailing `-copy` / `-copy-N` suffixes so repeated duplication
 * yields `barakah-copy-2`, `barakah-copy-3` rather than `barakah-copy-copy-copy`.
 */
export function stripCopySlugSuffix(slug: string): string {
  const clean = slugify(slug || '');
  if (!clean) return '';
  const stripped = clean.replace(/(?:-copy(?:-\d+)?)+$/i, '').replace(/-+$/, '');
  return stripped || clean;
}

/** Derives the clean base slug for a copied listing. */
export function deriveCopyBaseSlug(source: Listing): string {
  const fromSlug = stripCopySlugSuffix(source.slug);
  if (fromSlug) return fromSlug;
  const fromSuggested = stripCopySlugSuffix(suggestSlug(source));
  return fromSuggested || 'property';
}

/**
 * Computes a clean, non-colliding copy title within the 160-char Firestore limit.
 * - For `titleMode === 'price'` without a custom property name, preserves the
 *   fallback price label cleanly instead of corrupting it into `"৳ ২.৮৫ কোটি (Copy)"`.
 * - Strips repeated `(Copy)` / `(Copy N)` suffixes and increments cleanly:
 *   `Foo` → `Foo (Copy)` → `Foo (Copy 2)` → `Foo (Copy 3)`.
 */
export function buildCopyTitle(source: Listing, existingTitles?: Iterable<string>): string {
  if (isPriceAsTitle(source) && !hasCustomName(source)) {
    const fallback = fallbackListingName(source).trim();
    return (fallback || 'মূল্য আলোচনা সাপেক্ষে').slice(0, MAX_TITLE_LEN);
  }

  const raw = (source.title || '').trim();
  const trailingMatch = raw.match(/(?:\s*\(Copy(?:\s+(\d+))?\))+\s*$/i);
  const lastCopyNum = trailingMatch ? (trailingMatch[1] ? Math.max(1, Number(trailingMatch[1])) : 1) : 0;
  const stripped = raw.replace(/(?:\s*\(Copy(?:\s+\d+)?\))+\s*$/i, '').trim();
  const base = stripped || 'Untitled Listing';

  const taken = new Set<string>();
  if (existingTitles) {
    for (const t of existingTitles) {
      const norm = t.trim().toLowerCase();
      if (norm) taken.add(norm);
    }
  }
  if (raw) taken.add(raw.toLowerCase());

  let n = lastCopyNum >= 1 ? lastCopyNum + 1 : 1;
  for (let attempt = 0; attempt < MAX_COPY_ATTEMPTS; attempt++, n++) {
    const suffix = n === 1 ? ' (Copy)' : ` (Copy ${n})`;
    const maxBase = Math.max(1, MAX_TITLE_LEN - suffix.length);
    const head = base.slice(0, maxBase).trimEnd() || 'Untitled';
    const candidate = `${head}${suffix}`.slice(0, MAX_TITLE_LEN);
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  const fallbackSuffix = ` (Copy ${Date.now().toString(36).slice(-4)})`;
  return `${base.slice(0, Math.max(1, MAX_TITLE_LEN - fallbackSuffix.length)).trimEnd()}${fallbackSuffix}`.slice(0, MAX_TITLE_LEN);
}

/** Resolves a unique copy slug using a caller-supplied async existence check. */
export async function resolveUniqueCopySlug(
  source: Listing,
  isTaken: (slug: string) => Promise<boolean> | boolean,
  maxSequential = 50
): Promise<string> {
  const base = deriveCopyBaseSlug(source);
  const first = withSlugSuffix(base, '-copy');
  if (!(await isTaken(first))) return first;

  for (let n = 2; n <= maxSequential; n++) {
    const candidate = withSlugSuffix(base, `-copy-${n}`);
    if (!(await isTaken(candidate))) return candidate;
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const token = `${Date.now().toString(36).slice(-3)}${Math.random().toString(36).slice(2, 5)}`;
    const candidate = withSlugSuffix(base, `-copy-${token}`);
    if (!(await isTaken(candidate))) return candidate;
  }

  throw new Error('Could not generate a unique URL slug for the duplicate listing. Please try again.');
}

function cloneMediaImage(img: MediaImage): MediaImage {
  const { captionBn: _drop, ...rest } = img;
  return {
    ...rest,
    url: (rest.url || '').trim(),
    ...(rest.caption !== undefined ? { caption: rest.caption } : {}),
    ...(rest.room !== undefined ? { room: rest.room } : {}),
  };
}

function cloneCore(raw: CoreSpecs | undefined): CoreSpecs {
  if (!raw) return {};
  const { facing: _f, facings: _fs, handover: rawHandover, floorSummary: rawSummary, ...rest } = raw;
  const facings = resolveFacings(raw).slice(0, MAX_FACINGS);
  const facing = formatFacings(facings).slice(0, MAX_FACING_STRING_LENGTH);
  const handover = typeof rawHandover === 'string' && rawHandover.trim() ? rawHandover.trim().slice(0, 20) : undefined;
  const floorSummary = typeof rawSummary === 'string' && rawSummary.trim() ? rawSummary.trim().slice(0, 40) : undefined;

  const nonNeg = (n: number | undefined): number | undefined =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : undefined;

  return {
    ...(nonNeg(rest.sizeSqft) !== undefined ? { sizeSqft: nonNeg(rest.sizeSqft) } : {}),
    ...(nonNeg(rest.beds) !== undefined ? { beds: nonNeg(rest.beds) } : {}),
    ...(nonNeg(rest.baths) !== undefined ? { baths: nonNeg(rest.baths) } : {}),
    ...(nonNeg(rest.balconies) !== undefined ? { balconies: nonNeg(rest.balconies) } : {}),
    ...(nonNeg(rest.parking) !== undefined ? { parking: nonNeg(rest.parking) } : {}),
    ...(nonNeg(rest.floor) !== undefined ? { floor: nonNeg(rest.floor) } : {}),
    ...(nonNeg(rest.totalFloors) !== undefined ? { totalFloors: nonNeg(rest.totalFloors) } : {}),
    ...(nonNeg(rest.landKatha) !== undefined ? { landKatha: nonNeg(rest.landKatha) } : {}),
    ...(floorSummary ? { floorSummary } : {}),
    ...(handover ? { handover } : {}),
    ...(facings.length ? { facings: [...facings], facing } : {}),
  };
}

function cloneUnitWithFreshId(u: Unit): Unit {
  const facings = parseFacings(Array.isArray(u.facings) ? u.facings : u.facing).slice(0, MAX_FACINGS);
  const facing = formatFacings(facings).slice(0, MAX_FACING_STRING_LENGTH);
  return {
    id: freshSubId('u'),
    code: String(u.code || ''),
    floor: Math.max(0, Number(u.floor) || 0),
    sizeSqft: Math.max(0, Number(u.sizeSqft) || 0),
    beds: Math.max(0, Number(u.beds) || 0),
    baths: Math.max(0, Number(u.baths) || 0),
    balconies: Math.max(0, Number(u.balconies) || 0),
    facing,
    facings: [...facings],
    price: Math.max(0, Number(u.price) || 0),
    status: u.status === 'booked' || u.status === 'sold' ? u.status : 'available',
    ...(u.floorPlanUrl?.trim() ? { floorPlanUrl: u.floorPlanUrl.trim() } : {}),
  };
}

function cloneSections(list: ListingSection[]): ListingSection[] {
  return list.slice(0, 40).map((s) =>
    s.type === 'custom'
      ? {
          ...s,
          id: freshSubId('custom'),
        }
      : { ...s }
  );
}

export interface PrepareDuplicateOptions {
  uid: string;
  slug: string;
  /** Valid persisted Firestore parent project (if the source is a linked single property). */
  persistedParent?: Listing | null;
  /** Non-persisted fallback parent (e.g. seed project) used to materialize inherited fields when parent isn't in Firestore. */
  fallbackParent?: Listing | null;
  /** Linked child listings (for projects) so unit rows carry their latest single-source-of-truth specs. */
  projectChildren?: Listing[];
  /** Existing listing titles to avoid duplicate "(Copy)" names. */
  existingTitles?: Iterable<string>;
  /** Optional ISO timestamp override (useful in tests). */
  now?: string;
}

export interface PreparedDuplicate {
  listing: Listing;
  /** Set when a linked unit page was copied and detached from its exclusive unit slot. */
  detachedUnitCode?: string;
  /** Set when a linked listing's parent did not exist in Firestore and inherited data was materialized standalone. */
  detachedParent?: boolean;
}

/**
 * Produces a deep-cloned, self-consistent, Firestore-rules-compliant draft duplicate
 * of any listing (standalone single, linked unit page, or multi-unit project).
 */
export function prepareDuplicateListing(source: Listing, options: PrepareDuplicateOptions): PreparedDuplicate {
  const now = options.now ?? new Date().toISOString();
  const kind = source.kind === 'project' ? 'project' : 'single';
  let detachedUnitCode: string | undefined;
  let detachedParent = false;

  let working: Listing = source;
  let nextParent: Listing['parent'] = undefined;
  let effectiveForTitle: Listing = source;
  let nextSections: ListingSection[];

  if (kind === 'project') {
    working = options.projectChildren?.length ? withLinkedUnits(source, options.projectChildren) : source;
    effectiveForTitle = working;
    nextParent = undefined;
    nextSections = cloneSections(clearAllSectionSync(normalizeSections(working.sections)));
  } else if (source.parent?.id) {
    const validParent = options.persistedParent && options.persistedParent.kind === 'project' ? options.persistedParent : null;
    if (validParent) {
      const unit = linkedUnit(source, validParent);
      const hydrated = unit ? hydrateLegacyFromUnit(source, unit) : source;
      const unitFacings = unit ? resolveFacings(unit) : [];
      const extraFloorPlans =
        hydrated.media.floorPlans.length === 0 && unit?.floorPlanUrl?.trim()
          ? [{ url: unit.floorPlanUrl.trim(), caption: `Unit ${unit.code} plan` }]
          : hydrated.media.floorPlans;

      working = {
        ...hydrated,
        core: {
          ...hydrated.core,
          ...(unit ? { floor: unit.floor } : {}),
          ...(unitFacings.length ? { facings: [...unitFacings], facing: formatFacings(unitFacings) } : {}),
          totalFloors: validParent.core.totalFloors,
          floorSummary: validParent.core.floorSummary?.trim() || undefined,
        },
        media: {
          ...hydrated.media,
          floorPlans: extraFloorPlans,
        },
      };
      nextParent = { id: validParent.id };
      detachedUnitCode = unit?.code;
      effectiveForTitle = withParent({ ...working, parent: nextParent }, validParent);
      nextSections = cloneSections(initSectionSyncForLinkedListing({ ...working, parent: nextParent }));
    } else {
      // Parent project is either an unseeded seed-id or no longer exists in Firestore.
      // Materialise any known inherited data so the duplicate is a valid standalone draft.
      const refParent = options.fallbackParent && options.fallbackParent.kind === 'project' ? options.fallbackParent : null;
      const unit = refParent ? linkedUnit(source, refParent) : undefined;
      const hydrated = unit ? hydrateLegacyFromUnit(source, unit) : source;
      working = refParent ? withParent(hydrated, refParent) : hydrated;
      effectiveForTitle = working;
      nextParent = undefined;
      detachedParent = true;
      detachedUnitCode = unit?.code;
      nextSections = cloneSections(clearAllSectionSync(normalizeSections(working.sections)));
    }
  } else {
    effectiveForTitle = source;
    nextParent = undefined;
    nextSections = cloneSections(clearAllSectionSync(normalizeSections(source.sections)));
  }

  const title = buildCopyTitle(effectiveForTitle, options.existingTitles);
  const slug = slugify(options.slug || '') || withSlugSuffix(deriveCopyBaseSlug(effectiveForTitle), '-copy');

  const amount = Math.max(0, Number(working.price?.amount) || 0);
  const rawMax = Math.max(0, Number(working.price?.maxAmount) || 0);
  const validMax = rawMax > 0 && (amount === 0 || rawMax >= amount) ? rawMax : undefined;
  const priceLabel = working.price?.label?.trim() ? working.price.label.trim().slice(0, 160) : undefined;

  const ownerId = typeof working.ownerId === 'string' && working.ownerId.trim() ? working.ownerId.trim().slice(0, 128) : undefined;

  const { areaBn: _dropAreaBn, ...rawLoc } = working.location || { area: '', city: 'Dhaka', address: '' };
  const mapEmbedUrl = rawLoc.mapEmbedUrl?.trim() || undefined;
  const mapFrom = rawLoc.mapFrom?.trim() || undefined;
  const mapTo = rawLoc.mapTo?.trim() || undefined;

  const rawContact = working.contact || { phone: '' };
  const contact = {
    ...(rawContact.name?.trim() ? { name: rawContact.name.trim().slice(0, 80) } : {}),
    ...(rawContact.designation?.trim() ? { designation: rawContact.designation.trim().slice(0, 80) } : {}),
    ...(rawContact.company?.trim() ? { company: rawContact.company.trim().slice(0, 80) } : {}),
    phone: (rawContact.phone || '').trim().slice(0, 30),
    ...(rawContact.whatsapp?.trim() ? { whatsapp: rawContact.whatsapp.trim().slice(0, 30) } : {}),
    ...(rawContact.email?.trim() ? { email: rawContact.email.trim().slice(0, 160) } : {}),
    ...(rawContact.hours?.trim() ? { hours: rawContact.hours.trim().slice(0, 120) } : {}),
    ...(rawContact.address?.trim() ? { address: rawContact.address.trim().slice(0, 200) } : {}),
  };

  const hero = cloneMediaImage(working.media?.hero || { url: '' });
  const rawGallery = (Array.isArray(working.media?.gallery) ? working.media.gallery : []).map(cloneMediaImage);
  const seenGalleryUrls = new Set<string>(hero.url ? [hero.url] : []);
  const gallery: MediaImage[] = [];
  for (const img of rawGallery) {
    if (!img.url || seenGalleryUrls.has(img.url)) continue;
    seenGalleryUrls.add(img.url);
    gallery.push(img);
    if (gallery.length >= 120) break;
  }
  for (const ch of working.chapters ?? []) {
    if (gallery.length >= 120) break;
    const url = ch?.imageUrl?.trim();
    if (!url || seenGalleryUrls.has(url)) continue;
    seenGalleryUrls.add(url);
    gallery.push({ url, room: ch.kicker?.replace(/^The\s+/i, '') || undefined, caption: ch.titleEn || undefined });
  }
  const floorPlans = (Array.isArray(working.media?.floorPlans) ? working.media.floorPlans : [])
    .slice(0, 40)
    .map(cloneMediaImage);
  const satelliteImage = working.media?.satelliteImage?.url?.trim()
    ? cloneMediaImage(working.media.satelliteImage)
    : undefined;
  const overviewVisuals = (Array.isArray(working.media?.overviewVisuals) ? working.media.overviewVisuals : [])
    .slice(0, 40)
    .map((ov) => ({
      id: freshSubId('ov'),
      title: (ov.title || '').trim(),
      url: (ov.url || '').trim(),
      ...(ov.caption?.trim() ? { caption: ov.caption.trim() } : {}),
    }));
  const videoUrl = working.media?.videoUrl?.trim() ? working.media.videoUrl.trim().slice(0, 2000) : undefined;

  const listing: Listing = {
    id: '',
    propertyId: '',
    slug,
    kind,
    ...(nextParent ? { parent: nextParent } : {}),
    ...(ownerId ? { ownerId } : {}),
    category: working.category || 'apartment',
    publish: 'draft',
    construction: working.construction || 'ready',
    featured: false,
    title,
    titleMode: working.titleMode === 'price' ? 'price' : 'name',
    summary: (working.summary || '').trim().slice(0, 5000),
    location: {
      area: (rawLoc.area || '').trim(),
      city: (rawLoc.city || '').trim(),
      address: (rawLoc.address || '').trim(),
      ...(mapEmbedUrl ? { mapEmbedUrl } : {}),
      ...(mapFrom ? { mapFrom } : {}),
      ...(mapTo ? { mapTo } : {}),
      ...(rawLoc.geo &&
      typeof rawLoc.geo.lat === 'number' &&
      typeof rawLoc.geo.lng === 'number' &&
      Number.isFinite(rawLoc.geo.lat) &&
      Number.isFinite(rawLoc.geo.lng)
        ? { geo: { lat: rawLoc.geo.lat, lng: rawLoc.geo.lng } }
        : {}),
    },
    price: {
      amount,
      ...(validMax !== undefined ? { maxAmount: validMax } : {}),
      negotiable: Boolean(working.price?.negotiable),
      ...(priceLabel ? { label: priceLabel } : {}),
    },
    core: cloneCore(working.core),
    facts: (Array.isArray(working.facts) ? working.facts : []).slice(0, 100).map((f) => ({ ...f })),
    units: kind === 'project' ? (Array.isArray(working.units) ? working.units : []).slice(0, 500).map(cloneUnitWithFreshId) : [],
    media: {
      hero,
      gallery,
      floorPlans,
      ...(satelliteImage ? { satelliteImage } : {}),
      ...(overviewVisuals.length ? { overviewVisuals } : {}),
      ...(videoUrl ? { videoUrl } : {}),
    },
    nearby: (Array.isArray(working.nearby) ? working.nearby : []).slice(0, 60).map((p) => ({ ...p })),
    amenities: normalizeAmenities(working.amenities)
      .slice(0, 100)
      .map((a) => ({ ...a })),
    verification: (Array.isArray(working.verification) ? working.verification : [])
      .slice(0, 60)
      .map((v) => ({
        id: freshSubId('ver'),
        label: (v.label || '').trim(),
        checked: Boolean(v.checked),
        ...(v.note?.trim() ? { note: v.note.trim() } : {}),
        ...(v.date?.trim() ? { date: v.date.trim() } : {}),
      })),
    sections: nextSections,
    trust: {
      developer: (working.trust?.developer || '').trim(),
      ...(working.trust?.rajukApproval !== undefined ? { rajukApproval: working.trust.rajukApproval } : {}),
      ...(working.trust?.landTitle !== undefined ? { landTitle: working.trust.landTitle } : {}),
      milestones: (Array.isArray(working.trust?.milestones) ? working.trust.milestones : []).map((m) => ({ ...m })),
    },
    contact,
    // Clear explicit SEO overrides so the duplicate auto-generates fresh metadata from its own title & summary.
    seo: {},
    createdAt: now,
    updatedAt: now,
    createdBy: options.uid,
  };

  return {
    listing,
    ...(detachedUnitCode ? { detachedUnitCode } : {}),
    ...(detachedParent ? { detachedParent } : {}),
  };
}

/** Shared confirmation toast wording used across Dashboard and Editor after duplicating. */
export function formatDuplicateSuccessMessage(result: {
  listing: Listing;
  detachedUnitCode?: string;
  detachedParent?: boolean;
}): string {
  const label = displayTitle(result.listing) || result.listing.title || 'Untitled Listing';
  if (result.detachedParent) {
    return `Created standalone draft copy "${label}" with project details preserved.`;
  }
  if (result.detachedUnitCode) {
    return `Created draft copy "${label}" (unlinked from Unit ${result.detachedUnitCode} — pick a new unit if needed).`;
  }
  if (result.listing.kind === 'project' && result.listing.units.length > 0) {
    return `Created draft copy "${label}" with ${result.listing.units.length} unit${result.listing.units.length === 1 ? '' : 's'}.`;
  }
  return `Created draft copy "${label}".`;
}
