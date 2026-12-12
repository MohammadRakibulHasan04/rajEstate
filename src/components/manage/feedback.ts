import React, { useCallback, useSyncExternalStore } from 'react';

/* ------------------------------------------------------------------
   Shared admin toast store + Firestore error formatter.
   Kept in a non-component module so fields.tsx stays 100% compatible
   with Vite React Fast Refresh and toasts survive /manage navigation.
------------------------------------------------------------------- */

export interface ToastMsg {
  id: number;
  text: string;
  tone: 'ok' | 'error' | 'info';
}

let toastStore: ToastMsg[] = [];
const toastListeners = new Set<() => void>();
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();

function emitToasts() {
  toastListeners.forEach((cb) => cb());
}

function subscribeToasts(cb: () => void) {
  toastListeners.add(cb);
  return () => toastListeners.delete(cb);
}

function getToastsSnapshot() {
  return toastStore;
}

export function dismissToast(id: number) {
  const timer = toastTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    toastTimers.delete(id);
  }
  const next = toastStore.filter((x) => x.id !== id);
  if (next.length !== toastStore.length) {
    toastStore = next;
    emitToasts();
  }
}

export function pushToast(text: string, tone: ToastMsg['tone'] = 'ok', durationMs = 4500): number {
  const id = Date.now() + Math.random();
  toastStore = [...toastStore, { id, text, tone }];
  emitToasts();
  const timer = setTimeout(() => dismissToast(id), durationMs);
  toastTimers.set(id, timer);
  return id;
}

export function useToasts() {
  const toasts = useSyncExternalStore(subscribeToasts, getToastsSnapshot, getToastsSnapshot);
  const push = useCallback((text: string, tone: ToastMsg['tone'] = 'ok', durationMs?: number) => {
    return pushToast(text, tone, durationMs);
  }, []);
  const dismiss = useCallback((id: number) => {
    dismissToast(id);
  }, []);

  const view = React.createElement(
    'div',
    {
      className: 'fixed bottom-6 right-6 z-[200] space-y-2 max-w-sm',
      role: 'status',
      'aria-live': 'polite',
    },
    toasts.map((t) =>
      React.createElement(
        'div',
        {
          key: t.id,
          className: `toast panel-glass rounded-xl px-5 py-3.5 text-sm border font-medium ${
            t.tone === 'error'
              ? 'border-red-500/40 text-red-800 bg-[#FEF2F2]/95'
              : t.tone === 'info'
                ? 'border-[#181512]/15 text-[#181512]'
                : 'border-[#9A6B3B]/50 text-[#5C3D1E]'
          }`,
        },
        t.text
      )
    )
  );

  return { push, dismiss, view };
}

/** Readable message from a Firestore error thrown by handleFirestoreError or Firebase SDK. */
export function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const permHint =
    'Permission denied by Firestore. Publish the updated firestore.rules in Firebase Console (Firestore Database → Rules) and confirm you are signed in as an admin.';
  try {
    const parsed = JSON.parse(raw);
    const msg: string = parsed.error ?? raw;
    if (/permission|insufficient/i.test(msg)) {
      return permHint;
    }
    return msg;
  } catch {
    if (/permission|insufficient/i.test(raw)) {
      return permHint;
    }
    return raw;
  }
}
