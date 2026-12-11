// The backend's marketplace_daily_sales rows (one per PH day per channel) shaped as digests carrying `daily`, so the existing
// rollup merges them with the stored digests unchanged: newest run wins per day, and a day inside a run's window with no row is a zero.
// Rows are grouped by the run window that wrote them, because that window is what says which days the run covered. Pure.
import type {RollupDigest} from './period-rollup';
import type {DaySales} from './custom-range';

export type DailySalesRow = {day: string; channel: 'shopee' | 'lazada'; revenue: number; orders: number; units: number; window_from: string; window_to: string; captured_at: string};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
type Day = {day: string; revenue: number; orders: number; units: number};
const usable = (r: DailySalesRow): boolean =>
  (r.channel === 'shopee' || r.channel === 'lazada') && DAY_RE.test(r.day) && [r.revenue, r.orders, r.units].every(Number.isFinite) && Number.isFinite(Date.parse(r.window_from)) && Number.isFinite(Date.parse(r.window_to));

export function dailyRowsToDigests(rows: readonly DailySalesRow[]): RollupDigest[] {
  const groups = new Map<string, {from: string; to: string; at: number; daily: {shopee: Map<string, Day>; lazada: Map<string, Day>}}>();
  for (const r of rows) {
    if (!usable(r)) continue;
    const from = new Date(r.window_from).toISOString();
    const to = new Date(r.window_to).toISOString();
    const g = groups.get(`${from}|${to}`) ?? {from, to, at: 0, daily: {shopee: new Map<string, Day>(), lazada: new Map<string, Day>()}};
    g.at = Math.max(g.at, Date.parse(r.captured_at) || 0);
    if (!g.daily[r.channel].has(r.day)) g.daily[r.channel].set(r.day, {day: r.day, revenue: r.revenue, orders: r.orders, units: r.units});
    groups.set(`${from}|${to}`, g);
  }
  return [...groups.values()].map((g) => {
    const daily: NonNullable<RollupDigest['digest']['daily']> = {};
    for (const c of ['shopee', 'lazada'] as const) if (g.daily[c].size) daily[c] = [...g.daily[c].values()].sort((a, b) => (a.day < b.day ? -1 : 1));
    return {source: 'daily_rows' as const, window_from: g.from, window_to: g.to, created_at: new Date(g.at).toISOString(), digest: {daily}};
  });
}

// ── Shopee My Orders days (plan 2026-12-10) ──────────────────────────────────────────────────────────────────────────────────────────
/** One row of the view marketplace_orders_daily (supabase/shopee_orders.sql): a PH day's My Orders totals, pesos. */
export type OrdersDayRow = {day: string; orders: number; units: number; gross: number; vouchers: number; service_fee: number; shipping: number; net: number; pending_fee_orders: number};

const neg = (n: number): number => (n ? -n : 0); // never -0
const c2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * A My Orders day in the Lazada live shape (src/custom-range.ts DaySales): revenue = Net (payout), gross = order price, scRevenue = after Zoomy's
 * vouchers, fees ≤ 0 (sale = Shopee's Service Fee, shipping Zoomy pays, no programs); `pendingOrders` = orders with no Service Fee yet.
 * Shopee gives no price for those, so `pendingGross` is 0.
 */
export function ordersDaySales(r: OrdersDayRow): DaySales {
  return {
    day: r.day, revenue: c2(r.net), gross: c2(r.gross), scRevenue: c2(r.gross - r.vouchers), orders: r.orders, units: r.units,
    fees: {sale: neg(c2(r.service_fee)), shipping: neg(c2(r.shipping)), programs: 0, pendingOrders: r.pending_fee_orders, pendingGross: 0},
  };
}

/** Orders runs must beat every stored digest and saved daily row of the same day (Shopee's Business Insights figure), whatever their age. */
export const ORDERS_RUN_AT = '9999-12-31T00:00:00.000Z';
const addDay = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const phStart = (d: string): string => new Date(Date.parse(`${d}T00:00:00+08:00`)).toISOString();

/** The My Orders days as synthetic runs, one per unbroken run of days, carrying Shopee's per-day Gross/Net; they win per day (ORDERS_RUN_AT). */
export function ordersRowsToDigests(rows: readonly OrdersDayRow[]): RollupDigest[] {
  const days = rows.filter((r) => DAY_RE.test(r.day) && [r.net, r.gross, r.vouchers, r.service_fee, r.shipping, r.orders, r.units].every(Number.isFinite)).map(ordersDaySales).sort((a, b) => (a.day < b.day ? -1 : 1));
  const runs: DaySales[][] = [];
  for (const d of days) {
    const last = runs[runs.length - 1];
    if (last && addDay(last[last.length - 1].day, 1) === d.day) last.push(d);
    else if (!last || last[last.length - 1].day !== d.day) runs.push([d]);
  }
  return runs.map((run) => ({source: 'daily_rows' as const, window_from: phStart(run[0].day), window_to: phStart(addDay(run[run.length - 1].day, 1)), created_at: ORDERS_RUN_AT, digest: {daily: {shopee: run}}}));
}
