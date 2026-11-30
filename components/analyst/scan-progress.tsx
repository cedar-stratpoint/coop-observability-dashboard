'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Tooltip} from '@base-ui/react/tooltip';
import {progressCounts, progressState, type ProgressPage, type ProgressState} from '@/src/scan-progress';

export {progressAfterCommit, type ProgressPage} from '@/src/scan-progress';

// The scan's pages as one thin strip under the stepper (peak-end plan P2): committed pages fill
// green as the reviewer goes, set-aside pages stay faint, this page is a taller ink tick (not
// green, so it never reads as done). The state itself doesn't animate: it changes on every
// commit, many times a session, so it just shows the new state.
//
// Owner QA (Nov 30): every tile opens its page, and the strip magnifies like the Mac dock: the
// tile under the pointer grows, its two neighbours a little less, the next ones a touch, so a
// 2px-wide page becomes something you can aim at. Pure CSS (`.dock` in globals.css): flex-grow
// and height transitions, so it follows the pointer smoothly and retargets mid-move. Each link
// is the strip's full height (the bar inside is what's drawn), with no gaps, so moving along
// never drops the hover. Pointer devices only; reduced motion: sizes change without the glide.

const FILL: Record<ProgressState, string> = {
  done: 'var(--status-good)',
  todo: 'color-mix(in oklab, var(--foreground) 16%, transparent)',
  reading: 'color-mix(in oklab, var(--primary) 30%, transparent)',
  aside: 'color-mix(in oklab, var(--foreground) 6%, transparent)',
  failed: 'color-mix(in oklab, var(--status-crit) 55%, transparent)',
};
// Hover fills: the same state, a step stronger, so the tile under the pointer reads as live.
const FILL_HOT: Record<ProgressState, string> = {
  done: 'color-mix(in oklab, var(--status-good) 80%, var(--foreground))',
  todo: 'color-mix(in oklab, var(--foreground) 34%, transparent)',
  reading: 'color-mix(in oklab, var(--primary) 55%, transparent)',
  aside: 'color-mix(in oklab, var(--foreground) 18%, transparent)',
  failed: 'color-mix(in oklab, var(--status-crit) 80%, transparent)',
};
const DOT: Record<ProgressState, string> = {
  done: 'var(--status-good)',
  todo: 'color-mix(in oklab, var(--foreground) 45%, transparent)',
  reading: 'var(--primary)',
  aside: 'color-mix(in oklab, var(--foreground) 25%, transparent)',
  failed: 'var(--status-crit)',
};
const WORD: Record<ProgressState, string> = {done: 'Committed', todo: 'To review', reading: 'Still reading', aside: 'Set aside', failed: 'Couldn’t be read'};
const CURRENT = 'color-mix(in oklab, var(--foreground) 72%, transparent)';

export function ScanProgressStrip({pages, currentId}: {pages: ProgressPage[]; currentId: string}) {
  const router = useRouter();
  const {done, total} = progressCounts(pages);
  const left = total - done;
  return (
    <div className="flex items-center gap-3">
      <Tooltip.Provider delay={120} closeDelay={60}>
        <nav aria-label={`Pages of this scan: ${done} of ${total} done`} className="dock -my-[7px] flex h-6 min-w-0 flex-1 items-center">
          {pages.map((p) => {
            const s = progressState(p);
            const current = p.id === currentId;
            const word = current ? 'This page' : WORD[s];
            const bar = <span aria-hidden className="dock-bar" style={{['--bar' as string]: current ? CURRENT : FILL[s], ['--bar-hot' as string]: current ? 'var(--foreground)' : FILL_HOT[s]}} />;
            const trigger =
              current || !p.href ? (
                <span aria-current={current ? 'page' : undefined} aria-label={`Page ${p.n}, ${word.toLowerCase()}`} data-current={current || undefined} className="dock-item">
                  {bar}
                </span>
              ) : (
                <Link
                  href={p.href}
                  replace
                  prefetch={false}
                  onPointerEnter={() => router.prefetch(p.href as string)}
                  aria-label={`Page ${p.n}, ${word.toLowerCase()}. Open it`}
                  className="dock-item outline-none"
                >
                  {bar}
                </Link>
              );
            return (
              <Tooltip.Root key={p.id}>
                <Tooltip.Trigger render={trigger} />
                <Tooltip.Portal>
                  <Tooltip.Positioner side="top" sideOffset={6} className="z-50">
                    <Tooltip.Popup className="flex origin-[var(--transform-origin)] items-center gap-1.5 rounded-md border border-border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-[0_8px_24px_-10px_rgb(0_0_0/0.45)] transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
                      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: current ? 'var(--foreground)' : DOT[s]}} />
                      <span className="font-medium text-foreground tabular-nums">Page {p.n}</span>
                      <span className="text-muted-foreground">· {word}</span>
                    </Tooltip.Popup>
                  </Tooltip.Positioner>
                </Tooltip.Portal>
              </Tooltip.Root>
            );
          })}
        </nav>
      </Tooltip.Provider>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{left > 0 ? `${done} of ${total} done · ${left} to go` : `${done} of ${total} done`}</span>
    </div>
  );
}
