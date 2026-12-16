'use client';

import {Check, CircleAlert} from 'lucide-react';
import type {ReadyCheck, Readiness} from '@/src/review-readiness';
import {toneText} from '@/src/review-confidence';
import {cn} from '@/lib/utils';

/**
 * The page's four checks in one line (Dec 16): Rows add up · Group totals match · TOTAL matches · Nothing open.
 * A passed check is a quiet green pill; a miss says what is wrong in plain words and, when there is a place to look,
 * is a button that takes the reviewer there. When all four pass the page is Ready and the main button says Approve.
 */
export function ReadyStrip({readiness, onShow, className}: {readiness: Readiness; onShow: (c: ReadyCheck) => void; className?: string}) {
  return (
    <div role="group" aria-label={readiness.ready ? 'Ready to approve: every check passed' : 'Checks before approving'} className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {readiness.ready && (
        <span className="mr-1 text-xs font-semibold" style={{color: toneText('var(--status-good)')}}>
          Ready
        </span>
      )}
      {readiness.checks.map((c) => {
        const tone = c.ok ? 'var(--status-good)' : 'var(--status-warn)';
        const body = (
          <>
            {c.ok ? <Check className="size-3" aria-hidden /> : <CircleAlert className="size-3" aria-hidden />}
            {c.ok ? c.label : c.miss}
          </>
        );
        const style = {color: toneText(tone), background: `color-mix(in oklab, ${tone} 12%, transparent)`};
        const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums';
        return !c.ok ? (
          <button
            key={c.key}
            type="button"
            onClick={() => onShow(c)}
            aria-label={`${c.miss}. Show it`}
            className={cn(pill, 'outline-none transition-[filter,transform] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] pointer-fine:hover:brightness-95')}
            style={style}
          >
            {body}
          </button>
        ) : (
          <span key={c.key} className={pill} style={style}>
            {body}
          </span>
        );
      })}
    </div>
  );
}
