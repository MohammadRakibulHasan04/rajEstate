import { isValidLatLng } from '../../src/lib/geo/measure';
import { geocodeServer } from '../_lib/geoProviders';
import { checkRateLimit, verifyAdminRequest } from '../_lib/verifyAdmin';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export async function GET(request: Request): Promise<Response> {
  const admin = await verifyAdminRequest(request, { permission: 'listings' });
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Admin authentication required.' }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  if (!checkRateLimit(`geocode:${admin.uid}`, 45, 60_000)) {
    return new Response(JSON.stringify({ error: 'Too many search requests. Please wait a moment.' }), {
      status: 429,
      headers: JSON_HEADERS,
    });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  if (q.length < 2) {
    return new Response(JSON.stringify({ results: [] }), { status: 200, headers: JSON_HEADERS });
  }

  const latParam = Number(url.searchParams.get('lat'));
  const lngParam = Number(url.searchParams.get('lng'));
  const bias = isValidLatLng({ lat: latParam, lng: lngParam }) ? { lat: latParam, lng: lngParam } : undefined;

  try {
    const results = await geocodeServer(q, bias);
    return new Response(JSON.stringify({ results }), { status: 200, headers: JSON_HEADERS });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Address search failed.' }),
      { status: 502, headers: JSON_HEADERS }
    );
  }
}
