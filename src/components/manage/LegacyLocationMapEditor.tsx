import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Car,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Footprints,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  Route,
  Sparkles,
} from 'lucide-react';
import { Listing, NEARBY_LABELS, NearbyPlace, NearbyType } from '../../types/listing';
import { loadFirebase } from '../../lib/firebase';
import { extractEmbedSrc } from '../../lib/media';
import {
  buildExternalDirectionsUrl,
  buildLegacyPinEmbedUrl,
  buildLegacyRouteEmbedUrl,
  isGoogleMyMapsUrl,
  isShortGoogleMapsUrl,
  LegacyMapType,
  LegacyTravelMode,
  normalizeLegacyEmbedUrl,
  parseGoogleMapInput,
  parseGoogleMyMapsEmbedUrl,
  resolveNearbyDestination,
  summarizeParsedPoint,
} from '../../lib/legacyMapEmbed';
import { Field, NumberInput, Repeater, TextInput } from './fields';

interface LegacyLocationMapEditorProps {
  location: Listing['location'];
  nearby: NearbyPlace[];
  gisSyncedNote?: boolean;
  onUpdateLocation: (patch: Partial<Listing['location']>) => void;
  onChangeNearby: (nearby: NearbyPlace[]) => void;
  onToast: (msg: string, tone?: 'ok' | 'error' | 'info') => void;
}

async function resolveShortGoogleLink(shortUrl: string): Promise<string | null> {
  try {
    const fb = await loadFirebase();
    const token = await fb.auth.currentUser?.getIdToken();
    if (!token) return null;
    const res = await fetch('/api/maps/resolve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ url: shortUrl }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { resolvedUrl?: string };
    return json.resolvedUrl?.trim() || null;
  } catch {
    return null;
  }
}

export const LegacyLocationMapEditor: React.FC<LegacyLocationMapEditorProps> = ({
  location,
  nearby,
  gisSyncedNote = false,
  onUpdateLocation,
  onChangeNearby,
  onToast,
}) => {
  const [previewOpen, setPreviewOpen] = useState(true);
  const [previewMode, setPreviewMode] = useState<LegacyTravelMode>('drive');
  const [previewMapType, setPreviewMapType] = useState<LegacyMapType>('m');
  const [previewPlaceIdx, setPreviewPlaceIdx] = useState<number | null>(null);
  const [resolvingKeys, setResolvingKeys] = useState<Record<string, boolean>>({});

  // Keep latest nearby ref so async short-link expansion never overwrites concurrent edits
  const nearbyRef = useRef(nearby);
  nearbyRef.current = nearby;
  const locationRef = useRef(location);
  locationRef.current = location;

  const parsedFrom = useMemo(() => parseGoogleMapInput(location.mapFrom), [location.mapFrom]);
  const parsedTo = useMemo(() => parseGoogleMapInput(location.mapTo), [location.mapTo]);

  const effectiveFrom = useMemo(() => {
    if (location.mapFrom?.trim()) return location.mapFrom.trim();
    if (location.mapEmbedUrl?.trim()) {
      const fromEmbed = parseGoogleMapInput(location.mapEmbedUrl);
      if (fromEmbed && !fromEmbed.isShortLink && fromEmbed.query) return fromEmbed.query;
    }
    const addr = [location.address, location.area, location.city].map((s) => s?.trim()).filter(Boolean).join(', ');
    return addr || undefined;
  }, [location.mapFrom, location.mapEmbedUrl, location.address, location.area, location.city]);

  const activeNearbyPlace =
    previewPlaceIdx !== null && previewPlaceIdx >= 0 && previewPlaceIdx < nearby.length
      ? nearby[previewPlaceIdx]
      : null;

  const activeToRaw = useMemo(() => {
    if (activeNearbyPlace && activeNearbyPlace.name.trim()) {
      return resolveNearbyDestination(activeNearbyPlace, location.city);
    }
    return location.mapTo?.trim() || undefined;
  }, [activeNearbyPlace, location.city, location.mapTo]);

  const activeRouteUrl = useMemo(() => {
    if (!effectiveFrom || !activeToRaw) return null;
    return buildLegacyRouteEmbedUrl(effectiveFrom, activeToRaw, {
      mode: previewMode,
      mapType: previewMapType,
      viewport: { width: 680, height: 300 },
      estimatedMinutes: activeNearbyPlace?.minutes,
    });
  }, [effectiveFrom, activeToRaw, previewMode, previewMapType, activeNearbyPlace?.minutes]);

  const myMapsEmbedUrl = useMemo(
    () => parseGoogleMyMapsEmbedUrl(location.mapEmbedUrl),
    [location.mapEmbedUrl]
  );

  const previewEmbedUrl = useMemo(() => {
    if (activeNearbyPlace && activeRouteUrl) return activeRouteUrl;
    if (myMapsEmbedUrl) return myMapsEmbedUrl;
    if (activeRouteUrl) return activeRouteUrl;
    if (location.mapFrom?.trim()) {
      const pin = buildLegacyPinEmbedUrl(location.mapFrom, { mapType: previewMapType });
      if (pin) return pin;
    }
    return normalizeLegacyEmbedUrl(location.mapEmbedUrl, { mapType: previewMapType });
  }, [activeNearbyPlace, myMapsEmbedUrl, activeRouteUrl, location.mapFrom, location.mapEmbedUrl, previewMapType]);

  const previewIsMyMaps = Boolean(previewEmbedUrl && isGoogleMyMapsUrl(previewEmbedUrl));
  const previewIsRoute = Boolean(
    previewEmbedUrl && !previewIsMyMaps && ((activeNearbyPlace && activeRouteUrl) || (!myMapsEmbedUrl && activeRouteUrl))
  );

  const externalDirectionsUrl = useMemo(() => {
    if (!effectiveFrom || !activeToRaw) return null;
    return buildExternalDirectionsUrl(effectiveFrom, activeToRaw, previewMode);
  }, [effectiveFrom, activeToRaw, previewMode]);

  const setKeyResolving = (key: string, busy: boolean) => {
    setResolvingKeys((prev) => {
      if (busy) return { ...prev, [key]: true };
      const { [key]: _drop, ...rest } = prev;
      return rest;
    });
  };

  const expandLinkForLocationField = async (field: 'mapFrom' | 'mapTo', rawValue: string) => {
    const parsed = parseGoogleMapInput(rawValue);
    if (!parsed?.isShortLink || !parsed.shortUrl) return;
    setKeyResolving(field, true);
    try {
      const expanded = await resolveShortGoogleLink(parsed.shortUrl);
      if (expanded && !isShortGoogleMapsUrl(expanded) && locationRef.current[field]?.trim() === rawValue.trim()) {
        const expParsed = parseGoogleMapInput(expanded);
        if (expParsed?.routeEndpoints && field === 'mapFrom' && !locationRef.current.mapTo?.trim()) {
          onUpdateLocation({ mapFrom: expParsed.routeEndpoints.from, mapTo: expParsed.routeEndpoints.to });
          onToast('Expanded Google Maps route into From & To.', 'ok');
        } else {
          onUpdateLocation({ [field]: expanded });
          const summary = summarizeParsedPoint(expParsed);
          onToast(summary ? `Expanded link: ${summary}` : 'Expanded Google Maps link.', 'ok');
        }
      } else if (!expanded) {
        onToast('Could not auto-expand short link. Open it in a browser and paste the full google.com/maps URL or coordinates.', 'info');
      }
    } finally {
      setKeyResolving(field, false);
    }
  };

  const expandLinkForNearby = async (index: number, rawValue: string) => {
    const parsed = parseGoogleMapInput(rawValue);
    if (!parsed?.isShortLink || !parsed.shortUrl) return;
    const key = `nearby-${index}`;
    setKeyResolving(key, true);
    try {
      const expanded = await resolveShortGoogleLink(parsed.shortUrl);
      const currentList = nearbyRef.current;
      if (expanded && !isShortGoogleMapsUrl(expanded) && currentList[index]?.mapUrl?.trim() === rawValue.trim()) {
        const nextList = currentList.map((item, idx) => (idx === index ? { ...item, mapUrl: expanded } : item));
        onChangeNearby(nextList);
        const summary = summarizeParsedPoint(parseGoogleMapInput(expanded));
        onToast(summary ? `Expanded destination: ${summary}` : 'Expanded Google Maps link.', 'ok');
      } else if (!expanded) {
        onToast('Could not auto-expand short link. Open it in a browser and paste the full google.com/maps URL or coordinates.', 'info');
      }
    } finally {
      setKeyResolving(key, false);
    }
  };

  const handleFromChange = (raw: string) => {
    const cleaned = extractEmbedSrc(raw);
    const myMaps = parseGoogleMyMapsEmbedUrl(cleaned);
    if (myMaps) {
      onUpdateLocation({ mapEmbedUrl: myMaps });
      setPreviewPlaceIdx(null);
      onToast('Detected Google My Maps link — placed into the Google My Maps / Embed field.', 'info');
      return;
    }
    const parsed = parseGoogleMapInput(cleaned);
    // If the admin pasted a Google Maps directions URL and "To" is empty, fill both automatically
    if (parsed?.routeEndpoints && !location.mapTo?.trim()) {
      onUpdateLocation({
        mapFrom: parsed.routeEndpoints.from,
        mapTo: parsed.routeEndpoints.to,
      });
      setPreviewPlaceIdx(null);
      onToast('Detected route link — filled both From & To.', 'info');
      return;
    }
    onUpdateLocation({ mapFrom: cleaned });
    if (isShortGoogleMapsUrl(cleaned)) {
      void expandLinkForLocationField('mapFrom', cleaned);
    }
  };

  const handleToChange = (raw: string) => {
    const cleaned = extractEmbedSrc(raw);
    const myMaps = parseGoogleMyMapsEmbedUrl(cleaned);
    if (myMaps) {
      onUpdateLocation({ mapEmbedUrl: myMaps });
      setPreviewPlaceIdx(null);
      onToast('Detected Google My Maps link — placed into the Google My Maps / Embed field.', 'info');
      return;
    }
    const parsed = parseGoogleMapInput(cleaned);
    if (parsed?.routeEndpoints && !location.mapFrom?.trim()) {
      onUpdateLocation({
        mapFrom: parsed.routeEndpoints.from,
        mapTo: parsed.routeEndpoints.to,
      });
      setPreviewPlaceIdx(null);
      onToast('Detected route link — filled both From & To.', 'info');
      return;
    }
    onUpdateLocation({ mapTo: cleaned });
    setPreviewPlaceIdx(null);
    if (isShortGoogleMapsUrl(cleaned)) {
      void expandLinkForLocationField('mapTo', cleaned);
    }
  };

  const handleEmbedChange = (raw: string) => {
    const cleaned = extractEmbedSrc(raw);
    const myMaps = parseGoogleMyMapsEmbedUrl(cleaned);
    onUpdateLocation({ mapEmbedUrl: myMaps || cleaned });
    if (myMaps) setPreviewPlaceIdx(null);
  };

  const handleSwapFromTo = () => {
    if (!location.mapFrom?.trim() && !location.mapTo?.trim()) return;
    onUpdateLocation({
      mapFrom: location.mapTo || '',
      mapTo: location.mapFrom || '',
    });
    setPreviewPlaceIdx(null);
  };

  const handlePreviewNearby = (index: number, place: NearbyPlace) => {
    setPreviewPlaceIdx(index);
    setPreviewMode(place.mode === 'walk' ? 'walk' : 'drive');
    setPreviewOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* ── Legacy Google Maps Route Embed (From -> To) ─────────────── */}
      <div className="rounded-2xl border border-[#181512]/12 bg-[#FAF6EE]/55 p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#9A6B3B]/12 border border-[#9A6B3B]/25 text-[#855B30] flex items-center justify-center shrink-0 mt-0.5">
              <Route className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-[#181512]">Legacy Google Maps Route Embed</h3>
                <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border border-[#9A6B3B]/25 bg-white text-[#855B30]">
                  From → To Iframe
                </span>
              </div>
              <p className="text-xs text-[#5C5346] mt-1 leading-relaxed max-w-2xl">
                Paste Google Maps links, coordinates, or place names below to show live route directions from the property to nearby landmarks using Google Maps legacy embed (no API key required).
              </p>
            </div>
          </div>

          {(location.mapFrom?.trim() || location.mapTo?.trim()) && (
            <button
              type="button"
              onClick={handleSwapFromTo}
              className="btn-quiet !py-1.5 !px-3 !text-[10.5px] shrink-0"
              title="Swap From and To locations"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" /> Swap
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {/* FROM input */}
          <Field
            label="From — Property Location"
            htmlFor="map-from"
            hint="Paste the property's Google Maps link, coordinates (lat, lng), or address."
          >
            <div className="relative">
              <TextInput
                id="map-from"
                value={location.mapFrom}
                placeholder="https://www.google.com/maps/place/… or 24.3792, 88.6228"
                onChange={handleFromChange}
                className="pr-9"
              />
              {resolvingKeys.mapFrom && (
                <Loader2 className="w-4 h-4 text-[#9A6B3B] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
            <ParsedInputStatus
              raw={location.mapFrom}
              parsed={parsedFrom}
              resolving={Boolean(resolvingKeys.mapFrom)}
              onExpand={() => location.mapFrom && void expandLinkForLocationField('mapFrom', location.mapFrom)}
            />
          </Field>

          {/* TO input */}
          <Field
            label="To — Default Destination (Optional)"
            htmlFor="map-to"
            hint="Optional default route destination on page load. Visitors can also click any Nearby Place below."
          >
            <div className="relative">
              <TextInput
                id="map-to"
                value={location.mapTo}
                placeholder="https://www.google.com/maps/place/… or Shaheb Bazar, Rajshahi"
                onChange={handleToChange}
                className="pr-9"
              />
              {resolvingKeys.mapTo && (
                <Loader2 className="w-4 h-4 text-[#9A6B3B] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
            <ParsedInputStatus
              raw={location.mapTo}
              parsed={parsedTo}
              resolving={Boolean(resolvingKeys.mapTo)}
              onExpand={() => location.mapTo && void expandLinkForLocationField('mapTo', location.mapTo)}
            />
          </Field>
        </div>

        {/* Google My Maps / Custom Embed URL */}
        <div className="rounded-xl border border-[#181512]/10 bg-white/85 p-4 space-y-2">
          <Field
            label="Google My Maps or Custom Embed Link (Supports Multi-Route Maps)"
            htmlFor="map-embed"
            hint="Paste a Google My Maps <iframe> or link (google.com/maps/d/embed?mid=… or viewer link) to show all routes on one map, or paste any standard Google Maps embed link."
          >
            <TextInput
              id="map-embed"
              value={location.mapEmbedUrl}
              placeholder='<iframe src="https://www.google.com/maps/d/embed?mid=…"></iframe> or https://www.google.com/maps/d/embed?mid=…'
              onChange={handleEmbedChange}
            />
          </Field>
          {myMapsEmbedUrl && (
            <p className="flex items-center gap-1.5 text-emerald-800 text-[11.5px]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Google My Maps embed active (default multi-route map on property page)</span>
            </p>
          )}
        </div>

        {/* Live Iframe Preview inside Editor */}
        {previewEmbedUrl && (
          <div className="rounded-xl border border-[#181512]/12 bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#F6F2EA]/80 border-b border-[#181512]/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 text-xs text-[#3D362E]">
                <Navigation className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
                <span className="font-medium truncate">
                  {previewIsMyMaps
                    ? 'Preview Google My Maps'
                    : previewIsRoute
                      ? activeNearbyPlace
                        ? `Preview Route → ${activeNearbyPlace.name}`
                        : 'Preview Route (From → To)'
                      : 'Preview Map'}
                </span>
                {activeNearbyPlace && (
                  <button
                    type="button"
                    onClick={() => setPreviewPlaceIdx(null)}
                    className="text-[10.5px] font-mono text-[#9A6B3B] hover:text-[#684724] underline underline-offset-2 cursor-pointer shrink-0"
                  >
                    Back to default
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {previewIsRoute && (
                  <div className="inline-flex rounded-lg border border-[#181512]/12 bg-white p-0.5 text-[10.5px] font-mono">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('drive')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        previewMode === 'drive' ? 'bg-[#9A6B3B] text-white' : 'text-[#5C5346] hover:text-[#181512]'
                      }`}
                    >
                      <Car className="w-3 h-3" /> Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('walk')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        previewMode === 'walk' ? 'bg-[#9A6B3B] text-white' : 'text-[#5C5346] hover:text-[#181512]'
                      }`}
                    >
                      <Footprints className="w-3 h-3" /> Walk
                    </button>
                  </div>
                )}

                {!previewIsMyMaps && (
                  <div className="inline-flex rounded-lg border border-[#181512]/12 bg-white p-0.5 text-[10.5px] font-mono">
                    <button
                      type="button"
                      onClick={() => setPreviewMapType('m')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        previewMapType === 'm' ? 'bg-[#181512] text-white' : 'text-[#5C5346] hover:text-[#181512]'
                      }`}
                    >
                      Map
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMapType('k')}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        previewMapType === 'k' ? 'bg-[#181512] text-white' : 'text-[#5C5346] hover:text-[#181512]'
                      }`}
                    >
                      Satellite
                    </button>
                  </div>
                )}

                {previewIsRoute && externalDirectionsUrl && (
                  <a
                    href={externalDirectionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#181512]/12 bg-white text-[10.5px] font-mono text-[#5C5346] hover:border-[#9A6B3B] hover:text-[#181512]"
                    title="Open route in Google Maps"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#181512]/12 bg-white text-[10.5px] font-mono text-[#5C5346] hover:border-[#9A6B3B] hover:text-[#181512] cursor-pointer"
                >
                  {previewOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {previewOpen ? 'Hide' : 'Preview'}
                </button>
              </div>
            </div>

            {previewOpen && (
              <div className="bg-[#EAE3D7]">
                <iframe
                  key={previewEmbedUrl}
                  title="Legacy Google Maps route preview"
                  src={previewEmbedUrl}
                  width="100%"
                  height="300"
                  style={{ border: 0 }}
                  loading="lazy"
                  allowFullScreen
                  referrerPolicy="no-referrer-when-downgrade"
                  className="block w-full h-[300px]"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Nearby Places Repeater (with per-place "To" Map Link) ──── */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="mono-label">
            Nearby Places {gisSyncedNote ? '(Auto-synced from GIS Map for SEO & Fallback)' : ''}
          </span>
          <span className="text-[11px] text-[#6E6559]">
            Add an optional Google Maps &ldquo;To&rdquo; link on each place to draw an exact route from the property.
          </span>
        </div>

        <Repeater
          idPrefix="nearby"
          items={nearby}
          onChange={(next) => {
            onChangeNearby(next);
            if (previewPlaceIdx !== null && previewPlaceIdx >= next.length) {
              setPreviewPlaceIdx(null);
            }
          }}
          create={() => ({ name: '', type: 'school' as NearbyType, minutes: 5, mode: 'drive' as const, mapUrl: '' })}
          addLabel="Add Place"
          empty="No nearby places yet. Add schools, hospitals, mosques, markets or transit."
          max={20}
          render={(place, setPlace, index) => {
            const parsedPlace = parseGoogleMapInput(place.mapUrl);
            const resolving = Boolean(resolvingKeys[`nearby-${index}`]);
            const canPreview = Boolean(effectiveFrom && (place.mapUrl?.trim() || place.name.trim()));
            const isPreviewing = previewPlaceIdx === index;

            return (
              <div className="space-y-2.5">
                <div className="grid sm:grid-cols-[1.6fr_1fr_110px_100px] gap-3 items-center">
                  <TextInput
                    className="!py-2 !text-xs"
                    placeholder="Name (e.g. Rajshahi Railway Station)"
                    value={place.name}
                    onChange={(name) => setPlace({ name })}
                    aria-label="Place name"
                    maxLength={80}
                  />
                  <select
                    className="lux-select !py-2 !text-xs"
                    value={place.type}
                    onChange={(e) => setPlace({ type: e.target.value as NearbyType })}
                    aria-label="Place type"
                  >
                    {Object.entries(NEARBY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5">
                    <NumberInput
                      className="!py-2 !text-xs !px-2"
                      min={1}
                      max={120}
                      value={place.minutes}
                      onChange={(m) => setPlace({ minutes: Math.min(120, Math.max(1, m || 1)) })}
                      aria-label="Minutes"
                    />
                    <span className="text-[10px] font-mono text-[#786F63]">MIN</span>
                  </div>
                  <select
                    className="lux-select !py-2 !text-xs"
                    value={place.mode}
                    onChange={(e) => setPlace({ mode: e.target.value as 'walk' | 'drive' })}
                    aria-label="Travel mode"
                  >
                    <option value="walk">Walk</option>
                    <option value="drive">Drive</option>
                  </select>
                </div>

                {/* Per-place "To" Google Maps Link */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-0.5">
                  <div className="relative flex-1 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-[#9A6B3B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <TextInput
                      className="!py-1.5 !pl-8 !pr-8 !text-xs !bg-white"
                      placeholder="To: Paste Google Maps link, coordinates, or leave empty to use place name"
                      value={place.mapUrl}
                      onChange={(raw) => {
                        const cleaned = extractEmbedSrc(raw);
                        setPlace({ mapUrl: cleaned });
                        if (isShortGoogleMapsUrl(cleaned)) {
                          void expandLinkForNearby(index, cleaned);
                        }
                      }}
                      aria-label={`Google Maps link for ${place.name || `nearby place ${index + 1}`}`}
                    />
                    {resolving && (
                      <Loader2 className="w-3.5 h-3.5 text-[#9A6B3B] animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                    )}
                  </div>

                  {canPreview && (
                    <button
                      type="button"
                      onClick={() => (isPreviewing ? setPreviewPlaceIdx(null) : handlePreviewNearby(index, place))}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10.5px] font-mono transition-colors cursor-pointer shrink-0 ${
                        isPreviewing
                          ? 'border-[#9A6B3B] bg-[#9A6B3B] text-white'
                          : 'border-[#181512]/12 bg-white text-[#5C5346] hover:border-[#9A6B3B] hover:text-[#181512]'
                      }`}
                      title="Preview route from property to this nearby place above"
                    >
                      <Route className="w-3 h-3" />
                      {isPreviewing ? 'Previewing' : 'Test Route'}
                    </button>
                  )}
                </div>

                {place.mapUrl?.trim() && (
                  <ParsedInputStatus
                    raw={place.mapUrl}
                    parsed={parsedPlace}
                    resolving={resolving}
                    compact
                    onExpand={() => place.mapUrl && void expandLinkForNearby(index, place.mapUrl)}
                  />
                )}
              </div>
            );
          }}
        />
      </div>
    </div>
  );
};

const ParsedInputStatus: React.FC<{
  raw?: string;
  parsed: ReturnType<typeof parseGoogleMapInput>;
  resolving: boolean;
  compact?: boolean;
  onExpand: () => void;
}> = ({ raw, parsed, resolving, compact = false, onExpand }) => {
  if (!raw?.trim()) return null;

  if (resolving) {
    return (
      <p className={`flex items-center gap-1.5 text-[#855B30] ${compact ? 'text-[11px]' : 'mt-1.5 text-[11.5px]'}`}>
        <Sparkles className="w-3 h-3 shrink-0" /> Expanding Google Maps short link…
      </p>
    );
  }

  if (parsed?.isShortLink) {
    return (
      <div className={`flex flex-wrap items-center gap-2 text-amber-800 ${compact ? 'text-[11px]' : 'mt-1.5 text-[11.5px]'}`}>
        <span className="inline-flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Short share link needs expansion for iframe routing.
        </span>
        <button
          type="button"
          onClick={onExpand}
          className="inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-[#9A6B3B] hover:text-[#684724] underline underline-offset-2 cursor-pointer"
        >
          <Link2 className="w-3 h-3" /> Expand now
        </button>
      </div>
    );
  }

  const summary = summarizeParsedPoint(parsed);
  if (!summary) {
    return (
      <p className={`flex items-center gap-1 text-red-600 ${compact ? 'text-[11px]' : 'mt-1.5 text-[11.5px]'}`}>
        <AlertCircle className="w-3.5 h-3.5 shrink-0" /> Could not read this map link. Try pasting a Google Maps URL, coordinates, or place name.
      </p>
    );
  }

  return (
    <p className={`flex items-center gap-1.5 text-emerald-800 ${compact ? 'text-[11px]' : 'mt-1.5 text-[11.5px]'}`}>
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">{summary}</span>
    </p>
  );
};
