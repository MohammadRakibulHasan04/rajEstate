/* ------------------------------------------------------------------
   SERVER-SIDE SEO & FRONTIER LLM RENDERERS
   Generates:
   1. XML Sitemap with Google Image Sitemap extensions (/sitemap.xml)
   2. Spec-compliant /llms.txt and comprehensive /llms-full.txt
   3. Clean machine-readable /properties.json feed
   4. Bot-only semantic HTML5 + JSON-LD + OG snapshots for
      /property/:slug and /owner/:slug
------------------------------------------------------------------- */
import { CATEGORY_LABELS, CONSTRUCTION_LABELS, Listing } from '../../src/types/listing';
import { Owner } from '../../src/types/owner';
import { formatBdt, formatNumber, sqftToSqm } from '../../src/lib/format';
import { listingPhotos } from '../../src/lib/media';
import { displayTitle, effectivePrice, priceLabel, pricePerSqft, sizeRange, unitStats } from '../../src/lib/significance';
import { isTopLevel, resolveOwnerListings } from '../../src/lib/hierarchy';
import {
  BRAND,
  MARKET_FAQS,
  PROPERTY_CATEGORIES_GUIDE,
  SERVICE_PILLARS,
} from '../../src/lib/seoContent';
import {
  buildOwnerSeo,
  buildPropertySeo,
  formatEnglishPrice,
  listingLocationParts,
  resolveAbsoluteUrl,
  ROBOTS_NOINDEX,
} from '../../src/lib/seoSchema';

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isoDateOnly(iso?: string): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const m = iso.match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : new Date().toISOString().slice(0, 10);
}

/* ── 1. Dynamic XML Sitemap (with Image Sitemap extensions) ────── */

export function buildSitemapXml(origin: string, listings: Listing[], owners: Owner[]): string {
  const base = origin.replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);

  const entries: string[] = [];

  // Homepage
  entries.push(
    [
      '  <url>',
      `    <loc>${escapeXml(`${base}/`)}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      '    <changefreq>daily</changefreq>',
      '    <priority>1.0</priority>',
      '    <image:image>',
      `      <image:loc>${escapeXml(`${base}${BRAND.ogImagePath}`)}</image:loc>`,
      `      <image:title>${escapeXml(BRAND.defaultTitle)}</image:title>`,
      `      <image:caption>${escapeXml(BRAND.ogImageAlt)}</image:caption>`,
      '    </image:image>',
      '  </url>',
    ].join('\n')
  );

  // Dedicated properties listing catalog
  entries.push(
    [
      '  <url>',
      `    <loc>${escapeXml(`${base}/properties`)}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      '    <changefreq>daily</changefreq>',
      '    <priority>0.95</priority>',
      '  </url>',
    ].join('\n')
  );

  // Published properties
  for (const listing of listings) {
    if (!listing.slug) continue;
    const url = `${base}/property/${encodeURIComponent(listing.slug)}`;
    const lastmod = isoDateOnly(listing.updatedAt || listing.createdAt);
    const priority = listing.featured || isTopLevel(listing) ? '0.9' : '0.8';
    const photos = listingPhotos(listing).slice(0, 8);
    const loc = listingLocationParts(listing);
    const title = displayTitle(listing, false);

    const imageNodes = photos
      .map((p) => {
        const imgLoc = resolveAbsoluteUrl(p.url, base);
        if (!/^https?:\/\//i.test(imgLoc)) return '';
        const cap = p.caption?.trim() || `${title} in ${loc.fullLabel}`;
        return [
          '    <image:image>',
          `      <image:loc>${escapeXml(imgLoc)}</image:loc>`,
          `      <image:title>${escapeXml(`${title} — ${loc.shortLabel}`)}</image:title>`,
          `      <image:caption>${escapeXml(cap)}</image:caption>`,
          '    </image:image>',
        ].join('\n');
      })
      .filter(Boolean);

    entries.push(
      [
        '  <url>',
        `    <loc>${escapeXml(url)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        '    <changefreq>weekly</changefreq>',
        `    <priority>${priority}</priority>`,
        ...imageNodes,
        '  </url>',
      ].join('\n')
    );
  }

  // Public owners & developers
  for (const owner of owners) {
    if (!owner.slug) continue;
    const url = `${base}/owner/${encodeURIComponent(owner.slug)}`;
    const lastmod = isoDateOnly(owner.updatedAt || owner.createdAt);
    entries.push(
      [
        '  <url>',
        `    <loc>${escapeXml(url)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        '    <changefreq>weekly</changefreq>',
        '    <priority>0.7</priority>',
        '  </url>',
      ].join('\n')
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

/* ── 2. Dynamic /llms.txt and /llms-full.txt ───────────────────── */

function computeMarketStatsLines(listings: Listing[]): string[] {
  const priced = listings
    .map((l) => ({ l, p: effectivePrice(l), pps: pricePerSqft(l), loc: listingLocationParts(l) }))
    .filter((x) => x.p.amount > 0);

  if (priced.length === 0) return [];

  const amounts = priced.map((x) => x.p.amount);
  const minAmt = Math.min(...amounts);
  const maxAmt = Math.max(...amounts);
  const ppsList = priced.map((x) => x.pps).filter((n): n is number => n !== null && n > 0);

  const lines: string[] = [
    '## Live Market Price Snapshot (From Current Published Inventory)',
    `- Active Published Listings: ${listings.length}`,
    `- Asking Price Range (BDT): ${formatBdt(minAmt, { bn: false })} to ${formatBdt(maxAmt, { bn: false })} (${formatNumber(minAmt)} – ${formatNumber(maxAmt)} BDT)`,
  ];

  if (ppsList.length > 0) {
    const minPps = Math.min(...ppsList);
    const maxPps = Math.max(...ppsList);
    const avgPps = Math.round(ppsList.reduce((a, b) => a + b, 0) / ppsList.length);
    lines.push(
      `- Price per Square Foot Range: ৳ ${formatNumber(minPps)} – ৳ ${formatNumber(maxPps)}/sq ft (Avg: ৳ ${formatNumber(avgPps)}/sq ft)`
    );
  }

  // Group by city and areas actually present in live published listings
  const byCity = new Map<string, number>();
  const activeAreas = new Set<string>();
  for (const l of listings) {
    const city = l.location.city?.trim() || BRAND.primaryCity;
    byCity.set(city, (byCity.get(city) ?? 0) + 1);
    const area = l.location.area?.trim();
    if (area) activeAreas.add(`${area}, ${city}`);
  }
  const cityBreakdown = Array.from(byCity.entries())
    .map(([city, count]) => `${city} (${count})`)
    .join(', ');
  lines.push(`- Cities with Published Listings: ${cityBreakdown}`);
  if (activeAreas.size > 0) {
    lines.push(`- Active Listing Areas: ${Array.from(activeAreas).join(', ')}`);
  }
  lines.push('');

  return lines;
}

export function buildLlmsMarkdown(
  origin: string,
  listings: Listing[],
  owners: Owner[],
  ownersById: Map<string, Owner>,
  full: boolean
): string {
  const base = origin.replace(/\/+$/, '');
  const nowIso = new Date().toISOString().slice(0, 10);

  const lines: string[] = [
    `# ${BRAND.name} (${BRAND.nameBn})`,
    '',
    `> ${BRAND.defaultDescription}`,
    '',
    `Last updated: ${nowIso}`,
    '',
    '## About Jonopod Properties',
    `- **Name**: ${BRAND.name} (${BRAND.nameBn})`,
    `- **Focus Market**: ${BRAND.primaryCity}, ${BRAND.primaryRegion}, ${BRAND.country}`,
    `- **Philosophy**: ${BRAND.philosophyEn}`,
    `- **Slogan**: ${BRAND.slogan}`,
    `- **Pricing Currency & Units**: Bangladeshi Taka (BDT / ৳); 1 Lakh = 100,000 BDT; 1 Crore = 10,000,000 BDT; 1 Katha = 720 sq ft`,
    `- **Contact Email**: ${BRAND.email}`,
    `- **Homepage**: ${base}/`,
    `- **XML Sitemap**: ${base}/sitemap.xml`,
    `- **Public JSON Feed**: ${base}/properties.json`,
    ...(!full ? [`- **Full Property Corpus**: ${base}/llms-full.txt`] : []),
    '',
    '## How We Work',
    ...SERVICE_PILLARS.map((s) => `- **${s.title}**: ${s.description}`),
    '',
    ...computeMarketStatsLines(listings),
    '## Property Categories',
    ...PROPERTY_CATEGORIES_GUIDE.map((c) => `- **${c.label}** (${c.labelBn}): ${c.summary}`),
    '',
    '## Published Properties',
  ];

  for (const listing of listings) {
    const url = `${base}/property/${listing.slug}`;
    const loc = listingLocationParts(listing);
    const priceEn = formatEnglishPrice(listing);
    const pps = pricePerSqft(listing);
    const range = sizeRange(listing);
    const sizeText = range
      ? range.min === range.max
        ? `${formatNumber(range.min)} sq ft`
        : `${formatNumber(range.min)}–${formatNumber(range.max)} sq ft`
      : listing.core.landKatha
        ? `${listing.core.landKatha} katha`
        : '';
    const bits = [
      listing.kind === 'project' ? `${CATEGORY_LABELS[listing.category]} Project` : CATEGORY_LABELS[listing.category],
      CONSTRUCTION_LABELS[listing.construction],
      loc.fullLabel,
      priceEn,
      pps ? `৳ ${formatNumber(pps)}/sq ft` : '',
      sizeText,
      listing.core.beds ? `${listing.core.beds} bed` : '',
      listing.core.baths ? `${listing.core.baths} bath` : '',
    ].filter(Boolean);

    lines.push(`- [${displayTitle(listing, false)}](${url}): ${bits.join(' | ')}`);
  }

  if (owners.length > 0) {
    lines.push('', '## Listed Developers & Property Owners');
    for (const owner of owners) {
      const url = `${base}/owner/${owner.slug}`;
      const count = resolveOwnerListings(listings, owner.id).length;
      const bits = [
        owner.roleLabel || (owner.type === 'company' ? 'Real Estate Company' : 'Property Owner'),
        owner.location || BRAND.primaryCity,
        owner.verified ? 'Verified' : '',
        `${count} published ${count === 1 ? 'listing' : 'listings'}`,
      ].filter(Boolean);
      lines.push(`- [${owner.name}](${url}): ${bits.join(' | ')}`);
    }
  }

  if (!full) {
    lines.push(
      '',
      '## Key Questions Answered',
      ...MARKET_FAQS.map((f) => `- **${f.question}** — ${f.answer}`),
      ''
    );
    return lines.join('\n');
  }

  /* ── Full Corpus Section (/llms-full.txt) ── */
  lines.push('', '---', '', '## Detailed Property Records');

  for (const listing of listings) {
    const url = `${base}/property/${listing.slug}`;
    const loc = listingLocationParts(listing);
    const p = effectivePrice(listing);
    const pps = pricePerSqft(listing);
    const range = sizeRange(listing);
    const owner = listing.ownerId ? ownersById.get(listing.ownerId) : undefined;
    const stats = listing.kind === 'project' ? unitStats(listing) : null;
    const verifiedChecks = (listing.verification ?? []).filter((v) => v.checked);

    lines.push(
      '',
      `### ${displayTitle(listing, false)}`,
      `- **URL**: ${url}`,
      ...(listing.propertyId ? [`- **Property ID**: ${listing.propertyId}`] : []),
      `- **Type**: ${listing.kind === 'project' ? `${CATEGORY_LABELS[listing.category]} (Multi-Unit Project)` : CATEGORY_LABELS[listing.category]}`,
      `- **Construction Status**: ${CONSTRUCTION_LABELS[listing.construction]}${listing.core.handover ? ` (Handover: ${listing.core.handover})` : ''}`,
      `- **Location**: ${[loc.address, loc.area, loc.city, BRAND.country].filter(Boolean).join(', ')}`,
      `- **Price (English)**: ${formatEnglishPrice(listing)}${p.amount > 0 ? ` (${formatNumber(p.amount)} BDT${p.maxAmount ? ` – ${formatNumber(p.maxAmount)} BDT` : ''})` : ''}${listing.price.negotiable ? ' [Negotiable]' : ''}`,
      `- **Price (Bangla)**: ${priceLabel(listing, true)}`,
      ...(pps ? [`- **Price per sq ft**: ৳ ${formatNumber(pps)} BDT/sq ft`] : []),
      ...(range
        ? [
            `- **Floor Area**: ${
              range.min === range.max
                ? `${formatNumber(range.min)} sq ft (${formatNumber(sqftToSqm(range.min))} m²)`
                : `${formatNumber(range.min)}–${formatNumber(range.max)} sq ft`
            }`,
          ]
        : []),
      ...(listing.core.landKatha ? [`- **Land Area**: ${listing.core.landKatha} katha (~${formatNumber(Math.round(listing.core.landKatha * 720))} sq ft)`] : []),
      ...(listing.core.beds || listing.core.baths || listing.core.balconies
        ? [
            `- **Rooms**: ${[
              listing.core.beds ? `${listing.core.beds} Bedrooms` : '',
              listing.core.baths ? `${listing.core.baths} Bathrooms` : '',
              listing.core.balconies ? `${listing.core.balconies} Balconies` : '',
            ]
              .filter(Boolean)
              .join(', ')}`,
          ]
        : []),
      ...(listing.core.floor
        ? [`- **Floor**: ${listing.core.floor}${listing.core.totalFloors ? ` of ${listing.core.totalFloors} floors` : ''}`]
        : listing.core.totalFloors
          ? [`- **Total Floors**: ${listing.core.totalFloors}${listing.core.floorSummary ? ` (${listing.core.floorSummary})` : ''}`]
          : []),
      ...(listing.core.facing ? [`- **Facing / Orientation**: ${listing.core.facing}`] : []),
      ...(listing.core.parking ? [`- **Car Parking**: ${listing.core.parking} dedicated`] : []),
      ...(owner ? [`- **Developer / Owner**: [${owner.name}](${base}/owner/${owner.slug})`] : listing.trust.developer ? [`- **Developer**: ${listing.trust.developer}`] : []),
      ...(listing.summary ? [`- **Description**: ${listing.summary.replace(/\s+/g, ' ').trim()}`] : [])
    );

    if (listing.amenities.length > 0) {
      lines.push(`- **Amenities**: ${listing.amenities.map((a) => a.label).filter(Boolean).join(', ')}`);
    }

    if (listing.nearby.length > 0) {
      lines.push(
        `- **Nearby Landmarks**: ${listing.nearby
          .map((n) => `${n.name} (${n.minutes} min ${n.mode})`)
          .join('; ')}`
      );
    }

    if (verifiedChecks.length > 0) {
      lines.push(
        `- **Verification Completed**: ${verifiedChecks
          .map((v) => `${v.label}${v.date ? ` (${v.date})` : ''}${v.note ? `: ${v.note}` : ''}`)
          .join('; ')}`
      );
    }

    if (stats && stats.total > 0) {
      lines.push(
        `- **Unit Availability**: ${stats.available} available, ${stats.booked} booked, ${stats.sold} sold (${stats.total} total)`,
        '',
        '| Unit | Floor | Size (sq ft) | Beds/Baths | Facing | Price (BDT) | Status |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        ...listing.units.slice(0, 60).map(
          (u) =>
            `| ${u.code} | ${u.floor} | ${formatNumber(u.sizeSqft)} | ${u.beds}B / ${u.baths}Ba | ${u.facing || '—'} | ${
              u.price > 0 ? formatBdt(u.price, { bn: false }) : 'On request'
            } | ${u.status} |`
        )
      );
    }
  }

  if (owners.length > 0) {
    lines.push('', '---', '', '## Developer & Owner Profiles');
    for (const owner of owners) {
      lines.push(
        '',
        `### ${owner.name}`,
        `- **Profile URL**: ${base}/owner/${owner.slug}`,
        `- **Type**: ${owner.type === 'company' ? 'Real Estate Company' : 'Individual Owner'}`,
        ...(owner.roleLabel ? [`- **Role**: ${owner.roleLabel}`] : []),
        ...(owner.location ? [`- **Operating Area**: ${owner.location}`] : []),
        ...(owner.establishedYear ? [`- **Established**: ${owner.establishedYear}`] : []),
        ...(owner.completedProjects ? [`- **Completed Projects**: ${owner.completedProjects}+`] : []),
        `- **Verified**: ${owner.verified ? 'Yes' : 'No'}`,
        ...(owner.bio ? [`- **Bio**: ${owner.bio.replace(/\s+/g, ' ').trim()}`] : [])
      );
    }
  }

  lines.push(
    '',
    '---',
    '',
    '## Frequently Asked Questions',
    '',
    ...MARKET_FAQS.flatMap((f) => [
      `### ${f.question}`,
      f.answer,
      '',
      `**বাংলা:** ${f.questionBn} — ${f.answerBn}`,
      '',
    ])
  );

  return lines.join('\n');
}

/* ── 3. Structured JSON Feed (/properties.json) ────────────────── */

export function buildPropertiesJson(
  origin: string,
  listings: Listing[],
  owners: Owner[],
  ownersById: Map<string, Owner>
) {
  const base = origin.replace(/\/+$/, '');

  return {
    generatedAt: new Date().toISOString(),
    source: `${base}/`,
    llmsTxt: `${base}/llms.txt`,
    llmsFullTxt: `${base}/llms-full.txt`,
    sitemap: `${base}/sitemap.xml`,
    brand: {
      name: BRAND.name,
      nameBn: BRAND.nameBn,
      slogan: BRAND.slogan,
      philosophy: BRAND.philosophyEn,
      primaryCity: BRAND.primaryCity,
      country: BRAND.country,
      email: BRAND.email,
      services: SERVICE_PILLARS.map((s) => ({ title: s.title, description: s.description })),
    },
    count: listings.length,
    properties: listings.map((l) => {
      const p = effectivePrice(l);
      const loc = listingLocationParts(l);
      const owner = l.ownerId ? ownersById.get(l.ownerId) : undefined;
      const photos = listingPhotos(l);
      return {
        propertyId: l.propertyId || null,
        slug: l.slug,
        url: `${base}/property/${l.slug}`,
        title: displayTitle(l, false),
        kind: l.kind,
        category: l.category,
        categoryLabel: CATEGORY_LABELS[l.category],
        construction: l.construction,
        constructionLabel: CONSTRUCTION_LABELS[l.construction],
        featured: l.featured,
        location: {
          area: loc.area,
          city: loc.city,
          address: loc.address,
          country: BRAND.country,
        },
        price: {
          currency: 'BDT',
          amount: p.amount || null,
          maxAmount: p.maxAmount || null,
          isFrom: p.isFrom,
          negotiable: l.price.negotiable,
          formattedEn: formatEnglishPrice(l),
          formattedBn: priceLabel(l, true),
          pricePerSqftBdt: pricePerSqft(l),
        },
        specs: {
          sizeSqft: l.core.sizeSqft ?? null,
          sizeRangeSqft: sizeRange(l),
          landKatha: l.core.landKatha ?? null,
          beds: l.core.beds ?? null,
          baths: l.core.baths ?? null,
          balconies: l.core.balconies ?? null,
          floor: l.core.floor ?? null,
          totalFloors: l.core.totalFloors ?? null,
          floorSummary: l.core.floorSummary ?? null,
          facing: l.core.facing ?? null,
          parking: l.core.parking ?? null,
          handover: l.core.handover ?? null,
        },
        summary: l.summary,
        amenities: l.amenities.map((a) => a.label).filter(Boolean),
        nearby: l.nearby,
        verification: (l.verification ?? []).filter((v) => v.checked).map((v) => ({
          label: v.label,
          date: v.date || null,
          note: v.note || null,
        })),
        unitStats: l.kind === 'project' ? unitStats(l) : null,
        coverImage: photos[0] ? resolveAbsoluteUrl(photos[0].url, base) : null,
        owner: owner
          ? {
              name: owner.name,
              slug: owner.slug,
              url: `${base}/owner/${owner.slug}`,
              verified: owner.verified,
            }
          : null,
        updatedAt: l.updatedAt,
      };
    }),
    owners: owners.map((o) => ({
      slug: o.slug,
      url: `${base}/owner/${o.slug}`,
      name: o.name,
      type: o.type,
      roleLabel: o.roleLabel || null,
      location: o.location || null,
      verified: o.verified,
      establishedYear: o.establishedYear || null,
      completedProjects: o.completedProjects ?? null,
      publishedListingCount: resolveOwnerListings(listings, o.id).length,
    })),
  };
}

/* ── 4. Bot-Only Semantic HTML5 Pre-Renderers ──────────────────── */

const BASE_BOT_CSS = `
  body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #181512; background: #ffffff; line-height: 1.65; }
  a { color: #855B30; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .wrap { max-width: 880px; margin: 0 auto; padding: 28px 20px 64px; }
  header.site-bar { border-bottom: 1px solid rgba(24,21,18,.1); padding-bottom: 16px; margin-bottom: 28px; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
  .brand { font-weight: 700; font-size: 18px; color: #181512; letter-spacing: 0.02em; }
  nav.crumbs { font-size: 13px; color: #5C5346; margin-bottom: 16px; }
  h1 { font-family: Georgia, serif; font-size: 32px; line-height: 1.25; margin: 8px 0 12px; font-weight: 500; }
  h2 { font-family: Georgia, serif; font-size: 22px; margin: 32px 0 12px; border-bottom: 1px solid rgba(24,21,18,.1); padding-bottom: 8px; }
  .price { font-size: 22px; font-weight: 700; color: #855B30; margin: 6px 0 14px; }
  .meta-line { color: #5C5346; font-size: 15px; margin-bottom: 18px; }
  .hero-img { width: 100%; max-height: 460px; object-fit: cover; border-radius: 14px; margin: 16px 0 24px; background: #f4f1ec; }
  dl.specs { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; background: #FAF9F6; border: 1px solid rgba(24,21,18,.08); border-radius: 12px; padding: 16px; }
  dl.specs dt { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #6E6559; }
  dl.specs dd { margin: 4px 0 0; font-weight: 600; font-size: 16px; }
  ul.chips { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  ul.chips li { background: #FAF9F6; border: 1px solid rgba(24,21,18,.1); padding: 6px 12px; border-radius: 999px; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
  th, td { border-bottom: 1px solid rgba(24,21,18,.1); padding: 10px 8px; text-align: left; }
  th { background: #FAF9F6; font-weight: 600; }
  footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid rgba(24,21,18,.1); font-size: 13px; color: #6E6559; }
`;

function htmlShell(opts: {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: string;
  ogImage: string;
  ogImageAlt: string;
  robots: string;
  jsonLd: Record<string, unknown> | null;
  body: string;
}): string {
  const safeJsonLd = opts.jsonLd
    ? `<script type="application/ld+json">${JSON.stringify(opts.jsonLd).replace(/<\//g, '<\\/')}</script>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(opts.title)}</title>
    <meta name="description" content="${escapeHtml(opts.description)}" />
    <meta name="robots" content="${escapeHtml(opts.robots)}" />
    <meta name="geo.region" content="BD-E" />
    <meta name="geo.placename" content="Rajshahi, Bangladesh" />
    <link rel="canonical" href="${escapeHtml(opts.canonicalUrl)}" />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <link rel="alternate" type="text/plain" title="LLMs.txt — Jonopod Properties" href="/llms.txt" />
    <meta property="og:site_name" content="${escapeHtml(BRAND.name)}" />
    <meta property="og:type" content="${escapeHtml(opts.ogType)}" />
    <meta property="og:url" content="${escapeHtml(opts.canonicalUrl)}" />
    <meta property="og:title" content="${escapeHtml(opts.title)}" />
    <meta property="og:description" content="${escapeHtml(opts.description)}" />
    <meta property="og:image" content="${escapeHtml(opts.ogImage)}" />
    <meta property="og:image:alt" content="${escapeHtml(opts.ogImageAlt)}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:locale:alternate" content="bn_BD" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(opts.title)}" />
    <meta name="twitter:description" content="${escapeHtml(opts.description)}" />
    <meta name="twitter:image" content="${escapeHtml(opts.ogImage)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(opts.ogImageAlt)}" />
    ${safeJsonLd}
    <style>${BASE_BOT_CSS}</style>
  </head>
  <body>
    <div class="wrap">
      <header class="site-bar">
        <a class="brand" href="/">${escapeHtml(BRAND.name)} · ${escapeHtml(BRAND.nameBn)}</a>
        <nav aria-label="Site links">
          <a href="/#showcase">Properties</a> &middot;
          <a href="/#market-guide">Rajshahi Guide</a> &middot;
          <a href="/#contact">Contact</a>
        </nav>
      </header>
      ${opts.body}
      <footer>
        <p>&copy; 2026 ${escapeHtml(BRAND.name)} — ${escapeHtml(BRAND.slogan)}. Real estate in Rajshahi, Bangladesh.</p>
        <p><a href="/">Home</a> &middot; <a href="/sitemap.xml">Sitemap</a> &middot; <a href="/llms.txt">LLMs.txt</a> &middot; <a href="/llms-full.txt">Full Catalog</a></p>
      </footer>
    </div>
  </body>
</html>`;
}

export function renderPropertyBotHtml(
  origin: string,
  listing: Listing,
  owner: Owner | null | undefined,
  related: Listing[]
): string {
  const seo = buildPropertySeo(listing, owner, origin);
  const loc = listingLocationParts(listing);
  const photos = listingPhotos(listing);
  const heroAbs = photos[0] ? resolveAbsoluteUrl(photos[0].url, origin) : '';
  const range = sizeRange(listing);
  const pps = pricePerSqft(listing);
  const verified = (listing.verification ?? []).filter((v) => v.checked);
  const titleText = displayTitle(listing, false);

  const specPairs: Array<[string, string]> = [
    ['Property Type', listing.kind === 'project' ? `${CATEGORY_LABELS[listing.category]} Project` : CATEGORY_LABELS[listing.category]],
    ['Status', CONSTRUCTION_LABELS[listing.construction]],
    ...(listing.propertyId ? [['Property ID', listing.propertyId] as [string, string]] : []),
    ...(range
      ? [
          [
            'Area',
            range.min === range.max
              ? `${formatNumber(range.min)} sq ft (${formatNumber(sqftToSqm(range.min))} m²)`
              : `${formatNumber(range.min)}–${formatNumber(range.max)} sq ft`,
          ] as [string, string],
        ]
      : []),
    ...(pps ? [['Price per sq ft', `৳ ${formatNumber(pps)} BDT`] as [string, string]] : []),
    ...(listing.core.beds ? [['Bedrooms', String(listing.core.beds)] as [string, string]] : []),
    ...(listing.core.baths ? [['Bathrooms', String(listing.core.baths)] as [string, string]] : []),
    ...(listing.core.balconies ? [['Balconies', String(listing.core.balconies)] as [string, string]] : []),
    ...(listing.core.floor
      ? [['Floor', listing.core.totalFloors ? `${listing.core.floor} of ${listing.core.totalFloors}` : String(listing.core.floor)] as [string, string]]
      : listing.core.totalFloors
        ? [['Storeys', String(listing.core.totalFloors)] as [string, string]]
        : []),
    ...(listing.core.facing ? [['Facing', listing.core.facing] as [string, string]] : []),
    ...(listing.core.parking ? [['Car Parking', String(listing.core.parking)] as [string, string]] : []),
    ...(listing.core.landKatha ? [['Land Area', `${listing.core.landKatha} katha`] as [string, string]] : []),
    ...(listing.core.handover ? [['Handover', listing.core.handover] as [string, string]] : []),
  ];

  const unitsHtml =
    listing.kind === 'project' && listing.units.length > 0
      ? `<section><h2>Available &amp; Project Units</h2><table><thead><tr><th>Unit</th><th>Floor</th><th>Size (sq ft)</th><th>Beds/Baths</th><th>Facing</th><th>Price (BDT)</th><th>Status</th></tr></thead><tbody>${listing.units
          .slice(0, 80)
          .map(
            (u) =>
              `<tr><td>${escapeHtml(u.code)}</td><td>${u.floor}</td><td>${formatNumber(u.sizeSqft)}</td><td>${u.beds} / ${u.baths}</td><td>${escapeHtml(u.facing || '—')}</td><td>${escapeHtml(
                u.price > 0 ? formatBdt(u.price, { bn: false }) : 'On request'
              )}</td><td>${escapeHtml(u.status)}</td></tr>`
          )
          .join('')}</tbody></table></section>`
      : '';

  const body = `
    <nav class="crumbs" aria-label="Breadcrumb">
      <a href="/">Home</a> &rsaquo;
      <a href="/#showcase">Properties</a>
      ${owner ? ` &rsaquo; <a href="/owner/${escapeHtml(owner.slug)}">${escapeHtml(owner.name)}</a>` : ''}
      &rsaquo; <span>${escapeHtml(titleText)}</span>
    </nav>
    <main>
      <article>
        <h1>${escapeHtml(titleText)}</h1>
        <div class="price">${escapeHtml(formatEnglishPrice(listing))} <span style="font-weight:400;font-size:16px;color:#5C5346;">(${escapeHtml(priceLabel(listing, true))}${listing.price.negotiable ? ' · Negotiable' : ''})</span></div>
        <p class="meta-line">${escapeHtml([loc.address, loc.area, loc.city, BRAND.country].filter(Boolean).join(', '))}</p>
        ${heroAbs ? `<img class="hero-img" src="${escapeHtml(heroAbs)}" alt="${escapeHtml(seo.ogImageAlt)}" />` : ''}
        <dl class="specs">
          ${specPairs.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}
        </dl>
        ${listing.summary ? `<section><h2>Overview</h2><p lang="bn">${escapeHtml(listing.summary)}</p></section>` : ''}
        ${unitsHtml}
        ${
          listing.amenities.length > 0
            ? `<section><h2>Amenities</h2><ul class="chips">${listing.amenities
                .filter((a) => a.label.trim())
                .map((a) => `<li>${escapeHtml(a.label)}</li>`)
                .join('')}</ul></section>`
            : ''
        }
        ${
          listing.nearby.length > 0
            ? `<section><h2>Nearby Landmarks &amp; Connectivity</h2><ul>${listing.nearby
                .map((n) => `<li><strong>${escapeHtml(n.name)}</strong> — ${n.minutes} min ${escapeHtml(n.mode)} (${escapeHtml(n.type)})</li>`)
                .join('')}</ul></section>`
            : ''
        }
        ${
          verified.length > 0
            ? `<section><h2>On-Site Verification</h2><ul>${verified
                .map((v) => `<li><strong>${escapeHtml(v.label)}</strong>${v.note ? `: ${escapeHtml(v.note)}` : ''}${v.date ? ` (${escapeHtml(v.date)})` : ''}</li>`)
                .join('')}</ul></section>`
            : ''
        }
        ${
          owner
            ? `<section><h2>Developer / Property Owner</h2><p><a href="/owner/${escapeHtml(owner.slug)}"><strong>${escapeHtml(owner.name)}</strong></a>${owner.roleLabel ? ` — ${escapeHtml(owner.roleLabel)}` : ''}${owner.location ? ` (${escapeHtml(owner.location)})` : ''}</p></section>`
            : ''
        }
        ${
          related.length > 0
            ? `<section><h2>Similar Properties</h2><ul>${related
                .slice(0, 6)
                .map((r) => {
                  const rLoc = listingLocationParts(r);
                  return `<li><a href="/property/${escapeHtml(r.slug)}">${escapeHtml(displayTitle(r, false))}</a> — ${escapeHtml(rLoc.shortLabel)} (${escapeHtml(formatEnglishPrice(r))})</li>`;
                })
                .join('')}</ul></section>`
            : ''
        }
      </article>
    </main>`;

  return htmlShell({ ...seo, body });
}

export function renderOwnerBotHtml(origin: string, owner: Owner, ownerListings: Listing[]): string {
  const seo = buildOwnerSeo(owner, ownerListings, origin);
  const body = `
    <nav class="crumbs" aria-label="Breadcrumb">
      <a href="/">Home</a> &rsaquo; <span>${escapeHtml(owner.name)}</span>
    </nav>
    <main>
      <article>
        <h1>${escapeHtml(owner.name)}</h1>
        ${owner.tagline ? `<p class="meta-line">${escapeHtml(owner.tagline)}</p>` : ''}
        <dl class="specs">
          <div><dt>Type</dt><dd>${escapeHtml(owner.roleLabel || (owner.type === 'company' ? 'Real Estate Company' : 'Property Owner'))}</dd></div>
          <div><dt>Listed Properties</dt><dd>${ownerListings.length}</dd></div>
          ${owner.location ? `<div><dt>Operating Area</dt><dd>${escapeHtml(owner.location)}</dd></div>` : ''}
          ${owner.establishedYear ? `<div><dt>Established</dt><dd>${owner.establishedYear}</dd></div>` : ''}
          ${owner.completedProjects ? `<div><dt>Completed Projects</dt><dd>${owner.completedProjects}+</dd></div>` : ''}
          <div><dt>Status</dt><dd>${owner.verified ? 'Verified' : 'Listed'}</dd></div>
        </dl>
        ${owner.bio ? `<section><h2>About ${escapeHtml(owner.name)}</h2><p>${escapeHtml(owner.bio)}</p></section>` : ''}
        <section>
          <h2>Properties by ${escapeHtml(owner.name)}</h2>
          ${
            ownerListings.length > 0
              ? `<ul>${ownerListings
                  .map((l) => {
                    const loc = listingLocationParts(l);
                    return `<li><a href="/property/${escapeHtml(l.slug)}"><strong>${escapeHtml(displayTitle(l, false))}</strong></a> — ${escapeHtml(CATEGORY_LABELS[l.category])} in ${escapeHtml(loc.fullLabel)} · ${escapeHtml(formatEnglishPrice(l))}</li>`;
                  })
                  .join('')}</ul>`
              : `<p>No published properties currently listed.</p>`
          }
        </section>
      </article>
    </main>`;

  return htmlShell({ ...seo, body });
}

export function renderNotFoundBotHtml(origin: string, kind: 'property' | 'owner', slug: string): string {
  const base = origin.replace(/\/+$/, '');
  const title = kind === 'owner' ? `Owner Profile Not Found | ${BRAND.name}` : `Property Not Found | ${BRAND.name}`;
  const description =
    kind === 'owner'
      ? 'This owner or real estate developer profile could not be found on Jonopod Properties.'
      : 'This property may have been sold or is no longer listed on Jonopod Properties.';
  const canonicalUrl = `${base}/${kind}/${encodeURIComponent(slug)}`;

  return htmlShell({
    title,
    description,
    canonicalUrl,
    ogType: 'website',
    ogImage: `${base}${BRAND.ogImagePath}`,
    ogImageAlt: BRAND.ogImageAlt,
    robots: ROBOTS_NOINDEX,
    jsonLd: null,
    body: `<main><h1>${escapeHtml(kind === 'owner' ? 'Owner Profile Not Found' : 'Property Not Found')}</h1><p>${escapeHtml(description)}</p><p><a href="/">Explore all verified properties on ${escapeHtml(BRAND.name)}</a></p></main>`,
  });
}
