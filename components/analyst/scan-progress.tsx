import {progressCounts, progressState, type ProgressPage, type ProgressState} from '@/src/scan-progress';
import {cn} from '@/lib/utils';

export {progressAfterCommit, type ProgressPage} from '@/src/scan-progress';

// The scan's pages as one thin strip under the stepper (peak-end plan P2): committed pages fill
// green as the reviewer goes, set-aside pages stay faint, this page is a taller ink tick (not
// green, so it never reads as done). No motion: it
// changes on every commit, many times a session, so it just shows the new state.

const FILL: Record<ProgressState, string> = {
  done: 'var(--status-good)',
  todo: 'color-mix(in oklab, var(--foreground) 16%, transparent)',
  reading: 'color-mix(in oklab, var(--primary) 30%, transparent)',
  aside: 'color-mix(in oklab, var(--foreground) 6%, transparent)',
  failed: 'color-mix(in oklab, var(--status-crit) 55%, transparent)',
};
const WORD: Record<ProgressState, string> = {done: 'committed', todo: 'to review', reading: 'still reading', aside: 'set aside', failed: 'couldn’t be read'};

export function ScanProgressStrip({pages, currentId}: {pages: ProgressPage[]; currentId: string}) {
  const {done, total} = progressCounts(pages);
  const left = total - done;
  return (
    <div className="flex items-center gap-3">
      <div role="img" aria-label={`Scan progress: ${done} of ${total} pages done`} className="flex h-2.5 min-w-0 flex-1 items-center gap-[2px]">
        {pages.map((p) => {
          const s = progressState(p);
          const current = p.id === currentId;
          return (
            <span
              key={p.id}
              title={`Page ${p.n}: ${current ? 'this page' : WORD[s]}`}
              className={cn('min-w-[2px] flex-1 rounded-[2px]', current ? 'h-2.5' : 'h-1.5')}
              style={{background: current ? 'color-mix(in oklab, var(--foreground) 72%, transparent)' : FILL[s]}}
            />
          );
        })}
      </div>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {left > 0 ? `${done} of ${total} done · ${left} to go` : `${done} of ${total} done`}
      </span>
    </div>
  );
}
