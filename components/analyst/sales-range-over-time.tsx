'use client';

// The range view's "Over time" chart (moved here from sales-range-view.tsx in SALES-WEEK-01 W6; it opens from Compare channels'
// By channel | Over time switch). Revenue, Orders or AOV per week or month inside the dates, over the selected channels. Partial bars
// (the dates or today cut the bucket short, or a channel is not fully covered) are hatched and never set the scale.
import {useState} from 'react';
import {cn} from '@/lib/utils';
import {SegmentedControl} from './segmented-control';
import {peso} from './sales-channel-meta';
import {bucketValue, type Series, type TimeMetric} from '../../src/sales-range-series';
import type {RevenueBasis, RollupChannel} from '../../src/period-rollup';

const NAME: Record<TimeMetric, string> = {revenue: 'Revenue', orders: 'Orders', aov: 'AOV'};
const fmt = (m: TimeMetric, v: number) => (m === 'orders' ? v.toLocaleString('en-PH') : peso(v));

export function SalesRangeOverTime({series, metric, basis, selected, todayDay}: {series: Series; metric: TimeMetric; basis: RevenueBasis; selected: readonly RollupChannel[]; todayDay: string}) {
  const [gran, setGran] = useState<'week' | 'month'>('week');
  const weekAvailable = series.week.length > 0;
  const shownGran = gran === 'week' && !weekAvailable ? 'month' : gran;
  const bars = series[shownGran].map((b) => ({b, ...bucketValue(b, metric, selected, todayDay, basis)}));
  const complete = bars.filter((x) => !x.partial).map((x) => x.v ?? 0);
  const barMax = Math.max(...(complete.length ? complete : bars.map((x) => x.v ?? 0)), 0) || 1;
  const name = metric === 'revenue' ? `${basis === 'gross' ? 'Gross' : 'Net'} revenue` : NAME[metric];

  return (
    <div>
      {weekAvailable && (
        <div className="mb-3 flex justify-end">
          <SegmentedControl options={[{value: 'week', label: 'Week'}, {value: 'month', label: 'Month'}]} value={shownGran} onChange={setGran} ariaLabel="Group by" touch />
        </div>
      )}
      {bars.length === 0 || bars.every((x) => x.v === null) ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No figures for these dates in the selected channels.</p>
      ) : (
        <>
          <div className="flex h-[250px] items-end gap-2 overflow-x-auto border-b border-foreground/60 max-md:h-[180px]" role="group" aria-label={`${name} by ${shownGran}`}>
            {bars.map(({b, v, partial, why}) => (
              <div key={b.fromDay} className="flex h-full min-w-[34px] flex-1 flex-col items-center justify-end gap-1" title={`${b.label}${why ? `. ${why}` : ''}`}>
                <span className="text-[11px] tabular-nums text-muted-foreground">{v === null ? 'no data' : fmt(metric, v)}</span>
                <div
                  role="img"
                  aria-label={`${b.label}: ${v === null ? 'no data' : fmt(metric, v)}${why ? `. ${why}` : ''}`}
                  className={cn('w-full max-w-[56px] rounded-t-[4px]', partial ? 'border border-dashed border-primary' : 'bg-primary')}
                  style={{
                    height: `${v === null ? 0 : Math.max(2, Math.min(v / barMax, 1) * 80)}%`,
                    backgroundImage: partial ? 'repeating-linear-gradient(135deg, color-mix(in oklab, var(--primary) 45%, transparent) 0 6px, transparent 6px 12px)' : undefined,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2 overflow-x-auto pt-2">
            {bars.map(({b, partial}) => (
              <div key={b.fromDay} className="min-w-[34px] flex-1 text-center text-[11px] leading-tight text-muted-foreground">
                {b.short}
                {partial && <div className="text-[10px]" style={{color: 'var(--amber-fg)'}}>partial</div>}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] leading-snug text-muted-foreground">
            Hatched bars are partial (hover for why): your dates cut the {shownGran} short, it reaches today, or a channel has no complete figures for it. They are drawn no taller than the tallest complete bar. Ad figures come per export window, not per {shownGran}, so they are not shown here.
          </p>
        </>
      )}
    </div>
  );
}
