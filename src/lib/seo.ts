/* ------------------------------------------------------------------
   CLIENT-SIDE DYNAMIC SEO & STRUCTURED DATA MANAGER
   Keeps <title>, meta description, robots, canonical URL, Open Graph,
   Twitter Cards, and JSON-LD synchronized across SPA route changes
   with zero duplicate tags or stale schema.
------------------------------------------------------------------- */
import { useEffect } from 'react';
import { ResolvedSeoMeta, normalizeOrigin } from './seoSchema';

const JSONLD_SCRIPT_ID = 'jonopod-base-jsonld';

export function getClientOrigin(): string {
  const envUrl = import.meta.env?.VITE_SITE_URL as string | undefined;
  if (envUrl?.trim()) return normalizeOrigin(envUrl);
  if (typeof window !== 'undefined' && window.location?.origin) {
    return normalizeOrigin(window.location.origin);
  }
  return '';
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (!href) return;
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function setJsonLd(data: Record<string, unknown> | null) {
  let script = document.getElementById(JSONLD_SCRIPT_ID) as HTMLScriptElement | null;
  if (!data) {
    if (script) script.textContent = '';
    return;
  }
  if (!script) {
    script = document.createElement('script');
    script.id = JSONLD_SCRIPT_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

/**
 * Applies full head metadata + JSON-LD for the active route.
 * Pass `null` while loading so initial SSR/index metadata stays intact
 * until data resolves.
 */
export function usePageSeo(meta: ResolvedSeoMeta | null) {
  const serializedJsonLd = meta?.jsonLd ? JSON.stringify(meta.jsonLd) : '';

  useEffect(() => {
    if (!meta || typeof document === 'undefined') return;

    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'robots', meta.robots);

    if (meta.canonicalUrl && /^https?:\/\//i.test(meta.canonicalUrl)) {
      upsertCanonical(meta.canonicalUrl);
      upsertMeta('property', 'og:url', meta.canonicalUrl);
    }

    upsertMeta('property', 'og:type', meta.ogType);
    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:image', meta.ogImage);
    upsertMeta('property', 'og:image:alt', meta.ogImageAlt);

    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
    upsertMeta('name', 'twitter:image', meta.ogImage);
    upsertMeta('name', 'twitter:image:alt', meta.ogImageAlt);

    setJsonLd(meta.jsonLd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    meta?.title,
    meta?.description,
    meta?.canonicalUrl,
    meta?.ogType,
    meta?.ogImage,
    meta?.ogImageAlt,
    meta?.robots,
    serializedJsonLd,
  ]);
}
