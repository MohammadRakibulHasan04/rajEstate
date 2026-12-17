import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import {
  BRAND,
  buildHomeJsonLdGraph,
  buildRobotsTxt,
  MARKET_FAQS,
  PROPERTY_CATEGORIES_GUIDE,
  SERVICE_PILLARS,
} from './src/lib/seoContent.ts';

function normalizeSiteUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

function buildStaticLlmsTxt(base: string, full: boolean): string {
  const origin = base || '';
  const url = (p: string) => (origin ? `${origin}${p}` : p);
  const lines: string[] = [
    `# ${BRAND.name} (${BRAND.nameBn})`,
    '',
    `> ${BRAND.defaultDescription}`,
    '',
    '## Overview',
    `- Brand: ${BRAND.name} (${BRAND.nameBn})`,
    `- Focus Market: ${BRAND.primaryCity}, ${BRAND.primaryRegion}, ${BRAND.country}`,
    `- Philosophy: ${BRAND.philosophyEn}`,
    `- Slogan: ${BRAND.slogan}`,
    `- Contact Email: ${BRAND.email}`,
    `- Website: ${url('/')}`,
    `- Sitemap: ${url('/sitemap.xml')}`,
    `- Public JSON Feed: ${url('/properties.json')}`,
    '',
    '## How We Work',
    ...SERVICE_PILLARS.map((s) => `- **${s.title}**: ${s.description}`),
    '',
    '## Property Categories Supported',
    ...PROPERTY_CATEGORIES_GUIDE.map((c) => `- **${c.label}** (${c.labelBn}): ${c.summary}`),
    '',
    '## Key Endpoints',
    `- [Homepage & Listed Properties](${url('/')}): Browse curated properties in Rajshahi, Bangladesh`,
    `- [Full Property Corpus for LLMs](${url('/llms-full.txt')}): Detailed live property prices, specs, and checks`,
    '',
  ];

  if (full) {
    lines.push(
      '## Frequently Asked Questions',
      '',
      ...MARKET_FAQS.flatMap((f) => [
        `### ${f.question}`,
        f.answer,
        '',
        `*বাংলা:* ${f.questionBn} — ${f.answerBn}`,
        '',
      ])
    );
  }

  return lines.join('\n');
}

/**
 * Injects canonical / Open Graph / JSON-LD metadata into index.html at build time.
 *
 * - On Vercel deployments (`VERCEL=1`), dynamic serverless endpoints serve live
 *   Firestore-backed `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and `/llms-full.txt`,
 *   so static copies are NOT emitted (preventing Vercel filesystem precedence from
 *   shadowing the live API routes).
 * - On local or static-host builds (non-Vercel), static fallbacks are emitted to `dist/`.
 */
function seoPlugin(siteUrl: string, isVercel: boolean): Plugin {
  const base = normalizeSiteUrl(siteUrl);

  return {
    name: 'jonopod-seo',
    apply: 'build',
    transformIndexHtml(html) {
      let out = html;

      // Replace base JSON-LD with the canonical schema graph (enriched with URLs when base is known)
      const jsonLd = JSON.stringify(buildHomeJsonLdGraph(base), null, 2).replace(/<\//g, '<\\/');
      out = out.replace(
        /<script id="jonopod-base-jsonld" type="application\/ld\+json">[\s\S]*?<\/script>/,
        `<script id="jonopod-base-jsonld" type="application/ld+json">\n${jsonLd}\n    </script>`
      );

      if (!base) return out;

      const headAdditions = [
        `    <link rel="canonical" href="${base}/" />`,
        `    <meta property="og:url" content="${base}/" />`,
        `    <meta property="og:image" content="${base}${BRAND.ogImagePath}" />`,
        `    <meta name="twitter:image" content="${base}${BRAND.ogImagePath}" />`,
      ].join('\n');

      return out.replace('</head>', `${headAdditions}\n  </head>`);
    },
    generateBundle() {
      // On Vercel, live serverless endpoints handle /robots.txt, /sitemap.xml, /llms.txt, /llms-full.txt
      if (isVercel) return;

      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: buildRobotsTxt(base),
      });

      this.emitFile({
        type: 'asset',
        fileName: 'llms.txt',
        source: buildStaticLlmsTxt(base, false),
      });

      this.emitFile({
        type: 'asset',
        fileName: 'llms-full.txt',
        source: buildStaticLlmsTxt(base, true),
      });

      if (!base) return;
      const today = new Date().toISOString().slice(0, 10);
      const urls = [{ loc: `${base}/`, priority: '1.0', changefreq: 'daily' }];
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls
          .map(
            (u) =>
              `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
          )
          .join('\n') +
        '\n</urlset>\n';
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: xml });
    },
  };
}

/**
 * Dev-only middleware that mounts `/api/geo/*` handlers inside `vite dev`
 * so the Map Studio routing, POI discovery, and geocoding proxies run
 * identically to Vercel serverless functions during local development.
 */
function geoDevApiPlugin(): Plugin {
  return {
    name: 'jonopod-geo-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlStr = req.url || '';
        const pathname = urlStr.split('?')[0];
        if (
          pathname !== '/api/geo/route' &&
          pathname !== '/api/geo/pois' &&
          pathname !== '/api/geo/geocode' &&
          pathname !== '/api/maps/resolve'
        ) {
          return next();
        }
        try {
          const modPath = `.${pathname}.ts`;
          const mod = await server.ssrLoadModule(modPath);
          const method = (req.method || 'GET').toUpperCase();
          const handler = mod[method];
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }

          let bodyText: string | undefined;
          if (method !== 'GET' && method !== 'HEAD') {
            bodyText = await new Promise<string>((resolve, reject) => {
              const chunks: Buffer[] = [];
              req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
              req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
              req.on('error', reject);
            });
          }

          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === 'string') headers.set(k, v);
            else if (Array.isArray(v)) headers.set(k, v.join(', '));
          }

          const host = req.headers.host || 'localhost:3000';
          const webReq = new Request(`http://${host}${urlStr}`, {
            method,
            headers,
            ...(bodyText !== undefined ? { body: bodyText } : {}),
          });

          const webRes: Response = await handler(webReq);
          res.statusCode = webRes.status;
          webRes.headers.forEach((val, key) => res.setHeader(key, val));
          const outBuf = Buffer.from(await webRes.arrayBuffer());
          res.end(outBuf);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Geo dev proxy error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isVercel = env.VERCEL === '1' || process.env.VERCEL === '1';
  const siteUrl =
    env.VITE_SITE_URL ||
    env.SITE_URL ||
    env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VITE_SITE_URL ||
    process.env.SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    '';

  return {
    plugins: [react(), tailwindcss(), seoPlugin(siteUrl, isVercel), geoDevApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      // Small assets (icons, tiny images) are inlined to save round-trips.
      assetsInlineLimit: 4096,
      modulePreload: { polyfill: false },
      reportCompressedSize: true,
      rolldownOptions: {
        output: {
          // Stable vendor chunks: cached long-term by browsers/CDN and
          // downloaded in parallel instead of one monolithic bundle.
          codeSplitting: {
            groups: [
              { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: 'firebase', test: /node_modules[\\/](@firebase|firebase|idb|tslib)[\\/]/ },
              { name: 'gsap', test: /node_modules[\\/]gsap[\\/]/ },
              { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/ },
              { name: 'maplibre', test: /node_modules[\\/]maplibre-gl[\\/]/ },
              { name: 'terra-draw', test: /node_modules[\\/](terra-draw|terra-draw-maplibre-gl-adapter)[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
