// SALES-WEEK-01 W6: the range view drawn with the week view's blocks. The adapters must keep one basis: tile Net = Σ Compare channels Net
// (Offline after event costs), the change only vs a fairly comparable span before, and the 5 bars = the last 5 weeks inside the span.
import {describe, expect, it} from 'vitest';
import type {ChannelPeriod} from '../src/period-rollup';
import type {SalesRangeView} from '../src/sales-range';
import type {SeriesBucket} from '../src/sales-range-series';
import type {ChannelAds} from '../src/span-windows';
import {weekTotals, pctChange} from '../src/sales-week-totals';
import {compareGroups} from '../src/sales-week-compare';
import {rangeAdsSlots, rangeBarSlots, rangeCompareSeries, rangeMetrics, rangePrior, rangeProducts, spanSteps} from '../src/sales-range-week';

const ch = (channel: ChannelPeriod['channel'], revenue: number | null, orders: number | null, extra: Partial<ChannelPeriod> = {}): ChannelPeriod => ({channel, revenue, orders, units: null, aov: null, gross: revenue, status: revenue == null ? 'no_data' : 'ok', notes: [], ...extra});
const ads = (channel: 'shopee' | 'lazada', windows: {from: string; to: string; spend: number; roas: number | null}[] = []): ChannelAds =>
  ({channel, spend: windows.length ? windows.reduce((s, w) => s + w.spend, 0) : null, roas: windows[0]?.roas ?? null, windows: windows.map((w) => ({...w, label: `${w.from} to ${w.to}`})), skipped: [], status: windows.length ? 'ok' : 'none', notes: [], warnings: []}) as ChannelAds;

const costs = {total: 1500, lines: [], note: null};
const cur = [ch('shopee', 50_000, 100), ch('lazada', 20_000, 40, {gross: 22_000}), ch('website', 10_000, 20), ch('offline', 8_000, 16, {gross: 9_000, eventCosts: costs})];
const prev = [ch('shopee', 40_000, 80), ch('lazada', 20_000, 50, {gross: 21_000}), ch('website', 10_000, 25), ch('offline', 4_000, 8, {gross: 4_500})];

function view(over: Partial<SalesRangeView> = {}): SalesRangeView {
  return {
    fromDay: '2026-11-02',
    toDay: '2026-11-29',
    label: 'Nov 2 to Nov 29, 2026',
    dayCount: 28,
    all: false,
    snap: null,
    bounds: {min: '2026-06-01', max: '2026-12-10'},
    channels: cur,
    totals: {revenue: null, orders: null, aov: null, units: null},
    ads: {shopee: ads('shopee', [{from: '2026-11-02', to: '2026-11-08', spend: 1000, roas: 4}]), lazada: ads('lazada'), total: {spend: 1000, roas: 4, tag: {kind: 'ex', text: '1 full window'}}},
    products: {website: [{title: 'Web A', revenue: 500, units: 5}], shopee: {channel: 'shopee', products: [{title: 'S small', revenue: 10, units: 1}, {title: 'S big', revenue: 90, units: 9}], windows: [{from: 'a', to: 'b', label: 'x'}, {from: 'c', to: 'd', label: 'y'}], skipped: [], status: 'ok', approximate: true, notes: [], warnings: []}, lazada: {channel: 'lazada', products: [], windows: [], skipped: [], status: 'none', approximate: false, notes: ['No Lazada product list for these dates.'], warnings: []}},
    previous: {fromDay: '2026-10-05', toDay: '2026-11-01', label: 'Oct 5 to Nov 1, 2026', channels: prev, ads: {shopee: ads('shopee'), lazada: ads('lazada')}},
    series: {week: [], month: []},
    recentWeeks: [],
    notes: [],
    sources: [],
    ...over,
  } as SalesRangeView;
}

describe('rangeMetrics → tiles', () => {
  it('tile Net equals Σ Compare channels Net (Offline after event costs)', () => {
    const v = view();
    const m = rangeMetrics(v, v.ads);
    const tile = weekTotals(m, ['shopee', 'lazada', 'website', 'offline']);
    const {groups} = compareGroups(rangeCompareSeries(v), 'revenue', 'net');
    const sumNet = groups.reduce((s, g) => s + (g.bars[0].value ?? 0), 0);
    expect(tile.net).toBe(86_500); // 50k + 20k + 10k + (8k − 1.5k)
    expect(sumNet).toBe(tile.net);
    expect(tile.gross).toBe(91_000);
    expect(tile.orders).toBe(176);
  });

  it('carries the span ads per marketplace and none for Website / Offline', () => {
    const m = rangeMetrics(view(), view().ads);
    expect(m.channels.shopee?.adSpend).toBe(1000);
    expect(m.channels.shopee?.roas).toBe(4);
    expect(m.channels.website?.adSpend).toBeNull();
  });

  it('a channel with no revenue is left out (null), not zero', () => {
    const m = rangeMetrics({...view(), channels: [ch('shopee', 100, 1), ch('website', null, null)]});
    expect(m.channels.website).toBeNull();
    expect(m.channels.offline).toBeNull();
  });
});

describe('the change vs the span before', () => {
  it('compares when both spans are fully covered and the span ended before today', () => {
    const v = view();
    expect(rangePrior(v, ['shopee', 'lazada', 'website', 'offline']).ok).toBe(true);
    const now = weekTotals(rangeMetrics(v), ['shopee']);
    const before = weekTotals(rangeMetrics(v.previous!), ['shopee']);
    expect(pctChange(now.net, before.net)).toBe(25);
  });

  it('gives no change, with the reason, when a channel is only partly covered or the span reaches today', () => {
    const partly = view({channels: [...cur.slice(0, 3), {...cur[3], status: 'partial'}]});
    expect(rangePrior(partly, ['offline'])).toEqual({ok: false, reason: expect.stringContaining('Offline')});
    expect(rangePrior(view({toDay: '2026-12-10'}), ['shopee']).ok).toBe(false);
  });

  it('All time has no span before and no reason line', () => {
    expect(rangePrior(view({all: true, previous: null}), ['shopee'])).toEqual({ok: false, reason: null});
  });

  it('Compare channels: per-channel change only for channels fully covered in both spans', () => {
    const v = view({channels: [...cur.slice(0, 3), {...cur[3], status: 'partial'}]});
    const {groups} = compareGroups(rangeCompareSeries(v), 'revenue', 'net');
    expect(groups.find((g) => g.channel === 'shopee')?.change).toBe(25);
    expect(groups.find((g) => g.channel === 'offline')?.change).toBeNull();
  });

  it('no span before: Compare channels gets the span alone (no change)', () => {
    const {groups} = compareGroups(rangeCompareSeries(view({previous: null})), 'orders', 'net');
    expect(groups.every((g) => g.change === null)).toBe(true);
  });
});

describe('rangeBarSlots', () => {
  const bucket = (fromDay: string, toDay: string, clipped = false): SeriesBucket => ({fromDay, toDay, label: `${fromDay} to ${toDay}`, short: fromDay, clipped, channels: [ch('shopee', 100, 1)]});
  it('keeps the last 5 weeks, oldest first, and flags a week cut short or reaching today as partial', () => {
    const weeks = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'].map((d, i, all) => bucket(d, i === all.length - 1 ? '2026-12-10' : d, i === all.length - 1));
    const slots = rangeBarSlots(weeks, '2026-12-10');
    expect(slots.map((s) => s.from)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(slots.map((s) => Boolean(s.partial))).toEqual([false, false, false, false, true]);
    expect(weekTotals(slots[0].metrics, ['shopee']).net).toBe(100);
  });
});

describe('rangeAdsSlots', () => {
  it('one point per ad window, last 5, both channels on the same window start', () => {
    const w = (from: string, roas: number) => ({from, to: from, spend: 10, roas});
    const s = ads('shopee', ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09'].map((d, i) => w(d, i + 1)));
    const l = ads('lazada', [w('2026-11-09', 7)]);
    const slots = rangeAdsSlots({shopee: s, lazada: l});
    expect(slots).toHaveLength(5);
    expect(slots[0].from).toBe('2026-10-12');
    expect(slots[4].metrics?.channels.shopee?.roas).toBe(6);
    expect(slots[4].metrics?.channels.lazada?.roas).toBe(7);
    expect(slots[0].metrics?.channels.lazada).toBeNull();
  });
});

describe('rangeProducts', () => {
  it('sorts by revenue and says when a merged list is approximate; empty lists carry their reason', () => {
    const v = view();
    expect(rangeProducts(v, 'shopee').items.map((p) => p.title)).toEqual(['S big', 'S small']);
    expect(rangeProducts(v, 'shopee').note).toMatch(/Approximate: merged from 2 export windows/);
    expect(rangeProducts(v, 'lazada')).toEqual({items: [], note: 'No Lazada product list for these dates.'});
    expect(rangeProducts(v, 'offline').items).toEqual([]);
  });
});

describe('spanSteps', () => {
  it('steps by the span length, inside the data', () => {
    expect(spanSteps('2026-11-01', '2026-11-30', {min: '2026-06-01', max: '2026-12-10'})).toEqual({prev: {fromDay: '2026-10-02', toDay: '2026-10-31'}, next: null});
    expect(spanSteps('2026-11-02', '2026-11-08', {min: '2026-11-01', max: '2026-12-10'})).toEqual({prev: null, next: {fromDay: '2026-11-09', toDay: '2026-11-15'}});
  });
});
