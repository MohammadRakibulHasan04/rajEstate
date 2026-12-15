import React from 'react';
import { Building2, Check, Clock, FileCheck2, ShieldCheck } from 'lucide-react';
import { Listing, ListingSection } from '../../types/listing';
import { getAmenityIconMeta, normalizeAmenities, toBanglaAmenityDetail, toBanglaAmenityLabel } from '../../lib/amenities';
import { customFacts } from '../../lib/significance';
import { formatMonth, monthsUntil } from '../../lib/format';
import { isImageUrl } from '../../lib/media';
import { publicSectionId, SECTION_META } from '../../lib/sections';
import { bnLangAttr } from '../../lib/typography';
import { DetailList, PageSection } from './PageSection';
import { LazyMapSection } from '../map/LazyMapSection';
import { ProjectVideoSection } from './ProjectVideoSection';

interface Props {
  listing: Listing;
  section: ListingSection;
}

/** Renders one admin-configured section of the detail page. */
export const ListingSectionView: React.FC<Props> = ({ listing, section }) => {
  const id = publicSectionId(section);

  switch (section.type) {
    case 'specifications':
      return (
        <PageSection id={id} title={SECTION_META.specifications.label}>
          <DetailList items={customFacts(listing).map((f) => ({ key: f.key, label: f.label, value: f.value }))} />
        </PageSection>
      );

    case 'amenities': {
      const amenities = normalizeAmenities(listing.amenities).filter((a) => a.label.trim());
      return (
        <PageSection id={id} title={SECTION_META.amenities.label} aside={<span lang="bn" className="mono-label">{amenities.length}টি সুবিধা</span>}>
          <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {amenities.map((item, idx) => {
              const { Icon } = getAmenityIconMeta(item.icon, item.label);
              const labelBn = toBanglaAmenityLabel(item.label);
              const detailBn = toBanglaAmenityDetail(item.detail);
              return (
                <li key={`${item.label}-${idx}`} className="flex items-center gap-3.5 rounded-xl border border-[#181512]/[0.09] bg-white p-3.5">
                  <span className="w-10 h-10 rounded-lg bg-[#9A6B3B]/10 border border-[#9A6B3B]/25 text-[#855B30] flex items-center justify-center shrink-0">
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  <span className="min-w-0" lang="bn">
                    <span className="block text-sm font-bn font-medium text-[#181512] truncate">{labelBn}</span>
                    {detailBn ? (
                      <span className="block text-xs font-bn text-[#786F63] truncate mt-0.5">{detailBn}</span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </PageSection>
      );
    }

    case 'location':
      return (
        <PageSection id={id} title={SECTION_META.location.label}>
          <LazyMapSection listing={listing} />
        </PageSection>
      );

    case 'legal': {
      const t = listing.trust;
      const items = [
        { icon: Building2, label: 'Developer', value: t.developer },
        { icon: ShieldCheck, label: 'RAJUK Approval', value: t.rajukApproval },
        { icon: FileCheck2, label: 'Land Title', value: t.landTitle },
      ];
      return (
        <PageSection id={id} title={SECTION_META.legal.label}>
          <div className="grid sm:grid-cols-3 gap-3">
            {items.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-xl border border-[#181512]/[0.09] bg-white p-5">
                <Icon className="w-5 h-5 text-[#9A6B3B]" />
                <div className="mono-label mt-4">{label}</div>
                <div className={`mt-1 text-[15px] ${value?.trim() ? 'text-[#181512] font-medium' : 'text-[#8C8275] italic'}`}>
                  {value?.trim() || 'Available on request'}
                </div>
              </div>
            ))}
          </div>
        </PageSection>
      );
    }

    case 'verification':
      return <VerificationView id={id} listing={listing} />;

    case 'progress':
      return <Progress id={id} listing={listing} />;

    case 'video':
      return <ProjectVideoSection id={id} listing={listing} />;

    case 'custom':
      return (
        <PageSection id={id} title={section.title}>
          <div className={isImageUrl(section.imageUrl) ? 'grid md:grid-cols-2 gap-8 items-start' : ''}>
            {section.body.trim() && (
              <p lang={bnLangAttr(section.body)} className="font-bn text-[17px] sm:text-[18px] leading-[1.85] text-[#2E2822] whitespace-pre-line">
                {section.body}
              </p>
            )}
            {isImageUrl(section.imageUrl) && (
              <img src={section.imageUrl} alt={section.title} loading="lazy" className="w-full rounded-xl border border-[#181512]/10 object-cover" />
            )}
          </div>
        </PageSection>
      );
  }
};

function formatVerificationDate(iso?: string): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

const VerificationView: React.FC<{ id: string; listing: Listing }> = ({ id, listing }) => {
  const items = (listing.verification ?? []).filter((v) => v.label.trim());
  if (!items.length) return null;

  return (
    <PageSection id={id} title={SECTION_META.verification.label}>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {items.map((item, idx) => (
          <li
            key={item.id || `${item.label}-${idx}`}
            className={`flex items-start gap-3.5 rounded-xl border p-4 transition-colors ${
              item.checked
                ? 'border-emerald-700/20 bg-white shadow-[0_8px_24px_-16px_rgba(16,185,129,0.22)]'
                : 'border-[#181512]/[0.09] bg-[#FAF9F7]/75'
            }`}
          >
            <span
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                item.checked
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white border-[#181512]/15 text-[#9A8F80]'
              }`}
              aria-hidden="true"
            >
              {item.checked ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Clock className="w-4 h-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[15px] font-medium leading-snug ${item.checked ? 'text-[#181512]' : 'text-[#5C5346]'}`}>
                  {item.label}
                </span>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-[0.16em] border ${
                    item.checked
                      ? 'border-emerald-700/25 bg-emerald-500/10 text-emerald-800'
                      : 'border-[#181512]/12 bg-[#181512]/[0.04] text-[#786F63]'
                  }`}
                >
                  {item.checked ? 'Verified' : 'Pending'}
                </span>
              </div>
              {item.note && (
                <p className="mt-1 text-xs text-[#6E6559] leading-relaxed">{item.note}</p>
              )}
              {item.date && (
                <p className="mt-1.5 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#8C8275]">
                  {item.checked ? 'Verified' : 'Scheduled'} · {formatVerificationDate(item.date)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </PageSection>
  );
};

const Progress: React.FC<{ id: string; listing: Listing }> = ({ id, listing }) => {
  const milestones = listing.trust.milestones.filter((m) => m.label.trim());
  const done = milestones.filter((m) => m.done).length;
  const months = monthsUntil(listing.core.handover);
  const status =
    listing.construction === 'ready'
      ? 'Completed'
      : months !== null && months > 0
        ? `Handover in ${months} month${months === 1 ? '' : 's'}`
        : `${done} of ${milestones.length} stages complete`;

  return (
    <PageSection id={id} title={SECTION_META.progress.label} aside={<span className="mono-label">{status}</span>}>
      <div className="h-1.5 rounded-full bg-[#181512]/10 overflow-hidden mb-8">
        <div className="h-full bg-gradient-to-r from-[#855B30] to-[#C89B62]" style={{ width: `${milestones.length ? (done / milestones.length) * 100 : 0}%` }} />
      </div>
      <ol className="space-y-4">
        {milestones.map((m, i) => (
          <li key={i} className="flex items-center gap-4">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${
                m.done ? 'bg-[#9A6B3B] border-[#9A6B3B] text-white' : 'bg-white border-[#181512]/20'
              }`}
            >
              {m.done && <Check className="w-3.5 h-3.5" />}
            </span>
            <span className={`flex-1 text-sm ${m.done ? 'text-[#181512] font-medium' : 'text-[#5C5346]'}`}>{m.label}</span>
            <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#786F63]">{formatMonth(m.date)}</span>
          </li>
        ))}
      </ol>
    </PageSection>
  );
};
