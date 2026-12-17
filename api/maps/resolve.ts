import { parseGoogleMapInput } from '../../src/lib/legacyMapEmbed';
import { checkRateLimit, verifyAdminRequest } from '../_lib/verifyAdmin';

/* ------------------------------------------------------------------
   ADMIN-ONLY GOOGLE MAPS SHORT-LINK EXPANDER
   Safely resolves shortened Google Maps share links (maps.app.goo.gl,
   goo.gl/maps, g.co) by following strictly allowlisted Google redirect
   hops so the legacy From/To route iframe gets exact coordinates/place
   data without any SSRF exposure.
------------------------------------------------------------------- */

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const ALLOWED_REDIRECT_HOST_RE =
  /^(?:maps\.app\.goo\.gl|goo\.gl|g\.co|(?:[a-z0-9-]+\.)?google\.[a-z.]{2,6})$/i;

function isAllowedGoogleUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    if (!ALLOWED_REDIRECT_HOST_RE.test(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

async function expandGoogleMapsLink(initialUrl: string): Promise<string> {
  let current = initialUrl;

  for (let hop = 0; hop < 6; hop++) {
    const valid = isAllowedGoogleUrl(current);
    if (!valid) break;

    // Handle Google consent trampoline URLs directly without another network hop
    if (valid.hostname.toLowerCase().startsWith('consent.google.')) {
      const cont = valid.searchParams.get('continue');
      if (cont && isAllowedGoogleUrl(cont)) {
        current = cont;
        continue;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(valid.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      const location = res.headers.get('location');
      if (location && res.status >= 300 && res.status < 400) {
        const nextUrl = new URL(location, valid).toString();
        if (!isAllowedGoogleUrl(nextUrl)) {
          break;
        }
        current = nextUrl;
        continue;
      }

      // Some g.co or meta-refresh pages embed canonical Google Maps URL in HTML
      if (res.ok && hop < 2 && !parseGoogleMapInput(current)?.coords) {
        const html = (await res.text()).slice(0, 32_000);
        const match = html.match(/https:\/\/(?:www\.)?google\.[a-z.]+\/maps\/[^\s"'<>\\]+/i);
        if (match && isAllowedGoogleUrl(match[0])) {
          current = match[0].replace(/&amp;/g, '&');
        }
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  return current;
}

export async function POST(request: Request): Promise<Response> {
  const admin = await verifyAdminRequest(request, { permission: 'listings' });
  if (!admin) {
    return new Response(JSON.stringify({ error: 'Admin authentication required.' }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  if (!checkRateLimit(`resolve-map:${admin.uid}`, 40, 60_000)) {
    return new Response(JSON.stringify({ error: 'Too many link resolution requests. Please wait a moment.' }), {
      status: 429,
      headers: JSON_HEADERS,
    });
  }

  let body: { url?: unknown };
  try {
    body = (await request.json()) as { url?: unknown };
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  const validInitial = isAllowedGoogleUrl(rawUrl);
  if (!validInitial) {
    return new Response(JSON.stringify({ error: 'Only Google Maps links can be resolved.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  try {
    const resolvedUrl = await expandGoogleMapsLink(validInitial.toString());
    const parsed = parseGoogleMapInput(resolvedUrl);
    return new Response(
      JSON.stringify({
        resolvedUrl,
        query: parsed?.query || '',
        ...(parsed?.coords ? { coords: parsed.coords } : {}),
        ...(parsed?.label ? { label: parsed.label } : {}),
        ...(parsed?.routeEndpoints ? { routeEndpoints: parsed.routeEndpoints } : {}),
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to expand Google Maps link.' }),
      { status: 502, headers: JSON_HEADERS }
    );
  }
}
