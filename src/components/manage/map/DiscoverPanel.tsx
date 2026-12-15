import React, { useMemo, useState } from 'react';
import { Check, Compass, Download, Loader2, Plus, Search, Sparkles } from 'lucide-react';
import type { NearbyPlace } from '../../../types/listing';
import {
  POI_CATEGORIES,
  POI_CATEGORY_LIST,
  type DiscoveredPoi,
  type LatLng,
  type MapFeature,
  type PoiCategory,
} from '../../../types/geo';
import { createFeatureId } from '../../../lib/geo/mapModel';
import { formatDistance } from '../../../lib/geo/measure';
import { discoverNearbyPois, geocodeAddress } from '../../../lib/geo/provider';
import { getCategoryColor } from '../../../lib/geo/style';

interface DiscoverPanelProps {
  center: LatLng;
  radiusM: number;
  existingFeatures: MapFeature[];
  legacyNearby?: NearbyPlace[];
  cityHint?: string;
  onAddFeatures: (features: MapFeature[]) => void;
  onToast: (msg: string, tone?: 'ok' | 'error' | 'info') => void;
}

const DEFAULT_SCAN_CATS: PoiCategory[] = [
  'school',
  'university',
  'hospital',
  'mosque',
  'market',
  'park',
  'transit',
];

export const DiscoverPanel: React.FC<DiscoverPanelProps> = ({
  center,
  radiusM,
  existingFeatures,
  legacyNearby = [],
  cityHint,
  onAddFeatures,
  onToast,
}) => {
  const [selectedCats, setSelectedCats] = useState<PoiCategory[]>(DEFAULT_SCAN_CATS);
  const [loading, setLoading] = useState(false);
  const [importingLegacy, setImportingLegacy] = useState(false);
  const [results, setResults] = useState<DiscoveredPoi[]>([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [pickedRefs, setPickedRefs] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [addAsVisible, setAddAsVisible] = useState(true);

  const existingRefs = useMemo(() => {
    const refs = new Set<string>();
    const names = new Set<string>();
    for (const f of existingFeatures) {
      if (f.source.ref) refs.add(f.source.ref);
      if (f.name.trim()) names.add(f.name.trim().toLowerCase());
    }
    return { refs, names };
  }, [existingFeatures]);

  const isAlreadyAdded = (poi: DiscoveredPoi) =>
    existingRefs.refs.has(poi.ref) || existingRefs.names.has(poi.name.trim().toLowerCase());

  const toggleCat = (cat: PoiCategory) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleScan = async () => {
    if (!selectedCats.length) {
      onToast('Select at least one category to scan.', 'info');
      return;
    }
    setLoading(true);
    try {
      const found = await discoverNearbyPois(center, radiusM, selectedCats);
      setResults(found);
      setHasScanned(true);
      setPickedRefs(new Set());
      if (found.length === 0) {
        onToast('No OSM locations found in this radius for selected categories. Try widening the radius or adding custom pins.', 'info');
      } else {
        onToast(`Found ${found.length} nearby places inside ${formatDistance(radiusM)}.`, 'ok');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Discovery failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return results;
    return results.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.nameBn && p.nameBn.toLowerCase().includes(q)) ||
        POI_CATEGORIES[p.category].label.toLowerCase().includes(q)
    );
  }, [results, query]);

  const selectTopPerCategory = () => {
    const counts = new Map<PoiCategory, number>();
    const next = new Set<string>();
    for (const p of filteredResults) {
      if (isAlreadyAdded(p)) continue;
      const cur = counts.get(p.category) || 0;
      if (cur < 3) {
        counts.set(p.category, cur + 1);
        next.add(p.ref);
      }
    }
    setPickedRefs(next);
  };

  const selectAllAvailable = () => {
    const next = new Set<string>();
    for (const p of filteredResults) {
      if (!isAlreadyAdded(p)) next.add(p.ref);
    }
    setPickedRefs(next);
  };

  const handleAddPicked = () => {
    const chosen = results.filter((p) => pickedRefs.has(p.ref) && !isAlreadyAdded(p));
    if (!chosen.length) return;
    const baseOrder = existingFeatures.length;
    const created: MapFeature[] = chosen.map((p, idx) => ({
      id: createFeatureId('poi'),
      kind: 'poi',
      geometry: { type: 'point', at: p.at },
      name: p.name,
      ...(p.nameBn ? { nameBn: p.nameBn } : {}),
      category: p.category,
      visible: addAsVisible,
      order: baseOrder + idx,
      source: { kind: p.source, ref: p.ref },
      primaryMode: p.distanceM <= 750 ? 'walk' : 'drive',
    }));
    onAddFeatures(created);
    setPickedRefs(new Set());
    onToast(
      `Added ${created.length} location${created.length === 1 ? '' : 's'} (${addAsVisible ? 'enlisted for visitors' : 'saved as hidden drafts'}).`,
      'ok'
    );
  };

  const handleImportLegacy = async () => {
    const items = legacyNearby.filter((p) => p.name.trim() && !existingRefs.names.has(p.name.trim().toLowerCase()));
    if (!items.length) {
      onToast('All existing nearby places are already on the map.', 'info');
      return;
    }
    setImportingLegacy(true);
    try {
      const added: MapFeature[] = [];
      let order = existingFeatures.length;
      for (const place of items.slice(0, 15)) {
        const searchStr = cityHint ? `${place.name}, ${cityHint}` : place.name;
        const hits = await geocodeAddress(searchStr, center);
        const best = hits[0];
        if (best) {
          added.push({
            id: createFeatureId('poi'),
            kind: 'poi',
            geometry: { type: 'point', at: best.at },
            name: place.name.trim(),
            category: place.type,
            visible: true,
            order: order++,
            source: { kind: 'legacy-import' },
            primaryMode: place.mode === 'walk' ? 'walk' : 'drive',
          });
        }
      }
      if (added.length > 0) {
        onAddFeatures(added);
        onToast(`Imported ${added.length} of ${items.length} legacy nearby places. Review their pins on the map.`, 'ok');
      } else {
        onToast('Could not automatically locate those place names. Place them manually with the Add Location tool.', 'info');
      }
    } catch {
      onToast('Import failed due to a geocoding error.', 'error');
    } finally {
      setImportingLegacy(false);
    }
  };

  return (
    <div className="p-3.5 space-y-4">
      <div className="rounded-xl border border-[#9A6B3B]/25 bg-[#FAF6EE] p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#9A6B3B]" />
          <span className="text-xs font-semibold text-[#181512]">
            Scan OpenStreetMap within {formatDistance(radiusM)}
          </span>
        </div>
        <p className="text-[11px] text-[#5C5346] leading-relaxed">
          Select categories to discover real schools, hospitals, mosques, markets, parks, and transit hubs around the property, then tick the ones you want to enlist.
        </p>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {POI_CATEGORY_LIST.map((cat) => {
            const active = selectedCats.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => toggleCat(cat.id)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  active
                    ? 'bg-[#181512] border-[#181512] text-white'
                    : 'bg-white border-[#181512]/12 text-[#4A433B] hover:border-[#9A6B3B]/45'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: active ? '#E5D2B3' : cat.color }}
                />
                {cat.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleScan}
          disabled={loading}
          className="w-full btn-gold !py-2 !text-xs justify-center disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {loading ? 'Scanning neighborhood…' : 'Scan Radius for Locations'}
        </button>
      </div>

      {/* Optional Legacy Import */}
      {legacyNearby.some((p) => p.name.trim()) && (
        <div className="rounded-xl border border-[#181512]/10 bg-white p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#181512]">Legacy Nearby List</div>
            <div className="text-[11px] text-[#6E6559] truncate">
              {legacyNearby.filter((p) => p.name.trim()).length} existing text places
            </div>
          </div>
          <button
            type="button"
            onClick={handleImportLegacy}
            disabled={importingLegacy}
            className="btn-quiet !py-1.5 !px-2.5 !text-[10.5px] shrink-0"
          >
            {importingLegacy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
            Import
          </button>
        </div>
      )}

      {/* Results List */}
      {hasScanned && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8C8275] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter discovered places…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#181512]/12 bg-white focus:outline-none focus:border-[#9A6B3B]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
            <div className="flex items-center gap-2">
              <button type="button" onClick={selectTopPerCategory} className="text-[#9A6B3B] hover:underline cursor-pointer font-medium">
                Top 3 / category
              </button>
              <span className="text-[#C4BCB0]">·</span>
              <button type="button" onClick={selectAllAvailable} className="text-[#5C5346] hover:underline cursor-pointer">
                Select all
              </button>
              <span className="text-[#C4BCB0]">·</span>
              <button type="button" onClick={() => setPickedRefs(new Set())} className="text-[#786F63] hover:underline cursor-pointer">
                Clear
              </button>
            </div>
            <span className="font-mono text-[#786F63]">{filteredResults.length} found</span>
          </div>

          {/* Add destination visibility preference */}
          <label className="flex items-center gap-2 text-[11px] text-[#4A433B] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={addAsVisible}
              onChange={(e) => setAddAsVisible(e.target.checked)}
              className="accent-[#9A6B3B]"
            />
            Enlist added locations immediately (visible to visitors)
          </label>

          {pickedRefs.size > 0 && (
            <button
              type="button"
              onClick={handleAddPicked}
              className="w-full py-2 px-3 rounded-xl bg-[#181512] text-white text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#2E2822] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add {pickedRefs.size} Selected to Map
            </button>
          )}

          <ul className="divide-y divide-[#181512]/[0.07] border border-[#181512]/10 rounded-xl bg-white max-h-[340px] overflow-y-auto">
            {filteredResults.length === 0 ? (
              <li className="p-4 text-xs text-center text-[#786F63]">No matching places.</li>
            ) : (
              filteredResults.map((poi) => {
                const added = isAlreadyAdded(poi);
                const checked = pickedRefs.has(poi.ref);
                const color = getCategoryColor(poi.category);
                return (
                  <li key={poi.ref}>
                    <button
                      type="button"
                      disabled={added}
                      onClick={() => {
                        setPickedRefs((prev) => {
                          const next = new Set(prev);
                          if (next.has(poi.ref)) next.delete(poi.ref);
                          else next.add(poi.ref);
                          return next;
                        });
                      }}
                      className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs transition-colors ${
                        added ? 'opacity-55 bg-[#FAF6EE]/50 cursor-default' : 'hover:bg-[#FAF6EE] cursor-pointer'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          added
                            ? 'bg-emerald-600/15 border-emerald-700/30 text-emerald-700'
                            : checked
                              ? 'bg-[#9A6B3B] border-[#9A6B3B] text-white'
                              : 'border-[#181512]/25 bg-white'
                        }`}
                      >
                        {(added || checked) && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </span>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[#181512] truncate">{poi.name}</div>
                        <div className="text-[10px] text-[#786F63] flex items-center gap-1.5">
                          <span>{POI_CATEGORIES[poi.category].label}</span>
                          <span>·</span>
                          <span className="font-mono">{formatDistance(poi.distanceM)}</span>
                          {added && <span className="text-emerald-700 font-medium">· Added</span>}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
