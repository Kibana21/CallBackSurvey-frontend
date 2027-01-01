"use client";

import { useEffect, useSyncExternalStore } from "react";

// Unsaved-changes state shared between an editor and the version actions in the page header
// (explicit save with an unsaved-changes guard; React state only, no state library).
let dirty = false;
const listeners = new Set<() => void>();

export function setUnsaved(value: boolean): void {
  if (dirty === value) return;
  dirty = value;
  listeners.forEach((l) => l());
}

export function useUnsaved(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => dirty,
    () => false,
  );
}

/** Warn before leaving the page while there are unsaved changes; clears on unmount. */
export function useUnsavedGuard(active: boolean): void {
  useEffect(() => {
    setUnsaved(active);
    if (!active) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
  useEffect(() => () => setUnsaved(false), []);
}

const QUERY = "(max-width: 767px)";

/** Small screens show editors as read-only content (owner refinement F-7). */
export function useCompactScreen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
