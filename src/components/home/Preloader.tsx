import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import logoIcon from '../../assets/logo-icon.webp';

interface PreloaderProps {
  progress: number; // 0..1
  loaded: boolean;
  onComplete: () => void;
}

/**
 * Full-screen intro curtain shown while the hero frames are decoded.
 * Counts up, then lifts away like a drafting sheet being pulled off.
 */
export const Preloader: React.FC<PreloaderProps> = ({ progress, loaded, onComplete }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const display = useRef({ value: 0 });
  const exited = useRef(false);

  // Smoothly animate the displayed counter toward the real progress.
  useEffect(() => {
    const tween = gsap.to(display.current, {
      value: progress * 100,
      duration: 0.6,
      ease: 'power2.out',
      onUpdate: () => {
        const v = Math.round(display.current.value);
        if (counterRef.current) counterRef.current.textContent = String(v).padStart(3, '0');
        if (barRef.current) barRef.current.style.transform = `scaleX(${display.current.value / 100})`;
      },
    });
    return () => {
      tween.kill();
    };
  }, [progress]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (!loaded || exited.current || !rootRef.current) return;
    exited.current = true;
    const root = rootRef.current;

    const tl = gsap.timeline({
      delay: 0.05,
      onComplete: () => {
        document.body.style.overflow = '';
        onComplete();
      },
    });

    tl.to(root.querySelectorAll('[data-pl-fade]'), {
      opacity: 0,
      y: -20,
      duration: 0.45,
      stagger: 0.04,
      ease: 'power2.in',
    })
      .to(root.querySelector('[data-pl-word]'), { yPercent: -110, duration: 0.6, ease: 'expo.in' }, '<')
      .to(root, { yPercent: -100, duration: 0.8, ease: 'expo.inOut' }, '-=0.2')
      .set(root, { display: 'none' });
  }, [loaded, onComplete]);

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[100] bg-[#ffffff] text-[#181512] flex flex-col justify-between px-6 md:px-12 py-8 md:py-10 overflow-hidden"
      aria-busy={!loaded}
      aria-label="Loading Jonopod Properties"
    >
      <div className="hero-grid opacity-80" />
      <div className="grain" />

      <div className="relative flex items-center justify-between text-[10px] font-mono tracking-[0.32em] uppercase text-[#786F63]" data-pl-fade>
        <div className="flex items-center gap-2.5">
          <img src={logoIcon} alt="" className="w-4 h-4 object-contain opacity-75" />
          <span>Jonopod Properties · Architectural Residences</span>
        </div>
        <span className="hidden sm:inline">Est. MMXXVI</span>
      </div>

      <div className="relative flex flex-col items-center text-center">
        <img
          src={logoIcon}
          alt="Jonopod Properties"
          className="w-14 h-14 sm:w-16 sm:h-16 md:w-20 md:h-20 object-contain mb-4"
          data-pl-fade
        />
        <span className="reveal-line">
          <span data-pl-word className="font-display font-light text-[13vw] sm:text-[12vw] md:text-[8.5rem] leading-none tracking-[0.06em] uppercase text-[#181512]">
            Jonopod
          </span>
        </span>
        <span className="mt-2 text-[10px] sm:text-xs font-mono tracking-[0.38em] uppercase text-[#9A6B3B]" data-pl-fade>
          Properties
        </span>
        <span className="mt-4 font-display italic text-lg md:text-xl text-[#5C5346]" data-pl-fade>
          Drafting your residence&hellip;
        </span>
      </div>

      <div className="relative" data-pl-fade>
        <div className="flex items-end justify-between mb-4">
          <span className="text-[10px] font-mono tracking-[0.32em] uppercase text-[#786F63]">Blueprint → Reality</span>
          <span className="font-display font-light text-5xl md:text-7xl tabular-nums leading-none text-[#181512]">
            <span ref={counterRef}>000</span>
            <span className="text-[#9A6B3B] text-2xl md:text-3xl align-top ml-1">%</span>
          </span>
        </div>
        <div className="h-px w-full bg-[#181512]/12 overflow-hidden">
          <div ref={barRef} className="h-full w-full origin-left bg-gradient-to-r from-[#C89B62] via-[#9A6B3B] to-[#684724]" style={{ transform: 'scaleX(0)' }} />
        </div>
      </div>
    </div>
  );
};
