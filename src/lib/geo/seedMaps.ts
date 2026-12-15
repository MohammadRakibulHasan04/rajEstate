import type { LatLng, ListingMap, MapFeature, PublicListingMap, RouteLeg } from '../../types/geo';
import { closeRing, encodeLatLngPath } from './encoding';
import { buildPublicSnapshot } from './mapModel';
import { estimateDurationS, pathLengthM } from './measure';

/* ------------------------------------------------------------------
   SEED GIS MAPS (Rajshahi, Bangladesh)
   Provides rich, geographically accurate starter maps for the two
   bundled showcase projects (`seed-padma-breeze` & `seed-uposhohor-canopy`).
   Firestore `publicMaps/{id}` always takes precedence once saved.
------------------------------------------------------------------- */

const SEED_TS = '2026-12-15T06:00:00.000Z';

function makeLeg(
  mode: 'walk' | 'drive' | 'cycle',
  waypoints: LatLng[],
  minutesOverride?: number
): RouteLeg {
  const distanceM = Math.max(40, Math.round(pathLengthM(waypoints)));
  const durationS = estimateDurationS(distanceM, mode);
  return {
    mode,
    distanceM,
    durationS,
    path: encodeLatLngPath(waypoints),
    provider: 'manual',
    computedAt: SEED_TS,
    ...(minutesOverride ? { minutesOverride } : {}),
  };
}

function makePlotRing(center: LatLng, halfLat = 0.00016, halfLng = 0.00018): string {
  const pts: LatLng[] = [
    { lat: center.lat - halfLat, lng: center.lng - halfLng },
    { lat: center.lat - halfLat, lng: center.lng + halfLng },
    { lat: center.lat + halfLat, lng: center.lng + halfLng },
    { lat: center.lat + halfLat, lng: center.lng - halfLng },
  ];
  return encodeLatLngPath(closeRing(pts));
}

/* ── Project 1: Padma Breeze Residences (Padma R/A, Chandrima, Rajshahi) ── */

const PB_CENTER: LatLng = { lat: 24.3792, lng: 88.6228 };

const PB_FEATURES: MapFeature[] = [
  {
    id: 'pb-poi-mosque',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3806, lng: 88.6214 } },
    name: 'Padma R/A Central Jame Mosque',
    nameBn: 'পদ্মা আবাসিক কেন্দ্রীয় জামে মসজিদ',
    category: 'mosque',
    description: 'Central residential mosque with spacious prayer hall and ablution courtyard.',
    visible: true,
    order: 0,
    source: { kind: 'manual' },
    primaryMode: 'walk',
    routes: {
      walk: makeLeg(
        'walk',
        [
          PB_CENTER,
          { lat: 24.3792, lng: 88.6219 },
          { lat: 24.3803, lng: 88.6219 },
          { lat: 24.3806, lng: 88.6214 },
        ],
        3
      ),
      cycle: makeLeg(
        'cycle',
        [
          PB_CENTER,
          { lat: 24.3792, lng: 88.6219 },
          { lat: 24.3803, lng: 88.6219 },
          { lat: 24.3806, lng: 88.6214 },
        ],
        2
      ),
    },
  },
  {
    id: 'pb-poi-barind',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3821, lng: 88.6132 } },
    name: 'Barind Medical College & Hospital',
    nameBn: 'বরেন্দ্র মেডিকেল কলেজ ও হাসপাতাল',
    category: 'hospital',
    description: '24/7 emergency care, diagnostics, and specialist outpatient department.',
    visible: true,
    order: 1,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          PB_CENTER,
          { lat: 24.3794, lng: 88.6202 },
          { lat: 24.3812, lng: 88.6185 },
          { lat: 24.3818, lng: 88.6156 },
          { lat: 24.3821, lng: 88.6132 },
        ],
        5
      ),
      cycle: makeLeg(
        'cycle',
        [
          PB_CENTER,
          { lat: 24.3794, lng: 88.6202 },
          { lat: 24.3812, lng: 88.6185 },
          { lat: 24.3821, lng: 88.6132 },
        ],
        7
      ),
      walk: makeLeg(
        'walk',
        [
          PB_CENTER,
          { lat: 24.3794, lng: 88.6202 },
          { lat: 24.3812, lng: 88.6185 },
          { lat: 24.3821, lng: 88.6132 },
        ],
        15
      ),
    },
  },
  {
    id: 'pb-poi-ruet',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3636, lng: 88.6283 } },
    name: 'RUET (Rajshahi Univ. of Engineering & Tech)',
    nameBn: 'রুয়েট (রাজশাহী প্রকৌশল ও প্রযুক্তি বিশ্ববিদ্যালয়)',
    category: 'university',
    description: 'Main campus gate along Dhaka-Rajshahi Highway corridor.',
    visible: true,
    order: 2,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          PB_CENTER,
          { lat: 24.3778, lng: 88.6234 },
          { lat: 24.3736, lng: 88.6248 },
          { lat: 24.3694, lng: 88.6261 },
          { lat: 24.3658, lng: 88.6274 },
          { lat: 24.3636, lng: 88.6283 },
        ],
        6
      ),
      cycle: makeLeg(
        'cycle',
        [
          PB_CENTER,
          { lat: 24.3778, lng: 88.6234 },
          { lat: 24.3736, lng: 88.6248 },
          { lat: 24.3694, lng: 88.6261 },
          { lat: 24.3636, lng: 88.6283 },
        ],
        11
      ),
    },
  },
  {
    id: 'pb-poi-ru',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3688, lng: 88.6376 } },
    name: 'Rajshahi University Main Gate',
    nameBn: 'রাজশাহী বিশ্ববিদ্যালয় প্রধান ফটক',
    category: 'university',
    description: 'Direct access via Vodra & Talaimari connecting avenue.',
    visible: true,
    order: 3,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          PB_CENTER,
          { lat: 24.3772, lng: 88.6244 },
          { lat: 24.3728, lng: 88.6295 },
          { lat: 24.3702, lng: 88.6341 },
          { lat: 24.3688, lng: 88.6376 },
        ],
        7
      ),
      cycle: makeLeg(
        'cycle',
        [
          PB_CENTER,
          { lat: 24.3772, lng: 88.6244 },
          { lat: 24.3728, lng: 88.6295 },
          { lat: 24.3688, lng: 88.6376 },
        ],
        13
      ),
    },
  },
  {
    id: 'pb-poi-rail',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3759, lng: 88.6097 } },
    name: 'Rajshahi Railway Station',
    nameBn: 'রাজশাহী রেলওয়ে স্টেশন',
    category: 'rail',
    description: 'Intercity rail terminal connecting Dhaka, Khulna, and northern routes.',
    visible: true,
    order: 4,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          PB_CENTER,
          { lat: 24.3782, lng: 88.6198 },
          { lat: 24.3768, lng: 88.6161 },
          { lat: 24.3761, lng: 88.6126 },
          { lat: 24.3759, lng: 88.6097 },
        ],
        6
      ),
      cycle: makeLeg(
        'cycle',
        [
          PB_CENTER,
          { lat: 24.3782, lng: 88.6198 },
          { lat: 24.3768, lng: 88.6161 },
          { lat: 24.3759, lng: 88.6097 },
        ],
        10
      ),
    },
  },
  {
    id: 'pb-poi-market',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3746, lng: 88.6196 } },
    name: 'Vodra Mor Daily Market & Commercial Hub',
    nameBn: 'ভদ্রা মোড় বাজার ও বাণিজ্যিক কেন্দ্র',
    category: 'market',
    description: 'Fresh produce market, pharmacies, banks, and daily convenience shops.',
    visible: true,
    order: 5,
    source: { kind: 'manual' },
    primaryMode: 'walk',
    routes: {
      walk: makeLeg(
        'walk',
        [
          PB_CENTER,
          { lat: 24.3775, lng: 88.6224 },
          { lat: 24.3758, lng: 88.6209 },
          { lat: 24.3746, lng: 88.6196 },
        ],
        8
      ),
      drive: makeLeg(
        'drive',
        [
          PB_CENTER,
          { lat: 24.3775, lng: 88.6224 },
          { lat: 24.3758, lng: 88.6209 },
          { lat: 24.3746, lng: 88.6196 },
        ],
        3
      ),
    },
  },
  {
    id: 'pb-ann-road',
    kind: 'annotation',
    geometry: {
      type: 'line',
      path: encodeLatLngPath([
        { lat: 24.3792, lng: 88.6228 },
        { lat: 24.3788, lng: 88.6212 },
        { lat: 24.3781, lng: 88.6194 },
        { lat: 24.3772, lng: 88.6182 },
      ]),
    },
    name: '30 ft Connecting Avenue',
    nameBn: '৩০ ফিট প্রশস্ত সংযোগ সড়ক',
    description: 'Direct paved residential approach road linking Block B to Chandrima & Vodra Mor.',
    style: { color: '#9A6B3B', strokeWidth: 4, labelAlways: false },
    visible: true,
    order: 6,
    source: { kind: 'manual' },
  },
  {
    id: 'pb-ann-park',
    kind: 'annotation',
    geometry: {
      type: 'polygon',
      ring: encodeLatLngPath(
        closeRing([
          { lat: 24.3802, lng: 88.6238 },
          { lat: 24.3802, lng: 88.6251 },
          { lat: 24.3812, lng: 88.6251 },
          { lat: 24.3812, lng: 88.6238 },
        ])
      ),
    },
    name: 'Padma R/A Green Block Park',
    nameBn: 'পদ্মা আবাসিক সবুজ উদ্যান',
    category: 'park',
    description: 'Neighborhood walking loop and open community greenspace.',
    style: { color: '#2F7A52', fillOpacity: 0.24, strokeWidth: 2 },
    visible: true,
    order: 7,
    source: { kind: 'manual' },
  },
];

const PADMA_BREEZE_MAP: ListingMap = {
  schemaVersion: 1,
  enabled: true,
  center: PB_CENTER,
  footprint: makePlotRing(PB_CENTER),
  radiusM: 2500,
  view: {
    zoom: 14.1,
    bearing: 0,
    pitch: 0,
    basemap: 'streets',
    allowSatelliteToggle: true,
  },
  features: PB_FEATURES,
  updatedAt: SEED_TS,
  updatedBy: 'seed',
};

/* ── Project 2: Uposhohor Canopy Heights (Uposhohor Sector 2, Boalia, Rajshahi) ── */

const UC_CENTER: LatLng = { lat: 24.3776, lng: 88.6004 };

const UC_FEATURES: MapFeature[] = [
  {
    id: 'uc-poi-mosque',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3784, lng: 88.6016 } },
    name: 'Uposhohor Sector 2 Jame Mosque',
    nameBn: 'উপশহর সেক্টর ২ জামে মসজিদ',
    category: 'mosque',
    description: 'Quiet neighborhood mosque two minutes from the main gate.',
    visible: true,
    order: 0,
    source: { kind: 'manual' },
    primaryMode: 'walk',
    routes: {
      walk: makeLeg(
        'walk',
        [
          UC_CENTER,
          { lat: 24.3781, lng: 88.6009 },
          { lat: 24.3784, lng: 88.6016 },
        ],
        2
      ),
    },
  },
  {
    id: 'uc-poi-park',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3797, lng: 88.5985 } },
    name: 'Cantonment Park & Green Strip',
    nameBn: 'ক্যান্টনমেন্ট পার্ক ও সবুজ চত্বর',
    category: 'park',
    description: 'Morning jogging strip and tree-shaded family walkway.',
    visible: true,
    order: 1,
    source: { kind: 'manual' },
    primaryMode: 'walk',
    routes: {
      walk: makeLeg(
        'walk',
        [
          UC_CENTER,
          { lat: 24.3788, lng: 88.5996 },
          { lat: 24.3797, lng: 88.5985 },
        ],
        4
      ),
    },
  },
  {
    id: 'uc-poi-school',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3827, lng: 88.5961 } },
    name: 'Rajshahi Cantonment Public School & College',
    nameBn: 'রাজশাহী ক্যান্টনমেন্ট পাবলিক স্কুল ও কলেজ',
    category: 'school',
    description: 'Leading English & Bangla medium institution within short commute.',
    visible: true,
    order: 2,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          UC_CENTER,
          { lat: 24.3795, lng: 88.5992 },
          { lat: 24.3812, lng: 88.5975 },
          { lat: 24.3827, lng: 88.5961 },
        ],
        5
      ),
      cycle: makeLeg(
        'cycle',
        [
          UC_CENTER,
          { lat: 24.3795, lng: 88.5992 },
          { lat: 24.3827, lng: 88.5961 },
        ],
        6
      ),
    },
  },
  {
    id: 'uc-poi-rail',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3759, lng: 88.6097 } },
    name: 'Rajshahi Railway Station',
    nameBn: 'রাজশাহী রেলওয়ে স্টেশন',
    category: 'rail',
    description: 'Central railway hub accessible along Uposhohor–Station Road.',
    visible: true,
    order: 3,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          UC_CENTER,
          { lat: 24.3766, lng: 88.6036 },
          { lat: 24.3761, lng: 88.6068 },
          { lat: 24.3759, lng: 88.6097 },
        ],
        5
      ),
      cycle: makeLeg(
        'cycle',
        [
          UC_CENTER,
          { lat: 24.3766, lng: 88.6036 },
          { lat: 24.3759, lng: 88.6097 },
        ],
        8
      ),
    },
  },
  {
    id: 'uc-poi-market',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3712, lng: 88.6022 } },
    name: 'New Market & Shaheb Bazar',
    nameBn: 'নিউ মার্কেট ও সাহেব বাজার',
    category: 'market',
    description: 'Major city shopping mall, grocery hub, and retail avenue.',
    visible: true,
    order: 4,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          UC_CENTER,
          { lat: 24.3752, lng: 88.6012 },
          { lat: 24.3731, lng: 88.6018 },
          { lat: 24.3712, lng: 88.6022 },
        ],
        6
      ),
      walk: makeLeg(
        'walk',
        [
          UC_CENTER,
          { lat: 24.3752, lng: 88.6012 },
          { lat: 24.3712, lng: 88.6022 },
        ],
        12
      ),
    },
  },
  {
    id: 'uc-poi-rmch',
    kind: 'poi',
    geometry: { type: 'point', at: { lat: 24.3728, lng: 88.5872 } },
    name: 'Rajshahi Medical College Hospital (RMCH)',
    nameBn: 'রাজশাহী মেডিকেল কলেজ হাসপাতাল',
    category: 'hospital',
    description: 'Premier regional tertiary hospital and 24-hour trauma center.',
    visible: true,
    order: 5,
    source: { kind: 'manual' },
    primaryMode: 'drive',
    routes: {
      drive: makeLeg(
        'drive',
        [
          UC_CENTER,
          { lat: 24.3764, lng: 88.5968 },
          { lat: 24.3749, lng: 88.5924 },
          { lat: 24.3728, lng: 88.5872 },
        ],
        8
      ),
      cycle: makeLeg(
        'cycle',
        [
          UC_CENTER,
          { lat: 24.3764, lng: 88.5968 },
          { lat: 24.3728, lng: 88.5872 },
        ],
        12
      ),
    },
  },
];

const UPOSHOHOR_CANOPY_MAP: ListingMap = {
  schemaVersion: 1,
  enabled: true,
  center: UC_CENTER,
  footprint: makePlotRing(UC_CENTER, 0.00017, 0.00019),
  radiusM: 2000,
  view: {
    zoom: 14.3,
    bearing: 0,
    pitch: 0,
    basemap: 'streets',
    allowSatelliteToggle: true,
  },
  features: UC_FEATURES,
  updatedAt: SEED_TS,
  updatedBy: 'seed',
};

export const SEED_DRAFT_MAPS: Record<string, ListingMap> = {
  'seed-padma-breeze': PADMA_BREEZE_MAP,
  'seed-uposhohor-canopy': UPOSHOHOR_CANOPY_MAP,
};

export const SEED_PUBLIC_MAPS: Record<string, PublicListingMap> = {
  'seed-padma-breeze': buildPublicSnapshot(PADMA_BREEZE_MAP),
  'seed-uposhohor-canopy': buildPublicSnapshot(UPOSHOHOR_CANOPY_MAP),
};

export function getSeedDraftMap(listingId?: string): ListingMap | null {
  if (!listingId) return null;
  const hit = SEED_DRAFT_MAPS[listingId];
  return hit ? structuredClone(hit) : null;
}

export function getSeedPublicMap(listingId?: string): PublicListingMap | null {
  if (!listingId) return null;
  const hit = SEED_PUBLIC_MAPS[listingId];
  return hit ? structuredClone(hit) : null;
}
