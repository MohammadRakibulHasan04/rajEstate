import { describe, expect, it } from 'vitest';
import { SEED_LISTINGS } from '../../data/seedListings';
import { SEED_OWNERS } from '../../data/seedOwners';
import { emptyListing, Listing } from '../../types/listing';
import {
  countActiveFilters,
  DEFAULT_FILTER_STATE,
  describeActiveFilters,
  extractCatalogFacets,
  filterAndSortCatalog,
  parseFiltersFromSearch,
  PropertyFilterState,
  resolveCatalogListings,
  serializeFiltersToSearch,
} from '../listingFilters';

const ownersById = new Map(SEED_OWNERS.map((o) => [o.id, o]));
const seedCatalog = resolveCatalogListings(SEED_LISTINGS, ownersById);

function withFilters(patch: Partial<PropertyFilterState>): PropertyFilterState {
  return { ...DEFAULT_FILTER_STATE, ...patch };
}

describe('resolveCatalogListings', () => {
  it('hydrates child unit listings with parent location, amenities, verification, owner, and unit status', () => {
    expect(seedCatalog).toHaveLength(SEED_LISTINGS.length);

    const unit3A = seedCatalog.find((c) => c.listing.slug === 'padma-breeze-residences-3a');
    expect(unit3A).toBeDefined();
    expect(unit3A!.listing.location.area).toBe('Padma R/A');
    expect(unit3A!.listing.location.city).toBe('Rajshahi');
    expect(unit3A!.parentTitle).toBe('Padma Breeze Residences');
    expect(unit3A!.unitCode).toBe('3A');
    expect(unit3A!.unitStatus).toBe('available');
    expect(unit3A!.isAvailable).toBe(true);
    expect(unit3A!.verifiedCount).toBe(4);
    expect(unit3A!.owner?.id).toBe(SEED_OWNERS[0].id);
    expect(unit3A!.pricePerSqft).toBe(Math.round(7450000 / 1380));

    const bookedUnit8A = seedCatalog.find((c) => c.listing.slug === 'uposhohor-canopy-heights-8a');
    expect(bookedUnit8A).toBeDefined();
    expect(bookedUnit8A!.unitStatus).toBe('booked');
    expect(bookedUnit8A!.isAvailable).toBe(false);
    expect(bookedUnit8A!.listing.location.area).toBe('Uposhohor');

    const padmaProject = seedCatalog.find((c) => c.listing.slug === 'padma-breeze-residences');
    expect(padmaProject!.totalUnitCount).toBe(3);
    expect(padmaProject!.availableUnitCount).toBe(3);
    expect(padmaProject!.minPrice).toBe(7450000);
    expect(padmaProject!.maxPrice).toBe(9650000);
    expect(padmaProject!.minSizeSqft).toBe(1380);
    expect(padmaProject!.maxSizeSqft).toBe(1680);
  });
});

describe('filterAndSortCatalog', () => {
  it('filters by free-text query across title, propertyId, area, landmarks, and Bangla digits', () => {
    // Property ID match
    const byId = filterAndSortCatalog(seedCatalog, withFilters({ query: 'JNP412853' }));
    expect(byId.map((c) => c.listing.slug)).toEqual(['padma-breeze-residences-7a']);

    // Multi-token AND match across landmark + unit code (matches both the parent project containing 7A and unit 7A itself)
    const byLandmark = filterAndSortCatalog(seedCatalog, withFilters({ query: 'RUET 7A' }));
    expect(byLandmark.map((c) => c.listing.slug).sort()).toEqual([
      'padma-breeze-residences',
      'padma-breeze-residences-7a',
    ]);

    // Scoped to single unit with landmark
    const byLandmarkUnit = filterAndSortCatalog(
      seedCatalog,
      withFilters({ query: 'RUET 7A', kind: 'single' })
    );
    expect(byLandmarkUnit.map((c) => c.listing.slug)).toEqual(['padma-breeze-residences-7a']);

    // Bangla digits normalized to ASCII
    const byBnSize = filterAndSortCatalog(seedCatalog, withFilters({ query: '১৬৮০' }));
    expect(byBnSize.some((c) => c.listing.slug === 'padma-breeze-residences-7a')).toBe(true);
  });

  it('filters by listing kind (project vs single) and construction state', () => {
    const projectsOnly = filterAndSortCatalog(seedCatalog, withFilters({ kind: 'project' }));
    expect(projectsOnly).toHaveLength(2);
    expect(projectsOnly.every((c) => c.listing.kind === 'project')).toBe(true);

    const readySingles = filterAndSortCatalog(
      seedCatalog,
      withFilters({ kind: 'single', construction: ['ready'] })
    );
    expect(readySingles).toHaveLength(3);
    expect(readySingles.every((c) => c.listing.construction === 'ready' && c.listing.kind === 'single')).toBe(true);
  });

  it('filters by budget range using overlap semantics and excludes price-on-request listings', () => {
    // Under 70 Lakh: Uposhohor Canopy Project (64.5L–88.5L overlaps <= 70L) and Unit 2B (64.5L)
    const under70 = filterAndSortCatalog(seedCatalog, withFilters({ priceMax: 7_000_000 }));
    expect(under70.map((c) => c.listing.slug).sort()).toEqual([
      'uposhohor-canopy-heights',
      'uposhohor-canopy-heights-2b',
    ]);

    // Swapped min/max still handled safely
    const between80And90 = filterAndSortCatalog(
      seedCatalog,
      withFilters({ priceMin: 9_000_000, priceMax: 8_000_000 })
    );
    expect(between80And90.some((c) => c.listing.slug === 'padma-breeze-residences-5b')).toBe(true);
    expect(between80And90.some((c) => c.listing.slug === 'uposhohor-canopy-heights-8a')).toBe(true);
    expect(between80And90.some((c) => c.listing.slug === 'padma-breeze-residences-7a')).toBe(false);

    // Price on request excluded when price filter active
    const por: Listing = {
      ...emptyListing('u'),
      id: 'por-1',
      slug: 'por-house',
      title: 'Private Villa',
      category: 'house',
      publish: 'published',
      price: { amount: 0, negotiable: true },
    };
    const extended = resolveCatalogListings([...SEED_LISTINGS, por], ownersById);
    const withBudget = filterAndSortCatalog(extended, withFilters({ priceMax: 50_000_000 }));
    expect(withBudget.some((c) => c.listing.id === 'por-1')).toBe(false);
  });

  it('filters by bedrooms, bathrooms, size range, floor tier, facing, amenities (AND), and availability', () => {
    // 4+ bedrooms & 4+ bathrooms -> Padma Breeze Project (has unit 7A 4/4) & Unit 7A (4/4)
    const fourBedFourBath = filterAndSortCatalog(seedCatalog, withFilters({ minBeds: 4, minBaths: 4 }));
    expect(fourBedFourBath.map((c) => c.listing.slug).sort()).toEqual([
      'padma-breeze-residences',
      'padma-breeze-residences-7a',
    ]);

    // 3+ balconies excludes Unit 3A (2 balconies) and Unit 2B (2 balconies)
    const threeBalconies = filterAndSortCatalog(seedCatalog, withFilters({ kind: 'single', minBalconies: 3 }));
    expect(threeBalconies.map((c) => c.listing.slug).sort()).toEqual([
      'padma-breeze-residences-5b',
      'padma-breeze-residences-7a',
      'uposhohor-canopy-heights-5a',
      'uposhohor-canopy-heights-8a',
    ]);

    // Floor tier high (7+) & availableOnly excludes booked Unit 8A
    const highAvailable = filterAndSortCatalog(
      seedCatalog,
      withFilters({ kind: 'single', floorTier: 'high', availableOnly: true })
    );
    expect(highAvailable.map((c) => c.listing.slug)).toEqual(['padma-breeze-residences-7a']);

    // Facing OR logic: East matches Unit 7A (South, East), Unit 2B (East), and Padma Breeze Project
    const eastFacing = filterAndSortCatalog(seedCatalog, withFilters({ kind: 'single', facings: ['East'] }));
    expect(eastFacing.map((c) => c.listing.slug).sort()).toEqual([
      'padma-breeze-residences-7a',
      'uposhohor-canopy-heights-2b',
    ]);

    // Amenities AND logic: solar + prayer-room only exist in Uposhohor Canopy Heights listings
    const solarAndPrayer = filterAndSortCatalog(
      seedCatalog,
      withFilters({ amenities: ['solar', 'prayer-room'] })
    );
    expect(solarAndPrayer).toHaveLength(4);
    expect(solarAndPrayer.every((c) => c.listing.location.area === 'Uposhohor')).toBe(true);

    // Negotiable filter excludes booked Unit 8A (negotiable: false)
    const nonNegotiableTest = filterAndSortCatalog(seedCatalog, withFilters({ negotiableOnly: true }));
    expect(nonNegotiableTest.some((c) => c.listing.slug === 'uposhohor-canopy-heights-8a')).toBe(false);
  });

  it('sorts accurately by price-asc, price-desc, ppsf-asc, and size-desc', () => {
    const singles = seedCatalog.filter((c) => c.listing.kind === 'single');

    const asc = filterAndSortCatalog(singles, withFilters({ sort: 'price-asc' }));
    expect(asc[0].listing.slug).toBe('uposhohor-canopy-heights-2b');
    expect(asc[asc.length - 1].listing.slug).toBe('padma-breeze-residences-7a');

    const desc = filterAndSortCatalog(singles, withFilters({ sort: 'price-desc' }));
    expect(desc[0].listing.slug).toBe('padma-breeze-residences-7a');

    const largest = filterAndSortCatalog(singles, withFilters({ sort: 'size-desc' }));
    expect(largest[0].minSizeSqft).toBe(1680);

    const bestPpsf = filterAndSortCatalog(singles, withFilters({ sort: 'ppsf-asc' }));
    expect(bestPpsf[0].pricePerSqft).toBeLessThanOrEqual(bestPpsf[1].pricePerSqft!);
  });
});

describe('facets, active chips, and URL serialization', () => {
  it('extracts accurate dynamic facets and bounds from the catalog', () => {
    const facets = extractCatalogFacets(seedCatalog);
    expect(facets.totalCount).toBe(8);
    expect(facets.projectCount).toBe(2);
    expect(facets.singleCount).toBe(6);
    expect(facets.readyCount).toBe(4);
    const liveAreas = facets.areas.filter((a) => a.count > 0).map((a) => a.value).sort();
    expect(liveAreas).toEqual(['Padma R/A', 'Uposhohor']);
    expect(facets.areas.some((a) => a.value === 'Shaheb Bazar')).toBe(true);
    expect(facets.priceBounds).toEqual({ min: 6450000, max: 9650000 });
    expect(facets.sizeBounds).toEqual({ min: 1280, max: 1680 });
    expect(facets.owners).toHaveLength(2);
  });

  it('round-trips non-default filters cleanly through URL query parameters and ignores invalid inputs', () => {
    const sample = withFilters({
      query: 'Padma',
      kind: 'single',
      categories: ['apartment', 'duplex'],
      construction: ['ready'],
      areas: ['Padma R/A'],
      priceMin: 7_000_000,
      priceMax: 9_500_000,
      minBeds: 3,
      minBaths: 3,
      minBalconies: 2,
      sizeMin: 1300,
      sizeMax: 1700,
      facings: ['South', 'East'],
      floorTier: 'high',
      amenities: ['elevator', 'generator'],
      verifiedOnly: true,
      negotiableOnly: true,
      availableOnly: true,
      sort: 'price-asc',
    });

    const qs = serializeFiltersToSearch(sample);
    expect(qs.startsWith('?')).toBe(true);
    const parsed = parseFiltersFromSearch(qs);
    expect(parsed).toEqual(sample);

    // Default state serializes to empty string
    expect(serializeFiltersToSearch(DEFAULT_FILTER_STATE)).toBe('');

    // Invalid params safely fall back to defaults
    const malformed = parseFiltersFromSearch('?kind=spaceship&cat=castle,apartment&floor=roof&pmin=-50&sort=magic');
    expect(malformed.kind).toBe('all');
    expect(malformed.categories).toEqual(['apartment']);
    expect(malformed.floorTier).toBe('any');
    expect(malformed.priceMin).toBeNull();
    expect(malformed.sort).toBe('recommended');

    // Active chips exclude sort option
    expect(countActiveFilters(withFilters({ sort: 'price-asc' }))).toBe(0);
    const chips = describeActiveFilters(sample, ownersById);
    expect(chips.length).toBeGreaterThan(10);
  });
});
