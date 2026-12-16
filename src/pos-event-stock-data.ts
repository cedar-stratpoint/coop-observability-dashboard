import 'server-only';
import {cache} from 'react';
import {posClient, usingPosMock, getPosProducts} from './pos-data';
import {getPosEvents} from './pos-sales';
import {getLocationStock} from './pos-location-data';
import {fetchAllRows} from './pos-fetch-paginate';
import {manilaDayKey} from './pos-sales-compute';
import {AUTO_MOVER, eventPoolCode, listStockPlaces, poolFlow, poolState, type PoolFlow, type PoolState, type StockPlace} from './pos-event-stock';

// SERVER-ONLY. The places stock can be in (Office + the listed event pools, D7)
// for the Inventory filter, header and stock dialogs, and one event's pool for its
// event page (what was sent, sold or sampled, moved away, and what is left).

/** Office and the listed event pools, each with its unit total. */
export const getStockPlaces = cache(async (): Promise<StockPlace[]> => {
  const [events, locations] = await Promise.all([
    getPosEvents().catch(() => []),
    getLocationStock().catch(() => []),
  ]);
  const units = new Map<string, number>();
  for (const l of locations) for (const [code, n] of Object.entries(l.pools)) units.set(code, (units.get(code) ?? 0) + n);
  return listStockPlaces(events, units, manilaDayKey(new Date().toISOString()));
});

export interface EventPoolStock {
  code: string;
  state: PoolState;
  left: number; // all products together (may be negative)
  flow: PoolFlow;
  products: {product_id: string; name: string; units: number}[]; // non-zero only, most first, shorts last
  shortProducts: number;
  keepStock: boolean; // "Keep at event": the 6:00 AM automatic return skips it
  /** The latest 6:00 AM automatic return from this event (Dec 15), or null. */
  lastAutoReturn: {at: string; units: number; products: number} | null;
}

/** One event's pool. Null in demo mode or when the read fails (the page just hides the card). */
export async function getEventPoolStock(eventId: string): Promise<EventPoolStock | null> {
  if (usingPosMock()) return null;
  try {
    const code = eventPoolCode(eventId);
    const [events, locations, products, movements] = await Promise.all([
      getPosEvents(),
      getLocationStock(),
      getPosProducts(),
      fetchAllRows('pos_stock_movements', (from, to) =>
        posClient().from('pos_stock_movements').select('id,reason,delta,created_by,created_at,transfer_id,product_id').eq('location', code).order('id', {ascending: true}).range(from, to)),
    ]);
    const event = events.find((e) => e.event_id === eventId);
    if (!event) return null;
    const names = new Map(products.map((p) => [p.product_id, p.name]));
    const rows = locations
      .map((l) => ({product_id: l.product_id, name: names.get(l.product_id) ?? l.product_id, units: l.pools[code] ?? 0}))
      .filter((r) => r.units !== 0)
      .sort((a, b) => (a.units < 0 ? 1 : 0) - (b.units < 0 ? 1 : 0) || b.units - a.units || a.name.localeCompare(b.name));
    return {
      code,
      state: poolState(event, manilaDayKey(new Date().toISOString())),
      left: rows.reduce((n, r) => n + r.units, 0),
      flow: poolFlow(movements.map((m) => ({reason: String(m.reason), delta: Number(m.delta ?? 0)}))),
      products: rows,
      shortProducts: rows.filter((r) => r.units < 0).length,
      keepStock: event.keep_stock === true,
      lastAutoReturn: lastAutoReturn(movements),
    };
  } catch {
    return null;
  }
}

/** The newest automatic return out of a pool: the transfer-out rows "Coop (automatic)" wrote in its latest run. */
function lastAutoReturn(rows: Record<string, unknown>[]): EventPoolStock['lastAutoReturn'] {
  const auto = rows.filter((m) => m.reason === 'transfer-out' && m.created_by === AUTO_MOVER);
  if (auto.length === 0) return null;
  const latest = auto.reduce((a, b) => (String(b.created_at) > String(a.created_at) ? b : a));
  const day = String(latest.created_at).slice(0, 10);
  const run = auto.filter((m) => String(m.created_at).slice(0, 10) === day);
  return {
    at: String(latest.created_at),
    units: run.reduce((n, m) => n - Number(m.delta ?? 0), 0),
    products: new Set(run.map((m) => String(m.product_id))).size,
  };
}
