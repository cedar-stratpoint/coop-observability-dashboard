// A Shopee "My Orders" export (Order.all.YYYYMMDD_YYYYMMDD.xlsx) to per-PH-day Gross/Net totals (plan knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md).
// The file is full of buyer data (username, name, phone, address, remarks, tracking): ONLY the columns in COLUMNS are read, by header, and
// nothing leaves this module but day totals, so no buyer field and no order id reaches a table, a log or an error message. Pure apart from reading the bytes.
// - The FIRST worksheet of the workbook is read (Shopee writes it as xl/worksheets/sheet2.xml, so never a fixed sheet1).
// - Order-level columns (status, date, vouchers, fees, shipping) repeat on every product row of an order: taken once per Order ID.
// - Product Subtotal and Quantity are per product row: summed.
// - Counted = every order except Cancelled, Unpaid and a completed return/refund (To ship / Shipping count: paid, Gross known).
// - Day = the first 10 characters of Order Creation Date ("2026-11-01 13:45"), as text: never `new Date` (PH local time in the file).
import {headerKey, loadWorkbook, sheetRows, toIsoDay, toNumber} from './cells';
import type {GateFailure, OrderDay, ParsedOrders} from './types';

const COLUMNS = {
  orderId: 'orderid',
  status: 'orderstatus',
  refund: 'returnrefundstatus',
  created: 'ordercreationdate',
  quantity: 'quantity',
  subtotal: 'productsubtotal',
  sellerVoucher: 'sellervoucher',
  coinCashback: 'coincashbackvoucheramountsponsoredbyseller',
  sellerBundle: 'sellerbundlediscount',
  serviceFee: 'servicefee',
  estShipping: 'estimatedshippingfee',
  shippingRebate: 'shippingrebateestimate',
  buyerShipping: 'buyerpaidshippingfee',
} as const;
type Col = keyof typeof COLUMNS;
const LABEL: Record<Col, string> = {
  orderId: 'Order ID', status: 'Order Status', refund: 'Return / Refund Status', created: 'Order Creation Date', quantity: 'Quantity', subtotal: 'Product Subtotal',
  sellerVoucher: 'Seller Voucher', coinCashback: 'Coin Cashback Voucher Amount Sponsored by Seller', sellerBundle: 'Seller Bundle Discount', serviceFee: 'Service Fee',
  estShipping: 'Estimated Shipping Fee', shippingRebate: 'Shipping Rebate Estimate', buyerShipping: 'Buyer Paid Shipping Fee',
};
// 'refund' is per ITEM, not per order: a partial return marks only the returned rows (PROD 2026-12-11, Oct 19-25 file rejected).
const ORDER_LEVEL = ['status', 'created', 'sellerVoucher', 'coinCashback', 'sellerBundle', 'serviceFee', 'estShipping', 'shippingRebate', 'buyerShipping'] as const;
type OrderCol = (typeof ORDER_LEVEL)[number];

/** Header key with Shopee's "(PHP)" suffix dropped, so "Seller Voucher(PHP)" and "Seller Voucher" both match. */
const key = (h: unknown): string => headerKey(h).replace(/php$/, '');
const cents = (n: number): number => Math.round(n * 100);

export type OrderClass = 'counted' | 'cancelled' | 'excluded';
/** Cancelled → cancelled; Unpaid or a completed return/refund → excluded; anything else (Completed, "Order Received… until <date>", To ship, Shipping…) counts. */
export function classifyOrder(status: string, refund: string): OrderClass {
  const s = status.trim();
  if (/^cancel/i.test(s)) return 'cancelled';
  if (/^unpaid/i.test(s)) return 'excluded';
  if (/complet|refunded/i.test(refund.trim()) || (/^return\s*\/?\s*refund/i.test(s) && /complet/i.test(s))) return 'excluded';
  return 'counted';
}

type Order = {cls: OrderClass; day: string; subtotalC: number; units: number; items: number; refundedItems: number; values: Record<OrderCol, string>};
/** A row whose own Return / Refund Status says the refund is done: that item leaves Gross and units. */
const itemRefunded = (refund: string): boolean => /complet|refunded/i.test(refund.trim());

export async function parseOrders(bytes: Uint8Array | Buffer): Promise<ParsedOrders> {
  const wb = await loadWorkbook(bytes, 'Shopee My Orders');
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('This is not a Shopee My Orders export (the workbook has no sheet).');
  const rows = sheetRows(ws);
  const header = (rows[0] ?? []).map(key);
  const idx = Object.fromEntries((Object.keys(COLUMNS) as Col[]).map((c) => [c, header.indexOf(COLUMNS[c])])) as Record<Col, number>;
  if (idx.orderId < 0 || idx.created < 0) throw new Error('This is not a Shopee My Orders export (no "Order ID" or "Order Creation Date" column).');
  const missing = (Object.keys(COLUMNS) as Col[]).filter((c) => idx[c] < 0);
  if (missing.length) throw new Error(`My Orders: the export has no ${missing.map((c) => `"${LABEL[c]}"`).join(', ')} column, so Gross and Net cannot be worked out.`);

  const orders = new Map<string, Order>();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const cell = (c: Col): string => (r[idx[c]] ?? '').trim();
    const id = cell('orderId');
    if (!id) return; // a blank row
    const day = toIsoDay(cell('created').slice(0, 10));
    if (!day) throw new Error(`My Orders: row ${line} has an unreadable "Order Creation Date".`);
    const subtotal = toNumber(cell('subtotal'));
    if (subtotal === null || subtotal < 0) throw new Error(`My Orders: row ${line} has an unreadable or negative "Product Subtotal".`);
    const qty = toNumber(cell('quantity'));
    if (qty === null || qty < 0 || !Number.isInteger(qty)) throw new Error(`My Orders: row ${line} has an unreadable "Quantity".`);
    const values = Object.fromEntries(ORDER_LEVEL.map((c) => [c, c === 'created' ? day : cell(c)])) as Order['values'];
    const seen = orders.get(id);
    if (seen) {
      const differs = ORDER_LEVEL.find((c) => seen.values[c] !== values[c]);
      if (differs) throw new Error(`My Orders: the rows of one order differ in "${LABEL[differs]}" (row ${line}), so the order cannot be counted once.`);
    }
    const o = seen ?? {cls: classifyOrder(values.status, ''), day, subtotalC: 0, units: 0, items: 0, refundedItems: 0, values};
    if (!seen) orders.set(id, o);
    o.items += 1;
    if (itemRefunded(cell('refund'))) o.refundedItems += 1;
    else {
      o.subtotalC += cents(subtotal);
      o.units += qty;
    }
  });

  type Acc = {orders: number; cancelled: number; units: number; gross: number; vouchers: number; fee: number; shipping: number; pending: number};
  const byDay = new Map<string, Acc>();
  for (const o of orders.values()) {
    if (o.cls === 'counted' && o.refundedItems === o.items) o.cls = 'excluded'; // every item refunded = a whole-order refund
    const d = byDay.get(o.day) ?? {orders: 0, cancelled: 0, units: 0, gross: 0, vouchers: 0, fee: 0, shipping: 0, pending: 0};
    byDay.set(o.day, d);
    if (o.cls === 'cancelled') d.cancelled += 1;
    if (o.cls !== 'counted') continue;
    const money = (c: OrderCol): number => {
      const n = toNumber(o.values[c]) ?? 0; // blank or "-" is none
      if (n < 0) throw new Error(`My Orders: an order has a negative "${LABEL[c]}".`);
      return cents(n);
    };
    d.orders += 1;
    d.units += o.units;
    d.gross += o.subtotalC;
    d.vouchers += money('sellerVoucher') + money('coinCashback') + money('sellerBundle');
    if (toNumber(o.values.serviceFee) === null) d.pending += 1; // not filled yet: 0 for now, Net will drop
    d.fee += money('serviceFee');
    d.shipping += Math.max(0, money('estShipping') - money('shippingRebate') - money('buyerShipping')); // floor per order
  }
  const days: OrderDay[] = [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, d]) => ({
      day, orders: d.orders, cancelledOrders: d.cancelled, units: d.units, gross: d.gross / 100, vouchers: d.vouchers / 100, serviceFee: d.fee / 100, shipping: d.shipping / 100,
      net: (d.gross - d.vouchers - d.fee - d.shipping) / 100, pendingFeeOrders: d.pending,
    }));
  return {days};
}

const DAY = 86_400_000;
const daysBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
const fail = (code: string, message: string): GateFailure => ({code, message});
const zero = (day: string): OrderDay => ({day, orders: 0, cancelledOrders: 0, units: 0, gross: 0, vouchers: 0, serviceFee: 0, shipping: 0, net: 0, pendingFeeOrders: 0});

export type OrdersRead =
  | {ok: true; periodFrom: string; periodTo: string; days: OrderDay[]; records: Record<string, unknown>[]; summary: Record<string, number>; openSkipped: string[]}
  | {ok: false; failures: GateFailure[]};

/**
 * The file's days for its observation table: EVERY day of the filename's period gets a row (a day with no order is a zero, so a later import
 * can bring a day down to 0); rows outside the period and days that are today or later are dropped. The period comes from the file name
 * (Shopee's own `Order.all.<from>_<to>.xlsx`): the file itself carries no period.
 */
export async function readOrders(bytes: Uint8Array, filenamePeriod: {from: string; to: string} | null, today: string): Promise<OrdersRead> {
  if (!filenamePeriod) return {ok: false, failures: [fail('NO_PERIOD', 'This orders file has no dates in its name. Keep the name Shopee gave it (Order.all.YYYYMMDD_YYYYMMDD.xlsx).')]};
  const {from, to} = filenamePeriod;
  if (!toIsoDay(from) || !toIsoDay(to) || from > to) return {ok: false, failures: [fail('PERIOD_MISMATCH', 'The dates in the file name are not a real period.')]};
  let parsed: ParsedOrders;
  try {
    parsed = await parseOrders(bytes);
  } catch (e) {
    return {ok: false, failures: [fail('PARSE', e instanceof Error ? e.message : String(e))]};
  }
  const all = daysBetween(from, to);
  const loadable = all.filter((d) => d < today);
  if (loadable.length === 0) return {ok: false, failures: [fail('ALL_DAYS_OPEN', 'Every day in the file is today or later, so none can be loaded yet.')]};
  const byDay = new Map(parsed.days.map((d) => [d.day, d]));
  const days = loadable.map((d) => byDay.get(d) ?? zero(d));
  const c = (f: (d: OrderDay) => number): number => days.reduce((s, d) => s + Math.round(f(d) * 100), 0) / 100;
  return {
    ok: true,
    periodFrom: from,
    periodTo: to,
    days,
    openSkipped: all.filter((d) => d >= today),
    summary: {
      days: days.length, orders: c((d) => d.orders), cancelledOrders: c((d) => d.cancelledOrders), units: c((d) => d.units), gross: c((d) => d.gross), vouchers: c((d) => d.vouchers),
      serviceFee: c((d) => d.serviceFee), shipping: c((d) => d.shipping), net: c((d) => d.net), pendingFeeOrders: c((d) => d.pendingFeeOrders),
      outsideDays: parsed.days.filter((d) => d.day < from || d.day > to).length,
    },
    records: days.map((d) => ({day: d.day, orders: d.orders, cancelled_orders: d.cancelledOrders, units: d.units, gross: d.gross, vouchers: d.vouchers, service_fee: d.serviceFee, shipping: d.shipping, net: d.net, pending_fee_orders: d.pendingFeeOrders})),
  };
}
