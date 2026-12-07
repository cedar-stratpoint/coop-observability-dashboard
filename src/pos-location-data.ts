import 'server-only';
import {cache} from 'react';
import {unstable_cache} from 'next/cache';
import {posClient, usingPosMock} from './pos-data';
import {POS_TAGS, POS_CACHE_REVALIDATE} from './pos-cache';
import {fetchAllRows} from './pos-fetch-paginate';
import {OFFICE, eventIdOfPool} from './pos-event-stock';

// SERVER-ONLY. Per-location on-hand from the pos_inventory_by_location view, so
// the inventory surfaces can show where a product's stock physically sits and the
// move / add / edit stock dialogs can guardrail against over-moving. React-cached
// and tagged with the catalog so a stock write revalidates it alongside pos_inventory.
//
// Since per-event stock (Dec 6) every event has its own pool (location code
// event-<event_id>). `event` is the total of all of them, which is what drives
// status and the forecast (D11); `pools` keeps each one for the per-event views.

export interface LocationStockRow {
  product_id: string;
  office: number;
  event: number; // all event pools together
  pools: Record<string, number>; // location code -> units, Office included
}

export const getLocationStock = cache((): Promise<LocationStockRow[]> =>
  usingPosMock() ? Promise.resolve([]) : locationStockCached(),
);

const locationStockCached = unstable_cache(async (): Promise<LocationStockRow[]> => {
  // pos_inventory_by_location is a VIEW grouped by (product_id, location); page by
  // that composite unique key via fetchAllRows so a bare .select() can't be capped
  // at db.max_rows (1000) and drop a location's on-hand.
  const data = await fetchAllRows('pos_inventory_by_location', (from, to) =>
    posClient()
      .from('pos_inventory_by_location')
      .select('product_id,location,stock')
      .order('product_id', {ascending: true})
      .order('location', {ascending: true})
      .range(from, to));
  return foldLocationRows(data.map((r) => ({product_id: String(r.product_id), location: String(r.location), stock: Number(r.stock ?? 0)})));
}, ['pos-location-stock-v2'], {tags: [POS_TAGS.catalog], revalidate: POS_CACHE_REVALIDATE});

/** One row per product: Office, the all-events total, and every pool. Pure. */
export function foldLocationRows(rows: {product_id: string; location: string; stock: number}[]): LocationStockRow[] {
  const byId = new Map<string, LocationStockRow>();
  for (const r of rows) {
    const cur = byId.get(r.product_id) ?? {product_id: r.product_id, office: 0, event: 0, pools: {}};
    cur.pools[r.location] = (cur.pools[r.location] ?? 0) + r.stock;
    if (r.location === OFFICE) cur.office += r.stock;
    else if (eventIdOfPool(r.location) || r.location === 'event') cur.event += r.stock; // 'event' = pre-migration shared pool
    byId.set(r.product_id, cur);
  }
  return [...byId.values()];
}
