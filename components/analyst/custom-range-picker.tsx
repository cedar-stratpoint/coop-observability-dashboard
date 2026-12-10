'use client';

import {useState} from 'react';
import {ArrowLeftRight} from 'lucide-react';
import {cn} from '@/lib/utils';
import {Button} from '@/components/ui/button';
import {Calendar, type DateRange} from '@/components/ui/calendar';
import {dayKeysBetween, rangeLabel} from '../../src/chat/range';
import {resolveSpan, snapToWeeks} from '../../src/sales-range';

export type RangePick = {from: string; to: string} | 'all';

/**
 * "Custom range…" in the Sales Period menu (components/analyst/sales-week-bar.tsx): any days with data up to today, or All time. The
 * page then shows `?from=&to=` (YYYY-MM-DD, PH days) or `?span=all` (src/sales-range.ts). The calendar starts on Monday so a row is one
 * stored week; "Snap to whole weeks" moves dates that cut a week out to whole weeks, only on a click.
 */
export function CustomRangePanel({min, max, current, onPick}: {
  /** First day with data, and today. */
  min: string;
  max: string;
  /** The dates on screen, to start the calendar from (null on All time). */
  current: {fromDay: string; toDay: string} | null;
  onPick: (next: RangePick) => void;
}) {
  const [range, setRange] = useState<DateRange>({start: current?.fromDay ?? null, end: current?.toDay ?? null});
  const snap = current ? snapToWeeks(current.fromDay, current.toDay, {firstDay: min, todayDay: max}) : null;
  const picked = range.start ? dayKeysBetween(range.start, range.end ?? range.start) : [];
  const summary = !range.start ? 'Pick a start date' : !range.end ? 'Pick an end date, or Apply for one day' : `${rangeLabel(range.start, range.end)} · ${picked.length} ${picked.length === 1 ? 'day' : 'days'}`;
  const chip = 'inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97]';

  return (
    <div className="w-80 max-w-[calc(100vw-2rem)]">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onPick('all')} aria-pressed={!current} className={cn(chip, !current ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground')}>
          All time
        </button>
        {snap && (
          <button
            type="button"
            onClick={() => onPick({from: snap.fromDay, to: snap.toDay})}
            className={cn(chip, 'gap-1.5')}
            style={{background: 'var(--amber-bg)', color: 'var(--amber-fg)', borderColor: 'color-mix(in oklab, var(--amber-fg) 35%, transparent)'}}
          >
            <ArrowLeftRight className="size-3" />
            Snap to whole weeks: {rangeLabel(snap.fromDay, snap.toDay)}
          </button>
        )}
      </div>
      <Calendar value={range} onChange={setRange} min={min} max={max} weekStartsOn={1} />
      <p className="mt-3 text-sm tabular-nums text-foreground" aria-live="polite">{summary}</p>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        Sales, orders, units and AOV are exact for the days you pick. Ad spend, ROAS and top products use the whole export windows inside your dates.
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" disabled={!range.start} onClick={() => range.start && onPick({from: range.start, to: range.end ?? range.start})}>
          Apply
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const last = resolveSpan({}, {firstDay: min, todayDay: max});
            onPick({from: last.fromDay, to: last.toDay});
          }}
        >
          Last 4 weeks
        </Button>
      </div>
    </div>
  );
}
