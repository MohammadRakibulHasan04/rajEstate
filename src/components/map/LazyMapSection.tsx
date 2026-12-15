import React, { Suspense, useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { Listing } from '../../types/listing';
import { isGisMapEnabled } from '../../lib/geo/config';
import { resolveMapListingId } from '../../lib/geo/mapModel';
import { usePublicListingMap } from '../../lib/geo/mapStore';
import { displayTitle } from '../../lib/significance';
import { ProximityRings } from '../property/ProximityRings';

const LazyPublicMapViewer = React.lazy(() => import('./PublicMapViewer'));

interface ErrorBoundaryState {
  hasError: boolean;
}

class MapErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(err: unknown) {
    console.warn('GIS Map encountered a runtime error; falling back to ProximityRings:', err);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/**
 * Lightweight, zero-overhead Location & Nearby entry point.
 * - If the global GIS feature flag is OFF (`VITE_ENABLE_GIS_MAP=false`), renders
 *   the original `ProximityRings` component immediately.
 * - If this listing has no published GIS map (or its map is disabled), renders
 *   the original `ProximityRings` component seamlessly.
 * - Otherwise, observes viewport intersection and dynamically loads MapLibre +
 *   `PublicMapViewer` only when scrolled near the section, falling back cleanly
 *   to `ProximityRings` on any WebGL or network failure.
 */
export const LazyMapSection: React.FC<{ listing: Listing }> = ({ listing }) => {
  const gisEnabled = isGisMapEnabled();
  const mapOwnerId = resolveMapListingId(listing);
  const { map: publicMap, loading } = usePublicListingMap(mapOwnerId, gisEnabled);

  const hostRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [mapOwnerId]);

  useEffect(() => {
    if (!gisEnabled || inView) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '280px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [gisEnabled, inView]);

  // 1. Instant global kill-switch OR runtime fallback → original view untouched
  if (!gisEnabled || failed) {
    return <ProximityRings listing={listing} />;
  }

  // 2. While checking Firestore for a non-seed listing, show a quiet skeleton only if no legacy data yet
  if (loading && !publicMap) {
    return (
      <div ref={hostRef} className="rounded-2xl border border-[#181512]/10 bg-[#FAF6EE]/60 h-[460px] flex flex-col items-center justify-center gap-3 text-[#6E6559]">
        <span className="w-10 h-10 rounded-full bg-[#9A6B3B]/12 text-[#9A6B3B] flex items-center justify-center animate-pulse">
          <MapPin className="w-5 h-5" />
        </span>
        <span className="text-xs font-mono uppercase tracking-[0.18em]">Loading neighborhood map…</span>
      </div>
    );
  }

  // 3. Listing has no GIS map configured or editor disabled it → legacy ProximityRings + iframe
  if (!publicMap || !publicMap.enabled) {
    return <ProximityRings listing={listing} />;
  }

  const fallback = <ProximityRings listing={listing} />;

  return (
    <div ref={hostRef}>
      {inView ? (
        <MapErrorBoundary fallback={fallback}>
          <Suspense
            fallback={
              <div className="rounded-2xl border border-[#181512]/10 bg-[#FAF6EE]/60 h-[500px] flex flex-col items-center justify-center gap-3 text-[#6E6559]">
                <span className="w-10 h-10 rounded-full bg-[#9A6B3B]/12 text-[#9A6B3B] flex items-center justify-center animate-pulse">
                  <MapPin className="w-5 h-5" />
                </span>
                <span className="text-xs font-mono uppercase tracking-[0.18em]">Initializing interactive GIS map…</span>
              </div>
            }
          >
            <LazyPublicMapViewer
              mapData={publicMap}
              propertyTitle={displayTitle(listing) || listing.title}
              address={listing.location.address || [listing.location.area, listing.location.city].filter(Boolean).join(', ')}
              onFallback={() => setFailed(true)}
            />
          </Suspense>
        </MapErrorBoundary>
      ) : (
        <div className="rounded-2xl border border-[#181512]/10 bg-[#FAF6EE]/60 h-[500px] flex flex-col items-center justify-center gap-3 text-[#6E6559]">
          <MapPin className="w-5 h-5 text-[#9A6B3B]" />
          <span className="text-xs font-mono uppercase tracking-[0.18em]">Interactive Neighborhood Map</span>
        </div>
      )}
    </div>
  );
};
