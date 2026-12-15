import React, { useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Car,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Footprints,
  Loader2,
  Lock,
  RefreshCw,
  Route,
  Trash2,
  X,
} from 'lucide-react';
import {
  POI_CATEGORY_LIST,
  TRAVEL_MODE_META,
  type LatLng,
  type MapFeature,
  type PoiCategory,
  type TravelMode,
} from '../../../types/geo';
import { featureDistanceFromCenterM } from '../../../lib/geo/mapModel';
import {
  formatDistance,
  geometryLabel,
  routeEffectiveMinutes,
} from '../../../lib/geo/measure';
import { ANNOTATION_COLOR_SWATCHES, getCategoryColor } from '../../../lib/geo/style';

interface InspectorPanelProps {
  feature: MapFeature;
  center: LatLng;
  onUpdate: (patch: Partial<MapFeature>) => void;
  onComputeRoute: (mode: TravelMode) => Promise<void>;
  onComputeAllModes: () => Promise<void>;
  onStartEditRoute: (mode: TravelMode) => void;
  onDeleteRoute: (mode: TravelMode) => void;
  onStartEditGeometry: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const MODE_ICONS: Record<TravelMode, React.FC<{ className?: string }>> = {
  walk: Footprints,
  cycle: Bike,
  drive: Car,
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  feature,
  center,
  onUpdate,
  onComputeRoute,
  onComputeAllModes,
  onStartEditRoute,
  onDeleteRoute,
  onStartEditGeometry,
  onDuplicate,
  onDelete,
  onClose,
}) => {
  const [busyMode, setBusyMode] = useState<TravelMode | 'all' | null>(null);
  const directDist = featureDistanceFromCenterM(feature, center);
  const activeColor = getCategoryColor(feature.category, feature.style?.color);

  const runCompute = async (mode: TravelMode) => {
    setBusyMode(mode);
    try {
      await onComputeRoute(mode);
    } finally {
      setBusyMode(null);
    }
  };

  const runComputeAll = async () => {
    setBusyMode('all');
    try {
      await onComputeAllModes();
    } finally {
      setBusyMode(null);
    }
  };

  const updateRouteOverride = (mode: TravelMode, rawMinutes: string) => {
    const leg = feature.routes?.[mode];
    if (!leg) return;
    const val = rawMinutes.trim() === '' ? undefined : Math.min(180, Math.max(1, Math.round(Number(rawMinutes))));
    const nextLeg = { ...leg };
    if (val === undefined || Number.isNaN(val)) {
      delete nextLeg.minutesOverride;
    } else {
      nextLeg.minutesOverride = val;
    }
    onUpdate({ routes: { ...feature.routes, [mode]: nextLeg } });
  };

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#181512]/[0.09] flex items-center justify-between gap-2 bg-[#FAF6EE]/80">
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#855B30]">
            {feature.kind === 'poi' ? 'Nearby Location' : 'Structure / Annotation'} · {geometryLabel(feature.geometry)}
          </div>
          <div className="text-sm font-semibold text-[#181512] truncate">
            {feature.name.trim() || 'Untitled Feature'}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#786F63] hover:text-[#181512] hover:bg-[#181512]/[0.06] cursor-pointer"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Properties */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Visibility / Enlistment Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={feature.visible}
          onClick={() => onUpdate({ visible: !feature.visible })}
          className={`w-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            feature.visible
              ? 'bg-emerald-500/[0.08] border-emerald-700/25 text-emerald-950'
              : 'bg-[#F6F2EA] border-[#181512]/12 text-[#5C5346]'
          }`}
        >
          <div className="flex items-center gap-2 text-left">
            {feature.visible ? (
              <Eye className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <EyeOff className="w-4 h-4 text-[#786F63] shrink-0" />
            )}
            <div>
              <div className="text-xs font-semibold">
                {feature.visible ? 'Enlisted (Visible to Visitors)' : 'Hidden Draft (Admin Only)'}
              </div>
              <div className="text-[10.5px] opacity-80">
                {feature.visible ? 'Shown on the public property page.' : 'Never sent to visitors.'}
              </div>
            </div>
          </div>
          <span
            className={`relative inline-flex items-center w-9 h-5 rounded-full transition-colors shrink-0 ${
              feature.visible ? 'bg-emerald-600' : 'bg-[#D6CFC2]'
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                feature.visible ? 'translate-x-[18px]' : 'translate-x-[2px]'
              }`}
            />
          </span>
        </button>

        {/* Names */}
        <div className="space-y-2.5">
          <div>
            <label className="block text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5C5346] mb-1">
              Display Name (English) *
            </label>
            <input
              type="text"
              value={feature.name}
              onChange={(e) => onUpdate({ name: e.target.value })}
              placeholder="e.g. RUET Main Gate or Padma Park"
              maxLength={120}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#181512]/15 bg-white focus:outline-none focus:border-[#9A6B3B]"
            />
          </div>

          <div>
            <label className="block text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5C5346] mb-1">
              Bangla Name (Optional · বাংলা)
            </label>
            <input
              type="text"
              lang="bn"
              value={feature.nameBn || ''}
              onChange={(e) => onUpdate({ nameBn: e.target.value || undefined })}
              placeholder="যেমন: রাজশাহী বিশ্ববিদ্যালয় ফটক"
              maxLength={120}
              className="w-full px-3 py-2 text-xs font-bn rounded-xl border border-[#181512]/15 bg-white focus:outline-none focus:border-[#9A6B3B]"
            />
          </div>
        </div>

        {/* Kind (for points) & Category */}
        <div className="grid grid-cols-2 gap-2.5">
          {feature.geometry.type === 'point' && (
            <div>
              <label className="block text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5C5346] mb-1">
                Role
              </label>
              <select
                value={feature.kind}
                onChange={(e) =>
                  onUpdate({
                    kind: e.target.value as 'poi' | 'annotation',
                    category: e.target.value === 'poi' ? feature.category || 'other' : feature.category,
                  })
                }
                className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#181512]/15 bg-white focus:outline-none focus:border-[#9A6B3B]"
              >
                <option value="poi">Nearby Location</option>
                <option value="annotation">Text Label</option>
              </select>
            </div>
          )}

          <div className={feature.geometry.type === 'point' ? '' : 'col-span-2'}>
            <label className="block text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5C5346] mb-1">
              Category
            </label>
            <select
              value={feature.category || 'other'}
              onChange={(e) => onUpdate({ category: e.target.value as PoiCategory })}
              className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#181512]/15 bg-white focus:outline-none focus:border-[#9A6B3B]"
            >
              {POI_CATEGORY_LIST.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Public Description & Admin-only Note */}
        <div className="space-y-2.5">
          <div>
            <label className="block text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5C5346] mb-1">
              Public Note (Shown on Visitor Click)
            </label>
            <textarea
              rows={2}
              value={feature.description || ''}
              onChange={(e) => onUpdate({ description: e.target.value || undefined })}
              placeholder="Short context visible to buyers, e.g. 'Direct 30ft road access'…"
              maxLength={300}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#181512]/15 bg-white focus:outline-none focus:border-[#9A6B3B] resize-none"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#786F63] mb-1">
              <Lock className="w-3 h-3" /> Internal Editor Note (Private)
            </label>
            <textarea
              rows={2}
              value={feature.note || ''}
              onChange={(e) => onUpdate({ note: e.target.value || undefined })}
              placeholder="Verification note, stripped from public snapshot…"
              maxLength={500}
              className="w-full px-3 py-2 text-xs rounded-xl border border-dashed border-[#181512]/18 bg-[#FAF6EE]/60 focus:outline-none focus:border-[#9A6B3B] resize-none"
            />
          </div>
        </div>

        {/* Styling (Color / Opacity / Label) */}
        <div className="rounded-xl border border-[#181512]/10 bg-[#FAF6EE]/50 p-3 space-y-2.5">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#5C5346] block">
            Visual Style
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ANNOTATION_COLOR_SWATCHES.map((sw) => {
              const selected = activeColor.toLowerCase() === sw.value.toLowerCase();
              return (
                <button
                  key={sw.value}
                  type="button"
                  onClick={() => onUpdate({ style: { ...feature.style, color: sw.value } })}
                  title={sw.label}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                    selected ? 'border-[#181512] scale-110' : 'border-white shadow-xs'
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              );
            })}
          </div>

          {feature.kind === 'annotation' && (
            <>
              {(feature.geometry.type === 'polygon' || feature.geometry.type === 'circle') && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#5C5346] w-20">Fill Opacity</span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.65}
                    step={0.05}
                    value={feature.style?.fillOpacity ?? 0.22}
                    onChange={(e) =>
                      onUpdate({ style: { ...feature.style, fillOpacity: Number(e.target.value) } })
                    }
                    className="flex-1 accent-[#9A6B3B]"
                  />
                  <span className="font-mono text-[10.5px] text-[#6E6559] w-8 text-right">
                    {Math.round((feature.style?.fillOpacity ?? 0.22) * 100)}%
                  </span>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-[#4A433B] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={feature.style?.labelAlways === true}
                  onChange={(e) =>
                    onUpdate({ style: { ...feature.style, labelAlways: e.target.checked } })
                  }
                  className="accent-[#9A6B3B]"
                />
                Always show name label on map
              </label>
            </>
          )}
        </div>

        {/* Pathways & Distances */}
        <div className="rounded-xl border border-[#9A6B3B]/25 bg-white p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#855B30] font-semibold flex items-center gap-1">
                <Route className="w-3.5 h-3.5" /> Pathways &amp; Distance
              </span>
              <span className="text-[11px] text-[#6E6559]">
                Direct line: <strong>{formatDistance(directDist)}</strong>
              </span>
            </div>
            <button
              type="button"
              disabled={busyMode !== null}
              onClick={runComputeAll}
              className="px-2.5 py-1 rounded-lg bg-[#9A6B3B] text-white text-[10.5px] font-medium hover:bg-[#855B30] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
            >
              {busyMode === 'all' ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
              Compute All
            </button>
          </div>

          <div className="space-y-2">
            {(['walk', 'cycle', 'drive'] as TravelMode[]).map((mode) => {
              const leg = feature.routes?.[mode];
              const ModeIcon = MODE_ICONS[mode];
              const isPrimary = (feature.primaryMode || 'drive') === mode;
              const isBusy = busyMode === mode || busyMode === 'all';

              return (
                <div
                  key={mode}
                  className={`rounded-xl border p-2.5 space-y-2 ${
                    leg ? 'border-[#181512]/12 bg-[#FAF6EE]/50' : 'border-dashed border-[#181512]/12 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <ModeIcon className="w-3.5 h-3.5 text-[#9A6B3B]" />
                      <span className="text-xs font-medium text-[#181512]">{TRAVEL_MODE_META[mode].label}</span>
                      {leg?.provider === 'manual' && (
                        <span className="text-[9.5px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#9A6B3B]/15 text-[#6E4924]">
                          Edited
                        </span>
                      )}
                      {leg?.stale && (
                        <span className="inline-flex items-center gap-0.5 text-[9.5px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800">
                          <AlertTriangle className="w-2.5 h-2.5" /> Stale
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyMode !== null}
                        onClick={() => runCompute(mode)}
                        className="px-2 py-0.5 rounded-md border border-[#181512]/15 bg-white text-[10.5px] text-[#3D362E] hover:border-[#9A6B3B] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                        title="Compute road pathway automatically"
                      >
                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        {leg ? 'Recalc' : 'Compute'}
                      </button>
                      {leg && (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartEditRoute(mode)}
                            className="p-1 rounded-md border border-[#181512]/15 bg-white text-[#5C5346] hover:text-[#9A6B3B] cursor-pointer"
                            title="Manually adjust pathway vertices on the map"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRoute(mode)}
                            className="p-1 rounded-md border border-[#181512]/15 bg-white text-[#786F63] hover:text-red-700 cursor-pointer"
                            title="Remove this mode"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {leg && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4A433B]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#181512]">{formatDistance(leg.distanceM)}</span>
                        <span>·</span>
                        <span>Auto: {Math.max(1, Math.round(leg.durationS / 60))}m</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <label className="text-[10px] font-mono text-[#786F63]">Override:</label>
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={leg.minutesOverride ?? ''}
                          placeholder={String(routeEffectiveMinutes(leg))}
                          onChange={(e) => updateRouteOverride(mode, e.target.value)}
                          className="w-14 px-1.5 py-0.5 text-xs font-mono rounded border border-[#181512]/15 bg-white text-center"
                          aria-label={`${TRAVEL_MODE_META[mode].label} minutes override`}
                        />
                        <span className="text-[10px] font-mono text-[#786F63]">min</span>
                      </div>

                      <label className="flex items-center gap-1 text-[10.5px] cursor-pointer select-none text-[#5C5346]">
                        <input
                          type="radio"
                          name={`primary-${feature.id}`}
                          checked={isPrimary}
                          onChange={() => onUpdate({ primaryMode: mode })}
                          className="accent-[#9A6B3B]"
                        />
                        Default
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-3 border-t border-[#181512]/[0.09] bg-[#FAF6EE]/60 flex items-center gap-1.5">
        {feature.geometry.type !== 'circle' && (
          <button
            type="button"
            onClick={onStartEditGeometry}
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-white border border-[#181512]/15 text-xs font-medium text-[#181512] hover:border-[#9A6B3B] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#9A6B3B]" />
            Edit Shape
          </button>
        )}
        <button
          type="button"
          onClick={onDuplicate}
          className="p-2 rounded-lg bg-white border border-[#181512]/15 text-[#4A433B] hover:border-[#9A6B3B] cursor-pointer"
          title="Duplicate feature"
          aria-label="Duplicate feature"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="p-2 rounded-lg bg-white border border-red-500/25 text-red-700 hover:bg-red-50 cursor-pointer"
          title="Delete feature"
          aria-label="Delete feature"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
