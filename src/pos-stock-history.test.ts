import {describe, expect, it} from 'vitest';
import {buildStockHistory, personName, placeLookup, type HistoryMovement} from './pos-stock-history';
import type {PosEvent} from './pos-sales-types';

const A = '11111111-1111-4111-8111-111111111111';
const ev = (id: string, name: string, starts: string, ends: string): PosEvent => ({
  event_id: id, name, venue: null, city: null, organizer: null, starts_on: starts, ends_on: ends,
  opening_cash: null, cash_note: null, closing_cash: null, status: 'active', created_by: null, created_at: null, updated_at: null,
});
const place = placeLookup([ev(A, 'SampEvent_1', '2026-12-14', '2026-12-14')], '2026-12-15');
let id = 0;
const m = (reason: string, delta: number, at: string, extra: Partial<HistoryMovement> = {}): HistoryMovement =>
  ({id: ++id, reason, delta, created_at: at, created_by: 'suy@stratpoint.com', ...extra});

describe('buildStockHistory', () => {
  const rows = [
    m('receipt', 50, '2026-12-13T02:00:00Z', {location: 'office'}),
    m('transfer-out', -12, '2026-12-13T03:00:00Z', {location: 'office', transfer_id: 't1'}),
    m('transfer-in', 12, '2026-12-13T03:00:00Z', {location: `event-${A}`, transfer_id: 't1'}),
    m('transfer-out', -8, '2026-12-13T03:00:00Z', {location: 'office', transfer_id: 't1'}),
    m('transfer-in', 8, '2026-12-13T03:00:00Z', {location: `event-${A}`, transfer_id: 't1'}),
    m('sale', -2, '2026-12-14T05:00:00Z', {location: `event-${A}`}),
    m('transfer-out', -18, '2026-12-14T22:00:00Z', {location: `event-${A}`, transfer_id: 't2', created_by: 'Coop (automatic)'}),
    m('transfer-in', 18, '2026-12-14T22:00:00Z', {location: 'office', transfer_id: 't2', created_by: 'Coop (automatic)'}),
  ];
  const h = buildStockHistory(rows, place);

  it('turns each transfer into one entry, newest first, with the pieces moved', () => {
    expect(h.map((e) => [e.kind, e.delta])).toEqual([['returned', 18], ['moved', 20], ['receipt', 50]]);
  });
  it('names both places and marks the 6:00 AM return as automatic', () => {
    expect(h[0]).toMatchObject({automatic: true, from: {label: 'SampEvent_1', state: 'ended'}, to: {label: 'Office', kind: 'office'}});
    expect(h[1]).toMatchObject({automatic: false, from: {label: 'Office'}, to: {label: 'SampEvent_1'}});
  });
  it('keeps the whole on-hand unchanged across a move', () => {
    expect([h[0].before, h[0].after]).toEqual([48, 48]);
  });
  it('labels the old shared pool and unknown codes', () => {
    expect(place('event').label).toBe('Events (shared)');
  });
});

describe('personName', () => {
  it('uses the first part of an email, and Coop for the automatic mover', () => {
    expect(personName('andrei.salta@stratpoint.com')).toBe('Andrei');
    expect(personName('Coop (automatic)')).toBe('Coop');
    expect(personName(null)).toBe('Someone');
  });
});
