import {describe, expect, it} from 'vitest';
import {adsSeries, barHeightPct, channelsBySize, compareGroups, groupByChannel, missingNotes, roasScale, topPerChannel} from '../src/sales-week-compare';
import type {ChannelWeek, WeekChannel, WeekMetrics, WeekSlot} from '../src/sales-week-totals';

const ch = (x: Partial<ChannelWeek>): ChannelWeek => ({revenue: null, orders: null, aov: null, units: null, adSpend: null, roas: null, ...x});
const week = (channels: Partial<Record<WeekChannel, ChannelWeek | null>>): WeekMetrics => ({
  from: 'f',
  to: 't',
  label: 'Nov 30 to Dec 6, 2026',
  channels: {shopee: null, lazada: null, website: null, offline: null, ...channels},
});
const slot = (m: WeekMetrics | null, i: number): WeekSlot => ({from: `f${i}`, to: `t${i}`, label: `w${i}`, metrics: m});

const prior = week({
  shopee: ch({revenue: 20_000, gross: 20_000, orders: 50, roas: 2.78}),
  lazada: ch({revenue: 10_000, gross: 11_000, roas: 3.13}),
  website: ch({revenue: 5_000, gross: 6_000}),
});
const cur = week({
  shopee: ch({revenue: 22_000, gross: 22_000, orders: 54, adSpend: 6_818, roas: 3.34}),
  lazada: ch({revenue: 9_000, gross: 9_561, roas: 2.78}),
  website: ch({revenue: 9_600, gross: null}),
  offline: ch({revenue: 90_000, gross: 95_000, eventCosts: {total: 2_500, lines: [], note: null} as unknown as ChannelWeek['eventCosts']}),
});
const series = [slot(null, 0), slot(null, 1), slot(null, 2), slot(prior, 3), slot(cur, 4)];

describe('compareGroups', () => {
  it('Both: a gross and a net bar per channel on one shared scale (the biggest bar of either kind)', () => {
    const {groups, max} = compareGroups(series, 'revenue', 'both');
    expect(groups.map((g) => g.channel)).toEqual(['shopee', 'lazada', 'website', 'offline']);
    const off = groups.find((g) => g.channel === 'offline')!;
    // Offline Net is after event costs, the same Net as the tiles.
    expect(off.bars).toEqual([{kind: 'gross', value: 95_000}, {kind: 'net', value: 87_500}]);
    expect(max).toBe(95_000);
    expect(groups.find((g) => g.channel === 'website')!.bars[0]).toEqual({kind: 'gross', value: null});
  });

  it('Gross and Net each give one bar; the per-channel change follows the chosen basis', () => {
    const net = compareGroups(series, 'revenue', 'net').groups.find((g) => g.channel === 'lazada')!;
    expect(net.bars).toEqual([{kind: 'net', value: 9_000}]);
    expect(net.change).toBeCloseTo(-10);
    const gross = compareGroups(series, 'revenue', 'gross').groups.find((g) => g.channel === 'lazada')!;
    expect(gross.change).toBeCloseTo(((9_561 - 11_000) / 11_000) * 100);
  });

  it('Website and Offline read "No ads" on Ad spend and ROAS; a marketplace with no figure is "—" (null)', () => {
    const {groups} = compareGroups(series, 'adSpend', 'both');
    expect(groups.filter((g) => g.noAds).map((g) => g.channel)).toEqual(['website', 'offline']);
    expect(groups.find((g) => g.channel === 'lazada')!.bars).toEqual([{kind: 'value', value: null}]);
    expect(groups.find((g) => g.channel === 'website')!.change).toBeNull();
  });

  it('no change without a week before', () => {
    const {groups} = compareGroups([slot(cur, 0)], 'orders', 'both');
    expect(groups[0].change).toBeNull();
  });
});

describe('barHeightPct', () => {
  it('scales to the max, keeps a stub for 0 or below, and 0 for a missing value', () => {
    expect(barHeightPct(50, 100)).toBe(50);
    expect(barHeightPct(100, 100)).toBe(100);
    expect(barHeightPct(0.1, 100)).toBe(1.5);
    expect(barHeightPct(-300, 100)).toBe(1.5);
    expect(barHeightPct(null, 100)).toBe(0);
  });
});

describe('missingNotes', () => {
  it('says why each "—" is there', () => {
    const both = compareGroups(series, 'revenue', 'both').groups;
    expect(missingNotes(both, 'revenue', {websiteGross: 'could not read the week’s website orders'})).toEqual(['Website gross: could not read the week’s website orders.']);
    const units = compareGroups(series, 'units', 'both').groups;
    expect(missingNotes(units, 'units')).toEqual(['Shopee units need every day of the week in its imported daily report.', 'No units for Lazada, Website, Offline this week.']);
    expect(missingNotes(compareGroups(series, 'roas', 'both').groups, 'roas')).toEqual([]);
    expect(missingNotes(compareGroups(series, 'aov', 'both').groups, 'aov')).toEqual(['No AOV for Shopee, Lazada, Website, Offline this week.']);
  });
});

describe('ads line', () => {
  it('adsSeries reads ROAS per week for Shopee and Lazada, null for a week not loaded', () => {
    expect(adsSeries(series)).toEqual([
      {channel: 'shopee', values: [null, null, null, 2.78, 3.34]},
      {channel: 'lazada', values: [null, null, null, 3.13, 2.78]},
    ]);
  });
  it('roasScale rounds to half pesos like the mock (₱2.0 to ₱3.5) and widens its step for big ranges', () => {
    expect(roasScale([2.39, 2.67, 3.34, 2.56, null])).toEqual({min: 2, max: 3.5, ticks: [2, 2.5, 3, 3.5]});
    expect(roasScale([0.4, 9.8])!.ticks).toEqual([0, 5, 10]);
    expect(roasScale([3, 3])).toEqual({min: 2.5, max: 3.5, ticks: [2.5, 3, 3.5]});
    expect(roasScale([null])).toBeNull();
  });
});

describe('top actions', () => {
  const items = [
    {channel: 'shopee' as const, id: 's1'},
    {channel: 'shopee' as const, id: 's2'},
    {channel: 'lazada' as const, id: 'l1'},
    {channel: 'website' as const, id: 'w1'},
    {channel: 'website' as const, id: 'w2'},
  ];
  it('orders channels by Net revenue, biggest first', () => {
    expect(channelsBySize(cur, ['shopee', 'lazada', 'website', 'offline'])).toEqual(['offline', 'shopee', 'website', 'lazada']);
  });
  it('takes the first action of each channel, biggest channel first, 3 at most', () => {
    const order = channelsBySize(cur, ['shopee', 'lazada', 'website', 'offline']);
    expect(topPerChannel(items, order).map((x) => x.id)).toEqual(['s1', 'w1', 'l1']);
    expect(topPerChannel(items, ['website'], 3).map((x) => x.id)).toEqual(['w1']);
  });
  it('groups every action by channel in the same order', () => {
    const g = groupByChannel(items, ['website', 'shopee', 'lazada', 'offline']);
    expect(g.map((x) => [x.channel, x.items.length])).toEqual([['website', 2], ['shopee', 2], ['lazada', 1]]);
  });
});
