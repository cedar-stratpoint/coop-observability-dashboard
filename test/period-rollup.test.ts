import {describe, expect, it} from 'vitest';
import {buckets, dayRuns, grossGapNotes, revenueFor, rollupChannels, type RollupChannel, type RollupInput} from '../src/period-rollup';
import {line, mkOrder} from './support/skill-eval-fixtures';
import {cmp, digestRow, phMidnight, series, SEPTEMBER_EXPECTED, SEPTEMBER_ROWS} from './support/channel-report-fixture';

const input = (over: Partial<RollupInput>): RollupInput => ({
  fromDay: '2026-09-01', toDay: '2026-09-30', channels: ['shopee', 'lazada'], granularity: 'total', digests: SEPTEMBER_ROWS, website: null, offline: null, ...over,
});
const one = (over: Partial<RollupInput>, c: RollupChannel) => rollupChannels(input(over))[0].channels.find((x) => x.channel === c)!;

describe('F.6 test 1: overlapping digests, newest wins per channel and day, nothing double counted', () => {
  it('21 to 27 Sep is in two digests: the newer one counts, once', () => {
    expect(one({fromDay: '2026-09-21', toDay: '2026-09-27'}, 'shopee')).toMatchObject({revenue: 8400, orders: 21, units: 28, aov: 400, status: 'ok', notes: ['Shopee: per-day sales from digests Sep 21 to Sep 27, 2026 (every day covered).']});
  });
  it('a newer digest without this channel\'s daily does not hide an older one that has it', () => {
    const newer = digestRow(phMidnight('2026-09-21'), phMidnight('2026-09-28'), '2026-09-29T00:00:00.000Z', {daily: {shopee: series('2026-09-21', '2026-09-27', 1300, 3, 4)}});
    const digests = [newer, ...SEPTEMBER_ROWS];
    expect(one({fromDay: '2026-09-21', toDay: '2026-09-27', digests}, 'shopee')).toMatchObject({revenue: 9100});
    expect(one({fromDay: '2026-09-21', toDay: '2026-09-27', digests}, 'lazada')).toMatchObject({revenue: 11200, orders: 28});
  });
  it('a covered day with no sales is a zero, not a gap', () => {
    expect(one({fromDay: '2026-09-15', toDay: '2026-09-15'}, 'shopee')).toEqual({channel: 'shopee', revenue: 0, orders: 0, units: 0, aov: null, gross: 0, status: 'ok', notes: ['Shopee: per-day sales from digests Sep 1 to Sep 27, 2026 (every day covered).']});
  });
});

describe('F.6 test 2: PH day boundary and the exclusive end', () => {
  it('the window starting 2026-09-27T16:00Z begins on PH 28 Sep: 27 Sep comes from the week before', () => {
    expect(one({fromDay: '2026-09-27', toDay: '2026-09-27'}, 'shopee')).toMatchObject({revenue: 1200});
    expect(one({fromDay: '2026-09-28', toDay: '2026-09-28'}, 'shopee')).toMatchObject({revenue: 800});
  });
  it('the exclusive end 2026-10-04T16:00Z means 5 Oct is not covered', () => {
    expect(one({fromDay: '2026-10-05', toDay: '2026-10-05'}, 'shopee')).toMatchObject({revenue: null, status: 'no_data', notes: ['Shopee: no stored digest covers Oct 5, 2026.']});
  });
});

describe('F.6 test 3: AOV is recomputed from the sums, never averaged', () => {
  const uneven = [digestRow(phMidnight('2026-09-01'), phMidnight('2026-09-15'), '2026-09-15T01:00:00.000Z', {
    daily: {shopee: [{day: '2026-09-02', revenue: 1000, orders: 10, units: 10}, {day: '2026-09-09', revenue: 500, orders: 1, units: 1}]},
  })];
  it('two unequal weeks: 1500 / 11, not the mean of 100 and 500', () => {
    expect(one({fromDay: '2026-09-01', toDay: '2026-09-14', digests: uneven, channels: ['shopee']}, 'shopee')).toMatchObject({revenue: 1500, orders: 11, aov: 136.36});
    const weeks = rollupChannels(input({fromDay: '2026-09-01', toDay: '2026-09-14', digests: uneven, channels: ['shopee'], granularity: 'week'}));
    expect(weeks.map((b) => [b.label, b.channels[0].aov])).toEqual([['Sep 1 to Sep 6, 2026', 100], ['Sep 7 to Sep 13, 2026', 500], ['Sep 14, 2026', null]]);
  });
});

describe('F.6 test 4: gaps and windows from before `daily` existed', () => {
  it('a missing week and a pre-daily edge: the total covers the per-day days only and names the rest', () => {
    const s = one({fromDay: '2026-08-25', toDay: '2026-10-11'}, 'shopee');
    expect(s).toMatchObject({revenue: 33000, orders: 73, units: 99, aov: 452.05, status: 'partial'});
    expect(s.notes).toEqual([
      'Shopee: per-day sales from digests Sep 1 to Sep 27, 2026; Sep 21 to Sep 27, 2026; Sep 28 to Oct 4, 2026.',
      'Shopee: the totals cover Sep 1 to Oct 4, 2026 only.',
      'Shopee: no stored digest covers Oct 5 to Oct 11, 2026.',
      'Shopee: Aug 25 to Aug 31, 2026 are only in published windows that overlap or do not line up with these dates (Aug 1, 2026 08:00 to Sep 1, 2026 08:00 (PH time)), so they are not combinable.',
    ]);
  });
  it('August alone, in an 08:00 PH window and overlapping re-runs: not combinable, no figure', () => {
    const s = one({fromDay: '2026-08-01', toDay: '2026-08-31'}, 'lazada');
    expect(s).toMatchObject({revenue: null, orders: null, aov: null, status: 'not_combinable'});
    expect(s.notes[0]).toMatch(/^Lazada: Aug 1 to Aug 31, 2026 are only in published windows .*Jul 10, 2026 11:40 to Aug 9, 2026 11:40 \(PH time\).*so they are not combinable\./);
  });
  it('PH-aligned pre-daily windows that tile the missing days exactly are summed whole, and say so', () => {
    const digests = [
      digestRow(phMidnight('2026-09-08'), phMidnight('2026-09-15'), '2026-09-15T01:00:00.000Z', {daily: {shopee: series('2026-09-08', '2026-09-14', 100, 1, 1)}}),
      digestRow(phMidnight('2026-09-01'), phMidnight('2026-09-08'), '2026-09-08T01:00:00.000Z', {comparison: {shopee: cmp(2000, 4, 6)}}),
      digestRow(phMidnight('2026-09-15'), phMidnight('2026-09-22'), '2026-09-22T01:00:00.000Z', {comparison: {shopee: cmp(3000, 5, 7)}}),
    ];
    const s = one({fromDay: '2026-09-01', toDay: '2026-09-21', digests, channels: ['shopee']}, 'shopee');
    expect(s).toMatchObject({revenue: 5700, orders: 16, units: 20, aov: 356.25, status: 'ok'});
    expect(s.notes).toEqual(['Shopee: per-day sales from digests Sep 8 to Sep 14, 2026.', 'Shopee: Sep 1 to Sep 7, 2026; Sep 15 to Sep 21, 2026 come from whole published windows (Sep 1 to Sep 7, 2026; Sep 15 to Sep 21, 2026), not from per-day data.']);
  });
  it('a digest that stores an empty daily array for the channel covers its days as ok zeros', () => {
    const digests = [
      digestRow(phMidnight('2026-09-08'), phMidnight('2026-09-15'), '2026-09-15T01:00:00.000Z', {daily: {shopee: []}}),
      digestRow(phMidnight('2026-09-05'), phMidnight('2026-09-12'), '2026-09-12T01:00:00.000Z', {comparison: {shopee: cmp(2000, 4, 6)}}),
    ];
    expect(one({fromDay: '2026-09-08', toDay: '2026-09-14', digests, channels: ['shopee']}, 'shopee')).toEqual({channel: 'shopee', revenue: 0, orders: 0, units: 0, aov: null, gross: 0, status: 'ok', notes: ['Shopee: per-day sales from digests Sep 8 to Sep 14, 2026 (every day covered).']});
  });
  it('overlapping pre-daily windows are never summed', () => {
    const digests = [
      digestRow(phMidnight('2026-09-05'), phMidnight('2026-09-12'), '2026-09-12T01:00:00.000Z', {comparison: {shopee: cmp(2000, 4, 6)}}),
      digestRow(phMidnight('2026-09-01'), phMidnight('2026-09-08'), '2026-09-08T01:00:00.000Z', {comparison: {shopee: cmp(3000, 5, 7)}}),
    ];
    expect(one({fromDay: '2026-09-01', toDay: '2026-09-11', digests, channels: ['shopee']}, 'shopee')).toMatchObject({revenue: null, status: 'not_combinable'});
  });
});

describe('F.6 test 5: a month-boundary order at 23:59 PH', () => {
  it('23:59 PH on 30 Sep is September, 00:00 PH on 1 Oct is October, for Offline and Website alike', () => {
    const offline = {orders: [mkOrder('a', '2026-09-30T15:59:00Z', [line('P1', 'A', 1, 100)]), mkOrder('b', '2026-09-30T16:00:00Z', [line('P1', 'A', 2, 100)])], dataFrom: '2026-09-01', dataTo: '2026-10-01'};
    const website = {orders: [{createdAt: '2026-09-30T15:59:00Z', totalPrice: '300'}, {createdAt: '2026-09-30T16:00:00Z', totalPrice: '400'}], asOf: '2026-10-07T06:05:00Z'};
    const [sep, oct] = rollupChannels(input({fromDay: '2026-09-01', toDay: '2026-10-31', channels: ['website', 'offline'], granularity: 'month', website, offline}));
    expect([sep.label, oct.label]).toEqual(['Sep 1 to Sep 30, 2026', 'Oct 1 to Oct 31, 2026']);
    expect(sep.channels).toEqual([
      {channel: 'website', revenue: 300, orders: 1, units: null, aov: 300, gross: null, status: 'ok', notes: ['Website: live CRM orders as of Oct 7, 2026 14:05 (PH time).', 'Website: units unknown (CRM orders carry no line items).']},
      {channel: 'offline', revenue: 100, orders: 1, units: 1, aov: 100, gross: 100, status: 'ok', notes: []},
    ]);
    expect(oct.channels.map((c) => c.revenue)).toEqual([400, 200]);
  });
});

describe('F.6 test 6: one month against a hand-computed total (the golden "September report per channel")', () => {
  it('September 2026 per channel from the PROD-shaped digests', () => {
    const [b] = rollupChannels(input({}));
    expect(b.channels).toEqual([
      {channel: 'shopee', ...SEPTEMBER_EXPECTED.shopee, gross: SEPTEMBER_EXPECTED.shopee.revenue, status: 'ok', notes: ['Shopee: per-day sales from digests Sep 1 to Sep 27, 2026; Sep 21 to Sep 27, 2026; Sep 28 to Oct 4, 2026 (every day covered).']},
      {channel: 'lazada', ...SEPTEMBER_EXPECTED.lazada, gross: SEPTEMBER_EXPECTED.lazada.revenue, fees: null, scRevenue: null, status: 'ok', notes: ['Lazada: per-day sales from digests Sep 1 to Sep 27, 2026; Sep 21 to Sep 27, 2026; Sep 28 to Oct 4, 2026 (every day covered).']},
    ]);
  });
});

describe('edges', () => {
  it('Website not connected, CRM empty, POS not loaded, POS starting late, digests unreadable: honest notes, never a false zero', () => {
    const get = (over: Partial<RollupInput>, c: RollupChannel) => one({channels: [c], ...over}, c);
    expect(get({}, 'website')).toMatchObject({revenue: null, status: 'not_connected', notes: ['Website: the website CRM is not connected, so there are no Website figures.']});
    expect(get({website: {orders: [], asOf: '2026-10-07T06:05:00Z'}}, 'website')).toMatchObject({revenue: null, status: 'no_data'});
    expect(get({}, 'offline')).toMatchObject({revenue: null, status: 'not_connected'});
    const late = {orders: [mkOrder('c', '2026-09-10T02:00:00Z', [line('P1', 'A', 1, 100)]), mkOrder('v', '2026-09-11T02:00:00Z', [line('P1', 'A', 1, 999)], {status: 'voided'})], dataFrom: '2026-09-07', dataTo: '2026-09-27'};
    expect(get({offline: late}, 'offline')).toMatchObject({revenue: 100, orders: 1, status: 'partial', notes: ['Offline: POS data starts Sep 7, 2026; the days before it have no POS data.']});
    expect(get({digests: null}, 'shopee')).toMatchObject({revenue: null, status: 'not_connected', notes: ['Shopee: the stored digests are not available right now.']});
  });
  it('buckets: weeks Monday to Sunday and calendar months, clipped to the range; day runs', () => {
    expect(buckets('2026-09-15', '2026-11-10', 'month')).toEqual([['2026-09-15', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-10']]);
    expect(buckets('2026-08-31', '2026-09-13', 'week')).toEqual([['2026-08-31', '2026-09-06'], ['2026-09-07', '2026-09-13']]);
    expect(dayRuns(['2026-09-03', '2026-09-01', '2026-09-02', '2026-09-05'])).toBe('Sep 1 to Sep 3, 2026; Sep 5, 2026');
  });
});

describe('SALES-GN-01: gross next to net (revenue)', () => {
  const disc = (id: string, at: string, subtotal: number, discount: number, status = 'completed') => ({...mkOrder(id, at, [line('P1', 'A', 1, subtotal)], {status}), subtotal, discount, total: subtotal - discount});
  const offline = {orders: [disc('a', '2026-09-02T02:00:00Z', 500, 50), disc('b', '2026-09-03T02:00:00Z', 300, 0), disc('v', '2026-09-04T02:00:00Z', 900, 100, 'voided')], dataFrom: '2026-09-01', dataTo: '2026-09-30'};
  const lines = (arr: object[]) => JSON.stringify(arr);
  const website = {orders: [
    {createdAt: '2026-09-02T02:00:00Z', totalPrice: '380', lineItems: lines([{title: 'Beef', quantity: 2, price: '150', total_discount: '20'}, {title: 'Grass', quantity: 1, price: '100'}])},
    {createdAt: '2026-09-09T02:00:00Z', totalPrice: '135.5', lineItems: lines([{title: 'Grass', quantity: 1, price: '150.50', discount_allocations: [{amount: '15'}]}])},
  ], asOf: '2026-10-07T06:05:00Z'};
  const all = (over: Partial<RollupInput> = {}) => rollupChannels(input({channels: ['shopee', 'lazada', 'website', 'offline'], website, offline, ...over}));

  it('Offline gross = summed POS subtotal of non-voided orders; Website gross = line price x quantity', () => {
    const [b] = all();
    const by = Object.fromEntries(b.channels.map((c) => [c.channel, c]));
    expect(by.offline).toMatchObject({revenue: 750, gross: 800});
    expect(by.website).toMatchObject({revenue: 515.5, gross: 550.5});
  });
  it('Shopee and Lazada gross is their stored revenue when no My Orders day is in the dates (their own sales totals; owner 2026-12-04 / 12-07; Shopee order days: test/shopee-orders-sales.test.ts)', () => {
    for (const granularity of ['total', 'week', 'month'] as const)
      for (const b of all({granularity}))
        for (const ch of ['shopee', 'lazada'] as const) {
          const c = b.channels.find((x) => x.channel === ch)!;
          expect(c.gross).toBe(c.revenue);
        }
    expect(all()[0].channels.find((c) => c.channel === 'lazada')!.gross).toBe(SEPTEMBER_EXPECTED.lazada.revenue);
  });
  it('negative: Net equals today\'s revenue for every channel, in every bucket and granularity', () => {
    for (const granularity of ['total', 'week', 'month'] as const) {
      const withGross = all({granularity});
      for (const b of withGross) for (const c of b.channels) expect(revenueFor(c, 'net')).toBe(c.revenue);
    }
    // and today's figures themselves did not move: the golden September numbers still hold
    const [b] = all();
    expect(b.channels.find((c) => c.channel === 'shopee')!.revenue).toBe(SEPTEMBER_EXPECTED.shopee.revenue);
    expect(b.channels.find((c) => c.channel === 'lazada')!.revenue).toBe(SEPTEMBER_EXPECTED.lazada.revenue);
  });
  it('gross buckets add up to the gross total (weeks and months)', () => {
    const total = all()[0].channels;
    for (const granularity of ['week', 'month'] as const) {
      const bs = all({granularity});
      for (const ch of ['website', 'offline'] as const) {
        const sum = bs.reduce((s, b) => s + (b.channels.find((c) => c.channel === ch)!.gross ?? 0), 0);
        expect(Math.round(sum * 100) / 100).toBe(total.find((c) => c.channel === ch)!.gross);
      }
    }
  });
  it('a website order without readable lines makes that bucket\'s gross unknown, not a smaller number', () => {
    const w = {...website, orders: [...website.orders, {createdAt: '2026-09-03T02:00:00Z', totalPrice: '99'}]};
    const weeks = all({website: w, granularity: 'week'});
    const gross = weeks.map((b) => b.channels.find((c) => c.channel === 'website')!.gross);
    expect(gross[0]).toBeNull(); // Sep 1 to Sep 6 has the unreadable order
    expect(gross[1]).toBe(150.5); // Sep 7 to Sep 13 is fine
  });
  it('gap notes: only a channel with revenue but no gross says so; a channel with revenue but no gross says so', () => {
    const [b] = all({website: {...website, orders: [{createdAt: '2026-09-03T02:00:00Z', totalPrice: '99'}]}});
    expect(grossGapNotes(b.channels)).toEqual(['Website gross: not available for these dates (some orders have no line items).']);
    expect(grossGapNotes(b.channels.filter((c) => c.channel === 'offline'))).toEqual([]);
    expect(grossGapNotes([{channel: 'lazada', revenue: 1, gross: 1}])).toEqual([]);
  });
});
