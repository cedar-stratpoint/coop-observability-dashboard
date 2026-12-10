// One channel report for any Philippine dates (spec F.6, v1 trimmed): revenue, orders, units and AOV per channel, as a total or by
// week or month. Pure, no I/O: shared by the dashboard and Ask Coop (get_channel_report).
// - Shopee and Lazada: the digests' per-day sales (`digest.daily`), merged per channel and per day. On overlap the NEWEST digest wins,
//   and a digest without this channel's `daily` never hides an older one that has it. Coverage is the union of the windows of the
//   digests that carry it, so a covered day with no sales is a zero, not a gap. Before `daily` existed (rows archived before
//   2026-09-28) whole published windows are used only when they tile the missing days exactly (PH-aligned, no overlap); otherwise
//   those days are "not combinable" and named. Never a subset picked silently, never prorated.
// - Website: live CRM orders (websiteRangeMetrics). Offline: completed POS orders (computeKpis drops voided ones).
// - AOV is always summed gross (else revenue) / summed orders, never an average of averages (owner 2026-12-10: Gross ÷ orders).
// Deferred from v1 (spec F.6): ad spend, ROAS, ACOS, top products, written summaries across windows.
import {dailyRangeMetrics, phDayStart, scRevenueOf, storedLazadaDay, sumFees, websiteRangeMetrics, type DaySales, type LazadaFees, type RangeOrder} from './custom-range';
import {dedupeReruns, fullDays, isPhAligned, phStamp, windowDays, windowLabel, windowOf} from './digest-windows';
import {addDaysKey, dayKeysBetween, mondayOf, rangeLabel} from './chat/range';
import {computeGross, computeKpis, manilaDayKey} from './pos-sales-compute';
import type {PosOrder} from './pos-sales-types';
import type {DigestDocument} from './types';
import type {OfflineEventCosts} from './offline-event-costs';

export const ROLLUP_CHANNELS = ['shopee', 'lazada', 'website', 'offline'] as const;
export type RollupChannel = (typeof ROLLUP_CHANNELS)[number];
export const GRANULARITIES = ['total', 'week', 'month'] as const;
export type Granularity = (typeof GRANULARITIES)[number];
export const CHANNEL_LABEL: Record<RollupChannel, string> = {shopee: 'Shopee', lazada: 'Lazada', website: 'Website', offline: 'Offline'};

/** The slice of a stored digest the rollup reads (a DigestRow fits). */
export interface RollupDigest {
  /** 'daily_rows': synthetic, built from the saved per-day sales rows (imported exports, the Lazada API), not a published digest. */
  source?: 'daily_rows';
  window_from: string;
  window_to: string;
  created_at: string;
  digest: Pick<DigestDocument, 'daily' | 'comparison'>;
}

/**
 * - ok: every day counted.
 * - partial: some days missing (named in notes).
 * - not_combinable: only overlapping or misaligned published windows.
 * - no_data: no source has these dates.
 * - not_connected: the source is not available at all.
 */
export type ChannelStatus = 'ok' | 'partial' | 'not_combinable' | 'no_data' | 'not_connected';

export interface ChannelPeriod {
  channel: RollupChannel;
  revenue: number | null;
  orders: number | null;
  units: number | null;
  aov: number | null;
  /**
   * Gross revenue (before discounts and vouchers), SALES-GN-01. Offline: Σ POS subtotal; Website: Σ line price × quantity.
   * Shopee (plan 2026-12-10): on days with a My Orders file, Σ Product Subtotal (order price) and its `revenue` (Net) is the payout after Zoomy's
   * vouchers, the Service Fee and the shipping Zoomy pays; on other days its stored sales ("Sales (Confirmed Order)") with Net = Gross.
   * Lazada (owner 2026-12-10): Σ order price before vouchers (the business report figure) and its `revenue` (Net) is the payout, after
   * Zoomy's vouchers and Lazada's fees; on stored digest days the stored list price (else revenue) is Gross and the revenue is Net. Null when it cannot be worked out for these dates. `revenue`
   * stays net.
   */
  gross?: number | null;
  /** Lazada (and Shopee, on My Orders days): the fee steps from gross to Net over the days that carry them; null = no fee data for these dates. */
  fees?: LazadaFees | null;
  /** Lazada (and Shopee, on My Orders days): order price − Zoomy's vouchers (gross − those vouchers); null = no voucher split for these dates. */
  scRevenue?: number | null;
  /** Shopee only, when some day has a My Orders file: `days` of the `of` days counted have Gross/Net from order files (the rest: Net = Gross). */
  orderFiles?: {days: number; of: number};
  /** BHR-15: Offline only, the event costs taken out of its Net in Compare channels (null = none read). `revenue` stays the POS net. */
  eventCosts?: OfflineEventCosts | null;
  status: ChannelStatus;
  /** Plain-language coverage notes, written by code. */
  notes: string[];
}

export interface RollupBucket {
  fromDay: string;
  toDay: string;
  label: string;
  channels: ChannelPeriod[];
}

export interface RollupInput {
  fromDay: string;
  toDay: string;
  channels: readonly RollupChannel[];
  granularity: Granularity;
  /** Stored digests, any order; null when they could not be read. */
  digests: readonly RollupDigest[] | null;
  /** Live CRM orders and when they were read (ISO); null when the CRM is not connected. */
  website: {orders: readonly RangeOrder[]; asOf: string} | null;
  /** POS orders and the first and last PH day with an order; null when POS data is not loaded. */
  offline: {orders: readonly PosOrder[]; dataFrom: string | null; dataTo: string | null} | null;
}

const DAY_MS = 86_400_000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
/** AOV (owner 2026-12-10, option A): Gross ÷ orders, what the customer paid per order; the caller passes revenue when there is no gross. */
const aovOf = (value: number, orders: number): number | null => (orders > 0 ? round2(value / orders) : null);
const empty = (channel: RollupChannel, status: ChannelStatus, notes: string[]): ChannelPeriod => ({channel, revenue: null, orders: null, units: null, aov: null, status, notes});

/** Sorted days as contiguous runs: "Sep 1 to Sep 14, 2026; Sep 16 to Sep 30, 2026". */
export function dayRuns(days: readonly string[]): string {
  const runs: [string, string][] = [];
  for (const d of [...new Set(days)].sort()) {
    const last = runs[runs.length - 1];
    if (last && addDaysKey(last[1], 1) === d) last[1] = d;
    else runs.push([d, d]);
  }
  return runs.map(([a, b]) => rangeLabel(a, b)).join('; ');
}

function lastOfMonth(day: string): string {
  const [y, m] = day.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return addDaysKey(next, -1);
}

/** total: one bucket; week: Monday to Sunday; month: calendar months. The first and last bucket are clipped to the range. */
export function buckets(fromDay: string, toDay: string, granularity: Granularity): [string, string][] {
  if (granularity === 'total') return [[fromDay, toDay]];
  const out: [string, string][] = [];
  for (let start = fromDay; start <= toDay; ) {
    const end = granularity === 'week' ? addDaysKey(mondayOf(start), 6) : lastOfMonth(start);
    const clipped = end < toDay ? end : toDay;
    out.push([start, clipped]);
    start = addDaysKey(clipped, 1);
  }
  return out;
}

/** The published windows that cover `missing` exactly once each, or null (misaligned, outside, overlapping, or not all of it). */
function tile(windows: readonly RollupDigest[], channel: 'shopee' | 'lazada', missing: ReadonlySet<string>): RollupDigest[] | null {
  const seen = new Set<string>();
  for (const d of windows) {
    const c = d.digest.comparison?.[channel];
    const span = fullDays(windowOf(d));
    if (!isPhAligned(windowOf(d)) || !span || !c || c.revenue === null || c.orders === null) return null;
    for (const day of dayKeysBetween(span.min, span.max)) {
      if (!missing.has(day) || seen.has(day)) return null;
      seen.add(day);
    }
  }
  return seen.size === missing.size ? [...windows] : null;
}

const labels = (ds: readonly RollupDigest[]): string => ds.map((d) => windowLabel(windowOf(d))).join('; ');
const notCombinable = (name: string, days: readonly string[], ds: readonly RollupDigest[]): string =>
  `${name}: ${dayRuns(days)} are only in published windows that overlap or do not line up with these dates (${labels(ds)}), so they are not combinable.`;

function marketplace(channel: 'shopee' | 'lazada', fromDay: string, toDay: string, digests: readonly RollupDigest[] | null): ChannelPeriod {
  const name = CHANNEL_LABEL[channel];
  if (digests === null) return empty(channel, 'not_connected', [`${name}: the stored digests are not available right now.`]);
  const wanted = dayKeysBetween(fromDay, toDay);
  const hasDaily = (d: RollupDigest): boolean => Array.isArray(d.digest.daily?.[channel]);

  // Oldest run first, so the newest run of any day is written last and wins.
  const merged = new Map<string, DaySales>();
  const supplied = new Map<string, RollupDigest>(); // day -> the digest whose per-day figure was kept
  for (const d of digests.filter(hasDaily).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
    const span = fullDays(windowOf(d));
    if (!span) continue;
    // Lazada: stored digest days are mapped to the live shape (Gross = order price on both); live days pass through.
    const byDay = new Map((d.digest.daily?.[channel] ?? []).map((x) => [x.day, channel === 'lazada' ? storedLazadaDay(x) : x] as const));
    for (const day of dayKeysBetween(span.min, span.max)) {
      merged.set(day, byDay.get(day) ?? {day, revenue: 0, orders: 0, units: 0});
      supplied.set(day, d);
    }
  }
  const covered = wanted.filter((d) => merged.has(d));
  const missing = wanted.filter((d) => !merged.has(d));
  const touchesDay = (d: RollupDigest, day: string): boolean => {
    const w = windowDays(windowOf(d));
    return day >= w.min && day <= w.max;
  };
  const touching = dedupeReruns(digests.filter((d) => !hasDaily(d)), windowOf).filter((d) => missing.some((m) => touchesDay(d, m)));
  const tiledRaw = missing.length > 0 && touching.length > 0 ? tile(touching, channel, new Set(missing)) : null;
  const tiled = tiledRaw && [...tiledRaw].sort((a, b) => Date.parse(a.window_from) - Date.parse(b.window_from));

  if (covered.length === 0 && !tiled) {
    if (touching.length > 0) return empty(channel, 'not_combinable', [`${notCombinable(name, missing, touching)} Read one of those windows on its own instead.`]);
    return empty(channel, 'no_data', [`${name}: no stored digest covers ${dayRuns(wanted)}.`]);
  }

  const daily = covered.length ? dailyRangeMetrics(covered.map((d) => merged.get(d) as DaySales), {fromDay, toDay}) : undefined;
  let revenueC = Math.round((daily?.revenue ?? 0) * 100);
  // Gross: a day's `gross` when its source tells it apart (Lazada: Σ order price before vouchers), else its revenue (Shopee's sales, and the
  // digests' Lazada Σ price, are already gross). Summed in cents like revenue.
  let grossC = covered.reduce((s, day) => {
    const d = merged.get(day) as DaySales;
    return s + Math.round((d.gross ?? d.revenue) * 100);
  }, 0);
  let orders = daily?.orders ?? 0;
  let units: number | null = daily?.units ?? 0;
  const notes: string[] = [];
  if (covered.length > 0) {
    // Always name where the per-day figures came from, so a fully covered channel is never reported as "not checked".
    const used = dedupeReruns([...new Set(covered.map((day) => supplied.get(day) as RollupDigest))], windowOf).sort((a, b) => Date.parse(a.window_from) - Date.parse(b.window_from));
    const rows = used.filter((d) => d.source === 'daily_rows');
    const digs = used.filter((d) => d.source !== 'daily_rows');
    const done = missing.length === 0 ? ' (every day covered)' : '';
    if (rows.length) notes.push(`${name}: per-day sales from saved daily rows (imported from ${channel === 'shopee' ? 'the Shopee exports' : 'the Lazada API'}) ${labels(rows)}${digs.length ? '' : done}.`);
    if (digs.length) notes.push(`${name}: per-day sales from digests ${labels(digs)}${done}.`);
  }
  if (tiled) {
    for (const d of tiled) {
      const c = d.digest.comparison?.[channel];
      revenueC += Math.round((c?.revenue ?? 0) * 100);
      grossC += Math.round((c?.revenue ?? 0) * 100); // a published window's revenue is Σ price, i.e. gross
      orders += c?.orders ?? 0;
      units = units === null || typeof c?.units !== 'number' ? null : units + c.units;
    }
    notes.push(`${name}: ${dayRuns(missing)} come from whole published windows (${labels(tiled)}), not from per-day data.`);
  } else if (missing.length > 0) {
    notes.push(`${name}: the totals cover ${dayRuns(covered)} only.`);
    const gap = missing.filter((m) => !touching.some((d) => touchesDay(d, m)));
    const blocked = missing.filter((m) => !gap.includes(m));
    if (gap.length) notes.push(`${name}: no stored digest covers ${dayRuns(gap)}.`);
    if (blocked.length) notes.push(notCombinable(name, blocked, touching));
  }
  const revenue = revenueC / 100;
  const coveredDays = covered.map((day) => merged.get(day) as DaySales);
  // Shopee carries the same steps only when some day came from a My Orders file (absent otherwise, so a Shopee period without them is as before).
  const orderDays = channel === 'shopee' ? coveredDays.filter((d) => d.fees).length : 0;
  const fees = channel === 'lazada' || orderDays > 0 ? {fees: sumFees(coveredDays), scRevenue: scRevenueOf(coveredDays, grossC / 100)} : {};
  const files = orderDays > 0 ? {orderFiles: {days: orderDays, of: covered.length + (tiled ? missing.length : 0)}} : {};
  return {channel, revenue, orders, units, aov: aovOf(grossC / 100, orders), gross: grossC / 100, ...fees, ...files, status: !tiled && missing.length > 0 ? 'partial' : 'ok', notes};
}

function website(fromDay: string, toDay: string, w: RollupInput['website']): ChannelPeriod {
  if (!w) return empty('website', 'not_connected', ['Website: the website CRM is not connected, so there are no Website figures.']);
  const range = {from: new Date(phDayStart(fromDay)).toISOString(), to: new Date(phDayStart(toDay) + DAY_MS).toISOString()};
  const {metrics} = websiteRangeMetrics([...w.orders], range);
  const basis = `live CRM orders as of ${phStamp(w.asOf)} (PH time)`;
  if (!metrics) return empty('website', 'no_data', [`Website: no website orders were found for these dates (${basis}; or the CRM could not be read).`]);
  // websiteRangeMetrics counts only parseable line items: 0 units means none were readable, not "0 sold".
  const unitsKnown = metrics.units > 0;
  const notes = [`Website: ${basis}.`, ...(unitsKnown ? [] : ['Website: units unknown (CRM orders carry no line items).'])];
  return {channel: 'website', revenue: metrics.revenue, orders: metrics.orders, units: unitsKnown ? metrics.units : null, aov: aovOf(metrics.revenue, metrics.orders), gross: metrics.gross ?? null, status: 'ok', notes};
}

function offline(fromDay: string, toDay: string, o: RollupInput['offline']): ChannelPeriod {
  if (!o) return empty('offline', 'not_connected', ['Offline: POS data is not loaded right now.']);
  if (!o.dataFrom) return empty('offline', 'no_data', ['Offline: there is no POS order data yet.']);
  if (toDay < o.dataFrom) return empty('offline', 'no_data', [`Offline: POS data starts ${rangeLabel(o.dataFrom, o.dataFrom)}, after these dates.`]);
  const inDays = o.orders.filter((x) => {
    const d = manilaDayKey(x.created_at);
    return d >= fromDay && d <= toDay;
  });
  const k = computeKpis(inDays);
  const notes = fromDay < o.dataFrom ? [`Offline: POS data starts ${rangeLabel(o.dataFrom, o.dataFrom)}; the days before it have no POS data.`] : [];
  const revenue = round2(k.revenue);
  const gross = round2(computeGross(inDays));
  return {channel: 'offline', revenue, orders: k.orders, units: k.units, aov: aovOf(k.revenue, k.orders), gross, status: notes.length ? 'partial' : 'ok', notes};
}

export function rollupChannels(input: RollupInput): RollupBucket[] {
  return buckets(input.fromDay, input.toDay, input.granularity).map(([fromDay, toDay]) => ({
    fromDay,
    toDay,
    label: rangeLabel(fromDay, toDay),
    channels: input.channels.map((c) =>
      c === 'website' ? website(fromDay, toDay, input.website) : c === 'offline' ? offline(fromDay, toDay, input.offline) : marketplace(c, fromDay, toDay, input.digests),
    ),
  }));
}

// ── Gross | Net revenue (SALES-GN-01) ──────────────────────────────────────────────
export type RevenueBasis = 'gross' | 'net';
type WithGross = {channel: RollupChannel; revenue: number | null; gross?: number | null; /** BHR-15: Offline only, the event costs its Net takes out for these dates. */ eventCosts?: OfflineEventCosts | null};

/**
 * Net is the Revenue every page already shows; gross is before discounts, null when there is none. BHR-15: Offline's Net in Compare channels is
 * after event costs (POS net − the event costs of the dates shown, src/offline-event-costs.ts), when they were read. Gross never changes.
 */
/**
 * What one order is worth for AOV: what the customer paid (owner 2026-12-10, option A). Lazada and Shopee differ from their revenue, because
 * their Net is the payout after marketplace fees; there the gross (order price) is used (Shopee: plan 2026-12-10 decision 3, "AOV = Gross ÷
 * orders, as Lazada"). Website and Offline keep revenue (their gross is before discounts, a list-price figure).
 */
export function orderValue(channel: string, c: {revenue: number | null; gross?: number | null}): number | null {
  return channel === 'lazada' || channel === 'shopee' ? (c.gross ?? c.revenue) : c.revenue;
}

export function revenueFor(c: Pick<WithGross, 'revenue' | 'gross' | 'eventCosts'>, basis: RevenueBasis): number | null {
  if (basis === 'gross') return c.gross ?? null;
  return c.revenue !== null && c.eventCosts ? Math.round((c.revenue - c.eventCosts.total) * 100) / 100 : c.revenue;
}

/**
 * Plain words for the channels that show "—" in Gross: a channel with revenue but no gross says why (`why` overrides the default
 * reason per channel, e.g. a weekly digest that carries no line items). Shopee and Lazada always have a gross (their stored sales).
 */
export function grossGapNotes(channels: readonly WithGross[], why: Partial<Record<RollupChannel, string>> = {}): string[] {
  return channels
    .filter((c) => c.revenue !== null && c.gross == null)
    .map((c) => `${CHANNEL_LABEL[c.channel]} gross: ${why[c.channel] ?? 'not available for these dates (some orders have no line items)'}.`);
}
