import { generatePropertyId } from '../lib/propertyId';

/* ------------------------------------------------------------------
   LISTING MODEL
   A listing is either a single property (one apartment/flat, house or plot) or a
   project (a building containing many units).

   Language convention: names, labels and headings are English; free-text
   descriptions (summary, custom section bodies) are written in Bangla.
------------------------------------------------------------------- */

export type ListingKind = 'single' | 'project';
export type PublishState = 'draft' | 'published' | 'archived';
export type ConstructionState = 'upcoming' | 'ongoing' | 'ready';
export type ListingCategory = 'apartment' | 'duplex' | 'penthouse' | 'house' | 'commercial' | 'land';
export type TitleMode = 'name' | 'price';

export type FactTier = 'signature' | 'defining' | 'reference';

export interface Fact {
  /** Stable key. Known keys (facing, floor, size…) get auto insights. */
  key: string;
  label: string;
  labelBn?: string;
  value: string;
  /** One sentence describing what this fact means for daily life. */
  why?: string;
  tier: FactTier;
}

export type UnitStatus = 'available' | 'booked' | 'sold';

export interface Unit {
  id: string;
  code: string; // e.g. "7A"
  floor: number;
  sizeSqft: number;
  beds: number;
  baths: number;
  balconies: number;
  /** Derived display string mirror of `facings` (e.g. "South, East"). */
  facing: string;
  /** Canonical list of unit orientations (e.g. ["South", "East"]). */
  facings?: string[];
  price: number;
  status: UnitStatus;
  floorPlanUrl?: string;
}

export interface MediaImage {
  url: string;
  caption?: string;
  captionBn?: string;
  room?: string;
}

export interface OverviewVisual {
  id: string;
  /** Heading shown at the top of the visual frame (e.g. "Floor Plan", "Satellite Image"). */
  title: string;
  /** Static image URL or /public path. */
  url: string;
  /** Optional short caption shown beneath the photo frame. */
  caption?: string;
}

/** @deprecated Editorial chapters are no longer edited or displayed. Kept only so legacy documents still type-check. */
export interface StoryChapter {
  kicker: string;
  titleBn: string;
  titleEn: string;
  body: string;
  imageUrl: string;
  layout: 'left' | 'right' | 'full';
}

export type NearbyType = 'school' | 'hospital' | 'mosque' | 'market' | 'park' | 'transit' | 'other';

export type AmenityIconKey =
  | 'elevator'
  | 'security'
  | 'generator'
  | 'gas'
  | 'intercom'
  | 'cctv'
  | 'fire-safety'
  | 'rooftop-garden'
  | 'parking'
  | 'gym'
  | 'pool'
  | 'community-hall'
  | 'prayer-room'
  | 'playground'
  | 'wifi'
  | 'solar'
  | 'water-filter'
  | 'ev-charging'
  | 'concierge'
  | 'balcony'
  | 'air-conditioning'
  | 'sparkles';

export interface AmenityItem {
  label: string;
  icon?: AmenityIconKey;
  detail?: string;
}

export interface NearbyPlace {
  name: string;
  type: NearbyType;
  minutes: number;
  mode: 'walk' | 'drive';
  /** Optional Google Maps link, coordinates, or place text ("To" destination) for legacy route iframe. */
  mapUrl?: string;
}

export interface Milestone {
  label: string;
  date: string; // YYYY-MM
  done: boolean;
}

export interface VerificationEvent {
  id: string;
  /** Verification event label, e.g. "Site Visited", "Seller Identity". */
  label: string;
  /** Whether this verification event is checked / verified. */
  checked: boolean;
  /** Optional short note or remark. */
  note?: string;
  /** Optional date (YYYY-MM-DD). */
  date?: string;
}

export interface CoreSpecs {
  sizeSqft?: number;
  beds?: number;
  baths?: number;
  balconies?: number;
  parking?: number;
  floor?: number;
  totalFloors?: number;
  /** Optional additional floor structure info (e.g. "B+G+9", "2B+G+12"). */
  floorSummary?: string;
  /** Derived display string mirror of `facings` (e.g. "South, East"). */
  facing?: string;
  /** Canonical list of orientations (e.g. ["South", "East"]). */
  facings?: string[];
  landKatha?: number;
  /** Optional expected handover month (YYYY-MM). Omitted when not specified. */
  handover?: string;
}

/**
 * Links a single listing (e.g. one apartment/flat) to the project it belongs to.
 * Only the id is stored; slug/title are resolved at runtime so renaming a
 * project never leaves stale links behind.
 */
export interface ParentLink {
  /** Document id of the project listing. */
  id: string;
  /** Id of the matching row in the project's `units`. This single listing is
   *  the source of truth for unit-level basic info (size, rooms, floor, facing,
   *  price) and syncs those fields to the project's unit row on save. */
  unitId?: string;
}

/* ── Contact ───────────────────────────────────────────────────── */

export interface ListingContact {
  /** Person or desk handling enquiries, e.g. "Rafiq Ahmed". */
  name?: string;
  /** e.g. "Sales Manager" */
  designation?: string;
  /** Agency / developer office, e.g. "Jonopod Properties". */
  company?: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  /** Free text, e.g. "Sat–Thu, 10:00 AM – 7:00 PM". */
  hours?: string;
  /** Sales office / site office address. */
  address?: string;
}

/* ── Page sections ─────────────────────────────────────────────── */

/** Optional, admin-controlled blocks of the public detail page. */
export type BuiltInSectionType = 'specifications' | 'amenities' | 'location' | 'legal' | 'verification' | 'progress' | 'video';

/** Built-in sections that can be synced with a parent multi-unit project on linked single properties. */
export type SyncableSectionType = 'amenities' | 'location' | 'legal' | 'verification' | 'progress';

export interface BuiltInSection {
  id: BuiltInSectionType;
  type: BuiltInSectionType;
  enabled: boolean;
  /** When true on a single property linked to a multi-unit project, this section stays live-synced with the project. */
  syncWithProject?: boolean;
}

/** Free-form block written by the admin (e.g. "Payment Plan"). */
export interface CustomSection {
  id: string;
  type: 'custom';
  enabled: boolean;
  /** Heading (English). */
  title: string;
  /** Body text (Bangla). */
  body: string;
  imageUrl?: string;
}

export type ListingSection = BuiltInSection | CustomSection;

export interface Listing {
  id: string;
  /** Human-readable unique property reference code, e.g. "JNP482915" (3 letters + 6 digits 100000–900000). */
  propertyId?: string;
  slug: string;
  kind: ListingKind;
  /** Set when this listing is one home inside a multi-unit project. */
  parent?: ParentLink;
  /** Document id of the linked Owner (/owners/{ownerId}). Resolved at runtime. */
  ownerId?: string;
  category: ListingCategory;
  publish: PublishState;
  construction: ConstructionState;
  featured: boolean;

  /** Display name (English). */
  title: string;
  /** Controls whether the property displays its name ('name', default) or asking price ('price') as the primary title. */
  titleMode?: TitleMode;
  /** @deprecated Single-language titles are used now; kept for legacy documents. */
  titleBn?: string;
  /** @deprecated No longer edited or displayed. */
  taglineBn?: string;
  /** Property description (Bangla). */
  summary: string;

  location: {
    /** @deprecated Single-language area names are used now. */
    areaBn?: string;
    area: string;
    city: string;
    address: string;
    mapEmbedUrl?: string;
    /** Optional Google Maps link, coordinates, or place text for the property ("From" origin in legacy route iframe). */
    mapFrom?: string;
    /** Optional default destination ("To") Google Maps link, coordinates, or place text for the legacy route iframe. */
    mapTo?: string;
    /** Optional canonical WGS84 property coordinates (synced with GIS Map Studio). */
    geo?: { lat: number; lng: number };
  };

  price: {
    /** Minimum / primary numeric price in BDT. For projects, if > 0 this overrides the lowest available unit price. */
    amount: number;
    /** Optional maximum numeric price in BDT when displaying a price range (e.g. ৳ ১.৮ কোটি – ২.৫ কোটি). */
    maxAmount?: number;
    /** Optional custom formatted price text in Bangla (e.g. "৳ ২.৮৫ কোটি" or "৳ ১.৮ কোটি – ২.৫ কোটি"). */
    label?: string;
    negotiable: boolean;
  };

  core: CoreSpecs;
  facts: Fact[];
  units: Unit[];

  media: {
    hero: MediaImage;
    gallery: MediaImage[];
    floorPlans: MediaImage[];
    satelliteImage?: MediaImage;
    overviewVisuals?: OverviewVisual[];
    videoUrl?: string;
  };

  /** @deprecated Editorial chapters are no longer edited or displayed. */
  chapters?: StoryChapter[];
  nearby: NearbyPlace[];
  amenities: AmenityItem[];
  verification: VerificationEvent[];

  /** Order and visibility of optional page sections. Resolve with `resolveSections()`. */
  sections?: ListingSection[];

  trust: {
    developer: string;
    rajukApproval?: string;
    landTitle?: string;
    milestones: Milestone[];
  };

  contact: ListingContact;

  seo?: {
    title?: string;
    description?: string;
  };

  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export const CATEGORY_LABELS: Record<ListingCategory, string> = {
  apartment: 'Apartment/Flat',
  duplex: 'Duplex',
  penthouse: 'Penthouse',
  house: 'House',
  commercial: 'Commercial',
  land: 'Land',
};

export const CONSTRUCTION_LABELS: Record<ConstructionState, string> = {
  upcoming: 'Upcoming',
  ongoing: 'Under Construction',
  ready: 'Ready to Move',
};

export const NEARBY_LABELS: Record<NearbyType, string> = {
  school: 'School',
  hospital: 'Hospital',
  mosque: 'Mosque',
  market: 'Market',
  park: 'Park',
  transit: 'Transit',
  other: 'Landmark',
};

/** Canonical order of the optional page sections. */
export const BUILT_IN_SECTION_TYPES: BuiltInSectionType[] = [
  'specifications',
  'amenities',
  'location',
  'legal',
  'verification',
  'progress',
  'video',
];

/** Optional sections that support live project sync when a single property is linked to a multi-unit project. */
export const SYNCABLE_SECTION_TYPES: readonly SyncableSectionType[] = [
  'amenities',
  'location',
  'legal',
  'verification',
  'progress',
];

/** Sections switched on for a brand-new listing. The rest can be added from the editor. */
const NEW_LISTING_SECTIONS: ReadonlySet<BuiltInSectionType> = new Set(['video', 'amenities', 'location', 'legal', 'verification']);

export function defaultSectionsForNew(): ListingSection[] {
  return BUILT_IN_SECTION_TYPES.map((type) => ({ id: type, type, enabled: NEW_LISTING_SECTIONS.has(type) }));
}

export function emptyListing(uid = ''): Listing {
  const now = new Date().toISOString();
  return {
    id: '',
    propertyId: generatePropertyId(),
    slug: '',
    kind: 'single',
    category: 'apartment',
    publish: 'draft',
    construction: 'ready',
    featured: false,
    title: '',
    titleMode: 'name',
    summary: '',
    location: { area: '', city: 'Dhaka', address: '' },
    price: { amount: 0, negotiable: false },
    core: {},
    facts: [],
    units: [],
    media: { hero: { url: '' }, gallery: [], floorPlans: [], overviewVisuals: [] },
    nearby: [],
    amenities: [],
    verification: [],
    sections: defaultSectionsForNew(),
    trust: { developer: '', milestones: [] },
    contact: { phone: '' },
    seo: {},
    createdAt: now,
    updatedAt: now,
    createdBy: uid,
  };
}
