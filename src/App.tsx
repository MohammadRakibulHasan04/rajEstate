import React, { useState, useEffect, useCallback, useLayoutEffect, useMemo, useRef, lazy, Suspense } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { AuthProvider } from './context/AuthContext';
import { TopBar } from './components/TopBar';
import { Footer } from './components/Footer';
import { Preloader } from './components/home/Preloader';
import { CinematicHero } from './components/home/CinematicHero';
import { ManifestoSection } from './components/home/ManifestoSection';
import { ServicesSection } from './components/home/ServicesSection';
import { ResidencesShowcase } from './components/home/ResidencesShowcase';
import { MarketGuideSection } from './components/home/MarketGuideSection';
import { ContactSection, ContactIntent } from './components/home/ContactSection';
import { hasIntroPlayed, markIntroPlayed, useFramePreloader } from './lib/frames';
import { usePublishedListings } from './lib/listings';
import { usePath, matchRoute, navigate, restorePendingScroll } from './lib/router';
import { getClientOrigin, usePageSeo } from './lib/seo';
import { buildHomeSeo } from './lib/seoSchema';

gsap.registerPlugin(ScrollTrigger);

// Route- and interaction-level code splitting: these chunks are only fetched
// when the user actually navigates to them / opens them, keeping the landing
// page's critical JavaScript small.
const PropertiesPage = lazy(() => import('./pages/PropertiesPage').then((m) => ({ default: m.PropertiesPage })));
const PropertyPage = lazy(() => import('./pages/PropertyPage').then((m) => ({ default: m.PropertyPage })));
const OwnerPage = lazy(() => import('./pages/OwnerPage').then((m) => ({ default: m.OwnerPage })));
const ManagePage = lazy(() => import('./pages/ManagePage').then((m) => ({ default: m.ManagePage })));
const SavedPortfolioDrawer = lazy(() =>
  import('./components/SavedPortfolioDrawer').then((m) => ({ default: m.SavedPortfolioDrawer }))
);

/** Warm the property page chunk after window load & idle so it never competes with LCP. */
function prefetchRouteChunks() {
  const schedule = () => {
    const run = () => {
      void import('./pages/PropertiesPage');
      void import('./pages/PropertyPage');
      void import('./pages/OwnerPage');
    };
    const ric = (window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (ric) {
      ric(run, { timeout: 4000 });
    } else {
      setTimeout(run, 2500);
    }
  };
  if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }
}

const RouteFallback: React.FC = () => <div className="min-h-screen w-full bg-[#ffffff]" aria-busy="true" />;

function AppContent() {
  const [isSavedDrawerOpen, setIsSavedDrawerOpen] = useState<boolean>(false);
  const [savedDrawerMounted, setSavedDrawerMounted] = useState<boolean>(false);
  const [contactIntent, setContactIntent] = useState<ContactIntent>('sell');
  const [introDone, setIntroDone] = useState<boolean>(() => hasIntroPlayed());
  const returningRef = useRef<boolean>(hasIntroPlayed());
  const mainRef = useRef<HTMLDivElement>(null);

  const { progress, loaded } = useFramePreloader();
  const { listings: publishedListings } = usePublishedListings();

  const homeSeo = useMemo(
    () => buildHomeSeo(publishedListings, getClientOrigin()),
    [publishedListings]
  );
  usePageSeo(homeSeo);

  const handleNavigate = useCallback((sectionId: string) => {
    if (sectionId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (sectionId === 'sell') {
      setContactIntent('sell');
      const el = document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (sectionId === 'contact') {
      const el = document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  // Generic fade-up reveal for static editorial blocks
  useLayoutEffect(() => {
    const root = mainRef.current;
    if (!root) return;
    const isReturning = returningRef.current;
    const ctx = gsap.context(() => {
      if (isReturning) {
        gsap.set('[data-reveal]', { autoAlpha: 1, y: 0 });
      } else {
        gsap.set('[data-reveal]', { autoAlpha: 0, y: 40 });
        ScrollTrigger.batch('[data-reveal]', {
          start: 'top 88%',
          once: true,
          onEnter: (els) =>
            gsap.fromTo(
              els,
              { autoAlpha: 0, y: 40 },
              { autoAlpha: 1, y: 0, duration: 1.2, stagger: 0.1, ease: 'expo.out', overwrite: true }
            ),
        });
      }
    }, root);

    ScrollTrigger.refresh();
    restorePendingScroll();
    if (window.location.hash) {
      const hashId = window.location.hash.slice(1);
      const target = document.getElementById(hashId);
      if (target) target.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    }

    return () => ctx.revert();
  }, []);

  // Late-loading images change layout height; keep trigger positions accurate.
  useEffect(() => {
    const onLoad = () => ScrollTrigger.refresh();
    window.addEventListener('load', onLoad);
    return () => window.removeEventListener('load', onLoad);
  }, []);

  return (
    <div
      ref={mainRef}
      className="min-h-screen w-full overflow-x-clip bg-[#ffffff] text-[#181512] selection:bg-[#9A6B3B]/20 selection:text-[#181512]"
    >
      {!introDone && (
        <Preloader
          progress={progress}
          loaded={loaded}
          onComplete={() => {
            markIntroPlayed();
            setIntroDone(true);
          }}
        />
      )}

      {/* Top Bar Header */}
      <TopBar
        onNavigate={handleNavigate}
        onOpenSavedDrawer={() => {
          setSavedDrawerMounted(true);
          setIsSavedDrawerOpen(true);
        }}
      />

      <main>
        {/* 1. CINEMATIC HERO */}
        <CinematicHero
          ready={introDone}
          onExplore={() => handleNavigate('showcase')}
        />

        {/* 2. PHILOSOPHY */}
        <ManifestoSection />

        {/* 3. SERVICES — interactive 4-pillar showcase */}
        <ServicesSection />

        {/* 4. SHOWCASE — residences portfolio collection */}
        <ResidencesShowcase />

        {/* 5. MARKET GUIDE & FAQ — Rajshahi & Bangladesh property insights */}
        <MarketGuideSection />

        {/* 6. CONTACT & SELLER ONBOARDING DESK */}
        <ContactSection initialIntent={contactIntent} />
      </main>

      {/* FOOTER & ADVISORY */}
      <Footer />

      {/* SAVED PORTFOLIO DRAWER (lazy chunk) */}
      <Suspense fallback={null}>
        {savedDrawerMounted && (
          <SavedPortfolioDrawer
            isOpen={isSavedDrawerOpen}
            onClose={() => setIsSavedDrawerOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  const path = usePath();

  useEffect(() => {
    // Legacy hash compatibility & redirects
    if (window.location.hash === '#/project-1') {
      window.location.hash = '';
      navigate('/property/padma-breeze-residences', { replace: true });
    } else if (window.location.hash.startsWith('#/manage')) {
      const target = window.location.hash.slice(1);
      window.location.hash = '';
      navigate(target, { replace: true });
    } else if (window.location.hash.startsWith('#/properties')) {
      const target = window.location.hash.slice(1);
      window.location.hash = '';
      navigate(target, { replace: true });
    } else if (window.location.hash.startsWith('#/property/')) {
      const target = window.location.hash.slice(1);
      window.location.hash = '';
      navigate(target, { replace: true });
    } else if (window.location.hash.startsWith('#/owner/')) {
      const target = window.location.hash.slice(1);
      window.location.hash = '';
      navigate(target, { replace: true });
    }
  }, []);

  const propertyMatch = matchRoute('/property/:slug', path);
  const ownerMatch = matchRoute('/owner/:slug', path);
  const isProperties = path === '/properties' || path === '/properties/';
  const isManage = path === '/manage' || path.startsWith('/manage/');

  useEffect(() => {
    if (!isManage && !isProperties && !propertyMatch?.slug && !ownerMatch?.slug) prefetchRouteChunks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthProvider>
      <Suspense fallback={<RouteFallback />}>
        {isManage ? (
          <ManagePage />
        ) : isProperties ? (
          <PropertiesPage />
        ) : propertyMatch?.slug ? (
          <PropertyPage slug={propertyMatch.slug} />
        ) : ownerMatch?.slug ? (
          <OwnerPage slug={ownerMatch.slug} />
        ) : (
          <AppContent />
        )}
      </Suspense>
    </AuthProvider>
  );
}
