import { Owner } from '../types/owner';

/* ------------------------------------------------------------------
   SEED OWNERS (Rajshahi, Bangladesh)
   Used alongside SEED_LISTINGS as local fallbacks before Firestore is
   populated, and seeded automatically when admins seed initial data.
------------------------------------------------------------------- */

const NOW = '2026-12-15T06:00:00.000Z';

export const SEED_OWNER_VARENDRA: Owner = {
  id: 'seed-owner-varendra',
  slug: 'varendra-living-developments',
  type: 'company',
  name: 'Varendra Living Developments Ltd.',
  tagline: 'Thoughtful residential architecture across Padma R/A & Chandrima, Rajshahi',
  roleLabel: 'RDA-Listed Real Estate Developer',
  logoUrl: '',
  coverUrl: '/listings/barakah/front-view.jpg',
  bio: 'বরেন্দ্র লিভিং ডেভেলপমেন্টস লিমিটেড ২০১৭ সাল থেকে রাজশাহীর পদ্মা আবাসিক এলাকা, চন্দ্রিমা ও সপুরা অঞ্চলে আধুনিক, ভূমিকম্প-সহনশীল ও পর্যাপ্ত আলো-বাতাসসমৃদ্ধ আবাসিক ভবন নির্মাণ করে আসছে। আরডিএ অনুমোদিত নকশা, স্বচ্ছ জমির কাগজপত্র, মানসম্মত নির্মাণসামগ্রী এবং নির্ধারিত সময়ে ফ্ল্যাট হস্তান্তর আমাদের প্রতিটি প্রকল্পের মূল অঙ্গীকার।',
  verified: true,
  phone: '+880 1711-842310',
  whatsapp: '+880 1711-842310',
  email: 'sales@varendraliving.com.bd',
  website: 'https://varendraliving.com.bd',
  location: 'Padma R/A, Rajshahi',
  address: 'House 18, Road 4, Padma Residential Area, Chandrima, Rajshahi 6207',
  registrationNo: 'RDA-DEV-2017/042',
  establishedYear: 2017,
  completedProjects: 9,
  hours: 'Sat–Thu, 10:00 AM – 7:00 PM',
  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const SEED_OWNER_PADMA_CREST: Owner = {
  id: 'seed-owner-padma-crest',
  slug: 'padma-crest-builders',
  type: 'company',
  name: 'Padma Crest Builders & Engineers',
  tagline: 'Engineer-led contemporary residences in Uposhohor & Boalia, Rajshahi',
  roleLabel: 'Real Estate Developer',
  logoUrl: '',
  coverUrl: '/listings/barakah/building-design.jpg',
  bio: 'পদ্মা ক্রেস্ট বিল্ডার্স অ্যান্ড ইঞ্জিনিয়ার্স রাজশাহীর উপশহর, বোয়ালিয়া ও কাজলা এলাকায় প্রকৌশলী-পরিচালিত আধুনিক আবাসন প্রকল্প গড়ে তুলছে। ক্রস-ভেন্টিলেশন, সোলার-সমর্থিত কমন পাওয়ার, প্রশস্ত কমিউনিটি স্পেস এবং নথিবদ্ধ হস্তান্তর প্রক্রিয়ার মাধ্যমে আমরা পারিবারিক বসবাসের জন্য নিরাপদ ও দীর্ঘস্থায়ী আবাসন নিশ্চিত করি।',
  verified: true,
  phone: '+880 1715-639420',
  whatsapp: '+880 1715-639420',
  email: 'contact@padmacrest.com.bd',
  website: 'https://padmacrest.com.bd',
  location: 'Uposhohor, Rajshahi',
  address: 'Plot 112, Road 2, Sector 2, Uposhohor Housing Estate, Boalia, Rajshahi 6202',
  registrationNo: 'RDA-DEV-2019/078',
  establishedYear: 2019,
  completedProjects: 6,
  hours: 'Sat–Thu, 9:30 AM – 6:30 PM',
  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const SEED_OWNERS: Owner[] = [SEED_OWNER_VARENDRA, SEED_OWNER_PADMA_CREST];
