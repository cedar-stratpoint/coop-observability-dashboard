// Shopee Gross/Net from the My Orders days on the Sales page (plan knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md P3; Acceptance 5, 12-14).
// FICTIONAL figures. Every view reads the same per-day rule: a day with an orders figure uses it; any other day keeps the Business Insights
// figure with Net = Gross.
import {describe, expect, it} from 'vitest';
import {ORDERS_RUN_AT, ordersDaySales, ordersRowsToDigests, type DailySalesRow, type OrdersDayRow} from '../src/daily-sales-digests';
import {orderValue, rollupChannels, type RollupInput} from '../src/period-rollup';
import {rangeChannelWeek} from '../src/sales-range-week';
import {shopeeWeekFromOrders} from '../src/shopee-facts-overlay';
import {weekMetrics, type WeekSources} from '../src/sales-week';
import {marketplaceCells} from '../src/plan-gmv';
import type {DigestArchiveRow} from '../src/types';
import {digestRow, phMidnight, series, SEPTEMBER_ROWS} from './support/channel-report-fixture';

const row = (day: string, o: Partial<OrdersDayRow> = {}): OrdersDayRow => ({day, orders: 2, units: 3, gross: 1000, vouchers: 50, service_fee: 120, shipping: 30, net: 800, pending_fee_orders: 0, ...o});

describe('ordersDaySales: a My Orders day in the Lazada shape', () => {
  it('revenue = Net, gross = order price, scRevenue = after Zoomy vouchers, fees ≤ 0, no programs', () => {
    expect(ordersDaySales(row('2026-09-02', {pending_fee_orders: 1}))).toEqual({
      day: '2026-09-02', revenue: 800, gross: 1000, scRevenue: 950, orders: 2, units: 3, fees: {sale: -120, shipping: -30, programs: 0, pendingOrders: 1, pendingGross: 0},
    });
    expect(Object.is(ordersDaySales(row('2026-09-02', {service_fee: 0, shipping: 0})).fees!.shipping, 0)).toBe(true); // never -0
  });
  it('one synthetic run per unbroken run of days, PH-aligned, created at ORDERS_RUN_AT', () => {
    const ds = ordersRowsToDigests([row('2026-09-03'), row('2026-09-01'), row('2026-09-02'), row('2026-09-05')]);
    expect(ds.map((d) => [d.window_from, d.window_to, d.digest.daily?.shopee?.length])).toEqual([[phMidnight('2026-09-01'), phMidnight('2026-09-04'), 3], [phMidnight('2026-09-05'), phMidnight('2026-09-06'), 1]]);
    expect(ds.every((d) => d.created_at === ORDERS_RUN_AT && d.source === 'daily_rows')).toBe(true);
  });
});

const input = (over: Partial<RollupInput>): RollupInput => ({fromDay: '2026-09-01', toDay: '2026-09-07', channels: ['shopee', 'lazada'], granularity: 'total', digests: SEPTEMBER_ROWS, website: null, offline: null, ...over});
const ch = (over: Partial<RollupInput>, c: 'shopee' | 'lazada') => rollupChannels(input(over))[0].channels.find((x) => x.channel === c)!;
const WEEK = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06', '2026-09-07'];

describe('rollup: orders days win over the digest copy of the same day', () => {
  const orders = ordersRowsToDigests(WEEK.map((d) => row(d)));
  it('every day from order files: Gross, Net, fees, vouchers, orders, units and AOV = Gross ÷ orders', () => {
    // A digest written AFTER the orders import still loses to it (newest-run-wins would otherwise pick the digest).
    const later = digestRow(phMidnight('2026-09-01'), phMidnight('2026-09-08'), '2026-12-31T00:00:00.000Z', {daily: {shopee: series('2026-09-01', '2026-09-07', 999, 9, 9)}});
    const s = ch({digests: [...SEPTEMBER_ROWS, later, ...orders]}, 'shopee');
    expect(s).toMatchObject({revenue: 5600, gross: 7000, orders: 14, units: 21, aov: 500, scRevenue: 6650, fees: {sale: -840, shipping: -210, programs: 0, pendingOrders: 0, pendingGross: 0}, orderFiles: {days: 7, of: 7}, status: 'ok'});
    expect(Math.round((s.scRevenue! + s.fees!.sale + s.fees!.shipping) * 100) / 100).toBe(s.revenue);
  });
  it('a later import that brings a day to 0 orders wins for that day', () => {
    const zeroDay = ordersRowsToDigests(WEEK.map((d) => (d === '2026-09-03' ? row(d, {orders: 0, units: 0, gross: 0, vouchers: 0, service_fee: 0, shipping: 0, net: 0}) : row(d))));
    expect(ch({digests: [...SEPTEMBER_ROWS, ...zeroDay], fromDay: '2026-09-03', toDay: '2026-09-03'}, 'shopee')).toMatchObject({revenue: 0, gross: 0, orders: 0, orderFiles: {days: 1, of: 1}});
  });
  it('mixed coverage keeps the count for the ⓘ; days without a file are Gross = Net = the stored figure', () => {
    const three = ordersRowsToDigests(['2026-09-01', '2026-09-02', '2026-09-03'].map((d) => row(d)));
    const s = ch({digests: [...SEPTEMBER_ROWS, ...three]}, 'shopee');
    const stored = ch({}, 'shopee');
    const storedFour = stored.revenue! * 4 / 7;
    expect(s.orderFiles).toEqual({days: 3, of: 7});
    expect(s.revenue).toBeCloseTo(2400 + storedFour, 2);
    expect(s.gross).toBeCloseTo(3000 + storedFour, 2);
  });
  it('no orders days: Shopee is exactly as before (no fees, scRevenue or orderFiles keys; Ask Coop reads this shape)', () => {
    const s = ch({}, 'shopee');
    expect(s.gross).toBe(s.revenue);
    expect(Object.keys(s)).not.toEqual(expect.arrayContaining(['fees']));
    expect('scRevenue' in s || 'orderFiles' in s).toBe(false);
  });
  it('Lazada output does not change when Shopee orders days are added (Acceptance 13)', () => {
    expect(ch({digests: [...SEPTEMBER_ROWS, ...orders]}, 'lazada')).toEqual(ch({}, 'lazada'));
  });
  it('AOV value: Shopee and Lazada use gross; Website and Offline keep revenue', () => {
    expect(orderValue('shopee', {revenue: 800, gross: 1000})).toBe(1000);
    expect(orderValue('lazada', {revenue: 800, gross: 1000})).toBe(1000);
    expect(orderValue('website', {revenue: 800, gross: 1000})).toBe(800);
    expect(orderValue('offline', {revenue: 800, gross: 1000})).toBe(800);
  });
  it('Plan GMV (the P&L) takes Shopee\'s Gross, never its Net (Acceptance 14)', () => {
    const buckets = rollupChannels(input({fromDay: '2026-09-01', toDay: '2026-09-30', granularity: 'month', digests: [...SEPTEMBER_ROWS, ...ordersRowsToDigests(WEEK.map((d) => row(d)))]}));
    const shopee = buckets[0].channels.find((c) => c.channel === 'shopee')!;
    const lazada = buckets[0].channels.find((c) => c.channel === 'lazada')!;
    expect(shopee.gross).not.toBe(shopee.revenue);
    expect(marketplaceCells(['2026-09-01'], '2026-10', buckets)[0].value).toBeCloseTo(shopee.gross! + lazada.gross!, 2);
  });
});

describe('range view adapter (sales-range-week)', () => {
  it('passes Shopee\'s fees, scRevenue and orderFiles through, with AOV on gross', () => {
    const s = ch({digests: [...SEPTEMBER_ROWS, ...ordersRowsToDigests(WEEK.map((d) => row(d)))]}, 'shopee');
    expect(rangeChannelWeek(s)).toMatchObject({revenue: 5600, gross: 7000, aov: 500, scRevenue: 6650, fees: {sale: -840}, orderFiles: {days: 7, of: 7}});
  });
});

// ── Week view ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const DAY = 86_400_000;
const weekRow = (fromDay: string, shopee: [number, number]): DigestArchiveRow => {
  const from = new Date(Date.parse(`${fromDay}T00:00:00Z`) - 8 * 3_600_000).toISOString();
  const to = new Date(Date.parse(from) + 7 * DAY).toISOString();
  return {window_from: from, window_to: to, created_at: to, digest: {window: {label: '', from, to}, degraded: false, headline: '', themes: [], figures: [], recommendations: [], comparison: {shopee: {revenue: shopee[0], orders: shopee[1], aov: null, units: null, adSpend: 100, roas: 2}}}} as unknown as DigestArchiveRow;
};
const NOV = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
const facts: DailySalesRow[] = NOV.map((day) => ({day, channel: 'shopee', revenue: 2000, orders: 7, units: 8, window_from: day, window_to: day, captured_at: 'x'}));
const src = (shopeeOrders?: WeekSources['shopeeOrders']): WeekSources => ({daily: facts, posOrders: null, eventCostRows: null, websiteOrders: null, shopeeOrders});

describe('week view: Shopee from the orders days (sales-week.ts, shopee-facts-overlay.ts)', () => {
  const cur = weekRow('2026-11-30', [14_000, 30]);
  it('with no orders days the week is unchanged: Gross = Net = the daily facts', () => {
    expect(weekMetrics(cur, src(null)).channels.shopee).toMatchObject({revenue: 14_000, gross: 14_000, orders: 49, aov: 285.71});
    expect(weekMetrics(cur, src(null)).channels.shopee?.fees).toBeUndefined();
  });
  it('every day with an orders figure: Gross = order price, Net = payout, the fee steps, AOV on gross; ads kept', () => {
    const m = weekMetrics(cur, src(NOV.map((d) => ordersDaySales(row(d))))).channels.shopee!;
    expect(m).toMatchObject({revenue: 5600, gross: 7000, orders: 14, units: 21, aov: 500, scRevenue: 6650, fees: {sale: -840, shipping: -210}, orderFiles: {days: 7, of: 7}, adSpend: 100, roas: 2});
  });
  it('some days with an orders figure: those days use it, the rest the facts (Net = Gross), and the count says so', () => {
    const m = shopeeWeekFromOrders({revenue: 14_000, orders: 49, aov: null, units: 56, adSpend: null, roas: null}, facts, [ordersDaySales(row('2026-12-01'))], NOV[0], NOV[6]);
    expect(m).toMatchObject({revenue: 12_800, gross: 13_000, orders: 44, orderFiles: {days: 1, of: 7}, scRevenue: 12_950});
  });
  it('a day with neither an orders figure nor a fact leaves the week as it was', () => {
    const m = shopeeWeekFromOrders({revenue: 14_000, orders: 30, aov: null, units: null, adSpend: null, roas: null}, facts.slice(1), [ordersDaySales(row('2026-12-01'))], NOV[0], NOV[6]);
    expect(m).toEqual({revenue: 14_000, gross: 14_000, orders: 30, aov: null, units: null, adSpend: null, roas: null});
  });
});
