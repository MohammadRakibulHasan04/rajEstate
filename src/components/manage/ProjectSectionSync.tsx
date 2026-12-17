import React from 'react';
import {
  ArrowUpRight,
  Building2,
  Car,
  Check,
  Clock,
  Copy,
  FileCheck2,
  Footprints,
  Link2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Unlink2,
} from 'lucide-react';
import { Listing, NEARBY_LABELS, SyncableSectionType } from '../../types/listing';
import { getAmenityIconMeta, normalizeAmenities, toBanglaAmenityDetail, toBanglaAmenityLabel } from '../../lib/amenities';
import { formatMonth } from '../../lib/format';
import { isSafeHttpUrl } from '../../lib/media';
import { parseGoogleMapInput, summarizeParsedPoint } from '../../lib/legacyMapEmbed';
import { hasOwnSyncableSectionContent } from '../../lib/sections';
import { displayTitle } from '../../lib/significance';
import { Link } from '../../lib/router';

/**
 * Header switch button allowing a single property linked to a multi-unit project
 * to toggle live project sync ON or OFF for a syncable section.
 */
export const ProjectSyncToggle: React.FC<{
  sectionType: SyncableSectionType;
  synced: boolean;
  projectTitle: string;
  onToggle: (next: boolean) => void;
}> = ({ sectionType, synced, projectTitle, onToggle }) => (
  <button
    type="button"
    id={`section-sync-${sectionType}`}
    role="switch"
    aria-checked={synced}
    onClick={() => onToggle(!synced)}
    title={
      synced
        ? `Synced with "${projectTitle}". Click to turn off and edit independently.`
        : `Not synced. Click to sync this section with "${projectTitle}".`
    }
    className={`inline-flex items-center gap-2.5 pl-3 pr-2 py-1.5 rounded-full border text-[11px] font-mono tracking-wide transition-all cursor-pointer select-none ${
      synced
        ? 'border-[#9A6B3B]/45 bg-[#9A6B3B]/12 text-[#5C3D1E] hover:bg-[#9A6B3B]/18'
        : 'border-[#181512]/15 bg-[#F6F2EA]/75 text-[#5C5346] hover:border-[#9A6B3B]/45 hover:text-[#181512]'
    }`}
  >
    {synced ? (
      <Link2 className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" aria-hidden="true" />
    ) : (
      <Unlink2 className="w-3.5 h-3.5 text-[#786F63] shrink-0" aria-hidden="true" />
    )}
    <span className="whitespace-nowrap font-medium">
      {synced ? 'Synced with Project' : 'Sync with Project'}
    </span>
    <span
      className={`relative inline-flex items-center w-8 h-[18px] rounded-full border transition-colors shrink-0 ${
        synced ? 'bg-[#9A6B3B] border-[#9A6B3B]' : 'bg-[#E5DEC9] border-[#181512]/15'
      }`}
      aria-hidden="true"
    >
      <span
        className={`w-3.5 h-3.5 rounded-full bg-[#FCFBF8] shadow-xs transition-transform ${
          synced ? 'translate-x-[15px]' : 'translate-x-[1px]'
        }`}
      />
    </span>
  </button>
);

/**
 * Quiet status strip shown when a linked single property has project sync turned OFF
 * for a section, clarifying that values are independent and optionally letting the
 * editor copy the project's current values as a starting point.
 */
export const UnsyncedSectionBar: React.FC<{
  sectionType: SyncableSectionType;
  parentProject: Listing;
  onCopyFromProject: () => void;
  onBeforeNavigate?: (e: React.MouseEvent) => void;
}> = ({ sectionType, parentProject, onCopyFromProject, onBeforeNavigate }) => {
  const parentHasData = hasOwnSyncableSectionContent(parentProject, sectionType);
  const projectLabel = displayTitle(parentProject) || parentProject.title;
  return (
    <div className="rounded-xl border border-[#181512]/10 bg-[#F6F2EA]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C5346]">
      <span>
        Sync is off — editing custom values for this property only (not synced with <strong>{projectLabel}</strong>).
      </span>
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        {!parentHasData && (
          <Link
            to={`/manage/edit/${parentProject.id}`}
            onClick={onBeforeNavigate}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-[#786F63] hover:text-[#684724] underline underline-offset-4"
            title={`No data saved for this section in ${projectLabel} yet — click to edit the project`}
          >
            Empty in project <ArrowUpRight className="w-3 h-3" />
          </Link>
        )}
        <button
          type="button"
          aria-disabled={!parentHasData}
          onClick={onCopyFromProject}
          className={`inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider shrink-0 transition-colors ${
            parentHasData
              ? 'text-[#9A6B3B] hover:text-[#684724] cursor-pointer'
              : 'text-[#8C8275] hover:text-[#5C5346] cursor-pointer'
          }`}
          title={
            parentHasData
              ? `Copy current values from ${projectLabel} into this property so you can customize them`
              : `${projectLabel} has no data in this section yet`
          }
        >
          <Copy className="w-3 h-3" /> Copy from project
        </button>
      </div>
    </div>
  );
};

/**
 * Read-only live preview shown inside a section body when Sync with Project is ON.
 */
export const SyncedSectionPreview: React.FC<{
  sectionType: SyncableSectionType;
  parentProject: Listing;
  onTurnOff: () => void;
  onCopyAndCustomize?: () => void;
  onBeforeNavigate?: (e: React.MouseEvent) => void;
}> = ({ sectionType, parentProject, onTurnOff, onCopyAndCustomize, onBeforeNavigate }) => {
  const parentHasData = hasOwnSyncableSectionContent(parentProject, sectionType);
  const projectLabel = displayTitle(parentProject) || parentProject.title;
  return (
    <div className="rounded-2xl border border-[#9A6B3B]/30 bg-[#FAF6EE]/75 p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#9A6B3B]/15">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#9A6B3B]/12 border border-[#9A6B3B]/25 text-[#9A6B3B] flex items-center justify-center shrink-0 mt-0.5">
            <RefreshCw className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-[#181512]">
                Synced with {projectLabel}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-600/10 border border-emerald-700/25 text-[9.5px] font-mono uppercase tracking-wider text-emerald-800">
                Live Sync ON
              </span>
            </div>
            <p className="text-xs text-[#5C5346] mt-0.5 leading-relaxed">
              This section mirrors the linked multi-unit project automatically. Turn off sync to edit independently for this property.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={`/manage/edit/${parentProject.id}`}
            onClick={onBeforeNavigate}
            className="btn-quiet !py-1.5 !px-3 !text-[10.5px]"
          >
            Edit in Project <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          {parentHasData && onCopyAndCustomize && (
            <button
              type="button"
              onClick={onCopyAndCustomize}
              className="btn-quiet !py-1.5 !px-3 !text-[10.5px]"
              title={`Copy current values from ${projectLabel} and turn sync off to customize`}
            >
              <Copy className="w-3 h-3" /> Copy &amp; Customize
            </button>
          )}
          <button
            type="button"
            onClick={onTurnOff}
            className="btn-quiet !py-1.5 !px-3 !text-[10.5px]"
          >
            {parentHasData && onCopyAndCustomize ? 'Turn Off Sync' : 'Turn Off & Customize'}
          </button>
        </div>
      </div>

      <SectionPreviewBody sectionType={sectionType} parentProject={parentProject} />
    </div>
  );
};

const SectionPreviewBody: React.FC<{
  sectionType: SyncableSectionType;
  parentProject: Listing;
}> = ({ sectionType, parentProject }) => {
  switch (sectionType) {
    case 'amenities': {
      const items = normalizeAmenities(parentProject.amenities).filter((a) => a.label.trim());
      if (!items.length) {
        return (
          <EmptyProjectNote
            what="amenities"
            projectTitle={parentProject.title}
          />
        );
      }
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="mono-label !text-[9.5px] text-[#6E6559]">Synced Amenities</span>
            <span lang="bn" className="text-[11px] font-mono text-[#9A6B3B] font-medium">
              {items.length}টি সুবিধা
            </span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {items.map((item, idx) => {
              const { Icon } = getAmenityIconMeta(item.icon, item.label);
              const labelBn = toBanglaAmenityLabel(item.label);
              const detailBn = toBanglaAmenityDetail(item.detail);
              return (
                <li
                  key={`${item.label}-${idx}`}
                  className="flex items-center gap-3 rounded-xl border border-[#181512]/[0.08] bg-white/90 px-3 py-2.5"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#9A6B3B]/10 border border-[#9A6B3B]/20 text-[#855B30] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0" lang="bn">
                    <span className="block text-xs font-bn font-medium text-[#181512] truncate">{labelBn}</span>
                    {detailBn && (
                      <span className="block text-[11px] font-bn text-[#786F63] truncate">{detailBn}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }

    case 'location': {
      const places = parentProject.nearby.filter((p) => p.name.trim());
      const hasMap = isSafeHttpUrl(parentProject.location.mapEmbedUrl);
      const hasRouteFrom = Boolean(parentProject.location.mapFrom?.trim());
      const hasRouteTo = Boolean(parentProject.location.mapTo?.trim());
      const hasGisPin = Boolean(
        parentProject.location.geo &&
          Number.isFinite(parentProject.location.geo.lat) &&
          Number.isFinite(parentProject.location.geo.lng)
      );
      if (!places.length && !hasMap && !hasRouteFrom && !hasRouteTo && !hasGisPin) {
        return (
          <EmptyProjectNote
            what="map or nearby places"
            projectTitle={parentProject.title}
          />
        );
      }
      const fromSummary = summarizeParsedPoint(parseGoogleMapInput(parentProject.location.mapFrom));
      const toSummary = summarizeParsedPoint(parseGoogleMapInput(parentProject.location.mapTo));
      return (
        <div className="space-y-4">
          {hasGisPin && parentProject.location.geo && (
            <div className="rounded-xl border border-emerald-700/20 bg-emerald-500/[0.06] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <span className="mono-label !text-[9.5px] block text-emerald-800">Interactive GIS Map Synced</span>
                  <span className="block text-xs font-mono text-[#3D362E] truncate mt-0.5">
                    Pin: {parentProject.location.geo.lat.toFixed(5)}, {parentProject.location.geo.lng.toFixed(5)}
                  </span>
                </div>
              </div>
              <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            </div>
          )}
          {(hasRouteFrom || hasRouteTo) && (
            <div className="rounded-xl border border-[#181512]/[0.08] bg-white/90 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-[#9A6B3B] shrink-0" />
                <div className="min-w-0">
                  <span className="mono-label !text-[9.5px] block">Legacy Route Embed (From → To)</span>
                  <span className="block text-xs text-[#3D362E] truncate mt-0.5">
                    From: {fromSummary || parentProject.location.mapFrom || 'Not set'}
                    {hasRouteTo ? ` → To: ${toSummary || parentProject.location.mapTo}` : ''}
                  </span>
                </div>
              </div>
              <Lock className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" aria-hidden="true" />
            </div>
          )}
          <div className="rounded-xl border border-[#181512]/[0.08] bg-white/90 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <MapPin className="w-4 h-4 text-[#9A6B3B] shrink-0" />
              <div className="min-w-0">
                <span className="mono-label !text-[9.5px] block">Google Maps Embed</span>
                <span className={`block text-xs truncate mt-0.5 ${hasMap ? 'text-[#3D362E]' : 'text-[#8C8275] italic'}`}>
                  {hasMap ? parentProject.location.mapEmbedUrl : 'Not set in project'}
                </span>
              </div>
            </div>
            <Lock className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" aria-hidden="true" />
          </div>

          {places.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="mono-label !text-[9.5px] text-[#6E6559]">Synced Nearby Places</span>
                <span className="text-[11px] font-mono text-[#9A6B3B] font-medium">
                  {places.length} {places.length === 1 ? 'place' : 'places'}
                </span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {places.map((place, idx) => (
                  <li
                    key={`${place.name}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#181512]/[0.08] bg-white/90 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#181512] truncate">{place.name}</span>
                      <span className="block text-[10px] font-mono uppercase tracking-wider text-[#786F63]">
                        {NEARBY_LABELS[place.type]}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-mono text-[#4A433B] shrink-0">
                      {place.mode === 'walk' ? (
                        <Footprints className="w-3.5 h-3.5 text-[#786F63]" />
                      ) : (
                        <Car className="w-3.5 h-3.5 text-[#786F63]" />
                      )}
                      {place.minutes} min
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-[#6E6559] italic">No nearby places added in {parentProject.title} yet.</p>
          )}
        </div>
      );
    }

    case 'legal': {
      const t = parentProject.trust;
      const fields = [
        { icon: Building2, label: 'Developer', value: t.developer },
        { icon: ShieldCheck, label: 'RAJUK Approval No.', value: t.rajukApproval },
        { icon: FileCheck2, label: 'Land Title', value: t.landTitle },
      ];
      return (
        <div className="grid sm:grid-cols-3 gap-4">
          {fields.map(({ icon: Icon, label, value }) => (
            <div
              key={label}
              className="rounded-xl border border-[#181512]/[0.08] bg-white/90 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 mono-label !text-[9.5px]">
                  <Icon className="w-3.5 h-3.5 text-[#9A6B3B]" />
                  {label}
                </span>
                <Lock className="w-3 h-3 text-[#9A6B3B]/80 shrink-0" aria-hidden="true" />
              </div>
              <div className={`text-sm break-words ${value?.trim() ? 'text-[#181512] font-medium' : 'text-[#8C8275] italic'}`}>
                {value?.trim() || 'Not set in project'}
              </div>
            </div>
          ))}
        </div>
      );
    }

    case 'verification': {
      const items = (parentProject.verification ?? []).filter((v) => v.label.trim());
      if (!items.length) {
        return (
          <EmptyProjectNote
            what="verification checks"
            projectTitle={parentProject.title}
          />
        );
      }
      const verifiedCount = items.filter((v) => v.checked).length;
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="mono-label !text-[9.5px] text-[#6E6559]">Synced Verification Checks</span>
            <span className="text-[11px] font-mono text-emerald-800 font-medium">
              {verifiedCount} of {items.length} verified
            </span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {items.map((item, idx) => (
              <li
                key={item.id || `${item.label}-${idx}`}
                className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 ${
                  item.checked
                    ? 'border-emerald-700/20 bg-white/95'
                    : 'border-[#181512]/[0.08] bg-white/75'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                    item.checked
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-[#181512]/15 text-[#9A8F80]'
                  }`}
                  aria-hidden="true"
                >
                  {item.checked ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : <Clock className="w-3.5 h-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium leading-snug ${item.checked ? 'text-[#181512]' : 'text-[#5C5346]'}`}>
                      {item.label}
                    </span>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-mono uppercase tracking-[0.14em] border ${
                        item.checked
                          ? 'border-emerald-700/25 bg-emerald-500/10 text-emerald-800'
                          : 'border-[#181512]/12 bg-[#181512]/[0.04] text-[#786F63]'
                      }`}
                    >
                      {item.checked ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  {item.note && <p className="mt-1 text-[11px] text-[#6E6559] leading-relaxed">{item.note}</p>}
                  {item.date && (
                    <p className="mt-1 text-[10px] font-mono uppercase tracking-[0.12em] text-[#8C8275]">
                      {item.checked ? 'Verified' : 'Scheduled'} · {formatVerificationDate(item.date)}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    case 'progress': {
      const milestones = parentProject.trust.milestones.filter((m) => m.label.trim());
      if (!milestones.length) {
        return (
          <EmptyProjectNote
            what="construction milestones"
            projectTitle={parentProject.title}
          />
        );
      }
      const doneCount = milestones.filter((m) => m.done).length;
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="mono-label !text-[9.5px] text-[#6E6559]">Synced Construction Milestones</span>
            <span className="text-[11px] font-mono text-[#9A6B3B] font-medium">
              {doneCount} of {milestones.length} completed
            </span>
          </div>
          <ol className="space-y-2">
            {milestones.map((m, idx) => (
              <li
                key={`${m.label}-${idx}`}
                className="flex items-center gap-3 rounded-xl border border-[#181512]/[0.08] bg-white/90 px-3.5 py-2.5"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${
                    m.done
                      ? 'bg-[#9A6B3B] border-[#9A6B3B] text-white'
                      : 'bg-white border-[#181512]/20 text-[#9A8F80]'
                  }`}
                >
                  {m.done ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3 h-3" />}
                </span>
                <span className={`flex-1 text-xs ${m.done ? 'text-[#181512] font-medium' : 'text-[#5C5346]'}`}>
                  {m.label}
                </span>
                {m.date && (
                  <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#786F63] shrink-0">
                    {formatMonth(m.date)}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      );
    }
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

const EmptyProjectNote: React.FC<{ what: string; projectTitle: string }> = ({ what, projectTitle }) => (
  <p className="rounded-xl border border-dashed border-[#9A6B3B]/30 bg-white/70 px-4 py-4 text-xs text-[#6E6559]">
    No {what} added in <strong>{projectTitle}</strong> yet. Add them on the project page to display them here automatically, or turn off sync to enter custom values for this property.
  </p>
);
