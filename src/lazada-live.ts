// Lazada sales for any dates, read live from the Lazada Open Platform (`/orders/get`) instead of waiting for the weekly digest.
// Pure: request signing, per-day bucketing and the shape the Sales rollup reads. The I/O lives in lazada-live-data.ts.
// Signing mirrors the backend's zoomy-observability/src/observability/lazada.js (signRequest / buildParams).
// Over orders not canceled, returned or failed, bucketed by the PH day of created_at (owner 2026-12-09, checked against Nov 2026):
// - gross   = Σ price (item price before any voucher; what the weekly digest has always counted),
// - revenue = Σ (price − voucher_seller), the Net: after Zoomy-funded vouchers incl. LazCoins = Lazada Seller Center's "Revenue".
//   Platform vouchers are not taken off: Lazada funds them (the finance API credits the full item price and never charges them back).
import {createHmac} from 'node:crypto';
import {phDay, phDayStart, type DaySales} from './custom-range';
import {addDaysKey, dayKeysBetween} from './chat/range';
import type {RollupDigest} from './period-rollup';

export const LAZADA_PH_GATEWAY = 'https://api.lazada.com.ph/rest';
export const ORDERS_PATH = '/orders/get';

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
export type LazadaOrder = {created_at?: unknown; statuses?: unknown; price?: unknown; voucher_seller?: unknown; items_count?: unknown};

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

/** Per-PH-day gross (Σ price), revenue (Σ price − voucher_seller), orders and units, oldest day first. Only days with counted orders appear. */
export function bucketOrders(orders: readonly LazadaOrder[]): DaySales[] {
  const byDay = new Map<string, {grossCents: number; cents: number; orders: number; units: number}>();
  for (const o of orders) {
    const day = countedDay(o);
    if (!day) continue;
    const d = byDay.get(day) ?? {grossCents: 0, cents: 0, orders: 0, units: 0};
    d.grossCents += Math.round(num(o.price) * 100);
    d.cents += Math.round((num(o.price) - num(o.voucher_seller)) * 100);
    d.orders += 1;
    d.units += num(o.items_count);
    byDay.set(day, d);
  }
  return [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, d]) => ({day, revenue: round2(d.cents / 100), gross: round2(d.grossCents / 100), orders: d.orders, units: d.units}));
}

/** The `/orders/get` window for PH days fromDay..toDay: created_after = fromDay 00:00 +08:00, created_before = the day after toDay. */
export function orderWindow(fromDay: string, toDay: string): {created_after: string; created_before: string} {
  return {created_after: `${fromDay}T00:00:00+08:00`, created_before: `${addDaysKey(toDay, 1)}T00:00:00+08:00`};
}

/**
 * One synthetic digest the Sales rollup reads like any saved daily rows: it covers every day fromDay..toDay (a day with no counted
 * order is a zero) and, created now, it is the newest run, so it wins over stored digests for those days.
 */
export function toLiveDigest(days: readonly DaySales[], fromDay: string, toDay: string, nowIso = new Date().toISOString()): RollupDigest {
  const byDay = new Map(days.map((d) => [d.day, d] as const));
  return {
    source: 'daily_rows',
    window_from: new Date(phDayStart(fromDay)).toISOString(),
    window_to: new Date(phDayStart(addDaysKey(toDay, 1))).toISOString(),
    created_at: nowIso,
    digest: {daily: {lazada: dayKeysBetween(fromDay, toDay).map((day) => byDay.get(day) ?? {day, revenue: 0, gross: 0, orders: 0, units: 0})}},
  };
}
