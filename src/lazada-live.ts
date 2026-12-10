// Lazada sales for any dates, read live from the Lazada Open Platform (`/orders/get`) instead of waiting for the weekly digest.
// Pure: request signing, per-day bucketing and the shape the Sales rollup reads. The I/O lives in lazada-live-data.ts.
// Signing mirrors the backend's zoomy-observability/src/observability/lazada.js (signRequest / buildParams).
// Over orders not canceled, returned or failed, bucketed by the PH day of created_at (owner 2026-12-10, checked against Nov 2026):
// - gross   = Σ price: the order price before vouchers, the figure Lazada's business report uses (owner 2026-12-10).
// - scRevenue = Σ (price − voucher_seller): after Zoomy-funded vouchers incl. LazCoins = Lazada Seller Center's "Revenue" (ⓘ only).
//   Platform vouchers are not taken off: Lazada funds them (the finance API credits the full item price and never charges them back).
// - revenue = the Net, the payout: Σ `amount` of every `/finance/transaction/details/get` line whose order_no is a counted order. On real
//   Nov 2026 data the voucher lines (Item Price Credit + Promotional Charges Vouchers + LazCoins Discount) equal the gross for 111/111
//   orders, so Net − Gross is exactly the fee lines. An order with no line posted yet counts at its gross and is flagged pending (no
//   estimate). Lines with no order_no (Withholding Tax) stay out of Net; Sponsored Affiliates and Buyer Review Incentive carry an
//   order_no (Nov 2026: 25 orders, −₱2,059.31) so they count, as sale fees.
import {createHmac} from 'node:crypto';
import {phDay, phDayStart, type DaySales} from './custom-range';
import {addDaysKey, dayKeysBetween} from './chat/range';
import type {RollupDigest} from './period-rollup';

export const LAZADA_PH_GATEWAY = 'https://api.lazada.com.ph/rest';
export const ORDERS_PATH = '/orders/get';
export const FINANCE_PATH = '/finance/transaction/details/get';

type Params = Record<string, string | number | undefined | null>;

/** Lazada TOP signature: apiPath + each sorted key immediately followed by its value, HMAC-SHA256 with the app secret, upper hex. */
export function signRequest(apiPath: string, params: Params, appSecret: string): string {
  const keys = Object.keys(params)
    .filter((k) => k !== 'sign' && params[k] !== undefined && params[k] !== null)
    .sort();
  const base = apiPath + keys.map((k) => `${k}${params[k]}`).join('');
  return createHmac('sha256', appSecret).update(base, 'utf8').digest('hex').toUpperCase();
}

/** System params (app_key, sign_method, timestamp in ms, access_token) + the API params, signed. */
export function buildParams(apiPath: string, creds: {appKey: string; appSecret: string; accessToken: string; timestamp?: string}, apiParams: Params = {}): Record<string, string> {
  const params: Params = {app_key: creds.appKey, sign_method: 'sha256', timestamp: creds.timestamp ?? String(Date.now()), ...apiParams, access_token: creds.accessToken};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) out[k] = String(v);
  out.sign = signRequest(apiPath, out, creds.appSecret);
  return out;
}

/** The `marketplace_tokens` row fields the dashboard reads (never writes: the backend owns rotation). */
export type LazadaTokenRow = {access_token: string | null; obtained_at: number | string | null; expires_in: number | string | null};

/** The access token when it is present and not expired (obtained_at ms + expires_in s), else null. */
export function usableToken(row: LazadaTokenRow | null | undefined, now = Date.now()): string | null {
  if (!row?.access_token) return null;
  const expiresAt = Number(row.obtained_at) + Number(row.expires_in) * 1000;
  return Number.isFinite(expiresAt) && expiresAt > now ? row.access_token : null;
}

/** Only the numeric, status and date fields of an order are read; buyer fields are never touched. */
export type LazadaOrder = {order_id?: unknown; created_at?: unknown; statuses?: unknown; price?: unknown; voucher_seller?: unknown; items_count?: unknown};

/** The fields of a finance line that are read (amount is a string like "-36.00"); everything else, buyer fields included, is dropped. */
export type LazadaFeeLine = {order_no?: unknown; fee_name?: unknown; transaction_type?: unknown; amount?: unknown};

/**
 * Where a finance line goes in the Gross-to-Net steps. `credit`: the lines that make up the gross (Item Price Credit, and Zoomy's vouchers
 * and LazCoins taken back off it), not fees. `shipping`: Orders-Logistics (shipping Zoomy pays). `programs`: Free Shipping Max,
 * LazCoins Discount Promotion Fee, Product 360 Boost and its rebate. `sale`: everything else (Commission, Payment Fee, SPA, Order
 * Processing Fee, the order-linked Sponsored Affiliates and Buyer Review Incentive, and any line Lazada adds later, so nothing is lost).
 */
export type FeeGroup = 'credit' | 'sale' | 'shipping' | 'programs';
const CREDIT = new Set(['item price credit', 'promotional charges vouchers', 'lazcoins discount']);
export function feeGroup(line: Pick<LazadaFeeLine, 'fee_name' | 'transaction_type'>): FeeGroup {
  const name = String(line.fee_name ?? '').trim().toLowerCase();
  const type = String(line.transaction_type ?? '').trim().toLowerCase();
  if (CREDIT.has(name)) return 'credit';
  if (type.startsWith('orders-logistics')) return 'shipping';
  if (/free shipping max|lazcoins discount promotion|360 boost/.test(name)) return 'programs';
  return 'sale';
}

const EXCLUDED = new Set(['canceled', 'returned', 'failed']);
const num = (v: unknown): number => {
  const n = Number(typeof v === 'string' ? v.replace(/,/g, '') : v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** "2026-11-05 19:28:00 +0800" (Lazada's format) or any ISO string → epoch ms, or null. */
export function parseLazadaTime(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})?$/);
  const iso = m ? `${m[1]}T${m[2]}${m[3] ? (m[3] === 'Z' ? 'Z' : `${m[3].slice(0, 3)}:${m[3].slice(-2)}`) : '+08:00'}` : v;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/** An order's PH day, or null when the order is excluded (canceled, returned, failed) or has no readable created_at. */
function countedDay(o: LazadaOrder): string | null {
  const statuses = Array.isArray(o.statuses) ? o.statuses.map((s) => String(s).toLowerCase()) : [];
  if (statuses.some((s) => EXCLUDED.has(s))) return null;
  const ms = parseLazadaTime(o.created_at);
  return ms === null ? null : phDay(ms);
}

type OrderFinance = {net: number; shipping: number; programs: number}; // cents

/**
 * Σ the finance lines per order (cents); lines with no order_no are left out. No de-duplication: transaction_number is shared by many
 * lines (2,473 Nov 2026 lines, far fewer distinct numbers) and two identical lines are legitimate (one per order item).
 */
function financeByOrder(lines: readonly LazadaFeeLine[]): Map<string, OrderFinance> {
  const out = new Map<string, OrderFinance>();
  for (const l of lines) {
    const no = String(l.order_no ?? '').trim();
    if (!no) continue;
    const cents = Math.round(num(l.amount) * 100);
    const f = out.get(no) ?? {net: 0, shipping: 0, programs: 0};
    f.net += cents;
    const group = feeGroup(l);
    if (group === 'shipping') f.shipping += cents;
    else if (group === 'programs') f.programs += cents;
    out.set(no, f);
  }
  return out;
}

/**
 * Per-PH-day gross (Σ order price, before vouchers: the figure Lazada's business report uses, owner 2026-12-10), scRevenue (Σ price −
 * voucher_seller = Lazada Seller Center's Revenue), revenue (the Net), orders and units, oldest day first. Only days with counted orders appear.
 * Without `feeLines` (not read) Net = scRevenue and no day has `fees`. With them, each counted order's Net is Σ its lines, its sale fees are
 * Net − scRevenue − shipping − programs (so scRevenue + the three groups = Net exactly, a voucher credit that differs included), and an
 * order with no line yet counts at its scRevenue as pending.
 */
export function bucketOrders(orders: readonly LazadaOrder[], feeLines?: readonly LazadaFeeLine[]): DaySales[] {
  const finance = feeLines ? financeByOrder(feeLines) : null;
  type Acc = {scCents: number; grossCents: number; cents: number; orders: number; units: number; sale: number; shipping: number; programs: number; pendingOrders: number; pendingGross: number};
  const byDay = new Map<string, Acc>();
  for (const o of orders) {
    const day = countedDay(o);
    if (!day) continue;
    const d = byDay.get(day) ?? {scCents: 0, grossCents: 0, cents: 0, orders: 0, units: 0, sale: 0, shipping: 0, programs: 0, pendingOrders: 0, pendingGross: 0};
    const sc = Math.round((num(o.price) - num(o.voucher_seller)) * 100); // Seller Center Revenue
    const f = finance?.get(String(o.order_id ?? '').trim());
    if (f) {
      d.cents += f.net;
      d.shipping += f.shipping;
      d.programs += f.programs;
      d.sale += f.net - sc - f.shipping - f.programs;
    } else {
      d.cents += sc;
      if (finance) {
        d.pendingOrders += 1;
        d.pendingGross += sc;
      }
    }
    d.scCents += sc;
    d.grossCents += Math.round(num(o.price) * 100);
    d.orders += 1;
    d.units += num(o.items_count);
    byDay.set(day, d);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, d]) => {
      const row: DaySales = {day, revenue: round2(d.cents / 100), gross: round2(d.grossCents / 100), scRevenue: round2(d.scCents / 100), orders: d.orders, units: d.units};
      if (finance) row.fees = {sale: d.sale / 100, shipping: d.shipping / 100, programs: d.programs / 100, pendingOrders: d.pendingOrders, pendingGross: d.pendingGross / 100};
      return row;
    });
}

/** The `/orders/get` window for PH days fromDay..toDay: created_after = fromDay 00:00 +08:00, created_before = the day after toDay. */
export function orderWindow(fromDay: string, toDay: string): {created_after: string; created_before: string} {
  return {created_after: `${fromDay}T00:00:00+08:00`, created_before: `${addDaysKey(toDay, 1)}T00:00:00+08:00`};
}

/** Finance lines post days to weeks after the order (delivery, then settlement): read this many days past the last order day. */
export const FINANCE_TAIL_DAYS = 60;
/** The finance API refuses end_time − start_time of 180 days or more (error 1000012, checked 2026-12-10); chunks stay well under. */
const FINANCE_CHUNK_DAYS = 170;

/** `/finance/transaction/details/get` windows (YYYY-MM-DD, both ends inclusive) for orders of fromDay..toDay: fromDay to min(today, toDay + 60 d). */
export function financeWindows(fromDay: string, toDay: string, today: string): {start_time: string; end_time: string}[] {
  const tail = addDaysKey(toDay, FINANCE_TAIL_DAYS);
  const last = tail < today ? tail : today;
  const out: {start_time: string; end_time: string}[] = [];
  for (let start = fromDay; start <= last; ) {
    const end = addDaysKey(start, FINANCE_CHUNK_DAYS - 1);
    const clipped = end < last ? end : last;
    out.push({start_time: start, end_time: clipped});
    start = addDaysKey(clipped, 1);
  }
  return out;
}

/**
 * One synthetic digest the Sales rollup reads like any saved daily rows: it covers every day fromDay..toDay (a day with no counted
 * order is a zero) and, created now, it is the newest run, so it wins over stored digests for those days.
 */
export function toLiveDigest(days: readonly DaySales[], fromDay: string, toDay: string, nowIso = new Date().toISOString(), withFees = days.some((d) => d.fees)): RollupDigest {
  const byDay = new Map(days.map((d) => [d.day, d] as const));
  // When the finance lines were read, a day with no order has zero fees (not "no fee data").
  const zero = (day: string): DaySales => ({day, revenue: 0, gross: 0, scRevenue: 0, orders: 0, units: 0, ...(withFees ? {fees: {sale: 0, shipping: 0, programs: 0, pendingOrders: 0, pendingGross: 0}} : {})});
  return {
    source: 'daily_rows',
    window_from: new Date(phDayStart(fromDay)).toISOString(),
    window_to: new Date(phDayStart(addDaysKey(toDay, 1))).toISOString(),
    created_at: nowIso,
    digest: {daily: {lazada: dayKeysBetween(fromDay, toDay).map((day) => byDay.get(day) ?? zero(day))}},
  };
}
