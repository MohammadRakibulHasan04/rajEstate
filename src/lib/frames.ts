import { useEffect, useRef, useState } from 'react';
import heroBgUrl from '../assets/hero-images/bg.webp';
import heroFgUrl from '../assets/hero-images/fg.webp';

/**
 * Only the images actually painted in the first viewport gate the intro.
 * (Previously every file in hero-images/ — ~6 MB — had to download before the
 * curtain lifted, which destroyed LCP.)
 */
const CRITICAL_HERO_URLS = [heroBgUrl, heroFgUrl];

/** Hard ceiling so slow networks never hold the page hostage behind the preloader. */
const MAX_PRELOAD_WAIT_MS = 2200;

/**
 * All hero video frames, resolved by Vite at build time and sorted
 * numerically (frame_001.png ... frame_NNN.webp).
 * Flexible: drop any number of frames into src/assets/frames/ and the
 * preloader + scroll sequence will automatically adapt.
 */
const frameModules = import.meta.glob(
  [
    '../assets/hero-images/*.png',
    '../assets/hero-images/*.webp',
    '../assets/hero-images/*.jpg',
  ],
  {
    eager: true,
    query: '?url',
    import: 'default',
  }
) as Record<string, string>;

export const FRAME_URLS: string[] = Object.keys(frameModules)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map((key) => frameModules[key]);

export const FRAME_COUNT = Math.max(1, FRAME_URLS.length);

/** Convenience accessor using 1-based frame numbers (as in the filenames). */
export const frameUrl = (frameNumber: number) => {
  if (FRAME_URLS.length === 0) return '';
  const idx = Math.min(FRAME_URLS.length, Math.max(1, frameNumber)) - 1;
  return FRAME_URLS[idx] || '';
};

/**
 * GPU-pinned ImageBitmap cache keyed by HTMLImageElement.
 * Prevents browser discardable-memory eviction from re-decoding JPEGs during fast scroll.
 */
const bitmapCache = new WeakMap<HTMLImageElement, ImageBitmap>();

export interface DrawableFrame {
  source: CanvasImageSource;
  width: number;
  height: number;
}

/**
 * Returns the fastest available drawable source (GPU-pinned ImageBitmap if ready,
 * otherwise the decoded HTMLImageElement) along with its intrinsic dimensions.
 */
export function getDrawableFrame(img: HTMLImageElement | undefined | null): DrawableFrame | null {
  if (!img || !img.complete || !img.naturalWidth) return null;
  const bmp = bitmapCache.get(img);
  if (bmp) {
    return { source: bmp, width: bmp.width, height: bmp.height };
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight };
}

/**
 * Module-level cache so decoded hero frames and preloader completion
 * persist across route changes without re-fetching or re-running the intro.
 */
let cachedImages: HTMLImageElement[] | null = null;
let cachedProgress = 0;
let cachedLoaded = false;
let decodePromise: Promise<void> | null = null;
const progressListeners = new Set<(p: number, done: boolean) => void>();

const INTRO_SESSION_KEY = 'jonopod_intro_played_v1';
let introPlayedMemory = (() => {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
})();

export function hasIntroPlayed(): boolean {
  return introPlayedMemory;
}

export function markIntroPlayed(): void {
  introPlayedMemory = true;
  try {
    sessionStorage.setItem(INTRO_SESSION_KEY, '1');
  } catch {
    // ignore storage restrictions
  }
}

function ensureFramesDecoded() {
  if (cachedImages && cachedLoaded) return;
  if (decodePromise) return;

  const urls = CRITICAL_HERO_URLS.filter(Boolean);
  if (urls.length === 0) {
    cachedImages = [];
    cachedProgress = 1;
    cachedLoaded = true;
    return;
  }

  let done = 0;
  const total = urls.length;

  const images = urls.map((src) => {
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'high';
    img.src = src;
    return img;
  });
  cachedImages = images;

  const notify = () => {
    progressListeners.forEach((cb) => cb(cachedProgress, cachedLoaded));
  };

  const finish = () => {
    if (cachedLoaded) return;
    cachedProgress = 1;
    cachedLoaded = true;
    notify();
  };

  const settle = () => {
    done += 1;
    cachedProgress = Math.max(cachedProgress, done / total);
    if (done >= total) {
      finish();
      return;
    }
    notify();
  };

  const timer = setTimeout(finish, MAX_PRELOAD_WAIT_MS);

  decodePromise = Promise.all(
    images.map((img) => {
      if (img.complete && img.naturalWidth) {
        settle();
        return Promise.resolve();
      }
      const p = img.decode
        ? img.decode()
        : new Promise<void>((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej();
          });
      return p.then(settle, settle);
    })
  ).then(() => {
    clearTimeout(timer);
  });
}

/**
 * Preloads and decodes every frame once per session so the scroll-driven
 * sequence never stutters and returning from a detail page is instant.
 */
export function useFramePreloader() {
  ensureFramesDecoded();
  const imagesRef = useRef<HTMLImageElement[]>(cachedImages || []);
  const [progress, setProgress] = useState(cachedProgress);
  const [loaded, setLoaded] = useState(cachedLoaded);

  useEffect(() => {
    ensureFramesDecoded();
    if (cachedImages) imagesRef.current = cachedImages;
    if (cachedLoaded) {
      setProgress(1);
      setLoaded(true);
      return;
    }

    const listener = (p: number, done: boolean) => {
      setProgress(p);
      if (done) setLoaded(true);
    };
    progressListeners.add(listener);
    return () => {
      progressListeners.delete(listener);
    };
  }, []);

  return { images: imagesRef, progress, loaded };
}
