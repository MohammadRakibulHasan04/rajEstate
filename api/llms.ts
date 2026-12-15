import { fetchPublicCatalog, resolveRequestOrigin } from './_lib/firestoreRest';
import { buildLlmsMarkdown } from './_lib/seoServer';

const HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
  'Access-Control-Allow-Origin': '*',
};

export async function GET(request: Request): Promise<Response> {
  const origin = resolveRequestOrigin(request);
  const url = new URL(request.url);
  const full = url.searchParams.get('full') === '1' || url.pathname.endsWith('llms-full.txt');
  const { listings, owners, ownersById } = await fetchPublicCatalog();
  const md = buildLlmsMarkdown(origin, listings, owners, ownersById, full);
  return new Response(md, { status: 200, headers: HEADERS });
}

export async function HEAD(): Promise<Response> {
  return new Response(null, { status: 200, headers: HEADERS });
}
