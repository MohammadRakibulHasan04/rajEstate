import React from 'react';
import { Bike, Car, ExternalLink, Footprints, Navigation, Route, Ruler, X } from 'lucide-react';
import {
  POI_CATEGORIES,
  TRAVEL_MODE_META,
  type LatLng,
  type PublicMapFeature,
  type RouteLeg,
  type TravelMode,
} from '../../types/geo';
import { geometryAnchor } from '../../lib/geo/encoding';
import { featureDistanceFromCenterM } from '../../lib/geo/mapModel';
import {
  buildGoogleMapsDirectionsUrl,
  formatDistance,
  formatDurationMinutes,
  geometryLabel,
  routeEffectiveMinutes,
} from '../../lib/geo/measure';
import { getCategoryColor, getCategoryIcon } from '../../lib/geo/style';

interface RouteCardProps {
  feature: PublicMapFeature;
  center: LatLng;
  activeMode: TravelMode;
  activeLeg: RouteLeg | null;
  onSelectMode: (mode: TravelMode) => void;
  onClose: () => void;
}

const MODE_ICONS: Record<TravelMode, React.FC<{ className?: string }>> = {
  walk: Footprints,
  cycle: Bike,
  drive: Car,
};

/**
 * Floating information card shown when a visitor selects an enlisted location
 * or visible structure annotation on the GIS map.
 * Displays name (EN/BN), category, pathway distance, travel duration, mode
 * switcher, straight-line distance, and external Google Maps navigation link.
 */
export const RouteCard: React.FC<RouteCardProps> = ({
  feature,
  center,
  activeMode,
  activeLeg,
  onSelectMode,
  onClose,
}) => {
  const Icon = getCategoryIcon(feature.category);
  const accent = getCategoryColor(feature.category, feature.style?.color);
  const catMeta = feature.category ? POI_CATEGORIES[feature.category] : null;
  const anchor = geometryAnchor(feature.geometry);
  const directDistanceM = featureDistanceFromCenterM(feature, center);

  const availableModes = (['walk', 'cycle', 'drive'] as TravelMode[]).filter(
    (m) => Boolean(feature.routes?.[m])
  );
  const directionsUrl = anchor ? buildGoogleMapsDirectionsUrl(center, anchor, activeMode) : null;

  return (
    <div
      className="bg-white/96 backdrop-blur-md border border-[#181512]/14 rounded-2xl shadow-[0_18px_44px_-18px_rgba(24,21,18,0.34)] p-4 text-[#181512] max-w-sm w-full"
      role="region"
      aria-label={`Location details for ${feature.name}`}
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <span
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: `${accent}16`,
            borderColor: `${accent}35`,
            color: accent,
          }}
        >
          <Icon className="w-4 h-4" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="text-[10px] font-mono uppercase tracking-[0.16em] px-2 py-0.5 rounded-full"
              style={{ backgroundColor: `${accent}14`, color: accent }}
            >
              {catMeta ? catMeta.label : feature.kind === 'annotation' ? geometryLabel(feature.geometry) : 'Location'}
            </span>
          </div>
          <h4 className="mt-1 text-[15px] font-semibold text-[#181512] leading-snug break-words">
            {feature.name}
          </h4>
          {feature.nameBn && (
            <p lang="bn" className="text-xs font-bn text-[#5C5346] leading-snug mt-0.5">
              {feature.nameBn}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#786F63] hover:text-[#181512] hover:bg-[#181512]/[0.06] transition-colors shrink-0 cursor-pointer"
          aria-label="Close location details"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher */}
      {availableModes.length > 1 && (
        <div className="mt-3 flex items-center gap-1.5 bg-[#F6F2EA] p-1 rounded-xl border border-[#181512]/[0.07]">
          {availableModes.map((mode) => {
            const ModeIcon = MODE_ICONS[mode];
            const leg = feature.routes![mode]!;
            const isActive = mode === activeMode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onSelectMode(mode)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#181512] shadow-xs border border-[#9A6B3B]/30'
                    : 'text-[#5C5346] hover:text-[#181512]'
                }`}
              >
                <ModeIcon className={`w-3.5 h-3.5 ${isActive ? 'text-[#9A6B3B]' : 'text-[#786F63]'}`} />
                <span>{TRAVEL_MODE_META[mode].shortLabel}</span>
                <span className="font-mono text-[10px] text-[#786F63]">
                  {routeEffectiveMinutes(leg)}m
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Pathway & Distance Metrics */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {activeLeg ? (
          <>
            <div className="rounded-xl bg-[#FAF6EE] border border-[#9A6B3B]/20 px-3 py-2.5">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63]">
                <Route className="w-3 h-3 text-[#9A6B3B]" />
                Pathway
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#181512]">
                {formatDistance(activeLeg.distanceM)}
              </div>
              <div className="text-[10.5px] text-[#6E6559]">
                {formatDistance(directDistanceM)} direct
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF6EE] border border-[#9A6B3B]/20 px-3 py-2.5">
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63]">
                {React.createElement(MODE_ICONS[activeLeg.mode], { className: 'w-3 h-3 text-[#9A6B3B]' })}
                {TRAVEL_MODE_META[activeLeg.mode].label}
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#181512]">
                {formatDurationMinutes(routeEffectiveMinutes(activeLeg))}
              </div>
              <div className="text-[10.5px] text-[#6E6559]" lang="bn">
                {TRAVEL_MODE_META[activeLeg.mode].labelBn}
              </div>
            </div>
          </>
        ) : (
          <div className="col-span-2 rounded-xl bg-[#FAF6EE] border border-[#9A6B3B]/20 px-3 py-2.5 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#786F63]">
                <Ruler className="w-3 h-3 text-[#9A6B3B]" />
                Distance from Property
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#181512]">
                {formatDistance(directDistanceM)}
              </div>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#786F63] bg-white px-2 py-1 rounded-md border border-[#181512]/10">
              Direct line
            </span>
          </div>
        )}
      </div>

      {/* Optional description */}
      {feature.description && (
        <p className="mt-2.5 text-xs text-[#4A433B] leading-relaxed">
          {feature.description}
        </p>
      )}

      {/* Navigation link */}
      {directionsUrl && (
        <div className="mt-3 pt-2.5 border-t border-[#181512]/[0.08] flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-[#786F63] flex items-center gap-1">
            <Navigation className="w-3 h-3 text-[#9A6B3B]" />
            Curated pathway shown on map
          </span>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-[0.14em] text-[#855B30] hover:text-[#593A1C] font-medium transition-colors"
          >
            Directions <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
};
