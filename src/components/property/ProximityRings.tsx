import React, { useEffect, useMemo, useState } from 'react';
import {
  Bus,
  Car,
  Footprints,
  GraduationCap,
  HeartPulse,
  MapPin,
  MoonStar,
  ShoppingBag,
  Trees,
} from 'lucide-react';
import { Listing, NEARBY_LABELS, NearbyPlace, NearbyType } from '../../types/listing';
import {
  buildLegacyPinEmbedUrl,
  buildLegacyRouteEmbedUrl,
  isGoogleMyMapsUrl,
  LegacyMapType,
  LegacyTravelMode,
  normalizeLegacyEmbedUrl,
  parseGoogleMyMapsEmbedUrl,
  resolveLegacyPropertyFrom,
  resolveNearbyDestination,
} from '../../lib/legacyMapEmbed';

const ICONS: Record<NearbyType, React.FC<{ className?: string }>> = {
  school: GraduationCap,
  hospital: HeartPulse,
  mosque: MoonStar,
  market: ShoppingBag,
  park: Trees,
  transit: Bus,
  other: MapPin,
};

const COLORS: Record<NearbyType, string> = {
  school: '#2B6CB0',
  hospital: '#C53030',
  mosque: '#9A6B3B',
  market: '#7B4B94',
  park: '#2F7A52',
  transit: '#475569',
  other: '#5C5346',
};

const RINGS = [5, 10, 20];
const C = 200;
const radius = (m: number) => 34 + (Math.min(m, 25) / 25) * 150;

function isGoogleMapsHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return /^(?:(?:www|maps|m)\.)?google\.[a-z.]{2,6}$/.test(host);
  } catch {
    return false;
  }
}

/**
 * Legacy "Location & Nearby" view:
 * - Nearby places drawn on 5 / 10 / 20 minute concentric rings + sorted list.
 * - Clicking any nearby place (or setting default From/To in the editor) renders
 *   a live route inside a legacy Google Maps iframe (`?saddr=...&daddr=...&output=embed`).
 */
export const ProximityRings: React.FC<{ listing: Listing }> = ({ listing }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [travelMode, setTravelMode] = useState<LegacyTravelMode>('drive');
  const [mapType, setMapType] = useState<LegacyMapType>('m');
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsCompactViewport(e.matches);
    setIsCompactViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const mapViewport = useMemo(
    () => (isCompactViewport ? { width: 360, height: 460 } : { width: 760, height: 580 }),
    [isCompactViewport]
  );

  useEffect(() => {
    setSelected(null);
    setHovered(null);
    setTravelMode('drive');
    setMapType('m');
  }, [listing.id]);

  const places = useMemo(() => listing.nearby.filter((p) => p.name.trim()), [listing.nearby]);
  const propertyFrom = useMemo(() => resolveLegacyPropertyFrom(listing), [listing]);
  const canRoute = Boolean(propertyFrom);

  const selectedPlace = selected !== null && selected >= 0 && selected < places.length ? places[selected] : null;

  const selectedRouteUrl = useMemo(() => {
    if (!selectedPlace || !propertyFrom) return null;
    const dest = resolveNearbyDestination(selectedPlace, listing.location.city);
    return buildLegacyRouteEmbedUrl(propertyFrom, dest, {
      mode: travelMode,
      mapType,
      viewport: mapViewport,
      estimatedMinutes: selectedPlace.minutes,
    });
  }, [selectedPlace, propertyFrom, listing.location.city, travelMode, mapType, mapViewport]);

  const defaultRouteUrl = useMemo(() => {
    if (!listing.location.mapFrom?.trim() || !listing.location.mapTo?.trim()) return null;
    return buildLegacyRouteEmbedUrl(listing.location.mapFrom, listing.location.mapTo, {
      mode: travelMode,
      mapType,
      viewport: mapViewport,
    });
  }, [listing.location.mapFrom, listing.location.mapTo, travelMode, mapType, mapViewport]);

  const myMapsEmbedUrl = useMemo(
    () => parseGoogleMyMapsEmbedUrl(listing.location.mapEmbedUrl),
    [listing.location.mapEmbedUrl]
  );

  const defaultPinOrEmbedUrl = useMemo(() => {
    const customEmbed = normalizeLegacyEmbedUrl(listing.location.mapEmbedUrl, {
      mapType,
      viewport: mapViewport,
    });
    if (customEmbed) return customEmbed;
    if (listing.location.mapFrom?.trim()) {
      return buildLegacyPinEmbedUrl(listing.location.mapFrom, { mapType });
    }
    return null;
  }, [listing.location.mapEmbedUrl, listing.location.mapFrom, mapType, mapViewport]);

  const activeMapUrl = selectedRouteUrl || myMapsEmbedUrl || defaultRouteUrl || defaultPinOrEmbedUrl;
  const isShowingMyMaps = Boolean(activeMapUrl && isGoogleMyMapsUrl(activeMapUrl));
  const isShowingRoute = Boolean(!isShowingMyMaps && (selectedRouteUrl || (!selectedPlace && defaultRouteUrl)));

  const handleSelectPlace = (idx: number) => {
    if (!canRoute) return;
    if (selected === idx) {
      setSelected(null);
      return;
    }
    const target = places[idx];
    setSelected(idx);
    if (target) {
      setTravelMode(target.mode === 'walk' ? 'walk' : 'drive');
    }
  };

  const plotted = useMemo(
    () =>
      places.map((p, i) => {
        const a = ((i * 137.508 - 90) * Math.PI) / 180;
        const r = radius(p.minutes);
        return { p, x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
      }),
    [places]
  );
  const sorted = useMemo(() => places.map((p, i) => ({ p, i })).sort((a, b) => a.p.minutes - b.p.minutes), [places]);

  const activeDotIdx = hovered ?? selected;

  return (
    <div className="space-y-8">
      {places.length > 0 && (
        <div className="grid md:grid-cols-2 gap-8 items-center">
          <svg viewBox="0 0 400 400" className="w-full max-w-[420px] mx-auto" role="img" aria-label="Nearby places by travel time">
            {RINGS.map((m) => (
              <g key={m}>
                <circle cx={C} cy={C} r={radius(m)} fill="none" stroke="rgba(24,21,18,0.16)" strokeDasharray="2 6" />
                <text x={C + 4} y={C - radius(m) - 6} fill="#786F63" fontSize="9" fontFamily="var(--font-mono-family)" letterSpacing="2">
                  {m} MIN
                </text>
              </g>
            ))}
            {plotted.map(({ p, x, y }, i) => {
              const isSelected = selected === i;
              const isHighlighted = activeDotIdx === i || isSelected;
              return (
                <g
                  key={i}
                  role={canRoute ? 'button' : undefined}
                  tabIndex={canRoute ? 0 : undefined}
                  aria-label={canRoute ? `Show route to ${p.name}` : p.name}
                  aria-pressed={canRoute ? isSelected : undefined}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => handleSelectPlace(i)}
                  onKeyDown={(e) => {
                    if (canRoute && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleSelectPlace(i);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <line
                    x1={C}
                    y1={C}
                    x2={x}
                    y2={y}
                    stroke={COLORS[p.type]}
                    strokeWidth={isSelected ? 2 : 1}
                    strokeOpacity={isHighlighted ? 0.75 : 0.16}
                  />
                  {isSelected && (
                    <circle cx={x} cy={y} r={11} fill="none" stroke={COLORS[p.type]} strokeWidth="1.5" strokeOpacity="0.45" />
                  )}
                  <circle
                    className="prox-dot"
                    data-active={isHighlighted}
                    cx={x}
                    cy={y}
                    r={isSelected ? 7 : 6}
                    fill={COLORS[p.type]}
                    fillOpacity="0.92"
                  />
                  {isHighlighted && (
                    <text x={x} y={y - 14} textAnchor="middle" fill="#181512" fontSize="11" fontWeight="600">
                      {p.name}
                    </text>
                  )}
                </g>
              );
            })}
            <circle cx={C} cy={C} r={14} fill="#ffffff" stroke="#9A6B3B" strokeWidth="1.5" />
            <circle cx={C} cy={C} r={4} fill="#9A6B3B" />
          </svg>

          <ul className="divide-y divide-[#181512]/[0.08] border-y border-[#181512]/[0.08]">
            {sorted.map(({ p, i }) => (
              <NearbyRow
                key={i}
                place={p}
                hovered={hovered === i}
                selected={selected === i}
                canRoute={canRoute}
                onHover={(v) => setHovered(v ? i : null)}
                onSelect={() => handleSelectPlace(i)}
              />
            ))}
          </ul>
        </div>
      )}

      {activeMapUrl && (
        <div className="space-y-2.5">
          {!isShowingMyMaps && (
            <div className="flex justify-end">
              <div className="inline-flex rounded-lg border border-[#181512]/12 bg-[#FAF6EE]/80 p-0.5 text-[11px] font-mono">
                <button
                  type="button"
                  onClick={() => setMapType('m')}
                  aria-pressed={mapType === 'm'}
                  className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                    mapType === 'm' ? 'bg-[#181512] text-white' : 'text-[#5C5346] hover:text-[#181512]'
                  }`}
                >
                  Map
                </button>
                <button
                  type="button"
                  onClick={() => setMapType('k')}
                  aria-pressed={mapType === 'k'}
                  className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                    mapType === 'k' ? 'bg-[#181512] text-white' : 'text-[#5C5346] hover:text-[#181512]'
                  }`}
                >
                  Satellite
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl overflow-hidden border border-[#181512]/12 bg-[#EAE3D7]">
            <iframe
              key={activeMapUrl}
              title={
                isShowingRoute && selectedPlace
                  ? `Route to ${selectedPlace.name}`
                  : `Map of ${listing.location.area || listing.title}`
              }
              src={activeMapUrl}
              width="100%"
              height="600"
              style={{ border: 0 }}
              className="block w-full h-[460px] sm:h-[560px] lg:h-[620px]"
              loading="lazy"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
              sandbox={
                isGoogleMapsHost(activeMapUrl)
                  ? undefined
                  : 'allow-scripts allow-same-origin allow-popups'
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};

const NearbyRow: React.FC<{
  place: NearbyPlace;
  hovered: boolean;
  selected: boolean;
  canRoute: boolean;
  onHover: (v: boolean) => void;
  onSelect: () => void;
}> = ({ place, hovered, selected, canRoute, onHover, onSelect }) => {
  const Icon = ICONS[place.type] ?? MapPin;
  const Mode = place.mode === 'walk' ? Footprints : Car;
  return (
    <li
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className="py-1"
    >
      <button
        type="button"
        onClick={onSelect}
        disabled={!canRoute}
        aria-pressed={canRoute ? selected : undefined}
        className={`w-full text-left flex items-center gap-4 py-3 px-2.5 rounded-xl transition-colors ${
          canRoute ? 'cursor-pointer' : 'cursor-default'
        } ${
          selected
            ? 'bg-[#9A6B3B]/14 ring-1 ring-[#9A6B3B]/35'
            : hovered
              ? 'bg-[#9A6B3B]/[0.07]'
              : ''
        }`}
      >
        <span
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: `${COLORS[place.type]}18`, color: COLORS[place.type] }}
        >
          <Icon className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-sm text-[#181512] font-medium truncate">{place.name}</div>
          <div className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#786F63]">
            {NEARBY_LABELS[place.type]}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[#4A433B] shrink-0" aria-label={`${place.minutes} minutes by ${place.mode === 'walk' ? 'walking' : 'car'}`}>
          <Mode className="w-3.5 h-3.5 text-[#786F63]" />
          <span className="font-display text-lg text-[#181512]">{place.minutes}</span>
          <span className="text-[10px] font-mono uppercase text-[#786F63]">min</span>
        </div>
      </button>
    </li>
  );
};
