import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {salesUnits} from './goldline-sales-units';
import {getGlCatalog, getGlStores} from './goldline-ref-data';
import {addDays} from './goldline-movement';
import {forecastMonths} from './goldline-forecast-data';
import {addMonths, countCycles, countedSoldByMonth, monthCycleMath, type CycleMath, type ItemCount, type ProductInfo, type SalesRow, type StoreInput} from './goldline-product';

export type {ProductInfo};

// Server-only reads behind the Goldline product page: ONE item's counts across the
// caller's stores for the last ~15 months (enough for "vs last year" on the forecast
// months), plus its sales-report units when the item's POS SKU is linked. Company
// scoped on every query (the service-role key bypasses RLS; company_id is the fence),
// and narrowed to a store-scoped role's stores.

const HISTORY_DAYS = 470; // 3 real + 3 forecast months, plus the same months a year back

const db = nichidoDb;

export type ProductData = {item: ProductInfo; stores: StoreInput[]; loadedMonths: string[]};

/** Whole-month sales rows only: the same rule as Reconcile and the forecast (forecast_history). */
const wholeMonth = (r: {period_start: string; period_end: string}) => {
  if (r.period_start.slice(8, 10) !== '01' || r.period_start.slice(0, 7) !== r.period_end.slice(0, 7)) return false;
  const [y, m] = r.period_start.slice(0, 7).split('-').map(Number);
  return Number(r.period_end.slice(8, 10)) === new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** The last `n` months (YYYY-MM) whose whole Watsons file is in, from the cached month index. */
async function loadedSalesMonths(companyId: string, today: Date, n = 15): Promise<string[]> {
  const now = today.toISOString().slice(0, 7);
  const months = Array.from({length: n}, (_, i) => `${addMonths(now, -i)}-01`);
  const rows = await forecastMonths(companyId, months);
  return rows.filter((r) => r.loaded).map((r) => String(r.month).slice(0, 7));
}

export async function getProductData(companyId: string, itemCode: string, storeScope?: string[] | null, today = new Date()): Promise<ProductData | null> {
  if (!nichidoConfigured()) return null;
  const supa = db();
  const since = addDays(today.toISOString().slice(0, 10), -HISTORY_DAYS);
  const scope = storeScope ? new Set(storeScope) : null;

  const [catalog, storesRows, counts, snaps] = await Promise.all([
    getGlCatalog(companyId),
    getGlStores(companyId),
    fetchAllRows('inventory', (from, to) => {
      let q = supa
        .from('inventory') // pagination-ok: paged by fetchAllRows (.range below)
        .select('store_code,item_code,period_start,period_end,stockroom,drawer,selling_area,delivery,ending_on_hand')
        .eq('company_id', companyId)
        .eq('item_code', itemCode)
        .gte('period_end', since);
      if (storeScope) q = q.in('store_code', storeScope);
      return q.order('id').range(from, to);
    }) as unknown as Promise<Array<ItemCount & {store_code: string}>>,
    // Each store's latest count of any item — to tell "not on the latest count" from current.
    fetchAllRows('inventory_snapshots', (from, to) => {
      let q = supa
        .from('inventory_snapshots') // pagination-ok: paged by fetchAllRows (.range below)
        .select('store_code,period_end')
        .eq('company_id', companyId)
        .gte('period_end', since);
      if (storeScope) q = q.in('store_code', storeScope);
      return q.order('period_end', {ascending: false}).order('store_code').range(from, to);
    }) as unknown as Promise<Array<{store_code: string; period_end: string}>>,
  ]);
  const p = catalog.find((x) => x.item_code === itemCode) ?? null;
  if (!p && !counts.length) return null; // not this company's item

  const sku = p?.sku_code?.trim() || null;
  const [salesAll, loadedMonths] = await Promise.all([
    sku ? salesUnits(companyId, {fromEnd: since, skus: [sku], stores: storeScope}) : Promise.resolve([]),
    loadedSalesMonths(companyId, today),
  ]);
  const sales = salesAll.filter(wholeMonth);

  const countsBy = new Map<string, ItemCount[]>();
  for (const r of counts) {
    if (scope && !scope.has(r.store_code)) continue;
    const list = countsBy.get(r.store_code);
    if (list) list.push(r);
    else countsBy.set(r.store_code, [r]);
  }
  const salesBy = new Map<string, SalesRow[]>();
  for (const r of sales) {
    if (scope && !scope.has(r.store_code)) continue;
    salesBy.set(r.store_code, [...(salesBy.get(r.store_code) ?? []), {period_start: r.period_start, period_end: r.period_end, units: Number(r.units) || 0}]);
  }
  const nameOf = new Map(storesRows.map((s) => [s.store_code, s.name]));
  const storeLatest = new Map<string, string>();
  for (const s of snaps) if (!storeLatest.has(s.store_code) || s.period_end > (storeLatest.get(s.store_code) as string)) storeLatest.set(s.store_code, s.period_end);
  const codes = [...countsBy.keys()].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));

  return {
    item: {
      itemCode,
      name: p?.variant?.trim() || itemCode,
      productLine: p?.product_line ?? null,
      price: p?.unit_price == null ? null : Number(p.unit_price),
      bestseller: Boolean(p?.is_bestseller),
      skuLinked: Boolean(sku),
      skuCode: sku,
    },
    stores: codes.map((storeCode) => ({
      storeCode,
      storeName: nameOf.get(storeCode) ?? null,
      counts: countsBy.get(storeCode) ?? [],
      sales: sku ? (salesBy.get(storeCode) ?? []) : null,
      storeLatestEnd: storeLatest.get(storeCode) ?? null,
    })),
    loadedMonths,
  };
}

/** Reconcile's hover (Dec 9): what the counts say for one product at one store in a month,
 *  with the stretches behind it. Reads that store's counts from two months before the month
 *  to one after (the next count shows a delivery that wasn't shelved yet). */
export type CountMath = {counted: number | null; math: CycleMath[]};

export async function getCountMath(companyId: string, store: string, itemCode: string, month: string): Promise<CountMath> {
  const from = `${addMonths(month, -2)}-01`;
  const to = `${addMonths(month, 2)}-01`;
  const {data, error} = await db()
    .from('inventory') // pagination-ok: one item at one store over ~4 months (a handful of rows)
    .select('item_code,period_start,period_end,stockroom,drawer,selling_area,delivery,ending_on_hand')
    .eq('company_id', companyId)
    .eq('store_code', store)
    .eq('item_code', itemCode)
    .gte('period_end', from)
    .lt('period_end', to)
    .order('period_end')
    .limit(200);
  if (error) throw new Error(`count math failed: ${error.message}`);
  const counts = (data ?? []) as ItemCount[];
  return {counted: countedSoldByMonth(counts).get(month) ?? null, math: monthCycleMath(countCycles(counts), month)};
}
