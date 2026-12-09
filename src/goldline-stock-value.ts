import 'server-only';
import {unstable_cache} from 'next/cache';
import {getBoardData} from './goldline-board-data';
import {boardSummary, buildBoard} from './goldline-supply';
import {glTags} from './goldline-ref-data';

// Stock on hand for Overview's tile (Dec 9 first-glance plan, D3: it replaces Gross sales, which moved
// almost exactly with Net). The same figure as Inventory's value line, from the same board, cached
// five minutes and dropped by anything that changes stock, prices or counts, so Overview stays fast.

export type StockOnHand = {value: number; runningLow: number; lowCount: number; unpriced: number};

export async function stockOnHand(companyId: string, scope: string[] | null): Promise<StockOnHand> {
  return unstable_cache(
    async (): Promise<StockOnHand> => {
      const b = await getBoardData(companyId, scope);
      const rows = buildBoard({stores: b.stores, catalog: b.catalog, warehouse: b.warehouse, config: b.config, shipments: b.shipments, currentMonth: b.currentMonth, today: b.today, store: null});
      const s = boardSummary(rows, b.today);
      const live = rows.filter((r) => !r.hidden);
      return {value: s.stockValue, runningLow: live.filter((r) => r.status === 'reorder').reduce((a, r) => a + r.stockValue, 0), lowCount: s.reorder, unpriced: s.unpriced};
    },
    ['gl-stock-on-hand', 'v2', companyId, scope ? [...scope].sort().join(',') : 'all'],
    {tags: [glTags.catalog(companyId), glTags.supply(companyId), glTags.uploads(companyId), glTags.stock(companyId)], revalidate: 300},
  )();
}
