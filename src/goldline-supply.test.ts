import {describe, expect, it} from 'vitest';
import type {ItemMovement} from './goldline-movement';
import {boardSummary, buildBoard, inFocus, inTransitFor, lastsLabel, manilaDate, shipmentOf, type StoreBlock} from './goldline-supply';

const TODAY = '2026-10-20';
const mv = (p: Partial<ItemMovement>): ItemMovement => ({
  item_code: 'X',
  onHand: 10,
  cyclesSold: [15, 15, 15],
  velocity: 15,
  coverDays: 10,
  stockOutDate: '2026-10-25',
  suggestedOrder: 50,
  status: 'reorder',
  deadStock: false,
  anomaly: null,
  ...p,
});
const block = (code: string, items: StoreBlock['items'], latestEnd = '2026-10-15'): StoreBlock => ({storeCode: code, storeName: `S${code}`, latestEnd, cycleDays: 15, items});
const item = (itemCode: string, m: Partial<ItemMovement>, monthly: Record<string, number> = {}) => ({
  itemCode,
  movement: mv({item_code: itemCode, ...m}),
  row: {item_code: itemCode, stockroom: 4, drawer: 1, selling_area: 5, delivery: 0, ending_on_hand: null},
  monthly: new Map(Object.entries(monthly)),
});
const catalog = {
  TWC: {name: 'Natural', productLine: 'Two Way Cake', price: 185, bestseller: true, hidden: false},
  LIP: {name: 'Love On Fire', productLine: 'Lipstick', price: 299, bestseller: false, hidden: false},
};

describe('buildBoard — one store', () => {
  const stores = [block('1', [item('TWC', {}, {'2026-08': 28, '2026-09': 30, '2026-10': 14})]), block('4', [item('TWC', {onHand: 40, suggestedOrder: 0, status: 'healthy', stockOutDate: '2026-11-30', coverDays: 40})])];
  const rows = buildBoard({stores, catalog, shipments: [], currentMonth: '2026-10', today: TODAY, store: '1'});
  const r = rows[0];

  it('ship by = the store\'s stock-out date (no delivery days, Dec 10)', () => {
    expect(r.shipBy).toEqual({kind: 'date', date: '2026-10-25'});
  });

  it('pace per month, monthly sold and the back room / display split', () => {
    expect(r.perMonth).toBe(30); // 15 per 15-day cycle → 1/day × 30.4
    expect(r.trend).toEqual([28, 30, 14]);
    expect(r.threeMonths).toBe(72);
    expect(r.backRoom).toBe(5);
    expect(r.display).toBe(5);
  });
});

describe('ship now', () => {
  it('an item already out ships now', () => {
    const rows = buildBoard({
      stores: [block('1', [item('LIP', {onHand: 0, status: 'out', suggestedOrder: 60, stockOutDate: null, coverDays: 0})])],
      catalog,
      shipments: [],
      currentMonth: '2026-10',
      today: TODAY,
      store: '1',
    });
    expect(rows[0].shipBy).toEqual({kind: 'now'});
    expect(boardSummary(rows, TODAY)).toMatchObject({reorder: 1, out: 1, shipNow: 1});
    // Each summary tile filters the table with the same rule it counts with.
    const s = boardSummary(rows, TODAY);
    for (const f of ['reorder', 'out', 'shipNow'] as const) expect(rows.filter((r) => inFocus(r, f, TODAY)).length).toBe(s[f]);
  });
  it('a stock-out date of today or earlier means ship now; a later one is a date', () => {
    const later = buildBoard({stores: [block('4', [item('TWC', {stockOutDate: '2026-10-24'})])], catalog, shipments: [], currentMonth: '2026-10', today: TODAY, store: '4'});
    expect(later[0].shipBy).toEqual({kind: 'date', date: '2026-10-24'});
    const rows = buildBoard({
      stores: [block('4', [item('TWC', {stockOutDate: '2026-10-20'})])],
      catalog,
      shipments: [],
      currentMonth: '2026-10',
      today: TODAY,
      store: '4',
    });
    expect(rows[0].shipBy).toEqual({kind: 'now'});
  });
});

describe('shipments in transit', () => {
  const ship = {id: 's1', storeCode: '1', itemCode: 'TWC', qty: 30, shippedOn: '2026-10-18', arrivesOn: '2026-10-20'};
  it('count as on the way until a count covers the arrival', () => {
    expect(inTransitFor([ship], '1', 'TWC', '2026-10-15')).toEqual({qty: 30, arrivesOn: '2026-10-20'});
    expect(inTransitFor([ship], '1', 'TWC', '2026-10-31')).toBeNull(); // the Oct B count recorded it
    expect(inTransitFor([ship], '2', 'TWC', '2026-10-15')).toBeNull();
  });
  it('reduce the need (never below zero)', () => {
    const rows = buildBoard({stores: [block('1', [item('TWC', {})])], catalog, shipments: [ship], currentMonth: '2026-10', today: TODAY, store: '1'});
    expect(rows[0].suggested).toBe(50);
    expect(rows[0].need).toBe(20);
    expect(rows[0].inTransit).toEqual({qty: 30, arrivesOn: '2026-10-20'});
  });
});

describe('all stores', () => {
  it('adds stores up and takes the most urgent status and earliest ship-by', () => {
    const stores = [
      block('1', [item('TWC', {onHand: 10, suggestedOrder: 50}, {'2026-10': 14})]),
      block('4', [item('TWC', {onHand: 40, suggestedOrder: 0, status: 'healthy', stockOutDate: '2026-12-01', coverDays: 42}, {'2026-10': 6})]),
    ];
    const r = buildBoard({stores, catalog, shipments: [], currentMonth: '2026-10', today: TODAY, store: null})[0];
    expect(r.onHand).toBe(50);
    expect(r.thisMonth).toBe(20);
    expect(r.status).toBe('reorder');
    expect(r.storesNeeding).toBe(1);
    expect(r.storesCounted).toBe(2);
    expect(r.need).toBe(50);
    expect(r.shipBy).toEqual({kind: 'date', date: '2026-10-25'});
    expect(r.coverDays).toBe(25); // 50 on hand ÷ 2 per day
  });
  it('dead stock reads "not moving"', () => {
    const r = buildBoard({stores: [block('5', [item('TWC', {deadStock: true, status: 'healthy'})])], catalog, shipments: [], currentMonth: '2026-10', today: TODAY, store: '5'})[0];
    expect(r.status).toBe('not_moving');
  });
});

describe('lastsLabel', () => {
  it('days under ~6 weeks, months after', () => {
    expect(lastsLabel(12.7)).toBe('~12 days');
    expect(lastsLabel(93)).toBe('~3.1 mo');
    expect(lastsLabel(Infinity)).toBe('not selling');
    expect(lastsLabel(0)).toBe('runs out');
    expect(lastsLabel(null)).toBeNull();
  });
});

describe('review fixes', () => {
  it('a shipment that covers the whole need clears "ship by" (nothing left to send)', () => {
    const ship = {id: 's1', storeCode: '1', itemCode: 'LIP', qty: 60, shippedOn: '2026-10-19', arrivesOn: '2026-10-21'};
    const rows = buildBoard({
      stores: [block('1', [item('LIP', {onHand: 0, status: 'out', suggestedOrder: 60, stockOutDate: null, coverDays: 0})])],
      catalog,
      shipments: [ship],
      currentMonth: '2026-10',
      today: TODAY,
      store: '1',
    });
    expect(rows[0].need).toBe(0);
    expect(rows[0].shipBy).toBeNull();
    expect(boardSummary(rows, TODAY).shipNow).toBe(0);
  });
  it('"today" is the Philippine date, not UTC', () => {
    // 2026-10-20 18:30 UTC = 2026-10-21 02:30 in Manila.
    expect(manilaDate(new Date('2026-10-20T18:30:00Z'))).toBe('2026-10-21');
    expect(manilaDate(new Date('2026-10-20T15:30:00Z'))).toBe('2026-10-20');
  });
});

describe('boardSummary · values (F9)', () => {
  it('values stock on hand and the latest delivery at selling price, all stores added up', () => {
    const withDelivery = (code: string, onHand: number, delivery: number) => ({...item(code, {onHand}), row: {item_code: code, stockroom: onHand, drawer: 0, selling_area: 0, delivery, ending_on_hand: null}});
    const rows = buildBoard({
      stores: [block('1', [withDelivery('TWC', 10, 4), withDelivery('LIP', 2, 0)]), block('4', [withDelivery('TWC', 5, 1)])],
      catalog,
      shipments: [],
      currentMonth: '2026-10',
      today: TODAY,
      store: null,
    });
    // TWC: 15 on hand × ₱185 + LIP: 2 × ₱299; delivered: TWC 5 × ₱185
    expect(boardSummary(rows, TODAY)).toMatchObject({stockValue: 15 * 185 + 2 * 299, deliveredValue: 5 * 185, deliveredUnits: 5, unpriced: 0});
  });
});

describe('shipmentOf (F12 received shipments)', () => {
  const row = {id: 's1', store_code: '1', item_code: 'BPDB01', qty: 12, shipped_on: '2026-10-18', arrives_on: '2026-10-21'};
  it('keeps an in-transit shipment as sent', () => {
    expect(shipmentOf({...row, status: 'in_transit'})).toMatchObject({qty: 12, arrivesOn: '2026-10-21'});
  });
  it('counts what arrived, on the day it arrived, once received', () => {
    expect(shipmentOf({...row, status: 'received', received_qty: 10, received_on: '2026-10-22'})).toMatchObject({qty: 10, arrivesOn: '2026-10-22'});
  });
  it('drops a receipt of 0, and stays on the way until a count covers the received date', () => {
    expect(shipmentOf({...row, status: 'received', received_qty: 0, received_on: '2026-10-22'})).toBeNull();
    const s = shipmentOf({...row, status: 'received', received_qty: 10, received_on: '2026-10-22'})!;
    expect(inTransitFor([s], '1', 'BPDB01', '2026-10-15')).toEqual({qty: 10, arrivesOn: '2026-10-22'});
    expect(inTransitFor([s], '1', 'BPDB01', '2026-10-31')).toBeNull();
  });
});

describe('form prices (Nov 29)', () => {
  // Store 1's form picked ₱150 for TWC (catalog ₱185); store 4 kept the catalog price.
  const at = (code: string, onHand: number, delivery: number, unitPrice?: number) => ({
    ...item(code, {onHand}),
    row: {item_code: code, stockroom: onHand, drawer: 0, selling_area: 0, delivery, ending_on_hand: null, extra: unitPrice == null ? null : {unit_price: unitPrice}},
  });
  const build = (store: string | null) =>
    buildBoard({
      stores: [block('1', [at('TWC', 10, 4, 150)]), block('4', [at('TWC', 5, 1)])],
      catalog,
      shipments: [],
      currentMonth: '2026-10',
      today: TODAY,
      store,
    });
  it('names the stores whose form priced it differently and values them at that price', () => {
    const [twc] = build(null);
    expect(twc.price).toBe(185);
    expect(twc.formPrices).toEqual([{storeCode: '1', storeName: 'S1', price: 150}]);
    expect(twc.stockValue).toBe(10 * 150 + 5 * 185);
    expect(twc.deliveredValue).toBe(4 * 150 + 1 * 185);
    expect(boardSummary(build(null), TODAY)).toMatchObject({stockValue: 10 * 150 + 5 * 185, formPriced: 1});
  });
  it('a store without a pick, or one that kept the catalog price, is not flagged', () => {
    expect(build('4')[0].formPrices).toEqual([]);
    const kept = buildBoard({stores: [block('1', [at('TWC', 10, 0, 185)])], catalog, shipments: [], currentMonth: '2026-10', today: TODAY, store: null});
    expect(kept[0].formPrices).toEqual([]);
  });
});
