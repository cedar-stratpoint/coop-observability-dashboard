// Sales week view, Compare channels and the lower row (SALES-WEEK-01 W4 + W5, the owner's v9 mock). Pure and client-safe: everything
// reads the same 5-week series as the KPI tiles (src/sales-week.ts weekSeries), so the chart, the per-channel change, the ads line and
// the tiles can never disagree. The selected week is the series' last slot.
import {revenueFor} from './period-rollup';
import {pctChange, WEEK_CHANNELS, type ChannelWeek, type WeekChannel, type WeekMetrics, type WeekSlot} from './sales-week-totals';

export type CompareMeasure = 'revenue' | 'orders' | 'aov' | 'units' | 'adSpend' | 'roas';
/** Revenue's basis switch: Both = gross (light) and net (solid) side by side on one scale. */
export type RevenueView = 'both' | 'gross' | 'net';

/** Revenue first and the default (owner's mock). */
export const COMPARE_MEASURES: readonly {key: CompareMeasure; label: string}[] = [
  {key: 'revenue', label: 'Revenue'},
  {key: 'orders', label: 'Orders'},
  {key: 'aov', label: 'AOV'},
  {key: 'units', label: 'Units'},
  {key: 'adSpend', label: 'Ad spend'},
  {key: 'roas', label: 'ROAS'},
];

const isAdMeasure = (m: CompareMeasure) => m === 'adSpend' || m === 'roas';
/** Website and Offline run no marketplace ads: their ad measures read "No ads", never 0 or "—". */
export const NO_AD_CHANNELS: readonly WeekChannel[] = ['website', 'offline'];
export const ADS_CHANNELS = ['shopee', 'lazada'] as const;
export type AdsChannel = (typeof ADS_CHANNELS)[number];

export interface CompareBar {
  /** `value` for every measure but Revenue. */
  kind: 'gross' | 'net' | 'value';
  value: number | null;
}
export interface CompareGroup {
  channel: WeekChannel;
  bars: CompareBar[];
  /** Website / Offline on Ad spend or ROAS. */
  noAds: boolean;
  /** Change vs the week before on the measure (Revenue: Net, or Gross when Gross is chosen); null when it cannot be worked out. */
  change: number | null;
}

/** One channel's figure for a measure. Revenue uses the chart's basis: Net is after Offline's event costs (revenueFor). */
export function measureValue(c: ChannelWeek | null | undefined, measure: CompareMeasure, basis: 'gross' | 'net' = 'net'): number | null {
  if (!c) return null;
  if (measure === 'revenue') return revenueFor(c, basis);
  return c[measure] ?? null;
}

const barsFor = (c: ChannelWeek | null, measure: CompareMeasure, view: RevenueView): CompareBar[] => {
  if (measure !== 'revenue') return [{kind: 'value', value: measureValue(c, measure)}];
  if (view === 'both') return [{kind: 'gross', value: measureValue(c, 'revenue', 'gross')}, {kind: 'net', value: measureValue(c, 'revenue', 'net')}];
  return [{kind: view, value: measureValue(c, 'revenue', view)}];
};

/**
 * Every channel's bars for the selected week (always all four, so the channel filter dims rather than removes), the shared scale
 * maximum (one scale across every bar, gross and net together) and each channel's change vs the week before.
 */
export function compareGroups(series: readonly WeekSlot[], measure: CompareMeasure, view: RevenueView): {groups: CompareGroup[]; max: number} {
  const cur = series[series.length - 1]?.metrics ?? null;
  const prior = series.length > 1 ? (series[series.length - 2]?.metrics ?? null) : null;
  const basis = view === 'gross' ? 'gross' : 'net';
  const groups = WEEK_CHANNELS.map((channel): CompareGroup => {
    const noAds = isAdMeasure(measure) && NO_AD_CHANNELS.includes(channel);
    const c = cur?.channels[channel] ?? null;
    return {
      channel,
      noAds,
      bars: noAds ? [] : barsFor(c, measure, view),
      change: noAds ? null : pctChange(measureValue(c, measure, basis), measureValue(prior?.channels[channel], measure, basis)),
    };
  });
  const max = Math.max(0, ...groups.flatMap((g) => g.bars.map((b) => b.value ?? 0)));
  return {groups, max};
}

/** A bar's height in % of the plot: to scale, with a visible stub for 0 or a negative (Offline Net after costs); 0 when missing. */
export function barHeightPct(value: number | null, max: number): number {
  if (value == null) return 0;
  if (value <= 0 || max <= 0) return 1.5;
  return Math.min(100, Math.max(1.5, (value / max) * 100));
}

const CHANNEL_NAME: Record<WeekChannel, string> = {shopee: 'Shopee', lazada: 'Lazada', website: 'Website', offline: 'Offline'};

/** Plain words for every "—" on the chart (channels with no figure that week), in muted text under it. */
export function missingNotes(groups: readonly CompareGroup[], measure: CompareMeasure, why: {websiteGross?: string; /** "this week" (default) or the range view's "in these dates". */ period?: string} = {}): string[] {
  const period = why.period ?? 'this week';
  const name = COMPARE_MEASURES.find((m) => m.key === measure)?.label ?? measure;
  const label = name === name.toUpperCase() ? name : name.toLowerCase(); // "AOV", "ROAS" stay capitals
  const out: string[] = [];
  const gaps = groups.filter((g) => !g.noAds && g.bars.some((b) => b.value == null));
  const noGross = gaps.filter((g) => g.bars.some((b) => b.kind === 'gross' && b.value == null) && g.bars.some((b) => b.kind === 'net' && b.value != null));
  for (const g of noGross) out.push(`${CHANNEL_NAME[g.channel]} gross: ${g.channel === 'website' && why.websiteGross ? why.websiteGross : `not available ${period}`}.`);
  const rest = gaps.filter((g) => !noGross.includes(g));
  if (measure === 'units' && rest.some((g) => g.channel === 'shopee')) out.push(period === 'this week' ? 'Shopee units need every day of the week in its imported daily report.' : 'Shopee does not report units for these dates.');
  const others = rest.filter((g) => !(measure === 'units' && g.channel === 'shopee'));
  if (others.length) out.push(`No ${label} for ${others.map((g) => CHANNEL_NAME[g.channel]).join(', ')} ${period}.`);
  return out;
}

// ── W5: Sales per ₱1 of ads (ROAS) ────────────────────────────────────────────────

/** Shopee's and Lazada's ROAS for each of the 5 weeks, oldest first (null = no ads export / no spend that week). */
export function adsSeries(series: readonly WeekSlot[]): {channel: AdsChannel; values: (number | null)[]}[] {
  return ADS_CHANNELS.map((channel) => ({channel, values: series.map((s) => s.metrics?.channels[channel]?.roas ?? null)}));
}

/** A y-scale for the ROAS line: round ends, at most 5 gridlines, never below 0. Null when there is no value at all. */
export function roasScale(values: readonly (number | null)[]): {min: number; max: number; ticks: number[]} | null {
  const vs = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (!vs.length) return null;
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= 4) ?? 50;
  let min = Math.max(0, Math.floor(lo / step) * step);
  let max = Math.ceil(hi / step) * step;
  // One value (or all equal): centre it between two gridlines.
  if (max === min) {
    min = Math.max(0, min - step);
    max += step;
  }
  const ticks: number[] = [];
  for (let t = min; t <= max + 1e-9; t += step) ticks.push(Math.round(t * 100) / 100);
  return {min, max, ticks};
}

// ── W5: channel order, top products, top actions ──────────────────────────────────

/** The channels biggest first by the week's Net revenue (a channel with no figure goes last, in its usual order). */
export function channelsBySize(m: WeekMetrics | null, channels: readonly WeekChannel[]): WeekChannel[] {
  const net = (c: WeekChannel) => measureValue(m?.channels[c], 'revenue', 'net') ?? -Infinity;
  return [...channels].sort((a, b) => net(b) - net(a));
}

/** The top `n` items: the first item of each channel, biggest channel first (owner's mock: 3 actions, the rest one tap away). */
export function topPerChannel<T extends {channel: WeekChannel}>(items: readonly T[], order: readonly WeekChannel[], n = 3): T[] {
  return order.flatMap((c) => items.filter((it) => it.channel === c).slice(0, 1)).slice(0, n);
}

/** Every item grouped by channel, biggest channel first; channels with no item are left out. */
export function groupByChannel<T extends {channel: WeekChannel}>(items: readonly T[], order: readonly WeekChannel[]): {channel: WeekChannel; items: T[]}[] {
  return order.map((channel) => ({channel, items: items.filter((it) => it.channel === channel)})).filter((g) => g.items.length);
}
