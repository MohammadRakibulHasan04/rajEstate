import type { LatLng, TravelMode } from '../../src/types/geo';
import { isValidLatLng } from '../../src/lib/geo/measure';
import { computeRouteServer } from '../_lib/geoProviders';
import { checkRateLimit, verifyAdminRequest } from '../_lib/verifyAdmin';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const VALID_MODES = new Set<TravelMode>(['walk', 'drive', 'cycle']);

export async function POST(request: Request): Promise<Response> {
  const admin = await verifyAdminRequest(request, { permission: 'listings' });
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Admin authentication required.' }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  if (!checkRateLimit(`route:${admin.uid}`, 120, 60_000)) {
    return new Response(JSON.stringify({ error: 'Too many route requests. Wait a moment and retry.' }), {
      status: 429,
      headers: JSON_HEADERS,
    });
  }

  let body: { origin?: LatLng; destination?: LatLng; mode?: TravelMode };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const { origin, destination, mode = 'drive' } = body || {};
  if (!isValidLatLng(origin) || !isValidLatLng(destination) || !VALID_MODES.has(mode)) {
    return new Response(JSON.stringify({ error: 'Invalid origin, destination, or travel mode.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  try {
    const leg = await computeRouteServer(origin, destination, mode);
    if (!leg) {
      return new Response(JSON.stringify({ error: 'No drivable/walkable pathway found between these points.' }), {
        status: 404,
        headers: JSON_HEADERS,
      });
    }
    return new Response(JSON.stringify({ route: leg }), { status: 200, headers: JSON_HEADERS });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Routing service failed.' }),
      { status: 502, headers: JSON_HEADERS }
    );
  }
}
