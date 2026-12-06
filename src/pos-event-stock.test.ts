import {describe, expect, it} from 'vitest';
import {eventIdOfPool, eventPoolCode, isStockPlaceCode, listStockPlaces, poolFlow, poolState, unitsByPlace, unitsText} from './pos-event-stock';
import type {PosEvent} from './pos-sales-types';

const ev = (id: string, name: string, starts: string, ends: string, status = 'active'): PosEvent => ({
  event_id: id, name, venue: null, city: null, organizer: null, starts_on: starts, ends_on: ends,
  opening_cash: null, cash_note: null, closing_cash: null, status, created_by: null, created_at: null, updated_at: null,
});
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const D = '44444444-4444-4444-8444-444444444444';

describe('pool codes', () => {
  it('round-trips an event id', () => {
    expect(eventPoolCode(A)).toBe(`event-${A}`);
    expect(eventIdOfPool(eventPoolCode(A))).toBe(A);
  });
  it('rejects the retired shared pool and junk', () => {
    expect(eventIdOfPool('event')).toBeNull();
    expect(eventIdOfPool('event-nope')).toBeNull();
    expect(isStockPlaceCode('office')).toBe(true);
    expect(isStockPlaceCode(`event-${A}`)).toBe(true);
    expect(isStockPlaceCode('event')).toBe(false);
    expect(isStockPlaceCode("office'; drop")).toBe(false);
  });
});

describe('poolState (D9)', () => {
  it('is ended once closed or past its end date', () => {
    expect(poolState(ev(A, 'x', '2026-12-01', '2026-12-10', 'closed'), '2026-12-06')).toBe('ended');
    expect(poolState(ev(A, 'x', '2026-12-01', '2026-12-05'), '2026-12-06')).toBe('ended');
  });
  it('runs through its last day and is upcoming before its first', () => {
    expect(poolState(ev(A, 'x', '2026-12-01', '2026-12-06'), '2026-12-06')).toBe('running');
    expect(poolState(ev(A, 'x', '2026-12-07', '2026-12-08'), '2026-12-06')).toBe('upcoming');
  });
});

describe('listStockPlaces (D7)', () => {
  const events = [
    ev(A, 'Ayala Bazaar', '2026-12-05', '2026-12-07'),
    ev(B, 'Pet Fair', '2026-12-10', '2026-12-13'),
    ev(C, 'Old Market', '2026-11-01', '2026-11-02'),
    ev(D, 'Older Market', '2026-10-01', '2026-10-02'),
  ];
  const units = new Map([['office', 40], [`event-${A}`, 12], [`event-${C}`, -2]]);
  const places = listStockPlaces(events, units, '2026-12-06');

  it('lists Office, running, upcoming, then ended events that still hold stock', () => {
    expect(places.map((p) => p.label)).toEqual(['Office', 'Ayala Bazaar', 'Pet Fair', 'Old Market']);
  });
  it('drops ended events at zero but keeps a short one', () => {
    expect(places.find((p) => p.eventId === D)).toBeUndefined();
    expect(places.find((p) => p.eventId === C)?.units).toBe(-2);
  });
  it('says where each stands in one short line, ranges with "to"', () => {
    expect(places[1].detail).toBe('Running · Dec 5 to Dec 7');
    expect(places[2].detail).toBe('Starts Dec 10');
    expect(places[3].detail).toBe('Ended Nov 2');
  });
  it('tells same-named events apart by start date', () => {
    const twins = listStockPlaces([ev(A, 'Event A', '2026-12-05', '2026-12-07'), ev(B, 'Event A', '2026-12-10', '2026-12-11')], new Map(), '2026-12-06');
    expect(twins.slice(1).map((p) => p.label)).toEqual(['Event A · Dec 5', 'Event A · Dec 10']);
  });
});

describe('poolFlow', () => {
  it('splits a pool into sent, sold or sampled, moved out and adjusted', () => {
    const f = poolFlow([
      {reason: 'transfer-in', delta: 20},
      {reason: 'sale', delta: -5},
      {reason: 'void', delta: 1},
      {reason: 'free_taste', delta: -1},
      {reason: 'transfer-out', delta: -3},
      {reason: 'recount', delta: -2},
      {reason: 'pool-migration', delta: 7},
    ]);
    expect(f).toEqual({sent: 27, soldOrSampled: 5, movedOut: 3, adjusted: -2});
  });
});

describe('small helpers', () => {
  it('sums units per place', () => {
    expect(unitsByPlace([{location: 'office', stock: 2}, {location: 'office', stock: 3}, {location: 'x', stock: -1}])).toEqual(new Map([['office', 5], ['x', -1]]));
  });
  it('writes a negative count as short', () => {
    expect(unitsText(-3)).toBe('short 3');
    expect(unitsText(1200)).toBe('1,200');
  });
});
