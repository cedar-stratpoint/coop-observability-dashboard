// Custom date range inside a reporting period (`?from=YYYY-MM-DD&to=YYYY-MM-DD`,
// PH calendar days). Pure — shared by the Overview page (server) and its tests.
//
// Only channels with per-order data can honour a sub-range: Website (live CRM
// orders) and Offline (POS orders). Lazada and Shopee exist here only as the
// digest's whole-period totals, so they stay "full period only".

const PH_MS = 8 * 3600_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** PH calendar day (YYYY-MM-DD) an instant falls on. */
export const phDay = (ms: number) => new Date(ms + PH_MS).toISOString().slice(0, 10);
/** The instant a PH calendar day begins. */
export const phDayStart = (day: string) => Date.parse(`${day}T00:00:00+08:00`);

/** First and last PH day a period touches — the picker's selectable bounds. */
export function periodDays(windowFrom: string, windowTo: string): {min: string; max: string} {
  return {min: phDay(Date.parse(windowFrom)), max: phDay(Date.parse(windowTo) - 1)};
}

export type CustomRange = {from: string; to: string; fromDay: string; toDay: string};

/**
 * Resolve `?from`/`?to` into an instant range [from, to), clamped to the period.
 * Null when either param is missing or malformed, or the range misses the period
 * entirely. Picking the period's first..last day yields exactly its window, so a
 * full-period "custom" range matches the digest's own numbers.
 */
export function resolveCustomRange(windowFrom: string, windowTo: string, from?: string, to?: string): CustomRange | null {
  if (!from || !to || !DAY_RE.test(from) || !DAY_RE.test(to)) return null;
  let [a, b] = from <= to ? [from, to] : [to, from];
  const lo = Math.max(phDayStart(a), Date.parse(windowFrom));
  const hi = Math.min(phDayStart(b) + 86_400_000, Date.parse(windowTo));
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo >= hi) return null;
  a = phDay(lo);
  b = phDay(hi - 1);
  return {from: new Date(lo).toISOString(), to: new Date(hi).toISOString(), fromDay: a, toDay: b};
}

/** True when an ISO instant falls in [from, to). */
export function inRange(iso: string | null | undefined, {from, to}: {from: string; to: string}): boolean {
  const t = Date.parse(String(iso ?? ''));
  return Number.isFinite(t) && t >= Date.parse(from) && t < Date.parse(to);
}

type LineItem = {title: string; quantity: number; unitPrice: number; discount: number};

// Port of the batch's parseLineItems (zoomy-observability src/observability/sales.js)
// so a full-period range reconciles to the digest. Tolerant; never throws.
export function parseLineItems(raw: unknown): LineItem[] {
  let items: unknown;
  try {
    items = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];
  return items
    .filter((it): it is Record<string, unknown> => Boolean(it) && typeof it === 'object')
    .map((it) => {
      const allocations = Array.isArray(it.discount_allocations) ? it.discount_allocations : [];
      const allocated = allocations.reduce((s: number, d: {amount?: unknown}) => s + (Number(d?.amount) || 0), 0);
      return {
        title: String(it.title || it.name || it.product_title || 'Unknown').trim() || 'Unknown',
        quantity: Number(it.quantity ?? it.qty ?? 1) || 0,
        unitPrice: Number(it.price ?? it.unit_price ?? it.unitPrice ?? 0) || 0,
        discount: (Number(it.total_discount) || 0) + allocated,
      };
    })
    .filter((it) => it.quantity > 0);
}

export type RangeOrder = {createdAt: string | null; totalPrice: string | number | null; lineItems?: unknown};
export type RangeMetrics = {
  revenue: number;
  orders: number;
  aov: number;
  units: number;
  adSpend: null;
  roas: null;
  /** Website only: Σ line price × quantity, before discounts (no shipping or tax). Null when an order in range has no readable line items. */
  gross?: number | null;
};

/**
 * Website figures for a range, with the batch's definitions: revenue = Σ totalPrice,
 * AOV = revenue ÷ orders, units = Σ line quantities, top products by net
 * (discount-aware) line revenue. Gross (SALES-GN-01) = Σ line price × quantity,
 * before discounts; unknown (null) when any order in range has no readable lines. Null metrics when nothing falls in range, so a
 * failed CRM read shows "no data" rather than a false ₱0.
 */
export function websiteRangeMetrics(orders: RangeOrder[], range: {from: string; to: string}, limit = 6) {
  let count = 0;
  let revenue = 0;
  let units = 0;
  let gross = 0;
  let grossKnown = true;
  const byTitle = new Map<string, {title: string; units: number; revenue: number}>();
  for (const o of orders) {
    if (!o || !inRange(o.createdAt, range)) continue;
    count += 1;
    revenue += Number(o.totalPrice) || 0;
    const lines = parseLineItems(o.lineItems);
    if (lines.length === 0) grossKnown = false;
    for (const li of lines) {
      units += li.quantity;
      gross += li.quantity * li.unitPrice;
      const cur = byTitle.get(li.title) ?? {title: li.title, units: 0, revenue: 0};
      cur.units += li.quantity;
      cur.revenue += li.quantity * li.unitPrice - li.discount;
      byTitle.set(li.title, cur);
    }
  }
  if (!count) return {metrics: null, topProducts: []};
  const rev = round2(revenue);
  return {
    metrics: {revenue: rev, orders: count, aov: round2(rev / count), units, adSpend: null, roas: null, gross: grossKnown ? round2(gross) : null} as RangeMetrics,
    topProducts: [...byTitle.values()]
      .map((p) => ({...p, revenue: round2(p.revenue)}))
      .sort((x, y) => y.revenue - x.revenue)
      .slice(0, limit),
  };
}

/**
 * Lazada's Gross-to-Net steps for some days (owner 2026-12-10), read live from `/finance/transaction/details/get`. Pesos; the fee groups are
 * negative (money taken out), so gross + sale + shipping + programs = Net. Orders whose finance lines are not posted yet count at their gross
 * (no estimate): `pendingOrders` of them, worth `pendingGross`.
 */
export type LazadaFees = {sale: number; shipping: number; programs: number; pendingOrders: number; pendingGross: number};

/**
 * One PH day of marketplace sales. `revenue` is the Net; `gross` (optional) only where the source tells them apart (Lazada live: order price before
 * vouchers, while `revenue` is the payout). `fees` (Lazada live only, when the finance lines were read) explains the gap. Stored digests
 * carry neither; `fees` rides along the synthetic live digest without being part of the shared DigestDocument contract.
 */
export type DaySales = {day: string; revenue: number; orders: number; units: number; gross?: number; fees?: LazadaFees; /** Lazada live: Σ (price − Zoomy vouchers) = Lazada Seller Center's Revenue. */ scRevenue?: number};

/**
 * Lazada Seller Center's Revenue (order price − Zoomy vouchers) of some days whose Σ gross (order price) is `grossTotal`: each day that
 * carries `scRevenue` takes its Zoomy vouchers (gross − scRevenue) off. Null when no day carries it (stored digests with no voucher split).
 */
export function scRevenueOf(days: readonly Pick<DaySales, 'scRevenue' | 'gross' | 'revenue'>[], grossTotal: number): number | null {
  let any = false;
  let vouchersC = 0;
  for (const d of days) {
    if (d.scRevenue === undefined) continue;
    any = true;
    vouchersC += Math.round((d.gross ?? d.revenue) * 100) - Math.round(d.scRevenue * 100);
  }
  return any ? (Math.round(grossTotal * 100) - vouchersC) / 100 : null;
}

/** Σ the `fees` of the days that carry them, in cents; null when none does (stored digests, or the finance lines could not be read). */
export function sumFees(days: readonly Pick<DaySales, 'fees'>[]): LazadaFees | null {
  const c = {sale: 0, shipping: 0, programs: 0, pendingOrders: 0, pendingGross: 0};
  let any = false;
  for (const {fees: f} of days) {
    if (!f) continue;
    any = true;
    c.sale += Math.round(f.sale * 100);
    c.shipping += Math.round(f.shipping * 100);
    c.programs += Math.round(f.programs * 100);
    c.pendingOrders += f.pendingOrders;
    c.pendingGross += Math.round(f.pendingGross * 100);
  }
  return any ? {sale: c.sale / 100, shipping: c.shipping / 100, programs: c.programs / 100, pendingOrders: c.pendingOrders, pendingGross: c.pendingGross / 100} : null;
}

/**
 * Shopee/Lazada figures for a range, summed from the digest's per-PH-day series
 * (`digest.daily`, stamped by the batch). `undefined` when the period has no series
 * (older rows → still "full period only"); null when no sales fall in the range.
 * Ad spend / ROAS have no daily source, so they stay null.
 */
/**
 * A STORED Lazada digest day in the live shape (owner 2026-12-10, plan T7). Stored rows hold `revenue` = price − voucher (digests since the
 * backend formula change; older ones: price) and, on newer ones, `gross` = list price. Live, Gross is the order price (owner 2026-12-10:
 * the business report figure) and Net the payout, so a stored day becomes Gross = its stored list price (else its revenue), its revenue the
 * Seller Center Revenue behind the ⓘ when the two differ, and Net = its revenue with no fee data. A live day (it carries `scRevenue`) is
 * returned as is.
 */
export function storedLazadaDay(d: DaySales): DaySales {
  if (d.scRevenue !== undefined) return d;
  const split = d.gross !== undefined && d.gross !== d.revenue;
  return {...d, gross: d.gross ?? d.revenue, ...(split ? {scRevenue: d.revenue} : {})};
}

export function dailyRangeMetrics(days: DaySales[] | undefined, range: {fromDay: string; toDay: string}): RangeMetrics | null | undefined {
  if (!days?.length) return undefined;
  let revenue = 0;
  let orders = 0;
  let units = 0;
  for (const d of days) {
    if (d.day < range.fromDay || d.day > range.toDay) continue;
    revenue += d.revenue;
    orders += d.orders;
    units += d.units;
  }
  if (!orders) return null;
  const rev = round2(revenue);
  return {revenue: rev, orders, aov: round2(rev / orders), units, adSpend: null, roas: null};
}
