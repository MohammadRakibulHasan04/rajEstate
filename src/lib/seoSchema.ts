/* ------------------------------------------------------------------
   PURE SEO METADATA & SCHEMA.ORG JSON-LD BUILDERS
   Pure TypeScript (no DOM, React, or Vite asset imports) so both the
   browser SPA and Vercel serverless endpoints generate identical
   titles, descriptions, canonicals, OG tags, and JSON-LD graphs.
------------------------------------------------------------------- */
import { CATEGORY_LABELS, CONSTRUCTION_LABELS, Listing, ListingCategory } from '../types/listing';
import { Owner } from '../types/owner';
import { formatBdt, formatBdtRange, formatNumber, sqftToSqm } from './format';
import { listingPhotos, parseVideoEmbed } from './media';
import { displayTitle, effectivePrice, hasCustomName, isPriceAsTitle, pricePerSqft, sizeRange, unitStats } from './significance';
import { BRAND, buildHomeJsonLdGraph } from './seoContent';

export const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const ROBOTS_NOINDEX = 'noindex, nofollow, noarchive';

export interface ResolvedSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'article' | 'profile';
  ogImage: string;
  ogImageAlt: string;
  robots: string;
  jsonLd: Record<string, unknown> | null;
}

export function normalizeOrigin(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

export function resolveAbsoluteUrl(urlOrPath: string | undefined, origin: string): string {
  const clean = (urlOrPath || '').trim();
  if (!clean) return origin ? `${origin}${BRAND.ogImagePath}` : BRAND.ogImagePath;
  if (/^https?:\/\//i.test(clean)) return clean;
  if (clean.startsWith('/') && !clean.startsWith('//')) {
    return origin ? `${origin}${clean}` : clean;
  }
  return origin ? `${origin}${BRAND.ogImagePath}` : BRAND.ogImagePath;
}

function truncateText(text: string, max = 158): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= max) return normalized;
  const slice = normalized.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

export function listingLocationParts(listing: Listing): {
  area: string;
  city: string;
  address: string;
  shortLabel: string;
  fullLabel: string;
} {
  const area = listing.location.area?.trim() || '';
  const city = listing.location.city?.trim() || BRAND.primaryCity;
  const address = listing.location.address?.trim() || '';

  const dedup: string[] = [];
  for (const part of [area, city]) {
    if (part && !dedup.some((p) => p.toLowerCase().includes(part.toLowerCase()))) {
      dedup.push(part);
    }
  }
  const shortLabel = dedup.join(', ') || `${BRAND.primaryCity}, ${BRAND.country}`;
  const fullLabel = shortLabel.toLowerCase().includes('bangladesh')
    ? shortLabel
    : `${shortLabel}, ${BRAND.country}`;

  return { area, city, address, shortLabel, fullLabel };
}

export function formatEnglishPrice(listing: Listing): string {
  const p = effectivePrice(listing);
  if (!p.amount) return 'Price on request';
  if (p.maxAmount && p.maxAmount > p.amount) {
    return formatBdtRange(p.amount, p.maxAmount, { bn: false });
  }
  const base = formatBdt(p.amount, { bn: false });
  return p.isFrom ? `From ${base}` : base;
}

function schemaTypeForCategory(category: ListingCategory, kind: Listing['kind']): string {
  if (kind === 'project') return 'ApartmentComplex';
  switch (category) {
    case 'apartment':
    case 'penthouse':
      return 'Apartment';
    case 'duplex':
    case 'house':
      return 'SingleFamilyResidence';
    case 'commercial':
    case 'land':
    default:
      return 'Place';
  }
}

export function buildPropertyAutoTitle(listing: Listing): string {
  const loc = listingLocationParts(listing);
  const categoryLabel = listing.kind === 'project' ? `${CATEGORY_LABELS[listing.category]} Project` : CATEGORY_LABELS[listing.category];
  const priceEn = formatEnglishPrice(listing);
  const bedsPrefix = listing.core.beds ? `${listing.core.beds} Bed ` : '';
  const customName = hasCustomName(listing) ? listing.title.trim() : '';

  if (isPriceAsTitle(listing) || !customName) {
    const headline = `${bedsPrefix}${categoryLabel} in ${loc.shortLabel}`;
    const withPrice = priceEn !== 'Price on request' ? `${headline} · ${priceEn}` : headline;
    return `${withPrice} | ${BRAND.name}`;
  }

  return `${customName} · ${bedsPrefix}${categoryLabel}, ${loc.shortLabel} | ${BRAND.name}`;
}

export function buildPropertyAutoDescription(listing: Listing): string {
  const loc = listingLocationParts(listing);
  const categoryLabel = listing.kind === 'project' ? `${CATEGORY_LABELS[listing.category]} project` : CATEGORY_LABELS[listing.category].toLowerCase();
  const constructionLabel = CONSTRUCTION_LABELS[listing.construction];
  const range = sizeRange(listing);
  const sizeText = range
    ? range.min === range.max
      ? `${formatNumber(range.min)} sq ft`
      : `${formatNumber(range.min)}–${formatNumber(range.max)} sq ft`
    : listing.core.landKatha
      ? `${listing.core.landKatha} katha`
      : '';
  const bedsText = listing.core.beds ? `${listing.core.beds}-bed` : '';
  const priceEn = formatEnglishPrice(listing);
  const pps = pricePerSqft(listing);

  const leadBits = [constructionLabel, bedsText, sizeText, categoryLabel].filter(Boolean).join(' ');
  const priceBits =
    priceEn !== 'Price on request'
      ? ` Price: ${priceEn}${pps ? ` (৳ ${formatNumber(pps)}/sq ft)` : ''}.`
      : '';
  const summarySnippet = listing.summary?.replace(/\s+/g, ' ').trim();

  const composed = `${leadBits} in ${loc.fullLabel}.${priceBits}${
    summarySnippet ? ` ${summarySnippet}` : ` View details, photos, and inquiry options on ${BRAND.name}.`
  }`;

  return truncateText(composed, 160);
}

/** Builds complete SEO metadata + Schema.org JSON-LD graph for a property detail page. */
export function buildPropertySeo(
  listing: Listing,
  owner: Owner | null | undefined,
  rawOrigin: string
): ResolvedSeoMeta {
  const origin = normalizeOrigin(rawOrigin);
  const canonicalUrl = origin ? `${origin}/property/${listing.slug}` : `/property/${listing.slug}`;
  const isPublished = listing.publish === 'published';
  const loc = listingLocationParts(listing);
  const photos = listingPhotos(listing);
  const absoluteImages = photos.map((p) => resolveAbsoluteUrl(p.url, origin));
  const ogImage = absoluteImages[0] || resolveAbsoluteUrl(BRAND.ogImagePath, origin);

  const title = listing.seo?.title?.trim() || buildPropertyAutoTitle(listing);
  const description = listing.seo?.description?.trim() || buildPropertyAutoDescription(listing);
  const propName = displayTitle(listing, false);
  const ogImageAlt = `${propName} — ${CATEGORY_LABELS[listing.category]} in ${loc.fullLabel}`;

  if (!isPublished) {
    return {
      title,
      description,
      canonicalUrl,
      ogType: 'article',
      ogImage,
      ogImageAlt,
      robots: ROBOTS_NOINDEX,
      jsonLd: null,
    };
  }

  const orgId = origin ? `${origin}/#organization` : '#organization';
  const effPrice = effectivePrice(listing);
  const range = sizeRange(listing);
  const stats = listing.kind === 'project' ? unitStats(listing) : null;

  let availability = 'https://schema.org/InStock';
  if (stats && stats.total > 0 && stats.available === 0) {
    availability = 'https://schema.org/SoldOut';
  } else if (listing.construction === 'upcoming') {
    availability = 'https://schema.org/PreOrder';
  }

  const seller: Record<string, unknown> = owner
    ? {
        '@type': owner.type === 'company' ? 'RealEstateAgent' : 'Person',
        name: owner.name,
        ...(origin ? { url: `${origin}/owner/${owner.slug}` } : {}),
      }
    : {
        '@type': 'RealEstateAgent',
        '@id': orgId,
        name: BRAND.name,
        ...(origin ? { url: `${origin}/` } : {}),
      };

  // Price offer (Offer for single fixed price; AggregateOffer for ranges/projects)
  let offers: Record<string, unknown> | undefined;
  if (effPrice.amount > 0) {
    const unitPrices = listing.units.map((u) => u.price).filter((p) => p > 0);
    const maxUnitPrice = unitPrices.length ? Math.max(...unitPrices) : undefined;
    const highPrice = effPrice.maxAmount || (maxUnitPrice && maxUnitPrice > effPrice.amount ? maxUnitPrice : undefined);

    if (highPrice && highPrice > effPrice.amount) {
      offers = {
        '@type': 'AggregateOffer',
        priceCurrency: 'BDT',
        lowPrice: effPrice.amount,
        highPrice,
        ...(stats && stats.total > 0 ? { offerCount: stats.available || stats.total } : {}),
        availability,
        url: canonicalUrl,
        seller,
      };
    } else {
      offers = {
        '@type': 'Offer',
        priceCurrency: 'BDT',
        price: effPrice.amount,
        availability,
        url: canonicalUrl,
        seller,
      };
    }
  }

  const additionalProperty: Record<string, unknown>[] = [];
  if (listing.propertyId) {
    additionalProperty.push({ '@type': 'PropertyValue', name: 'Property ID', value: listing.propertyId });
  }
  additionalProperty.push({
    '@type': 'PropertyValue',
    name: 'Construction Status',
    value: CONSTRUCTION_LABELS[listing.construction],
  });
  const pps = pricePerSqft(listing);
  if (pps) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'Price per sq ft',
      value: pps,
      unitText: 'BDT/sqft',
    });
  }
  if (listing.core.facing) {
    additionalProperty.push({ '@type': 'PropertyValue', name: 'Orientation / Facing', value: listing.core.facing });
  }
  if (listing.core.landKatha) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'Land Area',
      value: listing.core.landKatha,
      unitText: 'katha',
    });
  }
  if (listing.core.parking) {
    additionalProperty.push({ '@type': 'PropertyValue', name: 'Car Parking', value: listing.core.parking });
  }
  if (listing.core.balconies) {
    additionalProperty.push({ '@type': 'PropertyValue', name: 'Balconies', value: listing.core.balconies });
  }
  const completedChecks = (listing.verification ?? []).filter((v) => v.checked && v.label?.trim());
  if (completedChecks.length > 0) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'Initial Verification Checks Completed',
      value: completedChecks.map((v) => v.label.trim()).join(', '),
    });
  }

  const placeEntity: Record<string, unknown> = {
    '@type': schemaTypeForCategory(listing.category, listing.kind),
    name: propName,
    description: listing.summary?.trim() || description,
    url: canonicalUrl,
    ...(listing.propertyId ? { identifier: listing.propertyId } : {}),
    ...(absoluteImages.length ? { image: absoluteImages.slice(0, 10) } : {}),
    address: {
      '@type': 'PostalAddress',
      ...(loc.address ? { streetAddress: loc.address } : {}),
      addressLocality: loc.area ? `${loc.area}, ${loc.city}` : loc.city,
      addressRegion: loc.city === 'Rajshahi' ? BRAND.primaryRegion : loc.city,
      addressCountry: BRAND.countryCode,
    },
    ...(listing.location.geo &&
    Number.isFinite(listing.location.geo.lat) &&
    Number.isFinite(listing.location.geo.lng)
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: listing.location.geo.lat,
            longitude: listing.location.geo.lng,
          },
        }
      : {}),
    ...(range
      ? {
          floorSize: {
            '@type': 'QuantitativeValue',
            ...(range.min === range.max
              ? { value: range.min }
              : { minValue: range.min, maxValue: range.max }),
            unitCode: 'FTK',
            unitText: `sq ft (${formatNumber(sqftToSqm(range.min))} m²)`,
          },
        }
      : {}),
    ...(listing.core.beds ? { numberOfBedrooms: listing.core.beds } : {}),
    ...(listing.core.baths ? { numberOfBathroomsTotal: listing.core.baths } : {}),
    ...(listing.core.floor ? { floorLevel: String(listing.core.floor) } : {}),
    ...(listing.amenities?.length
      ? {
          amenityFeature: listing.amenities
            .filter((a) => a.label?.trim())
            .slice(0, 20)
            .map((a) => ({
              '@type': 'LocationFeatureSpecification',
              name: a.label.trim(),
              value: true,
            })),
        }
      : {}),
    ...(additionalProperty.length ? { additionalProperty } : {}),
  };

  const realEstateListing: Record<string, unknown> = {
    '@type': 'RealEstateListing',
    '@id': `${canonicalUrl}#listing`,
    name: propName,
    description,
    url: canonicalUrl,
    ...(listing.createdAt ? { datePosted: listing.createdAt } : {}),
    ...(listing.updatedAt ? { dateModified: listing.updatedAt } : {}),
    ...(absoluteImages.length ? { image: absoluteImages.slice(0, 10) } : {}),
    ...(offers ? { offers } : {}),
    mainEntity: placeEntity,
    publisher: {
      '@type': 'RealEstateAgent',
      '@id': orgId,
      name: BRAND.name,
      ...(origin ? { url: `${origin}/` } : {}),
    },
  };

  const breadcrumbItems: Record<string, unknown>[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: BRAND.name,
      item: origin ? `${origin}/` : '/',
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Properties',
      item: origin ? `${origin}/properties` : '/properties',
    },
  ];
  if (owner) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: owner.name,
      item: origin ? `${origin}/owner/${owner.slug}` : `/owner/${owner.slug}`,
    });
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name: propName,
    item: canonicalUrl,
  });

  const graph: Record<string, unknown>[] = [
    realEstateListing,
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: breadcrumbItems,
    },
  ];

  // Attach VideoObject schema if listing has a valid overview video
  const video = parseVideoEmbed(listing.media.videoUrl);
  if (video) {
    graph.push({
      '@type': 'VideoObject',
      name: `${propName} — Property Video Tour`,
      description,
      thumbnailUrl: video.thumbnailUrl || ogImage,
      uploadDate: listing.updatedAt || listing.createdAt || new Date().toISOString(),
      contentUrl: video.sourceUrl,
      embedUrl: video.embedUrl,
    });
  }

  return {
    title,
    description,
    canonicalUrl,
    ogType: 'article',
    ogImage,
    ogImageAlt,
    robots: ROBOTS_INDEX,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': graph,
    },
  };
}

/** Builds complete SEO metadata + Schema.org JSON-LD graph for an owner/developer profile page. */
export function buildOwnerSeo(
  owner: Owner,
  ownerListings: Listing[],
  rawOrigin: string
): ResolvedSeoMeta {
  const origin = normalizeOrigin(rawOrigin);
  const canonicalUrl = origin ? `${origin}/owner/${owner.slug}` : `/owner/${owner.slug}`;
  const role = owner.roleLabel?.trim() || (owner.type === 'company' ? 'Real Estate Developer' : 'Property Owner');
  const locPart = owner.location?.trim() ? `, ${owner.location.trim()}` : `, ${BRAND.primaryCity}, ${BRAND.country}`;

  const title = `${owner.name} — ${role}${locPart} | ${BRAND.name}`;
  const description = truncateText(
    owner.bio?.trim() ||
      `Explore ${ownerListings.length > 0 ? `${ownerListings.length} listed` : 'listed'} properties by ${owner.name}${
        owner.location ? ` in ${owner.location}` : ` in ${BRAND.primaryCity}, ${BRAND.country}`
      } on ${BRAND.name}.`,
    160
  );

  const ogImage = resolveAbsoluteUrl(owner.coverUrl || owner.logoUrl || BRAND.ogImagePath, origin);
  const ogImageAlt = `${owner.name} — ${role} on ${BRAND.name}`;

  const sameAs = [owner.website, owner.facebook].filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));
  const entity: Record<string, unknown> = {
    '@type': owner.type === 'company' ? ['RealEstateAgent', 'Organization'] : 'Person',
    '@id': `${canonicalUrl}#owner`,
    name: owner.name,
    description,
    url: canonicalUrl,
    ...(owner.logoUrl ? { image: resolveAbsoluteUrl(owner.logoUrl, origin) } : {}),
    ...(owner.email ? { email: owner.email } : {}),
    ...(owner.phone ? { telephone: owner.phone } : {}),
    ...(owner.establishedYear && owner.type === 'company' ? { foundingDate: String(owner.establishedYear) } : {}),
    ...(owner.address || owner.location
      ? {
          address: {
            '@type': 'PostalAddress',
            ...(owner.address ? { streetAddress: owner.address } : {}),
            addressLocality: owner.location || BRAND.primaryCity,
            addressCountry: BRAND.countryCode,
          },
        }
      : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };

  const graph: Record<string, unknown>[] = [
    entity,
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: BRAND.name, item: origin ? `${origin}/` : '/' },
        { '@type': 'ListItem', position: 2, name: owner.name, item: canonicalUrl },
      ],
    },
  ];

  if (ownerListings.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${canonicalUrl}#listings`,
      name: `Properties by ${owner.name}`,
      numberOfItems: ownerListings.length,
      itemListElement: ownerListings.slice(0, 30).map((l, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: origin ? `${origin}/property/${l.slug}` : `/property/${l.slug}`,
        name: displayTitle(l, false),
      })),
    });
  }

  return {
    title,
    description,
    canonicalUrl,
    ogType: 'profile',
    ogImage,
    ogImageAlt,
    robots: ROBOTS_INDEX,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': graph,
    },
  };
}

/** Builds complete SEO metadata + JSON-LD graph for the homepage including live published listings. */
export function buildHomeSeo(publishedListings: Listing[], rawOrigin: string): ResolvedSeoMeta {
  const origin = normalizeOrigin(rawOrigin);
  const canonicalUrl = origin ? `${origin}/` : '/';
  const baseGraph = buildHomeJsonLdGraph(origin);
  const graphNodes: Record<string, unknown>[] = [...(baseGraph['@graph'] as Record<string, unknown>[])];

  if (publishedListings.length > 0) {
    graphNodes.push({
      '@type': 'ItemList',
      '@id': origin ? `${origin}/#property-catalog` : '#property-catalog',
      name: 'Listed Properties in Rajshahi, Bangladesh',
      numberOfItems: publishedListings.length,
      itemListElement: publishedListings.slice(0, 40).map((l, idx) => {
        const p = effectivePrice(l);
        const loc = listingLocationParts(l);
        return {
          '@type': 'ListItem',
          position: idx + 1,
          url: origin ? `${origin}/property/${l.slug}` : `/property/${l.slug}`,
          name: `${displayTitle(l, false)} — ${loc.shortLabel}${p.amount > 0 ? ` (${formatEnglishPrice(l)})` : ''}`,
        };
      }),
    });
  }

  return {
    title: BRAND.defaultTitle,
    description: BRAND.defaultDescription,
    canonicalUrl,
    ogType: 'website',
    ogImage: resolveAbsoluteUrl(BRAND.ogImagePath, origin),
    ogImageAlt: BRAND.ogImageAlt,
    robots: ROBOTS_INDEX,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': graphNodes,
    },
  };
}

/** Builds SEO metadata + Schema.org CollectionPage / ItemList JSON-LD for the dedicated /properties catalog route. */
export function buildPropertiesCatalogSeo(
  publishedListings: Listing[],
  rawOrigin: string
): ResolvedSeoMeta {
  const origin = normalizeOrigin(rawOrigin);
  const canonicalUrl = origin ? `${origin}/properties` : '/properties';
  const count = publishedListings.length;

  const title = `Properties for Sale in Rajshahi, Bangladesh | ${BRAND.name}`;
  const description = truncateText(
    count > 0
      ? `Browse ${count} curated flats, residential projects, houses, and land in Rajshahi with advanced filters, transparent BDT prices, floor plans, and on-site verification.`
      : `Browse curated flats, residential projects, houses, commercial spaces, and land in Rajshahi, Bangladesh with advanced search and transparent BDT pricing on ${BRAND.name}.`,
    160
  );

  const itemListElement = publishedListings.slice(0, 50).map((l, idx) => {
    const p = effectivePrice(l);
    const loc = listingLocationParts(l);
    return {
      '@type': 'ListItem',
      position: idx + 1,
      url: origin ? `${origin}/property/${l.slug}` : `/property/${l.slug}`,
      name: `${displayTitle(l, false)} — ${loc.shortLabel}${p.amount > 0 ? ` (${formatEnglishPrice(l)})` : ''}`,
    };
  });

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'CollectionPage',
      '@id': `${canonicalUrl}#collection`,
      name: title,
      description,
      url: canonicalUrl,
      inLanguage: ['en', 'bn'],
      mainEntity: {
        '@type': 'ItemList',
        name: 'Listed Properties in Rajshahi, Bangladesh',
        numberOfItems: count,
        itemListElement,
      },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: BRAND.name, item: origin ? `${origin}/` : '/' },
        { '@type': 'ListItem', position: 2, name: 'Properties', item: canonicalUrl },
      ],
    },
  ];

  return {
    title,
    description,
    canonicalUrl,
    ogType: 'website',
    ogImage: resolveAbsoluteUrl(BRAND.ogImagePath, origin),
    ogImageAlt: `Listed Properties in Rajshahi — ${BRAND.name}`,
    robots: ROBOTS_INDEX,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': graph,
    },
  };
}
