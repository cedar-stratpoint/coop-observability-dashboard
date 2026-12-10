import {describe, expect, it} from 'vitest';
import {pctChange, weekMetrics, weekSeries, weekTotals, WEEK_CHANNELS, type WeekSources} from '../src/sales-week';
import {revenueFor} from '../src/period-rollup';
import type {DigestArchiveRow} from '../src/types';
import type {DailySalesRow} from '../src/daily-sales-digests';
import type {PosOrder} from '../src/pos-sales-types';

// PH weeks (Mon..Sun) as the archive stores them: window_from = Sunday 16:00Z = Monday 00:00 PH.
const DAY = 86_400_000;
const weekRow = (fromDay: string, c: {shopee?: [number, number]; lazada?: [number, number]; website?: [number, number]}, daily?: DigestArchiveRow['digest']['daily']): DigestArchiveRow => {
  const from = new Date(Date.parse(`${fromDay}T00:00:00Z`) - 8 * 3_600_000).toISOString();
  const to = new Date(Date.parse(from) + 7 * DAY).toISOString();
  const cmp = (x?: [number, number]) => (x ? {revenue: x[0], orders: x[1], aov: null, units: null, adSpend: null, roas: null} : undefined);
  return {
    window_from: from,
    window_to: to,
    created_at: to,
    digest: {window: {label: '', from, to}, degraded: false, headline: '', themes: [], figures: [], recommendations: [], comparison: {shopee: cmp(c.shopee), lazada: cmp(c.lazada), website: cmp(c.website)}, daily},
  } as unknown as DigestArchiveRow;
};
const days = (fromDay: string) => Array.from({length: 7}, (_, i) => new Date(Date.parse(`${fromDay}T00:00:00Z`) + i * DAY).toISOString().slice(0, 10));
const shopeeFacts = (fromDay: string, revenue: number, orders: number): DailySalesRow[] =>
  days(fromDay).map((day) => ({day, channel: 'shopee', revenue, orders, units: 1, window_from: day, window_to: day, captured_at: 'x'}));
const pos = (createdAt: string, total: number, subtotal = total): PosOrder =>
  ({id: createdAt, client_uuid: createdAt, subtotal, discount: null, total, oversold: false, device_id: null, payment_method: null, customer_handle: null, status: 'completed', remarks: null, created_at: createdAt, edited_at: null, event_id: null, pet_type: null, items: [{qty: 1}]}) as unknown as PosOrder;

// Nov 2026 Event costs ₱30,000 over 30 days → ₱7,000 for a 7-day week inside November.
const eventCostRows = [{month: '2026-11-01', metric: 'event_costs', amount: 30_000}];

// Nov 23 to 29 (prior) and Nov 30 to Dec 6 (current). The prior digest's Shopee "orders" are Buyers (40); the daily facts say 7 × 7 = 49 orders.
const prior = weekRow('2026-11-23', {shopee: [7_000, 40], lazada: [2_000, 5], website: [3_000, 6]});
const current = weekRow('2026-11-30', {shopee: [14_000, 30], lazada: [4_000, 10], website: [5_000, 10]}, {lazada: days('2026-11-30').map((day) => ({day, revenue: 500, orders: 1, units: 1, gross: 700}))});
const src: WeekSources = {
  daily: [...shopeeFacts('2026-11-23', 1_000, 7), ...shopeeFacts('2026-11-30', 2_000, 7)],
  posOrders: [pos('2026-11-25T04:00:00Z', 10_000, 11_000), pos('2026-12-01T04:00:00Z', 20_000, 22_000), pos('2026-12-01T05:00:00Z', 5_000)],
  eventCostRows,
  websiteOrders: null,
};

describe('weekMetrics', () => {
  it('Σ channel Net (the chart) = the Net tile', () => {
    const m = weekMetrics(current, src);
    const chartNet = WEEK_CHANNELS.reduce((s, c) => s + (m.channels[c] ? (revenueFor(m.channels[c]!, 'net') ?? 0) : 0), 0);
    expect(weekTotals(m, WEEK_CHANNELS).net).toBeCloseTo(chartNet, 2);
  });

  it('takes Offline Net after the week’s event costs, but not out of AOV', () => {
    const m = weekMetrics(prior, src); // Nov 23 to 29: one POS order of ₱10,000, ₱7,000 of event costs
    expect(m.channels.offline?.revenue).toBe(10_000);
    expect(m.channels.offline?.eventCosts?.total).toBe(7_000);
    expect(revenueFor(m.channels.offline!, 'net')).toBe(3_000);
    const t = weekTotals(m, ['offline']);
    expect(t.net).toBe(3_000);
    expect(t.gross).toBe(11_000);
    expect(t.aov).toBe(10_000); // AOV = what the customer paid: Offline keeps revenue (owner 2026-12-10), never after event costs
  });

  it('builds Shopee from the daily facts on every week (orders, never Buyers)', () => {
    expect(weekMetrics(prior, src).channels.shopee).toMatchObject({revenue: 7_000, orders: 49, gross: 7_000});
  });

  it('a stored Lazada week: Gross = the digest revenue + its stored vouchers (list price), Net = the revenue with no fee data, Seller Center Revenue behind the Gross ⓘ', () => {
    // Stored per day: revenue 500 (price − voucher), gross 700 (list price) → vouchers 200 a day, 1,400 for the week. AOV = Gross ÷ orders.
    expect(weekMetrics(current, src).channels.lazada).toMatchObject({gross: 5_400, revenue: 4_000, fees: null, scRevenue: 4_000, aov: 540});
  });

  it('leaves Website gross out without CRM orders and names it', () => {
    const t = weekTotals(weekMetrics(current, src), WEEK_CHANNELS);
    expect(t.gross).toBeNull();
    expect(t.grossMissing).toEqual(['website']);
  });
});

describe('weekSeries', () => {
  it('lists 5 weeks oldest first, by window, with gaps as null', () => {
    const old = weekRow('2026-11-02', {shopee: [1, 1]});
    const monthly = {...weekRow('2026-11-09', {shopee: [9, 9]}), window_to: new Date(Date.parse(weekRow('2026-11-09', {}).window_from) + 30 * DAY).toISOString()} as DigestArchiveRow;
    const digests = [current, prior, monthly, old]; // newest first, no Nov 16 week, Nov 9 only as a monthly period
    const s = weekSeries(digests, 0, src);
    expect(s.map((x) => x.label)).toEqual(['Nov 2 to 8, 2026', 'Nov 9 to 15, 2026', 'Nov 16 to 22, 2026', 'Nov 23 to 29, 2026', 'Nov 30 to Dec 6, 2026']);
    expect(s.map((x) => x.metrics != null)).toEqual([true, false, false, true, true]);
    expect(s[4].from).toBe(current.window_from);
    expect(s[3].from).toBe(prior.window_from);
  });

  it('this week’s bar is the tile value, and the change uses the same basis', () => {
    const s = weekSeries([current, prior], 0, src);
    const totals = s.map((x) => weekTotals(x.metrics, WEEK_CHANNELS));
    const tile = weekTotals(weekMetrics(current, src), WEEK_CHANNELS);
    expect(totals[4]).toEqual(tile);
    // Prior week Orders: Shopee 49 (facts, not 40 Buyers) + Lazada 5 + Website 6 + Offline 1 = 61. Current: 49 + 10 + 10 + 2 = 71.
    expect(totals[3].orders).toBe(61);
    expect(totals[4].orders).toBe(71);
    expect(pctChange(totals[4].orders, totals[3].orders)).toBeCloseTo((71 - 61) / 61 * 100, 5);
  });

  it('respects the channel filter', () => {
    const s = weekSeries([current, prior], 0, src);
    expect(s.map((x) => weekTotals(x.metrics, ['lazada']).net)).toEqual([null, null, null, 2_000, 4_000]);
  });
});

describe('Lazada live on the week view (owner 2026-12-10: the week showed Gross = Net, a custom range of the same days did not)', () => {
  // An old-formula digest: revenue = price (₱4,000), no per-day gross, so the digest alone gives Gross = Net.
  const oldDigest = weekRow('2026-11-30', {lazada: [4_000, 10]});
  // Live from the API for Nov 30 to Dec 6: each day price ₱700, seller voucher ₱100 → Net ₱600.
  const liveDays = days('2026-11-30').map((day) => ({day, revenue: 600, gross: 700, orders: 2, units: 3}));
  const withLive: WeekSources = {...src, lazadaLive: {fromDay: '2026-11-02', toDay: '2026-12-06', days: liveDays}};

  it('uses the live days when they cover the week: Gross > Net, the same figures a custom range of those 7 days shows', () => {
    const lz = weekMetrics(oldDigest, withLive).channels.lazada;
    expect(lz?.gross).toBe(4_900);
    expect(lz?.revenue).toBe(4_200);
    expect(revenueFor({revenue: lz!.revenue, gross: lz!.gross}, 'gross')).toBeGreaterThan(revenueFor({revenue: lz!.revenue, gross: lz!.gross}, 'net')!);
    expect(lz?.orders).toBe(14);
    expect(lz?.units).toBe(21);
    expect(lz?.aov).toBe(350); // Gross (order price) ÷ orders, not the payout
  });
  it('keeps the digest when live is missing or does not cover the week (API down, token expired)', () => {
    expect(weekMetrics(oldDigest, src).channels.lazada?.gross).toBe(4_000);
    const partial: WeekSources = {...src, lazadaLive: {fromDay: '2026-12-02', toDay: '2026-12-06', days: liveDays}};
    expect(weekMetrics(oldDigest, partial).channels.lazada?.revenue).toBe(4_000);
  });
  it('carries the live days\' Lazada fees for the tooltip (none when the days have no fee data)', () => {
    const fees = {sale: -50, shipping: -20, programs: -10, pendingOrders: 1, pendingGross: 120};
    const feeDays = liveDays.map((d) => ({...d, revenue: 620, gross: 700, fees}));
    const lz = weekMetrics(oldDigest, {...src, lazadaLive: {fromDay: '2026-11-02', toDay: '2026-12-06', days: feeDays}}).channels.lazada;
    expect(lz?.fees).toEqual({sale: -350, shipping: -140, programs: -70, pendingOrders: 7, pendingGross: 840});
    expect(weekMetrics(oldDigest, withLive).channels.lazada?.fees).toBeNull();
    expect(weekMetrics(oldDigest, src).channels.lazada).toMatchObject({fees: null, scRevenue: null, gross: 4_000});
  });
  it('a live week still adds up: Σ channel Net = the tile Net', () => {
    const m = weekMetrics(current, withLive);
    const t = weekTotals(m, WEEK_CHANNELS);
    const sum = WEEK_CHANNELS.reduce((a, c) => a + (m.channels[c] ? (revenueFor(m.channels[c]!, 'net') ?? 0) : 0), 0);
    expect(t.net).toBeCloseTo(sum, 2);
  });
});
