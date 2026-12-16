'use client';

import {useState} from 'react';
import Link from 'next/link';
import {ArrowRight, Check} from 'lucide-react';
import type {SalesFiled} from '@/src/upload-landed';
import {fmt, FiledIllustration, plural, Tally, useNextAfterFiled} from '@/components/analyst/scan-filed';
import {startStepNav} from '@/components/analyst/step-pending';
import {Button, buttonVariants} from '@/components/ui/button';
import {cn} from '@/lib/utils';

// "October and November sales are in" (Dec 16, owner: the upload area should end on a high note). The sales
// counterpart of "Scan filed", in place in the upload card because nothing is left to review: same tray and
// stamp, the file's real figures, each month with its own line, and the next job. `celebrate` is true only when
// the reader watched it finish; arriving later shows the finished picture, still.

export function SalesFiledPanel({s, celebrate, onMore}: {s: SalesFiled; celebrate: boolean; onMore: () => void}) {
  const [skip, setSkip] = useState(!celebrate);
  const next = useNextAfterFiled();
  const added = [
    s.storesAdded ? `${fmt(s.storesAdded)} new ${plural(s.storesAdded, 'store')}` : null,
    s.skusNew ? `${fmt(s.skusNew)} new ${plural(s.skusNew, 'SKU')}` : null,
  ].filter(Boolean);
  const notes = [
    added.length ? `${added.join(' and ')} added` : null,
    s.linkedNow ? `${fmt(s.linkedNow)} ${plural(s.linkedNow, 'SKU')} linked for you` : null,
    s.linkedPct != null ? `${s.linkedPct}% of units matched to a product` : null,
  ].filter(Boolean);
  return (
    <div className="@container">
      {/* A press on the panel while it plays skips to the end; the buttons still work. */}
      <div
        data-skip={skip || undefined}
        onPointerDown={() => setSkip(true)}
        className="filed flex flex-col items-center gap-x-10 gap-y-5 px-2 py-4 text-center @2xl:flex-row @2xl:flex-wrap @2xl:px-6 @2xl:text-left @6xl:flex-nowrap @6xl:justify-center"
      >
        <FiledIllustration stamp="Saved" className="w-48 shrink-0 @4xl:w-56" />
        <div className="flex w-full min-w-0 flex-1 flex-col gap-4 @2xl:w-auto @6xl:max-w-xl">
          <div role="status" className="flex flex-col gap-1">
            <h2 className="font-heading text-xl font-semibold tracking-tight text-balance">{s.title}</h2>
            <p className="text-sm text-pretty text-muted-foreground">Overview, Restock and Reconcile use {s.months.length === 1 || (!s.months.length && s.files === 1) ? 'it' : 'them'} from now on.</p>
          </div>
          <div className={cn('filed-tally grid w-full max-w-xl gap-2', s.units == null ? 'grid-cols-2' : 'grid-cols-3')}>
            {s.units != null && <Tally n={s.units} label="units sold" skip={skip} />}
            <Tally n={s.rows} label={plural(s.rows, 'sales row')} skip={skip} />
            {s.months.length === 1 ? (
              <Tally n={s.months[0].stores} label={plural(s.months[0].stores, 'store')} skip={skip} />
            ) : (
              <Tally n={s.months.length || s.files} label={s.months.length ? 'months' : plural(s.files, 'file')} skip={skip} />
            )}
          </div>
          {notes.length > 0 && <p className="text-xs text-pretty text-muted-foreground">{notes.join(' · ')}</p>}
          <div className="flex flex-col gap-2 @md:flex-row @md:justify-center @2xl:justify-start">
            <Link href={next.href} onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && startStepNav(next.href)} className={cn(buttonVariants({size: 'lg'}), 'px-4 active:scale-[0.97] motion-reduce:active:scale-100')}>
              {next.label} <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Button variant="outline" size="lg" className="px-4" onClick={onMore}>
              Upload more files
            </Button>
          </div>
        </div>
        {s.months.length > 1 && (
          <ul className="flex w-full max-w-xl flex-col divide-y divide-border @6xl:w-88 @6xl:shrink-0" aria-label="Months saved">
            {s.months.map((m, i) => (
              <li key={m.start} className="filed-line flex items-center gap-2.5 py-2 text-sm" style={{['--i' as string]: i}}>
                <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full" style={{color: 'var(--status-good)', background: 'color-mix(in oklab, var(--status-good) 14%, transparent)'}}>
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1 truncate text-left font-medium">{m.label}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {fmt(m.units)} units · {fmt(m.stores)} {plural(m.stores, 'store')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
