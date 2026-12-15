import { fetchPublicCatalog, resolveRequestOrigin } from './_lib/firestoreRest';
import { buildSitemapXml } from './_lib/seoServer';

const HEADERS = {
  'Content-Type': 'application/xml; charset=utf-8',
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
};

export async function GET(request: Request): Promise<Response> {
  const origin = resolveRequestOrigin(request);
  const { listings, owners } = await fetchPublicCatalog();
  const xml = buildSitemapXml(origin, listings, owners);
  return new Response(xml, { status: 200, headers: HEADERS });
}

export async function HEAD(): Promise<Response> {
  return new Response(null, { status: 200, headers: HEADERS });
}
