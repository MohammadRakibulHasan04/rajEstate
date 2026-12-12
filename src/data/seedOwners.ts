import { Owner } from '../types/owner';

/* ------------------------------------------------------------------
   SEED OWNERS
   Used alongside SEED_LISTINGS as local fallbacks before Firestore is
   populated, and seeded automatically when admins seed initial data.
------------------------------------------------------------------- */

const NOW = '2026-10-24T00:00:00.000Z';

export const SEED_OWNER_BARAKAH: Owner = {
  id: 'seed-owner-barakah',
  slug: 'total-barakah-housing',
  type: 'company',
  name: 'Total Barakah Housing',
  tagline: 'Thoughtful residential architecture across Bashundhara & Uttara',
  roleLabel: 'Real Estate Developer',
  logoUrl: '',
  bio: 'টোটাল বারাকাহ হাউজিং ঢাকার বসুন্ধরা আবাসিক এলাকা ও আশেপাশের অঞ্চলে আধুনিক, টেকসই ও আলো-বাতাসসমৃদ্ধ আবাসিক ভবন নির্মাণে নিবেদিত একটি বিশ্বস্ত ডেভেলপার প্রতিষ্ঠান। সময়মতো হস্তান্তর, স্বচ্ছ কাগজপত্র এবং উচ্চমানের নির্মাণসামগ্রী আমাদের প্রতিটি প্রকল্পের মূল ভিত্তি।',
  verified: true,
  phone: '+880 1581-974033',
  whatsapp: '+880 1581-974033',
  email: 'info@jonopodproperties.com',
  location: 'Bashundhara R/A, Dhaka',
  address: 'Bashundhara Residential Area, Dhaka 1229',
  establishedYear: 2016,
  completedProjects: 12,
  hours: 'Sat–Thu, 10:00 AM – 7:00 PM',
  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const SEED_OWNER_DEMO: Owner = {
  id: 'seed-owner-demo',
  slug: 'demo-developer-ltd',
  type: 'company',
  name: 'Demo Developer Ltd.',
  tagline: 'Contemporary multi-unit residences in Uttara',
  roleLabel: 'Property Developer',
  logoUrl: '',
  bio: 'ডেমো প্রজেক্টের জন্য তৈরি একটি নমুনা রিয়েল এস্টেট কোম্পানি প্রোফাইল। অ্যাডমিন প্যানেল (/manage) থেকে এটি সম্পাদনা বা মুছে ফেলতে পারবেন।',
  verified: true,
  phone: '+880 1581-974033',
  location: 'Uttara, Dhaka',
  address: 'Sector 13, Uttara, Dhaka',
  establishedYear: 2019,
  completedProjects: 6,
  createdAt: NOW,
  updatedAt: NOW,
  createdBy: 'seed',
};

export const SEED_OWNERS: Owner[] = [SEED_OWNER_BARAKAH, SEED_OWNER_DEMO];
