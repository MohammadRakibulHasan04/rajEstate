import React, { Suspense, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  MapPin,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { NearbyPlace } from '../../../types/listing';
import { DEFAULT_MAP_CENTER, type LatLng, type ListingMap } from '../../../types/geo';
import { createDefaultListingMap } from '../../../lib/geo/mapModel';
import { formatDistance } from '../../../lib/geo/measure';

const LazyMapStudio = React.lazy(() => import('./MapStudio'));

interface LocationMapFieldProps {
  mapDraft: ListingMap | null;
  loadingMap: boolean;
  listingId?: string;
  propertyTitle: string;
  address?: string;
  cityHint?: string;
  existingGeo?: LatLng;
  legacyNearby: NearbyPlace[];
  uid: string;
  canSaveDirectly?: boolean;
  onChangeMap: (next: ListingMap | null) => void;
  onSaveMapDirectly?: (next: ListingMap) => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'error' | 'info') => void;
}

/**
 * Lightweight inline card rendered inside Editor.tsx's Location & Nearby section.
 * Lazily loads the full-screen `MapStudio` chunk only when the admin opens it,
 * and offers a clean per-listing switch to revert to the legacy ProximityRings view.
 */
export const LocationMapField: React.FC<LocationMapFieldProps> = ({
  mapDraft,
  loadingMap,
  listingId,
  propertyTitle,
  address,
  cityHint,
  existingGeo,
  legacyNearby,
  uid,
  canSaveDirectly = false,
  onChangeMap,
  onSaveMapDirectly,
  onToast,
}) => {
  const [studioOpen, setStudioOpen] = useState(false);

  const openStudio = () => {
    if (!mapDraft) {
      const initial = createDefaultListingMap(existingGeo || DEFAULT_MAP_CENTER, uid);
      onChangeMap(initial);
    }
    setStudioOpen(true);
  };

  const enlistedPois = mapDraft ? mapDraft.features.filter((f) => f.visible && f.kind === 'poi').length : 0;
  const hiddenCount = mapDraft ? mapDraft.features.filter((f) => !f.visible).length : 0;
  const annCount = mapDraft ? mapDraft.features.filter((f) => f.visible && f.kind === 'annotation').length : 0;

  return (
    <div className="rounded-2xl border border-[#9A6B3B]/30 bg-gradient-to-br from-[#FAF6EE] to-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[#9A6B3B]/12 border border-[#9A6B3B]/25 text-[#855B30] flex items-center justify-center shrink-0 mt-0.5">
            <Compass className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[#181512]">Interactive GIS Neighborhood Map</h3>
              {mapDraft ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border ${
                    mapDraft.enabled
                      ? 'border-emerald-700/25 bg-emerald-500/10 text-emerald-800'
                      : 'border-[#181512]/15 bg-[#181512]/[0.05] text-[#6E6559]'
                  }`}
                >
                  {mapDraft.enabled ? 'Active on Public Page' : 'Paused (Legacy View Active)'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border border-[#181512]/12 bg-white text-[#786F63]">
                  Not Configured
                </span>
              )}
            </div>
            <p className="text-xs text-[#5C5346] mt-1 leading-relaxed max-w-2xl">
              Pin the property, set its neighborhood radius, annotate buildings or roads, discover nearby landmarks, and choose exactly which locations visitors can click to inspect pathways and distances.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loadingMap}
            onClick={openStudio}
            className="btn-gold !py-2 !px-4 !text-xs"
          >
            {loadingMap ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
            {mapDraft ? 'Open Map Studio' : 'Set Up GIS Map'}
          </button>
        </div>
      </div>

      {/* Configured Map Summary Strip */}
      {mapDraft && (
        <div className="pt-3 border-t border-[#9A6B3B]/15 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-white border border-[#181512]/[0.08] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#786F63]">Radius</div>
              <div className="text-sm font-semibold text-[#181512] mt-0.5">{formatDistance(mapDraft.radiusM)}</div>
            </div>
            <div className="rounded-xl bg-white border border-[#181512]/[0.08] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#786F63]">Enlisted Places</div>
              <div className="text-sm font-semibold text-emerald-800 mt-0.5">{enlistedPois} visible</div>
            </div>
            <div className="rounded-xl bg-white border border-[#181512]/[0.08] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#786F63]">Structures / Shapes</div>
              <div className="text-sm font-semibold text-[#181512] mt-0.5 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-[#9A6B3B]" />
                {annCount} annotated
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#181512]/[0.08] px-3 py-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#786F63]">Draft / Hidden</div>
              <div className="text-sm font-semibold text-[#6E6559] mt-0.5">{hiddenCount} hidden</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-mono text-[11px] text-[#6E6559]">
              Pin: {mapDraft.center.lat.toFixed(5)}, {mapDraft.center.lng.toFixed(5)} · Style: {mapDraft.view.basemap}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeMap({ ...mapDraft, enabled: !mapDraft.enabled })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#181512]/12 bg-white text-[11px] text-[#3D362E] hover:border-[#9A6B3B] cursor-pointer"
                title="Reversibly toggle between the interactive GIS Map and the legacy Proximity Rings view on this listing"
              >
                {mapDraft.enabled ? <EyeOff className="w-3.5 h-3.5 text-[#786F63]" /> : <Eye className="w-3.5 h-3.5 text-emerald-700" />}
                {mapDraft.enabled ? 'Switch Back to Legacy View' : 'Re-enable GIS Map'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Remove the GIS map from this listing and fall back to the legacy Proximity Rings & embed?')) {
                    onChangeMap(null);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/20 bg-white text-[11px] text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Remove Map
              </button>
            </div>
          </div>
        </div>
      )}

      {!mapDraft && !loadingMap && (
        <div className="text-[11.5px] text-[#6E6559] flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
          Until you set up a GIS map here, this listing continues showing the classic Proximity Rings &amp; Google Maps embed below.
        </div>
      )}

      {/* Full-Screen Map Studio Modal (Lazy Loaded) */}
      {studioOpen && mapDraft && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[160] bg-[#FAF6EE]/95 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-[#181512]">
              <Loader2 className="w-7 h-7 text-[#9A6B3B] animate-spin" />
              <span className="text-xs font-mono uppercase tracking-[0.18em]">Loading GIS Map Studio…</span>
            </div>
          }
        >
          <LazyMapStudio
            initialMap={mapDraft}
            listingId={listingId}
            propertyTitle={propertyTitle}
            address={address}
            cityHint={cityHint}
            legacyNearby={legacyNearby}
            canSaveDirectly={canSaveDirectly}
            onApply={(next) => onChangeMap(next)}
            onSaveDirectly={onSaveMapDirectly}
            onClose={() => setStudioOpen(false)}
            onToast={onToast}
          />
        </Suspense>
      )}
    </div>
  );
};
