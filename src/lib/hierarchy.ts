/* ------------------------------------------------------------------
   PROJECT ⇄ APARTMENT HIERARCHY
   Single-source-of-truth contract:
   - For any unit that has a linked single apartment/flat listing, the SINGLE
     LISTING is the source of truth for unit-level basic info:
     sizeSqft, beds, baths, balconies, facing, and price.
     Editing and saving the single listing syncs those fields to the
     parent project's matching row in `units`.
   - For units WITHOUT a linked single listing, the project's `units` row
     is the sole source of truth.
   - Project-owned building/slot fields (`code`, `floor`, `status`,
     `floorPlanUrl`, and `totalFloors`) stay on the project and sync down
     to linked single listings.
   - Other building-level fields left empty on a linked single listing
     (location, developer, contact, amenities, nearby places, hero image,
     parking, landKatha, handover, construction…) inherit from the project.
------------------------------------------------------------------- */
import { Listing, Unit, defaultSectionsForNew } from '../types/listing';
import { formatFacings, resolveFacings } from './facing';
import { slugify } from './format';
import { generatePropertyId } from './propertyId';
import { isSectionSyncedWithProject, isSyncableSectionType, normalizeSections } from './sections';

/** Finds the index of a unit in `units` matching `unitId` by id or (legacy fallback) unit code. */
export function findUnitIndex(units: Unit[], unitId: string | undefined): number {
  if (!unitId) return -1;
  const byId = units.findIndex((u) => u.id === unitId);
  if (byId >= 0) return byId;
  const lower = unitId.toLowerCase();
  return units.findIndex((u) => u.code.toLowerCase() === lower);
}

/** The project's unit row this apartment is linked to, if any. */
export function linkedUnit(child: Listing, parent: Listing | null | undefined): Unit | undefined {
  if (!parent || !child.parent?.unitId) return undefined;
  const idx = findUnitIndex(parent.units, child.parent.unitId);
  return idx >= 0 ? parent.units[idx] : undefined;
}

/**
 * True when a single listing carries its own unit-level basic specs
 * (as opposed to a legacy linked listing saved before single units became
 * the source of truth).
 */
export function hasOwnUnitCore(listing: Listing): boolean {
  const c = listing.core;
  return (
    c.sizeSqft !== undefined ||
    c.beds !== undefined ||
    c.baths !== undefined ||
    c.balconies !== undefined
  );
}

/** True when a listing has an explicit price amount or Bangla price label set. */
export function hasOwnUnitPrice(listing: Listing): boolean {
  return listing.price.amount > 0 || Boolean(listing.price.label?.trim());
}

/**
 * Derives a project's `Unit` row from its linked single apartment/flat listing.
 * The single listing is the source of truth for unit-level basic info
 * (sizeSqft, beds, baths, balconies, price).
 * Project-owned slot fields (id, code, floor, facing, status, floorPlanUrl) stay on the unit.
 * Legacy unmigrated single listings (whose core/price were never populated) fall
 * back safely to the existing unit values so no existing data is lost.
 */
export function syncUnitFromListing(unit: Unit, child: Listing): Unit {
  const c = child.core;
  const ownCore = hasOwnUnitCore(child);
  const ownPrice = hasOwnUnitPrice(child);

  const sizeSqft = ownCore ? Math.max(0, Number(c.sizeSqft) || 0) : unit.sizeSqft;
  const beds = ownCore ? Math.max(0, Number(c.beds) || 0) : unit.beds;
  const baths = ownCore ? Math.max(0, Number(c.baths) || 0) : unit.baths;
  const balconies = ownCore ? Math.max(0, Number(c.balconies) || 0) : unit.balconies;
  const price = ownPrice || ownCore ? Math.max(0, Number(child.price.amount) || 0) : unit.price;

  return {
    ...unit,
    sizeSqft,
    beds,
    baths,
    balconies,
    price,
  };
}

/** True when all unit-level basic info fields synced from a single listing match. */
export function unitSyncedFieldsEqual(a: Unit, b: Unit): boolean {
  return (
    a.sizeSqft === b.sizeSqft &&
    a.beds === b.beds &&
    a.baths === b.baths &&
    a.balconies === b.balconies &&
    a.price === b.price
  );
}

/**
 * Apartment listings linked to units of a project: canonical unitId → listing.
 * Passing `units` normalizes legacy code-based `parent.unitId` links to `unit.id`.
 */
export function unitPageMap(children: Listing[], units?: Unit[]): Record<string, Listing> {
  const map: Record<string, Listing> = {};
  for (const c of children) {
    const rawTarget = c.parent?.unitId;
    if (!rawTarget) continue;
    if (units) {
      const idx = findUnitIndex(units, rawTarget);
      if (idx >= 0) {
        map[units[idx].id] = c;
        continue;
      }
    }
    map[rawTarget] = c;
  }
  return map;
}

/**
 * Returns a project listing with every linked unit's basic info resolved from
 * its linked single apartment listing (single source of truth).
 */
export function withLinkedUnits(project: Listing, children: Listing[]): Listing {
  if (project.kind !== 'project' || !project.units.length || !children.length) return project;
  const pages = unitPageMap(children, project.units);
  let changed = false;
  const units = project.units.map((u) => {
    const child = pages[u.id];
    if (!child) return u;
    const synced = syncUnitFromListing(u, child);
    if (!unitSyncedFieldsEqual(u, synced)) changed = true;
    return synced;
  });
  return changed ? { ...project, units } : project;
}

/**
 * Hydrates a legacy linked single apartment (saved before single units became
 * the source of truth) with the existing unit values so the editor displays and
 * preserves them on save. Does nothing if the listing already owns unit core specs.
 */
export function hydrateLegacyFromUnit(child: Listing, unit: Unit): Listing {
  if (hasOwnUnitCore(child)) return child;
  const ownPrice = hasOwnUnitPrice(child);
  const unitFacings = resolveFacings(unit);
  return {
    ...child,
    core: {
      ...child.core,
      sizeSqft: unit.sizeSqft,
      beds: unit.beds,
      baths: unit.baths,
      balconies: unit.balconies,
      floor: unit.floor,
      ...(unitFacings.length ? { facings: unitFacings, facing: formatFacings(unitFacings) } : {}),
    },
    price: ownPrice ? child.price : { ...child.price, amount: Math.max(0, unit.price || 0) },
  };
}

/**
 * Enforces project-owned floor specs on a linked single listing:
 * - `core.totalFloors` always comes from the linked project's `core.totalFloors`.
 * - `core.floor` always comes from the linked unit's `floor` when linked to a unit
 *   (stays manual when linked to a project without a specific unit).
 */
export function applyProjectFloorSpecs(child: Listing, parent: Listing | null | undefined): Listing {
  if (!parent || child.kind !== 'single' || !child.parent || child.parent.id !== parent.id) return child;
  const unit = linkedUnit(child, parent);
  const nextTotalFloors = parent.core.totalFloors;
  const nextFloorSummary = parent.core.floorSummary?.trim() || undefined;
  const nextFloor = unit ? unit.floor : child.core.floor;
  if (
    child.core.totalFloors === nextTotalFloors &&
    (child.core.floorSummary?.trim() || undefined) === nextFloorSummary &&
    child.core.floor === nextFloor
  ) {
    return child;
  }
  return {
    ...child,
    core: {
      ...child.core,
      floor: nextFloor,
      totalFloors: nextTotalFloors,
      floorSummary: nextFloorSummary,
    },
  };
}

/**
 * When linking a single apartment/flat to a project unit in the editor:
 * - If the listing has no unit specs yet (e.g. a blank new listing), pre-fill
 *   all unit-level basic info from the picked unit as starting values.
 * - If it ALREADY has its own specs, keep them intact (they are the source of
 *   truth and will sync to the project on save).
 * - Floor (from the unit) and Total Floors (from the project, when supplied) are
 *   always taken from the linked project.
 */
export function prefillUnitSpecsIfEmpty(child: Listing, unit: Unit, parent?: Listing | null): Listing {
  const base = hasOwnUnitCore(child) ? child : hydrateLegacyFromUnit(child, unit);
  return {
    ...base,
    core: {
      ...base.core,
      floor: unit.floor,
      ...(parent ? { totalFloors: parent.core.totalFloors, floorSummary: parent.core.floorSummary } : {}),
    },
  };
}

const pick = (own: string | undefined, inherited: string | undefined) => (own && own.trim() ? own : inherited);

/** Returns the apartment as visitors should see it, with building-level project data folded in. */
export function withParent(child: Listing, parent: Listing | null | undefined): Listing {
  if (!parent || child.kind !== 'single' || parent.kind !== 'project' || !child.parent || child.parent.id !== parent.id) return child;
  const unit = linkedUnit(child, parent);
  const core = { ...child.core };
  const ownCore = hasOwnUnitCore(child);
  const ownPrice = hasOwnUnitPrice(child);

  // Unit-level basic info is owned by the single listing.
  // Fall back to the project unit ONLY for legacy unmigrated listings whose core is empty.
  if (unit && !ownCore) {
    const unitFacings = resolveFacings(unit);
    core.sizeSqft = unit.sizeSqft || undefined;
    core.beds = unit.beds || undefined;
    core.baths = unit.baths || undefined;
    core.balconies = unit.balconies !== undefined ? unit.balconies : parent.core.balconies;
    core.facings = unitFacings.length ? unitFacings : undefined;
    core.facing = unitFacings.length ? formatFacings(unitFacings) : undefined;
  }

  // Floor & facing (when linked to a unit) and Total Floors always come from the linked project.
  if (unit) {
    core.floor = unit.floor;
    const unitFacings = resolveFacings(unit);
    if (unitFacings.length) {
      core.facings = unitFacings;
      core.facing = formatFacings(unitFacings);
    }
  } else {
    const parentFacings = resolveFacings(parent.core);
    if (parentFacings.length && resolveFacings(core).length === 0) {
      core.facings = parentFacings;
      core.facing = formatFacings(parentFacings);
    }
  }
  core.totalFloors = parent.core.totalFloors;
  core.floorSummary = parent.core.floorSummary?.trim() || undefined;

  // Other building-level specs inherit from the parent project when left empty on the listing.
  core.handover = core.handover?.trim() || parent.core.handover?.trim() || undefined;
  core.parking = core.parking ?? parent.core.parking;
  core.landKatha = core.landKatha ?? parent.core.landKatha;

  const unitPlan = unit?.floorPlanUrl ? [{ url: unit.floorPlanUrl, caption: `Unit ${unit.code} plan` }] : [];
  const resolvedPrice =
    ownPrice || ownCore
      ? child.price
      : unit && unit.price > 0
        ? { ...child.price, amount: unit.price }
        : child.price;

  const resolvedOwnerId = pick(child.ownerId, parent.ownerId);
  const syncAmenities = isSectionSyncedWithProject(child, 'amenities');
  const syncLocation = isSectionSyncedWithProject(child, 'location');
  const syncLegal = isSectionSyncedWithProject(child, 'legal');
  const syncVerification = isSectionSyncedWithProject(child, 'verification');
  const syncProgress = isSectionSyncedWithProject(child, 'progress');

  return {
    ...child,
    ...(resolvedOwnerId ? { ownerId: resolvedOwnerId } : {}),
    construction: parent.construction,
    core,
    price: resolvedPrice,
    location: {
      area: pick(child.location.area, parent.location.area) || '',
      city: pick(child.location.city, parent.location.city) || '',
      address: pick(child.location.address, parent.location.address) || '',
      mapEmbedUrl: syncLocation ? parent.location.mapEmbedUrl : child.location.mapEmbedUrl,
      mapFrom: syncLocation ? parent.location.mapFrom : child.location.mapFrom,
      mapTo: syncLocation ? parent.location.mapTo : child.location.mapTo,
      geo: syncLocation ? parent.location.geo : child.location.geo,
    },
    trust: {
      developer: syncLegal ? parent.trust.developer : child.trust.developer,
      rajukApproval: syncLegal ? parent.trust.rajukApproval : child.trust.rajukApproval,
      landTitle: syncLegal ? parent.trust.landTitle : child.trust.landTitle,
      milestones: syncProgress ? parent.trust.milestones : child.trust.milestones,
    },
    // A unit page either has its own contact person or uses the project's as a whole.
    contact: child.contact.phone?.trim() || child.contact.name?.trim() ? child.contact : parent.contact,
    amenities: syncAmenities ? parent.amenities : child.amenities,
    nearby: syncLocation ? parent.nearby : child.nearby,
    verification: syncVerification ? parent.verification : child.verification,
    media: {
      ...child.media,
      hero: child.media.hero.url ? child.media.hero : parent.media.hero,
      floorPlans: child.media.floorPlans.length ? child.media.floorPlans : unitPlan.length ? unitPlan : parent.media.floorPlans,
      satelliteImage: child.media.satelliteImage?.url ? child.media.satelliteImage : parent.media.satelliteImage,
      overviewVisuals: child.media.overviewVisuals?.length ? child.media.overviewVisuals : parent.media.overviewVisuals,
      videoUrl: child.media.videoUrl || parent.media.videoUrl,
    },
  };
}

/** Top-level listings only (projects and standalone homes), for portfolio grids. */
export function isTopLevel(l: Listing): boolean {
  return !l.parent;
}

/**
 * Resolves all listings belonging to `ownerId` with project/unit inheritance
 * applied consistently. Child unit pages whose parent project is already shown
 * in the same owner's portfolio are folded into their parent project card, while
 * standalone homes, projects, and individually-owned units inside another
 * developer's project are all returned cleanly.
 */
export function resolveOwnerListings(listings: Listing[], ownerId: string): Listing[] {
  if (!ownerId) return [];
  const childrenByParent = new Map<string, Listing[]>();
  for (const l of listings) {
    if (l.parent?.id) {
      childrenByParent.set(l.parent.id, [...(childrenByParent.get(l.parent.id) ?? []), l]);
    }
  }
  const resolvedById = new Map<string, Listing>();
  for (const l of listings) {
    resolvedById.set(
      l.id,
      l.kind === 'project' ? withLinkedUnits(l, childrenByParent.get(l.id) ?? []) : l
    );
  }
  const resolved = listings.map((l) => {
    if (l.kind === 'project') return resolvedById.get(l.id) ?? l;
    return l.parent ? withParent(l, resolvedById.get(l.parent.id)) : l;
  });

  const owned = resolved.filter((l) => l.ownerId === ownerId);
  const ownedProjectIds = new Set(owned.filter((l) => l.kind === 'project').map((l) => l.id));
  return owned.filter((l) => !l.parent?.id || !ownedProjectIds.has(l.parent.id));
}

/**
 * A fresh draft apartment for one unit of a project.
 * Unit-level basic info (size, beds, baths, balconies, floor, facing, price) is
 * copied onto the single apartment so it immediately becomes the sole source of
 * truth. Building-level inheritable fields are left empty to follow the project.
 */
export function draftFromUnit(project: Listing, unit: Unit, uid: string): Listing {
  const now = new Date().toISOString();
  const unitSuffix = ` · Unit ${unit.code}`;
  const title = `${project.title.slice(0, Math.max(1, 160 - unitSuffix.length)).trimEnd()}${unitSuffix}`.slice(0, 160);
  const unitFacings = resolveFacings(unit);
  return {
    id: '',
    propertyId: generatePropertyId(),
    slug: `${project.slug}-${slugify(unit.code)}`.slice(0, 80).replace(/-+$/, ''),
    kind: 'single',
    parent: { id: project.id, unitId: unit.id },
    category: project.category === 'land' || project.category === 'commercial' ? project.category : 'apartment',
    publish: 'draft',
    construction: project.construction,
    featured: false,
    title,
    summary: '',
    location: { area: '', city: '', address: '' },
    price: { amount: Math.max(0, unit.price || 0), negotiable: project.price.negotiable },
    core: {
      sizeSqft: unit.sizeSqft,
      beds: unit.beds,
      baths: unit.baths,
      balconies: unit.balconies,
      floor: unit.floor,
      ...(project.core.totalFloors !== undefined ? { totalFloors: project.core.totalFloors } : {}),
      ...(project.core.floorSummary?.trim() ? { floorSummary: project.core.floorSummary.trim() } : {}),
      ...(unitFacings.length ? { facings: unitFacings, facing: formatFacings(unitFacings) } : {}),
    },
    facts: [],
    units: [],
    media: { hero: { url: '' }, gallery: [], floorPlans: [] },
    nearby: [],
    amenities: [],
    verification: [],
    sections: normalizeSections(
      project.sections ? project.sections.filter((s) => s.type !== 'custom') : defaultSectionsForNew()
    ).map((s) => (isSyncableSectionType(s.type) ? { ...s, syncWithProject: true } : s)),
    trust: { developer: '', milestones: [] },
    contact: { phone: '' },
    seo: {},
    createdAt: now,
    updatedAt: now,
    createdBy: uid,
  };
}
