// Sales week view (SALES-WEEK-01 W3): one builder for every number about a week, so the KPI tiles, their change vs the week before, the
// 5 weekly bars and the Compare channels chart can never disagree (plan W0 findings: the old deltas left Offline out, compared last week's
// Shopee Buyers with this week's orders, and the header Net kept Offline's event costs in). Pure, no I/O: app/page.tsx reads once and
// calls this per week.
// - Shopee: the imported daily facts (overlayShopeeFacts) on EVERY week, so orders are real orders, never the digest's Buyers; days with a
//   My Orders file give Gross (order price) and Net (payout) like Lazada (shopeeWeekFromOrders, plan 2026-12-10); other days Net = Gross.
// - Lazada: live from the Lazada API when its days cover the week (same reader as custom dates, so the week and a custom range of the
//   same 7 days agree: Gross = Σ order price, Net = the payout after Lazada's fees; owner 2026-12-10). Fallback: the digest's
//   comparison, Gross = its list price (else revenue) and Net = its revenue with no fee data (storedLazadaWeek). Ads/ROAS always from the digest (Lazada's ads report).
// - Website: the digest's comparison (net of discounts, cancellations as the digest counts them); gross from the CRM orders of the week.
// - Offline: completed POS orders in the week's window; Net takes out the week's event costs (revenueFor, owner default 2026-12-10).
import type {DigestArchiveRow, DigestFigure} from './types';
import type {DailySalesRow} from './daily-sales-digests';
import type {PosOrder} from './pos-sales-types';
import {inRange, periodDays, scRevenueOf, storedLazadaDay, sumFees, websiteRangeMetrics, type DaySales, type RangeOrder} from './custom-range';
import {offlineCompareMetrics} from './pos-sales-compute';
import {offlineEventCosts, type EventCostRow} from './offline-event-costs';
import {overlayShopeeFacts, shopeeWeekFromOrders} from './shopee-facts-overlay';
import {orderValue} from './period-rollup';
import {periodKind} from './week';
import {weekLabel} from './sales-week-nav';
import type {ChannelWeek, WeekChannel, WeekMetrics, WeekSlot} from './sales-week-totals';

export * from './sales-week-totals';

const DAY_MS = 86_400_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

function figVal(figs: DigestFigure[] | undefined, re: RegExp, exclude?: RegExp): number | null {
  const f = (figs ?? []).find((x) => re.test(x.label) && (!exclude || !exclude.test(x.label)));
  return f ? f.value : null;
}

/**
 * The digest's own channel figures. Preferred: the batch's stamped comparison numbers; falls back to figure label-matching for
 * archives from before the stamp. AOV is always revenue ÷ orders of the same figures, so it reconciles with them.
 */
export function digestChannels(row: DigestArchiveRow): Record<'shopee' | 'lazada' | 'website', ChannelWeek | null> {
  const d = row.digest;
  const c = d.comparison;
  if (c) {
    const pick = (m?: {revenue: number | null; orders: number | null; aov: number | null; units: number | null; adSpend: number | null; roas: number | null}): ChannelWeek | null =>
      m ? {revenue: m.revenue, orders: m.orders, aov: m.revenue != null && m.orders ? round2(m.revenue / m.orders) : m.aov, units: m.units, adSpend: m.adSpend, roas: m.roas} : null;
    return {shopee: pick(c.shopee), lazada: pick(c.lazada), website: pick(c.website)};
  }
  const sh = d.shopee?.sales?.figures;
  const lz = d.lazada?.sales?.figures;
  const wb = d.sales?.figures;
  const shAds = d.shopee?.ads?.figures;
  return {
    shopee: d.shopee?.sales
      ? {revenue: figVal(sh, /^sales\s*(₱|php)/i), orders: figVal(sh, /buyers/i), aov: figVal(sh, /per buyer/i), units: null, adSpend: figVal(shAds, /ad spend/i), roas: figVal(shAds, /^roas\b/i, /direct/i)}
      : null,
    lazada: d.lazada?.sales
      ? {revenue: figVal(lz, /net revenue/i), orders: figVal(lz, /net orders/i), aov: figVal(lz, /aov/i), units: figVal(lz, /units/i), adSpend: figVal(d.lazada?.ads?.figures, /ad spend|spend/i), roas: figVal(d.lazada?.ads?.figures, /^roas\b/i, /direct/i)}
      : null,
    website: d.sales
      ? {revenue: figVal(wb, /net revenue/i), orders: figVal(wb, /orders/i, /trend|%/i), aov: figVal(wb, /aov/i), units: figVal(wb, /units/i), adSpend: null, roas: null}
      : null,
  };
}

/** What weekMetrics reads besides the digest row: each read once for the page, null when it could not be read. */
export interface WeekSources {
  /** Imported per-day marketplace facts (getMarketplaceDaily). */
  daily: readonly DailySalesRow[];
  /** Every POS order (getPosOrders); null = POS not read, so Offline is left out. */
  posOrders: readonly PosOrder[] | null;
  /** plan_actuals event cost rows (getEventCostRows); null = none read, Offline Net is then the POS net. */
  eventCostRows: readonly EventCostRow[] | null;
  /** Live CRM orders for Website gross; null = CRM not connected, Website gross is "—". */
  websiteOrders: readonly RangeOrder[] | null;
  /** Lazada per PH day read live from the Lazada API for fromDay..toDay (every day present, zeros included); null = not read. */
  lazadaLive?: {fromDay: string; toDay: string; days: readonly DaySales[]} | null;
  /** Shopee's My Orders days (marketplace_orders_daily, in the DaySales shape); null/absent = none read. */
  shopeeOrders?: readonly DaySales[] | null;
}

/** A week's Lazada from the live per-day rows, when they cover every day of it; else null (the digest stays in charge). */
export function liveLazadaWeek(live: WeekSources['lazadaLive'], minDay: string, maxDay: string): Pick<ChannelWeek, 'revenue' | 'gross' | 'orders' | 'units' | 'aov' | 'fees' | 'scRevenue'> | null {
  if (!live || minDay < live.fromDay || maxDay > live.toDay) return null;
  const days = live.days.filter((d) => d.day >= minDay && d.day <= maxDay);
  let net = 0, gross = 0, orders = 0, units = 0;
  for (const d of days) {
    net += Math.round(d.revenue * 100);
    gross += Math.round((d.gross ?? d.revenue) * 100);
    orders += d.orders;
    units += d.units;
  }
  const revenue = net / 100;
  return {revenue, gross: gross / 100, orders, units, aov: orders ? round2(gross / 100 / orders) : null, fees: sumFees(days), scRevenue: scRevenueOf(days, gross / 100)};
}

/**
 * A week's Lazada from the stored digest (live did not cover it), in the live shape: Net = the digest's revenue with no fee data; Gross =
 * that revenue plus the Zoomy vouchers its per-day rows store (list price − revenue), so the list price when the digest tells the two
 * apart (the same Gross a custom range of those days shows), else the revenue. The revenue is then the Seller Center Revenue behind the ⓘ.
 */
export function storedLazadaWeek(lz: ChannelWeek, days: readonly DaySales[] | undefined): ChannelWeek {
  const net = lz.revenue;
  let split = false;
  let vouchersC = 0;
  for (const d of (days ?? []).map(storedLazadaDay)) {
    if (d.scRevenue === undefined) continue;
    split = true;
    vouchersC += Math.round((d.gross ?? d.revenue) * 100) - Math.round(d.scRevenue * 100);
  }
  const gross = net == null || !split ? net : (Math.round(net * 100) + vouchersC) / 100;
  return {...lz, gross, fees: null, scRevenue: net != null && split ? net : null};
}

/** Every channel for one digest row, built the same way for every week. */
export function weekMetrics(row: DigestArchiveRow, src: WeekSources): WeekMetrics {
  const window = {from: row.window_from, to: row.window_to};
  const shopeeRow = overlayShopeeFacts(row, src.daily).row;
  const fromDigest = digestChannels(shopeeRow);
  const span = periodDays(row.window_from, row.window_to);
  // Without a My Orders day in the week, Shopee's sales total is its gross (owner 2026-12-07) and Net = Gross.
  const shopee = fromDigest.shopee && shopeeWeekFromOrders(fromDigest.shopee, src.daily, src.shopeeOrders, span.min, span.max);
  const lz = fromDigest.lazada;
  const live = liveLazadaWeek(src.lazadaLive, span.min, span.max);
  const lazada: ChannelWeek | null = live
    ? {adSpend: lz?.adSpend ?? null, roas: lz?.roas ?? null, ...live}
    : lz && storedLazadaWeek(lz, row.digest.daily?.lazada);
  const wGross = src.websiteOrders ? (websiteRangeMetrics([...src.websiteOrders], window).metrics?.gross ?? null) : null;
  const website = fromDigest.website && {...fromDigest.website, gross: wGross};
  let offline: ChannelWeek | null = null;
  if (src.posOrders) {
    const m = offlineCompareMetrics(src.posOrders.filter((o) => inRange(o.created_at, window)));
    if (m) {
      const days = periodDays(row.window_from, row.window_to);
      offline = {...m, eventCosts: offlineEventCosts(src.eventCostRows, days.min, days.max)};
    }
  }
  // AOV = what the customer paid ÷ orders (owner 2026-12-10, option A): Lazada's and Shopee's gross (their Net is the payout), the others' revenue.
  const withAov = (ch: WeekChannel, c: ChannelWeek | null): ChannelWeek | null => {
    const v = c && orderValue(ch, c);
    return c && v != null && c.orders ? {...c, aov: round2(v / c.orders)} : c;
  };
  const channels: Record<WeekChannel, ChannelWeek | null> = {shopee: withAov('shopee', shopee), lazada: withAov('lazada', lazada), website: withAov('website', website), offline: withAov('offline', offline)};
  return {from: row.window_from, to: row.window_to, label: weekLabel(row), channels};
}

/**
 * The 5-week trend ending with `digests[idx]`: the slots are the selected week and the 4 weeks before it, oldest first, matched by
 * window (exactly 7 days earlier each), not by list position. A week not in the archive is a slot with null metrics.
 */
export function weekSeries(digests: readonly DigestArchiveRow[], idx: number, src: WeekSources, n = 5): WeekSlot[] {
  const cur = digests[idx];
  if (!cur) return [];
  const f0 = Date.parse(cur.window_from);
  const t0 = Date.parse(cur.window_to);
  const slots: WeekSlot[] = [];
  for (let k = n - 1; k >= 0; k--) {
    const from = new Date(f0 - k * 7 * DAY_MS).toISOString();
    const to = new Date(t0 - k * 7 * DAY_MS).toISOString();
    const row = k === 0 ? cur : digests.find((d) => Date.parse(d.window_from) === Date.parse(from) && Date.parse(d.window_to) === Date.parse(to) && periodKind(d) === 'weekly');
    const label = row ? weekLabel(row) : weekLabel({window_from: from, window_to: to, digest: {window: {label: '', from, to}}});
    slots.push({from, to, label, metrics: row ? weekMetrics(row, src) : null});
  }
  return slots;
}
