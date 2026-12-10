import 'server-only';
import {unstable_cache} from 'next/cache';
import type {SupabaseClient} from '@supabase/supabase-js';
import {posClient, usingPosMock} from './pos-data';
import {fetchAllRows} from './pos-fetch-paginate';
import type {OrdersDayRow} from './daily-sales-digests';

/**
 * `marketplace_orders_daily` (supabase/shopee_orders.sql): Shopee's Gross/Net per PH day from the My Orders files (newest accepted import per
 * day), totals only, no buyer data. Read with the service role, server-side only. Soft by design: mock mode, the SQL not applied yet or a failed
 * read gives no rows, and Shopee keeps its Business Insights figure (Gross = that figure, Net = Gross).
 */
const COLUMNS = 'day,orders,units,gross,vouchers,service_fee,shipping,net,pending_fee_orders';

export async function readOrdersDays(supabase: SupabaseClient): Promise<OrdersDayRow[]> {
  const rows = await fetchAllRows('marketplace_orders_daily', (from, to) => supabase.from('marketplace_orders_daily').select(COLUMNS).order('day', {ascending: true}).range(from, to));
  return (rows as Record<string, unknown>[]).map((r) => ({
    day: String(r.day), orders: Number(r.orders), units: Number(r.units), gross: Number(r.gross), vouchers: Number(r.vouchers), service_fee: Number(r.service_fee),
    shipping: Number(r.shipping), net: Number(r.net), pending_fee_orders: Number(r.pending_fee_orders),
  }));
}

const readCached = unstable_cache(
  async (): Promise<OrdersDayRow[]> => {
    try {
      return await readOrdersDays(posClient());
    } catch (error) {
      console.warn(`marketplace_orders_daily read failed: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  },
  ['shopee-orders-daily'],
  {revalidate: 300, tags: ['digest-archive']}, // a finished Sync revalidates this tag (src/shopee-sync/server.ts)
);

export const getShopeeOrdersDaily = (): Promise<OrdersDayRow[]> => (usingPosMock() ? Promise.resolve([]) : readCached());
