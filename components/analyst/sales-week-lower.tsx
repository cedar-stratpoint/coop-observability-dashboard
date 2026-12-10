'use client';

// The Sales week view's lower row (SALES-WEEK-01 W5, the owner's v9 mock `.g3`): three equal columns on desktop, stacked on a phone.
// - Sales per ₱1 of ads: Shopee's and Lazada's ROAS over the 5 weeks (the same series as the tiles), labelled line ends.
// - Top products of the selected channel (All: the biggest channel's list, the title says which).
// - Actions: the top 3 (first per channel, biggest channel first) and "Show all N" grouped by channel, in place.
// Every block follows the channel control.
import {useMemo, useState} from 'react';
import Link from 'next/link';
import {Check, Search} from 'lucide-react';
import type {DigestArchiveRow, DigestRec} from '../../src/types';
import {cn} from '@/lib/utils';
import {usePlaybook, usePlaybookProgress, recAction, recSteps, recIsComplete} from './playbook';
import {CHANNEL_META, peso} from './sales-channel-meta';
import {adsSeries, channelsBySize, groupByChannel, NO_AD_CHANNELS, roasScale, topPerChannel} from '../../src/sales-week-compare';
import type {WeekChannel, WeekSlot} from '../../src/sales-week-totals';

const PANEL = 'flex min-w-0 flex-col rounded-xl border border-border bg-card px-5 py-[18px] max-md:px-4';
const TITLE = 'mb-3 text-[15px] font-semibold text-foreground';
/** "Nov 30 to Dec 6, 2026" → "Nov 30". */
const startOf = (label: string) => label.split(' to ')[0].replace(/,\s*\d{4}$/, '');

// ── Sales per ₱1 of ads ─────────────────────────────────────────────────────────────
const W = 320;
const H = 200;
const PL = 40;
const PR = 96;
const PT = 12;
const PB = 26;

function AdsPayback({series, selected, note}: {series: WeekSlot[]; selected: readonly WeekChannel[]; /** A quiet line under the chart (the range view: which ad windows it shows). */ note?: string | null}) {
  const lines = adsSeries(series);
  const scale = roasScale(lines.flatMap((l) => l.values));
  const noAdsOnly = selected.length === 1 && NO_AD_CHANNELS.includes(selected[0]);
  const n = series.length;
  const last = n - 1;
  const x = (i: number) => PL + (n > 1 ? (i * (W - PL - PR)) / (n - 1) : (W - PL - PR) / 2);
  const y = (v: number) => (scale ? PT + ((scale.max - v) / (scale.max - scale.min)) * (H - PT - PB) : 0);

  // End labels at each line's newest value; nudged apart when the two would overlap.
  const ends = lines
    .map((l) => {
      const i = l.values.findLastIndex((v) => v != null);
      return i < 0 ? null : {channel: l.channel, i, v: l.values[i] as number, ly: y(l.values[i] as number) + 4};
    })
    .filter((e) => e != null);
  if (ends.length === 2 && Math.abs(ends[0].ly - ends[1].ly) < 14) {
    const [hi, lo] = ends[0].ly < ends[1].ly ? [ends[0], ends[1]] : [ends[1], ends[0]];
    const mid = (hi.ly + lo.ly) / 2;
    hi.ly = mid - 7;
    lo.ly = mid + 7;
  }

  let body: React.ReactNode;
  if (noAdsOnly) body = <p className="py-6 text-[13px] text-muted-foreground">No ad spend on {CHANNEL_META[selected[0]].label}.</p>;
  else if (!scale) body = <p className="py-6 text-[13px] text-muted-foreground">No Shopee or Lazada ad results for these weeks.</p>;
  else
    body = (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={`Sales per peso of ad spend, last ${n} weeks. ${lines.map((l) => `${CHANNEL_META[l.channel].label}: ${l.values.map((v, i) => `${startOf(series[i].label)} ${v == null ? 'no data' : `₱${v.toFixed(2)}`}`).join(', ')}`).join('. ')}`}>
        {scale.ticks.map((t) => (
          <g key={t}>
            <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke="var(--border)" />
            <text x={PL - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted-foreground)" className="tabular-nums">
              ₱{t.toFixed(1)}
            </text>
          </g>
        ))}
        {series.map((s, i) => (
          <text key={s.from} x={x(i)} y={H - 4} textAnchor="middle" fontSize={11} fill={i === last ? 'var(--foreground)' : 'var(--muted-foreground)'} fontWeight={i === last ? 600 : 400}>
            {startOf(s.label)}
          </text>
        ))}
        {lines.map((l) => {
          const meta = CHANNEL_META[l.channel];
          const dim = !selected.includes(l.channel);
          // A week with no figure breaks the line rather than bridging it.
          const segments: {i: number; v: number}[][] = [];
          l.values.forEach((v, i) => {
            if (v == null) return;
            const seg = segments[segments.length - 1];
            if (seg && seg[seg.length - 1].i === i - 1) seg.push({i, v});
            else segments.push([{i, v}]);
          });
          const end = ends.find((e) => e.channel === l.channel);
          return (
            <g key={l.channel} opacity={dim ? 0.25 : 1} className="transition-opacity duration-200 ease-out">
              {segments.map((seg) => (
                <polyline key={seg[0].i} fill="none" stroke={meta.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={seg.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} />
              ))}
              {l.values.map((v, i) =>
                v == null ? null : (
                  <g key={i}>
                    <circle cx={x(i)} cy={y(v)} r={i === last ? 5 : 3} fill={meta.accent} stroke="var(--card)" strokeWidth={2} />
                    <circle cx={x(i)} cy={y(v)} r={11} fill="transparent">
                      <title>{`${meta.label}, ${series[i].label}: ₱${v.toFixed(2)} sales per ₱1 of ads`}</title>
                    </circle>
                  </g>
                ),
              )}
              {end && (
                <text x={x(end.i) + 10} y={end.ly} fontSize={12} fontWeight={600} fill="var(--foreground)" className="tabular-nums">
                  {meta.label} ₱{end.v.toFixed(2)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );

  return (
    <section aria-labelledby="ads-payback-title" className={PANEL}>
      <h2 id="ads-payback-title" className={TITLE}>
        Sales per ₱1 of ads
      </h2>
      {body}
      {note && !noAdsOnly && <p className="mt-2 text-[12px] leading-snug text-muted-foreground">{note}</p>}
    </section>
  );
}

// ── Top products ─────────────────────────────────────────────────────────────────────
type SkuRow = {title: string; revenue: number; units?: number};

/** A channel's best sellers (top 5 by revenue) and an optional quiet note on how exact the list is. */
export type ProductsFor = (c: WeekChannel) => {items: SkuRow[]; note?: string | null};

/** The week's best sellers by revenue; [] when the channel has no per-product list (Offline's lives on its own page). */
export function weekProducts(row: DigestArchiveRow): ProductsFor {
  return (c) => {
    if (c === 'offline') return {items: []};
    const d = row.digest;
    const raw = c === 'shopee' ? (d.shopee?.sales?.topProducts ?? d.shopee?.products?.topProducts) : c === 'lazada' ? d.lazada?.sales?.topProducts : d.sales?.topProducts;
    return {items: [...(raw ?? [])].sort((a, b) => b.revenue - a.revenue).slice(0, 5)};
  };
}

function TopProducts({productsFor, order, single, period}: {productsFor: ProductsFor; /** Selected channels, biggest first. */ order: WeekChannel[]; single: WeekChannel | null; period: string}) {
  const channel = single ?? order.find((c) => productsFor(c).items.length) ?? null;
  const {items, note} = channel ? productsFor(channel) : {items: [] as SkuRow[], note: null};
  const max = Math.max(1, ...items.map((p) => p.revenue));
  return (
    <section aria-labelledby="top-products-title" className={PANEL}>
      <h2 id="top-products-title" className={TITLE}>
        Top products{channel ? ` on ${CHANNEL_META[channel].label}` : ''}
      </h2>
      {channel === 'offline' ? (
        <p className="py-6 text-[13px] text-muted-foreground">
          Offline’s products are on{' '}
          <Link href="/offline-sales" className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline">
            Offline Sales
          </Link>
          .
        </p>
      ) : items.length === 0 ? (
        <p className="py-6 text-[13px] text-muted-foreground">{note ?? `No product list ${period}${channel ? ` on ${CHANNEL_META[channel].label}` : ''}.`}</p>
      ) : (
        <>
          <ol>
            {items.map((p, i) => (
              <li key={p.title} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 py-2.5', i > 0 && 'border-t border-border/60')}>
                <span className="truncate text-[13.5px] font-medium text-foreground" title={p.title}>
                  {p.title}
                </span>
                <span className="row-span-2 text-right text-[13.5px] font-semibold tabular-nums text-foreground">
                  {peso(p.revenue)}
                  {p.units ? <small className="block text-[12px] font-normal text-muted-foreground">{p.units.toLocaleString('en-PH')} units</small> : null}
                </span>
                <span aria-hidden className="h-1.5 rounded-r-[3px] bg-primary" style={{width: `${(p.revenue / max) * 100}%`}} />
              </li>
            ))}
          </ol>
          {note && <p className="mt-2 text-[12px] leading-snug text-muted-foreground">{note}</p>}
        </>
      )}
    </section>
  );
}

// ── Actions ──────────────────────────────────────────────────────────────────────────
type RecItem = {channel: WeekChannel; rec: DigestRec};

/** Every action of the week's digest for the selected channels, in the digest's order. Offline has none (not in the digest). */
function collectRecs(row: DigestArchiveRow, channels: readonly WeekChannel[]): RecItem[] {
  const d = row.digest;
  const out: RecItem[] = [];
  const add = (channel: WeekChannel, recs?: DigestRec[]) => (recs ?? []).forEach((rec) => out.push({channel, rec}));
  if (channels.includes('shopee')) for (const f of ['sales', 'ads', 'traffic', 'products'] as const) add('shopee', d.shopee?.[f]?.recommendations);
  if (channels.includes('lazada')) for (const f of ['sales', 'finance', 'inventory', 'ads'] as const) add('lazada', d.lazada?.[f]?.recommendations);
  if (channels.includes('website')) {
    add('website', d.sales?.recommendations);
    add('website', d.customers?.recommendations);
    add('website', d.recommendations);
  }
  return out;
}

function ChannelTag({channel}: {channel: WeekChannel}) {
  const meta = CHANNEL_META[channel];
  return (
    <span className="h-fit shrink-0 rounded-md px-2 py-0.5 text-[12px] font-semibold" style={{background: `color-mix(in oklab, ${meta.accent} 12%, transparent)`, color: `color-mix(in oklab, ${meta.accent} 80%, var(--foreground))`}}>
      {meta.label}
    </span>
  );
}

/** One action: tap to open its steps (the playbook), with its progress. */
function ActionRow({item, tag = true}: {item: RecItem; tag?: boolean}) {
  const {open} = usePlaybook();
  const action = recAction(item.rec);
  const steps = recSteps(item.rec);
  const {done, complete} = usePlaybookProgress(action, steps.length);
  const content = (
    <>
      {tag && <ChannelTag channel={item.channel} />}
      <span className="min-w-0">
        <span className="line-clamp-3 text-[13.5px] leading-snug text-foreground">{action}</span>
        {steps.length > 0 && (
          <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-primary">
            {complete ? (
              <>
                <Check className="size-3" aria-hidden /> Done
              </>
            ) : done > 0 ? (
              `${done}/${steps.length} steps done`
            ) : (
              `${steps.length} steps`
            )}
          </span>
        )}
      </span>
    </>
  );
  const cls = cn('grid min-h-11 w-full gap-3 py-2.5 text-left', tag ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-1');
  if (!steps.length) return <div className={cls}>{content}</div>;
  return (
    <button type="button" onClick={() => open({action, steps, label: CHANNEL_META[item.channel].label})} className={cn(cls, 'rounded-md transition-[background-color,transform] duration-150 ease-out hover:bg-muted/50 active:scale-[0.99]')}>
      {content}
    </button>
  );
}

function Actions({row, order, from}: {row: DigestArchiveRow | null; order: WeekChannel[]; /** The range view: "From the week of Nov 30", the week the actions come from. */ from?: string | null}) {
  const recs = useMemo(() => (row ? collectRecs(row, order) : []), [row, order]);
  const top = topPerChannel(recs, order, 3);
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const filtered = recs.filter(({rec}) => {
    const a = recAction(rec);
    if (query.trim() && !a.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return !(hideDone && recIsComplete(a, recSteps(rec).length));
  });
  const groups = groupByChannel(filtered, order);
  const only = order.length === 1 ? order[0] : null;

  return (
    <section aria-labelledby="week-actions-title" className={PANEL}>
      <h2 id="week-actions-title" className={cn(TITLE, from && 'mb-0.5')}>
        Actions
      </h2>
      {from && <p className="mb-2 text-[12px] text-muted-foreground">{from}</p>}
      {!recs.length ? (
        <p className="py-6 text-[13px] text-muted-foreground">{row ? `No actions${only ? ` for ${CHANNEL_META[only].label}` : ''} ${from ? 'that week' : 'this week'}.` : 'No weekly report yet, so no actions.'}</p>
      ) : !all ? (
        <div className="divide-y divide-border/60">
          {top.map((it, i) => (
            <ActionRow key={i} item={it} />
          ))}
        </div>
      ) : (
        <div id="week-actions-all">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <label className="relative min-w-[140px] flex-1">
              <span className="sr-only">Filter actions</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter actions" className="h-11 w-full rounded-full border border-border bg-card pl-8 pr-3 text-[13px] text-foreground outline-none transition-colors focus:border-primary/50 md:h-9" />
            </label>
            <button
              type="button"
              onClick={() => setHideDone((v) => !v)}
              aria-pressed={hideDone}
              className={cn('h-11 rounded-full border px-3 text-[12.5px] font-medium transition-colors md:h-9', hideDone ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
            >
              Hide done
            </button>
          </div>
          {groups.length ? (
            groups.map((g) => (
              <div key={g.channel} role="group" aria-label={`${CHANNEL_META[g.channel].label} actions`} className="mt-3">
                <div className="flex items-center gap-2">
                  <ChannelTag channel={g.channel} />
                  <span className="text-[12px] tabular-nums text-muted-foreground">{g.items.length}</span>
                </div>
                <div className="divide-y divide-border/60">
                  {g.items.map((it, i) => (
                    <ActionRow key={i} item={it} tag={false} />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-[13px] text-muted-foreground">No actions match your filter.</p>
          )}
        </div>
      )}
      {recs.length > top.length && (
        <button type="button" aria-expanded={all} aria-controls={all ? 'week-actions-all' : undefined} onClick={() => setAll((v) => !v)} className="mt-2 inline-flex min-h-11 items-center self-start text-[13.5px] font-semibold text-primary transition-transform duration-150 ease-out active:scale-[0.97]">
          {all ? 'Show top 3' : `Show all ${recs.length}`}
        </button>
      )}
    </section>
  );
}

/**
 * The week view passes the week's row and its 5-week series. The range view (SALES-WEEK-01 W6) also passes its own ads points (ROAS per
 * ad window inside the dates), its products for the span, and the latest week's row for Actions with the "From the week of" line.
 */
export function SalesWeekLower({row, series, selected, ads, adsNote, products, period = 'this week', actionsFrom}: {
  /** The digest the actions come from (null: no weekly report yet). */
  row: DigestArchiveRow | null;
  /** Orders the channels biggest first (its last slot) and, unless `ads` is given, the ads line's points. */
  series: WeekSlot[];
  selected: readonly WeekChannel[];
  ads?: WeekSlot[];
  adsNote?: string | null;
  products?: ProductsFor;
  /** "this week" or "for these dates", in the empty-state lines. */
  period?: string;
  actionsFrom?: string | null;
}) {
  const cur = series[series.length - 1]?.metrics ?? null;
  const order = useMemo(() => channelsBySize(cur, selected), [cur, selected]);
  const productsFor = useMemo(() => products ?? (row ? weekProducts(row) : () => ({items: []})), [products, row]);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <AdsPayback series={ads ?? series} selected={selected} note={adsNote} />
      <TopProducts productsFor={productsFor} order={order} single={selected.length === 1 ? selected[0] : null} period={period} />
      <Actions row={row} order={order} from={actionsFrom} />
    </div>
  );
}
