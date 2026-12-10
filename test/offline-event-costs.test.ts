// BHR-15: Sales → Compare channels → Net → Offline = POS net − event costs for the dates shown. A whole month takes its Event costs; part of a month
// takes its share by days and says so; a month whose Event costs is not in yet is named in a note. Gross never changes. Synthetic numbers only.
import {describe, expect, it} from 'vitest';
import {offlineEventCosts, type EventCostRow} from '../src/offline-event-costs';
import {revenueFor} from '../src/period-rollup';

const NOV_SPLIT: EventCostRow[] = [
  {month: '2026-11-01', metric: 'event_costs', amount: 79_700},
  {month: '2026-11-01', metric: 'event_rent', amount: 36_000}, {month: '2026-11-01', metric: 'event_manpower', amount: 28_000},
  {month: '2026-11-01', metric: 'event_drivers', amount: 9_500}, {month: '2026-11-01', metric: 'event_samples', amount: 6_200},
];

describe('offlineEventCosts', () => {
  it('a whole month that was split lists its 4 lines (the mockup: Nov 1–30)', () => {
    const c = offlineEventCosts(NOV_SPLIT, '2026-11-01', '2026-11-30')!;
    expect(c.total).toBe(79_700);
    expect(c.lines).toEqual([
      {label: 'Booth / venue rent', amount: 36_000, month: '2026-11-01'}, {label: 'Ditas & manpower', amount: 28_000, month: '2026-11-01'},
      {label: 'Transport', amount: 9_500, month: '2026-11-01'}, {label: 'Samples', amount: 6_200, month: '2026-11-01'},
    ]);
    expect(c.note).toBeNull();
    expect(revenueFor({revenue: 289_360, gross: 300_000, eventCosts: c}, 'net')).toBe(209_660);
    expect(revenueFor({revenue: 289_360, gross: 300_000, eventCosts: c}, 'gross')).toBe(300_000); // Gross unchanged
  });
  it('a whole month typed as one total is one line', () => {
    const c = offlineEventCosts([{month: '2026-09-01', metric: 'event_costs', amount: 48_000}], '2026-09-01', '2026-09-30')!;
    expect(c.lines).toEqual([{label: 'Event costs, Sep', amount: 48_000, month: '2026-09-01'}]);
  });
  it('part of a month takes its share by days; a month not in yet is named, and the note says the net is high for those days (Nov 16 – Dec 7)', () => {
    const c = offlineEventCosts(NOV_SPLIT, '2026-11-16', '2026-12-07')!;
    expect(c.lines).toEqual([
      {label: 'Event costs, Nov (15 of 30 days)', amount: 39_850, month: '2026-11-01'},
      {label: 'Event costs, Dec', amount: null, month: '2026-12-01'},
    ]);
    expect(c.total).toBe(39_850);
    expect(c.note).toBe('Dec 1–7 event costs are not in yet, so this net is high for those days. Fill Dec Event costs on the Health Report.');
    expect(revenueFor({revenue: 171_400, eventCosts: c}, 'net')).toBe(131_550);
  });
  it('several whole months: one line each; a share rounds to centavos', () => {
    const rows: EventCostRow[] = [{month: '2026-09-01', metric: 'event_costs', amount: 48_000}, {month: '2026-10-01', metric: 'event_costs', amount: 10_000}];
    const c = offlineEventCosts(rows, '2026-09-01', '2026-10-03')!;
    expect(c.lines).toEqual([{label: 'Event costs, Sep', amount: 48_000, month: '2026-09-01'}, {label: 'Event costs, Oct (3 of 31 days)', amount: 967.74, month: '2026-10-01'}]);
    expect(c.total).toBe(48_967.74);
  });
  it('a month split but still waiting (no Event costs stored) is not in yet, never a partial sum', () => {
    const c = offlineEventCosts([{month: '2026-11-01', metric: 'event_rent', amount: 36_000}], '2026-11-01', '2026-11-30')!;
    expect(c.total).toBe(0);
    expect(c.lines).toEqual([{label: 'Event costs, Nov', amount: null, month: '2026-11-01'}]);
    expect(c.note).toMatch(/^Nov 1–30 event costs are not in yet/);
  });
  it('days before the plan are not taken out, and the note says so; a range wholly before the plan has nothing to take out', () => {
    const c = offlineEventCosts([{month: '2026-08-01', metric: 'event_costs', amount: 3_100}], '2026-07-15', '2026-08-31')!;
    expect(c.lines).toEqual([{label: 'Event costs, Aug', amount: 3_100, month: '2026-08-01'}]);
    expect(c.note).toBe("Event costs start with the plan in Aug'26: days before it are not taken out.");
    expect(offlineEventCosts([], '2026-05-01', '2026-07-31')).toBeNull();
  });
  it('no plan data (mock mode, a failed read): null, and Offline net stays the POS net with no note', () => {
    expect(offlineEventCosts(null, '2026-11-01', '2026-11-30')).toBeNull();
    expect(revenueFor({revenue: 289_360, eventCosts: null}, 'net')).toBe(289_360);
    expect(revenueFor({revenue: 289_360}, 'net')).toBe(289_360);
  });
  it('a range across years names the months with their year', () => {
    const c = offlineEventCosts([{month: '2026-12-01', metric: 'event_costs', amount: 31_000}], '2026-12-01', '2027-01-10')!;
    expect(c.lines.map((l) => l.label)).toEqual(["Event costs, Dec'26", "Event costs, Jan'27"]);
    expect(c.note).toBe("Jan'27 1–10 event costs are not in yet, so this net is high for those days. Fill Jan'27 Event costs on the Health Report.");
  });
});

describe('Round 1 (review 1)', () => {
  it('All time: 3 or more months not in yet read as one span with a count, not a list (Minor 1)', () => {
    const c = offlineEventCosts([], '2026-08-01', '2026-11-30')!;
    expect(c.lines.map((l) => l.amount)).toEqual([null, null, null, null]); // the ⓘ table keeps one line per month
    expect(c.note).toBe('Aug 1 – Nov 30 event costs are not in yet (4 months), so this net is high for those days. Fill Aug–Nov Event costs on the Health Report.');
    // A gap in the middle splits the span; 1 or 2 months missing read as before.
    const gap = offlineEventCosts([{month: '2026-10-01', metric: 'event_costs', amount: 5_000}], '2026-08-01', '2026-12-10')!;
    expect(gap.note).toBe('Aug 1 – Sep 30 and Nov 1 – Dec 10 event costs are not in yet (4 months), so this net is high for those days. Fill Aug–Sep and Nov–Dec Event costs on the Health Report.');
    expect(offlineEventCosts([], '2026-08-01', '2026-09-30')!.note).toBe('Aug 1–31 and Sep 1–30 event costs are not in yet, so this net is high for those days. Fill Aug and Sep Event costs on the Health Report.');
  });

  it('Over time: each Offline bar on Revenue · Net is POS net − that month\'s event costs, as By channel; a month not in yet is a partial bar (Important 1)', async () => {
    const {withOfflineEventCosts} = await import('../src/offline-event-costs');
    const {bucketValue} = await import('../src/sales-range-series');
    const ch = (channel: 'offline' | 'website', revenue: number) => ({channel, revenue, orders: 10, units: null, aov: revenue / 10, gross: revenue + 1_000, status: 'ok' as const, notes: []});
    const OCT_SPLIT: EventCostRow[] = [
      {month: '2026-10-01', metric: 'event_costs', amount: 71_200},
      {month: '2026-10-01', metric: 'event_rent', amount: 30_000}, {month: '2026-10-01', metric: 'event_manpower', amount: 26_000},
      {month: '2026-10-01', metric: 'event_drivers', amount: 9_000}, {month: '2026-10-01', metric: 'event_samples', amount: 6_200},
    ];
    // Month buckets of Oct 1 – Nov 30: Oct split, Nov not in yet.
    const months = [['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30']].map(([fromDay, toDay]) => ({
      fromDay, toDay, label: fromDay, short: fromDay, clipped: false, channels: withOfflineEventCosts([ch('offline', 200_000), ch('website', 50_000)], OCT_SPLIT, fromDay, toDay),
    }));
    const today = '2026-12-07';
    const [oct, nov] = months.map((b) => bucketValue(b, 'revenue', ['offline', 'website'], today, 'net'));
    expect(oct).toEqual({v: 200_000 - 71_200 + 50_000, partial: false, why: null});
    expect(nov.v).toBe(250_000); // nothing to take out yet
    expect(nov.partial).toBe(true);
    expect(nov.why).toBe('Partial: Offline event costs are not in yet.');
    // Gross, orders and AOV never change; Offline switched off = no event costs and no reason.
    expect(bucketValue(months[0], 'revenue', ['offline'], today, 'gross').v).toBe(201_000);
    expect(bucketValue(months[0], 'aov', ['offline'], today, 'net').v).toBe(20_100); // AOV = Gross ÷ orders (owner 2026-12-10), never after event costs
    expect(bucketValue(months[1], 'revenue', ['website'], today, 'net')).toEqual({v: 50_000, partial: false, why: null});
    // No plan data read: the channels are left as they were (POS net).
    expect(withOfflineEventCosts([ch('offline', 1)], null, '2026-10-01', '2026-10-31')[0]).not.toHaveProperty('eventCosts');
  });
});
