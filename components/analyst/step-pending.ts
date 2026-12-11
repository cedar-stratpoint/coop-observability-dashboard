'use client';

import {useSyncExternalStore} from 'react';

// Which page a step in the strip is opening (owner, Dec 10: "smooth… the same skeleton loaders… optimistic
// UI"). The strip sets it on click; the shell swaps the page for that page's skeleton at once and lets go
// when the address arrives (or after 15s, if the navigation never lands). Same idea as the Restock tabs'
// TabPendingContext, one level up.

let target: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function startStepNav(pathname: string) {
  target = pathname;
  if (timer) clearTimeout(timer);
  timer = setTimeout(clearStepNav, 15000);
  emit();
}

export function clearStepNav() {
  if (target == null) return;
  target = null;
  if (timer) clearTimeout(timer);
  timer = null;
  emit();
}

export function useStepNavTarget(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => target,
    () => null,
  );
}
