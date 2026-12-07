/* ------------------------------------------------------------------
   FIREBASE ACCESS LAYER (lightweight)
   The Firebase SDK (~540 KB min / ~160 KB gzip) is loaded on demand via
   dynamic import, so the landing page can render and paint its hero
   without downloading, parsing or executing it first.
------------------------------------------------------------------- */
import type { User } from 'firebase/auth';

export type FirebaseCore = typeof import('./firebaseCore');

let corePromise: Promise<FirebaseCore> | null = null;
let coreModule: FirebaseCore | null = null;

/** Loads (once) and returns the initialized Firebase SDK. Use for user-initiated actions. */
export function loadFirebase(): Promise<FirebaseCore> {
  if (!corePromise) {
    corePromise = import('./firebaseCore').then((m) => {
      coreModule = m;
      return m;
    });
    corePromise.catch(() => {
      // Allow a retry on the next call if the chunk failed to download.
      corePromise = null;
    });
  }
  return corePromise;
}

let idlePromise: Promise<void> | null = null;

/**
 * Resolves once the page's critical resources have loaded (window `load`)
 * and the main thread is idle — background data sync starts here so it
 * never competes with the hero image / first paint for bandwidth or CPU.
 */
function whenPageIdle(): Promise<void> {
  if (idlePromise) return idlePromise;
  idlePromise = new Promise<void>((resolve) => {
    if (typeof window === 'undefined') return resolve();
    const idle = () => {
      const ric = (window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }).requestIdleCallback;
      if (ric) ric(() => resolve(), { timeout: 1500 });
      else setTimeout(resolve, 200);
    };
    if (document.readyState === 'complete') idle();
    else {
      window.addEventListener('load', idle, { once: true });
      // Safety net: never wait more than 3.5s for background data.
      setTimeout(resolve, 3500);
    }
  });
  return idlePromise;
}

/** Loads Firebase for background (non user-initiated) work after first paint. */
export function loadFirebaseWhenIdle(): Promise<FirebaseCore> {
  if (coreModule) return Promise.resolve(coreModule);
  return whenPageIdle().then(loadFirebase);
}

/**
 * Starts a Firebase-backed subscription lazily and returns a synchronous
 * unsubscribe function — drop-in for `useEffect(() => onSnapshot(...))`.
 */
export function lazySubscribe(start: (fb: FirebaseCore) => () => void, urgent = false): () => void {
  let cancelled = false;
  let unsub: (() => void) | null = null;
  (urgent ? loadFirebase() : loadFirebaseWhenIdle())
    .then((fb) => {
      if (!cancelled) unsub = start(fb);
    })
    .catch((err) => {
      console.warn('Firebase failed to load:', err);
    });
  return () => {
    cancelled = true;
    unsub?.();
  };
}

// Error Handling conformant to Firebase Integration Skill
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const currentUser = coreModule?.auth.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo: currentUser?.providerData?.map((p) => ({
        providerId: p.providerId,
        email: p.email,
      })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/** Connectivity probe. No longer fired on import (it cost a round-trip on every page load). */
export async function testConnection(): Promise<boolean> {
  try {
    const fb = await loadFirebase();
    await fb.getDocFromServer(fb.doc(fb.db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client offline status detected. Checking network connection.');
    }
    return false;
  }
}

export type { User };
