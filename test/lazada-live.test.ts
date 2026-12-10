import {createHmac} from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {bucketOrders, buildParams, feeGroup, financeWindows, orderWindow, parseLazadaTime, signRequest, toLiveDigest, usableToken, type LazadaFeeLine, type LazadaOrder} from '../src/lazada-live';
import {revenueFor, rollupChannels} from '../src/period-rollup';
import {digestRow, phMidnight, series} from './support/channel-report-fixture';

describe('signRequest', () => {
  it('HMAC-SHA256 upper hex over path + sorted key/value pairs, without sign and empty values', () => {
    const params = {timestamp: '1700000000000', app_key: '123', sign_method: 'sha256', access_token: 'tok', limit: 100, sign: 'old', skip: undefined};
    const expected = createHmac('sha256', 'secret').update('/orders/getaccess_tokentokapp_key123limit100sign_methodsha256timestamp1700000000000', 'utf8').digest('hex').toUpperCase();
    expect(signRequest('/orders/get', params, 'secret')).toBe(expected);
  });
  it('buildParams adds the system params and a sign over all of them', () => {
    const p = buildParams('/orders/get', {appKey: '123', appSecret: 'secret', accessToken: 'tok', timestamp: '1700000000000'}, {limit: 100});
    expect(p).toMatchObject({app_key: '123', sign_method: 'sha256', timestamp: '1700000000000', access_token: 'tok', limit: '100'});
    const {sign, ...rest} = p;
    expect(sign).toBe(signRequest('/orders/get', rest, 'secret'));
  });
});

describe('usableToken', () => {
  const now = Date.parse('2026-12-09T00:00:00Z');
  it('a token inside obtained_at + expires_in is used; an expired or missing one is not', () => {
    expect(usableToken({access_token: 'a', obtained_at: now - 1000, expires_in: 3600}, now)).toBe('a');
    expect(usableToken({access_token: 'a', obtained_at: String(now - 7200_000), expires_in: '3600'}, now)).toBeNull();
    expect(usableToken({access_token: null, obtained_at: now, expires_in: 3600}, now)).toBeNull();
    expect(usableToken(null, now)).toBeNull();
  });
});

describe('parseLazadaTime and orderWindow', () => {
  it('reads Lazada\'s "YYYY-MM-DD HH:mm:ss +0800" and ISO', () => {
    expect(parseLazadaTime('2026-11-05 19:28:00 +0800')).toBe(Date.parse('2026-11-05T11:28:00Z'));
    expect(parseLazadaTime('2026-11-30T17:00:00Z')).toBe(Date.parse('2026-11-30T17:00:00Z'));
    expect(parseLazadaTime('junk')).toBeNull();
  });
  it('the window runs PH midnight to the PH midnight after the last day', () => {
    expect(orderWindow('2026-11-01', '2026-11-30')).toEqual({created_after: '2026-11-01T00:00:00+08:00', created_before: '2026-12-01T00:00:00+08:00'});
  });
  it('finance windows run fromDay to min(today, toDay + 60 days), in inclusive chunks under the API\'s 180-day cap', () => {
    expect(financeWindows('2026-11-01', '2026-11-30', '2026-12-10')).toEqual([{start_time: '2026-11-01', end_time: '2026-12-10'}]);
    expect(financeWindows('2026-09-01', '2026-09-30', '2026-12-10')).toEqual([{start_time: '2026-09-01', end_time: '2026-11-29'}]);
    const all = financeWindows('2026-01-01', '2026-12-10', '2026-12-10');
    expect(all).toEqual([{start_time: '2026-01-01', end_time: '2026-06-19'}, {start_time: '2026-06-20', end_time: '2026-12-06'}, {start_time: '2026-12-07', end_time: '2026-12-10'}]);
  });
});

describe('feeGroup', () => {
  it('sorts the real Nov 2026 fee_name / transaction_type pairs', () => {
    const g = (transaction_type: string, fee_name: string) => feeGroup({transaction_type, fee_name});
    expect(g('Orders-Sales', 'Item Price Credit')).toBe('credit');
    expect(g('Orders-Marketing Fees', 'Promotional Charges Vouchers')).toBe('credit');
    expect(g('Orders-Marketing Fees', 'LazCoins Discount')).toBe('credit');
    expect(g('Orders-Sales', 'Order Processing Fee')).toBe('sale');
    expect(g('Orders-Lazada Fees', 'Commission')).toBe('sale');
    expect(g('Orders-Lazada Fees', 'Payment Fee')).toBe('sale');
    expect(g('Orders-Lazada Fees', 'SPA program Fee')).toBe('sale');
    expect(g('Orders-Lazada Fees', 'Product 360 Boost')).toBe('programs');
    expect(g('Orders-Lazada Fees', 'Product 360 Boost Rebate')).toBe('programs');
    expect(g('Orders-Lazada Fees', 'LazCoins Discount Promotion Fee')).toBe('programs');
    expect(g('Orders-Marketing Fees', 'Free Shipping Max Fee')).toBe('programs');
    expect(g('Orders-Logistics', 'Shipping Fee Subsidy (By Seller)')).toBe('shipping');
    expect(g('Other Services-Marketing Fees', 'Sponsored Affiliates')).toBe('sale'); // carries an order_no in real Nov data
    expect(g('Other Services-Lazada Fees', 'Buyer Review Incentive')).toBe('sale');
    expect(g('Orders-Something New', 'Mystery Fee')).toBe('sale'); // unknown order-linked line: a sale fee, never lost
  });
});

describe('bucketOrders', () => {
  it('drops canceled/returned/failed, gross = order price, scRevenue = price − seller voucher, and buckets by PH day', () => {
    const orders: LazadaOrder[] = [
      {order_id: 1, created_at: '2026-11-30T17:00:00Z', statuses: ['delivered'], price: '500.00', voucher_seller: '50.00', items_count: 2}, // PH Dec 1, 01:00
      {order_id: 2, created_at: '2026-11-30 23:59:00 +0800', statuses: ['confirmed'], price: '300.00', voucher_seller: '0.00', items_count: 1},
      {order_id: 3, created_at: '2026-11-30 10:00:00 +0800', statuses: ['canceled'], price: '999.00', voucher_seller: '0', items_count: 1},
      {order_id: 4, created_at: '2026-11-30 11:00:00 +0800', statuses: ['returned'], price: '999.00', voucher_seller: '0', items_count: 1},
      {order_id: 5, created_at: '2026-11-30 12:00:00 +0800', statuses: ['Failed'], price: '999.00', voucher_seller: '0', items_count: 1},
    ];
    // No finance lines read: Net = scRevenue (price − voucher) and no fees.
    expect(bucketOrders(orders)).toEqual([
      {day: '2026-11-30', revenue: 300, gross: 300, scRevenue: 300, orders: 1, units: 1},
      {day: '2026-12-01', revenue: 450, gross: 500, scRevenue: 450, orders: 1, units: 2},
    ]);
  });

  it('gross is Σ price and scRevenue Σ (price − voucher_seller), summed in cents', () => {
    const at = (price: string, voucher: string): LazadaOrder => ({created_at: '2026-11-03 10:00:00 +0800', statuses: ['delivered'], price, voucher_seller: voucher, items_count: 1});
    const [day] = bucketOrders([at('0.10', '0.05'), at('0.20', '0'), at('1,000.00', '100.00')]);
    expect(day).toEqual({day: '2026-11-03', revenue: 900.25, gross: 1000.3, scRevenue: 900.25, orders: 3, units: 3});
  });

  // Shaped like a real Nov 2026 order: price 400 (Gross), Zoomy voucher 40 (30 voucher + 10 LazCoins), Seller Center Revenue 360.
  const order = (order_id: number, day = '2026-11-05'): LazadaOrder => ({order_id, created_at: `${day} 14:00:00 +0800`, statuses: ['delivered'], price: '400.00', voucher_seller: '40.00', items_count: 1});
  const line = (order_no: string, transaction_type: string, fee_name: string, amount: string): LazadaFeeLine => ({order_no, transaction_type, fee_name, amount});
  const posted = (no: string): LazadaFeeLine[] => [
    line(no, 'Orders-Sales', 'Item Price Credit', '400.00'),
    line(no, 'Orders-Marketing Fees', 'Promotional Charges Vouchers', '-30.00'),
    line(no, 'Orders-Marketing Fees', 'LazCoins Discount', '-10.00'),
    line(no, 'Orders-Lazada Fees', 'Commission', '-36.00'),
    line(no, 'Orders-Lazada Fees', 'Payment Fee', '-8.64'),
    line(no, 'Orders-Sales', 'Order Processing Fee', '-5.00'),
    line(no, 'Orders-Logistics', 'Shipping Fee Subsidy (By Seller)', '-60.00'),
    line(no, 'Orders-Marketing Fees', 'Free Shipping Max Fee', '-24.00'),
    line(no, 'Orders-Lazada Fees', 'Product 360 Boost', '-12.00'),
    line(no, 'Orders-Lazada Fees', 'Product 360 Boost Rebate', '2.00'),
  ];

  it('a posted order: Net = Σ its finance lines (payout), fees grouped, scRevenue + fees = Net exactly', () => {
    const [day] = bucketOrders([order(11)], posted('11'));
    expect(day).toEqual({day: '2026-11-05', gross: 400, scRevenue: 360, revenue: 216.36, orders: 1, units: 1, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 0, pendingGross: 0}});
    const f = day.fees!;
    expect(Math.round((day.scRevenue! + f.sale + f.shipping + f.programs) * 100) / 100).toBe(day.revenue);
  });

  it('an order with no finance lines yet counts at its scRevenue (price − voucher) and is flagged pending; lines without an order are left out', () => {
    const fees = [...posted('11'), line('', 'Other Services-Marketing', 'Sponsored Affiliates', '-500.00'), {fee_name: 'Withholding Tax', amount: '-99'} as LazadaFeeLine];
    const [day] = bucketOrders([order(11), order(12)], fees);
    expect(day).toMatchObject({gross: 800, scRevenue: 720, revenue: 576.36, orders: 2, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 1, pendingGross: 360}});
  });

  it('finance lines read but none for these orders: every order pending, Net = scRevenue', () => {
    expect(bucketOrders([order(12)], [])).toEqual([{day: '2026-11-05', gross: 400, scRevenue: 360, revenue: 360, orders: 1, units: 1, fees: {sale: 0, shipping: 0, programs: 0, pendingOrders: 1, pendingGross: 360}}]);
  });

  it('lines of other orders (canceled, or outside the dates) are ignored; two identical lines both count (one per item)', () => {
    const canceled: LazadaOrder = {...order(13), statuses: ['canceled']};
    const fees = [...posted('11'), ...posted('13'), ...posted('99'), line('11', 'Orders-Lazada Fees', 'Commission', '-1.00'), line('11', 'Orders-Lazada Fees', 'Commission', '-1.00')];
    const [day] = bucketOrders([order(11), canceled], fees);
    expect(day).toMatchObject({gross: 400, scRevenue: 360, revenue: 214.36, orders: 1, fees: {sale: -51.64, pendingOrders: 0}});
  });

  it('mixed with a stored digest day, Gross adds the stored revenue (no vouchers there): Gross − vouchers = scRevenue', () => {
    const stored = digestRow(phMidnight('2026-11-01'), phMidnight('2026-11-02'), '2026-11-02T01:00:00.000Z', {daily: {lazada: series('2026-11-01', '2026-11-01', 900, 2, 3)}});
    const live = toLiveDigest(bucketOrders([order(11, '2026-11-03')], posted('11')), '2026-11-02', '2026-11-03', '2026-12-10T00:00:00.000Z');
    const [b] = rollupChannels({fromDay: '2026-11-01', toDay: '2026-11-03', channels: ['lazada'], granularity: 'total', digests: [stored, live], website: null, offline: null});
    expect(b.channels[0]).toMatchObject({gross: 1300, scRevenue: 1260, revenue: 1116.36});
  });

  it('a voucher credit that does not match the order gross lands in sale fees, so the identity still holds', () => {
    const lines = posted('11').map((l) => (l.fee_name === 'LazCoins Discount' ? {...l, amount: '-12.00'} : l));
    const [day] = bucketOrders([order(11)], lines);
    const f = day.fees!;
    expect(f.sale).toBe(-51.64);
    expect(Math.round((day.scRevenue! + f.sale + f.shipping + f.programs) * 100) / 100).toBe(day.revenue);
  });

  it('through the rollup: Gross, Net and fees per bucket; a stored digest day: Gross = its list price (else revenue), Net = its revenue', () => {
    const live = toLiveDigest(bucketOrders([order(11, '2026-11-03'), order(12, '2026-11-10')], posted('11')), '2026-11-01', '2026-11-30', '2026-12-10T00:00:00.000Z');
    const [bucket] = rollupChannels({fromDay: '2026-11-01', toDay: '2026-11-30', channels: ['lazada'], granularity: 'total', digests: [live], website: null, offline: null});
    const lazada = bucket.channels[0];
    expect(revenueFor(lazada, 'gross')).toBe(800);
    expect(revenueFor(lazada, 'net')).toBe(576.36);
    expect(lazada.fees).toEqual({sale: -49.64, shipping: -60, programs: -34, pendingOrders: 1, pendingGross: 360});
    // AOV = Gross ÷ orders = order price ÷ orders (owner 2026-12-10), not payout ÷ orders (288.18).
    expect(lazada.aov).toBe(400);
    // Gross tooltip: Gross (order price) 800 − Zoomy vouchers 80 = Seller Center Revenue 720.
    expect(lazada.scRevenue).toBe(720);
    const weeks = rollupChannels({fromDay: '2026-11-01', toDay: '2026-11-30', channels: ['lazada'], granularity: 'week', digests: [live], website: null, offline: null});
    expect(weeks.find((b) => b.fromDay === '2026-11-02')!.channels[0]).toMatchObject({gross: 400, revenue: 216.36, fees: {sale: -49.64, pendingOrders: 0}});
    expect(weeks.find((b) => b.fromDay === '2026-11-09')!.channels[0]).toMatchObject({gross: 400, revenue: 360, fees: {sale: 0, pendingOrders: 1, pendingGross: 360}});
    // A newer stored digest day (revenue = price − voucher, gross = list price): Gross = its list price, Net = its revenue, which is also the Seller Center Revenue behind the Gross ⓘ.
    const newer = digestRow(phMidnight('2026-10-05'), phMidnight('2026-10-06'), '2026-10-06T01:00:00.000Z', {daily: {lazada: [{day: '2026-10-05', revenue: 450, gross: 500, orders: 1, units: 1}]}});
    const [nb] = rollupChannels({fromDay: '2026-10-05', toDay: '2026-10-05', channels: ['lazada'], granularity: 'total', digests: [newer], website: null, offline: null});
    expect(nb.channels[0]).toMatchObject({gross: 500, revenue: 450, scRevenue: 450, fees: null});
    // A stored digest alone has no fee data.
    const stored = digestRow(phMidnight('2026-10-01'), phMidnight('2026-10-04'), '2026-10-04T01:00:00.000Z', {daily: {lazada: series('2026-10-01', '2026-10-03', 900, 2, 3)}});
    const [old] = rollupChannels({fromDay: '2026-10-01', toDay: '2026-10-03', channels: ['lazada'], granularity: 'total', digests: [stored], website: null, offline: null});
    expect(old.channels[0]).toMatchObject({gross: 2700, revenue: 2700, fees: null, scRevenue: null});
  });
});

describe('toLiveDigest', () => {
  it('covers every day of the window, zeros where there were no orders, PH day boundaries', () => {
    const d = toLiveDigest([{day: '2026-12-02', revenue: 100, orders: 1, units: 1}], '2026-12-01', '2026-12-03', '2026-12-09T00:00:00.000Z');
    expect(d).toEqual({
      source: 'daily_rows',
      window_from: '2026-11-30T16:00:00.000Z',
      window_to: '2026-12-03T16:00:00.000Z',
      created_at: '2026-12-09T00:00:00.000Z',
      digest: {daily: {lazada: [
        {day: '2026-12-01', revenue: 0, gross: 0, scRevenue: 0, orders: 0, units: 0},
        {day: '2026-12-02', revenue: 100, orders: 1, units: 1},
        {day: '2026-12-03', revenue: 0, gross: 0, scRevenue: 0, orders: 0, units: 0},
      ]}},
    });
  });

  it('appended after a stored digest, the live run wins the overlapping days through the real rollup and leaves Shopee alone', () => {
    const stored = digestRow(phMidnight('2026-11-30'), phMidnight('2026-12-07'), '2026-12-07T01:00:00.000Z', {
      daily: {shopee: series('2026-11-30', '2026-12-06', 1000, 2, 2), lazada: series('2026-11-30', '2026-12-06', 900, 2, 3)},
    });
    // Live covers Dec 3 to Dec 8 (today); Dec 5 had no orders.
    const live = toLiveDigest(series('2026-12-03', '2026-12-08', 500, 1, 1, ['2026-12-05']), '2026-12-03', '2026-12-08', '2026-12-08T05:00:00.000Z');
    const [bucket] = rollupChannels({fromDay: '2026-11-30', toDay: '2026-12-08', channels: ['shopee', 'lazada'], granularity: 'total', digests: [stored, live], website: null, offline: null});
    const lazada = bucket.channels.find((c) => c.channel === 'lazada')!;
    const shopee = bucket.channels.find((c) => c.channel === 'shopee')!;
    // Nov 30 - Dec 2 from the digest (3 × 900), Dec 3 - 8 live (5 × 500, Dec 5 a zero).
    expect(lazada).toMatchObject({revenue: 2700 + 2500, orders: 6 + 5, units: 9 + 5, status: 'ok'});
    // Gross: digest days have no `gross`, so their revenue (Σ price) is the gross; live days carry none here either, so it falls back too.
    expect(lazada.gross).toBe(2700 + 2500);
    // Shopee: only the digest, Dec 7 - 8 not covered.
    expect(shopee).toMatchObject({revenue: 7000, gross: 7000, status: 'partial'});
  });

  it('a stored digest day without gross falls back to its revenue; a live day with gross uses it', () => {
    const stored = digestRow(phMidnight('2026-11-30'), phMidnight('2026-12-03'), '2026-12-03T01:00:00.000Z', {daily: {lazada: series('2026-11-30', '2026-12-02', 900, 2, 3)}});
    const live = toLiveDigest([{day: '2026-12-02', revenue: 450, gross: 500, scRevenue: 480, orders: 1, units: 1}], '2026-12-02', '2026-12-02', '2026-12-03T05:00:00.000Z');
    const [bucket] = rollupChannels({fromDay: '2026-11-30', toDay: '2026-12-02', channels: ['lazada'], granularity: 'total', digests: [stored, live], website: null, offline: null});
    expect(bucket.channels[0]).toMatchObject({revenue: 900 + 900 + 450, gross: 900 + 900 + 500, orders: 5});
  });
});
