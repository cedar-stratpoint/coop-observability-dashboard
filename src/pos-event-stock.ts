// Per-event stock pools (pure, unit-tested). Since the per_event_stock migration
// (zoomy-pos/supabase/per_event_stock_2026-12-06.sql) every event has its own
// stock location, code `event-<event_id>`, and "Event" in Inventory is the total
// of all of them. Office is the back room and also sells on days with no event.
//
// Decisions this encodes (owner, Nov 12 and Dec 5 to 6):
//  - D7: the places listed in filters and pickers are Office, running and
//    upcoming events, and ended events that still hold stock (ended at zero drop off).
//  - D9: an event has ended once it is closed or its end date is before today (Manila).
//  - D10: a negative pool is "short N"; it is fixed with Edit stock, never returned.

import type {PosEvent} from './pos-sales-types';

export const OFFICE = 'office';
const POOL_PREFIX = 'event-';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The stock location code of an event's pool. */
export const eventPoolCode = (eventId: string): string => `${POOL_PREFIX}${eventId}`;

/** The event id of a pool code, or null when the code is not an event pool. */
export function eventIdOfPool(code: string | null | undefined): string | null {
  if (!code || !code.startsWith(POOL_PREFIX)) return null;
  const id = code.slice(POOL_PREFIX.length);
  return UUID.test(id) ? id : null;
}

/** A location code the dashboard may send to the stock RPCs: Office or an event pool. */
export const isStockPlaceCode = (code: unknown): code is string =>
  typeof code === 'string' && (code === OFFICE || eventIdOfPool(code) !== null);

export type PoolState = 'running' | 'upcoming' | 'ended';

/** Where an event stands for stock purposes (D9: closed or past its end date = ended). */
export function poolState(event: Pick<PosEvent, 'starts_on' | 'ends_on' | 'status'>, todayKey: string): PoolState {
  if ((event.status ?? '').toLowerCase() === 'closed') return 'ended';
  const start = event.starts_on ?? event.ends_on;
  const end = event.ends_on ?? event.starts_on;
  if (end && end < todayKey) return 'ended';
  if (start && start > todayKey) return 'upcoming';
  return 'running';
}

export interface StockPlace {
  code: string; // 'office' | 'event-<id>'
  kind: 'office' | 'event';
  eventId: string | null;
  label: string; // "Office", or the event name (with its start date when two share a name)
  state: PoolState | null; // null for Office
  detail: string; // one short line: "Back room", "Running · Dec 6 to Dec 7", "Ended Dec 6"
  units: number; // all products, may be negative when a pool is short
  startsOn: string | null;
  endsOn: string | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 6" from YYYY-MM-DD (no timezone shift: the key is already a Manila day). */
export function shortDay(key: string | null | undefined): string {
  if (!key) return '';
  const [, m, d] = key.split('-').map(Number);
  return m && d ? `${MONTHS[m - 1]} ${d}` : key;
}

function rangeText(start: string | null, end: string | null): string {
  const s = shortDay(start), e = shortDay(end);
  if (!s && !e) return '';
  if (!s || !e || s === e) return s || e;
  return `${s} to ${e}`;
}

/** Who the 6:00 AM automatic return (Dec 15) records as the mover, in the stock movements. */
export const AUTO_MOVER = 'Coop (automatic)';

/** When the 6:00 AM automatic return (Dec 15) picks up an ended event's leftovers. */
export const AUTO_RETURN_TIME = '6:00 AM';

function detailFor(state: PoolState, start: string | null, end: string | null, holds = false, kept = false): string {
  if (state === 'running') return ['Running', rangeText(start, end)].filter(Boolean).join(' · ');
  if (state === 'upcoming') return start ? `Starts ${shortDay(start)}` : 'Upcoming';
  const ended = end ? `Ended ${shortDay(end)}` : 'Ended';
  // Leftovers still here: say what happens to them (kept by a person, or back at 6:00 AM).
  if (!holds) return ended;
  return `${ended} · ${kept ? 'kept at event' : `back to Office at ${AUTO_RETURN_TIME}`}`;
}

/**
 * Office plus the event pools worth listing (D7), each with its unit total.
 * Order: Office, running events, upcoming (soonest first), then ended events still
 * holding stock (most recent first). Duplicate event names get their start date.
 */
export function listStockPlaces(events: PosEvent[], unitsByCode: Map<string, number>, todayKey: string): StockPlace[] {
  const office: StockPlace = {
    code: OFFICE, kind: 'office', eventId: null, label: 'Office', state: null,
    detail: 'Back room · sells on days with no event', units: unitsByCode.get(OFFICE) ?? 0, startsOn: null, endsOn: null,
  };
  const nameCount = new Map<string, number>();
  for (const e of events) {
    const n = (e.name ?? '').trim() || 'Untitled event';
    nameCount.set(n, (nameCount.get(n) ?? 0) + 1);
  }
  const rank: Record<PoolState, number> = {running: 0, upcoming: 1, ended: 2};
  const pools = events
    .map((e): StockPlace => {
      const code = eventPoolCode(e.event_id);
      const state = poolState(e, todayKey);
      const units = unitsByCode.get(code) ?? 0;
      const base = (e.name ?? '').trim() || 'Untitled event';
      const label = (nameCount.get(base) ?? 0) > 1 && e.starts_on ? `${base} · ${shortDay(e.starts_on)}` : base;
      return {
        code, kind: 'event', eventId: e.event_id, label, state,
        detail: detailFor(state, e.starts_on, e.ends_on, units > 0, e.keep_stock === true),
        units, startsOn: e.starts_on, endsOn: e.ends_on,
      };
    })
    .filter((p) => p.state !== 'ended' || p.units !== 0)
    .sort((a, b) => {
      const r = rank[a.state as PoolState] - rank[b.state as PoolState];
      if (r !== 0) return r;
      if (a.state === 'ended') return (b.endsOn ?? '').localeCompare(a.endsOn ?? '');
      return (a.startsOn ?? '').localeCompare(b.startsOn ?? '') || a.label.localeCompare(b.label);
    });
  return [office, ...pools];
}

/** Sum each location's stock across products: code -> units. */
export function unitsByPlace(rows: {location: string; stock: number}[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.location, (m.get(r.location) ?? 0) + Number(r.stock ?? 0));
  return m;
}

/** Stock movement reasons that are selling or sampling (and their own reversals). */
const SOLD_REASONS = new Set([
  'sale', 'edit-sale', 'edit-reverse', 'unvoid-sale', 'unvoid-reverse', 'void',
  'reassign-sale', 'reassign-return', 'free_taste', 'free_taste-reverse', 'free_item', 'free_item-reverse',
]);
const IN_REASONS = new Set(['transfer-in', 'receipt', 'pool-migration']);

export interface PoolFlow {
  sent: number; // units that arrived (moved in, added, or carried over at cutover)
  soldOrSampled: number; // net units out through sales, free tastes and prizes
  movedOut: number; // units moved away (returned to Office or sent to another event)
  adjusted: number; // net Edit stock / recount changes and undone adds
}

/** Where a pool's units came from and went, from its stock movements. */
export function poolFlow(movements: {reason: string; delta: number}[]): PoolFlow {
  const f: PoolFlow = {sent: 0, soldOrSampled: 0, movedOut: 0, adjusted: 0};
  for (const m of movements) {
    const d = Number(m.delta ?? 0);
    if (SOLD_REASONS.has(m.reason)) f.soldOrSampled -= d;
    else if (m.reason === 'transfer-out') f.movedOut -= d;
    else if (IN_REASONS.has(m.reason) && d > 0) f.sent += d;
    else if (m.reason === 'pool-migration') f.movedOut -= d; // the shared pool's own outgoing side
    else f.adjusted += d;
  }
  return f;
}

/** "short 3" for a negative count, else the number. */
export const unitsText = (n: number): string => (n < 0 ? `short ${Math.abs(n)}` : n.toLocaleString());

export interface EventStockLine {
  place: StockPlace | null; // null = units in a pool no listed event owns (the pre-migration shared pool)
  units: number;
}

/**
 * One product's units at each event, for the Event-stock hover (owner, Dec 14:
 * "a hover showing the count for each running event"). Every running event is
 * listed, even at 0, so "none at SampEvent_2" reads as plainly as "20 at
 * SampEvent_1"; upcoming and ended events only when they hold this product.
 * Order follows `places` (running, upcoming, ended). Units the listed events
 * don't account for (an old shared pool) come last with no place, so the lines
 * always add up to the Event column's total.
 */
export function eventStockLines(pools: Record<string, number>, eventTotal: number, places: StockPlace[]): EventStockLine[] {
  const lines: EventStockLine[] = [];
  let listed = 0;
  for (const p of places) {
    if (p.kind !== 'event') continue;
    const units = pools[p.code] ?? 0;
    listed += units;
    if (p.state === 'running' || units !== 0) lines.push({place: p, units});
  }
  const rest = eventTotal - listed;
  if (rest !== 0) lines.push({place: null, units: rest});
  return lines;
}
