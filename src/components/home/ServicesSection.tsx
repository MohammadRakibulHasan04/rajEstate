import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Camera,
  FileText,
  MapPin,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { ArchitecturalGraphLayer } from './ArchitecturalGraphLayer';

import serviceImg1 from '../../assets/service-images/1.webp';
import serviceImg2 from '../../assets/service-images/2.webp';
import serviceImg3 from '../../assets/service-images/3.webp';
import serviceImg4 from '../../assets/service-images/4.webp';

gsap.registerPlugin(ScrollTrigger);

interface ServiceItem {
  id: string;
  index: string;
  pillar: string;
  shortTitle: [string, string];
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}

const SERVICES: ServiceItem[] = [
  {
    id: 'rajshahi',
    index: '01',
    pillar: 'Rajshahi',
    shortTitle: ['Exclusively', 'Rajshahi'],
    title: 'Exclusively Focused on Rajshahi',
    description:
      'Our focus is entirely on Rajshahi and its real estate market. We bring together a curated collection of properties from across the city, helping you explore local opportunities and find the right property with ease.',
    image: serviceImg1,
    imageAlt: 'Modern two-storey architectural residence model',
    Icon: MapPin,
  },
  {
    id: 'details',
    index: '02',
    pillar: 'Details',
    shortTitle: ['Detailed', 'Information'],
    title: 'Detailed & Organized Information',
    description:
      'From size, price, and floor details to nearby schools, hospitals, and markets, we bring all essential property information together for informed decisions.',
    image: serviceImg2,
    imageAlt: 'Isometric architectural residence with courtyard and sunlit rooms',
    Icon: FileText,
  },
  {
    id: 'visuals',
    index: '03',
    pillar: 'Visuals',
    shortTitle: ['Authentic', 'Visuals'],
    title: 'Authentic Photos & Visuals',
    description:
      'Explore properties before visiting through real photographs, floor plans, satellite views, and videos, giving you a clearer picture of what to expect.',
    image: serviceImg3,
    imageAlt: 'Open structural cutaway architectural model showing interior layout',
    Icon: Camera,
  },
  {
    id: 'verification',
    index: '04',
    pillar: 'Verified',
    shortTitle: ['On-Site', 'Verification'],
    title: 'On-Site Visits & Initial Verification',
    description:
      'Every property is personally listed by our team. We conduct on-site visits and preliminary assessments from an engineering perspective before publishing a listing.',
    image: serviceImg4,
    imageAlt: 'Finished landscaped courtyard and residential garden diorama',
    Icon: ShieldCheck,
  },
];

const TOTAL = SERVICES.length;

function progressToIndex(progress: number): number {
  const clamped = Math.max(0, Math.min(0.9999, progress));
  return Math.min(TOTAL - 1, Math.floor(clamped * TOTAL));
}

export const ServicesSection: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const activeIndexRef = useRef<number>(0);
  const sectionRef = useRef<HTMLElement>(null);
  const desktopDeckWrapRef = useRef<HTMLDivElement>(null);
  const progressBarRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeTriggerRef = useRef<ScrollTrigger | null>(null);
  const manualScrollUntilRef = useRef<number>(0);

  // Mobile card deck refs (all 4 cards visible together inside a fixed-height sticky stage)
  const mobileRunwayRef = useRef<HTMLDivElement>(null);
  const mobileStageRef = useRef<HTMLDivElement>(null);
  const mobileDeckRef = useRef<HTMLDivElement>(null);
  const mobileCardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mobileCollapsedRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const mobileExpandedRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mobileImgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const mobileProgressRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const mobileMetricsRef = useRef<{ collapsedH: number; expandedH: number } | null>(null);

  const syncProgressBars = useCallback((progress: number) => {
    const scaled = Math.max(0, Math.min(1, progress)) * TOTAL;
    for (let i = 0; i < TOTAL; i++) {
      const fill = Math.max(0, Math.min(1, scaled - i));
      const dBar = progressBarRefs.current[i];
      if (dBar) dBar.style.transform = `scaleX(${fill.toFixed(4)})`;
      const mBar = mobileProgressRefs.current[i];
      if (mBar) mBar.style.transform = `scaleX(${fill.toFixed(4)})`;
    }
  }, []);

  /**
   * Self-completing, razor-sharp card transition on mobile:
   * cards always settle 100% open or 100% closed (never stuck mid-crossfade).
   */
  const animateMobileDeckTo = useCallback((targetIdx: number, instant = false) => {
    const metrics = mobileMetricsRef.current;
    if (!metrics) return;
    const { collapsedH, expandedH } = metrics;

    for (let i = 0; i < TOTAL; i++) {
      const card = mobileCardRefs.current[i];
      const collapsedEl = mobileCollapsedRefs.current[i];
      const expandedEl = mobileExpandedRefs.current[i];
      const imgEl = mobileImgRefs.current[i];
      const isOpen = i === targetIdx;

      if (instant) {
        if (card) {
          gsap.set(card, {
            height: isOpen ? expandedH : collapsedH,
            borderColor: isOpen ? 'rgba(154, 107, 59, 0.26)' : 'rgba(24, 21, 18, 0.07)',
          });
        }
        if (collapsedEl) {
          gsap.set(collapsedEl, {
            autoAlpha: isOpen ? 0 : 1,
            y: 0,
            pointerEvents: isOpen ? 'none' : 'auto',
            clearProps: 'transform',
          });
        }
        if (expandedEl) {
          gsap.set(expandedEl, {
            autoAlpha: isOpen ? 1 : 0,
            y: 0,
            pointerEvents: isOpen ? 'auto' : 'none',
            clearProps: 'transform',
          });
        }
        if (imgEl) {
          gsap.set(imgEl, { scale: 1, clearProps: 'transform' });
        }
        continue;
      }

      if (card) {
        gsap.to(card, {
          height: isOpen ? expandedH : collapsedH,
          borderColor: isOpen ? 'rgba(154, 107, 59, 0.26)' : 'rgba(24, 21, 18, 0.07)',
          duration: 0.48,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }

      if (isOpen) {
        // Dismiss collapsed bar quickly, then reveal expanded card cleanly (no double-exposure)
        if (collapsedEl) {
          gsap.to(collapsedEl, {
            autoAlpha: 0,
            y: -4,
            duration: 0.14,
            ease: 'power2.out',
            overwrite: 'auto',
            onStart: () => {
              collapsedEl.style.pointerEvents = 'none';
            },
          });
        }
        if (expandedEl) {
          gsap.fromTo(
            expandedEl,
            { autoAlpha: 0, y: 10 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.34,
              delay: 0.12,
              ease: 'power3.out',
              overwrite: 'auto',
              onStart: () => {
                expandedEl.style.pointerEvents = 'auto';
              },
              onComplete: () => {
                gsap.set(expandedEl, { clearProps: 'transform' });
              },
            }
          );
        }
        if (imgEl) {
          gsap.fromTo(
            imgEl,
            { scale: 1.04 },
            {
              scale: 1,
              duration: 0.46,
              delay: 0.08,
              ease: 'power3.out',
              overwrite: 'auto',
              onComplete: () => {
                gsap.set(imgEl, { clearProps: 'transform' });
              },
            }
          );
        }
      } else {
        // Dismiss expanded view swiftly, then bring back crisp unfocused card row
        if (expandedEl) {
          gsap.to(expandedEl, {
            autoAlpha: 0,
            y: -6,
            duration: 0.14,
            ease: 'power2.out',
            overwrite: 'auto',
            onStart: () => {
              expandedEl.style.pointerEvents = 'none';
            },
          });
        }
        if (collapsedEl) {
          gsap.fromTo(
            collapsedEl,
            { autoAlpha: 0, y: 4 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.28,
              delay: 0.14,
              ease: 'power3.out',
              overwrite: 'auto',
              onStart: () => {
                collapsedEl.style.pointerEvents = 'auto';
              },
              onComplete: () => {
                gsap.set(collapsedEl, { clearProps: 'transform' });
              },
            }
          );
        }
      }
    }
  }, []);

  // Scroll-driven card opening (pinned horizontal deck on lg+, crisp threshold-driven vertical deck on < lg)
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMotion(prefersReduced);
    if (prefersReduced) {
      syncProgressBars(1 / TOTAL);
      return;
    }

    const mm = gsap.matchMedia();

    // Desktop (lg+): Pin only once the card deck has generous breathing room below it, then advance 01 -> 04
    mm.add('(min-width: 1024px)', () => {
      mobileMetricsRef.current = null;
      const deckWrap = desktopDeckWrapRef.current;

      const trigger = ScrollTrigger.create({
        trigger: deckWrap || section,
        pin: section,
        start: deckWrap ? 'bottom 86%' : 'top top',
        end: '+=190%',
        scrub: 0.2,
        anticipatePin: 1,
        fastScrollEnd: true,
        refreshPriority: 0,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          syncProgressBars(self.progress);
          if (performance.now() < manualScrollUntilRef.current) return;
          const nextIdx = progressToIndex(self.progress);
          if (nextIdx !== activeIndexRef.current) {
            activeIndexRef.current = nextIdx;
            setActiveIndex(nextIdx);
          }
        },
      });

      activeTriggerRef.current = trigger;
      syncProgressBars(trigger.progress);

      return () => {
        if (activeTriggerRef.current === trigger) {
          activeTriggerRef.current = null;
        }
        trigger.kill();
      };
    });

    // Mobile & Tablet (< lg): Fixed-height sticky deck with crisp, self-completing GSAP card transitions
    mm.add('(max-width: 1023px)', () => {
      const runway = mobileRunwayRef.current;
      const deck = mobileDeckRef.current;
      if (!runway || !deck) return;

      const isTablet = window.innerWidth >= 640;
      const collapsedH = isTablet ? 74 : 66;
      const gap = isTablet ? 12 : 10;
      const stageH = Math.max(516, Math.min(window.innerHeight - 108, isTablet ? 676 : 636));
      const expandedH = stageH - (TOTAL - 1) * collapsedH - (TOTAL - 1) * gap;

      mobileMetricsRef.current = { collapsedH, expandedH };
      deck.style.height = `${stageH}px`;
      deck.style.gap = `${gap}px`;

      // Lock each inner layer to its exact final height so text never squishes or blurs
      for (let i = 0; i < TOTAL; i++) {
        const collapsedEl = mobileCollapsedRefs.current[i];
        const expandedEl = mobileExpandedRefs.current[i];
        if (collapsedEl) collapsedEl.style.height = `${collapsedH}px`;
        if (expandedEl) expandedEl.style.height = `${expandedH}px`;
      }

      animateMobileDeckTo(activeIndexRef.current, true);

      const trigger = ScrollTrigger.create({
        trigger: runway,
        start: 'top 76px',
        end: 'bottom bottom',
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          syncProgressBars(self.progress);
          if (performance.now() < manualScrollUntilRef.current) return;
          const nextIdx = progressToIndex(self.progress);
          if (nextIdx !== activeIndexRef.current) {
            activeIndexRef.current = nextIdx;
            setActiveIndex(nextIdx);
            animateMobileDeckTo(nextIdx, false);
          }
        },
      });

      activeTriggerRef.current = trigger;
      syncProgressBars(trigger.progress);

      return () => {
        if (activeTriggerRef.current === trigger) {
          activeTriggerRef.current = null;
        }
        trigger.kill();
        mobileMetricsRef.current = null;
        deck.style.height = '';
        deck.style.gap = '';
      };
    });

    ScrollTrigger.refresh();

    return () => {
      mm.revert();
    };
  }, [animateMobileDeckTo, syncProgressBars]);

  // Manual click / tap / keyboard selection stays seamlessly synced with ScrollTrigger position
  const selectCard = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(TOTAL - 1, idx));
      activeIndexRef.current = clamped;
      setActiveIndex(clamped);
      animateMobileDeckTo(clamped, false);

      const trigger = activeTriggerRef.current;
      if (trigger && trigger.end > trigger.start) {
        manualScrollUntilRef.current = performance.now() + 650;
        const targetProgress = (clamped + 0.5) / TOTAL;
        const targetY = trigger.start + targetProgress * (trigger.end - trigger.start);
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      } else {
        syncProgressBars((clamped + 1) / TOTAL);
      }
    },
    [animateMobileDeckTo, syncProgressBars]
  );

  return (
    <section
      id="services"
      ref={sectionRef}
      aria-labelledby="services-heading"
      className="relative overflow-x-clip bg-[#ffffff] text-[#181512] border-t border-[#181512]/[0.07] py-20 sm:py-24 lg:pt-24 lg:pb-24"
    >
      {/* Clean aesthetic intelligent grid blooming behind the header & floating cards */}
      <ArchitecturalGraphLayer variant="services" />

      {/* Decorative background watermark wrapped in its own overflow-hidden layer so sticky works */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="text-outline absolute top-10 left-0 whitespace-nowrap font-display font-light italic text-[18vw] leading-none select-none opacity-60">
          Services
        </span>
      </div>

      <div className="relative w-full max-w-[86rem] mx-auto px-5 sm:px-8 md:px-12 lg:px-16 space-y-10 lg:space-y-8 xl:space-y-10">
        {/* ── 1. EDITORIAL HEADING STRIP (consistent with Philosophy & Residences) ── */}
        <div className="grid lg:grid-cols-12 gap-6 lg:gap-10 items-end" data-reveal>
          <div className="lg:col-span-10 max-w-4xl">
            <div className="eyebrow mb-4 sm:mb-5">Our Services</div>
            <h2
              id="services-heading"
              className="font-display font-light text-4xl sm:text-5xl lg:text-6xl xl:text-[4.25rem] leading-[1.2] sm:leading-[1.24] tracking-normal py-1 text-[#181512]"
            >
              Every step home,{' '}
              <em className="italic text-gradient-gold">thoughtfully orchestrated</em>
            </h2>
          </div>
        </div>

        {/* ── 2A. DESKTOP SCROLL-DRIVEN EXPANDING 4-CARD DECK (lg+) ── */}
        <div ref={desktopDeckWrapRef} className="hidden lg:block space-y-5" data-reveal>
          <div
            className="flex items-center gap-4 xl:gap-5 h-[clamp(388px,52dvh,504px)]"
            role="tablist"
            aria-label="Jonopod property services"
          >
            {SERVICES.map((service, idx) => {
              const isActive = activeIndex === idx;
              const Icon = service.Icon;

              return (
                <div
                  key={service.id}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isActive}
                  onClick={() => selectCard(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectCard(idx);
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      selectCard((idx + 1) % TOTAL);
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      selectCard((idx - 1 + TOTAL) % TOTAL);
                    }
                  }}
                  className={`group relative rounded-[26px] bg-[#FFFFFF] overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[#9A6B3B]/60 focus-visible:ring-offset-2 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isActive
                      ? 'flex-[2.25_1_0%] h-full border border-[#181512]/[0.08] shadow-[0_28px_68px_-24px_rgba(24,21,18,0.14),0_6px_22px_-6px_rgba(24,21,18,0.05)] cursor-default'
                      : 'flex-[1_1_0%] h-[88%] border border-[#181512]/[0.06] shadow-[0_16px_42px_-24px_rgba(24,21,18,0.10),0_2px_10px_-4px_rgba(24,21,18,0.04)] hover:border-[#9A6B3B]/35 hover:shadow-[0_22px_50px_-22px_rgba(154,107,59,0.18)] hover:-translate-y-1 cursor-pointer'
                  }`}
                >
                  {/* EXPANDED CARD STATE */}
                  <div
                    aria-hidden={!isActive}
                    className={`absolute inset-0 p-3.5 xl:p-4 flex flex-col justify-between transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isActive
                        ? 'opacity-100 translate-y-0 delay-100 pointer-events-auto'
                        : 'opacity-0 translate-y-2 pointer-events-none'
                    }`}
                  >
                    {/* Full-Bleed 16:9 Image Frame */}
                    <div className="relative w-full aspect-[16/9] max-h-[52%] rounded-[18px] overflow-hidden bg-[#FFFFFF] shrink-0">
                      <img
                        src={service.image}
                        alt={service.imageAlt}
                        loading="lazy"
                        decoding="async"
                        className="block w-full h-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                      />
                    </div>

                    {/* Description Body */}
                    <div className="px-4 xl:px-5 pt-3 pb-4 flex-1 flex flex-col justify-end min-w-[280px]">
                      <span className="inline-flex items-center justify-center w-8 h-8 xl:w-9 xl:h-9 rounded-xl bg-[#F5F2EC] border border-[#181512]/[0.07] text-[#9A6B3B]">
                        <Icon className="w-4 h-4" strokeWidth={1.9} />
                      </span>

                      <h3 className="mt-2.5 xl:mt-3 font-display font-medium text-[1.7rem] xl:text-[2.1rem] leading-[1.12] tracking-[-0.012em] text-[#181512]">
                        {service.title}
                      </h3>

                      <p className="mt-2 text-[13px] xl:text-[14.5px] leading-[1.64] text-[#5C5346] font-normal max-w-md">
                        {service.description}
                      </p>
                    </div>
                  </div>

                  {/* COLLAPSED SIBLING CARD STATE */}
                  <div
                    aria-hidden={isActive}
                    className={`absolute inset-0 p-6 xl:p-7 flex flex-col justify-between transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isActive
                        ? 'opacity-0 -translate-y-1 pointer-events-none'
                        : 'opacity-100 translate-y-0 delay-100 pointer-events-auto'
                    }`}
                  >
                    <span className="font-display font-light text-[3.1rem] xl:text-[3.9rem] leading-none tracking-tight text-[#181512]/[0.11] group-hover:text-[#9A6B3B]/30 transition-colors duration-500 select-none">
                      {service.index}.
                    </span>

                    <div>
                      <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F5F2EC] border border-[#181512]/[0.07] text-[#3D362E] group-hover:bg-[#9A6B3B]/12 group-hover:text-[#9A6B3B] group-hover:border-[#9A6B3B]/25 transition-colors duration-300 mb-3.5">
                        <Icon className="w-4 h-4" strokeWidth={1.9} />
                      </span>

                      <h3 className="font-display font-medium text-[1.35rem] xl:text-[1.55rem] leading-[1.18] tracking-[-0.01em] text-[#181512] group-hover:text-[#7D5328] transition-colors duration-300">
                        <span className="block">{service.shortTitle[0]}</span>
                        <span className="block">{service.shortTitle[1]}</span>
                      </h3>

                      <span className="mt-2.5 inline-flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.22em] uppercase text-[#8C8275] group-hover:text-[#9A6B3B] transition-colors">
                        <span>{service.pillar}</span>
                        <ArrowRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Subtle Scroll Progress Rail */}
          <div
            aria-hidden="true"
            className="grid grid-cols-4 gap-4 xl:gap-5 max-w-md mx-auto pt-1"
          >
            {SERVICES.map((service, idx) => (
              <button
                key={service.id}
                type="button"
                tabIndex={-1}
                onClick={() => selectCard(idx)}
                className="group/bar py-2 text-left cursor-pointer"
              >
                <span className="block h-[2px] w-full rounded-full bg-[#181512]/[0.09] overflow-hidden">
                  <span
                    ref={(el) => {
                      progressBarRefs.current[idx] = el;
                    }}
                    className="block h-full w-full origin-left bg-[#9A6B3B] will-change-transform"
                    style={{ transform: idx === 0 ? 'scaleX(1)' : 'scaleX(0)' }}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ── 2B. MOBILE & TABLET SCROLL-DRIVEN 4-CARD DECK (< lg) ── */}
        <div
          ref={mobileRunwayRef}
          className={`lg:hidden relative ${reducedMotion ? 'h-auto' : 'h-[215vh]'}`}
        >
          <div
            ref={mobileStageRef}
            className={reducedMotion ? 'space-y-3' : 'sticky top-[76px] space-y-3'}
          >
            <div
              ref={mobileDeckRef}
              className="flex flex-col gap-2.5 sm:gap-3"
              role="tablist"
              aria-label="Jonopod property services"
            >
              {SERVICES.map((service, idx) => {
                const isActive = activeIndex === idx;
                const Icon = service.Icon;

                return (
                  <div
                    key={service.id}
                    ref={(el) => {
                      mobileCardRefs.current[idx] = el;
                    }}
                    role="tab"
                    aria-selected={isActive}
                    className={`relative rounded-[22px] bg-[#FFFFFF] border overflow-hidden shrink-0 shadow-[0_14px_34px_-18px_rgba(24,21,18,0.12),0_2px_8px_-2px_rgba(24,21,18,0.04)] ${
                      reducedMotion
                        ? isActive
                          ? 'border-[#9A6B3B]/30'
                          : 'border-[#181512]/[0.07]'
                        : 'will-change-[height]'
                    }`}
                  >
                    {/* UNFOCUSED / COLLAPSED ARCHITECTURAL CARD ROW */}
                    <button
                      ref={(el) => {
                        mobileCollapsedRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => selectCard(idx)}
                      aria-hidden={reducedMotion ? isActive : undefined}
                      className={`${
                        reducedMotion
                          ? isActive
                            ? 'hidden'
                            : 'relative flex w-full py-3.5'
                          : 'absolute inset-x-0 top-0 flex w-full'
                      } items-center justify-between gap-3 px-4 sm:px-5 text-left cursor-pointer group/mcard`}
                    >
                      <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                        <span className="font-display font-light text-[1.75rem] sm:text-[2rem] leading-none tracking-tight text-[#181512]/[0.16] w-9 sm:w-10 shrink-0 select-none">
                          {service.index}.
                        </span>

                        <span
                          aria-hidden="true"
                          className="h-7 w-px bg-[#181512]/[0.08] shrink-0"
                        />

                        <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F5F2EC] border border-[#181512]/[0.06] text-[#4A433B] shrink-0">
                          <Icon className="w-4 h-4" strokeWidth={1.9} />
                        </span>

                        <div className="min-w-0">
                          <div className="font-display font-medium text-[1.12rem] sm:text-[1.25rem] leading-tight text-[#181512] truncate">
                            {service.title}
                          </div>
                          <div className="font-mono text-[9px] tracking-[0.22em] uppercase text-[#9A6B3B]/80 mt-0.5">
                            {service.pillar}
                          </div>
                        </div>
                      </div>

                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#FAF9F6] border border-[#181512]/[0.09] text-[#786F63] shrink-0">
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.9} />
                      </span>
                    </button>

                    {/* FOCUSED / EXPANDED ARCHITECTURAL CARD CONTENT */}
                    <div
                      ref={(el) => {
                        mobileExpandedRefs.current[idx] = el;
                      }}
                      aria-hidden={reducedMotion ? !isActive : undefined}
                      className={`${
                        reducedMotion
                          ? isActive
                            ? 'relative flex'
                            : 'hidden'
                          : 'absolute inset-x-0 top-0 flex'
                      } w-full flex-col justify-between p-3 sm:p-4`}
                    >
                      {/* Full-Bleed 16:9 Image Frame */}
                      <div className="relative w-full aspect-[16/9] flex-1 min-h-[136px] max-h-[235px] rounded-[16px] overflow-hidden bg-[#FFFFFF]">
                        <img
                          ref={(el) => {
                            mobileImgRefs.current[idx] = el;
                          }}
                          src={service.image}
                          alt={service.imageAlt}
                          loading="lazy"
                          decoding="async"
                          className="block w-full h-full object-cover object-center"
                        />
                      </div>

                      {/* Compact Editorial Copy */}
                      <div className="px-1.5 sm:px-2.5 pt-3 pb-2 shrink-0">
                        <div className="flex items-start gap-2.5">
                          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#F5F2EC] border border-[#181512]/[0.07] text-[#9A6B3B] shrink-0 mt-0.5">
                            <Icon className="w-4 h-4" strokeWidth={1.9} />
                          </span>
                          <h3 className="font-display font-medium text-[1.28rem] sm:text-[1.6rem] leading-[1.16] text-[#181512]">
                            {service.title}
                          </h3>
                        </div>

                        <p className="mt-2 text-[12.5px] sm:text-[13.5px] leading-[1.58] text-[#5C5346]">
                          {service.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Subtle 4-Segment Scroll Progress Indicator */}
            <div
              aria-hidden="true"
              className="grid grid-cols-4 gap-2.5 max-w-[220px] mx-auto pt-1"
            >
              {SERVICES.map((service, idx) => (
                <button
                  key={service.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => selectCard(idx)}
                  className="py-1.5 cursor-pointer"
                >
                  <span className="block h-[2px] w-full rounded-full bg-[#181512]/[0.1] overflow-hidden">
                    <span
                      ref={(el) => {
                        mobileProgressRefs.current[idx] = el;
                      }}
                      className="block h-full w-full origin-left bg-[#9A6B3B] will-change-transform"
                      style={{ transform: idx === 0 ? 'scaleX(1)' : 'scaleX(0)' }}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
