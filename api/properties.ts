import { fetchPublicCatalog, resolveRequestOrigin } from './_lib/firestoreRest';
import { buildPropertiesJson } from './_lib/seoServer';

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
  'Access-Control-Allow-Origin': '*',
};

export async function GET(request: Request): Promise<Response> {
  const origin = resolveRequestOrigin(request);
  const { listings, owners, ownersById } = await fetchPublicCatalog();
  const payload = buildPropertiesJson(origin, listings, owners, ownersById);
  return new Response(JSON.stringify(payload, null, 2), { status: 200, headers: HEADERS });
}

export async function HEAD(): Promise<Response> {
  return new Response(null, { status: 200, headers: HEADERS });
}
