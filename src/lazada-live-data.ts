import 'server-only';
import {unstable_cache} from 'next/cache';
import {posClient, usingPosMock} from './pos-data';
import {FINANCE_PATH, LAZADA_PH_GATEWAY, ORDERS_PATH, bucketOrders, buildParams, financeWindows, orderWindow, toLiveDigest, usableToken, type LazadaFeeLine, type LazadaOrder, type LazadaTokenRow} from './lazada-live';
import {phDay} from './custom-range';
import type {RollupDigest} from './period-rollup';

/**
 * Lazada sales for PH days fromDay..toDay, read on demand from the Lazada Open Platform (`/orders/get`, plus the order-linked
 * `/finance/transaction/details/get` lines for the Net = payout) and shaped as one synthetic digest that the Sales rollup lets win
 * over the stored digests for those days.
 *
 * SERVER-ONLY. The app key/secret (LAZADA_APP_KEY / LAZADA_APP_SECRET) and the seller access token never reach the browser.
 * The token is READ from `marketplace_tokens` (archive, service role); the backend owns its rotation, so this never refreshes
 * or writes it. Soft by design: env unset, mock mode, a missing or expired token, a 429 or any API error gives null, and the
 * Sales page falls back to the stored digests. Only numeric, status and date fields of an order are read (no buyer fields).
 * The finance lines are softer still: if they fail, the orders are used with Net = price − Zoomy vouchers (Seller Center Revenue) and no fee data (the tooltip says so).
 */
const PAGE = 100;
const MAX_PAGES = 200; // 20,000 orders: a guard against a gateway that ignores offset, far above a year of Zoomy orders
const FINANCE_PAGE = 500; // the finance API's largest page (a limit of 1000 still returns 500, checked 2026-12-10)
const FINANCE_MAX_PAGES = 200; // 100,000 lines per window, the same guard

const appKey = process.env.LAZADA_APP_KEY?.trim();
const appSecret = process.env.LAZADA_APP_SECRET?.trim();

/** True when the Lazada app credentials and the archive Supabase (the token's home) are configured. */
export function lazadaLiveConfigured(): boolean {
  return Boolean(appKey && appSecret) && !usingPosMock();
}

async function readToken(): Promise<string | null> {
  const {data, error} = await posClient().from('marketplace_tokens').select('access_token,obtained_at,expires_in').eq('marketplace', 'lazada').maybeSingle();
  if (error) throw new Error(`marketplace_tokens read failed: ${error.message}`);
  return usableToken(data as LazadaTokenRow | null);
}

/** One signed GET; the `data` of a success. Throws on HTTP or Lazada errors. */
async function callLazada<T>(path: string, accessToken: string, apiParams: Record<string, string | number>): Promise<T | undefined> {
  const params = buildParams(path, {appKey: appKey as string, appSecret: appSecret as string, accessToken}, apiParams);
  // Caching is unstable_cache's job below, so the fetch itself is not cached too.
  const res = await fetch(`${LAZADA_PH_GATEWAY}${path}?${new URLSearchParams(params)}`, {cache: 'no-store', signal: AbortSignal.timeout(15_000)});
  if (!res.ok) throw new Error(`lazada ${path} HTTP ${res.status}`);
  const json = (await res.json()) as {code?: string; message?: string; data?: T};
  // Lazada answers code "0" (or none) on success; anything else is an error (as the backend's callLazada).
  if (json.code && json.code !== '0') throw new Error(`lazada ${path} error ${json.code}: ${json.message ?? ''}`);
  return json.data;
}

async function ordersPage(accessToken: string, apiParams: Record<string, string | number>): Promise<LazadaOrder[]> {
  const data = await callLazada<{orders?: LazadaOrder[]}>(ORDERS_PATH, accessToken, apiParams);
  // Keep only the fields the formula reads, so buyer fields never travel further (the cache included).
  return (data?.orders ?? []).map((o) => ({order_id: o.order_id, created_at: o.created_at, statuses: o.statuses, price: o.price, voucher_seller: o.voucher_seller, items_count: o.items_count}));
}

/** Every finance line posted fromDay..min(today, toDay + 60 d), in windows under the API's 180-day cap, paged until a short page. */
async function fetchFeeLines(accessToken: string, fromDay: string, toDay: string): Promise<LazadaFeeLine[]> {
  const out: LazadaFeeLine[] = [];
  for (const w of financeWindows(fromDay, toDay, phDay(Date.now()))) {
    for (let page = 0; ; page++) {
      if (page >= FINANCE_MAX_PAGES) throw new Error(`lazada ${FINANCE_PATH}: more than ${FINANCE_MAX_PAGES} pages`);
      const data = await callLazada<LazadaFeeLine[] | {data?: LazadaFeeLine[]}>(FINANCE_PATH, accessToken, {...w, offset: page * FINANCE_PAGE, limit: FINANCE_PAGE});
      const rows = Array.isArray(data) ? data : (data?.data ?? []);
      // Only the order link, the fee's name and type and its amount are kept.
      out.push(...rows.map((l) => ({order_no: l.order_no, fee_name: l.fee_name, transaction_type: l.transaction_type, amount: l.amount})));
      if (rows.length < FINANCE_PAGE) break;
    }
  }
  return out;
}

/** Every order created in the window, paged until a short page. Throws on any failure (a partial list is never used). */
async function fetchOrders(accessToken: string, fromDay: string, toDay: string): Promise<LazadaOrder[]> {
  const out: LazadaOrder[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const orders = await ordersPage(accessToken, {...orderWindow(fromDay, toDay), sort_by: 'created_at', sort_direction: 'ASC', offset: page * PAGE, limit: PAGE});
    out.push(...orders);
    if (orders.length < PAGE) return out;
  }
  throw new Error(`lazada ${ORDERS_PATH}: more than ${MAX_PAGES} pages`);
}

// Keyed on (fromDay, toDay) by its arguments. A failure throws, so it is not cached and the next load tries again.
const readCached = unstable_cache(
  async (fromDay: string, toDay: string): Promise<RollupDigest> => {
    const token = await readToken();
    if (!token) throw new Error('no usable Lazada access token in marketplace_tokens (missing or expired)');
    const [orders, feeLines] = await Promise.all([
      fetchOrders(token, fromDay, toDay),
      fetchFeeLines(token, fromDay, toDay).catch((error: unknown) => {
        console.warn(`[lazada-live] no fee data, Net = price − Zoomy vouchers: ${error instanceof Error ? error.message : String(error)}`);
        return undefined;
      }),
    ]);
    return toLiveDigest(bucketOrders(orders, feeLines), fromDay, toDay, undefined, feeLines !== undefined);
  },
  ['lazada-live-orders-v4'], // v2: day rows carry gross (v1.41.0); v3: revenue = payout, day fees; v4: gross = order price, scRevenue
  {revalidate: 600, tags: ['lazada-live']},
);

/** The live Lazada digest for fromDay..toDay (PH days, toDay clamped to today by the caller), or null (not configured or failed). */
export async function getLazadaLive(fromDay: string, toDay: string): Promise<RollupDigest | null> {
  if (!lazadaLiveConfigured() || fromDay > toDay) return null;
  try {
    return await readCached(fromDay, toDay);
  } catch (error) {
    console.warn(`[lazada-live] falling back to the stored digests: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
