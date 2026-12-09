import {createHmac} from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {bucketOrders, buildParams, orderWindow, parseLazadaTime, signRequest, toLiveDigest, usableToken, type LazadaOrder} from '../src/lazada-live';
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
});

describe('bucketOrders', () => {
  it('drops canceled/returned/failed, subtracts the seller voucher, and buckets by PH day', () => {
    const orders: LazadaOrder[] = [
      {created_at: '2026-11-30T17:00:00Z', statuses: ['delivered'], price: '500.00', voucher_seller: '50.00', items_count: 2}, // PH Dec 1, 01:00
      {created_at: '2026-11-30 23:59:00 +0800', statuses: ['confirmed'], price: '300.00', voucher_seller: '0.00', items_count: 1},
      {created_at: '2026-11-30 10:00:00 +0800', statuses: ['canceled'], price: '999.00', voucher_seller: '0', items_count: 1},
      {created_at: '2026-11-30 11:00:00 +0800', statuses: ['returned'], price: '999.00', voucher_seller: '0', items_count: 1},
      {created_at: '2026-11-30 12:00:00 +0800', statuses: ['Failed'], price: '999.00', voucher_seller: '0', items_count: 1},
    ];
    expect(bucketOrders(orders)).toEqual([
      {day: '2026-11-30', revenue: 300, gross: 300, orders: 1, units: 1},
      {day: '2026-12-01', revenue: 450, gross: 500, orders: 1, units: 2},
    ]);
  });

  it('gross is Σ price (before vouchers), summed in cents', () => {
    const at = (price: string, voucher: string): LazadaOrder => ({created_at: '2026-11-03 10:00:00 +0800', statuses: ['delivered'], price, voucher_seller: voucher, items_count: 1});
    const [day] = bucketOrders([at('0.10', '0.05'), at('0.20', '0'), at('1,000.00', '100.00')]);
    expect(day).toEqual({day: '2026-11-03', revenue: 900.25, gross: 1000.3, orders: 3, units: 3});
  });

  it('November 2026 audit: confirmed 26,283.40 − 1,729.87 + delivered 15,619.37 − 985.12, canceled 310 left out = 39,187.78', () => {
    const o = (day: string, status: string, price: string, voucher: string): LazadaOrder => ({created_at: `${day} 14:00:00 +0800`, statuses: [status], price, voucher_seller: voucher, items_count: 1});
    const november = [
      o('2026-11-03', 'confirmed', '10000.00', '700.00'),
      o('2026-11-11', 'confirmed', '9283.40', '529.87'),
      o('2026-11-28', 'confirmed', '7000.00', '500.00'),
      o('2026-11-05', 'delivered', '8000.00', '500.00'),
      o('2026-11-20', 'delivered', '7619.37', '485.12'),
      o('2026-11-15', 'canceled', '310.00', '0.00'),
    ];
    const days = bucketOrders(november);
    const total = Math.round(days.reduce((s, d) => s + d.revenue * 100, 0)) / 100;
    expect(total).toBe(39187.78);
    expect(days.reduce((s, d) => s + d.orders, 0)).toBe(5);
  });

  it('November 2026 through the rollup: Gross ₱41,902.77 (Σ price), Net ₱39,187.78 (Seller Center Revenue); orders, units and AOV on Net', () => {
    const o = (day: string, status: string, price: string, voucher: string): LazadaOrder => ({created_at: `${day} 14:00:00 +0800`, statuses: [status], price, voucher_seller: voucher, items_count: 2});
    const november = [
      o('2026-11-03', 'confirmed', '10000.00', '700.00'),
      o('2026-11-11', 'confirmed', '9283.40', '529.87'),
      o('2026-11-28', 'confirmed', '7000.00', '500.00'),
      o('2026-11-05', 'delivered', '8000.00', '500.00'),
      o('2026-11-20', 'delivered', '7619.37', '485.12'),
      o('2026-11-15', 'canceled', '310.00', '0.00'),
    ];
    const live = toLiveDigest(bucketOrders(november), '2026-11-01', '2026-11-30', '2026-12-09T00:00:00.000Z');
    const [bucket] = rollupChannels({fromDay: '2026-11-01', toDay: '2026-11-30', channels: ['lazada'], granularity: 'total', digests: [live], website: null, offline: null});
    const lazada = bucket.channels[0];
    expect(revenueFor(lazada, 'gross')).toBe(41902.77);
    expect(revenueFor(lazada, 'net')).toBe(39187.78);
    expect(lazada).toMatchObject({orders: 5, units: 10, aov: 7837.56, status: 'ok'});
    // Over time: each bucket gets its own days' gross.
    const weeks = rollupChannels({fromDay: '2026-11-01', toDay: '2026-11-30', channels: ['lazada'], granularity: 'week', digests: [live], website: null, offline: null});
    const weekGross = weeks.reduce((s, b) => s + Math.round((b.channels[0].gross ?? 0) * 100), 0) / 100;
    expect(weekGross).toBe(41902.77);
    // Week of Nov 2 - 8: Nov 3 (10,000 − 700) and Nov 5 (8,000 − 500).
    expect(weeks.find((b) => b.fromDay === '2026-11-02')!.channels[0]).toMatchObject({gross: 18000, revenue: 16800});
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
        {day: '2026-12-01', revenue: 0, gross: 0, orders: 0, units: 0},
        {day: '2026-12-02', revenue: 100, orders: 1, units: 1},
        {day: '2026-12-03', revenue: 0, gross: 0, orders: 0, units: 0},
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
    const live = toLiveDigest([{day: '2026-12-02', revenue: 450, gross: 500, orders: 1, units: 1}], '2026-12-02', '2026-12-02', '2026-12-03T05:00:00.000Z');
    const [bucket] = rollupChannels({fromDay: '2026-11-30', toDay: '2026-12-02', channels: ['lazada'], granularity: 'total', digests: [stored, live], website: null, offline: null});
    expect(bucket.channels[0]).toMatchObject({revenue: 900 + 900 + 450, gross: 900 + 900 + 500, orders: 5});
  });
});
