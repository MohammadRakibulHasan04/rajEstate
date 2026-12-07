import React, { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Compass, KeyRound, ShieldCheck, TrendingUp } from 'lucide-react';
import bgImg from '../../assets/hero-images/bg.webp';
import fgImg from '../../assets/hero-images/fg.webp';
import buttonBgImg from '../../assets/hero-images/button-bg.webp';

gsap.registerPlugin(ScrollTrigger);

export interface CinematicHeroProps {
  images?: React.MutableRefObject<HTMLImageElement[]>;
  ready?: boolean;
  onExplore: () => void;
}

const HERO_CARDS = [
  {
    title: 'Buy',
    Icon: KeyRound,
  },
  {
    title: 'Sell',
    Icon: TrendingUp,
  },
  {
    title: 'Find',
    Icon: Compass,
  },
  {
    title: 'Deliver',
    Icon: ShieldCheck,
  },
] as const;

const AestheticArrow: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.65}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M3.5 12H19.5" />
    <path d="M13.5 6.25C15.1 9.05 17.2 10.95 20 12C17.2 13.05 15.1 14.95 13.5 17.75" />
  </svg>
);

export const CinematicHero: React.FC<CinematicHeroProps> = ({
  ready = true,
  onExplore,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const bgLayerRef = useRef<HTMLDivElement>(null);
  const bgImgRef = useRef<HTMLImageElement>(null);
  const titlePrimaryWrapRef = useRef<HTMLDivElement>(null);
  const titlePrimaryTextRef = useRef<HTMLSpanElement>(null);
  const titleSecondaryWrapRef = useRef<HTMLDivElement>(null);
  const titleSecondaryTextRef = useRef<HTMLSpanElement>(null);
  const fgLayerRef = useRef<HTMLDivElement>(null);
  const fgImgRef = useRef<HTMLImageElement>(null);
  const exploreCtaWrapRef = useRef<HTMLDivElement>(null);
  const exploreArrowTrackRef = useRef<HTMLSpanElement>(null);
  const bottomDockRef = useRef<HTMLDivElement>(null);

  const hasEnteredRef = useRef(false);

  // Subtle interactive pointer depth parallax
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const mq = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
    if (!mq.matches) return;

    const xBgTo = bgImgRef.current
      ? gsap.quickTo(bgImgRef.current, 'x', { duration: 0.55, ease: 'power2.out' })
      : null;
    const yBgTo = bgImgRef.current
      ? gsap.quickTo(bgImgRef.current, 'y', { duration: 0.55, ease: 'power2.out' })
      : null;

    const xPrimaryTo = titlePrimaryTextRef.current
      ? gsap.quickTo(titlePrimaryTextRef.current, 'x', { duration: 0.5, ease: 'power2.out' })
      : null;

    const xSecondaryTo = titleSecondaryTextRef.current
      ? gsap.quickTo(titleSecondaryTextRef.current, 'x', { duration: 0.5, ease: 'power2.out' })
      : null;

    const xFgTo = fgImgRef.current
      ? gsap.quickTo(fgImgRef.current, 'x', { duration: 0.45, ease: 'power2.out' })
      : null;

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    const onResize = () => {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (window.scrollY > 12) return;
      const nx = (e.clientX / Math.max(1, viewW)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, viewH)) * 2 - 1;

      xBgTo?.(-nx * 8);
      yBgTo?.(-ny * 6);
      xPrimaryTo?.(-nx * 14);
      xSecondaryTo?.(-nx * 10);
      xFgTo?.(nx * 8);
    };

    const onPointerLeave = () => {
      xBgTo?.(0);
      yBgTo?.(0);
      xPrimaryTo?.(0);
      xSecondaryTo?.(0);
      xFgTo?.(0);
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    section.addEventListener('pointerleave', onPointerLeave, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      section.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  // GSAP ScrollTrigger multi-plane depth parallax choreography
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      gsap.set(bgLayerRef.current, { scale: 1.06, yPercent: 0, force3D: true });
      gsap.set(titlePrimaryWrapRef.current, { yPercent: 0, force3D: true });
      gsap.set(titleSecondaryWrapRef.current, { yPercent: 0, force3D: true });
      gsap.set(fgLayerRef.current, {
        yPercent: 2,
        scale: 1,
        transformOrigin: '50% 100%',
        force3D: true,
      });
      gsap.set(exploreCtaWrapRef.current, {
        y: 26,
        scale: 0.94,
        autoAlpha: 0,
        pointerEvents: 'none',
        force3D: true,
      });
      gsap.set(exploreArrowTrackRef.current, {
        x: -10,
        autoAlpha: 0,
        force3D: true,
      });

      const tl = gsap.timeline({
        defaults: { ease: 'none', force3D: true },
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: '+=78%',
          pin: true,
          scrub: 0.2,
          anticipatePin: 1,
          fastScrollEnd: true,
          refreshPriority: 1,
          invalidateOnRefresh: true,
        },
      });

      // Layer 0: Background sky subtle push-back and downward horizon drift
      tl.fromTo(
        bgLayerRef.current,
        { scale: 1.06, yPercent: 0 },
        { scale: 1.0, yPercent: 7, duration: 1 },
        0
      );

      // Layer 1A: 'Jonopod' in white ITC Bauhaus parallaxes DOWNWARD behind the transparent building
      tl.fromTo(
        titlePrimaryWrapRef.current,
        { yPercent: 0 },
        { yPercent: 88, duration: 1 },
        0
      );

      // Layer 1B: 'Properties' in white ITC Bauhaus parallaxes DOWNWARD behind the building
      tl.fromTo(
        titleSecondaryWrapRef.current,
        { yPercent: 0 },
        { yPercent: 104, duration: 1 },
        0
      );

      // Layer 2: Foreground building + lawn rises UPWARD and scales forward from bottom edge
      tl.fromTo(
        fgLayerRef.current,
        { yPercent: 2, scale: 1 },
        { yPercent: 0, scale: 1.08, duration: 1 },
        0
      );

      // Layer 3: 'Explore Properties' CTA rises softly at the bottom of the hero on scroll
      tl.fromTo(
        exploreCtaWrapRef.current,
        { y: 26, scale: 0.94, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: 0.42, ease: 'power2.out' },
        0.22
      );
      tl.set(exploreCtaWrapRef.current, { pointerEvents: 'auto' }, 0.3);
      tl.fromTo(
        exploreArrowTrackRef.current,
        { x: -10, autoAlpha: 0 },
        { x: 0, autoAlpha: 1, duration: 0.38, ease: 'power3.out' },
        0.34
      );
    }, section);

    return () => ctx.revert();
  }, []);

  // Entrance reveal once preloader completes
  useEffect(() => {
    if (!ready || hasEnteredRef.current || !sectionRef.current) return;
    hasEnteredRef.current = true;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'expo.out', force3D: true } });

      tl.fromTo(
        titlePrimaryTextRef.current,
        { yPercent: 28, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 1.1 },
        0.06
      )
        .fromTo(
          titleSecondaryTextRef.current,
          { yPercent: 32, autoAlpha: 0 },
          { yPercent: 0, autoAlpha: 1, duration: 1.1 },
          0.12
        )
        .fromTo(
          fgImgRef.current,
          { yPercent: 6, autoAlpha: 0 },
          { yPercent: 0, autoAlpha: 1, duration: 1.15 },
          0.02
        );
    }, sectionRef.current);

    return () => ctx.revert();
  }, [ready]);

  return (
    <>
      <section
        id="home"
        ref={sectionRef}
        aria-label="Jonopod Properties"
        className="relative z-10 h-screen h-[100dvh] w-full overflow-hidden bg-[#1e78e8] select-none"
      >
        {/* =====================================================================
            LAYER 0 (z-0): SKY BACKGROUND IMAGE (src/assets/hero-images/bg.webp)
        ====================================================================== */}
        <div
          ref={bgLayerRef}
          data-hero-bg
          className="pointer-events-none absolute inset-0 z-0 will-change-transform"
        >
          <img
            ref={bgImgRef}
            src={bgImg}
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            decoding="async"
            width={1678}
            height={937}
            className="h-full w-full scale-[1.04] object-cover object-center"
            draggable={false}
          />
        </div>

        {/* =====================================================================
            LAYER 1 (z-10): WHITE 'Jonopod' + 'Properties'
            Strictly BEHIND fg.webp
        ====================================================================== */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center pt-[13vh] sm:pt-[13.5vh] md:pt-[14vh] px-4">
          <h1 className="w-full flex flex-col items-center text-center">
            <div
              ref={titlePrimaryWrapRef}
              data-hero-title-primary
              className="w-full flex justify-center will-change-transform"
            >
              <span
                ref={titlePrimaryTextRef}
                style={{ fontFamily: "'ITC Bauhaus', 'itc bauhaus', 'itc bauhuas', sans-serif" }}
                className="block font-bauhaus font-bold text-white text-[18vw] sm:text-[13.8vw] md:text-[12.8vw] lg:text-[12vw] leading-[0.82] tracking-[-0.015em] whitespace-nowrap [text-shadow:0_8px_30px_rgba(8,38,94,0.28)]"
              >
                Jonopod
              </span>
            </div>

            <div
              ref={titleSecondaryWrapRef}
              data-hero-title-secondary
              className="w-full flex justify-center mt-1 sm:mt-1.5 md:mt-2 will-change-transform"
            >
              <span
                ref={titleSecondaryTextRef}
                style={{ fontFamily: "'ITC Bauhaus', 'itc bauhaus', 'itc bauhuas', sans-serif" }}
                className="block font-bauhaus font-bold text-white text-[13vw] sm:text-[9.5vw] md:text-[8.8vw] lg:text-[8.2vw] leading-[0.86] tracking-[0.015em] whitespace-nowrap [text-shadow:0_8px_28px_rgba(8,38,94,0.28)]"
              >
                Properties
              </span>
            </div>
          </h1>
        </div>

        {/* =====================================================================
            LAYER 2 (z-20): FOREGROUND TRANSPARENT WEBP (src/assets/hero-images/fg.webp)
            Renders in front of 'Jonopod' & 'Properties' so the building overlaps the text
        ====================================================================== */}
        <div
          ref={fgLayerRef}
          data-hero-fg
          className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center will-change-transform"
        >
          <img
            ref={fgImgRef}
            src={fgImg}
            alt="Jonopod luxury architectural residence"
            fetchPriority="high"
            decoding="async"
            width={1678}
            height={937}
            className="h-full w-full object-cover object-bottom"
            draggable={false}
          />

          {/* Subtle bottom vignette for seamless grounding */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#0f1c0b]/42 via-[#0f1c0b]/12 to-transparent"
          />
        </div>

        {/* =====================================================================
            LAYER 3 (z-30): SCROLL-REVEALED 'Explore Properties' CTA
            Anchored at the bottom of the hero, clearing the bridge bar arch
        ====================================================================== */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center pb-[100px] sm:pb-[112px] md:pb-[76px] lg:pb-[82px] px-4">
          <div
            ref={exploreCtaWrapRef}
            data-hero-explore-cta
            className="opacity-0 invisible pointer-events-none will-change-transform"
          >
            <button
              id="hero-explore-btn"
              type="button"
              onClick={onExplore}
              className="group relative inline-flex items-center rounded-full p-1 bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/45 hover:border-white/70 shadow-[0_22px_52px_-12px_rgba(12,18,10,0.52),0_4px_16px_-4px_rgba(12,18,10,0.28)] hover:shadow-[0_28px_60px_-12px_rgba(12,18,10,0.6),0_0_0_1px_rgba(255,255,255,0.35)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#181512] cursor-pointer motion-reduce:transition-none"
            >
              <span className="relative inline-flex items-center gap-3 sm:gap-3.5 overflow-hidden rounded-full bg-[#FAF9F6] group-hover:bg-[#FFFFFF] pl-5 pr-1.5 py-1.5 sm:pl-6 sm:pr-1.5 sm:py-1.5 border border-[#181512]/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,1)] transition-colors duration-300">
                {/* Delicate silk sheen sweep on hover */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -translate-x-[120%] bg-gradient-to-r from-transparent via-white/85 to-transparent transition-transform duration-[850ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[120%] motion-reduce:hidden"
                />

                {/* Warm bronze architectural accent dot */}
                <span
                  aria-hidden="true"
                  className="relative h-1.5 w-1.5 rounded-full bg-[#9A6B3B] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-125 motion-reduce:transition-none"
                />

                <span className="relative whitespace-nowrap font-sans text-[13px] sm:text-sm md:text-[15px] font-semibold tracking-[0.01em] text-[#181512] group-hover:text-[#7D5328] transition-colors duration-300">
                  Explore Properties
                </span>

                {/* Circular arrow medallion with dual-layer portal slide */}
                <span
                  aria-hidden="true"
                  className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#181512] text-[#FAF9F6] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06] group-hover:bg-[#9A6B3B] motion-reduce:transition-none"
                >
                  <span
                    ref={exploreArrowTrackRef}
                    className="relative inline-flex h-full w-full items-center justify-center will-change-transform"
                  >
                    <AestheticArrow className="h-[17px] w-[17px] sm:h-[19px] sm:w-[19px] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[175%] motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
                    <AestheticArrow className="absolute h-[17px] w-[17px] sm:h-[19px] sm:w-[19px] -translate-x-[175%] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0 motion-reduce:hidden" />
                  </span>
                </span>
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BRIDGE BAR (z-30): STRADDLES 50% IN HERO & 50% IN PHILOSOPHY SECTION
          MOBILE (< md): FULL-WIDTH ROUNDED WHITE SHEET OVERLAPPING HERO BOTTOM
          DESKTOP (md+): ARCHITECTURAL WHITE ARCH WITH S-CURVE CUTOUT WINGS
      ====================================================================== */}
      <div className="relative z-30 h-0 w-full select-none">
        <div className="pointer-events-none absolute inset-x-0 top-0 -translate-y-1/2 flex justify-center px-0 md:px-6 overflow-x-clip">
          <div className="relative w-full md:max-w-4xl pt-3.5 pb-2 px-3.5 sm:pt-4 sm:pb-3 sm:px-4 md:py-3 md:px-3.5">
            {/* Upper 50% white backdrop projecting into bottom of Hero:
                rounded full-width sheet on mobile, flat arch + S-curve wings on md+ */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[calc(50%+2px)] rounded-t-[26px] sm:rounded-t-[30px] md:rounded-t-none bg-[#ffffff]"
            >
              {/* Left Curved White Cutout Wing (Desktop / Tablet md+) */}
              <svg
                className="hidden md:block absolute right-full bottom-0 -mr-px h-full md:w-16 lg:w-24 text-[#ffffff] fill-current"
                viewBox="0 0 80 64"
                preserveAspectRatio="none"
                shapeRendering="geometricPrecision"
              >
                <path d="M 0,64 C 38,64 42,0 80,0 L 80,64 Z" />
              </svg>

              {/* Right Curved White Cutout Wing (Desktop / Tablet md+) */}
              <svg
                className="hidden md:block absolute left-full bottom-0 -ml-px h-full md:w-16 lg:w-24 text-[#ffffff] fill-current"
                viewBox="0 0 80 64"
                preserveAspectRatio="none"
                shapeRendering="geometricPrecision"
              >
                <path d="M 0,0 C 38,0 42,64 80,64 L 0,64 Z" />
              </svg>
            </div>

            {/* Interactive Bridge Bar */}
            <div
              ref={bottomDockRef}
              className="pointer-events-auto relative z-10 w-full overflow-hidden rounded-xl sm:rounded-[14px] md:rounded-xl bg-[#FAF9F6] border border-[#181512]/12 shadow-[0_18px_45px_-14px_rgba(15,23,42,0.18)] md:shadow-[0_22px_55px_-12px_rgba(15,23,42,0.28)] px-3 py-2 sm:px-4 sm:py-2.5 md:px-5 md:py-3"
            >
              {/* Responsive Skyline Background (seamlessly framed for every viewport) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
              >
                {/* Mobile (< sm): single full-width skyline framed from spire tips to rooftops */}
                <img
                  src={buttonBgImg}
                  alt=""
                  decoding="async"
                  draggable={false}
                  className="sm:hidden h-full w-full object-cover object-[50%_68%] opacity-[0.32] mix-blend-multiply"
                />

                {/* Tablet (sm .. < md): 2 seamlessly mirrored skyline segments */}
                <div className="hidden sm:flex md:hidden h-full w-full opacity-[0.32] mix-blend-multiply">
                  <img
                    src={buttonBgImg}
                    alt=""
                    decoding="async"
                    draggable={false}
                    className="h-full w-1/2 shrink-0 scale-x-[1.01] object-cover object-[50%_68%]"
                  />
                  <img
                    src={buttonBgImg}
                    alt=""
                    decoding="async"
                    draggable={false}
                    className="h-full w-1/2 shrink-0 -scale-x-[1.01] object-cover object-[50%_68%]"
                  />
                </div>

                {/* Desktop (md+): 3 seamlessly mirrored skyline segments sized for the wide bar */}
                <div className="hidden md:flex h-full w-full opacity-[0.34] mix-blend-multiply">
                  <img
                    src={buttonBgImg}
                    alt=""
                    decoding="async"
                    draggable={false}
                    className="h-full w-1/3 shrink-0 scale-x-[1.01] object-cover object-[50%_62%]"
                  />
                  <img
                    src={buttonBgImg}
                    alt=""
                    decoding="async"
                    draggable={false}
                    className="h-full w-1/3 shrink-0 -scale-x-[1.01] object-cover object-[50%_62%]"
                  />
                  <img
                    src={buttonBgImg}
                    alt=""
                    decoding="async"
                    draggable={false}
                    className="h-full w-1/3 shrink-0 scale-x-[1.01] object-cover object-[50%_62%]"
                  />
                </div>

                {/* Balanced ivory atmospheric veil so overlay labels read crisply over the skyline */}
                <div className="absolute inset-0 bg-gradient-to-b from-[#FAF9F6]/80 via-[#FAF9F6]/60 to-[#FAF9F6]/35" />
              </div>

              <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 items-center gap-y-2 md:gap-y-0 md:divide-x md:divide-[#181512]/14">
                {HERO_CARDS.map(({ title, Icon }) => (
                  <button
                    key={title}
                    type="button"
                    onClick={onExplore}
                    className="group flex items-center justify-center gap-3 px-2 sm:px-5 py-2 text-left md:text-center transition-colors cursor-pointer rounded-md md:rounded-none hover:bg-white/55 md:hover:bg-transparent"
                  >
                    <span className="inline-flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-white/95 backdrop-blur-xs border border-[#181512]/14 shadow-[0_3px_12px_-3px_rgba(24,21,18,0.16)] group-hover:bg-[#181512] group-hover:border-[#181512] text-[#0F0D0B] group-hover:text-white transition-colors duration-300">
                      <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.2} />
                    </span>

                    <span className="w-16 sm:w-[4.5rem] md:w-auto whitespace-nowrap font-sans text-[15px] sm:text-[17px] font-bold tracking-tight text-[#0F0D0B] [text-shadow:0_0_16px_rgba(255,255,255,1),0_0_6px_rgba(255,255,255,0.96),0_1px_2px_rgba(255,255,255,0.95)] group-hover:text-[#7D4F22] transition-colors">
                      {title}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};