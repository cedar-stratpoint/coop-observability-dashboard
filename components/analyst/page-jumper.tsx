'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import {Popover} from '@base-ui/react/popover';
import {ChevronDown, CornerDownLeft} from 'lucide-react';
import {cn} from '@/lib/utils';
import {toneText} from '@/src/review-confidence';

// The page review's "Page 97 of 98" opens a picker (QA Nov 29): every page of this list (same
// filter and store or BA scope as the ‹ › arrows) as a grid, colored by where it stands, plus a
// "Go to page" box. Jumping is a link, so the unsaved-changes guard still asks first.

export type JumpPage = {id: string; n: number; href: string; status: string; kind: string | null};

const tone = (p: JumpPage): 'review' | 'done' | 'other' =>
  p.kind === 'sales' || p.kind === 'blank' ? 'other' : p.status === 'committed' ? 'done' : p.status === 'needs_review' ? 'review' : 'other';
const TONE_VAR = {review: 'var(--status-warn)', done: 'var(--status-good)', other: 'var(--muted-foreground)'} as const;
const WHY = (p: JumpPage) =>
  p.kind === 'sales' ? 'Sales sheet' : p.kind === 'blank' ? 'Blank page' : p.status === 'committed' ? 'Committed' : p.status === 'needs_review' ? 'To review' : p.status.replace(/_/g, ' ');

export function PageJumper({label, currentId, pages}: {label: string; currentId: string; pages: JumpPage[]}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const counts = useMemo(() => {
    const c = {review: 0, done: 0, other: 0};
    for (const p of pages) c[tone(p)]++;
    return c;
  }, [pages]);
  const want = Number(q.trim());
  // The typed page, or the nearest one in this list (a filtered list may skip it).
  const target = q.trim() && Number.isFinite(want) ? [...pages].sort((a, b) => Math.abs(a.n - want) - Math.abs(b.n - want) || a.n - b.n)[0] : null;
  const go = (p: JumpPage | null) => {
    if (!p || p.id === currentId) return setOpen(false);
    // Click its chip: a Next link (fast, no reload) that the unsaved-changes guard can stop.
    document.querySelector<HTMLAnchorElement>(`[data-jump-id="${p.id}"]`)?.click();
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setQ('');
      }}
    >
      <Popover.Trigger
        aria-label={`${label}. Jump to another page`}
        className="group inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold tabular-nums outline-none transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none"
        style={{color: toneText('var(--primary)'), background: 'color-mix(in oklab, var(--primary) 14%, transparent)', borderColor: 'color-mix(in oklab, var(--primary) 30%, transparent)'}}
      >
        {label}
        <ChevronDown aria-hidden className={cn('size-3.5 opacity-70 transition-transform duration-150 ease-out motion-reduce:transition-none', open && 'rotate-180')} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={16}>
          <Popover.Popup className="z-50 flex w-[21rem] origin-[var(--transform-origin)] flex-col gap-3 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.45)] outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <form
              className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40"
              onSubmit={(e) => {
                e.preventDefault();
                go(target);
              }}
            >
              <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">Go to page</span>
              <input
                autoFocus
                inputMode="numeric"
                value={q}
                onChange={(e) => setQ(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                placeholder="53"
                aria-label="Page number"
                className="h-9 w-full min-w-0 bg-transparent font-mono text-sm tabular-nums outline-none placeholder:text-muted-foreground/50"
              />
              {target && (
                <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                  {target.n !== want ? `Nearest: ${target.n}` : `Page ${target.n}`}
                  <CornerDownLeft className="size-3" aria-hidden />
                </button>
              )}
            </form>
            <ul role="list" aria-label="Pages" className="grid max-h-64 grid-cols-8 gap-1 overflow-y-auto overscroll-contain p-0.5">
              {pages.map((p) => {
                const t = tone(p);
                const here = p.id === currentId;
                const hit = target?.id === p.id;
                return (
                  <li key={p.id}>
                    <Link
                      href={p.href}
                      replace
                      data-jump-id={p.id}
                      onClick={() => setOpen(false)}
                      aria-current={here ? 'page' : undefined}
                      title={`Page ${p.n} · ${WHY(p)}`}
                      className={cn(
                        'relative flex h-8 items-center justify-center rounded-md text-xs font-medium tabular-nums outline-none transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.94] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
                        here ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                        t === 'other' && !here && 'text-muted-foreground/60',
                        hit && !here && 'ring-2 ring-ring',
                      )}
                      style={!here && t !== 'other' ? {color: toneText(TONE_VAR[t]), background: `color-mix(in oklab, ${TONE_VAR[t]} 12%, transparent)`} : undefined}
                    >
                      {p.n}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full" style={{background: TONE_VAR.review}} />
                {counts.review} to review
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full" style={{background: TONE_VAR.done}} />
                {counts.done} committed
              </span>
              {counts.other > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="size-2 rounded-full bg-muted-foreground/40" />
                  {counts.other} other
                </span>
              )}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
