/* ------------------------------------------------------------------
   SHARED SEO & AI/LLM METADATA SOURCE OF TRUTH
   Strictly grounded in the actual Jonopod Properties implementation
   and the homepage Services & Philosophy sections.

   Used by:
   - index.html build transform & static fallbacks (vite.config.ts)
   - Client-side dynamic head & JSON-LD (src/lib/seoSchema.ts, seo.ts)
   - Homepage Market Guide & FAQ (MarketGuideSection.tsx)
   - Vercel serverless SEO/LLM endpoints (api/*)

   Pure TypeScript only (no DOM, React, or Vite asset imports).
------------------------------------------------------------------- */

export const BRAND = {
  name: 'Jonopod Properties',
  nameBn: 'জনপদ প্রপার্টিজ',
  alternateNames: ['জনপদ প্রপার্টিজ', 'Jonopod Properties Rajshahi'],
  slogan: 'Buy with comfort, Be in comfort',
  philosophyEn: 'Transparency and documented process — keeping property information, pricing, and steps clear.',
  philosophyBn: 'আমরা তথ্য, মূল্য ও প্রক্রিয়া, সবকিছু পরিষ্কার রাখার চেষ্টা করি, যাতে কোনো ধাপে আপনাকে অন্ধকারে থাকতে না হয়।',
  email: 'info@jonopodproperties.com',
  phone: '+8801779127520',
  whatsapp: '01581974033',
  primaryCity: 'Rajshahi',
  primaryRegion: 'Rajshahi Division',
  country: 'Bangladesh',
  countryCode: 'BD',
  geo: {
    latitude: 24.3745,
    longitude: 88.6042,
  },
  defaultTitle: 'Jonopod Properties — Real Estate in Rajshahi, Bangladesh',
  defaultDescription:
    'Explore flats, houses, commercial spaces, and land in Rajshahi, Bangladesh with clear BDT prices, real photos, floor plans, and on-site initial verification.',
  shortOgDescription:
    'Curated properties across Rajshahi, Bangladesh — clear BDT prices, organized details, authentic visuals, and on-site initial verification.',
  ogImagePath: '/og-image.webp',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: 'Jonopod Properties — Real Estate in Rajshahi, Bangladesh',
} as const;

export interface ServicePillarSummary {
  id: string;
  title: string;
  description: string;
}

/** Mirrors the 4 core service pillars presented on the homepage. */
export const SERVICE_PILLARS: readonly ServicePillarSummary[] = [
  {
    id: 'rajshahi',
    title: 'Exclusively Focused on Rajshahi',
    description:
      'Focused on Rajshahi and its real estate market, bringing together a curated collection of properties from across the city.',
  },
  {
    id: 'details',
    title: 'Detailed & Organized Information',
    description:
      'Size, BDT price, floor details, orientation, amenities, and nearby schools, hospitals, mosques, and markets organized in one place.',
  },
  {
    id: 'visuals',
    title: 'Authentic Photos & Visuals',
    description:
      'Real property photographs, floor plans, satellite views, and overview videos so buyers know what to expect before visiting.',
  },
  {
    id: 'verification',
    title: 'On-Site Visits & Initial Verification',
    description:
      'Every property is personally listed by our team after on-site visits and preliminary assessments from an engineering perspective.',
  },
] as const;

export interface PropertyCategoryGuide {
  key: string;
  label: string;
  labelBn: string;
  summary: string;
}

/** Matches the exact listing categories supported in the platform data model. */
export const PROPERTY_CATEGORIES_GUIDE: readonly PropertyCategoryGuide[] = [
  {
    key: 'apartment',
    label: 'Apartments / Flats',
    labelBn: 'ফ্ল্যাট ও অ্যাপার্টমেন্ট',
    summary: 'Standalone ready or ongoing flats as well as multi-unit residential projects with unit-by-unit availability.',
  },
  {
    key: 'house',
    label: 'Houses, Duplexes & Penthouses',
    labelBn: 'বাড়ি, ডুপ্লেক্স ও পেন্টহাউস',
    summary: 'Residential homes documented with room counts, floor area, orientation, photos, and location context.',
  },
  {
    key: 'land',
    label: 'Land & Plots',
    labelBn: 'জমি ও প্লট',
    summary: 'Land listings presented with katha measurements, satellite views, nearby landmarks, and asking price in BDT.',
  },
  {
    key: 'commercial',
    label: 'Commercial Spaces',
    labelBn: 'বাণিজ্যিক স্পেস',
    summary: 'Commercial floors and business properties with clear sizing, floor level, and direct inquiry options.',
  },
] as const;

export interface FaqItem {
  id: string;
  question: string;
  questionBn: string;
  answer: string;
  answerBn: string;
}

/**
 * Concise, factual FAQs aligned strictly with our homepage Services section
 * and actual platform features. Rendered visibly in MarketGuideSection AND
 * emitted in homepage FAQPage JSON-LD so visible text and schema match 100%.
 */
export const MARKET_FAQS: readonly FaqItem[] = [
  {
    id: 'what-jonopod-offers',
    question: 'What kind of properties can I find on Jonopod Properties?',
    questionBn: 'জনপদ প্রপার্টিজে কী ধরনের প্রপার্টি পাওয়া যায়?',
    answer:
      'Jonopod Properties focuses on the Rajshahi, Bangladesh real estate market, listing apartments/flats, duplexes, penthouses, houses, commercial spaces, and land. You can browse both individual ready or under-construction properties and multi-unit residential projects.',
    answerBn:
      'জনপদ প্রপার্টিজের মূল ফোকাস রাজশাহী ও এর রিয়েল এস্টেট মার্কেট। এখানে ফ্ল্যাট, ডুপ্লেক্স, পেন্টহাউস, বাড়ি, বাণিজ্যিক স্পেস ও জমি—একক প্রপার্টি এবং মাল্টি-ইউনিট প্রজেক্ট উভয়ই সাজানো থাকে।',
  },
  {
    id: 'how-prices-and-details-are-shown',
    question: 'How are property prices and specifications presented?',
    questionBn: 'প্রপার্টির দাম ও তথ্য কীভাবে সাজানো থাকে?',
    answer:
      'Prices are shown in Bangladeshi Taka (BDT) using standard Lakh (100,000 BDT) and Crore (10,000,000 BDT) formats, alongside whether a price is negotiable or a range across project units. Where floor area (sq ft) and asking price are listed, price per sq ft is shown alongside room counts, floor level, orientation, land size in katha, amenities, and nearby schools, hospitals, and markets.',
    answerBn:
      'মূল্য বাংলাদেশি টাকা (লক্ষ ও কোটি)-তে পরিষ্কারভাবে দেখানো হয়, সাথে আলোচনা সাপেক্ষে কি না বা প্রজেক্টের ইউনিটভিত্তিক মূল্যসীমা উল্লেখ থাকে। এছাড়া আয়তন (স্কয়ার ফিট/কাঠা), তলা, দিক, সুযোগ-সুবিধা এবং কাছাকাছি স্কুল, হাসপাতাল ও বাজারের তথ্য একসাথে দেওয়া থাকে।',
  },
  {
    id: 'visuals-before-visiting',
    question: 'What visuals can I review before visiting a property in person?',
    questionBn: 'সরাসরি সাইট ভিজিটের আগে কী কী ভিজ্যুয়াল দেখা যায়?',
    answer:
      'Listings include real photographs, floor plans, satellite views, and video walkthroughs where available, helping you understand the layout and surroundings before arranging a site visit.',
    answerBn:
      'লিস্টিং অনুযায়ী আসল ছবি, ফ্লোর প্ল্যান, স্যাটেলাইট ভিউ এবং ভিডিও যুক্ত থাকে, যাতে সরাসরি ভিজিটের আগেই প্রপার্টি ও আশপাশের পরিবেশ সম্পর্কে পরিষ্কার ধারণা পাওয়া যায়।',
  },
  {
    id: 'on-site-initial-verification',
    question: 'How does Jonopod Properties list and check properties?',
    questionBn: 'জনপদ প্রপার্টিজ কীভাবে প্রপার্টি লিস্ট ও প্রাথমিক যাচাই করে?',
    answer:
      'Every property is personally listed by our team. Before publishing, we conduct on-site visits and preliminary assessments from an engineering perspective. Each property page transparently displays the specific verification checks completed for that listing, along with developer or owner profile details when linked.',
    answerBn:
      'প্রতিটি প্রপার্টি আমাদের টিম নিজে লিস্ট করে। প্রকাশের আগে আমরা সরাসরি সাইট ভিজিট করি এবং প্রকৌশল দৃষ্টিকোণ থেকে প্রাথমিক যাচাই করি। প্রতিটি প্রপার্টি পেজে কোন কোন যাচাই সম্পন্ন হয়েছে তা স্পষ্টভাবে দেখানো হয়।',
  },
  {
    id: 'how-to-buy-visit-or-sell',
    question: 'How can I arrange a site visit or list my property for sale in Rajshahi?',
    questionBn: 'সাইট ভিজিট বুক করতে বা রাজশাহীতে প্রপার্টি বিক্রি করতে কীভাবে যোগাযোগ করব?',
    answer:
      'On any property page, you can request an in-person site visit, video call walkthrough, or consultation, or contact the listed desk directly by phone, WhatsApp, or email. Property owners and developers who want to sell a flat, house, or land can submit their details through the homepage Contact section.',
    answerBn:
      'যেকোনো প্রপার্টি পেজ থেকে সরাসরি সাইট ভিজিট, ভিডিও কল বা পরামর্শের অনুরোধ পাঠানো যায়, অথবা ফোন, হোয়াটসঅ্যাপ ও ইমেইলে যোগাযোগ করা যায়। ফ্ল্যাট, বাড়ি বা জমি বিক্রি করতে চাইলে হোমপেজের কন্টাক্ট সেকশন থেকে তথ্য জমা দিন।',
  },
] as const;

export const FRONTIER_AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'GoogleOther',
  'Applebot-Extended',
  'DuckAssistBot',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'YouBot',
  'Amazonbot',
  'cohere-ai',
] as const;

/** Build robots.txt welcoming search engines & frontier LLM crawlers while protecting /manage. */
export function buildRobotsTxt(siteOrigin?: string): string {
  const base = siteOrigin ? siteOrigin.replace(/\/+$/, '') : '';
  const lines: string[] = [
    '# Jonopod Properties — Search Engine & AI Search Crawler Policy',
    '',
    'User-agent: *',
    'Allow: /',
    'Disallow: /manage',
    'Disallow: /manage/',
    '',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /manage',
    'Disallow: /manage/',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    'Disallow: /manage',
    'Disallow: /manage/',
    '',
  ];

  for (const bot of FRONTIER_AI_BOTS) {
    lines.push(`User-agent: ${bot}`, 'Allow: /', 'Disallow: /manage', 'Disallow: /manage/', '');
  }

  if (base) {
    lines.push(
      `Sitemap: ${base}/sitemap.xml`,
      `# AI/LLM directory: ${base}/llms.txt`,
      `# Full live property corpus: ${base}/llms-full.txt`,
      `# Public JSON feed: ${base}/properties.json`,
      ''
    );
  }

  return lines.join('\n');
}

/** Build a clean, accurate Organization / RealEstateAgent + WebSite + FAQPage JSON-LD graph. */
export function buildHomeJsonLdGraph(siteOrigin?: string) {
  const base = siteOrigin ? siteOrigin.replace(/\/+$/, '') : '';
  const orgId = base ? `${base}/#organization` : '#organization';
  const websiteId = base ? `${base}/#website` : '#website';
  const faqId = base ? `${base}/#faq` : '#faq';

  const organization: Record<string, unknown> = {
    '@type': ['RealEstateAgent', 'Organization'],
    '@id': orgId,
    name: BRAND.name,
    alternateName: [...BRAND.alternateNames],
    description: BRAND.defaultDescription,
    slogan: BRAND.slogan,
    email: BRAND.email,
    ...(base
      ? {
          url: `${base}/`,
          logo: {
            '@type': 'ImageObject',
            url: `${base}/favicon.png`,
          },
          image: `${base}${BRAND.ogImagePath}`,
        }
      : {}),
    address: {
      '@type': 'PostalAddress',
      addressLocality: BRAND.primaryCity,
      addressRegion: BRAND.primaryRegion,
      addressCountry: BRAND.countryCode,
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: BRAND.geo.latitude,
      longitude: BRAND.geo.longitude,
    },
    areaServed: {
      '@type': 'City',
      name: BRAND.primaryCity,
      containedInPlace: {
        '@type': 'Country',
        name: BRAND.country,
      },
    },
    knowsAbout: [
      'Rajshahi Real Estate Market',
      'Flats and Apartments in Rajshahi, Bangladesh',
      'Houses, Duplexes, Commercial Spaces, and Land in Rajshahi',
      'Property Prices in Bangladesh (BDT)',
      'On-Site Visits and Preliminary Engineering Property Assessment',
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Properties in Rajshahi, Bangladesh',
      itemListElement: PROPERTY_CATEGORIES_GUIDE.map((cat) => ({
        '@type': 'OfferCatalog',
        name: cat.label,
        description: cat.summary,
      })),
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'sales',
      telephone: BRAND.phone,
      email: BRAND.email,
      areaServed: 'BD',
      availableLanguage: ['English', 'Bengali'],
    },
  };

  const website: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': websiteId,
    name: BRAND.name,
    alternateName: BRAND.nameBn,
    description: BRAND.defaultDescription,
    inLanguage: ['en', 'bn'],
    ...(base ? { url: `${base}/` } : {}),
    publisher: { '@id': orgId },
  };

  const faqPage: Record<string, unknown> = {
    '@type': 'FAQPage',
    '@id': faqId,
    ...(base ? { url: `${base}/#market-guide` } : {}),
    mainEntity: MARKET_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [organization, website, faqPage],
  };
}
