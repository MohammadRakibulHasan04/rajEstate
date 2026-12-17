import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { usePublishedListings } from '../lib/listings';
import { useOwners } from '../lib/owners';
import { replaceSearch, restorePendingScroll } from '../lib/router';
import { getClientOrigin, usePageSeo } from '../lib/seo';
import { buildPropertiesCatalogSeo } from '../lib/seoSchema';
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
  SORT_OPTIONS,
  SortOption,
} from '../lib/listingFilters';
import { ConstructionState, ListingCategory } from '../types/listing';
import { PropertiesHeader } from '../components/properties/PropertiesHeader';
import { PropertyFilterPanel } from '../components/properties/PropertyFilterPanel';
import { PropertyListCard } from '../components/properties/PropertyListCard';
import { Footer } from '../components/Footer';

const SavedPortfolioDrawer = lazy(() =>
  import('../components/SavedPortfolioDrawer').then((m) => ({ default: m.SavedPortfolioDrawer }))
);

const PAGE_SIZE = 10;

export const PropertiesPage: React.FC = () => {
  const { listings: rawPublished, loading } = usePublishedListings(true);
  const { ownersById } = useOwners(true);

  const [filters, setFilters] = useState<PropertyFilterState>(() =>
    typeof window !== 'undefined' ? parseFiltersFromSearch(window.location.search) : DEFAULT_FILTER_STATE
  );
  const [page, setPage] = useState(1);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isSavedDrawerOpen, setIsSavedDrawerOpen] = useState(false);
  const [savedDrawerMounted, setSavedDrawerMounted] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    restorePendingScroll();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    replaceSearch(serializeFiltersToSearch(filters));
  }, [filters]);

  useEffect(() => {
    const onPopState = () => {
      setFilters(parseFiltersFromSearch(window.location.search));
      setPage(1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileDrawerOpen) {
        setMobileDrawerOpen(false);
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileDrawerOpen]);

  const catalog = useMemo(
    () => resolveCatalogListings(rawPublished, ownersById),
    [rawPublished, ownersById]
  );

  const facets = useMemo(() => extractCatalogFacets(catalog), [catalog]);

  const filteredItems = useMemo(
    () => filterAndSortCatalog(catalog, filters),
    [catalog, filters]
  );

  const activeChips = useMemo(
    () => describeActiveFilters(filters, ownersById),
    [filters, ownersById]
  );
  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  const seoMeta = useMemo(
    () => buildPropertiesCatalogSeo(rawPublished, getClientOrigin()),
    [rawPublished]
  );
  usePageSeo(seoMeta);

  const patchFilters = useCallback((patch: Partial<PropertyFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setFilters((prev) => ({ ...DEFAULT_FILTER_STATE, sort: prev.sort }));
    setPage(1);
  }, []);

  const toggleCategory = useCallback((cat: ListingCategory) => {
    setFilters((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
    setPage(1);
  }, []);

  const toggleStatus = useCallback((st: ConstructionState) => {
    setFilters((prev) => ({
      ...prev,
      construction: prev.construction.includes(st)
        ? prev.construction.filter((s) => s !== st)
        : [...prev.construction, st],
    }));
    setPage(1);
  }, []);

  const toggleFacing = useCallback((dir: string) => {
    setFilters((prev) => ({
      ...prev,
      facings: prev.facings.includes(dir)
        ? prev.facings.filter((f) => f !== dir)
        : [...prev.facings, dir],
    }));
    setPage(1);
  }, []);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const goToPage = (nextPage: number) => {
    const bounded = Math.max(1, Math.min(totalPages, nextPage));
    setPage(bounded);
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#ffffff] text-[#181512] selection:bg-[#9A6B3B]/20 selection:text-[#181512] flex flex-col">
      {/* ── Sticky Navigation Bar ────────────────────────────────── */}
      <PropertiesHeader
        onOpenSavedDrawer={() => {
          setSavedDrawerMounted(true);
          setIsSavedDrawerOpen(true);
        }}
      />

      <h1 className="sr-only">Properties in Rajshahi, Bangladesh</h1>

      {/* ── Search, Key Filters & Sort Bar ───────────────────────── */}
      <div className="border-b border-[#181512]/[0.08] bg-[#FFFFFF]">
        <div className="max-w-[92rem] mx-auto px-4 sm:px-6 md:px-10 lg:px-10 xl:px-14 py-4 space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8C8275]" />
              <input
                ref={searchInputRef}
                type="search"
                value={filters.query}
                onChange={(e) => patchFilters({ query: e.target.value })}
                placeholder="Search by place in Rajshahi, project name, or Property ID..."
                aria-label="Search properties"
                className="lux-input !pl-10 !pr-14 !py-2.5 !text-[14px] !rounded-xl"
              />
              {filters.query ? (
                <button
                  type="button"
                  onClick={() => patchFilters({ query: '' })}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#786F63] hover:text-[#181512] hover:bg-[#181512]/5 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="pointer-events-none hidden sm:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-[#181512]/15 bg-white font-mono text-[10px] text-[#8C8275]">
                  /
                </kbd>
              )}
            </div>

            {/* Right Controls: Filters Toggle + Sort */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#181512]/15 bg-[#FAF9F7] hover:border-[#9A6B3B]/60 text-[12px] font-mono uppercase tracking-[0.14em] text-[#181512] cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A6B3B]" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#9A6B3B] text-white text-[10px] font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDesktopFiltersOpen((v) => !v)}
                className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#181512]/14 bg-[#FAF9F7] hover:bg-white hover:border-[#9A6B3B]/55 text-[11px] font-mono uppercase tracking-[0.15em] text-[#3D362E] cursor-pointer transition-colors"
                title={desktopFiltersOpen ? 'Hide filter sidebar' : 'Show filter sidebar'}
              >
                {desktopFiltersOpen ? (
                  <PanelLeftClose className="w-4 h-4 text-[#9A6B3B]" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4 text-[#9A6B3B]" />
                )}
                <span>{desktopFiltersOpen ? 'Hide Filters' : 'Show Filters'}</span>
                {!desktopFiltersOpen && activeFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-[#9A6B3B] text-white text-[9.5px] font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <label className="relative flex-1 sm:flex-initial inline-flex items-center min-w-[185px]">
                <ArrowUpDown className="pointer-events-none absolute left-3 w-3.5 h-3.5 text-[#9A6B3B]" />
                <span className="sr-only">Sort properties</span>
                <select
                  value={filters.sort}
                  onChange={(e) => patchFilters({ sort: e.target.value as SortOption })}
                  className="lux-select !pl-9 !py-2.5 !text-[12.5px] !rounded-xl font-medium"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Key Quick-Filter Buttons */}
          <div
            role="group"
            aria-label="Quick property filters"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          >
            <button
              type="button"
              onClick={() => patchFilters({ kind: 'all', categories: [] })}
              data-active={filters.kind === 'all' && filters.categories.length === 0}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              All
            </button>

            <button
              type="button"
              onClick={() =>
                patchFilters({ kind: filters.kind === 'project' ? 'all' : 'project' })
              }
              data-active={filters.kind === 'project'}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              Projects
            </button>

            {(
              [
                { value: 'apartment', label: 'Apartment/Flat' },
                { value: 'house', label: 'House' },
                { value: 'land', label: 'Land' },
                { value: 'commercial', label: 'Commercial' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => toggleCategory(cat.value)}
                data-active={filters.categories.includes(cat.value)}
                className="chip !py-1.5 !px-3.5 !text-[10px]"
              >
                {cat.label}
              </button>
            ))}

            <span aria-hidden="true" className="h-4 w-px bg-[#181512]/12 mx-0.5 shrink-0" />

            <button
              type="button"
              onClick={() => toggleStatus('ready')}
              data-active={filters.construction.includes('ready')}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              Ready to Move
            </button>

            <button
              type="button"
              onClick={() => toggleStatus('ongoing')}
              data-active={filters.construction.includes('ongoing')}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              Under Construction
            </button>

            <span aria-hidden="true" className="h-4 w-px bg-[#181512]/12 mx-0.5 shrink-0" />

            <button
              type="button"
              onClick={() => patchFilters({ minBeds: filters.minBeds === 3 ? null : 3 })}
              data-active={filters.minBeds === 3}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              3+ Beds
            </button>

            <button
              type="button"
              onClick={() => patchFilters({ minBeds: filters.minBeds === 4 ? null : 4 })}
              data-active={filters.minBeds === 4}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              4+ Beds
            </button>

            <button
              type="button"
              onClick={() => toggleFacing('South')}
              data-active={filters.facings.includes('South')}
              className="chip !py-1.5 !px-3.5 !text-[10px]"
            >
              South Facing
            </button>
          </div>
        </div>
      </div>

      {/* ── Main Content: Sticky Filter Sidebar + 1-Per-Row Listings ── */}
      <main
        ref={resultsTopRef}
        className="flex-1 max-w-[92rem] w-full mx-auto px-4 sm:px-6 md:px-10 lg:px-10 xl:px-14 py-7 sm:py-9"
      >
        <div className="flex items-start gap-6 xl:gap-8">
          {/* Desktop Sticky Filter Sidebar */}
          {desktopFiltersOpen && (
            <aside
              aria-label="Property filters"
              className="hidden lg:block w-[276px] xl:w-[308px] 2xl:w-[324px] shrink-0 sticky top-[92px] max-h-[calc(100vh-112px)] overflow-y-auto panel p-5"
            >
              <PropertyFilterPanel
                filters={filters}
                facets={facets}
                activeCount={activeFilterCount}
                onPatch={patchFilters}
                onReset={resetFilters}
              />
            </aside>
          )}

          {/* Right Feed: Active Filter Chips (only when active) + 1-in-1-Row Stack */}
          <section className="flex-1 min-w-0 space-y-5" aria-label="Property listings">
            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => patchFilters(chip.patch)}
                      className="group inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#9A6B3B]/35 bg-[#FAF6EE] hover:bg-[#9A6B3B]/18 text-[11.5px] font-medium text-[#5C3D1E] transition-colors cursor-pointer"
                    >
                      <span>{chip.label}</span>
                      <X className="w-3 h-3 text-[#855B30] group-hover:text-[#181512]" />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#855B30] hover:text-[#181512] transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear all</span>
                </button>
              </div>
            )}

            {/* Listing Feed: Strictly 1 Card Per Row */}
            {loading && catalog.length === 0 ? (
              <div className="flex flex-col gap-5" aria-busy="true">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="w-full rounded-[22px] bg-white p-3.5 border border-[#181512]/[0.08] grid grid-cols-1 md:grid-cols-[300px_1fr] gap-5"
                  >
                    <div className="skeleton h-[214px] rounded-[16px]" />
                    <div className="py-1 flex flex-col justify-between gap-4">
                      <div className="flex justify-between gap-4">
                        <div className="space-y-2 flex-1">
                          <div className="skeleton h-7 w-44 rounded" />
                          <div className="skeleton h-4 w-36 rounded" />
                        </div>
                        <div className="skeleton h-6 w-24 rounded" />
                      </div>
                      <div className="skeleton h-8 w-3/4 rounded" />
                      <div className="skeleton h-10 w-full rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : paginatedItems.length === 0 ? (
              <div className="panel p-10 sm:p-14 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#FAF6EE] border border-[#9A6B3B]/30 flex items-center justify-center mx-auto">
                  <Compass className="w-6 h-6 text-[#9A6B3B]" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-3xl text-[#181512]">
                    No properties found
                  </h2>
                  <p className="text-sm text-[#5C5346] max-w-md mx-auto">
                    Try adjusting or clearing your filters to see available listings.
                  </p>
                </div>
                {activeFilterCount > 0 && (
                  <div className="pt-2">
                    <button type="button" onClick={resetFilters} className="btn-gold !py-3 !px-7">
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Filters</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {paginatedItems.map((item) => (
                  <PropertyListCard
                    key={item.listing.id || item.listing.slug}
                    item={item}
                  />
                ))}
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <nav
                aria-label="Listings pagination"
                className="pt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#181512]/[0.08]"
              >
                <span className="text-xs font-mono text-[#786F63]">
                  Page {safePage} of {totalPages}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    className="btn-quiet !py-2 !px-3.5 !text-[10.5px]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                    .map((p, idx, arr) => {
                      const showEllipsis = idx > 0 && p - arr[idx - 1] > 1;
                      return (
                        <React.Fragment key={p}>
                          {showEllipsis && (
                            <span className="px-1.5 text-xs font-mono text-[#8C8275]">…</span>
                          )}
                          <button
                            type="button"
                            onClick={() => goToPage(p)}
                            aria-current={p === safePage ? 'page' : undefined}
                            className={`w-9 h-9 rounded-full font-stat text-xs font-semibold transition-all cursor-pointer ${
                              p === safePage
                                ? 'bg-[#181512] text-white shadow-xs'
                                : 'border border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]'
                            }`}
                          >
                            {p}
                          </button>
                        </React.Fragment>
                      );
                    })}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    className="btn-quiet !py-2 !px-3.5 !text-[10.5px]"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </nav>
            )}
          </section>
        </div>
      </main>

      {/* ── Mobile & Tablet Slide-Over Filter Drawer ─────────────── */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <>
            <motion.div
              key="filter-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 z-[100] bg-[#181512]/45 backdrop-blur-xs lg:hidden"
              aria-hidden="true"
            />
            <motion.div
              key="filter-drawer-panel"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              role="dialog"
              aria-modal="true"
              aria-label="Property filters"
              className="fixed top-0 left-0 bottom-0 z-[110] w-[90vw] max-w-[380px] bg-[#FFFFFF] border-r border-[#181512]/12 shadow-2xl flex flex-col lg:hidden"
            >
              <div className="px-5 py-4 border-b border-[#181512]/[0.09] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#9A6B3B]" />
                  <h2 className="font-mono text-[11px] tracking-[0.22em] uppercase text-[#181512] font-semibold">
                    Filters
                  </h2>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#9A6B3B] text-white font-mono text-[10px] font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close filters"
                  className="p-2 rounded-full border border-[#181512]/12 bg-[#FAF7F2] text-[#3D362E] hover:text-[#181512] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-3">
                <PropertyFilterPanel
                  filters={filters}
                  facets={facets}
                  activeCount={activeFilterCount}
                  onPatch={patchFilters}
                  onReset={resetFilters}
                  hideHeader
                />
              </div>

              <div className="p-4 border-t border-[#181512]/[0.09] bg-[#FAF9F7] flex items-center gap-2.5 shrink-0">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="btn-quiet !py-3 !px-4 !text-[10.5px]"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="btn-gold flex-1 justify-center !py-3"
                >
                  <span>Apply Filters</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ── Footer ───────────────────────────────────────────────── */}
      <Footer className="border-t border-[#181512]/[0.08]" />

      {/* ── Saved Portfolio Drawer (lazy chunk) ─────────────────── */}
      <Suspense fallback={null}>
        {savedDrawerMounted && (
          <SavedPortfolioDrawer
            isOpen={isSavedDrawerOpen}
            onClose={() => setIsSavedDrawerOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
};
