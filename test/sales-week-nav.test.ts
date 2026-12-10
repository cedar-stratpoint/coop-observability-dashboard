import {describe, expect, it} from 'vitest';
import {channelsFor, choiceFor, customRangeHref, readChannelChoice, salesWeekHref, salesWeeks, weekLabel, weekNeighbours} from '../src/sales-week-nav';

// PH weeks Mon–Sun stored as UTC instants: Mon 00:00 PHT = Sun 16:00Z; window_to is the exclusive next Monday.
const row = (from: string, to: string, label = '') => ({window_from: from, window_to: to, digest: {window: {label, from, to}}});
const W1 = row('2026-11-15T16:00:00.000Z', '2026-11-22T16:00:00.000Z'); // Nov 16 to 22
const W2 = row('2026-11-22T16:00:00.000Z', '2026-11-29T16:00:00.000Z'); // Nov 23 to 29
const W3 = row('2026-11-29T16:00:00.000Z', '2026-12-06T16:00:00.000Z'); // Nov 30 to Dec 6
const MONTH = row('2026-10-31T16:00:00.000Z', '2026-11-30T16:00:00.000Z'); // November

describe('salesWeeks', () => {
  it('lists weekly digests newest first, without monthly periods or duplicates', () => {
    const weeks = salesWeeks([W1, MONTH, W3, W2, W3]);
    expect(weeks.map((w) => w.from)).toEqual([W3.window_from, W2.window_from, W1.window_from]);
  });
  it('labels a week in words and carries its PH days', () => {
    const [w] = salesWeeks([W3]);
    expect(w.label).toBe('Nov 30 to Dec 6, 2026');
    expect([w.fromDay, w.toDay]).toEqual(['2026-11-30', '2026-12-06']);
  });
  it('is empty with no archive', () => {
    expect(salesWeeks([])).toEqual([]);
  });
});

describe('weekLabel', () => {
  it('names both years across New Year', () => {
    expect(weekLabel(row('2026-12-27T16:00:00.000Z', '2027-01-03T16:00:00.000Z'))).toBe('Dec 28, 2026 to Jan 3, 2027');
  });
});

describe('weekNeighbours', () => {
  const weeks = salesWeeks([W1, W2, W3]);
  it('steps to the older and newer week', () => {
    const n = weekNeighbours(weeks, W2.window_from);
    expect(n.prev?.from).toBe(W1.window_from);
    expect(n.next?.from).toBe(W3.window_from);
  });
  it('has no next on the newest week and no prev on the oldest', () => {
    expect(weekNeighbours(weeks, W3.window_from).next).toBeNull();
    expect(weekNeighbours(weeks, W1.window_from).prev).toBeNull();
  });
  it('steps from a period that is not in the list (a month) by date', () => {
    const n = weekNeighbours(weeks, MONTH.window_from);
    expect(n.prev).toBeNull();
    expect(n.next?.from).toBe(W1.window_from);
  });
});

describe('channel choice', () => {
  it('reads ?channel=, unknown or missing as all', () => {
    expect(readChannelChoice('lazada')).toBe('lazada');
    expect(readChannelChoice('all')).toBe('all');
    expect(readChannelChoice('nope')).toBe('all');
    expect(readChannelChoice(null)).toBe('all');
  });
  it('maps a choice to the channels it selects and back', () => {
    expect(channelsFor('all')).toEqual(['shopee', 'lazada', 'website', 'offline']);
    expect(channelsFor('website')).toEqual(['website']);
    expect(choiceFor(['website'])).toBe('website');
    expect(choiceFor(['shopee', 'lazada'])).toBe('all');
  });
});

describe('links', () => {
  it('always names the week and the channel', () => {
    expect(salesWeekHref(W3.window_from, 'shopee')).toBe('/?channel=shopee&week=2026-11-29T16%3A00%3A00.000Z');
    expect(salesWeekHref(W3.window_from, 'all')).toBe('/?channel=all&week=2026-11-29T16%3A00%3A00.000Z');
  });
  it('opens Custom range on the week\'s days, which app/page.tsx reads as the range view', () => {
    const [w] = salesWeeks([W3]);
    expect(customRangeHref(w, 'offline')).toBe('/?channel=offline&from=2026-11-30&to=2026-12-06');
  });
});
