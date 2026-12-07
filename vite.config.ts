import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Emits robots.txt + sitemap.xml and injects canonical / og:url tags at build
 * time. Set VITE_SITE_URL (e.g. https://jonopod.com) in the deploy environment
 * to enable absolute URLs; without it only a sitemap-less robots.txt is emitted.
 */
function seoPlugin(siteUrl: string): Plugin {
  const base = siteUrl.replace(/\/+$/, '');
  return {
    name: 'jonopod-seo',
    apply: 'build',
    transformIndexHtml(html) {
      if (!base) return html;
      return html.replace(
        '</head>',
        `    <link rel="canonical" href="${base}/" />\n    <meta property="og:url" content="${base}/" />\n    <meta property="og:image" content="${base}/og-image.webp" />\n    <meta name="twitter:image" content="${base}/og-image.webp" />\n  </head>`
      );
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', 'Disallow: /manage', ''];
      if (base) robots.push(`Sitemap: ${base}/sitemap.xml`, '');
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') });

      if (!base) return;
      const today = new Date().toISOString().slice(0, 10);
      const urls = [
        { loc: `${base}/`, priority: '1.0', changefreq: 'weekly' },
        { loc: `${base}/property/the-barakah-residence`, priority: '0.8', changefreq: 'weekly' },
      ];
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = env.VITE_SITE_URL || env.SITE_URL || '';

  return {
    plugins: [react(), tailwindcss(), seoPlugin(siteUrl)],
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
