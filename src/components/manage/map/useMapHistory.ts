import { useCallback, useMemo, useRef, useState } from 'react';

/* ------------------------------------------------------------------
   BOUNDED UNDO / REDO HISTORY HOOK FOR MAP STUDIO
------------------------------------------------------------------- */

const MAX_HISTORY = 50;

export function useMapHistory<T>(initial: T) {
  const [present, setPresent] = useState<T>(initial);
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const [, bump] = useState(0);

  const commit = useCallback((nextOrUpdater: T | ((prev: T) => T)) => {
    setPresent((prev) => {
      const next =
        typeof nextOrUpdater === 'function'
          ? (nextOrUpdater as (p: T) => T)(prev)
          : nextOrUpdater;
      if (next === prev) return prev;
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), prev];
      futureRef.current = [];
      return next;
    });
    bump((n) => n + 1);
  }, []);

  /** Replace current value without recording a new undo step (e.g., slider drag frames). */
  const replace = useCallback((nextOrUpdater: T | ((prev: T) => T)) => {
    setPresent(nextOrUpdater);
  }, []);

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (prev === undefined) return;
    setPresent((cur) => {
      futureRef.current = [cur, ...futureRef.current.slice(0, MAX_HISTORY - 1)];
      return prev;
    });
    bump((n) => n + 1);
  }, []);

  const redo = useCallback(() => {
    const next = futureRef.current.shift();
    if (next === undefined) return;
    setPresent((cur) => {
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), cur];
      return next;
    });
    bump((n) => n + 1);
  }, []);

  const reset = useCallback((value: T) => {
    pastRef.current = [];
    futureRef.current = [];
    setPresent(value);
    bump((n) => n + 1);
  }, []);

  const canUndo = pastRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;

  return useMemo(
    () => ({
      state: present,
      commit,
      replace,
      undo,
      redo,
      reset,
      canUndo,
      canRedo,
    }),
    [present, commit, replace, undo, redo, reset, canUndo, canRedo]
  );
}
