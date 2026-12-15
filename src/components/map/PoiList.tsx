import React from 'react';
import { Bike, Car, ChevronRight, Footprints, Layers, MapPin } from 'lucide-react';
import {
  POI_CATEGORIES,
  type LatLng,
  type PublicMapFeature,
  type TravelMode,
} from '../../types/geo';
import { featureDistanceFromCenterM } from '../../lib/geo/mapModel';
import {
  formatDistance,
  geometryLabel,
  routeEffectiveMinutes,
  selectRouteLeg,
} from '../../lib/geo/measure';
import { getCategoryColor, getCategoryIcon } from '../../lib/geo/style';

interface PoiListProps {
  features: PublicMapFeature[];
  center: LatLng;
  selectedId: string | null;
  hoveredId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

const MODE_ICONS: Record<TravelMode, React.FC<{ className?: string }>> = {
  walk: Footprints,
  cycle: Bike,
  drive: Car,
};

/**
 * Keyboard-accessible location & annotation directory synced 1-to-1
 * with the interactive visitor GIS map.
 */
export const PoiList: React.FC<PoiListProps> = ({
  features,
  center,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
}) => {
  const pois = features.filter((f) => f.kind === 'poi');
  const annotations = features.filter((f) => f.kind === 'annotation');

  if (features.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center px-6 py-8 text-[#6E6559]">
        <MapPin className="w-6 h-6 text-[#9A6B3B]/60 mb-1.5" />
        <p className="text-sm font-medium text-[#181512]">No locations in this category</p>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 space-y-4">
      {pois.length > 0 && (
        <ul
          role="listbox"
          aria-label="Nearby locations"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          {pois.map((item) => {
            const Icon = getCategoryIcon(item.category);
            const color = getCategoryColor(item.category, item.style?.color);
            const leg = selectRouteLeg(item);
            const distM = leg ? leg.distanceM : featureDistanceFromCenterM(item, center);
            const mins = leg ? routeEffectiveMinutes(leg) : null;
            const ModeIcon = leg ? MODE_ICONS[leg.mode] : null;
            const catLabel = item.category ? POI_CATEGORIES[item.category]?.label : 'Location';
            const isSelected = selectedId === item.id;
            const isHovered = hoveredId === item.id;

            return (
              <li key={item.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  onMouseEnter={() => onHover(item.id)}
                  onMouseLeave={() => onHover(null)}
                  className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#9A6B3B]/[0.1] border-[#9A6B3B]/45 shadow-xs'
                      : isHovered
                        ? 'bg-[#FAF6EE] border-[#181512]/14'
                        : 'bg-white border-[#181512]/[0.08] hover:border-[#9A6B3B]/35 hover:bg-[#FAF6EE]/60'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors"
                    style={{
                      backgroundColor: isSelected ? color : `${color}14`,
                      borderColor: isSelected ? color : `${color}2E`,
                      color: isSelected ? '#FFFFFF' : color,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-[#181512] truncate leading-snug">
                      {item.name}
                    </div>
                    {item.nameBn && (
                      <div lang="bn" className="text-[11px] font-bn text-[#6E6559] truncate">
                        {item.nameBn}
                      </div>
                    )}
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[#786F63]">
                      <span>{catLabel}</span>
                      <span>·</span>
                      <span>{formatDistance(distM)}</span>
                    </div>
                  </div>

                  <div className="shrink-0 text-right flex items-center gap-1">
                    {mins !== null && ModeIcon ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#181512] bg-[#FAF6EE] border border-[#181512]/[0.08] px-2 py-0.5 rounded-full">
                        <ModeIcon className="w-3 h-3 text-[#9A6B3B]" />
                        {mins} <span className="text-[10px] font-mono font-normal text-[#786F63]">min</span>
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-[#5C5346]">{formatDistance(distM)}</span>
                    )}
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        isSelected ? 'text-[#9A6B3B] translate-x-0.5' : 'text-[#A0968A]'
                      }`}
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {annotations.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[#181512]/[0.07]">
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-[#786F63]">
            <Layers className="w-3 h-3 text-[#9A6B3B]" />
            Highlighted Structures &amp; Zones ({annotations.length})
          </div>
          <ul
            role="listbox"
            aria-label="Highlighted structures and zones"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {annotations.map((ann) => {
              const color = getCategoryColor(ann.category, ann.style?.color);
              const distM = featureDistanceFromCenterM(ann, center);
              const isSelected = selectedId === ann.id;
              return (
                <li key={ann.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => onSelect(ann.id)}
                    onMouseEnter={() => onHover(ann.id)}
                    onMouseLeave={() => onHover(null)}
                    className={`w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#9A6B3B]/[0.1] border-[#9A6B3B]/45'
                        : 'bg-[#FAF6EE]/50 border-[#181512]/[0.07] hover:border-[#9A6B3B]/35'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${color}25` }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#181512] truncate">{ann.name}</div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#786F63]">
                        {geometryLabel(ann.geometry)} · {formatDistance(distM)}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[#A0968A] shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
