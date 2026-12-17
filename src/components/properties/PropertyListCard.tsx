import React, { useMemo } from 'react';
import {
  BadgeCheck,
  Bath,
  BedDouble,
  Building2,
  Fence,
  LandPlot,
  Layers,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { CATEGORY_LABELS, CONSTRUCTION_LABELS, Listing } from '../../types/listing';
import { CatalogItem } from '../../lib/listingFilters';
import { Link } from '../../lib/router';
import { telHref, waHref } from '../../lib/contact';
import { formatNumber } from '../../lib/format';
import { hasCustomName, priceLabel, sizeRange } from '../../lib/significance';
import { bnLangAttr } from '../../lib/typography';
import { OwnerAvatar } from '../owner/OwnerAvatar';

export interface PropertyListCardProps {
  item: CatalogItem;
}

function getHomeCardMetrics(listing: Listing) {
  const c = listing.core;
  const units = listing.units || [];

  let bedsLabel = '— বেডরুম';
  if (typeof c.beds === 'number' && c.beds > 0) {
    bedsLabel = `${c.beds} বেডরুম`;
  } else if (units.length > 0) {
    const vals = Array.from(new Set(units.map((u) => u.beds).filter((v) => v > 0))).sort((a, b) => a - b);
    if (vals.length === 1) bedsLabel = `${vals[0]} বেডরুম`;
    else if (vals.length > 1) bedsLabel = `${vals[0]}–${vals[vals.length - 1]} বেডরুম`;
  }

  let bathsLabel = '— বাথরুম';
  if (typeof c.baths === 'number' && c.baths > 0) {
    bathsLabel = `${c.baths} বাথরুম`;
  } else if (units.length > 0) {
    const vals = Array.from(new Set(units.map((u) => u.baths).filter((v) => v > 0))).sort((a, b) => a - b);
    if (vals.length === 1) bathsLabel = `${vals[0]} বাথরুম`;
    else if (vals.length > 1) bathsLabel = `${vals[0]}–${vals[vals.length - 1]} বাথরুম`;
  }

  let balconyLabel = '— বারান্দা';
  if (typeof c.balconies === 'number' && c.balconies > 0) {
    balconyLabel = `${c.balconies} বারান্দা`;
  } else if (units.length > 0) {
    const vals = Array.from(new Set(units.map((u) => u.balconies).filter((v) => v > 0))).sort((a, b) => a - b);
    if (vals.length === 1) balconyLabel = `${vals[0]} বারান্দা`;
    else if (vals.length > 1) balconyLabel = `${vals[0]}–${vals[vals.length - 1]} বারান্দা`;
  }

  const landLabel = typeof c.landKatha === 'number' && c.landKatha > 0 ? `${c.landKatha} কাঠা জমি` : '— জমি';
  const floorNote = c.floorSummary?.trim();
  const floorsLabel =
    typeof c.totalFloors === 'number' && c.totalFloors > 0
      ? floorNote
        ? `${c.totalFloors} তলা (${floorNote})`
        : `${c.totalFloors} তলা`
      : floorNote || '— তলা';
  const unitsLabel = units.length > 0 ? `${formatNumber(units.length)} ইউনিট` : '— ইউনিট';

  let sqftLabel = '— sqft';
  const range = sizeRange(listing);
  if (range) {
    sqftLabel =
      range.min === range.max
        ? `${formatNumber(range.min)} sqft`
        : `${formatNumber(range.min)}–${formatNumber(range.max)} sqft`;
  } else if (c.landKatha) {
    sqftLabel = `${c.landKatha} katha`;
  }

  return { bedsLabel, bathsLabel, balconyLabel, landLabel, floorsLabel, unitsLabel, sqftLabel };
}

const STATUS_BADGE_CLASS = {
  ready: 'border-emerald-700/25 bg-emerald-50/90 text-emerald-800',
  ongoing: 'border-[#9A6B3B]/30 bg-[#FAF6EE] text-[#6E4924]',
  upcoming: 'border-sky-700/25 bg-sky-50/90 text-sky-900',
} as const;

export const PropertyListCard: React.FC<PropertyListCardProps> = ({ item }) => {
  const { listing, owner, unitStatus } = item;
  const isProject = listing.kind === 'project';
  const detailHref = `/property/${listing.slug}`;

  const priceTitle = useMemo(() => priceLabel(listing), [listing]);
  const propertyTypeLabel = isProject ? 'Project' : CATEGORY_LABELS[listing.category] || 'Property';
  const locationText =
    [listing.location.area, listing.location.city].filter(Boolean).join(', ') ||
    listing.location.address ||
    'Rajshahi, Bangladesh';
  const propertyName = useMemo(() => {
    if (hasCustomName(listing)) return listing.title.trim();
    const shortArea = listing.location.area?.trim() || listing.location.city?.trim();
    return shortArea ? `${propertyTypeLabel} in ${shortArea}` : propertyTypeLabel;
  }, [listing, propertyTypeLabel]);
  const statusLabel = CONSTRUCTION_LABELS[listing.construction];

  const { bedsLabel, bathsLabel, balconyLabel, landLabel, floorsLabel, unitsLabel, sqftLabel } = useMemo(
    () => getHomeCardMetrics(listing),
    [listing]
  );

  const heroUrl = listing.media.hero?.url || listing.media.gallery?.[0]?.url || '';
  const contactPhone = listing.contact.phone?.trim() || owner?.phone?.trim() || '';
  const contactWhatsapp = listing.contact.whatsapp?.trim() || owner?.whatsapp?.trim() || contactPhone;
  const waText = `Hello, I am interested in ${listing.title || propertyTypeLabel} in ${locationText} (${priceTitle}). Please share more details.`;

  return (
    <article
      id={`directory-card-${listing.slug}`}
      className="@container group relative w-full bg-[#FFFFFF] rounded-[22px] p-3 sm:p-3.5 border border-[#181512]/[0.09] shadow-[0_10px_30px_-18px_rgba(24,21,18,0.10)] hover:border-[#9A6B3B]/45 hover:shadow-[0_18px_42px_-18px_rgba(154,107,59,0.20)] transition-all duration-300"
    >
      <div className="grid grid-cols-1 @[580px]:grid-cols-[260px_1fr] @[740px]:grid-cols-[300px_1fr] @[900px]:grid-cols-[336px_1fr] gap-4 sm:gap-5 items-stretch">
        {/* ── LEFT: PHOTO WITH TOP-RIGHT PROPERTY TYPE NOTCH ───────── */}
        <div className="relative w-full aspect-[16/10] @[580px]:aspect-auto @[580px]:min-h-[214px] rounded-[16px] overflow-hidden bg-[#E8E2D7] shrink-0">
          <Link
            to={detailHref}
            aria-label={`${priceTitle}, ${locationText}`}
            className="block w-full h-full @[580px]:absolute @[580px]:inset-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9A6B3B]"
          >
            {heroUrl ? (
              <img
                src={heroUrl}
                alt={`${listing.title || propertyTypeLabel} in ${locationText} (${priceTitle})`}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
              />
            ) : (
              <div className="w-full h-full skeleton" />
            )}
          </Link>

          {/* Top-Right Stepped Cutout Notch for Property Type (matching home card) */}
          <div className="pointer-events-none absolute top-0 right-0 z-10 bg-[#FFFFFF] pl-2.5 pb-2 rounded-bl-[18px]">
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="pointer-events-none absolute top-0 -left-4 w-4 h-4 fill-[#FFFFFF]"
            >
              <path d="M20 0H0C11.0457 0 20 8.9543 20 20V0Z" />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="pointer-events-none absolute -bottom-4 right-0 w-4 h-4 fill-[#FFFFFF]"
            >
              <path d="M20 0H0C11.0457 0 20 8.9543 20 20V0Z" />
            </svg>
            <span className="inline-flex items-center justify-center whitespace-nowrap px-3.5 py-1 rounded-full rounded-tl-md rounded-br-md bg-gradient-to-r from-[#D4822A] to-[#B5691D] text-white font-sans text-[11px] font-semibold tracking-wide shadow-2xs">
              {propertyTypeLabel}
            </span>
          </div>
        </div>

        {/* ── RIGHT: CORE HOME-CARD DETAILS + PHONE & MESSAGE ──────── */}
        <div className="py-1 pr-0.5 sm:pr-1.5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-3.5 min-w-0">
            {/* 1. Status + Property Name + Location | Price + Sqft */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-[0.14em] font-medium ${STATUS_BADGE_CLASS[listing.construction]}`}
                  >
                    {statusLabel}
                  </span>
                  {(unitStatus === 'booked' || unitStatus === 'sold') && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[#181512]/14 bg-[#F8F7F4] text-[10px] font-mono uppercase tracking-[0.14em] text-[#5C5346]">
                      {unitStatus === 'booked' ? 'Booked' : 'Sold'}
                    </span>
                  )}
                </div>

                <h3
                  lang={bnLangAttr(propertyName)}
                  className="font-display font-medium text-[1.32rem] sm:text-[1.45rem] leading-[1.24] text-[#181512] group-hover:text-[#9A6B3B] transition-colors duration-300 truncate"
                >
                  <Link
                    to={detailHref}
                    aria-label={`${propertyName}, ${priceTitle}, ${locationText}`}
                    className="focus:outline-none focus-visible:underline"
                  >
                    {propertyName}
                  </Link>
                </h3>

                <div className="mt-1 flex items-center gap-1.5 text-[13px] text-[#6E6559]">
                  <MapPin className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
                  <span className="truncate">{locationText}</span>
                </div>
              </div>

              <div className="shrink-0 sm:text-right flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-start gap-2 pt-1.5 sm:pt-0.5 border-t sm:border-t-0 border-[#181512]/[0.06]">
                <div
                  lang="bn"
                  className="font-nakkhatra font-normal text-2xl sm:text-[1.6rem] leading-[1.2] text-[#181512] whitespace-nowrap"
                >
                  {priceTitle}
                </div>
                <span className="font-stat text-sm sm:text-[15px] font-semibold text-[#4A433B] tracking-tight whitespace-nowrap">
                  {sqftLabel}
                </span>
              </div>
            </div>

            {/* 2. Core 3 Specs (matching home section card) */}
            <div className="pt-3.5 border-t border-[#181512]/[0.08] flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[#3D362E]">
              {isProject ? (
                <>
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <LandPlot className="w-4 h-4 text-[#181512] shrink-0" />
                    <span lang="bn" className="font-stat text-[13px] font-medium whitespace-nowrap">
                      {landLabel}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 min-w-0" title={floorsLabel}>
                    <Layers className="w-4 h-4 text-[#181512] shrink-0" />
                    <span lang="bn" className="font-stat text-[13px] font-medium whitespace-nowrap">
                      {floorsLabel}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-[#181512] shrink-0" />
                    <span lang="bn" className="font-stat text-[13px] font-medium whitespace-nowrap">
                      {unitsLabel}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <BedDouble className="w-4 h-4 text-[#181512] shrink-0" />
                    <span lang="bn" className="font-stat text-[13px] font-medium whitespace-nowrap">
                      {bedsLabel}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <Bath className="w-4 h-4 text-[#181512] shrink-0" />
                    <span lang="bn" className="font-stat text-[13px] font-medium whitespace-nowrap">
                      {bathsLabel}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <Fence className="w-4 h-4 text-[#181512] shrink-0" />
                    <span lang="bn" className="font-stat text-[13px] font-medium whitespace-nowrap">
                      {balconyLabel}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3. Footer: Owner + Phone, Message & View Details */}
          <div className="pt-3.5 border-t border-[#181512]/[0.08] flex flex-wrap items-center justify-between gap-3">
            {owner ? (
              <Link
                to={`/owner/${owner.slug}`}
                className="group/owner inline-flex items-center gap-2 min-w-0 hover:opacity-90 transition-opacity"
              >
                <OwnerAvatar owner={owner} size="xs" />
                <span
                  lang={bnLangAttr(owner.name)}
                  className="text-xs sm:text-[13px] font-medium text-[#2E2822] group-hover/owner:text-[#9A6B3B] transition-colors truncate"
                >
                  {owner.name}
                </span>
                {owner.verified && (
                  <BadgeCheck className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" aria-label="Verified owner" />
                )}
              </Link>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              {contactPhone && (
                <a
                  href={telHref(contactPhone)}
                  aria-label={`Call about ${listing.title || propertyTypeLabel}`}
                  title={`Call ${contactPhone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#181512]/14 bg-[#FAF9F7] hover:bg-[#FAF6EE] hover:border-[#9A6B3B]/60 text-[#24201B] hover:text-[#9A6B3B] text-xs font-medium transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Call</span>
                </a>
              )}

              {contactWhatsapp ? (
                <a
                  href={waHref(contactWhatsapp, waText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Message about ${listing.title || propertyTypeLabel}`}
                  title="Send message on WhatsApp"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#181512]/14 bg-[#FAF9F7] hover:bg-[#FAF6EE] hover:border-[#9A6B3B]/60 text-[#24201B] hover:text-[#9A6B3B] text-xs font-medium transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Message</span>
                </a>
              ) : (
                <Link
                  to={`${detailHref}#inquiry`}
                  aria-label={`Message about ${listing.title || propertyTypeLabel}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#181512]/14 bg-[#FAF9F7] hover:bg-[#FAF6EE] hover:border-[#9A6B3B]/60 text-[#24201B] hover:text-[#9A6B3B] text-xs font-medium transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Message</span>
                </Link>
              )}

              <Link
                to={detailHref}
                className="inline-flex items-center justify-center px-4 sm:px-5 py-2 rounded-full bg-gradient-to-r from-[#D4822A] to-[#B5691D] hover:from-[#B5691D] hover:to-[#9A6B3B] text-white font-sans text-xs sm:text-[13px] font-semibold tracking-wide transition-colors duration-300"
              >
                View Details
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
