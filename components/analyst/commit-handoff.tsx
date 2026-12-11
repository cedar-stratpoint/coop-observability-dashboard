'use client';

import {useEffect, useSyncExternalStore} from 'react';
import {usePathname} from 'next/navigation';

// "Commit and go to next page" (Nov 29): the page used to flicker to a skeleton with no sign the
// commit had landed. Now a small card says it did (a check that draws itself, what went where)
// and that the next page is on its way, and it stays up across the navigation: the host lives in
// the /uploads layout, which survives /uploads/A → /uploads/B. The next page's review clears it
// once it has mounted (after a short minimum, so the check finishes drawing). It also goes if the
// reviewer ends up anywhere else, and a long fallback covers a navigation that never lands (a
// page can take several seconds to load, so a short one brought the flicker back).

type Handoff = {title: string; detail: string; next: string; to: string; from: string; at: number};

const MIN_MS = 900;
const FALLBACK_MS = 15000;
const OUT_MS = 200;

let current: Handoff | null = null;
let leaving = false;
let fallback: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function hide() {
  if (!current || leaving) return;
  leaving = true;
  emit();
  setTimeout(() => {
    current = null;
    leaving = false;
    emit();
  }, OUT_MS);
}

/** Show the card. `to` is the upload id of the page being opened. */
export function startCommitHandoff(h: Omit<Handoff, 'at' | 'from'>) {
  current = {...h, from: window.location.pathname, at: Date.now()};
  leaving = false;
  if (fallback) clearTimeout(fallback);
  fallback = setTimeout(hide, FALLBACK_MS);
  emit();
}

/** The review for `uploadId` has mounted: let the card go (after its minimum time). */
export function settleCommitHandoff(uploadId: string) {
  if (!current || current.to !== uploadId) return;
  setTimeout(hide, Math.max(0, MIN_MS - (Date.now() - current.at)));
}

/** The upload id in a review href (`/uploads/<id>?…`). */
export function uploadIdOf(href: string): string {
  return href.split('?')[0].split('/').filter(Boolean).pop() ?? '';
}

export function CommitHandoffHost() {
  const h = useSyncExternalStore(subscribe, () => current, () => null);
  const out = useSyncExternalStore(subscribe, () => leaving, () => false);
  // Somewhere other than the committed page or the one being opened: don't cover it.
  const path = usePathname();
  useEffect(() => {
    if (h && path !== h.from && uploadIdOf(path) !== h.to) hide();
  }, [h, path]);
  if (!h) return null;
  return (
    // Keyed per handoff so its entry and the check's draw replay.
    <div
      key={h.at}
      role="status"
      aria-live="polite"
      data-out={out || undefined}
      className="fixed inset-0 z-[60] grid place-items-center bg-background/55 px-4 backdrop-blur-[3px] transition-opacity duration-200 ease-out starting:opacity-0 data-[out]:opacity-0 motion-reduce:backdrop-blur-none"
    >
      <div
        data-out={out || undefined}
        className="flex w-full max-w-[22rem] flex-col items-center rounded-2xl border border-border bg-popover px-6 pt-7 pb-6 text-center text-popover-foreground shadow-[0_24px_60px_-24px_rgb(0_0_0/0.45)] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-1.5 starting:scale-[0.96] starting:opacity-0 data-[out]:scale-[0.98] data-[out]:opacity-0 motion-reduce:transition-opacity"
      >
        <span className="relative grid size-12 place-items-center rounded-full" style={{background: 'color-mix(in oklab, var(--status-good) 16%, transparent)'}}>
          <span aria-hidden className="handoff-ring absolute inset-0 rounded-full" style={{boxShadow: '0 0 0 2px color-mix(in oklab, var(--status-good) 45%, transparent)'}} />
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="var(--status-good)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className="handoff-check" />
          </svg>
        </span>
        <p className="mt-4 font-heading text-base font-semibold tracking-tight">{h.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{h.detail}</p>
        <div className="mt-6 flex w-full flex-col gap-2">
          <span className="text-xs text-muted-foreground">{h.next}</span>
          <span aria-hidden className="relative h-1 w-full overflow-hidden rounded-full bg-muted">
            <span className="review-sweep absolute inset-y-0 left-0 w-1/3 rounded-full" style={{background: 'var(--status-good)'}} />
          </span>
        </div>
      </div>
    </div>
  );
}
