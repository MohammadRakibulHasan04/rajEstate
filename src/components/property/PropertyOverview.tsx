import React, { useMemo } from 'react';
import { Maximize2 } from 'lucide-react';
import { Listing } from '../../types/listing';
import { SpecItem } from '../../lib/significance';
import { listingOverviewVisuals } from '../../lib/media';
import { bnLangAttr } from '../../lib/typography';
import { DetailList, PageSection } from './PageSection';
import { ProjectVideoPlayer } from './ProjectVideoSection';

export interface PropertyOverviewProps {
  listing: Listing;
  details: SpecItem[];
  videoUrl?: string;
  onOpenVisual?: (index: number) => void;
}

/**
 * Property overview ordered as:
 * 1. Overview video (when provided)
 * 2. Bangla narrative description
 * 3. Structured property details
 * 4. Compact, minimal generic visual frames (static images with headings)
 */
export const PropertyOverview: React.FC<PropertyOverviewProps> = ({
  listing,
  details,
  videoUrl,
  onOpenVisual,
}) => {
  const effectiveVideoUrl = (videoUrl ?? listing.media.videoUrl ?? '').trim();
  const summary = listing.summary?.trim() || '';
  const visuals = useMemo(() => listingOverviewVisuals(listing), [listing]);
  const anyCaption = visuals.some((v) => Boolean(v.caption?.trim()));

  if (!effectiveVideoUrl && !summary && !details.length && !visuals.length) return null;

  const gridCols =
    visuals.length === 1
      ? 'grid-cols-1 max-w-md'
      : visuals.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-2 sm:grid-cols-3';

  return (
    <PageSection id="overview" title="একনজরে">
      {/* ── 1. Overview Video ────────────────────────────────────────── */}
      {effectiveVideoUrl && (
        <div id="video" className="scroll-mt-28">
          <ProjectVideoPlayer listing={listing} videoUrl={effectiveVideoUrl} />
        </div>
      )}

      {/* ── 2. Description ───────────────────────────────────────────── */}
      {summary && (
        <p
          lang={bnLangAttr(summary)}
          className={`${effectiveVideoUrl ? 'mt-8 ' : ''}font-bn text-[17.5px] sm:text-[18.5px] leading-[1.85] text-[#2E2822] whitespace-pre-line max-w-3xl`}
        >
          {summary}
        </p>
      )}

      {/* ── 3. Property Details ──────────────────────────────────────── */}
      {details.length > 0 && (
        <div className={effectiveVideoUrl || summary ? 'mt-11' : ''}>
          <h3 lang="bn" className="mono-label pb-2.5 border-b border-[#181512]/[0.12]">প্রপার্টির বিবরণ</h3>
          <DetailList items={details} />
        </div>
      )}

      {/* ── 4. Compact Minimal Visual Frames ─────────────────────────── */}
      {visuals.length > 0 && (
        <div className={effectiveVideoUrl || summary || details.length > 0 ? 'mt-10' : ''}>
          <div className={`grid ${gridCols} gap-3.5 items-stretch`}>
            {visuals.map((item, idx) => {
              const heading = item.title.trim() || `Visual ${idx + 1}`;
              const caption = item.caption?.trim() || '';
              return (
                <button
                  key={item.id || `${item.url}-${idx}`}
                  type="button"
                  id={`overview-visual-${idx + 1}`}
                  onClick={() => onOpenVisual?.(idx)}
                  aria-label={`Inspect ${heading}`}
                  className="group rounded-xl border border-[#181512]/10 hover:border-[#9A6B3B]/45 bg-white overflow-hidden text-left flex flex-col transition-colors cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6B3B]"
                >
                  {/* Minimal Heading Bar */}
                  <div className="px-3 py-2 border-b border-[#181512]/[0.07] bg-[#FAF7F2]/70 flex items-center justify-between gap-2">
                    <span lang={bnLangAttr(heading)} className="property-heading text-[13px] font-medium text-[#181512] group-hover:text-[#855B30] transition-colors truncate">
                      {heading}
                    </span>
                    <Maximize2 className="w-3.5 h-3.5 text-[#8C8275] group-hover:text-[#9A6B3B] transition-colors shrink-0" />
                  </div>

                  {/* Compact Static Image Stage */}
                  <div className="relative aspect-[16/10] w-full bg-[#FAF7F2] p-1.5 flex items-center justify-center overflow-hidden">
                    <img
                      src={item.url}
                      alt={caption || heading}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-contain rounded-lg transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    />
                  </div>

                  {/* Optional Single-Line Aligned Caption */}
                  {anyCaption && (
                    <div className="px-3 py-2 border-t border-[#181512]/[0.06] bg-white min-h-[34px] flex items-center">
                      <span lang={bnLangAttr(caption || heading)} className="text-[11.5px] font-bn text-[#6E6559] truncate">
                        {caption || heading}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </PageSection>
  );
};
