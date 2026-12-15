import { Listing, ListingSection, MediaImage, Unit } from '../types/listing';
import { SEED_OWNER_PADMA_CREST, SEED_OWNER_VARENDRA } from './seedOwners';

/* ------------------------------------------------------------------
   SEED LISTINGS (Rajshahi, Bangladesh)
   2 realistic multi-unit residential projects + 3 linked unit pages
   each (8 published listings total):
   1. Padma Breeze Residences (Padma R/A, Rajshahi — Ready)
      - Unit 3A · 1,380 sq ft · 3 Bed · South-East (Available)
      - Unit 5B · 1,520 sq ft · 3 Bed · South (Available)
      - Unit 7A · 1,680 sq ft · 4 Bed · South, East (Available)
   2. Uposhohor Canopy Heights (Uposhohor, Rajshahi — Ongoing)
      - Unit 2B · 1,280 sq ft · 3 Bed · East (Available)
      - Unit 5A · 1,450 sq ft · 3 Bed · South (Available)
      - Unit 8A · 1,620 sq ft · 4 Bed · South, West (Booked)
------------------------------------------------------------------- */

const IMG = '/listings/barakah';
const NOW = '2026-12-15T06:00:00.000Z';

const LINKED_UNIT_SECTIONS: ListingSection[] = [
  { id: 'specifications', type: 'specifications', enabled: true },
  { id: 'amenities', type: 'amenities', enabled: true, syncWithProject: true },
  { id: 'location', type: 'location', enabled: true, syncWithProject: true },
  { id: 'legal', type: 'legal', enabled: true, syncWithProject: true },
  { id: 'verification', type: 'verification', enabled: true, syncWithProject: true },
  { id: 'progress', type: 'progress', enabled: true, syncWithProject: true },
  { id: 'video', type: 'video', enabled: false },
];

const ALL_INTERIOR_GALLERY: MediaImage[] = [
  { url: `${IMG}/drawing.jpg`, room: 'Living', caption: 'Formal drawing room with natural daylight' },
  { url: `${IMG}/dining.jpg`, room: 'Dining', caption: 'Spacious family dining area' },
  { url: `${IMG}/bedroom-1.jpg`, room: 'Bedroom', caption: 'Master bedroom with attached balcony' },
  { url: `${IMG}/bedroom-2.jpg`, room: 'Bedroom', caption: 'Second bedroom with cross-ventilation' },
  { url: `${IMG}/kitchen.jpg`, room: 'Kitchen', caption: 'Modern kitchen with granite counter & exhaust' },
  { url: `${IMG}/bath.jpg`, room: 'Bath', caption: 'Contemporary bathroom with glazed wall tiles' },
  { url: `${IMG}/balcony.jpg`, room: 'Balcony', caption: 'Open balcony overlooking quiet residential street' },
  { url: `${IMG}/front-view.jpg`, room: 'Exterior', caption: 'Building front elevation' },
  { url: `${IMG}/side-view.jpg`, room: 'Exterior', caption: 'Side elevation and corner setback' },
  { url: `${IMG}/bottom-top.jpg`, room: 'Exterior', caption: 'Architectural facade perspective' },
  { url: `${IMG}/main-gate.jpg`, room: 'Exterior', caption: 'Secured main entrance gate and guard post' },
];

function unitGallery(excludeHeroUrl: string): MediaImage[] {
  return ALL_INTERIOR_GALLERY.filter((img) => img.url !== excludeHeroUrl).slice(0, 6);
}

/* ==================================================================
   PROJECT 1: PADMA BREEZE RESIDENCES (Padma R/A, Rajshahi — Ready)
   ================================================================== */

const PADMA_BREEZE_UNITS: Unit[] = [
  {
    id: 'u-pb-3A',
    code: '3A',
    floor: 3,
    sizeSqft: 1380,
    beds: 3,
    baths: 3,
    balconies: 2,
    facing: 'South-East',
    facings: ['South-East'],
    price: 7450000,
    status: 'available',
    floorPlanUrl: `${IMG}/floor-plan.jpg`,
  },
  {
    id: 'u-pb-5B',
    code: '5B',
    floor: 5,
    sizeSqft: 1520,
    beds: 3,
    baths: 3,
    balconies: 3,
    facing: 'South',
    facings: ['South'],
    price: 8500000,
    status: 'available',
    floorPlanUrl: `${IMG}/floor-plan.jpg`,
  },
  {
    id: 'u-pb-7A',
    code: '7A',
    floor: 7,
    sizeSqft: 1680,
    beds: 4,
    baths: 4,
    balconies: 3,
    facing: 'South, East',
    facings: ['South', 'East'],
    price: 9650000,
    status: 'available',
    floorPlanUrl: `${IMG}/floor-plan.jpg`,
  },
];

export const PADMA_BREEZE_PROJECT: Listing = {
  id: 'seed-padma-breeze',
  propertyId: 'JNP412850',
  slug: 'padma-breeze-residences',
  kind: 'project',
  ownerId: SEED_OWNER_VARENDRA.id,
  category: 'apartment',
  publish: 'published',
  construction: 'ready',
  featured: true,

  title: 'Padma Breeze Residences',
  summary:
    'রাজশাহীর অন্যতম পরিকল্পিত ও শান্ত আবাসিক এলাকা পদ্মা আবাসিক (ব্লক বি, রোড ৪)-এ ৬ কাঠা কর্নার প্লটের ওপর নির্মিত আটতলা (G+7) আধুনিক আবাসিক প্রকল্প। দক্ষিণ ও পূর্বমুখী উন্মুক্ত নকশার ফলে প্রতিটি ফ্ল্যাটে সারাদিন পর্যাপ্ত প্রাকৃতিক আলো ও দক্ষিণা বাতাস প্রবাহিত হয়। ৩০ ফিট প্রশস্ত সংযোগ সড়কের পাশে অবস্থিত এই ভবন থেকে রুয়েট, রাজশাহী বিশ্ববিদ্যালয় ও বরেন্দ্র মেডিকেল কলেজ মাত্র কয়েক মিনিটের দূরত্বে। আরডিএ অনুমোদিত ও সম্পূর্ণ প্রস্তুত এই প্রকল্পে এখনই বসবাস শুরু করা সম্ভব।',

  location: {
    area: 'Padma R/A',
    city: 'Rajshahi',
    address: 'Plot 24, Road 4, Block B, Padma Residential Area, Chandrima, Rajshahi 6207',
    mapEmbedUrl: 'https://www.google.com/maps?q=Padma+Residential+Area+Rajshahi+Bangladesh&output=embed',
  },

  price: {
    amount: 7450000,
    maxAmount: 9650000,
    negotiable: true,
  },

  core: {
    totalFloors: 8,
    floorSummary: 'G+7',
    parking: 1,
    landKatha: 6,
    facing: 'South, East',
    facings: ['South', 'East'],
    handover: '2026-09',
  },

  facts: [
    {
      key: 'structure',
      label: 'Structural Design',
      value: 'BNBC 2020 seismic-compliant RCC frame with 60-grade deformed rebar & Sylhet sand',
      tier: 'reference',
    },
    {
      key: 'elevator',
      label: 'Elevator',
      value: '8-passenger European-spec lift with ARD & full generator backup',
      tier: 'reference',
    },
    {
      key: 'flooring',
      label: 'Flooring & Finish',
      value: '24"×24" mirror-polished homogeneous tiles; anti-slip tiles in baths & balconies',
      tier: 'reference',
    },
    {
      key: 'gas-water',
      label: 'Gas & Water Supply',
      value: 'Central reticulated LPG bank, Rajshahi WASA line & dedicated deep tube well',
      tier: 'reference',
    },
    {
      key: 'ceiling',
      label: 'Clear Ceiling Height',
      value: '10 ft clear floor-to-ceiling height',
      tier: 'reference',
    },
  ],

  units: PADMA_BREEZE_UNITS,

  media: {
    hero: { url: `${IMG}/front-view.jpg`, caption: 'Padma Breeze Residences — South-East front elevation' },
    gallery: [
      { url: `${IMG}/side-view.jpg`, room: 'Exterior', caption: 'Corner setback and wide 30 ft approach road view' },
      { url: `${IMG}/main-gate.jpg`, room: 'Exterior', caption: 'Secured entrance gate and reception guard post' },
      { url: `${IMG}/drawing.jpg`, room: 'Living', caption: 'Sunlit formal drawing room in typical residence' },
      { url: `${IMG}/dining.jpg`, room: 'Dining', caption: 'Open-plan family dining space' },
      { url: `${IMG}/bedroom-1.jpg`, room: 'Bedroom', caption: 'Master suite with wide sliding windows' },
      { url: `${IMG}/bedroom-2.jpg`, room: 'Bedroom', caption: 'Secondary bedroom with cross-ventilation' },
      { url: `${IMG}/kitchen.jpg`, room: 'Kitchen', caption: 'Fitted kitchen with granite counter & chimney hood provision' },
      { url: `${IMG}/bath.jpg`, room: 'Bath', caption: 'Modern bathroom with branded sanitary ware' },
      { url: `${IMG}/balcony.jpg`, room: 'Balcony', caption: 'Shaded veranda facing Padma R/A greenery' },
    ],
    floorPlans: [
      { url: `${IMG}/floor-plan.jpg`, caption: 'Typical floor layout · 1,380–1,680 sq ft residences · Padma Breeze' },
    ],
    satelliteImage: {
      url: `${IMG}/satellite-view.jpg`,
      caption: 'পদ্মা আবাসিক এলাকা (ব্লক বি, রোড ৪)-এর স্যাটেলাইট ভিউ, ৩০ ফিট প্রশস্ত সড়ক ও সবুজ পরিপার্শ্ব',
    },
    overviewVisuals: [
      {
        id: 'pb-ov-floorplan',
        title: 'Typical Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: 'Typical floor layout · 3 & 4 bed configurations (1,380–1,680 sq ft)',
      },
      {
        id: 'pb-ov-satellite',
        title: 'Satellite Location View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'পদ্মা আবাসিক এলাকা, রাজশাহী — সংযোগ সড়ক ও আশপাশের আবাসিক পরিবেশ',
      },
    ],
  },

  sections: [
    { id: 'specifications', type: 'specifications', enabled: true },
    { id: 'amenities', type: 'amenities', enabled: true },
    { id: 'location', type: 'location', enabled: true },
    { id: 'legal', type: 'legal', enabled: true },
    { id: 'verification', type: 'verification', enabled: true },
    { id: 'progress', type: 'progress', enabled: true },
    {
      id: 'custom-handover-terms',
      type: 'custom',
      enabled: true,
      title: 'Payment & Handover Terms',
      body: 'ফ্ল্যাটটি সম্পূর্ণ প্রস্তুত থাকায় বুকিং মানি হিসেবে মূল্যের ২০% পরিশোধ করে রেজিস্ট্রেশন প্রক্রিয়া শুরু করা যাবে। অবশিষ্ট অর্থ ব্যাংক হোম লোন (ইস্টার্ন ব্যাংক, ব্র্যাক ব্যাংক, ডিবিএইচ বা আইডিএলসি) অথবা ৬০ দিনের মধ্যে পরিশোধ করে সরাসরি চাবি বুঝে নিতে পারবেন। এককালীন পরিশোধে বিশেষ মূল্যছাড় প্রযোজ্য।',
    },
    { id: 'video', type: 'video', enabled: false },
  ],

  nearby: [
    { name: 'Padma R/A Central Jame Mosque', type: 'mosque', minutes: 3, mode: 'walk' },
    { name: 'Barind Medical College & Hospital', type: 'hospital', minutes: 5, mode: 'drive' },
    { name: 'RUET (Rajshahi Univ. of Engineering & Tech)', type: 'school', minutes: 6, mode: 'drive' },
    { name: 'Rajshahi University Main Gate', type: 'school', minutes: 7, mode: 'drive' },
    { name: 'Rajshahi Railway Station', type: 'transit', minutes: 9, mode: 'drive' },
    { name: 'Padma Garden & Riverbank Promenade', type: 'park', minutes: 10, mode: 'drive' },
  ],

  amenities: [
    { label: 'লিফট', icon: 'elevator', detail: '৮-যাত্রী ধারণক্ষমতাসম্পন্ন আধুনিক প্যাসেঞ্জার লিফট' },
    { label: '২৪/৭ নিরাপত্তা', icon: 'security', detail: 'প্রশিক্ষিত প্রহরী ও নিয়ন্ত্রিত প্রধান গেট' },
    { label: 'জেনারেটর ব্যাকআপ', icon: 'generator', detail: 'লিফট, কমন স্পেস ও প্রতিটি ফ্ল্যাটে স্ট্যান্ডবাই পাওয়ার' },
    { label: 'গ্যাস সংযোগ', icon: 'gas', detail: 'সেন্ট্রাল এলপিজি রেটিকুলেটেড গ্যাস লাইন' },
    { label: 'ইন্টারকম সুবিধা', icon: 'intercom', detail: 'রিসেপশন ও প্রতিটি অ্যাপার্টমেন্টের সাথে সংযুক্ত' },
    { label: 'সিসিটিভি নজরদারি', icon: 'cctv', detail: 'প্রবেশপথ, পার্কিং ও প্রতি তলার লবিতে ক্যামেরা' },
    { label: 'অগ্নি নির্বাপক ব্যবস্থা', icon: 'fire-safety', detail: 'প্রতি তলায় ফায়ার এক্সটিংগুইশার ও হোস রিল' },
    { label: 'রুফটপ গার্ডেন', icon: 'rooftop-garden', detail: 'বসার স্থানসহ সুসজ্জিত সবুজ ছাদ বাগান' },
    { label: 'গাড়ি পার্কিং', icon: 'parking', detail: 'গ্রাউন্ড ফ্লোরে নির্ধারিত ও প্রশস্ত পার্কিং বে' },
    { label: 'বিশুদ্ধ পানির ফিল্টার', icon: 'water-filter', detail: 'গভীর নলকূপ ও কেন্দ্রীয় ফিল্ট্রেশন ব্যবস্থা' },
  ],

  verification: [
    {
      id: 'pb-ver-site',
      label: 'Site Visited',
      checked: true,
      note: 'On-site architectural & engineering inspection completed in Padma R/A, Block B',
      date: '2026-11-18',
    },
    {
      id: 'pb-ver-seller',
      label: 'Developer Identity Verified',
      checked: true,
      note: 'Trade license, RDA developer registration & office credentials confirmed',
      date: '2026-11-18',
    },
    {
      id: 'pb-ver-docs',
      label: 'Ownership & RDA Plan Docs',
      checked: true,
      note: 'RDA building plan (RDA/BP/2023/0418), BS khatian & mutation papers reviewed',
      date: '2026-11-22',
    },
    {
      id: 'pb-ver-measure',
      label: 'Physical Measurement',
      checked: true,
      note: 'Unit floor areas, 10 ft ceiling height & South-East corner exposure verified on site',
      date: '2026-11-22',
    },
  ],

  trust: {
    developer: 'Varendra Living Developments Ltd.',
    rajukApproval: 'RDA Plan Approved · Ref: RDA/BP/2023/0418',
    landTitle: 'Freehold RDA Plot · CS, SA, RS, BS & Namjari Verified',
    milestones: [
      { label: 'Architectural design & RDA plan approval', date: '2023-06', done: true },
      { label: 'Soil test, piling & foundation', date: '2023-12', done: true },
      { label: 'G+7 RCC superstructure completed', date: '2025-05', done: true },
      { label: 'Interior tiles, lift & utility finishing', date: '2026-06', done: true },
      { label: 'Handover ready (Occupancy open)', date: '2026-09', done: true },
    ],
  },

  contact: {
    name: 'Md. Tanvir Hossain',
    designation: 'Senior Property Advisor',
    company: 'Jonopod Properties',
    phone: '+880 1581-974033',
    whatsapp: '+880 1581-974033',
    email: 'info@jonopodproperties.com',
    hours: 'Sat–Thu, 10:00 AM – 7:00 PM',
    address: 'Padma R/A Advisory Desk, Chandrima, Rajshahi 6207',
  },

  seo: {
    title: 'Padma Breeze Residences · Ready 3 & 4 Bed Apartments in Padma R/A, Rajshahi | Jonopod Properties',
    description:
      'Explore ready-to-move 1,380–1,680 sq ft apartments in Padma R/A, Rajshahi from ৳ 74.5 Lakh. RDA-approved G+7 corner residence with 3 available units.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const PADMA_BREEZE_UNIT_3A: Listing = {
  id: 'seed-padma-breeze-3a',
  propertyId: 'JNP412851',
  slug: 'padma-breeze-residences-3a',
  kind: 'single',
  parent: { id: PADMA_BREEZE_PROJECT.id, unitId: 'u-pb-3A' },
  category: 'apartment',
  publish: 'published',
  construction: PADMA_BREEZE_PROJECT.construction,
  featured: false,

  title: 'Padma Breeze Residences · Unit 3A',
  summary:
    'পদ্মা আবাসিক এলাকায় পদ্মা ব্রিজ রেসিডেন্সেসের ৩য় তলায় ১,৩৮০ বর্গফুটের দক্ষিণ-পূর্বমুখী ৩ বেডরুমের প্রস্তুত অ্যাপার্টমেন্ট। প্রতিটি বেডরুমের সাথে পর্যাপ্ত জানালা, ৩টি বাথরুম (২টি সংযুক্ত ও ১টি কমন), ২টি খোলা বারান্দা এবং আলাদা ড্রয়িং-ডাইনিং বিন্যাস রয়েছে। নিচের দিকের তলা হওয়ায় বয়স্ক সদস্য ও ছোট শিশুদের যাতায়াতে অত্যন্ত সুবিধাজনক এবং সকালের মিষ্টি রোদ সরাসরি লিভিং ও মাস্টার বেডরুমে প্রবেশ করে।',

  location: { area: '', city: '', address: '' },
  price: { amount: 7450000, negotiable: true },

  core: {
    sizeSqft: 1380,
    beds: 3,
    baths: 3,
    balconies: 2,
    parking: 1,
    floor: 3,
    totalFloors: 8,
    floorSummary: 'G+7',
    facing: 'South-East',
    facings: ['South-East'],
    handover: '2026-09',
  },

  facts: [
    { key: 'doors', label: 'Main & Internal Doors', value: 'Seasoned Chittagong Teak main door; Mahogany veneer flush internal doors', tier: 'reference' },
    { key: 'kitchen', label: 'Kitchen Finish', value: 'Black granite countertop, stainless double-bowl sink & exhaust fan provision', tier: 'reference' },
    { key: 'ac-provision', label: 'AC & Utility Provision', value: 'Concealed split-AC copper & drain lines in all 3 bedrooms and dining', tier: 'reference' },
  ],

  units: [],

  media: {
    hero: { url: `${IMG}/drawing.jpg`, caption: 'Unit 3A — Bright South-East drawing room' },
    gallery: unitGallery(`${IMG}/drawing.jpg`),
    floorPlans: [{ url: `${IMG}/floor-plan.jpg`, caption: 'Unit 3A layout · 3 Bed · 3 Bath · 1,380 sq ft' }],
    overviewVisuals: [
      {
        id: 'pb-3a-ov-plan',
        title: 'Unit 3A Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: '3rd Floor · 1,380 sq ft · 3 Bed, 3 Bath, 2 Balconies (South-East)',
      },
      {
        id: 'pb-3a-ov-sat',
        title: 'Neighbourhood Satellite View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'পদ্মা আবাসিক এলাকা, ব্লক বি, রোড ৪ — ভবনের অবস্থান ও সংযোগ সড়ক',
      },
    ],
  },

  nearby: [],
  amenities: [],
  verification: [],
  sections: LINKED_UNIT_SECTIONS,
  trust: { developer: '', milestones: [] },
  contact: { phone: '' },

  seo: {
    title: 'Padma Breeze Residences Unit 3A · 1,380 sq ft Ready Flat in Padma R/A, Rajshahi | Jonopod Properties',
    description:
      'Ready 3-bedroom, 3-bath, 1,380 sq ft South-East apartment on the 3rd floor in Padma R/A, Rajshahi at ৳ 74.5 Lakh with dedicated parking.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const PADMA_BREEZE_UNIT_5B: Listing = {
  id: 'seed-padma-breeze-5b',
  propertyId: 'JNP412852',
  slug: 'padma-breeze-residences-5b',
  kind: 'single',
  parent: { id: PADMA_BREEZE_PROJECT.id, unitId: 'u-pb-5B' },
  category: 'apartment',
  publish: 'published',
  construction: PADMA_BREEZE_PROJECT.construction,
  featured: false,

  title: 'Padma Breeze Residences · Unit 5B',
  summary:
    'পদ্মা ব্রিজ রেসিডেন্সেসের ৫ম তলায় ১,৫২০ বর্গফুটের সম্পূর্ণ দক্ষিণমুখী ৩ বেডরুমের পারিবারিক ফ্ল্যাট। প্রশস্ত ফ্যামিলি লিভিং, ৩টি সংযুক্ত মানের বাথরুম, ৩টি বারান্দা এবং আলাদা সার্ভিস বারান্দাসহ রান্নাঘরের কার্যকর বিন্যাস রয়েছে। ৫ম তলার উচ্চতায় রাস্তার ধুলাবালি ও কোলাহল থেকে মুক্ত থেকে সারাবছর খোলা দক্ষিণা বাতাস ও পরিচ্ছন্ন দৃশ্য উপভোগ করা যায়। ফ্ল্যাটটি সম্পূর্ণ প্রস্তুত ও তাৎক্ষণিক হস্তান্তরযোগ্য।',

  location: { area: '', city: '', address: '' },
  price: { amount: 8500000, negotiable: true },

  core: {
    sizeSqft: 1520,
    beds: 3,
    baths: 3,
    balconies: 3,
    parking: 1,
    floor: 5,
    totalFloors: 8,
    floorSummary: 'G+7',
    facing: 'South',
    facings: ['South'],
    handover: '2026-09',
  },

  facts: [
    { key: 'balcony-layout', label: 'Balcony Access', value: 'Three full-width south balconies connected to master, second bed & dining', tier: 'reference' },
    { key: 'sanitary', label: 'Bathrooms & Fittings', value: 'RAK/Cotto sanitary fixtures with concealed hot & cold water mixer lines', tier: 'reference' },
    { key: 'kitchen', label: 'Kitchen & Service Veranda', value: 'Granite slab counter, overhead cabinet space & dedicated washing machine bay', tier: 'reference' },
  ],

  units: [],

  media: {
    hero: { url: `${IMG}/dining.jpg`, caption: 'Unit 5B — Spacious open dining and family living' },
    gallery: unitGallery(`${IMG}/dining.jpg`),
    floorPlans: [{ url: `${IMG}/floor-plan.jpg`, caption: 'Unit 5B layout · 3 Bed · 3 Bath · 1,520 sq ft' }],
    overviewVisuals: [
      {
        id: 'pb-5b-ov-plan',
        title: 'Unit 5B Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: '5th Floor · 1,520 sq ft · 3 Bed, 3 Bath, 3 Balconies (South)',
      },
      {
        id: 'pb-5b-ov-sat',
        title: 'Neighbourhood Satellite View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'পদ্মা আবাসিক এলাকা, রাজশাহী — দক্ষিণমুখী অবস্থান ও খোলা পরিবেশ',
      },
    ],
  },

  nearby: [],
  amenities: [],
  verification: [],
  sections: LINKED_UNIT_SECTIONS,
  trust: { developer: '', milestones: [] },
  contact: { phone: '' },

  seo: {
    title: 'Padma Breeze Residences Unit 5B · 1,520 sq ft South-Facing Flat in Padma R/A, Rajshahi | Jonopod Properties',
    description:
      'Ready 3-bedroom, 3-bath, 3-balcony South-facing 1,520 sq ft apartment on the 5th floor in Padma R/A, Rajshahi at ৳ 85 Lakh.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const PADMA_BREEZE_UNIT_7A: Listing = {
  id: 'seed-padma-breeze-7a',
  propertyId: 'JNP412853',
  slug: 'padma-breeze-residences-7a',
  kind: 'single',
  parent: { id: PADMA_BREEZE_PROJECT.id, unitId: 'u-pb-7A' },
  category: 'apartment',
  publish: 'published',
  construction: PADMA_BREEZE_PROJECT.construction,
  featured: false,

  title: 'Padma Breeze Residences · Unit 7A',
  summary:
    'পদ্মা ব্রিজ রেসিডেন্সেসের ৭ম তলায় ১,৬৮০ বর্গফুটের সিগনেচার কর্নার ৪ বেডরুমের অ্যাপার্টমেন্ট। দক্ষিণ ও পূর্ব দুই দিক খোলা থাকায় পুরো বাসাজুড়ে চমৎকার ক্রস-ভেন্টিলেশন ও প্রাকৃতিক আলো নিশ্চিত হয়েছে। ৪টি বেডরুম, ৪টি বাথরুম, ৩টি প্রশস্ত বারান্দা, ফরমাল ড্রয়িং ও আলাদা ফ্যামিলি লাউঞ্জসহ বড় পরিবারের জন্য আদর্শ। উপরের তলার নিরিবিলি পরিবেশে রাজশাহীর সবুজ দিগন্তের উন্মুক্ত দৃশ্য উপভোগ করা যায়।',

  location: { area: '', city: '', address: '' },
  price: { amount: 9650000, negotiable: true },

  core: {
    sizeSqft: 1680,
    beds: 4,
    baths: 4,
    balconies: 3,
    parking: 1,
    floor: 7,
    totalFloors: 8,
    floorSummary: 'G+7',
    facing: 'South, East',
    facings: ['South', 'East'],
    handover: '2026-09',
  },

  facts: [
    { key: 'layout', label: 'Signature Corner Plan', value: 'Dual-aspect South & East exposure with formal drawing + separate family lounge', tier: 'reference' },
    { key: 'flooring', label: 'Master Suite Finish', value: 'Wood-grain porcelain planks in master bedroom & 24"×24" polished tiles throughout', tier: 'reference' },
    { key: 'windows', label: 'Glazing & Aluminum', value: 'Heavy-gauge bronze anodized sliding aluminum with mosquito mesh track', tier: 'reference' },
  ],

  units: [],

  media: {
    hero: { url: `${IMG}/bedroom-1.jpg`, caption: 'Unit 7A — Sunlit corner master bedroom suite' },
    gallery: unitGallery(`${IMG}/bedroom-1.jpg`),
    floorPlans: [{ url: `${IMG}/floor-plan.jpg`, caption: 'Unit 7A layout · 4 Bed · 4 Bath · 1,680 sq ft' }],
    overviewVisuals: [
      {
        id: 'pb-7a-ov-plan',
        title: 'Unit 7A Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: '7th Floor · 1,680 sq ft · 4 Bed, 4 Bath, 3 Balconies (South & East)',
      },
      {
        id: 'pb-7a-ov-sat',
        title: 'Neighbourhood Satellite View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'পদ্মা আবাসিক এলাকা, রাজশাহী — কর্নার প্লট ও উন্মুক্ত চারপাশ',
      },
    ],
  },

  nearby: [],
  amenities: [],
  verification: [],
  sections: LINKED_UNIT_SECTIONS,
  trust: { developer: '', milestones: [] },
  contact: { phone: '' },

  seo: {
    title: 'Padma Breeze Residences Unit 7A · 1,680 sq ft 4 Bed Corner Flat in Padma R/A, Rajshahi | Jonopod Properties',
    description:
      'Spacious 4-bedroom, 4-bath, 1,680 sq ft South & East corner flat on the 7th floor in Padma R/A, Rajshahi at ৳ 96.5 Lakh. Ready to move.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

/* ==================================================================
   PROJECT 2: UPOSHOHOR CANOPY HEIGHTS (Uposhohor, Rajshahi — Ongoing)
   ================================================================== */

const UPOSHOHOR_CANOPY_UNITS: Unit[] = [
  {
    id: 'u-uc-2B',
    code: '2B',
    floor: 2,
    sizeSqft: 1280,
    beds: 3,
    baths: 2,
    balconies: 2,
    facing: 'East',
    facings: ['East'],
    price: 6450000,
    status: 'available',
    floorPlanUrl: `${IMG}/floor-plan.jpg`,
  },
  {
    id: 'u-uc-5A',
    code: '5A',
    floor: 5,
    sizeSqft: 1450,
    beds: 3,
    baths: 3,
    balconies: 3,
    facing: 'South',
    facings: ['South'],
    price: 7650000,
    status: 'available',
    floorPlanUrl: `${IMG}/floor-plan.jpg`,
  },
  {
    id: 'u-uc-8A',
    code: '8A',
    floor: 8,
    sizeSqft: 1620,
    beds: 4,
    baths: 3,
    balconies: 3,
    facing: 'South, West',
    facings: ['South', 'West'],
    price: 8850000,
    status: 'booked',
    floorPlanUrl: `${IMG}/floor-plan.jpg`,
  },
];

export const UPOSHOHOR_CANOPY_PROJECT: Listing = {
  id: 'seed-uposhohor-canopy',
  propertyId: 'JNP624310',
  slug: 'uposhohor-canopy-heights',
  kind: 'project',
  ownerId: SEED_OWNER_PADMA_CREST.id,
  category: 'apartment',
  publish: 'published',
  construction: 'ongoing',
  featured: true,

  title: 'Uposhohor Canopy Heights',
  summary:
    'রাজশাহী শহরের প্রাণকেন্দ্র উপশহর হাউজিং এস্টেটের সেক্টর ২-এ ৭ কাঠা সবুজঘেরা প্লটের ওপর নির্মাণাধীন নয়তলা (B+G+8) আধুনিক আবাসন প্রকল্প। প্রকৌশলী-তত্ত্বাবধানে নির্মিত এই ভবনে থাকছে বেসমেন্ট ও গ্রাউন্ড ফ্লোর পার্কিং, সোলার-সমর্থিত কমন পাওয়ার, কমিউনিটি হল, নামাজের স্থান এবং সুসজ্জিত ছাদ বাগান। ক্যান্টনমেন্ট পাবলিক স্কুল অ্যান্ড কলেজ, রাজশাহী মেডিকেল কলেজ হাসপাতাল, নিউমার্কেট ও রেলস্টেশন থেকে মাত্র ৫ থেকে ৮ মিনিটের দূরত্বে অবস্থিত। ডিসেম্বর ২০২৭-এ হস্তান্তরের লক্ষ্যমাত্রা নিয়ে ৬ষ্ঠ তলার কাঠামো ইতোমধ্যে সম্পন্ন হয়েছে।',

  location: {
    area: 'Uposhohor',
    city: 'Rajshahi',
    address: 'Plot 88, Road 3, Sector 2, Uposhohor Housing Estate, Boalia, Rajshahi 6202',
    mapEmbedUrl: 'https://www.google.com/maps?q=Uposhohor+Rajshahi+Bangladesh&output=embed',
  },

  price: {
    amount: 6450000,
    maxAmount: 8850000,
    negotiable: true,
  },

  core: {
    totalFloors: 9,
    floorSummary: 'B+G+8',
    parking: 1,
    landKatha: 7,
    facing: 'South, West',
    facings: ['South', 'West'],
    handover: '2027-12',
  },

  facts: [
    {
      key: 'structure',
      label: 'Structure & Materials',
      value: 'BNBC 2020 compliant RCC frame, BSRM/AKS 500W steel & stone-chip concrete',
      tier: 'reference',
    },
    {
      key: 'parking-level',
      label: 'Parking Configuration',
      value: 'Dedicated basement + ground floor driveway with easy turning radius',
      tier: 'reference',
    },
    {
      key: 'solar',
      label: 'Solar & Electrical',
      value: 'Rooftop solar hybrid array for common lights; fire-retardant BRB/BBS cabling',
      tier: 'reference',
    },
    {
      key: 'community',
      label: 'Community Amenities',
      value: 'Rooftop multi-purpose hall, prayer room & shaded children play deck',
      tier: 'reference',
    },
    {
      key: 'water-gas',
      label: 'Water & LPG System',
      value: 'Central LPG cylinder manifold, overhead & underground dual reserve tanks',
      tier: 'reference',
    },
  ],

  units: UPOSHOHOR_CANOPY_UNITS,

  media: {
    hero: { url: `${IMG}/building-design.jpg`, caption: 'Uposhohor Canopy Heights — Architectural elevation' },
    gallery: [
      { url: `${IMG}/bottom-top.jpg`, room: 'Exterior', caption: 'Contemporary vertical facade detailing' },
      { url: `${IMG}/side-view.jpg`, room: 'Exterior', caption: 'Side elevation along tree-lined Uposhohor Sector 2 road' },
      { url: `${IMG}/main-gate.jpg`, room: 'Exterior', caption: 'Gated entrance and reception lobby approach' },
      { url: `${IMG}/drawing.jpg`, room: 'Living', caption: 'Model living room finish specification' },
      { url: `${IMG}/dining.jpg`, room: 'Dining', caption: 'Open family dining and balcony connection' },
      { url: `${IMG}/bedroom-2.jpg`, room: 'Bedroom', caption: 'Airy bedroom with wide louvered shading' },
      { url: `${IMG}/kitchen.jpg`, room: 'Kitchen', caption: 'Modular kitchen layout with stone countertop' },
      { url: `${IMG}/balcony.jpg`, room: 'Balcony', caption: 'Shaded balcony designed for Rajshahi summers' },
    ],
    floorPlans: [
      { url: `${IMG}/floor-plan.jpg`, caption: 'Typical floor layout · 1,280–1,620 sq ft units · Uposhohor Canopy Heights' },
    ],
    satelliteImage: {
      url: `${IMG}/satellite-view.jpg`,
      caption: 'উপশহর সেক্টর ২, বোয়ালিয়া, রাজশাহী — ক্যান্টনমেন্ট পার্ক ও মূল সড়কের কাছাকাছি অবস্থান',
    },
    overviewVisuals: [
      {
        id: 'uc-ov-floorplan',
        title: 'Typical Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: 'B+G+8 typical floor · 3 & 4 bed family layouts (1,280–1,620 sq ft)',
      },
      {
        id: 'uc-ov-satellite',
        title: 'Satellite Location View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'উপশহর হাউজিং এস্টেট, সেক্টর ২, রাজশাহী — শান্ত আবাসিক ব্লক ও সংযোগ সড়ক',
      },
    ],
  },

  sections: [
    { id: 'specifications', type: 'specifications', enabled: true },
    { id: 'amenities', type: 'amenities', enabled: true },
    { id: 'location', type: 'location', enabled: true },
    { id: 'progress', type: 'progress', enabled: true },
    { id: 'legal', type: 'legal', enabled: true },
    { id: 'verification', type: 'verification', enabled: true },
    {
      id: 'custom-installment-plan',
      type: 'custom',
      enabled: true,
      title: 'Installment & Booking Plan',
      body: 'বুকিংয়ের সময় মূল্যের ২৫% ডাউন পেমেন্ট হিসেবে পরিশোধযোগ্য। অবশিষ্ট অর্থ নির্মাণকাজের ধাপ অনুযায়ী ২৪টি সহজ মাসিক কিস্তিতে পরিশোধের সুবিধা রয়েছে। হস্তান্তরের সময় ফ্ল্যাট রেজিস্ট্রেশন ও ব্যাংক হোম লোন প্রক্রিয়ায় আমাদের ডেডিকেটেড টিম সম্পূর্ণ সহায়তা প্রদান করে।',
    },
    { id: 'video', type: 'video', enabled: false },
  ],

  nearby: [
    { name: 'Uposhohor Sector 2 Jame Mosque', type: 'mosque', minutes: 2, mode: 'walk' },
    { name: 'Cantonment Park & Green Strip', type: 'park', minutes: 4, mode: 'walk' },
    { name: 'Rajshahi Cantonment Public School & College', type: 'school', minutes: 5, mode: 'drive' },
    { name: 'Rajshahi Railway Station', type: 'transit', minutes: 6, mode: 'drive' },
    { name: 'New Market & Shaheb Bazar', type: 'market', minutes: 7, mode: 'drive' },
    { name: 'Rajshahi Medical College Hospital (RMCH)', type: 'hospital', minutes: 8, mode: 'drive' },
  ],

  amenities: [
    { label: 'লিফট', icon: 'elevator', detail: 'নিরবচ্ছিন্ন ব্যাকআপসহ আধুনিক প্যাসেঞ্জার লিফট' },
    { label: '২৪/৭ নিরাপত্তা', icon: 'security', detail: 'গেট কন্ট্রোল ও সার্বক্ষণিক নিরাপত্তা প্রহরী' },
    { label: 'জেনারেটর ব্যাকআপ', icon: 'generator', detail: 'কমন জোন ও প্রতি ফ্ল্যাটে জরুরি বিদ্যুৎ ব্যাকআপ' },
    { label: 'গ্যাস সংযোগ', icon: 'gas', detail: 'নিরাপদ কেন্দ্রীয় এলপিজি লাইন ব্যবস্থা' },
    { label: 'সিসিটিভি নজরদারি', icon: 'cctv', detail: 'বেসমেন্ট, গেট ও প্রতিটি ফ্লোর লবিতে ক্যামেরা' },
    { label: 'অগ্নি নির্বাপক ব্যবস্থা', icon: 'fire-safety', detail: 'স্মোক ডিটেক্টর, ফায়ার অ্যালার্ম ও এক্সটিংগুইশার' },
    { label: 'রুফটপ গার্ডেন', icon: 'rooftop-garden', detail: 'গাছপালা ও বসার ব্যবস্থাসহ উন্মুক্ত ছাদ' },
    { label: 'কমিউনিটি হল', icon: 'community-hall', detail: 'পারিবারিক অনুষ্ঠান ও সভার জন্য কমিউনিটি রুম' },
    { label: 'নামাজের স্থান', icon: 'prayer-room', detail: 'ভবনের নিজস্ব শান্তিময় নামাজ ঘর' },
    { label: 'সোলার প্যানেল', icon: 'solar', detail: 'কমন লাইটিং ও পাম্পের জন্য সৌরবিদ্যুৎ সহায়তা' },
  ],

  verification: [
    {
      id: 'uc-ver-site',
      label: 'Site Visited',
      checked: true,
      note: 'Physical site visit conducted in Uposhohor Sector 2; 6th floor slab casting verified',
      date: '2026-12-02',
    },
    {
      id: 'uc-ver-dev',
      label: 'Developer Credentials',
      checked: true,
      note: 'Padma Crest Builders & Engineers registration and past Rajshahi handovers verified',
      date: '2026-12-02',
    },
    {
      id: 'uc-ver-rda',
      label: 'Land & RDA Plan Approval',
      checked: true,
      note: 'RDA plan (RDA/BP/2025/0294), housing estate allotment & BS mutation reviewed',
      date: '2026-12-05',
    },
    {
      id: 'uc-ver-engineering',
      label: 'Structural Progress Check',
      checked: true,
      note: 'Column alignment, curing quality & rebar grade checked from an engineering perspective',
      date: '2026-12-05',
    },
  ],

  trust: {
    developer: 'Padma Crest Builders & Engineers',
    rajukApproval: 'RDA Plan Approved · Ref: RDA/BP/2025/0294',
    landTitle: 'Freehold Housing Estate Plot · RS/BS Khatian & Mutation Clear',
    milestones: [
      { label: 'Architectural design & RDA approval', date: '2025-03', done: true },
      { label: 'Piling & basement foundation', date: '2025-11', done: true },
      { label: 'Superstructure completed up to 6th floor', date: '2026-11', done: true },
      { label: 'Brickwork, plumbing, electrical & tiles', date: '2027-07', done: false },
      { label: 'Final handover & deed registration', date: '2027-12', done: false },
    ],
  },

  contact: {
    name: 'Farhana Yasmin',
    designation: 'Client Advisory Lead',
    company: 'Jonopod Properties',
    phone: '+880 1581-974033',
    whatsapp: '+880 1581-974033',
    email: 'info@jonopodproperties.com',
    hours: 'Sat–Thu, 10:00 AM – 7:00 PM',
    address: 'Uposhohor Advisory Desk, Boalia, Rajshahi 6202',
  },

  seo: {
    title: 'Uposhohor Canopy Heights · Ongoing 3 & 4 Bed Apartments in Uposhohor, Rajshahi | Jonopod Properties',
    description:
      'Explore ongoing 1,280–1,620 sq ft apartments in Sector 2, Uposhohor, Rajshahi from ৳ 64.5 Lakh with 24-month installment plan and Dec 2027 handover.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const UPOSHOHOR_CANOPY_UNIT_2B: Listing = {
  id: 'seed-uposhohor-canopy-2b',
  propertyId: 'JNP624311',
  slug: 'uposhohor-canopy-heights-2b',
  kind: 'single',
  parent: { id: UPOSHOHOR_CANOPY_PROJECT.id, unitId: 'u-uc-2B' },
  category: 'apartment',
  publish: 'published',
  construction: UPOSHOHOR_CANOPY_PROJECT.construction,
  featured: false,

  title: 'Uposhohor Canopy Heights · Unit 2B',
  summary:
    'উপশহর ক্যানোপি হাইটসের ২য় তলায় ১,২৮০ বর্গফুটের পূর্বমুখী ৩ বেডরুমের সুপরিকল্পিত ফ্ল্যাট। ছোট ও মাঝারি পরিবারের দৈনন্দিন প্রয়োজনের কথা ভেবে কোনো জায়গা অপচয় না করে ৩টি বেডরুম, ২টি বাথরুম, ২টি বারান্দা ও আলোময় ড্রয়িং-ডাইনিং সাজানো হয়েছে। পূর্বমুখী হওয়ায় সকালের স্নিগ্ধ রোদ ঘরে আসে এবং দুপুরের পর তাপ কম থাকে। সহজ কিস্তিতে বুকিং দিয়ে এখনই নিজের ফ্ল্যাট নিশ্চিত করার চমৎকার সুযোগ।',

  location: { area: '', city: '', address: '' },
  price: { amount: 6450000, negotiable: true },

  core: {
    sizeSqft: 1280,
    beds: 3,
    baths: 2,
    balconies: 2,
    parking: 1,
    floor: 2,
    totalFloors: 9,
    floorSummary: 'B+G+8',
    facing: 'East',
    facings: ['East'],
    handover: '2027-12',
  },

  facts: [
    { key: 'efficiency', label: 'Space Efficiency', value: 'Compact 3-bed family layout with zero corridor waste and sunlit east facade', tier: 'reference' },
    { key: 'customisation', label: 'Interior Customization', value: 'Tile shade & kitchen cabinet layout customizable before finishing stage', tier: 'reference' },
    { key: 'installment', label: 'Installment Option', value: '25% down payment + 24 monthly installments until Dec 2027 handover', tier: 'reference' },
  ],

  units: [],

  media: {
    hero: { url: `${IMG}/bedroom-2.jpg`, caption: 'Unit 2B — Morning-lit east-facing bedroom' },
    gallery: unitGallery(`${IMG}/bedroom-2.jpg`),
    floorPlans: [{ url: `${IMG}/floor-plan.jpg`, caption: 'Unit 2B layout · 3 Bed · 2 Bath · 1,280 sq ft' }],
    overviewVisuals: [
      {
        id: 'uc-2b-ov-plan',
        title: 'Unit 2B Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: '2nd Floor · 1,280 sq ft · 3 Bed, 2 Bath, 2 Balconies (East)',
      },
      {
        id: 'uc-2b-ov-sat',
        title: 'Neighbourhood Satellite View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'উপশহর সেক্টর ২, বোয়ালিয়া, রাজশাহী — সবুজ আবাসিক পরিবেশ',
      },
    ],
  },

  nearby: [],
  amenities: [],
  verification: [],
  sections: LINKED_UNIT_SECTIONS,
  trust: { developer: '', milestones: [] },
  contact: { phone: '' },

  seo: {
    title: 'Uposhohor Canopy Heights Unit 2B · 1,280 sq ft 3 Bed Flat in Uposhohor, Rajshahi | Jonopod Properties',
    description:
      'Under-construction 1,280 sq ft East-facing 3-bed apartment on the 2nd floor in Sector 2, Uposhohor, Rajshahi at ৳ 64.5 Lakh with installment plan.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const UPOSHOHOR_CANOPY_UNIT_5A: Listing = {
  id: 'seed-uposhohor-canopy-5a',
  propertyId: 'JNP624312',
  slug: 'uposhohor-canopy-heights-5a',
  kind: 'single',
  parent: { id: UPOSHOHOR_CANOPY_PROJECT.id, unitId: 'u-uc-5A' },
  category: 'apartment',
  publish: 'published',
  construction: UPOSHOHOR_CANOPY_PROJECT.construction,
  featured: false,

  title: 'Uposhohor Canopy Heights · Unit 5A',
  summary:
    'উপশহর ক্যানোপি হাইটসের ৫ম তলায় ১,৪৫০ বর্গফুটের দক্ষিণমুখী ৩ বেডরুম ও ৩ বাথরুমের প্রশস্ত অ্যাপার্টমেন্ট। প্রতিটি বেডরুমের সাথে আরামদায়ক অনুপাত, ৩টি খোলা বারান্দা এবং আলাদা ফরমাল ড্রয়িং ও ডাইনিং জোন রাখা হয়েছে। মধ্যম উচ্চতার এই তলায় রাস্তার শব্দ কম পৌঁছায় এবং দক্ষিণা বাতাসে পুরো ফ্ল্যাট স্বাভাবিকভাবে শীতল থাকে। ক্যান্টনমেন্ট স্কুল ও মেডিকেল কলেজের কাছাকাছি পারিবারিক বসবাসের জন্য অত্যন্ত উপযোগী।',

  location: { area: '', city: '', address: '' },
  price: { amount: 7650000, negotiable: true },

  core: {
    sizeSqft: 1450,
    beds: 3,
    baths: 3,
    balconies: 3,
    parking: 1,
    floor: 5,
    totalFloors: 9,
    floorSummary: 'B+G+8',
    facing: 'South',
    facings: ['South'],
    handover: '2027-12',
  },

  facts: [
    { key: 'ventilation', label: 'South Ventilation', value: 'Full south-facing living, dining & master balcony for uninterrupted breeze', tier: 'reference' },
    { key: 'flooring', label: 'Flooring Package', value: '24"×24" polished ceramic tiles with anti-skid bath & veranda tiles', tier: 'reference' },
    { key: 'kitchen', label: 'Kitchen Setup', value: 'Granite counter, exhaust hood ducting & dedicated utility veranda', tier: 'reference' },
  ],

  units: [],

  media: {
    hero: { url: `${IMG}/balcony.jpg`, caption: 'Unit 5A — South-facing airy balcony view' },
    gallery: unitGallery(`${IMG}/balcony.jpg`),
    floorPlans: [{ url: `${IMG}/floor-plan.jpg`, caption: 'Unit 5A layout · 3 Bed · 3 Bath · 1,450 sq ft' }],
    overviewVisuals: [
      {
        id: 'uc-5a-ov-plan',
        title: 'Unit 5A Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: '5th Floor · 1,450 sq ft · 3 Bed, 3 Bath, 3 Balconies (South)',
      },
      {
        id: 'uc-5a-ov-sat',
        title: 'Neighbourhood Satellite View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'উপশহর সেক্টর ২, রাজশাহী — দক্ষিণমুখী অবস্থান ও আশপাশের সড়ক',
      },
    ],
  },

  nearby: [],
  amenities: [],
  verification: [],
  sections: LINKED_UNIT_SECTIONS,
  trust: { developer: '', milestones: [] },
  contact: { phone: '' },

  seo: {
    title: 'Uposhohor Canopy Heights Unit 5A · 1,450 sq ft South-Facing Flat in Uposhohor, Rajshahi | Jonopod Properties',
    description:
      'Ongoing 3-bedroom, 3-bath, 3-balcony South-facing 1,450 sq ft flat on the 5th floor in Uposhohor, Rajshahi at ৳ 76.5 Lakh. Handover Dec 2027.',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const UPOSHOHOR_CANOPY_UNIT_8A: Listing = {
  id: 'seed-uposhohor-canopy-8a',
  propertyId: 'JNP624313',
  slug: 'uposhohor-canopy-heights-8a',
  kind: 'single',
  parent: { id: UPOSHOHOR_CANOPY_PROJECT.id, unitId: 'u-uc-8A' },
  category: 'apartment',
  publish: 'published',
  construction: UPOSHOHOR_CANOPY_PROJECT.construction,
  featured: false,

  title: 'Uposhohor Canopy Heights · Unit 8A',
  summary:
    'উপশহর ক্যানোপি হাইটসের ৮ম তলায় ১,৬২০ বর্গফুটের প্রশস্ত ৪ বেডরুমের উচ্চতলীয় অ্যাপার্টমেন্ট। দক্ষিণ ও পশ্চিমমুখী হওয়ায় দক্ষিণা বাতাসের পাশাপাশি বিকেলের খোলা আকাশ ও সূর্যাস্তের দৃশ্য উপভোগ করা যায়। তাপ নিয়ন্ত্রণের জন্য পশ্চিমের বারান্দায় গভীর সানশেড ও লুভার সংযুক্ত করা হয়েছে। ৩টি বাথরুম, ৩টি বারান্দা ও প্রশস্ত লিভিং-ডাইনিংসহ এই ইউনিটটি বর্তমানে বুকড রয়েছে; সমমানের অন্যান্য ফ্লোরের তথ্যের জন্য যোগাযোগ করুন।',

  location: { area: '', city: '', address: '' },
  price: { amount: 8850000, negotiable: false },

  core: {
    sizeSqft: 1620,
    beds: 4,
    baths: 3,
    balconies: 3,
    parking: 1,
    floor: 8,
    totalFloors: 9,
    floorSummary: 'B+G+8',
    facing: 'South, West',
    facings: ['South', 'West'],
    handover: '2027-12',
  },

  facts: [
    { key: 'shading', label: 'West Heat Protection', value: 'Deep recessed balconies with architectural sun-shading louvers on west facade', tier: 'reference' },
    { key: 'view', label: 'Upper-Floor Panorama', value: 'Unobstructed 8th-floor view across Uposhohor & Cantonment greenery', tier: 'reference' },
    { key: 'status-note', label: 'Unit Reservation Note', value: 'Currently booked; register interest for similar upper-floor releases', tier: 'reference' },
  ],

  units: [],

  media: {
    hero: { url: `${IMG}/side-view.jpg`, caption: 'Unit 8A — High-floor South & West corner exposure' },
    gallery: unitGallery(`${IMG}/side-view.jpg`),
    floorPlans: [{ url: `${IMG}/floor-plan.jpg`, caption: 'Unit 8A layout · 4 Bed · 3 Bath · 1,620 sq ft' }],
    overviewVisuals: [
      {
        id: 'uc-8a-ov-plan',
        title: 'Unit 8A Floor Plan',
        url: `${IMG}/floor-plan.jpg`,
        caption: '8th Floor · 1,620 sq ft · 4 Bed, 3 Bath, 3 Balconies (South & West)',
      },
      {
        id: 'uc-8a-ov-sat',
        title: 'Neighbourhood Satellite View',
        url: `${IMG}/satellite-view.jpg`,
        caption: 'উপশহর সেক্টর ২, রাজশাহী — উপরের তলার উন্মুক্ত পরিপার্শ্ব',
      },
    ],
  },

  nearby: [],
  amenities: [],
  verification: [],
  sections: LINKED_UNIT_SECTIONS,
  trust: { developer: '', milestones: [] },
  contact: { phone: '' },

  seo: {
    title: 'Uposhohor Canopy Heights Unit 8A · 1,620 sq ft 4 Bed Flat in Uposhohor, Rajshahi | Jonopod Properties',
    description:
      '4-bedroom, 3-bath, 1,620 sq ft South & West flat on the 8th floor of Uposhohor Canopy Heights, Rajshahi (৳ 88.5 Lakh).',
  },

  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const SEED_LISTINGS: Listing[] = [
  PADMA_BREEZE_PROJECT,
  PADMA_BREEZE_UNIT_3A,
  PADMA_BREEZE_UNIT_5B,
  PADMA_BREEZE_UNIT_7A,
  UPOSHOHOR_CANOPY_PROJECT,
  UPOSHOHOR_CANOPY_UNIT_2B,
  UPOSHOHOR_CANOPY_UNIT_5A,
  UPOSHOHOR_CANOPY_UNIT_8A,
];
