import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Compass,
  Filter,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { ConstructionState, ListingCategory } from '../../types/listing';
import { formatBdt } from '../../lib/format';
import {
  BUDGET_PRESETS,
  CatalogFacets,
  FLOOR_TIER_OPTIONS,
  FloorTier,
  ListingKindFilter,
  PropertyFilterState,
  SIZE_PRESETS,
} from '../../lib/listingFilters';

export interface PropertyFilterPanelProps {
  filters: PropertyFilterState;
  facets: CatalogFacets;
  activeCount: number;
  onPatch: (patch: Partial<PropertyFilterState>) => void;
  onReset: () => void;
  hideHeader?: boolean;
}

interface FilterGroupProps {
  title: string;
  active?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const FilterGroup: React.FC<FilterGroupProps> = ({
  title,
  active = false,
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen || active);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  return (
    <div className="border-b border-[#181512]/[0.08] last:border-b-0 py-4 first:pt-2 last:pb-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
      >
        <span className="inline-flex items-center gap-2">
          <span className="font-mono text-[10.5px] tracking-[0.22em] uppercase text-[#24201B] font-semibold group-hover:text-[#9A6B3B] transition-colors">
            {title}
          </span>
          {active && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#9A6B3B]"
              aria-label="Filter active in this section"
            />
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#786F63] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#9A6B3B]' : ''
          }`}
        />
      </button>
      {open && <div className="mt-3.5 space-y-3">{children}</div>}
    </div>
  );
};

function toggleArrayValue<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function bdtToLakhStr(amount: number | null): string {
  if (!amount || amount <= 0) return '';
  const lakhs = Math.round((amount / 1e5) * 100) / 100;
  return String(lakhs);
}

const BED_STEPS = [null, 2, 3, 4, 5] as const;
const BATH_STEPS = [null, 2, 3, 4] as const;
const BALCONY_STEPS = [null, 1, 2, 3] as const;
const INITIAL_AREAS_SHOWN = 8;

export const PropertyFilterPanel: React.FC<PropertyFilterPanelProps> = ({
  filters,
  facets,
  activeCount,
  onPatch,
  onReset,
  hideHeader = false,
}) => {
  const [minLakhText, setMinLakhText] = useState(() => bdtToLakhStr(filters.priceMin));
  const [maxLakhText, setMaxLakhText] = useState(() => bdtToLakhStr(filters.priceMax));
  const [minSqftText, setMinSqftText] = useState(() => (filters.sizeMin ? String(filters.sizeMin) : ''));
  const [maxSqftText, setMaxSqftText] = useState(() => (filters.sizeMax ? String(filters.sizeMax) : ''));
  const [minKathaText, setMinKathaText] = useState(() =>
    filters.minLandKatha ? String(filters.minLandKatha) : ''
  );
  const [showAllAreas, setShowAllAreas] = useState(false);

  useEffect(() => {
    const parsed = parseFloat(minLakhText);
    const localBdt = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 1e5) : null;
    if (localBdt !== filters.priceMin) {
      setMinLakhText(bdtToLakhStr(filters.priceMin));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.priceMin]);

  useEffect(() => {
    const parsed = parseFloat(maxLakhText);
    const localBdt = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 1e5) : null;
    if (localBdt !== filters.priceMax) {
      setMaxLakhText(bdtToLakhStr(filters.priceMax));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.priceMax]);

  useEffect(() => {
    const parsed = parseInt(minSqftText, 10);
    const localSqft = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    if (localSqft !== filters.sizeMin) {
      setMinSqftText(filters.sizeMin ? String(filters.sizeMin) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.sizeMin]);

  useEffect(() => {
    const parsed = parseInt(maxSqftText, 10);
    const localSqft = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    if (localSqft !== filters.sizeMax) {
      setMaxSqftText(filters.sizeMax ? String(filters.sizeMax) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.sizeMax]);

  useEffect(() => {
    const parsed = parseFloat(minKathaText);
    const localKatha = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    if (localKatha !== filters.minLandKatha) {
      setMinKathaText(filters.minLandKatha ? String(filters.minLandKatha) : '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.minLandKatha]);

  const handleLakhChange = (bound: 'priceMin' | 'priceMax', raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (bound === 'priceMin') setMinLakhText(cleaned);
    else setMaxLakhText(cleaned);

    if (!cleaned) {
      onPatch({ [bound]: null });
      return;
    }
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      onPatch({ [bound]: Math.round(parsed * 1e5) });
    }
  };

  const handleSqftChange = (bound: 'sizeMin' | 'sizeMax', raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    if (bound === 'sizeMin') setMinSqftText(cleaned);
    else setMaxSqftText(cleaned);

    if (!cleaned) {
      onPatch({ [bound]: null });
      return;
    }
    const parsed = parseInt(cleaned, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      onPatch({ [bound]: parsed });
    }
  };

  const handleKathaChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    setMinKathaText(cleaned);
    if (!cleaned) {
      onPatch({ minLandKatha: null });
      return;
    }
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      onPatch({ minLandKatha: parsed });
    }
  };

  const initialAreas = facets.areas.slice(0, INITIAL_AREAS_SHOWN);
  const hasHiddenAreaSelected =
    !showAllAreas && filters.areas.some((a) => !initialAreas.some((ia) => ia.value === a));
  const displayedAreas = showAllAreas || hasHiddenAreaSelected ? facets.areas : initialAreas;

  return (
    <div className="flex flex-col">
      {/* Sidebar Header */}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#181512]/[0.10]">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#9A6B3B]" />
            <h2 className="font-mono text-[11px] tracking-[0.24em] uppercase text-[#181512] font-semibold">
              Filters
            </h2>
            {activeCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#9A6B3B] text-white font-mono text-[10px] font-semibold">
                {activeCount}
              </span>
            )}
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#855B30] hover:text-[#181512] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}

      {/* 1. Property Type */}
      <FilterGroup
        title="Property Type"
        active={filters.kind !== 'all' || filters.categories.length > 0}
        defaultOpen
      >
        {/* All / Projects / Single toggle */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4F1EC] border border-[#181512]/[0.06]">
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'project', label: 'Projects' },
              { value: 'single', label: 'Single' },
            ] as { value: ListingKindFilter; label: string }[]
          ).map((opt) => {
            const active = filters.kind === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPatch({ kind: opt.value })}
                className={`py-1.5 px-2 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#181512] shadow-xs ring-1 ring-[#9A6B3B]/35 font-semibold'
                    : 'text-[#5C5346] hover:text-[#181512]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Categories */}
        <div className="flex flex-wrap gap-1.5">
          {facets.categories.map((cat) => {
            const active = filters.categories.includes(cat.value);
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() =>
                  onPatch({
                    categories: toggleArrayValue<ListingCategory>(filters.categories, cat.value),
                  })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[12px] transition-all cursor-pointer ${
                  active
                    ? 'border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E] font-medium'
                    : 'border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]/50'
                }`}
              >
                {active && <Check className="w-3 h-3 text-[#9A6B3B] shrink-0" />}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </FilterGroup>

      {/* 2. Budget */}
      <FilterGroup
        title="Budget (BDT)"
        active={filters.priceMin !== null || filters.priceMax !== null}
        defaultOpen
      >
        <div className="grid grid-cols-2 gap-1.5">
          {BUDGET_PRESETS.map((preset) => {
            const active = filters.priceMin === preset.min && filters.priceMax === preset.max;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onPatch(
                    active
                      ? { priceMin: null, priceMax: null }
                      : { priceMin: preset.min, priceMax: preset.max }
                  )
                }
                className={`px-2.5 py-2 rounded-xl border text-[11.5px] font-stat font-medium transition-all cursor-pointer text-center ${
                  active
                    ? 'border-[#9A6B3B] bg-[#9A6B3B]/12 text-[#5C3D1E]'
                    : 'border-[#181512]/10 bg-[#FAF9F7] text-[#3D362E] hover:border-[#9A6B3B]/45 hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <label className="block">
            <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1">
              Min (Lakh)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={minLakhText}
              onChange={(e) => handleLakhChange('priceMin', e.target.value)}
              placeholder={facets.priceBounds ? bdtToLakhStr(facets.priceBounds.min) : '50'}
              className="lux-input !py-2 !px-3 !text-[13px] font-stat"
            />
          </label>
          <label className="block">
            <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1">
              Max (Lakh)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={maxLakhText}
              onChange={(e) => handleLakhChange('priceMax', e.target.value)}
              placeholder={facets.priceBounds ? bdtToLakhStr(facets.priceBounds.max) : '150'}
              className="lux-input !py-2 !px-3 !text-[13px] font-stat"
            />
          </label>
        </div>

        {(filters.priceMin !== null || filters.priceMax !== null) && (
          <div
            lang="bn"
            className="text-[12px] font-bn text-[#6E4924] bg-[#FAF6EE] border border-[#9A6B3B]/20 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
          >
            <span>
              {filters.priceMin ? formatBdt(filters.priceMin, { bn: true }) : 'যেকোনো'} –{' '}
              {filters.priceMax ? formatBdt(filters.priceMax, { bn: true }) : 'সর্বোচ্চ'}
            </span>
            <button
              type="button"
              onClick={() => onPatch({ priceMin: null, priceMax: null })}
              className="text-[10px] font-mono uppercase tracking-wider text-[#9A6B3B] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </FilterGroup>

      {/* 3. Location (Places of Rajshahi City) */}
      <FilterGroup title="Location (Rajshahi)" active={filters.areas.length > 0} defaultOpen>
        <div className="flex flex-wrap gap-1.5">
          {displayedAreas.map((area) => {
            const active = filters.areas.includes(area.value);
            return (
              <button
                key={area.value}
                type="button"
                onClick={() => onPatch({ areas: toggleArrayValue(filters.areas, area.value) })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[12px] transition-all cursor-pointer ${
                  active
                    ? 'border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E] font-medium'
                    : 'border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]/50'
                }`}
              >
                {active && <Check className="w-3 h-3 text-[#9A6B3B] shrink-0" />}
                <span>{area.label}</span>
              </button>
            );
          })}
        </div>

        {facets.areas.length > INITIAL_AREAS_SHOWN && !hasHiddenAreaSelected && (
          <button
            type="button"
            onClick={() => setShowAllAreas((v) => !v)}
            className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#855B30] hover:text-[#181512] transition-colors cursor-pointer"
          >
            {showAllAreas ? 'Show fewer areas' : `+ More Rajshahi areas (${facets.areas.length - INITIAL_AREAS_SHOWN})`}
          </button>
        )}
      </FilterGroup>

      {/* 4. Status */}
      <FilterGroup title="Status" active={filters.construction.length > 0} defaultOpen>
        <div className="space-y-1.5">
          {facets.construction.map((st) => {
            const active = filters.construction.includes(st.value);
            return (
              <button
                key={st.value}
                type="button"
                onClick={() =>
                  onPatch({
                    construction: toggleArrayValue<ConstructionState>(filters.construction, st.value),
                  })
                }
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-[12.5px] transition-all cursor-pointer ${
                  active
                    ? 'border-[#9A6B3B] bg-[#9A6B3B]/12 text-[#5C3D1E] font-medium'
                    : 'border-[#181512]/[0.09] bg-[#FAF9F7]/70 text-[#3D362E] hover:bg-white hover:border-[#9A6B3B]/40'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                    active
                      ? 'border-[#9A6B3B] bg-[#9A6B3B] text-white'
                      : 'border-[#181512]/25 bg-white'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                </span>
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>
      </FilterGroup>

      {/* 5. Rooms (Bed, Bath, Balcony) */}
      <FilterGroup
        title="Rooms"
        active={
          filters.minBeds !== null ||
          filters.minBaths !== null ||
          filters.minBalconies !== null
        }
        defaultOpen
      >
        <div>
          <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1.5">
            Bedrooms
          </span>
          <div className="grid grid-cols-5 gap-1">
            {BED_STEPS.map((val) => {
              const active = filters.minBeds === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => onPatch({ minBeds: val })}
                  className={`py-2 rounded-lg border text-[12px] font-stat font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-[#9A6B3B] bg-[#9A6B3B] text-white shadow-2xs'
                      : 'border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]/50'
                  }`}
                >
                  {val === null ? 'Any' : `${val}+`}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1.5">
            Bathrooms
          </span>
          <div className="grid grid-cols-4 gap-1">
            {BATH_STEPS.map((val) => {
              const active = filters.minBaths === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => onPatch({ minBaths: val })}
                  className={`py-2 rounded-lg border text-[12px] font-stat font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-[#9A6B3B] bg-[#9A6B3B] text-white shadow-2xs'
                      : 'border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]/50'
                  }`}
                >
                  {val === null ? 'Any' : `${val}+`}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1.5">
            Balconies
          </span>
          <div className="grid grid-cols-4 gap-1">
            {BALCONY_STEPS.map((val) => {
              const active = filters.minBalconies === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => onPatch({ minBalconies: val })}
                  className={`py-2 rounded-lg border text-[12px] font-stat font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-[#9A6B3B] bg-[#9A6B3B] text-white shadow-2xs'
                      : 'border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]/50'
                  }`}
                >
                  {val === null ? 'Any' : `${val}+`}
                </button>
              );
            })}
          </div>
        </div>
      </FilterGroup>

      {/* 6. Floor & Land Area */}
      <FilterGroup
        title="Floor & Land Area"
        active={
          filters.sizeMin !== null ||
          filters.sizeMax !== null ||
          filters.minLandKatha !== null
        }
        defaultOpen={false}
      >
        <div className="grid grid-cols-3 gap-1.5">
          {SIZE_PRESETS.map((preset) => {
            const active = filters.sizeMin === preset.min && filters.sizeMax === preset.max;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onPatch(
                    active
                      ? { sizeMin: null, sizeMax: null }
                      : { sizeMin: preset.min, sizeMax: preset.max }
                  )
                }
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-stat font-medium transition-all cursor-pointer text-center ${
                  active
                    ? 'border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E]'
                    : 'border-[#181512]/10 bg-[#FAF9F7] text-[#3D362E] hover:border-[#9A6B3B]/45'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1">
              Min sq ft
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={minSqftText}
              onChange={(e) => handleSqftChange('sizeMin', e.target.value)}
              placeholder={facets.sizeBounds ? String(facets.sizeBounds.min) : '1000'}
              className="lux-input !py-2 !px-3 !text-[13px] font-stat"
            />
          </label>
          <label className="block">
            <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1">
              Max sq ft
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={maxSqftText}
              onChange={(e) => handleSqftChange('sizeMax', e.target.value)}
              placeholder={facets.sizeBounds ? String(facets.sizeBounds.max) : '2500'}
              className="lux-input !py-2 !px-3 !text-[13px] font-stat"
            />
          </label>
        </div>

        <label className="block pt-0.5">
          <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1">
            Min Land Area (Katha)
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={minKathaText}
            onChange={(e) => handleKathaChange(e.target.value)}
            placeholder="e.g. 5"
            className="lux-input !py-2 !px-3 !text-[13px] font-stat"
          />
        </label>
      </FilterGroup>

      {/* 7. Facing & Floor Level */}
      <FilterGroup
        title="Facing & Floor Level"
        active={filters.facings.length > 0 || filters.floorTier !== 'any'}
        defaultOpen={false}
      >
        <div>
          <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1.5">
            <Compass className="w-3 h-3 text-[#9A6B3B]" />
            <span>Facing</span>
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {facets.facings.map((f) => {
              const active = filters.facings.includes(f.value);
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => onPatch({ facings: toggleArrayValue(filters.facings, f.value) })}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11.5px] text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E] font-medium'
                      : 'border-[#181512]/12 bg-white text-[#3D362E] hover:border-[#9A6B3B]/50'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-1">
          <span className="block text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1.5">
            Floor Level
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {FLOOR_TIER_OPTIONS.map((opt) => {
              const active = filters.floorTier === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onPatch({ floorTier: opt.value as FloorTier })}
                  className={`px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#9A6B3B] bg-[#9A6B3B]/12 text-[#5C3D1E]'
                      : 'border-[#181512]/10 bg-[#FAF9F7] text-[#3D362E] hover:bg-white hover:border-[#9A6B3B]/40'
                  }`}
                >
                  <div className="text-[11.5px] font-medium leading-tight">{opt.label}</div>
                  <div className="text-[10px] text-[#786F63] mt-0.5">{opt.hint}</div>
                </button>
              );
            })}
          </div>
        </div>
      </FilterGroup>

      {/* Bottom Reset Button */}
      {activeCount > 0 && (
        <div className="pt-4">
          <button
            type="button"
            onClick={onReset}
            className="w-full btn-quiet justify-center !py-2.5 !text-[10.5px]"
          >
            <Filter className="w-3.5 h-3.5 text-[#9A6B3B]" />
            <span>Clear All Filters</span>
          </button>
        </div>
      )}
    </div>
  );
};
