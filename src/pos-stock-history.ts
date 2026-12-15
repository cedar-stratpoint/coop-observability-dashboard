// A product's stock history (product page, Stock history card). Pure, unit-tested.
//
// Adds, reversed adds and edits as before, plus (Dec 15, owner: "add a trail so we know when a product was moved
// back to Office") every move between places: a transfer_stock call writes a transfer-out row at the source and a
// transfer-in row at the destination under one transfer_id, so each pair becomes one entry. A move from an event to
// the Office is "returned"; the 6:00 AM automatic return is recorded as AUTO_MOVER, so it reads "automatic".

import {AUTO_MOVER, eventIdOfPool, OFFICE, poolState, type PoolState} from './pos-event-stock';
import type {PosEvent} from './pos-sales-types';

export interface HistoryMovement {
  id: number;
  delta: number;
  created_at: string;
  reason: string;
  created_by: string | null;
  location?: string | null;
  transfer_id?: string | null;
}

export interface HistoryPlace {
  code: string;
  label: string; // "Office", the event's name, or "Events (shared)" for the pre-Dec 6 pool
  kind: 'office' | 'event';
  state: PoolState | null; // the event's state today, for its dot; null for Office
}

export type StockHistoryKind = 'receipt' | 'add-void' | 'recount' | 'returned' | 'moved';

export interface StockHistoryEntry {
  id: number;
  kind: StockHistoryKind;
  delta: number; // signed for adds and edits; the pieces moved for returned / moved
  before: number; // whole on-hand around the change (a move leaves it unchanged)
  after: number;
  created_by: string | null;
  created_at: string; // ISO
  from?: HistoryPlace; // moves only
  to?: HistoryPlace;
  automatic?: boolean; // the 6:00 AM automatic return
}

/** A place's name and dot from its stock location code. */
export function placeLookup(events: PosEvent[], todayKey: string): (code: string | null | undefined) => HistoryPlace {
  const byId = new Map(events.map((e) => [e.event_id, e]));
  return (code) => {
    const c = code ?? '';
    if (c === OFFICE) return {code: c, label: 'Office', kind: 'office', state: null};
    const id = eventIdOfPool(c);
    const ev = id ? byId.get(id) : undefined;
    if (ev) return {code: c, label: (ev.name ?? '').trim() || 'Untitled event', kind: 'event', state: poolState(ev, todayKey)};
    return {code: c, label: c === 'event' ? 'Events (shared)' : c || 'Unknown place', kind: 'event', state: null};
  };
}

/**
 * Run the ledger forward (sales included so the running on-hand is right, but not shown) and keep the changes a
 * person or Coop made: adds, reversals, edits, and moves. Newest first.
 */
export function buildStockHistory(movements: HistoryMovement[], place: (code: string | null | undefined) => HistoryPlace): StockHistoryEntry[] {
  let running = 0;
  const out: StockHistoryEntry[] = [];
  const moves = new Map<string, {entry: StockHistoryEntry; fromCode: string | null; toCode: string | null}>();

  for (const m of movements) {
    const before = running;
    running += m.delta;
    if (m.reason === 'receipt' || m.reason === 'add-void' || m.reason === 'recount') {
      out.push({id: m.id, kind: m.reason, delta: m.delta, before, after: running, created_by: m.created_by, created_at: m.created_at});
      continue;
    }
    if (m.reason !== 'transfer-out' && m.reason !== 'transfer-in') continue;
    const key = m.transfer_id ?? `${m.created_at}|${m.created_by ?? ''}`;
    let mv = moves.get(key);
    if (!mv) {
      mv = {entry: {id: m.id, kind: 'moved', delta: 0, before: running, after: running, created_by: m.created_by, created_at: m.created_at}, fromCode: null, toCode: null};
      moves.set(key, mv);
      out.push(mv.entry);
    }
    if (m.reason === 'transfer-out') mv.fromCode = m.location ?? null;
    else {
      mv.toCode = m.location ?? null;
      mv.entry.delta += m.delta;
    }
    mv.entry.after = running;
  }

  for (const {entry, fromCode, toCode} of moves.values()) {
    entry.from = place(fromCode);
    entry.to = place(toCode);
    entry.kind = entry.to.kind === 'office' && entry.from.kind === 'event' ? 'returned' : 'moved';
    entry.automatic = entry.created_by === AUTO_MOVER;
    entry.before = entry.after; // a move doesn't change the whole on-hand
  }
  return out.filter((e) => !(e.kind === 'moved' || e.kind === 'returned') || e.delta > 0).reverse();
}

/** "Andrei" from "andrei.salta@…"; the automatic mover stays as is. */
export function personName(by: string | null): string {
  if (!by) return 'Someone';
  if (by === AUTO_MOVER) return 'Coop';
  const local = by.split('@')[0] ?? by;
  const first = local.split(/[._-]/)[0] ?? local;
  return first ? first[0].toUpperCase() + first.slice(1) : by;
}
