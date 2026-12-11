// Shopee My Orders → per-day Gross/Net (plan knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md, P2 + Acceptance 1-6). FICTIONAL values only.
import ExcelJS from 'exceljs';
import {describe, expect, it} from 'vitest';
import {classifyFile} from '../src/shopee-import/files';
import {classifyOrder, parseOrders, readOrders} from '../src/shopee-import/orders';
import {applyRun, ORDERS_TABLE, planFile} from '../src/shopee-import/pipeline';
import {isSnapshotType, SNAPSHOT_TYPES, TABLE} from '../src/shopee-import/snapshot';
import {BUYER_MARKER, ORDERS_HEADER, ordersFile, type FixtureOrder} from './support/shopee-orders-fixture';
import {FakeStore} from './support/shopee-fake-store';
import {salesOverviewFile, week} from './support/shopee-fixture';

/** What the view marketplace_orders_daily returns from the fake: per day, the row of the newest ACCEPTED orders import (accepted_at order). */
function newestOrdersByDay(store: FakeStore): Map<string, {importId: string; row: Record<string, unknown>}> {
  const out = new Map<string, {importId: string; row: Record<string, unknown>}>();
  for (const r of store.runs.filter((x) => x.status === 'accepted' && x.reportType === 'orders').sort((x, y) => x.acceptedSeq - y.acceptedSeq))
    for (const row of store.snapshotRows.get(r.importId)?.records ?? []) out.set(String(row.day), {importId: r.importId, row});
  return out;
}

const NAME = 'Order.all.20261101_20261103.xlsx';
const TODAY = '2026-12-10';
const ORDERS: FixtureOrder[] = [
  // Nov 1: two counted orders, one of them 3 product rows (fee/vouchers once, subtotal summed), and a cancelled one.
  {id: 'A1', created: '2026-11-01 13:45', lines: [{subtotal: 100, qty: 1}, {subtotal: 200, qty: 2}, {subtotal: 50, qty: 1}], sellerVoucher: 20, coinCashback: 5, sellerBundle: 10, serviceFee: 40, estShipping: 60, shippingRebate: 30, buyerShipping: 10},
  {id: 'A2', status: 'Order Received, but buyer can raise return/refund until 2026-11-20', created: '2026-11-01 08:00', lines: [{subtotal: 150}], serviceFee: 18, estShipping: 40, shippingRebate: 40, buyerShipping: 40},
  {id: 'A3', status: 'Cancelled', created: '2026-11-01 09:00', lines: [{subtotal: 999, qty: 4}], serviceFee: 0},
  // Nov 3: one To ship order with no Service Fee yet; one Unpaid; one completed return.
  {id: 'B1', status: 'To ship', created: '2026-11-03 22:10', lines: [{subtotal: '80' as unknown as number}], serviceFee: '-', estShipping: 30, buyerShipping: 45},
  {id: 'B2', status: 'Unpaid', created: '2026-11-03 10:00', lines: [{subtotal: 500}]},
  {id: 'B3', status: 'Completed', refund: 'Refund Completed', created: '2026-11-03 11:00', lines: [{subtotal: 70}], serviceFee: 9},
  // Outside the period: dropped.
  {id: 'C1', created: '2026-11-04 01:00', lines: [{subtotal: 1000}], serviceFee: 100},
];

describe('classifyFile and the snapshot lists', () => {
  it('Shopee\'s My Orders filename is `orders` with its period; a browser copy "(1)" too', () => {
    expect(classifyFile('Order.all.20261126_20261209.xlsx')).toEqual({type: 'orders', period: {from: '2026-11-26', to: '2026-12-09'}});
    expect(classifyFile('Order.all.20261126_20261209 (1).xlsx').type).toBe('orders');
    expect(classifyFile('Order.all.xlsx').type).toBeNull();
    expect(classifyFile('my-orders-2026-11.xlsx').type).toBeNull();
  });
  it('orders is not a snapshot report', () => {
    expect(isSnapshotType('orders')).toBe(false);
    expect(SNAPSHOT_TYPES).not.toContain('orders');
    expect(Object.keys(TABLE)).not.toContain('orders');
  });
});

describe('classifyOrder', () => {
  it('counts every order except Cancelled, Unpaid and a completed return/refund', () => {
    expect(classifyOrder('Completed', '')).toBe('counted');
    expect(classifyOrder('Order Received, but buyer can raise return/refund until 2026-12-24', '')).toBe('counted');
    expect(classifyOrder('To ship', '')).toBe('counted');
    expect(classifyOrder('Shipping', '')).toBe('counted');
    expect(classifyOrder('Delivered', '')).toBe('counted');
    expect(classifyOrder('Cancelled', '')).toBe('cancelled');
    expect(classifyOrder('Unpaid', '')).toBe('excluded');
    expect(classifyOrder('Completed', 'Refund Completed')).toBe('excluded');
    expect(classifyOrder('Return/Refund Completed', '')).toBe('excluded');
  });
});

describe('parseOrders', () => {
  it('sums per day: gross, Zoomy vouchers, Service Fee, shipping floor per order, net, units, cancelled and pending fee', async () => {
    const {days} = await parseOrders(await ordersFile(ORDERS));
    const nov1 = days.find((d) => d.day === '2026-11-01')!;
    // A1: gross 350, vouchers 35, fee 40, shipping 60-30-10 = 20 → net 255. A2: gross 150, fee 18, shipping max(0, 40-40-40) = 0 → net 132.
    expect(nov1).toEqual({day: '2026-11-01', orders: 2, cancelledOrders: 1, units: 5, gross: 500, vouchers: 35, serviceFee: 58, shipping: 20, net: 387, pendingFeeOrders: 0});
    const nov3 = days.find((d) => d.day === '2026-11-03')!;
    expect(nov3).toEqual({day: '2026-11-03', orders: 1, cancelledOrders: 0, units: 1, gross: 80, vouchers: 0, serviceFee: 0, shipping: 0, net: 80, pendingFeeOrders: 1});
  });
  it('reads the FIRST worksheet whatever it is called, by header', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await ordersFile([ORDERS[1]]) as unknown as ExcelJS.Buffer);
    wb.addWorksheet('other').addRow(['nothing', 'here']);
    const {days} = await parseOrders(Buffer.from(await wb.xlsx.writeBuffer()));
    expect(days.map((d) => [d.day, d.gross])).toEqual([['2026-11-01', 150]]);
  });
  it('a workbook without the needed columns fails, naming the columns only', async () => {
    await expect(parseOrders(await ordersFile([], {header: ['Order ID', 'Order Creation Date', 'Username (Buyer)']}))).rejects.toThrow(/"Product Subtotal"/);
    await expect(parseOrders(Buffer.from('not a workbook'))).rejects.toThrow(/not a Shopee My Orders/);
  });
  it('a partial return (PROD 2026-12-11, Oct 19-25): only the refunded items leave Gross and units; the order still counts', async () => {
    const o: FixtureOrder = {id: 'P1', created: '2026-11-01 10:00', lines: [{subtotal: 100, qty: 1}, {subtotal: 40, qty: 2, refund: 'Refund Completed'}], sellerVoucher: 10, serviceFee: 12};
    const {days} = await parseOrders(await ordersFile([o]));
    expect(days).toEqual([{day: '2026-11-01', orders: 1, cancelledOrders: 0, units: 1, gross: 100, vouchers: 10, serviceFee: 12, shipping: 0, net: 78, pendingFeeOrders: 0}]);
  });
  it('every item refunded: the order is left out, as a whole-order refund', async () => {
    const o: FixtureOrder = {id: 'P2', created: '2026-11-01 10:00', lines: [{subtotal: 100, refund: 'Refund Completed'}, {subtotal: 40, refund: 'Return/Refund Completed'}], serviceFee: 12};
    const {days} = await parseOrders(await ordersFile([o]));
    expect(days[0]).toMatchObject({orders: 0, gross: 0, units: 0, serviceFee: 0});
  });
  it('an item whose return is still open (not completed) stays in', async () => {
    const o: FixtureOrder = {id: 'P3', created: '2026-11-01 10:00', lines: [{subtotal: 100}, {subtotal: 40, refund: 'Return/Refund Requested'}], serviceFee: 12};
    const {days} = await parseOrders(await ordersFile([o]));
    expect(days[0]).toMatchObject({orders: 1, gross: 140, units: 2});
  });
  it('rows of one order that disagree on an order-level column fail without echoing a value', async () => {
    const bad = await ordersFile([{id: 'X', created: '2026-11-01 10:00', lines: [{subtotal: 10}], serviceFee: 3}, {id: 'X', created: '2026-11-01 10:00', lines: [{subtotal: 10}], serviceFee: 4}]);
    const err = await parseOrders(bad).catch((e: Error) => e.message);
    expect(err).toMatch(/differ in "Service Fee"/);
    expect(err).not.toMatch(/X|FAKE/);
  });
});

describe('readOrders: the period comes from the file name', () => {
  it('every day of the period gets a row, zeros included; rows outside are dropped', async () => {
    const r = await readOrders(await ordersFile(ORDERS), {from: '2026-11-01', to: '2026-11-03'}, TODAY);
    if (!r.ok) throw new Error('expected ok');
    expect(r.days.map((d) => d.day)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
    expect(r.days[1]).toMatchObject({orders: 0, gross: 0, net: 0});
    expect(r.summary).toMatchObject({days: 3, orders: 3, gross: 580, net: 467, outsideDays: 1, pendingFeeOrders: 1});
    expect(r.records[0]).toEqual({day: '2026-11-01', orders: 2, cancelled_orders: 1, units: 5, gross: 500, vouchers: 35, service_fee: 58, shipping: 20, net: 387, pending_fee_orders: 0});
  });
  it('days that are today or later are dropped and named', async () => {
    const r = await readOrders(await ordersFile(ORDERS), {from: '2026-11-01', to: '2026-11-03'}, '2026-11-02');
    if (!r.ok) throw new Error('expected ok');
    expect(r.days.map((d) => d.day)).toEqual(['2026-11-01']);
    expect(r.openSkipped).toEqual(['2026-11-02', '2026-11-03']);
  });
  it('no period, a backwards period or all days open are refused', async () => {
    const bytes = await ordersFile(ORDERS);
    expect((await readOrders(bytes, null, TODAY)).ok).toBe(false);
    expect((await readOrders(bytes, {from: '2026-11-03', to: '2026-11-01'}, TODAY)).ok).toBe(false);
    expect(await readOrders(bytes, {from: '2026-12-10', to: '2026-12-11'}, TODAY)).toMatchObject({ok: false, failures: [{code: 'ALL_DAYS_OPEN'}]});
  });
});

describe('planFile → applyRun for an orders file', () => {
  it('stages one run with day rows in the orders table, keeps no raw file and no buyer data; apply is one flip', async () => {
    const store = new FakeStore();
    const o = await planFile({store, bytes: await ordersFile(ORDERS), filename: NAME, today: TODAY, onlyNew: true});
    expect(o).toMatchObject({status: 'staged_report', reportType: 'orders', periodFrom: '2026-11-01', periodTo: '2026-11-03', rows: 3, rawStored: false});
    if (o.status !== 'staged_report') throw new Error('expected staged');
    expect(store.snapshotRows.get(o.importId)?.table).toBe(ORDERS_TABLE);
    expect(store.raw.size).toBe(0);
    expect(JSON.stringify([store.runs, [...store.snapshotRows.values()]])).not.toContain(BUYER_MARKER);
    expect(JSON.stringify([store.runs, [...store.snapshotRows.values()]])).not.toMatch(/"A1"|"B1"/);
    const applied = await applyRun(store, o.importId);
    expect(applied).toMatchObject({ok: true, receipt: {reportType: 'orders', summary: {gross: 580, net: 467}}});
    expect(store.runs[0].status).toBe('accepted');
  });
  it('a rejected file records failures only', async () => {
    const store = new FakeStore();
    const bad = await planFile({store, bytes: Buffer.from('junk'), filename: 'Order.all.20261101_20261102.xlsx', today: TODAY});
    expect(bad.status).toBe('rejected');
    expect(JSON.stringify(store.runs)).not.toContain(BUYER_MARKER);
  });
  // Shopee's My Orders export has no real timestamp: an unchanged range re-exports byte-identical. Never "already loaded" (review 2026-12-10).
  it('identical bytes twice: both staged and accepted, and the second wins per day', async () => {
    const store = new FakeStore();
    const bytes = await ordersFile(ORDERS);
    const ids: string[] = [];
    for (let k = 0; k < 2; k++) {
      const o = await planFile({store, bytes, filename: NAME, today: TODAY});
      expect(o.status).toBe('staged_report');
      if (o.status !== 'staged_report') throw new Error('expected staged');
      expect((await applyRun(store, o.importId)).ok).toBe(true);
      ids.push(o.importId);
    }
    expect(store.runs.map((r) => r.status)).toEqual(['accepted', 'accepted']);
    expect(newestOrdersByDay(store).get('2026-11-01')?.importId).toBe(ids[1]);
  });
  it('A, then B, then A again ends on A for a day that changed and changed back', async () => {
    const store = new FakeStore();
    const a = await ordersFile(ORDERS);
    const b = await ordersFile(ORDERS.map((o) => (o.id === 'A2' ? {...o, serviceFee: 99} : o)));
    for (const bytes of [a, b, a]) {
      const o = await planFile({store, bytes, filename: NAME, today: TODAY});
      if (o.status !== 'staged_report') throw new Error('expected staged');
      await applyRun(store, o.importId);
    }
    expect(newestOrdersByDay(store).get('2026-11-01')?.row.service_fee).toBe(58);
  });
  it('other report types still dedupe an accepted file by its bytes', async () => {
    const store = new FakeStore();
    const name = 'sales_overview_20261012-20261018.xlsx';
    const bytes = await salesOverviewFile(week('2026-10-12', [1, 2, 3, 4, 5, 6, 7]));
    const o = await planFile({store, bytes, filename: name, today: TODAY});
    if (o.status !== 'staged') throw new Error('expected staged');
    await applyRun(store, o.importId);
    expect((await planFile({store, bytes, filename: name, today: TODAY})).status).toBe('already_loaded');
  });
  it('the committed fixture keeps the real 60 headers', () => {
    expect(ORDERS_HEADER).toHaveLength(60);
  });
});
