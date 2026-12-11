// SALES-WEEK-01 W6: the range view (All time, custom dates) drawn with the week view's blocks. These adapters turn the range data
// (src/sales-range.ts buildSalesRange) into the week view's shapes (WeekMetrics / WeekSlot, src/sales-week-totals.ts), so the tiles,
// Compare channels and the lower row are the same components on every period and read one basis: the tile Net is Σ the chart's Net.
// Pure and client-safe.
import {addDaysKey, dayKeysBetween, rangeLabel} from './chat/range';
import {orderValue, type ChannelPeriod} from './period-rollup';
import type {ProductRow, SalesRangeView} from './sales-range';
import {compareSpans} from './sales-range-compare';
import type {SeriesBucket} from './sales-range-series';
import type {ChannelAds} from './span-windows';
import {WEEK_CHANNELS, type ChannelWeek, type WeekChannel, type WeekMetrics, type WeekSlot} from './sales-week-totals';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** How many weekly bars the tiles and the ads line show (the week view's 5). */
export const RANGE_BARS = 5;

type Ads = Pick<SalesRangeView['ads'], 'shopee' | 'lazada'>;

/** One range channel as a week channel: Net, gross, orders, units, Offline's event costs, Lazada's fees, and the marketplace ads of the same span. */
export function rangeChannelWeek(c: ChannelPeriod, ads?: ChannelAds | null): ChannelWeek {
  return {
    revenue: c.revenue,
    gross: c.gross ?? null,
    orders: c.orders,
    aov: orderValue(c.channel, c) != null && c.orders ? round2((orderValue(c.channel, c) as number) / c.orders) : null,
    units: c.units,
    adSpend: ads?.spend ?? null,
    roas: ads?.roas ?? null,
    eventCosts: c.eventCosts ?? null,
    ...(c.channel === 'lazada' || c.channel === 'shopee' ? {fees: c.fees ?? null, scRevenue: c.scRevenue ?? null} : {}),
    ...(c.channel === 'shopee' && c.orderFiles ? {orderFiles: c.orderFiles} : {}),
  };
}

/** Every channel of a span (or a weekly bucket) as the week view's WeekMetrics. A channel the span has no figure for is null. */
export function rangeMetrics(span: {fromDay: string; toDay: string; label: string; channels: readonly ChannelPeriod[]}, ads?: Ads | null, only?: ReadonlySet<WeekChannel>): WeekMetrics {
  const channels = Object.fromEntries(
    WEEK_CHANNELS.map((ch) => {
      const c = span.channels.find((x) => x.channel === ch);
      if (!c || c.revenue == null || (only && !only.has(ch))) return [ch, null];
      return [ch, rangeChannelWeek(c, ch === 'shopee' || ch === 'lazada' ? ads?.[ch] : null)];
    }),
  ) as Record<WeekChannel, ChannelWeek | null>;
  return {from: span.fromDay, to: span.toDay, label: span.label, channels};
}

/** Whether the span before can be compared fairly for these channels (src/sales-range-compare.ts) and, if not, why. */
export function rangePrior(view: SalesRangeView, selected: readonly WeekChannel[]): {ok: boolean; reason: string | null} {
  if (!view.previous) return {ok: false, reason: view.all ? null : 'There is no stored data before this span, so there is nothing to compare with.'};
  const c = compareSpans(view, view.previous, selected);
  if (!c.sales.ok) return {ok: false, reason: c.sales.reason};
  return {ok: true, reason: c.note};
}

/**
 * Compare channels' input: [the span before, the span]. The span before keeps only the channels that are fully covered in BOTH spans,
 * so a channel's change is shown only when it is fair; the others read no change. No span before = the span alone.
 */
export function rangeCompareSeries(view: SalesRangeView): WeekSlot[] {
  const cur = rangeMetrics(view, view.ads);
  const slot = (m: WeekMetrics): WeekSlot => ({from: m.from, to: m.to, label: m.label, metrics: m});
  if (!view.previous) return [slot(cur)];
  const endsToday = view.toDay >= view.bounds.max;
  const ok = new Set(
    WEEK_CHANNELS.filter((ch) => {
      const a = view.channels.find((x) => x.channel === ch);
      const b = view.previous!.channels.find((x) => x.channel === ch);
      return !endsToday && a?.status === 'ok' && b?.status === 'ok';
    }),
  );
  return [slot(rangeMetrics(view.previous, view.previous.ads, ok)), slot(cur)];
}

/** The tiles' 5 bars: the last 5 weekly buckets inside the span, oldest first; a week the dates or today cut short is partial. */
export function rangeBarSlots(weeks: readonly SeriesBucket[], todayDay: string): WeekSlot[] {
  return weeks.slice(-RANGE_BARS).map((b) => ({
    from: b.fromDay,
    to: b.toDay,
    label: b.label,
    metrics: rangeMetrics(b),
    partial: b.clipped || b.toDay >= todayDay,
  }));
}

/**
 * The ads line: Shopee's and Lazada's ROAS per ad window inside the span (each imported weekly report or digest window is one point),
 * the last 5 windows, oldest first. A window only one channel has leaves the other's point empty.
 */
export function rangeAdsSlots(ads: Ads): WeekSlot[] {
  const starts = [...new Set([...ads.shopee.windows, ...ads.lazada.windows].map((w) => w.from))].sort().slice(-RANGE_BARS);
  return starts.map((from) => {
    const s = ads.shopee.windows.find((w) => w.from === from) ?? null;
    const l = ads.lazada.windows.find((w) => w.from === from) ?? null;
    const to = (s ?? l)!.to;
    const ch = (w: typeof s): ChannelWeek | null => (w ? {revenue: null, orders: null, aov: null, units: null, adSpend: w.spend, roas: w.roas} : null);
    return {from, to, label: rangeLabel(from, to), metrics: {from, to, label: rangeLabel(from, to), channels: {shopee: ch(s), lazada: ch(l), website: null, offline: null}}};
  });
}

/** A channel's best sellers for the span (top 5 by revenue) and a quiet note on how exact the list is. Offline's live on its own page. */
export function rangeProducts(view: Pick<SalesRangeView, 'products'>, c: WeekChannel): {items: ProductRow[]; note: string | null} {
  if (c === 'offline') return {items: [], note: null};
  if (c === 'website') return {items: view.products.website.slice(0, 5), note: null};
  const p = view.products[c];
  const items = [...p.products].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  const n = p.windows.length;
  const note = !items.length ? (p.notes[0] ?? null) : p.approximate ? `Approximate: merged from ${n} export ${n === 1 ? 'window' : 'windows'}.` : null;
  return {items, note};
}

/** ‹ › for a custom span: the span of the same length before and after, inside the data (first day with data to today). */
export function spanSteps(fromDay: string, toDay: string, bounds: {min: string; max: string}): {prev: {fromDay: string; toDay: string} | null; next: {fromDay: string; toDay: string} | null} {
  const n = dayKeysBetween(fromDay, toDay).length;
  const prevFrom = addDaysKey(fromDay, -n);
  const nextTo = addDaysKey(toDay, n);
  return {
    prev: prevFrom >= bounds.min ? {fromDay: prevFrom, toDay: addDaysKey(fromDay, -1)} : null,
    next: nextTo <= bounds.max ? {fromDay: addDaysKey(toDay, 1), toDay: nextTo} : null,
  };
}
