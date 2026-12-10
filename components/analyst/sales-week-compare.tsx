'use client';

// Compare channels on the Sales week view (SALES-WEEK-01 W4, the owner's v9 mock `.bc`). Stays a VERTICAL BAR CHART, one group per
// channel (Andrei's decision; never a table or another chart type). Measures: Revenue (default) · Orders · AOV · Units · Ad spend · ROAS.
// Revenue has Both (default: gross light + net solid, side by side) | Gross | Net, one scale for every bar. Each group shows its change
// vs the week before. The channel filter dims the other groups instead of removing them. Every figure comes from the same 5-week series
// as the KPI tiles (src/sales-week.ts), so Σ Net here = the Net tile.
import {useState, type ReactNode} from 'react';
import {cn} from '@/lib/utils';
import {InfoTip} from './info-tip';
import {GROSS_HINT, NET_HINT_WEEK} from './revenue-basis-switch';
import {LazadaGrossTip, LazadaNetTip, ShopeeGrossTip, ShopeeNetTip} from './lazada-revenue-breakdown';
import {OfflineNetNote, OfflineNetTip} from './offline-net-breakdown';
import {CHANNEL_META, peso} from './sales-channel-meta';
import {barHeightPct, COMPARE_MEASURES, compareGroups, missingNotes, type CompareBar, type CompareMeasure, type RevenueView} from '../../src/sales-week-compare';
import type {WeekChannel, WeekSlot} from '../../src/sales-week-totals';

const HINTS: Record<Exclude<CompareMeasure, 'revenue'>, string> = {
  orders: 'Orders per channel this week. Shopee counts orders from its imported daily report.',
  aov: 'Average order value: what the customer paid ÷ orders. Shopee and Lazada use their Gross (their Net is the payout after marketplace fees); other channels use their revenue.',
  units: 'Units sold per channel. Shopee has units only when every day of the week is in its imported daily report.',
  adSpend: 'Ad spend per channel from Shopee’s and Lazada’s own ad reports. Website and Offline run no marketplace ads.',
  roas: 'Return on ad spend: ad revenue ÷ ad spend. Higher is better. Website and Offline run no marketplace ads.',
};

/**
 * The Sales tab look (rounded track, white raised pill) for every tab group in Compare channels. Local on purpose: the shared
 * SegmentedControl looks different on staging (Goldline restyle) and main, and Sales must look the same on both (owner 2026-12-10).
 */
function PillTabs<T extends string>({options, value, onChange, label}: {options: readonly {value: T; label: string}[]; value: T; onChange: (v: T) => void; label: string}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-muted p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] max-md:h-11',
            value === o.value ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const BASIS: {value: RevenueView; label: string}[] = [
  {value: 'both', label: 'Both'},
  {value: 'gross', label: 'Gross'},
  {value: 'net', label: 'Net'},
];

const fmt = (m: CompareMeasure, n: number) => (m === 'roas' ? `${n.toFixed(2)}×` : m === 'revenue' || m === 'aov' || m === 'adSpend' ? peso(n) : n.toLocaleString('en-PH'));

/** "▲ 12%" in the status colour, or a blank line of the same height. */
function Change({pct, before}: {pct: number | null; before: string}) {
  if (pct == null) return <span aria-hidden>&nbsp;</span>;
  const flat = Math.abs(pct) < 0.5;
  const up = pct > 0;
  return (
    <span className="font-semibold tabular-nums" style={{color: flat ? undefined : up ? 'var(--status-good)' : 'var(--status-crit)'}}>
      <span className="sr-only">{flat ? 'No change' : up ? 'Up' : 'Down'} vs {before}: </span>
      <span aria-hidden>{flat ? '±' : up ? '▲' : '▼'} </span>
      {Math.abs(pct).toFixed(0)}%
    </span>
  );
}

/** The range view's "Over time" chart (SALES-WEEK-01 W6): Revenue, Orders or AOV per week or month inside the dates. */
export type OverTime = (measure: TimeMeasure, basis: 'gross' | 'net') => ReactNode;
type TimeMeasure = 'revenue' | 'orders' | 'aov';
const TIME_MEASURES: readonly CompareMeasure[] = ['revenue', 'orders', 'aov'];

export function SalesWeekCompare({series, selected, notes: extra = [], period = 'week', hint: hintExtra, overTime}: {
  series: WeekSlot[];
  /** The channel filter: the other channels' groups dim. */
  selected: readonly WeekChannel[];
  /** Extra muted lines under the chart (e.g. Shopee's daily report vs the digest, ad windows used). */
  notes?: readonly string[];
  /** What the chart covers: one week, or the picked dates (words in the notes and the screen-reader change). */
  period?: 'week' | 'span';
  /** Replaces the Net hint (the range view's own wording). */
  hint?: string;
  /** When given, a By channel | Over time switch shows this instead of the bars. */
  overTime?: OverTime;
}) {
  const [measure, setMeasure] = useState<CompareMeasure>('revenue');
  const [view, setView] = useState<RevenueView>('both');
  const [mode, setMode] = useState<'channel' | 'time'>('channel');
  const timeMode = Boolean(overTime) && mode === 'time';
  const measures = timeMode ? COMPARE_MEASURES.filter((m) => TIME_MEASURES.includes(m.key)) : COMPARE_MEASURES;
  // Over time draws one bar per week: Both reads as Net there, and an ad measure as Revenue (ads come per export window, not per week).
  const shownMeasure: CompareMeasure = timeMode && !TIME_MEASURES.includes(measure) ? 'revenue' : measure;
  const timeBasis: 'gross' | 'net' = view === 'gross' ? 'gross' : 'net';
  const {groups, max} = compareGroups(series, measure, view);
  const words = period === 'week' ? {now: 'this week', before: 'the week before'} : {now: 'in these dates', before: 'the span before'};
  const cur = series[series.length - 1]?.metrics ?? null;
  const isRevenue = measure === 'revenue';
  const showLabels = isRevenue && view === 'both';
  const notes = missingNotes(groups, measure, {websiteGross: period === 'week' ? 'could not read the week’s website orders' : 'could not read the website orders', period: words.now});
  // BHR-15: Offline's Net is after event costs; its breakdown ⓘ and the "not in yet" note go with a Net bar.
  const offline = cur?.channels.offline ?? null;
  const offlineCosts = isRevenue && view !== 'gross' && selected.includes('offline') && offline?.revenue != null ? (offline.eventCosts ?? null) : null;
  const lazada = cur?.channels.lazada ?? null;
  const shopee = cur?.channels.shopee ?? null;
  const netHint = hintExtra ?? NET_HINT_WEEK;
  const hint = isRevenue ? (view === 'gross' ? GROSS_HINT : view === 'net' ? netHint : `${GROSS_HINT} ${netHint}`) : HINTS[measure];

  /** The ⓘ beside a value: Shopee's and Lazada's gross and net (payout) breakdowns, Offline's net after event costs. */
  const tipFor = (c: WeekChannel, bar: CompareBar) => {
    if (!isRevenue || bar.value == null) return null;
    // Lazada: Gross and Net each get their own ⓘ (owner 2026-12-10), on whichever bar shows that basis.
    if (c === 'lazada' && lazada?.revenue != null && lazada.gross != null) {
      return bar.kind === 'gross' ? <LazadaGrossTip gross={lazada.gross} scRevenue={lazada.scRevenue} /> : <LazadaNetTip gross={lazada.gross} net={lazada.revenue} scRevenue={lazada.scRevenue} fees={lazada.fees} />;
    }
    // Shopee (plan 2026-12-10): the same two ⓘ from its My Orders files; they say when some or all of the dates have no order file.
    if (c === 'shopee' && shopee?.revenue != null && shopee.gross != null) {
      return bar.kind === 'gross' ? <ShopeeGrossTip gross={shopee.gross} scRevenue={shopee.scRevenue} orderFiles={shopee.orderFiles} /> : <ShopeeNetTip gross={shopee.gross} net={shopee.revenue} scRevenue={shopee.scRevenue} fees={shopee.fees} orderFiles={shopee.orderFiles} />;
    }
    if (c === 'offline' && bar.kind === 'net' && offline?.revenue != null && offline.eventCosts) return <OfflineNetTip posNet={offline.revenue} costs={offline.eventCosts} />;
    return null;
  };

  return (
    <section aria-labelledby="compare-channels-title" className="mb-6 rounded-xl border border-border bg-card px-5 py-[18px] max-md:px-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="compare-channels-title" className="flex items-center gap-1 text-[15px] font-semibold text-foreground">
          Compare channels <InfoTip text={hint} />
        </h2>
        <div className="flex max-w-full flex-wrap items-center gap-2 md:ml-auto">
          {/* Measure tabs: scroll inside the card on a phone rather than wrapping or widening the page. */}
          <PillTabs label="Measure" options={measures.map((m) => ({value: m.key, label: m.label}))} value={shownMeasure} onChange={setMeasure} />
          {shownMeasure === 'revenue' && (timeMode ? <PillTabs label="Revenue basis" options={BASIS.slice(1) as {value: 'gross' | 'net'; label: string}[]} value={timeBasis} onChange={setView} /> : <PillTabs label="Revenue basis" options={BASIS} value={view} onChange={setView} />)}
          {overTime && (
            <PillTabs
              label="View"
              options={[
                {value: 'channel', label: 'By channel'},
                {value: 'time', label: 'Over time'},
              ]}
              value={mode}
              onChange={setMode}
            />
          )}
        </div>
      </div>

      {timeMode && overTime ? (
        overTime(shownMeasure as TimeMeasure, timeBasis)
      ) : (
      <>
      <div className="grid grid-cols-4 gap-6 max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-6">
        {groups.map((g) => {
          const meta = CHANNEL_META[g.channel];
          const Icon = meta.icon;
          const dim = !selected.includes(g.channel);
          return (
            <div
              key={g.channel}
              role="group"
              aria-label={`${meta.label}${dim ? ' (not selected)' : ''}`}
              className={cn('flex min-w-0 flex-col transition-opacity duration-200 ease-out', dim && 'opacity-[0.28]')}
            >
              <div className={cn('flex h-[250px] items-end justify-center gap-1.5 border-b border-foreground/60 px-[6%] max-md:h-[160px]', showLabels && 'mb-5')}>
                {g.noAds ? (
                  <span className="mb-2 text-[13px] text-muted-foreground">No ads</span>
                ) : (
                  g.bars.map((b) => {
                    const name = `${meta.label}${b.kind === 'value' ? '' : ` ${b.kind}`}`;
                    return (
                      <div key={b.kind} className="relative flex h-full min-w-0 max-w-24 flex-1 flex-col items-center justify-end" title={`${name}: ${b.value == null ? 'not loaded' : fmt(measure, b.value)}`}>
                        {b.value == null ? (
                          <span className="mb-2 text-[13px] text-muted-foreground" aria-label={`${name}: no figure`}>—</span>
                        ) : (
                          <>
                            <span className="mb-1.5 flex max-w-full items-center whitespace-nowrap text-[14px] font-semibold tabular-nums text-foreground max-md:text-[12px]">
                              {fmt(measure, b.value)}
                              {tipFor(g.channel, b)}
                            </span>
                            <span
                              aria-hidden
                              className="w-full rounded-t-[4px] transition-[height] duration-200 ease-out motion-reduce:transition-none"
                              style={{height: `${barHeightPct(b.value, max)}%`, background: b.kind === 'gross' && view === 'both' ? `color-mix(in oklab, ${meta.accent} 35%, transparent)` : meta.accent}}
                            />
                          </>
                        )}
                        {showLabels && <span className="absolute -bottom-5 text-[12px] text-muted-foreground">{b.kind === 'gross' ? 'Gross' : 'Net'}</span>}
                      </div>
                    );
                  })
                )}
              </div>
              <div className="mt-3 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-foreground">
                <Icon className="size-4 shrink-0" style={{color: meta.accent}} />
                <span className="truncate">{meta.label}</span>
              </div>
              <p className="mt-0.5 min-h-5 text-center text-[13px]">
                <Change pct={g.change} before={words.before} />
              </p>
            </div>
          );
        })}
      </div>

      {(notes.length > 0 || extra.length > 0) && <p className="mt-4 text-[12px] leading-snug text-muted-foreground">{[...notes, ...extra].join(' ')}</p>}
      <OfflineNetNote costs={offlineCosts} />
      </>
      )}
    </section>
  );
}
