import { buildRobotsTxt } from '../src/lib/seoContent';
import { resolveRequestOrigin } from './_lib/firestoreRest';

const HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
};

export async function GET(request: Request): Promise<Response> {
  const origin = resolveRequestOrigin(request);
  return new Response(buildRobotsTxt(origin), { status: 200, headers: HEADERS });
}

export async function HEAD(): Promise<Response> {
  return new Response(null, { status: 200, headers: HEADERS });
}
