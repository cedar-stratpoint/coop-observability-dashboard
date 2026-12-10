'use client';

// The Sales page for All time or picked dates (SALES-WEEK-01 W6, owner 2026-12-10: "All time / custom dates must look the same as the
// week view"). The same blocks as the week view (components/analyst/channel-compare.tsx), fed from the range data through the adapters in
// src/sales-range-week.ts: filter bar with one Period control → Shopee sync strip → tiles (the span, its change vs the span before,
// the last 5 weeks as bars) → coverage notes → Compare channels (By channel | Over time) → the lower row → Ask Coop → where the
// numbers come from. Every figure is built in code (src/sales-range.ts); this file only displays it.
import {useMemo, useState} from 'react';
import type {DigestArchiveRow} from '../../src/types';
import {SalesWeekBar, type RangePeriod} from './sales-week-bar';
import {SalesWeekTiles} from './sales-week-tiles';
import {SalesWeekCompare} from './sales-week-compare';
import {SalesWeekLower} from './sales-week-lower';
import {SalesRangeOverTime} from './sales-range-over-time';
import {SalesRangeAsk} from './sales-range-ask';
import {ShopeeSyncStrip} from './shopee-sync-strip';
import {useShopeeSyncStatus} from './use-shopee-sync-status';
import {CHANNEL_META} from './sales-channel-meta';
import {NET_HINT} from './revenue-basis-switch';
import {behindTag, cardVisible} from '../../src/shopee-sync/card-model';
import type {ShopeeSyncStatus} from '../../src/shopee-sync-data';
import type {SalesRangeView as View} from '../../src/sales-range';
import {channelsFor, choiceFor, customRangeHref, type ChannelChoice, type WeekOption} from '../../src/sales-week-nav';
import {rangeAdsSlots, rangeBarSlots, rangeCompareSeries, rangeMetrics, rangePrior, rangeProducts, spanSteps} from '../../src/sales-range-week';
import type {WeekChannel} from '../../src/sales-week-totals';
import {rangeLabel} from '../../src/chat/range';

/** "Nov 30 to Dec 6, 2026" → "Nov 30". */
const startOf = (label: string) => label.split(' to ')[0].replace(/,\s*\d{4}$/, '');

export function SalesRangeView({view, weeks, latest, initialChannels = ['shopee', 'lazada', 'website', 'offline'], shopeeSync}: {
  view: View;
  /** The archived weeks for the Period menu, newest first. */
  weeks: WeekOption[];
  /** The newest weekly digest: Actions come from it ("From the week of …"). Null when there is none. */
  latest: DigestArchiveRow | null;
  initialChannels?: WeekChannel[];
  shopeeSync?: {status: ShopeeSyncStatus | null; at: string};
}) {
  const sync = useShopeeSyncStatus(shopeeSync?.status ?? null, shopeeSync?.at ?? new Date(0).toISOString());
  const [selected, setSelected] = useState<WeekChannel[]>(initialChannels.length ? initialChannels : ['shopee', 'lazada', 'website', 'offline']);
  const channel = choiceFor(selected);
  // Same as the week view: the link follows with replaceState, so a reload or a shared link keeps the channel.
  const chooseChannel = (c: ChannelChoice) => {
    setSelected(channelsFor(c));
    const params = new URLSearchParams(window.location.search);
    params.set('channel', c);
    window.history.replaceState(null, '', `?${params.toString()}`);
  };

  // ‹ › step a custom span by its own length; All time has nowhere to step.
  const steps = view.all ? {prev: null, next: null} : spanSteps(view.fromDay, view.toDay, view.bounds);
  const step = (s: {fromDay: string; toDay: string} | null) => s && {href: customRangeHref(s, channel), label: rangeLabel(s.fromDay, s.toDay)};
  const period: RangePeriod = {all: view.all, label: view.all ? 'All time' : view.label, days: view.all ? null : {fromDay: view.fromDay, toDay: view.toDay}, prev: step(steps.prev), next: step(steps.next)};

  const bars = useMemo(() => rangeBarSlots(view.recentWeeks, view.bounds.max), [view]);
  const compare = useMemo(() => rangeCompareSeries(view), [view]);
  const adsSlots = useMemo(() => rangeAdsSlots(view.ads), [view]);
  const now = useMemo(() => rangeMetrics(view, view.ads), [view]);
  const fair = rangePrior(view, selected);
  const prior = fair.ok && view.previous ? rangeMetrics(view.previous, view.previous.ads) : null;
  const single = selected.length === 1 ? selected[0] : null;

  const windows = new Set([...view.ads.shopee.windows, ...view.ads.lazada.windows].map((w) => w.from)).size;
  const adsNote = [
    windows > adsSlots.length ? `The last ${adsSlots.length} of ${windows} ad report windows in these dates.` : windows > 0 ? 'One point per ad report window in these dates.' : null,
    view.ads.total.roas != null ? `Across all of them: ₱${view.ads.total.roas.toFixed(2)} per ₱1.` : null,
  ]
    .filter(Boolean)
    .join(' ');
  const adsPartial = view.ads.total.tag.kind === 'wk' ? `Ad spend and ROAS use ${view.ads.total.tag.text} inside these dates.` : null;
  const newest = weeks[0];

  return (
    <div className="w-full px-6 py-8 md:px-10 lg:px-12 max-md:px-4 max-md:py-6">
      <SalesWeekBar weeks={weeks} current="" currentLabel={period.label} channel={channel} onChannel={chooseChannel} shopeeBehind={Boolean(behindTag(sync.status))} range={period} bounds={view.bounds} />

      {selected.includes('shopee') && sync.status && cardVisible(sync.status, sync.now) && <ShopeeSyncStrip status={sync.status} now={sync.now} refresh={sync.refresh} />}

      <SalesWeekTiles
        series={bars}
        channels={selected}
        channelLabel={single ? CHANNEL_META[single].label : null}
        span={{now, prior, priorLabel: prior && view.previous ? view.previous.label : null, noPrior: view.previous && !fair.ok ? 'No fair comparison' : 'No span before to compare'}}
      />
      {/* Why there is no change (or why a percent is not defined), once for the three tiles rather than in each. */}
      {view.previous && fair.reason && <p className="-mt-3 mb-6 text-[12px] leading-snug text-muted-foreground">{fair.reason}</p>}

      {view.notes.length > 0 && (
        <details open={view.notes.length <= 2} className="mb-6 rounded-xl border px-4 py-3 text-sm" style={{background: 'var(--amber-bg)', color: 'var(--amber-fg)', borderColor: 'color-mix(in oklab, var(--amber-fg) 30%, transparent)'}}>
          <summary className="flex min-h-11 cursor-pointer items-center font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:min-h-0">Coverage notes ({view.notes.length})</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[13px] leading-snug">
            {view.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      )}

      <SalesWeekCompare
        series={compare}
        selected={selected}
        period="span"
        hint={NET_HINT}
        notes={adsPartial ? [adsPartial] : []}
        overTime={(metric, basis) => <SalesRangeOverTime series={view.series} metric={metric} basis={basis} selected={selected} todayDay={view.bounds.max} />}
      />

      <SalesWeekLower
        row={latest}
        series={compare}
        selected={selected}
        ads={adsSlots}
        adsNote={adsNote || null}
        products={(c) => rangeProducts(view, c)}
        period="for these dates"
        actionsFrom={newest ? `From the week of ${startOf(newest.label)}` : null}
      />

      <div className="mt-6">
        <SalesRangeAsk label={view.all ? 'all time' : view.label} hasPrevious={view.previous !== null} />
      </div>

      {view.sources.length > 0 && (
        <details className="mt-6 text-xs text-muted-foreground">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">Where these numbers come from ({view.sources.length})</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 leading-snug">
            {view.sources.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
