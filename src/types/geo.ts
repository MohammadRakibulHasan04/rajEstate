import type { NearbyType } from './listing';

/* ------------------------------------------------------------------
   GIS MAP DOMAIN MODEL
   Stored in two separated Firestore collections:
   - `listingMaps/{listingId}` : full admin draft (all POIs, hidden items, internal notes)
   - `publicMaps/{listingId}`  : sanitized public snapshot (visible items only, no notes)

   All polyline / polygon geometries are stored as precision-6 encoded
   strings rather than nested arrays (Firestore prohibits nested arrays).
------------------------------------------------------------------- */

export interface LatLng {
  lat: number;
  lng: number;
}

export type MapGeometry =
  | { type: 'point'; at: LatLng }
  | { type: 'line'; path: string }
  | { type: 'polygon'; ring: string }
  | { type: 'circle'; at: LatLng; radiusM: number };

export type TravelMode = 'walk' | 'drive' | 'cycle';

export type RouteProvider = 'ors' | 'osrm' | 'manual' | 'google' | 'straight';

export interface RouteLeg {
  mode: TravelMode;
  /** Road/path distance in meters. */
  distanceM: number;
  /** Estimated travel duration in seconds. */
  durationS: number;
  /** Precision-6 encoded polyline string (simplified for storage efficiency). */
  path: string;
  provider: RouteProvider;
  computedAt: string;
  /** Editor's manual time correction in minutes (useful for realistic local traffic). */
  minutesOverride?: number;
  /** Marked true automatically when the property pin moves >15 m after calculation. */
  stale?: boolean;
}

export type PoiCategory =
  | NearbyType
  | 'university'
  | 'pharmacy'
  | 'bank'
  | 'restaurant'
  | 'bus-stop'
  | 'rail'
  | 'fuel'
  | 'police'
  | 'govt';

export type FeatureKind = 'poi' | 'annotation';

export type FeatureSourceKind =
  | 'manual'
  | 'osm'
  | 'google'
  | 'basemap-building'
  | 'legacy-import';

export interface FeatureStyle {
  color?: string;
  fillOpacity?: number;
  strokeWidth?: number;
  dashed?: boolean;
  labelAlways?: boolean;
}

export interface MapFeature {
  id: string;
  kind: FeatureKind;
  geometry: MapGeometry;
  /** Primary display name (English). */
  name: string;
  /** Optional Bangla display name (shown alongside English when present). */
  nameBn?: string;
  category?: PoiCategory;
  /** Short public description shown when a visitor selects the feature. */
  description?: string;
  /** Admin-only internal note; stripped before writing to `publicMaps`. */
  note?: string;
  style?: FeatureStyle;
  /** Enlisted flag: true = visible to public visitors; false = draft-only / hidden. */
  visible: boolean;
  /** Manual ordering index controlling visitor list sort order. */
  order: number;
  source: {
    kind: FeatureSourceKind;
    ref?: string;
  };
  /** Precomputed travel pathways from the property center to this feature. */
  routes?: Partial<Record<TravelMode, RouteLeg>>;
  /** Preferred default mode shown first to visitors. */
  primaryMode?: TravelMode;
}

export type PublicMapFeature = Omit<MapFeature, 'note'>;

export type BasemapStyleId = 'streets' | 'light' | 'satellite';

export interface MapViewConfig {
  zoom: number;
  bearing: number;
  pitch: number;
  basemap: BasemapStyleId;
  allowSatelliteToggle?: boolean;
}

export interface ListingMap {
  schemaVersion: 1;
  /** Per-listing reversible switch: if false, visitor view falls back to legacy ProximityRings. */
  enabled: boolean;
  /** Exact property coordinate pin. */
  center: LatLng;
  /** Optional property plot/building outline (precision-6 encoded closed polygon). */
  footprint?: string;
  /** Surrounding neighborhood radius in meters (250–5000). */
  radiusM: number;
  view: MapViewConfig;
  features: MapFeature[];
  updatedAt: string;
  updatedBy: string;
}

export interface PublicListingMap extends Omit<ListingMap, 'features'> {
  features: PublicMapFeature[];
}

export interface DiscoveredPoi {
  ref: string;
  name: string;
  nameBn?: string;
  category: PoiCategory;
  at: LatLng;
  distanceM: number;
  source: 'osm' | 'google';
  addressHint?: string;
}

export interface GeocodeResult {
  label: string;
  sublabel?: string;
  at: LatLng;
}

/* ── Category & Mode Metadata ──────────────────────────────────── */

export interface PoiCategoryMeta {
  id: PoiCategory;
  label: string;
  labelBn: string;
  color: string;
  nearbyType: NearbyType;
}

export const POI_CATEGORIES: Record<PoiCategory, PoiCategoryMeta> = {
  school: { id: 'school', label: 'School', labelBn: 'স্কুল', color: '#2B6CB0', nearbyType: 'school' },
  university: { id: 'university', label: 'University / College', labelBn: 'বিশ্ববিদ্যালয় / কলেজ', color: '#1E4E8C', nearbyType: 'school' },
  hospital: { id: 'hospital', label: 'Hospital / Clinic', labelBn: 'হাসপাতাল / ক্লিনিক', color: '#C53030', nearbyType: 'hospital' },
  pharmacy: { id: 'pharmacy', label: 'Pharmacy', labelBn: 'ফার্মেসি', color: '#D64550', nearbyType: 'hospital' },
  mosque: { id: 'mosque', label: 'Mosque', labelBn: 'মসজিদ', color: '#9A6B3B', nearbyType: 'mosque' },
  market: { id: 'market', label: 'Market / Bazar', labelBn: 'বাজার / মার্কেট', color: '#7B4B94', nearbyType: 'market' },
  park: { id: 'park', label: 'Park / Recreation', labelBn: 'পার্ক / উদ্যান', color: '#2F7A52', nearbyType: 'park' },
  transit: { id: 'transit', label: 'Transit / Hub', labelBn: 'যাতায়াত কেন্দ্র', color: '#475569', nearbyType: 'transit' },
  'bus-stop': { id: 'bus-stop', label: 'Bus Stand', labelBn: 'বাস স্ট্যান্ড', color: '#334155', nearbyType: 'transit' },
  rail: { id: 'rail', label: 'Railway Station', labelBn: 'রেলস্টেশন', color: '#1E293B', nearbyType: 'transit' },
  bank: { id: 'bank', label: 'Bank / ATM', labelBn: 'ব্যাংক / এটিএম', color: '#0F766E', nearbyType: 'other' },
  restaurant: { id: 'restaurant', label: 'Dining / Cafe', labelBn: 'রেস্তোরাঁ', color: '#B45309', nearbyType: 'other' },
  fuel: { id: 'fuel', label: 'Fuel Station', labelBn: 'ফুয়েল স্টেশন', color: '#64748B', nearbyType: 'transit' },
  police: { id: 'police', label: 'Police / Security', labelBn: 'থানা / পুলিশ', color: '#1D4ED8', nearbyType: 'other' },
  govt: { id: 'govt', label: 'Govt. Office', labelBn: 'সরকারি অফিস', color: '#6D4C41', nearbyType: 'other' },
  other: { id: 'other', label: 'Landmark', labelBn: 'ল্যান্ডমার্ক', color: '#5C5346', nearbyType: 'other' },
};

export const POI_CATEGORY_LIST: PoiCategoryMeta[] = Object.values(POI_CATEGORIES);

export const TRAVEL_MODE_META: Record<
  TravelMode,
  { id: TravelMode; label: string; labelBn: string; shortLabel: string; defaultSpeedKmh: number }
> = {
  walk: { id: 'walk', label: 'Walk', labelBn: 'পায়ে হেঁটে', shortLabel: 'Walk', defaultSpeedKmh: 4.5 },
  cycle: { id: 'cycle', label: 'Rickshaw', labelBn: 'রিকশা', shortLabel: 'Rickshaw', defaultSpeedKmh: 12 },
  drive: { id: 'drive', label: 'Drive', labelBn: 'গাড়িতে', shortLabel: 'Drive', defaultSpeedKmh: 24 },
};

export const MAP_LIMITS = {
  MIN_RADIUS_M: 250,
  MAX_RADIUS_M: 5000,
  DEFAULT_RADIUS_M: 1500,
  MAX_DRAFT_FEATURES: 150,
  MAX_PUBLIC_FEATURES: 60,
  MAX_ROUTE_POINTS: 400,
  STALE_MOVE_THRESHOLD_M: 15,
  APPROX_DOC_WARN_BYTES: 700_000,
} as const;

/** Default Rajshahi city center fallback when a listing has no coordinates yet. */
export const DEFAULT_MAP_CENTER: LatLng = {
  lat: 24.3745,
  lng: 88.6042,
};
