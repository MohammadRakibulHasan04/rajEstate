import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Compass, ExternalLink, X } from 'lucide-react';
import { Listing, Unit, UnitStatus } from '../../types/listing';
import { Owner } from '../../types/owner';
import { withParent } from '../../lib/hierarchy';
import { useOwners } from '../../lib/owners';
import { unitStats } from '../../lib/significance';
import { formatFacings, resolveFacings } from '../../lib/facing';
import { slugify } from '../../lib/format';
import { ListingCard } from './ListingCard';

gsap.registerPlugin(ScrollTrigger);

interface Props {
  listing: Listing;
  onInquireUnit: (u: Unit) => void;
  /** unitId → apartment listing with its own detail page. */
  unitPages?: Record<string, Listing>;
  /** Pre-select a unit by code (e.g. arriving from an apartment page). */
  initialUnitCode?: string;
  /** Optional pre-resolved owners map to avoid redundant lookups. */
  ownersById?: Map<string, Owner>;
}

const STATUS_LABEL: Record<UnitStatus, string> = {
  available: 'Available',
  booked: 'Booked',
  sold: 'Sold',
};

const HORIZONTAL_MIN_STAGE_WIDTH = 620;

function getVerticalStackMetrics(viewportWidth: number) {
  if (viewportWidth < 640) {
    return { baseTop: 74, peekStep: 14, maxPeekLevels: 5, scaleStep: 0.038, yStep: 3 };
  }
  return { baseTop: 88, peekStep: 18, maxPeekLevels: 5, scaleStep: 0.042, yStep: 3.5 };
}

function getHorizontalStackMetrics(stageWidth: number, count: number) {
  const cardW = Math.min(430, Math.max(330, Math.round(stageWidth * 0.6)));
  const maxPeekLevels = Math.min(5, Math.max(1, count - 1));
  const availablePeekRoom = Math.max(56, stageWidth - cardW - 24);
  const peekStepX = Math.min(72, Math.max(26, Math.floor(availablePeekRoom / maxPeekLevels)));
  const gap = Math.min(32, Math.max(18, Math.round(stageWidth * 0.035)));
  return {
    cardW,
    gap,
    peekStepX,
    maxPeekLevels,
    stickyTop: 96,
    leadHold: 180,
    stepScroll: 380,
    tailHold: 120,
    scaleStep: 0.045,
  };
}

/**
 * Builds a ListingCard-compatible single listing representation for a project
 * unit that does not yet have its own dedicated apartment page.
 */
function unitToCardListing(project: Listing, unit: Unit): Listing {
  const unitFacings = resolveFacings(unit);
  const hero =
    project.media.hero?.url
      ? project.media.hero
      : unit.floorPlanUrl
        ? { url: unit.floorPlanUrl, caption: `Unit ${unit.code} floor plan` }
        : project.media.hero;

  return {
    ...project,
    id: `${project.id}-${unit.id}`,
    slug: `${project.slug}-unit-${slugify(unit.code) || unit.id}`,
    kind: 'single',
    category: project.category === 'land' || project.category === 'commercial' ? project.category : 'apartment',
    title: `${project.title} · Unit ${unit.code}`,
    price: {
      amount: Math.max(0, unit.price || 0),
      negotiable: project.price.negotiable,
    },
    core: {
      ...project.core,
      sizeSqft: unit.sizeSqft || undefined,
      beds: unit.beds || undefined,
      baths: unit.baths || undefined,
      balconies: unit.balconies,
      floor: unit.floor || undefined,
      ...(unitFacings.length ? { facings: unitFacings, facing: formatFacings(unitFacings) } : {}),
    },
    units: [],
    media: {
      ...project.media,
      hero,
    },
  };
}

interface ResolvedUnitItem {
  unit: Unit;
  cardListing: Listing;
  page?: Listing;
  owner: Owner | null;
}

/**
 * Multi-unit project inventory:
 * - Full-width floor-by-floor building map on top
 * - On landing, all available units render below in a ScrollTrigger-stacked
 *   Property Listing Card deck matching the Home showcase
 * - Clicking any specific unit on the building map isolates and displays only
 *   that unit's Property Listing Card below (clicking it again or "Show All
 *   Available" returns to the stacked available units deck)
 */
export const UnitStack: React.FC<Props> = ({
  listing,
  onInquireUnit,
  unitPages = {},
  initialUnitCode,
  ownersById: ownersByIdProp,
}) => {
  const { ownersById: fetchedOwnersById } = useOwners();
  const ownersById = ownersByIdProp ?? fetchedOwnersById;

  const units = listing.units;
  const stats = unitStats(listing);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [beds, setBeds] = useState<number | 'all'>('all');

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (!initialUnitCode) return null;
    const match = units.find((u) => u.code.toLowerCase() === initialUnitCode.toLowerCase());
    return match ? match.id : null;
  });

  useEffect(() => {
    if (!initialUnitCode) {
      setSelectedId(null);
      return;
    }
    const match = units.find((u) => u.code.toLowerCase() === initialUnitCode.toLowerCase());
    setSelectedId(match ? match.id : null);
  }, [initialUnitCode, listing.id, units]);

  const floors = useMemo(() => {
    const map = new Map<number, Unit[]>();
    units.forEach((u) => map.set(u.floor, [...(map.get(u.floor) ?? []), u]));
    return Array.from(map.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([floor, list]) => ({ floor, list: list.sort((a, b) => a.code.localeCompare(b.code)) }));
  }, [units]);

  const bedOptions = useMemo(
    () => Array.from(new Set(units.map((u) => u.beds))).sort((a, b) => a - b),
    [units]
  );

  const pageCount = units.filter((u) => unitPages[u.id]).length;
  const matchesMapFilter = (u: Unit) =>
    (!onlyAvailable || u.status === 'available') && (beds === 'all' || u.beds === beds);

  const resolveUnitItem = (unit: Unit): ResolvedUnitItem => {
    const page = unitPages[unit.id];
    const cardListing = page ? withParent(page, listing) : unitToCardListing(listing, unit);
    const owner = cardListing.ownerId ? (ownersById.get(cardListing.ownerId) ?? null) : null;
    return { unit, cardListing, page, owner };
  };

  /** All available units matching the active bedroom filter, ordered bottom-to-top by floor. */
  const availableItems = useMemo<ResolvedUnitItem[]>(() => {
    return [...units]
      .filter((u) => u.status === 'available' && (beds === 'all' || u.beds === beds))
      .sort((a, b) => a.floor - b.floor || a.code.localeCompare(b.code))
      .map(resolveUnitItem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, beds, unitPages, listing, ownersById]);

  const selectedItem = useMemo<ResolvedUnitItem | null>(() => {
    if (!selectedId) return null;
    const found = units.find((u) => u.id === selectedId);
    if (!found) return null;
    return resolveUnitItem(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, units, unitPages, listing, ownersById]);

  const singleViewRef = useRef<HTMLDivElement>(null);

  const handleSelectUnit = (u: Unit) => {
    if (selectedId === u.id) {
      setSelectedId(null);
      return;
    }
    setSelectedId(u.id);
    requestAnimationFrame(() => {
      const el = singleViewRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top > window.innerHeight - 120) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  };

  const handleBedFilter = (nextBeds: number | 'all') => {
    setBeds(nextBeds);
    if (selectedId && nextBeds !== 'all') {
      const current = units.find((u) => u.id === selectedId);
      if (current && current.beds !== nextBeds) {
        setSelectedId(null);
      }
    }
  };

  // Keep downstream ScrollTrigger animations in sync when switching between stack & single unit view.
  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [selectedId, availableItems.length]);

  if (!units.length) return null;

  return (
    <div className="space-y-8">
      {/* ── Filter & Summary Bar ────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <p className="text-sm text-[#4A433B]">
          <span className="font-medium text-[#181512]">{stats.available}</span> of {stats.total} units available. Click any unit in the map to view only that unit.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="units-only-available"
            className="chip"
            data-active={onlyAvailable}
            onClick={() => setOnlyAvailable((v) => !v)}
          >
            Available only
          </button>
          {bedOptions.length > 1 &&
            (['all', ...bedOptions] as const).map((b) => (
              <button
                type="button"
                key={String(b)}
                className="chip"
                data-active={beds === b}
                onClick={() => handleBedFilter(b as number | 'all')}
              >
                {b === 'all' ? 'All sizes' : `${b} bed`}
              </button>
            ))}
        </div>
      </div>

      {/* ── Full-Width Project Building Skeleton Map ────────────── */}
      <div className="panel p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-5 mb-6 text-[10px] font-mono tracking-[0.2em] uppercase text-[#6E6559]">
          {(['available', 'booked', 'sold'] as const).map((s) => (
            <span key={s} className="flex items-center gap-2">
              <span className="unit-cell !min-w-0 !w-4 !h-4 !rounded" data-status={s} />
              {STATUS_LABEL[s]} · {stats[s]}
            </span>
          ))}
          {pageCount > 0 && (
            <span className="flex items-center gap-2">
              <span className="unit-page-dot !static inline-block" aria-hidden="true" />
              Detailed page · {pageCount}
            </span>
          )}
        </div>

        <div className="max-h-[520px] overflow-y-auto pr-2 space-y-2" role="grid" aria-label="Units by floor">
          {floors.map(({ floor, list }) => (
            <div key={floor} className="flex items-center gap-3" role="row">
              <span className="w-12 shrink-0 text-right text-[10px] font-mono tracking-[0.18em] text-[#786F63]">
                L{String(floor).padStart(2, '0')}
              </span>
              <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
                {list.map((u) => (
                  <button
                    type="button"
                    key={u.id}
                    id={`unit-${u.code}`}
                    role="gridcell"
                    className="unit-cell"
                    data-status={u.status}
                    data-selected={u.id === selectedId}
                    data-dim={!matchesMapFilter(u)}
                    onClick={() => handleSelectUnit(u)}
                    aria-pressed={u.id === selectedId}
                    aria-label={`Unit ${u.code}, ${STATUS_LABEL[u.status]}, ${u.sizeSqft} square feet${unitPages[u.id] ? ', has a detailed page' : ''}`}
                  >
                    {u.code}
                    {unitPages[u.id] && <span className="unit-page-dot" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 ml-[60px] h-px bg-gradient-to-r from-[#9A6B3B]/50 to-transparent" />
        <div className="mt-2 ml-[60px] text-[10px] font-mono tracking-[0.24em] uppercase text-[#786F63]">
          Ground · Parking &amp; lobby
        </div>
      </div>

      {/* ── Below Map: Either Single Clicked Unit OR All Available Units Stacked ── */}
      {selectedItem ? (
        <div ref={singleViewRef} id="selected-unit-panel" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="mono-label text-[#9A6B3B]">Selected Unit</span>
              <span className="font-display text-2xl text-[#181512] leading-none">
                Unit {selectedItem.unit.code}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedItem.unit.floorPlanUrl && (
                <a
                  href={selectedItem.unit.floorPlanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-quiet !py-1.5 !px-3 !text-[10px]"
                >
                  Floor Plan <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {selectedItem.page && selectedItem.unit.status !== 'sold' && (
                <button
                  type="button"
                  id="unit-inquire-btn"
                  onClick={() => onInquireUnit(selectedItem.unit)}
                  className="btn-quiet !py-1.5 !px-3.5 !text-[10px]"
                >
                  Enquire {selectedItem.unit.code} <ArrowRight className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                id="units-show-all-btn"
                onClick={() => setSelectedId(null)}
                className="chip !py-1.5 !px-3 !border-[#9A6B3B]/45 !bg-[#9A6B3B]/10 !text-[#5C3D1E]"
              >
                <X className="w-3 h-3" />
                <span>Show All Available ({availableItems.length})</span>
              </button>
            </div>
          </div>

          <div className="max-w-[460px] mx-auto">
            <ListingCard
              listing={selectedItem.cardListing}
              owner={selectedItem.owner}
              badgeLabel={`Unit ${selectedItem.unit.code}`}
              statusBadge={{ label: STATUS_LABEL[selectedItem.unit.status], tone: selectedItem.unit.status }}
              ctaLabel={
                selectedItem.page
                  ? 'View Details'
                  : selectedItem.unit.status === 'sold'
                    ? 'Unit Sold'
                    : `Enquire ${selectedItem.unit.code}`
              }
              onCardAction={selectedItem.page ? undefined : () => onInquireUnit(selectedItem.unit)}
              actionDisabled={!selectedItem.page && selectedItem.unit.status === 'sold'}
              variant="stack"
            />
          </div>
        </div>
      ) : availableItems.length === 0 ? (
        <div className="panel p-12 text-center space-y-3">
          <Compass className="w-8 h-8 text-[#9A6B3B] mx-auto" />
          <h3 className="font-display text-2xl text-[#181512]">No available units matched</h3>
          <p className="text-sm text-[#6E6559] max-w-md mx-auto">
            {beds !== 'all'
              ? 'Try switching the bedroom filter above, or click any unit on the building map to inspect it.'
              : 'All units in this building are currently booked or sold. Click any unit on the map above to view its card.'}
          </p>
        </div>
      ) : (
        <UnitCardsStackDeck items={availableItems} onInquireUnit={onInquireUnit} />
      )}
    </div>
  );
};

/* ── ScrollTrigger-Driven Stacked Available Unit Cards Deck ───────── */

const UnitCardsStackDeck: React.FC<{
  items: ResolvedUnitItem[];
  onInquireUnit: (u: Unit) => void;
}> = ({ items, onInquireUnit }) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const stackContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardInnerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardDimRefs = useRef<(HTMLDivElement | null)[]>([]);

  useLayoutEffect(() => {
    const outerEl = outerRef.current;
    const stackEl = stackContainerRef.current;
    const stageEl = stageRef.current;
    if (!outerEl || !stackEl || !stageEl || items.length === 0) return;

    const count = items.length;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    cardSlotRefs.current = cardSlotRefs.current.slice(0, count);
    cardInnerRefs.current = cardInnerRefs.current.slice(0, count);
    cardDimRefs.current = cardDimRefs.current.slice(0, count);

    let measuredCardH = 480;

    const configureDOMForContainer = () => {
      const vw = window.innerWidth;
      const stageW = outerEl.clientWidth || vw;
      const useHorizontal = count > 1 && vw >= 1024 && stageW >= HORIZONTAL_MIN_STAGE_WIDTH;

      if (useHorizontal) {
        const { cardW, stickyTop, leadHold, stepScroll, tailHold } = getHorizontalStackMetrics(stageW, count);

        let maxH = 0;
        for (let i = 0; i < count; i++) {
          const slot = cardSlotRefs.current[i];
          if (!slot) continue;
          slot.style.width = `${cardW}px`;
          const inner = cardInnerRefs.current[i];
          const h = inner?.offsetHeight || slot.offsetHeight;
          if (h > maxH) maxH = h;
        }
        if (maxH > 200) measuredCardH = maxH;

        const totalRunwayH = measuredCardH + leadHold + (count - 1) * stepScroll + tailHold;

        stackEl.style.height = `${totalRunwayH}px`;
        stackEl.style.maxWidth = '100%';

        stageEl.style.position = 'sticky';
        stageEl.style.top = `${stickyTop}px`;
        stageEl.style.height = `${measuredCardH + 36}px`;
        stageEl.style.width = '100%';
        stageEl.style.overflowX = 'clip';
        stageEl.style.paddingTop = '12px';
        stageEl.style.paddingBottom = '24px';

        for (let i = 0; i < count; i++) {
          const slot = cardSlotRefs.current[i];
          const inner = cardInnerRefs.current[i];
          if (slot) {
            slot.style.position = 'absolute';
            slot.style.top = '12px';
            slot.style.left = '0px';
            slot.style.width = `${cardW}px`;
            slot.style.marginBottom = '0px';
            slot.style.zIndex = String(10 + i);
          }
          if (inner) {
            inner.style.transformOrigin = 'left center';
          }
        }
      } else {
        const { baseTop, peekStep, maxPeekLevels } = getVerticalStackMetrics(vw);

        stackEl.style.height = 'auto';
        stackEl.style.maxWidth = '500px';

        stageEl.style.position = 'static';
        stageEl.style.top = 'auto';
        stageEl.style.height = 'auto';
        stageEl.style.width = '100%';
        stageEl.style.overflowX = 'visible';
        stageEl.style.paddingTop = '0px';
        stageEl.style.paddingBottom = '0px';

        for (let i = 0; i < count; i++) {
          const slot = cardSlotRefs.current[i];
          const inner = cardInnerRefs.current[i];
          if (slot) {
            slot.style.position = count > 1 ? 'sticky' : 'relative';
            slot.style.top = count > 1 ? `${baseTop + Math.min(i, maxPeekLevels) * peekStep}px` : 'auto';
            slot.style.left = 'auto';
            slot.style.width = '100%';
            slot.style.marginBottom = '';
            slot.style.zIndex = String(10 + i);
          }
          if (inner) {
            inner.style.transformOrigin = 'top center';
          }
        }
      }
    };

    configureDOMForContainer();

    const ctx = gsap.context(() => {
      const isTouch = window.innerWidth < 768;
      const dur = isTouch ? 0.16 : 0.24;

      const xTo = cardInnerRefs.current.map((el) =>
        el ? gsap.quickTo(el, 'x', { duration: dur, ease: 'power3.out' }) : null
      );
      const yTo = cardInnerRefs.current.map((el) =>
        el ? gsap.quickTo(el, 'y', { duration: dur, ease: 'power3.out' }) : null
      );
      const scaleTo = cardInnerRefs.current.map((el) =>
        el ? gsap.quickTo(el, 'scale', { duration: dur, ease: 'power3.out' }) : null
      );
      const dimTo = cardDimRefs.current.map((el) =>
        el ? gsap.quickTo(el, 'opacity', { duration: dur, ease: 'power2.out' }) : null
      );

      const updateStack = (instant = false) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const stageW = outerEl.clientWidth || vw;
        const useHorizontal = count > 1 && vw >= 1024 && stageW >= HORIZONTAL_MIN_STAGE_WIDTH;

        if (useHorizontal) {
          const { cardW, gap, peekStepX, maxPeekLevels, stickyTop, leadHold, stepScroll, scaleStep } =
            getHorizontalStackMetrics(stageW, count);

          const stackRect = stackEl.getBoundingClientRect();
          const totalTravel = Math.max(1, (count - 1) * stepScroll);
          const scrolledPastPin = Math.max(0, stickyTop - stackRect.top - leadHold);
          const overallProgress = Math.max(0, Math.min(1, scrolledPastPin / totalTravel));
          const totalT = overallProgress * (count - 1);

          const arrivalProgress = new Array<number>(count).fill(0);
          arrivalProgress[0] = 1;
          for (let k = 1; k < count; k++) {
            const stepLocal = Math.max(0, Math.min(1, totalT - (k - 1)));
            const delayedP = Math.max(0, Math.min(1, (stepLocal - 0.14) / 0.86));
            arrivalProgress[k] = 1 - Math.pow(1 - delayedP, 2.2);
          }

          const initialSpan = Math.min(stageW - 24, 2 * cardW + gap);
          const startBaseX = Math.max(12, (stageW - initialSpan) / 2);
          const finalDeckW = cardW + Math.min(count - 1, maxPeekLevels) * peekStepX;
          const endBaseX = Math.max(12, (stageW - finalDeckW) / 2);
          const baseX = startBaseX + (endBaseX - startBaseX) * overallProgress;
          const slideDistance = Math.max(100, cardW + gap - peekStepX);

          for (let j = 0; j < count; j++) {
            let depth = 0;
            for (let m = j + 1; m < count; m++) {
              depth += arrivalProgress[m];
            }

            const anchorX = baseX + Math.min(j, maxPeekLevels) * peekStepX;
            let unstackedOffset = 0;
            for (let k = 1; k <= j; k++) {
              unstackedOffset += (1 - arrivalProgress[k]) * slideDistance;
            }

            const targetX = reducedMotion ? anchorX : anchorX + unstackedOffset - Math.min(depth, 4) * 3;
            const targetScale = reducedMotion ? 1 : Math.max(0.84, 1 - depth * scaleStep);
            const targetDim = reducedMotion ? 0 : Math.min(0.32, depth * 0.11);

            const inner = cardInnerRefs.current[j];
            const dim = cardDimRefs.current[j];

            if (instant) {
              if (inner) gsap.set(inner, { x: targetX, y: 0, scale: targetScale, force3D: true });
              if (dim) gsap.set(dim, { opacity: targetDim });
            } else {
              xTo[j]?.(targetX);
              yTo[j]?.(0);
              scaleTo[j]?.(targetScale);
              dimTo[j]?.(targetDim);
            }
          }
          return;
        }

        /* Vertical Sticky Stacking (Mobile, Tablet & Narrow Columns) */
        if (reducedMotion || count <= 1) {
          for (let i = 0; i < count; i++) {
            const inner = cardInnerRefs.current[i];
            const dim = cardDimRefs.current[i];
            if (inner) gsap.set(inner, { x: 0, y: 0, scale: 1, force3D: true });
            if (dim) gsap.set(dim, { opacity: 0 });
          }
          return;
        }

        const { baseTop, peekStep, maxPeekLevels, scaleStep, yStep } = getVerticalStackMetrics(vw);
        const arrivalProgress = new Array<number>(count).fill(0);
        const entranceProgress = new Array<number>(count).fill(1);

        for (let j = 0; j < count; j++) {
          const slot = cardSlotRefs.current[j];
          if (!slot) continue;
          const rect = slot.getBoundingClientRect();
          const stickyTop = baseTop + Math.min(j, maxPeekLevels) * peekStep;
          const cardH = Math.max(320, rect.height);
          const travelDist = Math.max(180, cardH * 0.62);

          if (j > 0) {
            const rawP = (stickyTop + travelDist - rect.top) / travelDist;
            const clamped = Math.max(0, Math.min(1, rawP));
            arrivalProgress[j] = 1 - Math.pow(1 - clamped, 2);

            const enterDist = Math.max(180, vh - stickyTop);
            const rawEnter = (vh + 40 - rect.top) / enterDist;
            const clampedEnter = Math.max(0, Math.min(1, rawEnter));
            entranceProgress[j] = 1 - Math.pow(1 - clampedEnter, 2.2);
          }
        }

        for (let i = 0; i < count; i++) {
          let depth = 0;
          for (let j = i + 1; j < count; j++) {
            depth += arrivalProgress[j];
          }

          const enterScale = i === 0 ? 1 : 0.968 + 0.032 * entranceProgress[i];
          const buriedScale = Math.max(0.84, 1 - depth * scaleStep);
          const targetScale = enterScale * buriedScale;
          const targetY = -Math.min(depth, 4.5) * yStep;
          const targetDim = Math.min(0.32, depth * 0.11);

          const inner = cardInnerRefs.current[i];
          const dim = cardDimRefs.current[i];

          if (instant) {
            if (inner) gsap.set(inner, { x: 0, y: targetY, scale: targetScale, force3D: true });
            if (dim) gsap.set(dim, { opacity: targetDim });
          } else {
            xTo[i]?.(0);
            yTo[i]?.(targetY);
            scaleTo[i]?.(targetScale);
            dimTo[i]?.(targetDim);
          }
        }
      };

      updateStack(true);

      const trigger = ScrollTrigger.create({
        trigger: stackEl,
        start: 'top bottom',
        end: 'bottom top',
        invalidateOnRefresh: true,
        onUpdate: () => updateStack(false),
        onRefresh: () => {
          configureDOMForContainer();
          updateStack(true);
        },
      });

      const onResize = () => {
        configureDOMForContainer();
        updateStack(true);
        ScrollTrigger.refresh();
      };
      window.addEventListener('resize', onResize, { passive: true });

      let ro: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        let lastH = measuredCardH;
        let lastW = outerEl.clientWidth;
        ro = new ResizeObserver(() => {
          const nextW = outerEl.clientWidth;
          let maxH = 0;
          for (let i = 0; i < count; i++) {
            const h = cardInnerRefs.current[i]?.offsetHeight ?? 0;
            if (h > maxH) maxH = h;
          }
          if (Math.abs(nextW - lastW) > 4 || (maxH > 200 && Math.abs(maxH - lastH) > 2)) {
            lastW = nextW;
            if (maxH > 200) lastH = maxH;
            configureDOMForContainer();
            updateStack(true);
            ScrollTrigger.refresh();
          }
        });
        ro.observe(outerEl);
        for (let i = 0; i < count; i++) {
          const el = cardInnerRefs.current[i];
          if (el) ro.observe(el);
        }
      }

      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', onResize);
        trigger.kill();
      };
    }, stackEl);

    ScrollTrigger.refresh();
    return () => {
      ctx.revert();
      ScrollTrigger.refresh();
    };
  }, [items]);

  return (
    <div ref={outerRef} id="available-units-stack" className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="mono-label text-[#786F63]">
          Available Units ({items.length})
        </span>
      </div>

      <div ref={stackContainerRef} className="relative mx-auto pt-1 pb-4">
        <div ref={stageRef} className="relative w-full">
          {items.map(({ unit, cardListing, page, owner }, index) => {
            const isLast = index === items.length - 1;
            return (
              <div
                key={unit.id}
                ref={(el) => {
                  cardSlotRefs.current[index] = el;
                }}
                style={{ zIndex: 10 + index }}
                className={`will-change-transform ${isLast ? 'mb-0' : 'mb-24 sm:mb-28 md:mb-36'}`}
              >
                <div
                  ref={(el) => {
                    cardInnerRefs.current[index] = el;
                  }}
                  className="relative will-change-transform"
                >
                  <ListingCard
                    listing={cardListing}
                    owner={owner}
                    badgeLabel={`Unit ${unit.code}`}
                    statusBadge={{ label: STATUS_LABEL[unit.status], tone: unit.status }}
                    ctaLabel={page ? 'View Details' : `Enquire ${unit.code}`}
                    onCardAction={page ? undefined : () => onInquireUnit(unit)}
                    index={index}
                    total={items.length}
                    variant="stack"
                  />
                  {/* Ambient Depth Dimming Overlay matching Home ResidencesShowcase */}
                  <div
                    ref={(el) => {
                      cardDimRefs.current[index] = el;
                    }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-30 rounded-[28px] sm:rounded-[32px] bg-[#181512] opacity-0"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
