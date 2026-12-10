'use client';

// Sales week KPI tiles (SALES-WEEK-01 W3, the owner's v9 mock): Net revenue (hero, Gross under it), Orders, Avg order value. Each shows
// the week's value, the change vs the week before on the same basis, and 5 weekly bars (this week primary, last week darker, the rest
// light; hover a bar for its week and value). Every figure comes from one builder (src/sales-week.ts), so this week's bar is the tile's
// value and Net is Σ the Compare channels Net. Respects the channel control: selected channels only.
import {cn} from '@/lib/utils';
import {InfoTip} from './info-tip';
import {SHOPEE_NET_NOTE} from './revenue-basis-switch';
import {pctChange, weekTotals, type WeekChannel, type WeekMetrics, type WeekSlot, type WeekTotals} from '../../src/sales-week-totals';

const money = (n: number) => `${n < 0 ? '−' : ''}₱${Math.round(Math.abs(n)).toLocaleString('en-PH')}`;
const count = (n: number) => n.toLocaleString('en-PH');
/** "Nov 30 to Dec 6, 2026" → "Nov 30 to Dec 6". */
const noYear = (label: string) => label.replace(/,\s*\d{4}$/, '');
const startOf = (label: string) => label.split(' to ')[0].replace(/,\s*\d{4}$/, '');
const CHANNEL_NAME: Record<WeekChannel, string> = {shopee: 'Shopee', lazada: 'Lazada', website: 'Website', offline: 'Offline'};

type Tile = {key: 'net' | 'orders' | 'aov'; label: string; hint: string; values: (number | null)[]; fmt: (n: number) => string; hero?: boolean};

function Delta({cur, prior, priorLabel, noPrior}: {cur: number | null; prior: number | null; priorLabel: string | null; noPrior: string}) {
  const pct = pctChange(cur, prior);
  if (pct == null || !priorLabel) {
    // Same height either way, so the three tiles stay aligned.
    const why = !priorLabel ? noPrior : cur == null ? 'Not loaded this week' : prior == null ? `${noYear(priorLabel)}: not loaded` : `No change to show vs ${noYear(priorLabel)}`;
    return <p className="mt-0.5 text-[13px] text-muted-foreground">{why}</p>;
  }
  const flat = Math.abs(pct) < 0.5;
  const up = pct > 0;
  return (
    <p className="mt-0.5 text-[13px] text-muted-foreground">
      <span className="font-semibold tabular-nums" style={{color: flat ? undefined : up ? 'var(--status-good)' : 'var(--status-crit)'}}>
        {flat ? '±' : up ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}%
      </span>{' '}
      vs {noYear(priorLabel)}
    </p>
  );
}

/** 5 weekly bars, oldest first; the last is the week on screen. A week not loaded keeps its slot as a faint stub. */
function WeekBars({tile, slots}: {tile: Tile; slots: WeekSlot[]}) {
  const vals = tile.values;
  const max = Math.max(1, ...vals.map((v) => (v == null ? 0 : Math.abs(v))));
  const last = vals.length - 1;
  const describe = (i: number) => `${noYear(slots[i].label)}: ${vals[i] == null ? 'not loaded' : tile.fmt(vals[i] as number)}${slots[i].partial ? ' (part of the week)' : ''}`;
  return (
    <div className="flex w-[150px] shrink-0 flex-col max-sm:w-[120px]">
      <div className="flex h-11 items-end gap-1.5" role="img" aria-label={`${tile.label}, last ${vals.length} weeks. ${vals.map((_, i) => describe(i)).join('; ')}`}>
        {vals.map((v, i) => (
          <div key={slots[i].from} title={describe(i)} className="group flex h-full flex-1 items-end">
            <div
              className={cn(
                'w-full rounded-[3px] transition-opacity duration-150 group-hover:opacity-80',
                v == null ? 'bg-border' : i === last ? 'bg-primary' : i === last - 1 ? 'bg-muted-foreground/70' : 'bg-muted-foreground/25',
                // A week cut short (range view): hatched, so a part-week never reads as a real dip.
                v != null && slots[i].partial && 'bg-[repeating-linear-gradient(135deg,currentColor_0_3px,transparent_3px_6px)] bg-transparent text-primary/60',
              )}
              style={{height: v == null ? 2 : `${Math.max(4, (Math.abs(v) / max) * 100)}%`}}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground tabular-nums" aria-hidden>
        <span>{startOf(slots[0].label)}</span>
        <span>{startOf(slots[last].label)}</span>
      </div>
    </div>
  );
}

/**
 * The range view (All time, custom dates; SALES-WEEK-01 W6): the tiles show the whole span and its change vs the span before, while the
 * bars stay the last 5 weeks inside the span. Without it the tiles show the week view's last slot and its change vs the slot before.
 */
export interface TilesSpan {
  now: WeekMetrics;
  /** The span before, only when it can be compared fairly. */
  prior: WeekMetrics | null;
  priorLabel: string | null;
  /** Shown instead of a change when there is none ("No span before to compare"). */
  noPrior: string;
}

export function SalesWeekTiles({series, channels, channelLabel, span}: {series: WeekSlot[]; channels: readonly WeekChannel[]; /** One channel selected: its name prefixes each label. */ channelLabel: string | null; span?: TilesSpan}) {
  if (!series.length && !span) return null;
  const totals: WeekTotals[] = series.map((s) => weekTotals(s.metrics, channels));
  const now = span ? weekTotals(span.now, channels) : totals[totals.length - 1];
  const prior = span ? weekTotals(span.prior, channels) : totals.length > 1 ? totals[totals.length - 2] : null;
  const priorLabel = span ? span.priorLabel : series.length > 1 ? series[series.length - 2].label : null;
  const pick = (k: 'net' | 'orders' | 'aov') => ({cur: now[k], prior: prior ? prior[k] : null});
  const pre = (label: string) => (channelLabel ? `${channelLabel} ${label.toLowerCase()}` : label);
  const tiles: Tile[] = [
    {
      key: 'net',
      label: pre('Net revenue'),
      hint: `Net sales of the selected channels, the same Net as Compare channels: Offline after its event costs, Website with cancelled orders still in (as its weekly digest counts them)${channels.includes('lazada') ? ', Lazada its payout after Lazada’s fees (where read live)' : ''}.${channels.includes('shopee') ? ` ${SHOPEE_NET_NOTE}` : ''} Change and bars use the same basis for every week.`,
      values: totals.map((t) => t.net),
      fmt: money,
      hero: true,
    },
    {key: 'orders', label: pre('Orders'), hint: 'Orders of the selected channels. Shopee counts orders from its imported daily report, every week.', values: totals.map((t) => t.orders), fmt: count},
    {
      key: 'aov',
      label: pre('Avg order value'),
      hint: 'What the customer paid ÷ orders, across the selected channels (Lazada: its Gross; the others: their revenue). Lazada fees and Offline event costs are not part of an order, so they are not taken out here.',
      values: totals.map((t) => t.aov),
      fmt: money,
    },
  ];
  const grossNote = now.net != null && now.grossMissing.length ? `Gross not in for ${now.grossMissing.map((c) => CHANNEL_NAME[c]).join(', ')}` : null;

  return (
    <section aria-label={span ? 'These dates at a glance' : 'This week at a glance'} className="mb-6 grid gap-4 md:grid-cols-[1.35fr_1fr_1fr]">
      {tiles.map((t) => {
        const {cur: v, prior: p} = pick(t.key);
        return (
          <div key={t.key} className="flex items-end justify-between gap-4 rounded-xl border border-border bg-card px-[18px] py-4">
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-[13px] font-medium text-foreground/75">
                {t.label} <InfoTip text={t.hint} />
              </p>
              <p className={cn('mt-0.5 font-semibold leading-tight tracking-[-0.02em] tabular-nums text-foreground', t.hero ? 'text-[38px] max-sm:text-[32px]' : 'text-[30px] max-sm:text-[26px]')}>
                {v == null ? '—' : t.fmt(v)}
              </p>
              {t.hero && now.gross != null && (
                <p className="mt-0.5 text-[13px] text-foreground/75">
                  Gross <b className="font-semibold tabular-nums">{money(now.gross)}</b>
                </p>
              )}
              {t.hero && grossNote && <p className="mt-0.5 text-[12px] text-muted-foreground">{grossNote}</p>}
              <Delta cur={v} prior={p} priorLabel={priorLabel} noPrior={span?.noPrior ?? 'No week before to compare'} />
            </div>
            {series.length > 0 && <WeekBars tile={t} slots={series} />}
          </div>
        );
      })}
    </section>
  );
}
