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
 * Module-level cache so decoded hero images and preloader completion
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
