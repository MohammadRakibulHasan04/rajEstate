/* ------------------------------------------------------------------
   PROPERTY CATALOG FILTERING, SORTING & URL SYNC ENGINE
   Pure TypeScript (zero React/DOM dependencies) so every filter rule,
   sort comparator, facet summary, and URL round-trip is deterministic
   and fully unit-tested.
------------------------------------------------------------------- */
import {
  AmenityIconKey,
  CATEGORY_LABELS,
  CONSTRUCTION_LABELS,
  ConstructionState,
  Listing,
  ListingCategory,
  UnitStatus,
} from '../types/listing';
import { Owner } from '../types/owner';
import { inferAmenityIcon, getAmenityIconMeta } from './amenities';
import { FACING_OPTIONS, parseFacings } from './facing';
import { formatBdt, formatNumber, fromBnDigits } from './format';
import { linkedUnit, withLinkedUnits, withParent } from './hierarchy';
import { effectivePrice, listingFacings, pricePerSqft, sizeRange } from './significance';

export type ListingKindFilter = 'all' | 'project' | 'single';
export type FloorTier = 'any' | 'low' | 'mid' | 'high';
export type SortOption =
  | 'recommended'
  | 'price-asc'
  | 'price-desc'
  | 'ppsf-asc'
  | 'size-desc'
  | 'size-asc'
  | 'newest';

export const SORT_OPTIONS: readonly { value: SortOption; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'ppsf-asc', label: 'Price / sq ft: Lowest' },
  { value: 'size-desc', label: 'Size: Largest First' },
  { value: 'size-asc', label: 'Size: Smallest First' },
  { value: 'newest', label: 'Newest Updated' },
];

export const ALL_CATEGORIES: readonly ListingCategory[] = [
  'apartment',
  'duplex',
  'penthouse',
  'house',
  'commercial',
  'land',
];

/** Canonical Rajshahi city neighborhoods/places shown in the Location filter. */
export const RAJSHAHI_AREAS: readonly string[] = [
  'Padma R/A',
  'Uposhohor',
  'Shaheb Bazar',
  'Kazla',
  'Talaimari',
  'Vodra',
  'Laxmipur',
  'Terokhadia',
  'Sapura',
  'Motihar',
  'Chandrima',
  'Shiroil',
  'Boalia',
  'Rajpara',
  'Binodpur',
  'New Market',
];

export const ALL_CONSTRUCTION_STATES: readonly ConstructionState[] = ['ready', 'ongoing', 'upcoming'];

export const FLOOR_TIER_OPTIONS: readonly { value: FloorTier; label: string; hint: string }[] = [
  { value: 'any', label: 'Any Floor', hint: 'All levels' },
  { value: 'low', label: 'Low (1–3)', hint: 'Easy access' },
  { value: 'mid', label: 'Mid (4–6)', hint: 'Balanced' },
  { value: 'high', label: 'High (7+)', hint: 'Elevated views' },
];

export interface BudgetPreset {
  id: string;
  label: string;
  min: number | null;
  max: number | null;
}

export const BUDGET_PRESETS: readonly BudgetPreset[] = [
  { id: 'under-70l', label: 'Under ৳ 70L', min: null, max: 7_000_000 },
  { id: '70l-90l', label: '৳ 70L – 90L', min: 7_000_000, max: 9_000_000 },
  { id: '90l-1.5cr', label: '৳ 90L – 1.5Cr', min: 9_000_000, max: 15_000_000 },
  { id: 'over-1.5cr', label: '৳ 1.5Cr+', min: 15_000_000, max: null },
];

export interface SizePreset {
  id: string;
  label: string;
  min: number | null;
  max: number | null;
}

export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: 'compact', label: '< 1,350 sqft', min: null, max: 1350 },
  { id: 'family', label: '1,350 – 1,600', min: 1350, max: 1600 },
  { id: 'spacious', label: '1,600+ sqft', min: 1600, max: null },
];

export interface PropertyFilterState {
  query: string;
  kind: ListingKindFilter;
  categories: ListingCategory[];
  construction: ConstructionState[];
  city: string;
  areas: string[];
  priceMin: number | null;
  priceMax: number | null;
  minBeds: number | null;
  minBaths: number | null;
  minBalconies: number | null;
  sizeMin: number | null;
  sizeMax: number | null;
  minLandKatha: number | null;
  facings: string[];
  floorTier: FloorTier;
  amenities: AmenityIconKey[];
  ownerId: string;
  verifiedOnly: boolean;
  negotiableOnly: boolean;
  parkingOnly: boolean;
  floorPlanOnly: boolean;
  availableOnly: boolean;
  sort: SortOption;
}

export const DEFAULT_FILTER_STATE: PropertyFilterState = {
  query: '',
  kind: 'all',
  categories: [],
  construction: [],
  city: '',
  areas: [],
  priceMin: null,
  priceMax: null,
  minBeds: null,
  minBaths: null,
  minBalconies: null,
  sizeMin: null,
  sizeMax: null,
  minLandKatha: null,
  facings: [],
  floorTier: 'any',
  amenities: [],
  ownerId: '',
  verifiedOnly: false,
  negotiableOnly: false,
  parkingOnly: false,
  floorPlanOnly: false,
  availableOnly: false,
  sort: 'recommended',
};

/** Fully resolved listing item enriched with normalized filter/display telemetry. */
export interface CatalogItem {
  listing: Listing;
  owner: Owner | null;
  parentTitle?: string;
  parentSlug?: string;
  unitCode?: string;
  unitStatus?: UnitStatus;
  isAvailable: boolean;
  availableUnitCount: number;
  totalUnitCount: number;
  minPrice: number;
  maxPrice: number;
  pricePerSqft: number | null;
  minSizeSqft: number | null;
  maxSizeSqft: number | null;
  bedsOptions: number[];
  bathsOptions: number[];
  balconiesOptions: number[];
  floorsOptions: number[];
  facings: string[];
  amenityKeys: AmenityIconKey[];
  verifiedCount: number;
  totalVerificationCount: number;
  hasParking: boolean;
  hasFloorPlan: boolean;
  ownerDisplayName: string;
  searchText: string;
}

function uniquePositiveInts(values: (number | undefined)[]): number[] {
  const set = new Set<number>();
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      set.add(Math.round(v));
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Hydrates all published listings with project ⇄ unit inheritance and computes
 * normalized pricing, size, orientation, availability, and search indices.
 */
export function resolveCatalogListings(
  rawListings: Listing[],
  ownersById?: Map<string, Owner>
): CatalogItem[] {
  const childrenByParent = new Map<string, Listing[]>();
  for (const l of rawListings) {
    if (l.parent?.id) {
      childrenByParent.set(l.parent.id, [...(childrenByParent.get(l.parent.id) ?? []), l]);
    }
  }

  const resolvedProjectsById = new Map<string, Listing>();
  for (const l of rawListings) {
    if (l.kind === 'project') {
      resolvedProjectsById.set(l.id, withLinkedUnits(l, childrenByParent.get(l.id) ?? []));
    }
  }

  return rawListings.map((raw) => {
    const parentProject = raw.parent?.id ? resolvedProjectsById.get(raw.parent.id) : undefined;
    const listing =
      raw.kind === 'project'
        ? (resolvedProjectsById.get(raw.id) ?? raw)
        : parentProject
          ? withParent(raw, parentProject)
          : raw;

    const owner = listing.ownerId && ownersById ? (ownersById.get(listing.ownerId) ?? null) : null;
    const matchedUnit = raw.kind === 'single' && parentProject ? linkedUnit(raw, parentProject) : undefined;

    const eff = effectivePrice(listing);
    const unitPrices = listing.kind === 'project' ? listing.units.map((u) => u.price).filter((p) => p > 0) : [];
    const maxUnitPrice = unitPrices.length ? Math.max(...unitPrices) : 0;
    const minPrice = eff.amount > 0 ? eff.amount : 0;
    const maxPrice = Math.max(minPrice, eff.maxAmount ?? 0, maxUnitPrice);

    const range = sizeRange(listing);
    const minSizeSqft = range?.min ?? null;
    const maxSizeSqft = range?.max ?? null;

    const bedsOptions =
      listing.kind === 'project' && listing.units.length > 0
        ? uniquePositiveInts([...listing.units.map((u) => u.beds), listing.core.beds])
        : uniquePositiveInts([listing.core.beds]);

    const bathsOptions =
      listing.kind === 'project' && listing.units.length > 0
        ? uniquePositiveInts([...listing.units.map((u) => u.baths), listing.core.baths])
        : uniquePositiveInts([listing.core.baths]);

    const balconiesOptions =
      listing.kind === 'project' && listing.units.length > 0
        ? uniquePositiveInts([...listing.units.map((u) => u.balconies), listing.core.balconies])
        : uniquePositiveInts([listing.core.balconies]);

    const floorsOptions =
      listing.kind === 'project' && listing.units.length > 0
        ? uniquePositiveInts(listing.units.map((u) => u.floor))
        : uniquePositiveInts([listing.core.floor]);

    const facings = listingFacings(listing);

    const amenityKeySet = new Set<AmenityIconKey>();
    for (const a of listing.amenities || []) {
      amenityKeySet.add(a.icon || inferAmenityIcon(a.label));
    }
    const amenityKeys = Array.from(amenityKeySet);

    const verifiedCount = (listing.verification || []).filter((v) => v.checked).length;
    const totalVerificationCount = (listing.verification || []).length;

    const totalUnitCount = listing.kind === 'project' ? listing.units.length : 0;
    const availableUnitCount =
      listing.kind === 'project' ? listing.units.filter((u) => u.status === 'available').length : 0;

    const unitStatus = matchedUnit?.status;
    const isAvailable =
      listing.kind === 'project'
        ? totalUnitCount === 0 || availableUnitCount > 0
        : unitStatus
          ? unitStatus === 'available'
          : true;

    const hasParking = (listing.core.parking ?? 0) > 0 || amenityKeySet.has('parking');
    const hasFloorPlan =
      (listing.media.floorPlans?.length ?? 0) > 0 ||
      (listing.media.overviewVisuals ?? []).some((v) => /floor|plan/i.test(v.title)) ||
      listing.units.some((u) => Boolean(u.floorPlanUrl?.trim()));

    const ownerDisplayName = owner?.name || listing.trust.developer || '';

    const searchParts = [
      listing.title,
      listing.propertyId || '',
      listing.slug,
      listing.location.area,
      listing.location.city,
      listing.location.address,
      CATEGORY_LABELS[listing.category],
      CONSTRUCTION_LABELS[listing.construction],
      listing.kind === 'project' ? 'project building complex' : 'unit flat apartment home',
      ownerDisplayName,
      listing.trust.developer,
      parentProject?.title || '',
      matchedUnit?.code || '',
      listing.summary,
      ...facings,
      ...(listing.amenities || []).map((a) => `${a.label} ${a.detail || ''} ${a.icon || ''}`),
      ...(listing.nearby || []).map((n) => `${n.name} ${n.type}`),
      ...(listing.units || []).map((u) => `${u.code} ${u.sizeSqft}`),
      minSizeSqft ? String(minSizeSqft) : '',
    ];

    const searchText = fromBnDigits(searchParts.join(' ')).toLowerCase();

    return {
      listing,
      owner,
      ...(parentProject ? { parentTitle: parentProject.title, parentSlug: parentProject.slug } : {}),
      ...(matchedUnit ? { unitCode: matchedUnit.code, unitStatus } : {}),
      isAvailable,
      availableUnitCount,
      totalUnitCount,
      minPrice,
      maxPrice,
      pricePerSqft: pricePerSqft(listing),
      minSizeSqft,
      maxSizeSqft,
      bedsOptions,
      bathsOptions,
      balconiesOptions,
      floorsOptions,
      facings,
      amenityKeys,
      verifiedCount,
      totalVerificationCount,
      hasParking,
      hasFloorPlan,
      ownerDisplayName,
      searchText,
    };
  });
}

/* ── Filter matching ────────────────────────────────────────────── */

function matchesFloorTier(floor: number, tier: FloorTier): boolean {
  if (tier === 'any') return true;
  if (tier === 'low') return floor >= 1 && floor <= 3;
  if (tier === 'mid') return floor >= 4 && floor <= 6;
  return floor >= 7;
}

export function matchesFilters(item: CatalogItem, f: PropertyFilterState): boolean {
  const { listing } = item;

  // 1. Free-text query (multi-token AND matching)
  const rawQuery = fromBnDigits(f.query).trim().toLowerCase();
  if (rawQuery) {
    const tokens = rawQuery.split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      if (!item.searchText.includes(token)) return false;
    }
  }

  // 2. Listing kind (project vs single)
  if (f.kind !== 'all' && listing.kind !== f.kind) return false;

  // 3. Categories (OR across selected categories)
  if (f.categories.length > 0 && !f.categories.includes(listing.category)) return false;

  // 4. Construction state (OR across selected states)
  if (f.construction.length > 0 && !f.construction.includes(listing.construction)) return false;

  // 5. City
  if (f.city && listing.location.city.trim().toLowerCase() !== f.city.trim().toLowerCase()) {
    return false;
  }

  // 6. Areas (OR across selected Rajshahi places; checks area & address)
  if (f.areas.length > 0) {
    const itemArea = listing.location.area.trim().toLowerCase();
    const itemAddress = listing.location.address.trim().toLowerCase();
    const matched = f.areas.some((a) => {
      const target = a.trim().toLowerCase();
      return target === itemArea || (target.length > 0 && itemAddress.includes(target));
    });
    if (!matched) return false;
  }

  // 7. Price range (overlap check; price-on-request excluded when range is constrained)
  const hasPriceMin = f.priceMin !== null && f.priceMin > 0;
  const hasPriceMax = f.priceMax !== null && f.priceMax > 0;
  if (hasPriceMin || hasPriceMax) {
    if (item.minPrice <= 0) return false;
    const pMin = hasPriceMin && hasPriceMax && f.priceMin! > f.priceMax! ? f.priceMax! : f.priceMin;
    const pMax = hasPriceMin && hasPriceMax && f.priceMin! > f.priceMax! ? f.priceMin! : f.priceMax;
    if (pMin !== null && pMin > 0 && item.maxPrice < pMin) return false;
    if (pMax !== null && pMax > 0 && item.minPrice > pMax) return false;
  }

  // 8. Bedrooms (minimum)
  if (f.minBeds !== null && f.minBeds > 0) {
    if (!item.bedsOptions.some((b) => b >= f.minBeds!)) return false;
  }

  // 9. Bathrooms (minimum)
  if (f.minBaths !== null && f.minBaths > 0) {
    if (!item.bathsOptions.some((b) => b >= f.minBaths!)) return false;
  }

  // 9b. Balconies (minimum)
  if (f.minBalconies !== null && f.minBalconies > 0) {
    if (!item.balconiesOptions.some((b) => b >= f.minBalconies!)) return false;
  }

  // 10. Floor area / size range (overlap check)
  const hasSizeMin = f.sizeMin !== null && f.sizeMin > 0;
  const hasSizeMax = f.sizeMax !== null && f.sizeMax > 0;
  if (hasSizeMin || hasSizeMax) {
    if (item.minSizeSqft === null || item.maxSizeSqft === null) return false;
    const sMin = hasSizeMin && hasSizeMax && f.sizeMin! > f.sizeMax! ? f.sizeMax! : f.sizeMin;
    const sMax = hasSizeMin && hasSizeMax && f.sizeMin! > f.sizeMax! ? f.sizeMin! : f.sizeMax;
    if (sMin !== null && sMin > 0 && item.maxSizeSqft < sMin) return false;
    if (sMax !== null && sMax > 0 && item.minSizeSqft > sMax) return false;
  }

  // 11. Land area (katha minimum)
  if (f.minLandKatha !== null && f.minLandKatha > 0) {
    if ((listing.core.landKatha ?? 0) < f.minLandKatha) return false;
  }

  // 12. Facing / orientation (OR across selected compass directions)
  if (f.facings.length > 0) {
    const itemFacingSet = new Set(item.facings.map((x) => x.toLowerCase()));
    if (!f.facings.some((target) => itemFacingSet.has(target.toLowerCase()))) return false;
  }

  // 13. Floor level tier
  if (f.floorTier !== 'any') {
    if (!item.floorsOptions.some((fl) => matchesFloorTier(fl, f.floorTier))) return false;
  }

  // 14. Amenities (AND — must contain all selected amenities)
  if (f.amenities.length > 0) {
    const itemAmenitySet = new Set(item.amenityKeys);
    for (const req of f.amenities) {
      if (!itemAmenitySet.has(req)) return false;
    }
  }

  // 15. Owner / Developer filter
  if (f.ownerId && listing.ownerId !== f.ownerId) return false;

  // 16. Quick toggles
  if (f.verifiedOnly && item.verifiedCount === 0) return false;
  if (f.negotiableOnly && !listing.price.negotiable) return false;
  if (f.parkingOnly && !item.hasParking) return false;
  if (f.floorPlanOnly && !item.hasFloorPlan) return false;
  if (f.availableOnly && !item.isAvailable) return false;

  return true;
}

/* ── Sorting ────────────────────────────────────────────────────── */

export function sortCatalogItems(items: CatalogItem[], sort: SortOption): CatalogItem[] {
  const list = [...items];
  switch (sort) {
    case 'price-asc':
      return list.sort((a, b) => {
        const pa = a.minPrice > 0 ? a.minPrice : Number.POSITIVE_INFINITY;
        const pb = b.minPrice > 0 ? b.minPrice : Number.POSITIVE_INFINITY;
        if (pa !== pb) return pa - pb;
        return a.listing.title.localeCompare(b.listing.title);
      });
    case 'price-desc':
      return list.sort((a, b) => {
        const pa = a.maxPrice > 0 ? a.maxPrice : -1;
        const pb = b.maxPrice > 0 ? b.maxPrice : -1;
        if (pa !== pb) return pb - pa;
        return a.listing.title.localeCompare(b.listing.title);
      });
    case 'ppsf-asc':
      return list.sort((a, b) => {
        const pa = a.pricePerSqft ?? Number.POSITIVE_INFINITY;
        const pb = b.pricePerSqft ?? Number.POSITIVE_INFINITY;
        if (pa !== pb) return pa - pb;
        return a.minPrice - b.minPrice;
      });
    case 'size-desc':
      return list.sort((a, b) => {
        const sa = a.maxSizeSqft ?? -1;
        const sb = b.maxSizeSqft ?? -1;
        if (sa !== sb) return sb - sa;
        return a.listing.title.localeCompare(b.listing.title);
      });
    case 'size-asc':
      return list.sort((a, b) => {
        const sa = a.minSizeSqft ?? Number.POSITIVE_INFINITY;
        const sb = b.minSizeSqft ?? Number.POSITIVE_INFINITY;
        if (sa !== sb) return sa - sb;
        return a.listing.title.localeCompare(b.listing.title);
      });
    case 'newest':
      return list.sort((a, b) => {
        const cmp = (b.listing.updatedAt || b.listing.createdAt || '').localeCompare(
          a.listing.updatedAt || a.listing.createdAt || ''
        );
        if (cmp !== 0) return cmp;
        return a.listing.title.localeCompare(b.listing.title);
      });
    case 'recommended':
    default:
      return list.sort((a, b) => {
        if (a.listing.featured !== b.listing.featured) return a.listing.featured ? -1 : 1;
        if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
        if (a.listing.kind !== b.listing.kind) return a.listing.kind === 'project' ? -1 : 1;
        const cmp = (b.listing.updatedAt || '').localeCompare(a.listing.updatedAt || '');
        if (cmp !== 0) return cmp;
        return a.listing.title.localeCompare(b.listing.title);
      });
  }
}

export function filterAndSortCatalog(items: CatalogItem[], state: PropertyFilterState): CatalogItem[] {
  return sortCatalogItems(
    items.filter((item) => matchesFilters(item, state)),
    state.sort
  );
}

/* ── Dynamic Facets & Telemetry ─────────────────────────────────── */

export interface FacetOption<T extends string = string> {
  value: T;
  label: string;
  count: number;
}

export interface CatalogFacets {
  totalCount: number;
  projectCount: number;
  singleCount: number;
  readyCount: number;
  cities: FacetOption[];
  areas: FacetOption[];
  categories: FacetOption<ListingCategory>[];
  construction: FacetOption<ConstructionState>[];
  facings: FacetOption[];
  amenities: FacetOption<AmenityIconKey>[];
  owners: FacetOption[];
  priceBounds: { min: number; max: number } | null;
  sizeBounds: { min: number; max: number } | null;
  hasLandData: boolean;
}

export function extractCatalogFacets(items: CatalogItem[]): CatalogFacets {
  const cityCounts = new Map<string, number>();
  const areaCounts = new Map<string, number>();
  const catCounts = new Map<ListingCategory, number>();
  const constCounts = new Map<ConstructionState, number>();
  const facingCounts = new Map<string, number>();
  const amenityCounts = new Map<AmenityIconKey, number>();
  const ownerMap = new Map<string, { label: string; count: number }>();

  let projectCount = 0;
  let singleCount = 0;
  let readyCount = 0;
  let minP = Number.POSITIVE_INFINITY;
  let maxP = 0;
  let minS = Number.POSITIVE_INFINITY;
  let maxS = 0;
  let hasLandData = false;

  for (const item of items) {
    const l = item.listing;
    if (l.kind === 'project') projectCount += 1;
    else singleCount += 1;
    if (l.construction === 'ready') readyCount += 1;

    const city = l.location.city.trim();
    if (city) cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);

    const area = l.location.area.trim();
    if (area) areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1);

    catCounts.set(l.category, (catCounts.get(l.category) ?? 0) + 1);
    constCounts.set(l.construction, (constCounts.get(l.construction) ?? 0) + 1);

    for (const f of item.facings) {
      facingCounts.set(f, (facingCounts.get(f) ?? 0) + 1);
    }

    for (const ak of item.amenityKeys) {
      amenityCounts.set(ak, (amenityCounts.get(ak) ?? 0) + 1);
    }

    if (l.ownerId && item.owner) {
      const prev = ownerMap.get(l.ownerId);
      ownerMap.set(l.ownerId, { label: item.owner.name, count: (prev?.count ?? 0) + 1 });
    }

    if (item.minPrice > 0) {
      if (item.minPrice < minP) minP = item.minPrice;
      if (item.maxPrice > maxP) maxP = item.maxPrice;
    }

    if (item.minSizeSqft !== null && item.maxSizeSqft !== null) {
      if (item.minSizeSqft < minS) minS = item.minSizeSqft;
      if (item.maxSizeSqft > maxS) maxS = item.maxSizeSqft;
    }

    if ((l.core.landKatha ?? 0) > 0) {
      hasLandData = true;
    }
  }

  const cities: FacetOption[] = Array.from(cityCounts.entries())
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const seenAreasLower = new Set<string>();
  const areas: FacetOption[] = [];

  // Active areas present in live listings first (sorted by frequency)
  const liveAreas = Array.from(areaCounts.entries())
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  for (const a of liveAreas) {
    seenAreasLower.add(a.value.toLowerCase());
    areas.push(a);
  }
  // Append remaining canonical Rajshahi city places
  for (const place of RAJSHAHI_AREAS) {
    if (seenAreasLower.has(place.toLowerCase())) continue;
    seenAreasLower.add(place.toLowerCase());
    areas.push({ value: place, label: place, count: 0 });
  }

  const categories: FacetOption<ListingCategory>[] = ALL_CATEGORIES.map((c) => ({
    value: c,
    label: CATEGORY_LABELS[c],
    count: catCounts.get(c) ?? 0,
  }));

  const construction: FacetOption<ConstructionState>[] = ALL_CONSTRUCTION_STATES.map((s) => ({
    value: s,
    label: CONSTRUCTION_LABELS[s],
    count: constCounts.get(s) ?? 0,
  }));

  const facings: FacetOption[] = FACING_OPTIONS.map((f) => ({
    value: f,
    label: f,
    count: facingCounts.get(f) ?? 0,
  }));

  const amenities: FacetOption<AmenityIconKey>[] = Array.from(amenityCounts.entries())
    .map(([key, count]) => ({
      value: key,
      label: getAmenityIconMeta(key).label,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const owners: FacetOption[] = Array.from(ownerMap.entries())
    .map(([value, { label, count }]) => ({ value, label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    totalCount: items.length,
    projectCount,
    singleCount,
    readyCount,
    cities,
    areas,
    categories,
    construction,
    facings,
    amenities,
    owners,
    priceBounds: Number.isFinite(minP) && maxP > 0 ? { min: minP, max: maxP } : null,
    sizeBounds: Number.isFinite(minS) && maxS > 0 ? { min: minS, max: maxS } : null,
    hasLandData,
  };
}

/* ── Active Filter Count & Removable Chips ──────────────────────── */

export interface ActiveFilterChip {
  id: string;
  label: string;
  patch: Partial<PropertyFilterState>;
}

export function describeActiveFilters(
  state: PropertyFilterState,
  ownersById?: Map<string, Owner>
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (state.query.trim()) {
    chips.push({ id: 'query', label: `Search: “${state.query.trim()}”`, patch: { query: '' } });
  }
  if (state.kind !== 'all') {
    chips.push({
      id: 'kind',
      label: state.kind === 'project' ? 'Type: Projects' : 'Type: Single Units',
      patch: { kind: 'all' },
    });
  }
  for (const cat of state.categories) {
    chips.push({
      id: `cat-${cat}`,
      label: CATEGORY_LABELS[cat],
      patch: { categories: state.categories.filter((c) => c !== cat) },
    });
  }
  for (const st of state.construction) {
    chips.push({
      id: `status-${st}`,
      label: CONSTRUCTION_LABELS[st],
      patch: { construction: state.construction.filter((s) => s !== st) },
    });
  }
  if (state.city) {
    chips.push({ id: 'city', label: `City: ${state.city}`, patch: { city: '' } });
  }
  for (const area of state.areas) {
    chips.push({
      id: `area-${area}`,
      label: `Area: ${area}`,
      patch: { areas: state.areas.filter((a) => a !== area) },
    });
  }
  if (state.priceMin !== null || state.priceMax !== null) {
    const minStr = state.priceMin ? formatBdt(state.priceMin, { bn: false, short: true }) : '';
    const maxStr = state.priceMax ? formatBdt(state.priceMax, { bn: false, short: true }) : '';
    const label =
      minStr && maxStr
        ? `Budget: ${minStr} – ${maxStr}`
        : minStr
          ? `Budget: ${minStr}+`
          : `Budget: Up to ${maxStr}`;
    chips.push({ id: 'price', label, patch: { priceMin: null, priceMax: null } });
  }
  if (state.minBeds !== null) {
    chips.push({ id: 'beds', label: `${state.minBeds}+ Beds`, patch: { minBeds: null } });
  }
  if (state.minBaths !== null) {
    chips.push({ id: 'baths', label: `${state.minBaths}+ Baths`, patch: { minBaths: null } });
  }
  if (state.minBalconies !== null) {
    chips.push({
      id: 'balconies',
      label: `${state.minBalconies}+ ${state.minBalconies === 1 ? 'Balcony' : 'Balconies'}`,
      patch: { minBalconies: null },
    });
  }
  if (state.sizeMin !== null || state.sizeMax !== null) {
    const label =
      state.sizeMin && state.sizeMax
        ? `Size: ${formatNumber(state.sizeMin)}–${formatNumber(state.sizeMax)} sqft`
        : state.sizeMin
          ? `Size: ${formatNumber(state.sizeMin)}+ sqft`
          : `Size: ≤ ${formatNumber(state.sizeMax!)} sqft`;
    chips.push({ id: 'size', label, patch: { sizeMin: null, sizeMax: null } });
  }
  if (state.minLandKatha !== null) {
    chips.push({ id: 'land', label: `Land: ${state.minLandKatha}+ katha`, patch: { minLandKatha: null } });
  }
  for (const facing of state.facings) {
    chips.push({
      id: `facing-${facing}`,
      label: `Facing: ${facing}`,
      patch: { facings: state.facings.filter((x) => x !== facing) },
    });
  }
  if (state.floorTier !== 'any') {
    const opt = FLOOR_TIER_OPTIONS.find((o) => o.value === state.floorTier);
    chips.push({ id: 'floor', label: `Floor: ${opt?.label || state.floorTier}`, patch: { floorTier: 'any' } });
  }
  for (const am of state.amenities) {
    chips.push({
      id: `amenity-${am}`,
      label: getAmenityIconMeta(am).label,
      patch: { amenities: state.amenities.filter((x) => x !== am) },
    });
  }
  if (state.ownerId) {
    const ownerName = ownersById?.get(state.ownerId)?.name || 'Selected Developer';
    chips.push({ id: 'owner', label: `Developer: ${ownerName}`, patch: { ownerId: '' } });
  }
  if (state.verifiedOnly) {
    chips.push({ id: 'verified', label: 'Verified Only', patch: { verifiedOnly: false } });
  }
  if (state.negotiableOnly) {
    chips.push({ id: 'negotiable', label: 'Negotiable', patch: { negotiableOnly: false } });
  }
  if (state.parkingOnly) {
    chips.push({ id: 'parking', label: 'Dedicated Parking', patch: { parkingOnly: false } });
  }
  if (state.floorPlanOnly) {
    chips.push({ id: 'plan', label: 'Has Floor Plan', patch: { floorPlanOnly: false } });
  }
  if (state.availableOnly) {
    chips.push({ id: 'avail', label: 'Available Only', patch: { availableOnly: false } });
  }

  return chips;
}

export function countActiveFilters(state: PropertyFilterState): number {
  return describeActiveFilters(state).length;
}

/* ── URL Query String Serialization ─────────────────────────────── */

const VALID_CATEGORIES = new Set<string>(ALL_CATEGORIES);
const VALID_CONSTRUCTION = new Set<string>(ALL_CONSTRUCTION_STATES);
const VALID_KINDS = new Set<string>(['all', 'project', 'single']);
const VALID_FLOOR_TIERS = new Set<string>(['any', 'low', 'mid', 'high']);
const VALID_SORTS = new Set<string>(SORT_OPTIONS.map((s) => s.value));

function parsePosNum(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function splitCsv(raw: string | null): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

export function parseFiltersFromSearch(search: string): PropertyFilterState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const rawKind = params.get('kind') || 'all';
  const kind: ListingKindFilter = VALID_KINDS.has(rawKind) ? (rawKind as ListingKindFilter) : 'all';

  const categories = splitCsv(params.get('cat')).filter((c): c is ListingCategory => VALID_CATEGORIES.has(c));
  const construction = splitCsv(params.get('status')).filter((s): s is ConstructionState =>
    VALID_CONSTRUCTION.has(s)
  );
  const areas = splitCsv(params.get('area'));
  const facings = parseFacings(splitCsv(params.get('facing')));
  const amenities = splitCsv(params.get('amenity')) as AmenityIconKey[];

  const rawFloor = params.get('floor') || 'any';
  const floorTier: FloorTier = VALID_FLOOR_TIERS.has(rawFloor) ? (rawFloor as FloorTier) : 'any';

  const rawSort = params.get('sort') || 'recommended';
  const sort: SortOption = VALID_SORTS.has(rawSort) ? (rawSort as SortOption) : 'recommended';

  return {
    query: (params.get('q') || '').slice(0, 120),
    kind,
    categories,
    construction,
    city: (params.get('city') || '').trim(),
    areas,
    priceMin: parsePosNum(params.get('pmin')),
    priceMax: parsePosNum(params.get('pmax')),
    minBeds: parsePosNum(params.get('beds')),
    minBaths: parsePosNum(params.get('baths')),
    minBalconies: parsePosNum(params.get('balconies')),
    sizeMin: parsePosNum(params.get('smin')),
    sizeMax: parsePosNum(params.get('smax')),
    minLandKatha: parsePosNum(params.get('land')),
    facings,
    floorTier,
    amenities,
    ownerId: (params.get('owner') || '').trim(),
    verifiedOnly: params.get('verified') === '1',
    negotiableOnly: params.get('negotiable') === '1',
    parkingOnly: params.get('parking') === '1',
    floorPlanOnly: params.get('plan') === '1',
    availableOnly: params.get('avail') === '1',
    sort,
  };
}

export function serializeFiltersToSearch(state: PropertyFilterState): string {
  const params = new URLSearchParams();

  if (state.query.trim()) params.set('q', state.query.trim());
  if (state.kind !== 'all') params.set('kind', state.kind);
  if (state.categories.length) params.set('cat', state.categories.join(','));
  if (state.construction.length) params.set('status', state.construction.join(','));
  if (state.city.trim()) params.set('city', state.city.trim());
  if (state.areas.length) params.set('area', state.areas.join(','));
  if (state.priceMin !== null && state.priceMin > 0) params.set('pmin', String(Math.round(state.priceMin)));
  if (state.priceMax !== null && state.priceMax > 0) params.set('pmax', String(Math.round(state.priceMax)));
  if (state.minBeds !== null && state.minBeds > 0) params.set('beds', String(Math.round(state.minBeds)));
  if (state.minBaths !== null && state.minBaths > 0) params.set('baths', String(Math.round(state.minBaths)));
  if (state.minBalconies !== null && state.minBalconies > 0) params.set('balconies', String(Math.round(state.minBalconies)));
  if (state.sizeMin !== null && state.sizeMin > 0) params.set('smin', String(Math.round(state.sizeMin)));
  if (state.sizeMax !== null && state.sizeMax > 0) params.set('smax', String(Math.round(state.sizeMax)));
  if (state.minLandKatha !== null && state.minLandKatha > 0) params.set('land', String(state.minLandKatha));
  if (state.facings.length) params.set('facing', state.facings.join(','));
  if (state.floorTier !== 'any') params.set('floor', state.floorTier);
  if (state.amenities.length) params.set('amenity', state.amenities.join(','));
  if (state.ownerId.trim()) params.set('owner', state.ownerId.trim());
  if (state.verifiedOnly) params.set('verified', '1');
  if (state.negotiableOnly) params.set('negotiable', '1');
  if (state.parkingOnly) params.set('parking', '1');
  if (state.floorPlanOnly) params.set('plan', '1');
  if (state.availableOnly) params.set('avail', '1');
  if (state.sort !== 'recommended') params.set('sort', state.sort);

  const str = params.toString();
  return str ? `?${str}` : '';
}
