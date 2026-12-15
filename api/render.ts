import { isTopLevel, resolveOwnerListings } from '../src/lib/hierarchy';
import { fetchPublicCatalog, resolveRequestOrigin } from './_lib/firestoreRest';
import { renderNotFoundBotHtml, renderOwnerBotHtml, renderPropertyBotHtml } from './_lib/seoServer';

function htmlHeaders(status: number): HeadersInit {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control':
      status === 200
        ? 'public, s-maxage=300, stale-while-revalidate=3600'
        : 'public, s-maxage=60, stale-while-revalidate=300',
    Vary: 'User-Agent',
    ...(status === 404 ? { 'X-Robots-Tag': 'noindex, nofollow, noarchive' } : {}),
  };
}

async function resolveHtmlResponse(request: Request, headOnly: boolean): Promise<Response> {
  const origin = resolveRequestOrigin(request);
  const url = new URL(request.url);
  const type = url.searchParams.get('type') === 'owner' ? 'owner' : 'property';
  const slug = decodeURIComponent((url.searchParams.get('slug') || '').trim()).replace(/\/+$/, '');

  if (!slug) {
    const html = renderNotFoundBotHtml(origin, type, '');
    return new Response(headOnly ? null : html, { status: 404, headers: htmlHeaders(404) });
  }

  const { listings, owners, ownersById } = await fetchPublicCatalog();

  if (type === 'owner') {
    const owner = owners.find((o) => o.slug === slug);
    if (!owner) {
      const html = renderNotFoundBotHtml(origin, 'owner', slug);
      return new Response(headOnly ? null : html, { status: 404, headers: htmlHeaders(404) });
    }
    const ownerListings = resolveOwnerListings(listings, owner.id);
    const html = renderOwnerBotHtml(origin, owner, ownerListings);
    return new Response(headOnly ? null : html, { status: 200, headers: htmlHeaders(200) });
  }

  const listing = listings.find((l) => l.slug === slug);
  if (!listing) {
    const html = renderNotFoundBotHtml(origin, 'property', slug);
    return new Response(headOnly ? null : html, { status: 404, headers: htmlHeaders(404) });
  }

  const owner = listing.ownerId ? ownersById.get(listing.ownerId) ?? null : null;
  const related = listings
    .filter(
      (l) =>
        l.id !== listing.id &&
        l.slug !== listing.slug &&
        l.id !== listing.parent?.id &&
        l.parent?.id !== listing.id &&
        (isTopLevel(l) || l.featured)
    )
    .slice(0, 6);

  const html = renderPropertyBotHtml(origin, listing, owner, related);
  return new Response(headOnly ? null : html, { status: 200, headers: htmlHeaders(200) });
}

export async function GET(request: Request): Promise<Response> {
  return resolveHtmlResponse(request, false);
}

export async function HEAD(request: Request): Promise<Response> {
  return resolveHtmlResponse(request, true);
}
