import 'server-only';
import {unstable_cache} from 'next/cache';
import {posClient, usingPosMock} from './pos-data';
import {LAZADA_PH_GATEWAY, ORDERS_PATH, bucketOrders, buildParams, orderWindow, toLiveDigest, usableToken, type LazadaOrder, type LazadaTokenRow} from './lazada-live';
import type {RollupDigest} from './period-rollup';

/**
 * Lazada sales for PH days fromDay..toDay, read on demand from the Lazada Open Platform (`/orders/get`) and shaped as one
 * synthetic digest that the Sales rollup lets win over the stored digests for those days.
 *
 * SERVER-ONLY. The app key/secret (LAZADA_APP_KEY / LAZADA_APP_SECRET) and the seller access token never reach the browser.
 * The token is READ from `marketplace_tokens` (archive, service role); the backend owns its rotation, so this never refreshes
 * or writes it. Soft by design: env unset, mock mode, a missing or expired token, a 429 or any API error gives null, and the
 * Sales page falls back to the stored digests. Only numeric, status and date fields of an order are read (no buyer fields).
 */
const PAGE = 100;
const MAX_PAGES = 200; // 20,000 orders: a guard against a gateway that ignores offset, far above a year of Zoomy orders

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

async function ordersPage(accessToken: string, apiParams: Record<string, string | number>): Promise<LazadaOrder[]> {
  const params = buildParams(ORDERS_PATH, {appKey: appKey as string, appSecret: appSecret as string, accessToken}, apiParams);
  // Caching is unstable_cache's job below, so the fetch itself is not cached too.
  const res = await fetch(`${LAZADA_PH_GATEWAY}${ORDERS_PATH}?${new URLSearchParams(params)}`, {cache: 'no-store', signal: AbortSignal.timeout(15_000)});
  if (!res.ok) throw new Error(`lazada ${ORDERS_PATH} HTTP ${res.status}`);
  const json = (await res.json()) as {code?: string; message?: string; data?: {orders?: LazadaOrder[]}};
  // Lazada answers code "0" (or none) on success; anything else is an error (as the backend's callLazada).
  if (json.code && json.code !== '0') throw new Error(`lazada ${ORDERS_PATH} error ${json.code}: ${json.message ?? ''}`);
  // Keep only the fields the formula reads, so buyer fields never travel further (the cache included).
  return (json.data?.orders ?? []).map((o) => ({created_at: o.created_at, statuses: o.statuses, price: o.price, voucher_seller: o.voucher_seller, items_count: o.items_count}));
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
    return toLiveDigest(bucketOrders(await fetchOrders(token, fromDay, toDay)), fromDay, toDay);
  },
  ['lazada-live-orders-v2'], // v2: day rows carry gross (v1.41.0)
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
