import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Crosshair,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Pentagon,
  Route,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import {
  MAP_LIMITS,
  POI_CATEGORIES,
  type BasemapStyleId,
  type GeocodeResult,
  type LatLng,
  type ListingMap,
  type MapFeature,
} from '../../../types/geo';
import { RADIUS_PRESETS_M } from '../../../lib/geo/config';
import { featureDistanceFromCenterM } from '../../../lib/geo/mapModel';
import {
  formatDistance,
  geometryLabel,
  parseCoordinatesInput,
  routeEffectiveMinutes,
  selectRouteLeg,
} from '../../../lib/geo/measure';
import { geocodeAddress } from '../../../lib/geo/provider';
import { BASEMAP_OPTIONS, getCategoryColor } from '../../../lib/geo/style';

interface LayersPanelProps {
  map: ListingMap;
  selectedId: string | null;
  computingRoutes: { done: number; total: number } | null;
  onSelectFeature: (id: string | null) => void;
  onMoveCenter: (center: LatLng) => void;
  onChangeRadius: (radiusM: number, commit?: boolean) => void;
  onChangeBasemap: (basemap: BasemapStyleId) => void;
  onToggleAllowSatellite: (allow: boolean) => void;
  onStartPinMode: () => void;
  onStartFootprintMode: () => void;
  onClearFootprint: () => void;
  onToggleFeatureVisible: (id: string) => void;
  onBulkVisibility: (visible: boolean, kind?: 'poi' | 'annotation') => void;
  onReorderFeature: (id: string, dir: -1 | 1) => void;
  onDeleteFeature: (id: string) => void;
  onBatchComputeRoutes: (onlyStaleOrMissing: boolean) => void;
  onToast: (msg: string, tone?: 'ok' | 'error' | 'info') => void;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  map,
  selectedId,
  computingRoutes,
  onSelectFeature,
  onMoveCenter,
  onChangeRadius,
  onChangeBasemap,
  onToggleAllowSatellite,
  onStartPinMode,
  onStartFootprintMode,
  onClearFootprint,
  onToggleFeatureVisible,
  onBulkVisibility,
  onReorderFeature,
  onDeleteFeature,
  onBatchComputeRoutes,
  onToast,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [geoResults, setGeoResults] = useState<GeocodeResult[]>([]);
  const [listFilter, setListFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [listQuery, setListQuery] = useState('');

  const handleSearchOrPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    if (!raw) return;

    // 1) Check if user pasted a Google Maps URL or raw lat,lng pair
    const parsed = parseCoordinatesInput(raw);
    if (parsed) {
      onMoveCenter(parsed);
      setGeoResults([]);
      onToast(`Property pin set to ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}.`, 'ok');
      return;
    }

    // 2) Geocode address / landmark
    setSearching(true);
    try {
      const hits = await geocodeAddress(raw, map.center);
      setGeoResults(hits);
      if (!hits.length) {
        onToast('No matching address found. Try pasting a Google Maps link or clicking on the map.', 'info');
      }
    } catch {
      onToast('Address search unavailable right now.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const counts = useMemo(() => {
    let visible = 0;
    let hidden = 0;
    let staleOrMissingRoutes = 0;
    for (const f of map.features) {
      if (f.visible) {
        visible++;
        if (f.kind === 'poi') {
          const leg = selectRouteLeg(f);
          if (!leg || leg.provider === 'straight' || leg.stale) staleOrMissingRoutes++;
        }
      } else {
        hidden++;
      }
    }
    return { total: map.features.length, visible, hidden, staleOrMissingRoutes };
  }, [map.features]);

  const filtered = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    return map.features.filter((f) => {
      if (listFilter === 'visible' && !f.visible) return false;
      if (listFilter === 'hidden' && f.visible) return false;
      if (q) {
        const match =
          f.name.toLowerCase().includes(q) ||
          (f.nameBn && f.nameBn.toLowerCase().includes(q)) ||
          (f.category && POI_CATEGORIES[f.category].label.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [map.features, listFilter, listQuery]);

  const pois = filtered.filter((f) => f.kind === 'poi');
  const annotations = filtered.filter((f) => f.kind === 'annotation');

  const renderRow = (f: MapFeature, idx: number, arr: MapFeature[]) => {
    const color = getCategoryColor(f.category, f.style?.color);
    const isSelected = selectedId === f.id;
    const leg = selectRouteLeg(f);
    const dist = leg ? leg.distanceM : featureDistanceFromCenterM(f, map.center);
    const hasStale = f.routes && Object.values(f.routes).some((r) => r?.stale);

    return (
      <li
        key={f.id}
        className={`group flex items-center gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
          isSelected
            ? 'bg-[#9A6B3B]/12 border-[#9A6B3B]/45'
            : f.visible
              ? 'bg-white border-[#181512]/[0.08] hover:border-[#9A6B3B]/35'
              : 'bg-[#F6F2EA]/70 border-dashed border-[#181512]/12 opacity-75 hover:opacity-100'
        }`}
      >
        {/* Enlist / Deselect checkbox */}
        <button
          type="button"
          onClick={() => onToggleFeatureVisible(f.id)}
          title={f.visible ? 'Enlisted (shown to visitors) — click to hide' : 'Hidden draft — click to enlist for visitors'}
          aria-label={f.visible ? `Hide ${f.name || 'item'} from visitors` : `Enlist ${f.name || 'item'} for visitors`}
          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            f.visible
              ? 'bg-[#9A6B3B]/15 text-[#855B30] hover:bg-[#9A6B3B]/25'
              : 'bg-[#181512]/[0.06] text-[#8C8275] hover:text-[#181512]'
          }`}
        >
          {f.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </button>

        {/* Main selectable body */}
        <button
          type="button"
          onClick={() => onSelectFeature(f.id)}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <span className={`text-xs font-medium truncate ${f.name.trim() ? 'text-[#181512]' : 'text-amber-700 italic'}`}>
              {f.name.trim() || 'Unnamed feature'}
            </span>
            {hasStale && (
              <span title="Property pin moved — recalculate route">
                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-[#786F63] flex items-center gap-1.5 truncate">
            <span>{f.category ? POI_CATEGORIES[f.category].label : geometryLabel(f.geometry)}</span>
            <span>·</span>
            <span>{formatDistance(dist)}</span>
            {leg && (
              <>
                <span>·</span>
                <span className="text-[#855B30]">{routeEffectiveMinutes(leg)}m</span>
              </>
            )}
          </div>
        </button>

        {/* Reorder & Delete */}
        <div className="flex items-center gap-0.5 opacity-70 group-hover:opacity-100 shrink-0">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => onReorderFeature(f.id, -1)}
            className="p-1 rounded hover:bg-[#181512]/10 text-[#5C5346] disabled:opacity-25 cursor-pointer"
            title="Move up"
            aria-label="Move up"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={idx === arr.length - 1}
            onClick={() => onReorderFeature(f.id, 1)}
            className="p-1 rounded hover:bg-[#181512]/10 text-[#5C5346] disabled:opacity-25 cursor-pointer"
            title="Move down"
            aria-label="Move down"
          >
            <ArrowDown className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteFeature(f.id)}
            className="p-1 rounded hover:bg-red-500/10 text-[#786F63] hover:text-red-700 cursor-pointer"
            title="Delete"
            aria-label={`Delete ${f.name || 'item'}`}
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="p-3.5 space-y-4">
      {/* 1. Property Pin & Radius Setup */}
      <div className="rounded-xl border border-[#181512]/10 bg-[#FAF6EE]/70 p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#855B30] font-semibold flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" /> Property &amp; Radius
          </span>
          <span className="text-[10px] font-mono text-[#6E6559]">
            {map.center.lat.toFixed(5)}, {map.center.lng.toFixed(5)}
          </span>
        </div>

        {/* Address search / Google Maps link paste */}
        <form onSubmit={handleSearchOrPaste} className="flex gap-1.5">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search address or paste Google Maps link…"
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-[#181512]/15 bg-white focus:outline-none focus:border-[#9A6B3B]"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-2.5 py-1.5 rounded-lg bg-[#181512] text-white text-xs hover:bg-[#2E2822] disabled:opacity-50 cursor-pointer shrink-0"
            title="Search or jump to coordinates"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          </button>
        </form>

        {geoResults.length > 0 && (
          <ul className="rounded-lg border border-[#181512]/12 bg-white divide-y divide-[#181512]/[0.06] max-h-36 overflow-y-auto shadow-sm">
            {geoResults.map((hit, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    onMoveCenter(hit.at);
                    setGeoResults([]);
                    setSearchInput(hit.label);
                  }}
                  className="w-full text-left px-2.5 py-1.5 hover:bg-[#FAF6EE] cursor-pointer"
                >
                  <div className="text-xs font-medium text-[#181512] truncate">{hit.label}</div>
                  {hit.sublabel && <div className="text-[10px] text-[#786F63] truncate">{hit.sublabel}</div>}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={onStartPinMode}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-white border border-[#181512]/15 text-[11px] font-medium text-[#181512] hover:border-[#9A6B3B] cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#9A6B3B]" /> Move Pin
          </button>
          <button
            type="button"
            onClick={onStartFootprintMode}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-white border border-[#181512]/15 text-[11px] font-medium text-[#181512] hover:border-[#9A6B3B] cursor-pointer"
          >
            <Pentagon className="w-3.5 h-3.5 text-[#9A6B3B]" /> {map.footprint ? 'Redraw Plot' : 'Trace Plot'}
          </button>
          {map.footprint && (
            <button
              type="button"
              onClick={onClearFootprint}
              className="px-2 py-1.5 rounded-lg bg-white border border-red-500/25 text-[11px] text-red-700 hover:bg-red-50 cursor-pointer"
              title="Clear property plot outline"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Radius Slider & Presets */}
        <div className="space-y-1.5 pt-1 border-t border-[#181512]/[0.08]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#3D362E]">Surrounding Radius</span>
            <span className="font-mono font-semibold text-[#855B30]">{formatDistance(map.radiusM)}</span>
          </div>
          <input
            type="range"
            min={MAP_LIMITS.MIN_RADIUS_M}
            max={MAP_LIMITS.MAX_RADIUS_M}
            step={50}
            value={map.radiusM}
            onChange={(e) => onChangeRadius(Number(e.target.value), false)}
            onMouseUp={(e) => onChangeRadius(Number((e.target as HTMLInputElement).value), true)}
            onTouchEnd={(e) => onChangeRadius(Number((e.target as HTMLInputElement).value), true)}
            className="w-full accent-[#9A6B3B] cursor-pointer"
            aria-label="Neighborhood radius in meters"
          />
          <div className="flex flex-wrap gap-1">
            {RADIUS_PRESETS_M.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeRadius(preset, true)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                  map.radiusM === preset
                    ? 'bg-[#9A6B3B] border-[#9A6B3B] text-white'
                    : 'bg-white border-[#181512]/12 text-[#5C5346] hover:border-[#9A6B3B]/45'
                }`}
              >
                {formatDistance(preset)}
              </button>
            ))}
          </div>
        </div>

        {/* Basemap Style */}
        <div className="space-y-1.5 pt-1 border-t border-[#181512]/[0.08]">
          <span className="text-[11px] font-medium text-[#3D362E] block">Default Visitor Style</span>
          <div className="grid grid-cols-3 gap-1">
            {BASEMAP_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeBasemap(opt.id)}
                className={`py-1 px-2 rounded-lg text-[10.5px] font-medium border cursor-pointer ${
                  map.view.basemap === opt.id
                    ? 'bg-[#181512] border-[#181512] text-white'
                    : 'bg-white border-[#181512]/12 text-[#4A433B] hover:border-[#9A6B3B]/45'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[11px] text-[#5C5346] pt-0.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={map.view.allowSatelliteToggle !== false}
              onChange={(e) => onToggleAllowSatellite(e.target.checked)}
              className="accent-[#9A6B3B]"
            />
            Let visitors toggle Satellite view
          </label>
        </div>
      </div>

      {/* 2. Batch Routing Action */}
      {counts.visible > 0 && (
        <div className="rounded-xl border border-[#9A6B3B]/25 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#181512] flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5 text-[#9A6B3B]" /> Pathways &amp; Distances
            </span>
            {counts.staleOrMissingRoutes > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800">
                {counts.staleOrMissingRoutes} need route
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={Boolean(computingRoutes)}
            onClick={() => onBatchComputeRoutes(counts.staleOrMissingRoutes > 0)}
            className="w-full py-1.5 px-3 rounded-lg bg-[#9A6B3B] text-white text-xs font-medium hover:bg-[#855B30] disabled:opacity-60 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {computingRoutes ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Computing {computingRoutes.done}/{computingRoutes.total}…
              </>
            ) : (
              <>
                <Route className="w-3.5 h-3.5" />
                {counts.staleOrMissingRoutes > 0
                  ? `Compute ${counts.staleOrMissingRoutes} Missing/Stale Routes`
                  : 'Recompute All Enlisted Routes'}
              </>
            )}
          </button>
        </div>
      )}

      {/* 3. Enlistment & Features List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#5C5346] font-semibold">
            Enlisted &amp; Draft Items
          </span>
          <span className="text-[10.5px] font-mono text-[#855B30]">
            {counts.visible} public · {counts.hidden} hidden
          </span>
        </div>

        {/* Filter Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-[#F6F2EA] p-0.5 rounded-lg border border-[#181512]/[0.08]">
          {(
            [
              ['all', `All (${counts.total})`],
              ['visible', `Enlisted (${counts.visible})`],
              ['hidden', `Hidden (${counts.hidden})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setListFilter(key)}
              className={`py-1 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                listFilter === key ? 'bg-white text-[#181512] shadow-xs' : 'text-[#6E6559] hover:text-[#181512]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search & Bulk Select/Deselect */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#8C8275] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder="Filter items…"
              className="w-full pl-7 pr-2.5 py-1.5 text-xs rounded-lg border border-[#181512]/12 bg-white focus:outline-none focus:border-[#9A6B3B]"
            />
          </div>
          <button
            type="button"
            onClick={() => onBulkVisibility(true)}
            title="Select / enlist all for visitors"
            className="p-1.5 rounded-lg border border-[#181512]/12 bg-white text-[#4A433B] hover:text-[#855B30] hover:border-[#9A6B3B]/45 cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onBulkVisibility(false)}
            title="Deselect / hide all from visitors"
            className="p-1.5 rounded-lg border border-[#181512]/12 bg-white text-[#4A433B] hover:text-[#181512] cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* POIs List */}
        {pois.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#786F63] px-0.5">
              Nearby Locations ({pois.length})
            </div>
            <ul className="space-y-1.5">{pois.map((f, i) => renderRow(f, i, pois))}</ul>
          </div>
        )}

        {/* Annotations List */}
        {annotations.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#786F63] px-0.5">
              Structures &amp; Annotations ({annotations.length})
            </div>
            <ul className="space-y-1.5">{annotations.map((f, i) => renderRow(f, i, annotations))}</ul>
          </div>
        )}

        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#181512]/15 bg-white/70 p-4 text-center text-xs text-[#6E6559]">
            No locations or annotations yet. Use <strong>Discover</strong> to find nearby places, <strong>Add Location</strong>, or <strong>Pick Building</strong> on the toolbar.
          </div>
        )}
      </div>
    </div>
  );
};
