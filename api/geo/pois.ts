import type { LatLng, PoiCategory } from '../../src/types/geo';
import { POI_CATEGORIES } from '../../src/types/geo';
import { isValidLatLng } from '../../src/lib/geo/measure';
import { discoverPoisServer } from '../_lib/geoProviders';
import { checkRateLimit, verifyAdminRequest } from '../_lib/verifyAdmin';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const VALID_CATS = new Set<string>(Object.keys(POI_CATEGORIES));

export async function POST(request: Request): Promise<Response> {
  const admin = await verifyAdminRequest(request, { permission: 'listings' });
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Admin authentication required.' }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  if (!checkRateLimit(`pois:${admin.uid}`, 25, 60_000)) {
    return new Response(JSON.stringify({ error: 'Rate limit reached for POI discovery. Please wait a moment.' }), {
      status: 429,
      headers: JSON_HEADERS,
    });
  }

  let body: { center?: LatLng; radiusM?: number; categories?: string[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const { center, radiusM = 1500, categories = [] } = body || {};
  if (!isValidLatLng(center)) {
    return new Response(JSON.stringify({ error: 'Invalid property center coordinates.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const safeCategories = (Array.isArray(categories) ? categories : []).filter((c): c is PoiCategory =>
    VALID_CATS.has(c)
  );

  try {
    const pois = await discoverPoisServer(center, Number(radiusM) || 1500, safeCategories);
    return new Response(JSON.stringify({ pois }), { status: 200, headers: JSON_HEADERS });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'POI discovery failed.' }),
      { status: 502, headers: JSON_HEADERS }
    );
  }
}
