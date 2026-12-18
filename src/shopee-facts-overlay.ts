import type {DigestArchiveRow} from './types';
import type {DailySalesRow} from './daily-sales-digests';
import {periodDays, scRevenueOf, sumFees, type DaySales} from './custom-range';
import type {ChannelWeek} from './sales-week-totals';

const DAY_MS = 86_400_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Every PH day from `min` to `max` inclusive. */
function eachDay(min: string, max: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(min); t <= Date.parse(max); t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export type ShopeeOverlay = {row: DigestArchiveRow; published: number | null; facts: number | null};

/**
 * The weekly view's Shopee revenue, orders, units and AOV from the imported daily facts, so it agrees with the date-range view.
 * Only when EVERY day of the period has a fact (a partial week would under-report); otherwise the row is returned untouched.
 * Ads spend and ROAS have no daily source and stay as the digest published them. `published` is the digest's own revenue,
 * so the page can show "as published" when the two differ.
 */
export function overlayShopeeFacts(row: DigestArchiveRow, daily: readonly DailySalesRow[]): ShopeeOverlay {
  const published = row.digest.comparison?.shopee?.revenue ?? null;
  const untouched = {row, published, facts: null};
  // A comparison with no Shopee = a digest made before Shopee's Sync (e.g. a numbers-only row): the facts still stand, ads unknown.
  if (!row.digest.comparison) return untouched;
  const base = row.digest.comparison.shopee ?? {revenue: null, orders: null, aov: null, units: null, adSpend: null, roas: null};
  const {min, max} = periodDays(row.window_from, row.window_to);
  const byDay = new Map(daily.filter((r) => r.channel === 'shopee').map((r) => [r.day, r]));
  const days = eachDay(min, max);
  if (!days.length || days.some((d) => !byDay.has(d))) return untouched;
  let revenue = 0;
  let orders = 0;
  let units = 0;
  for (const d of days) {
    const r = byDay.get(d)!;
    revenue += r.revenue;
    orders += r.orders;
    units += r.units;
  }
  revenue = round2(revenue);
  const shopee = {...base, revenue, orders, units, aov: orders ? round2(revenue / orders) : base.aov};
  return {row: {...row, digest: {...row.digest, comparison: {...row.digest.comparison, shopee}}}, published, facts: revenue};
}

/**
 * The week's Shopee with Gross/Net from the My Orders days (plan 2026-12-10), the same per-day rule as the date-range view: a day with an
 * orders figure uses it (Gross = order price, Net = payout, its fees and vouchers), any other day its imported daily fact (Net = Gross). Only
 * when every day of the week has one or the other; else, and when no day has an orders figure, the week stays as it was (Gross = its revenue).
 * Ad spend and ROAS stay from `base`; AOV is set by the caller (orderValue).
 */
export function shopeeWeekFromOrders(base: ChannelWeek, daily: readonly DailySalesRow[], orders: readonly DaySales[] | null | undefined, minDay: string, maxDay: string): ChannelWeek {
  const asBefore: ChannelWeek = {...base, gross: base.revenue};
  const days = eachDay(minDay, maxDay);
  const byOrders = new Map((orders ?? []).filter((d) => d.day >= minDay && d.day <= maxDay).map((d) => [d.day, d]));
  if (!days.length || byOrders.size === 0) return asBefore;
  const byFact = new Map(daily.filter((r) => r.channel === 'shopee').map((r) => [r.day, r]));
  const per: DaySales[] = [];
  for (const day of days) {
    const o = byOrders.get(day);
    const f = byFact.get(day);
    if (o) per.push(o);
    else if (f) per.push({day, revenue: f.revenue, orders: f.orders, units: f.units});
    else return asBefore;
  }
  let net = 0, gross = 0, orderCount = 0, units = 0;
  for (const d of per) {
    net += Math.round(d.revenue * 100);
    gross += Math.round((d.gross ?? d.revenue) * 100);
    orderCount += d.orders;
    units += d.units;
  }
  return {...base, revenue: net / 100, gross: gross / 100, orders: orderCount, units, fees: sumFees(per), scRevenue: scRevenueOf(per, gross / 100), orderFiles: {days: byOrders.size, of: days.length}};
}
