import 'server-only';
import {unstable_cache} from 'next/cache';
import {getBoardData} from './goldline-board-data';
import {boardSummary, buildBoard} from './goldline-supply';
import {glTags} from './goldline-ref-data';

// Stock on hand for Overview's tile (Dec 9 first-glance plan, D3: it replaces Gross sales, which moved
// almost exactly with Net). The same figure as Inventory's value line, from the same board, cached
// five minutes and dropped by anything that changes stock, prices or counts, so Overview stays fast.

export type StockOnHand = {value: number; runningLow: number; lowCount: number; sendToday: number; unpriced: number};

export async function stockOnHand(companyId: string, scope: string[] | null): Promise<StockOnHand> {
  return unstable_cache(
    async (): Promise<StockOnHand> => {
      const b = await getBoardData(companyId, scope);
      const rows = buildBoard({stores: b.stores, catalog: b.catalog, warehouse: b.warehouse, config: b.config, shipments: b.shipments, currentMonth: b.currentMonth, today: b.today, store: null});
      const s = boardSummary(rows, b.today);
      const live = rows.filter((r) => !r.hidden);
      return {value: s.stockValue, runningLow: live.filter((r) => r.status === 'reorder').reduce((a, r) => a + r.stockValue, 0), lowCount: s.reorder, sendToday: s.shipNow, unpriced: s.unpriced};
    },
    ['gl-stock-on-hand', 'v3', companyId, scope ? [...scope].sort().join(',') : 'all'],
    // Not the stock tag: a Restock decision doesn't change the board, and every approve would rebuild it.
    // Shipments (Inventory's Send, purchase orders) drop it through the supply tag or the 5-minute expiry.
    {tags: [glTags.catalog(companyId), glTags.supply(companyId), glTags.uploads(companyId)], revalidate: 300},
  )();
}
