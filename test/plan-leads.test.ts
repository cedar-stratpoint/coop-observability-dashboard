import {describe, expect, it} from 'vitest';
import {leadSplitByMonth, leadsShown} from '../src/plan-leads';

const p = (email: string | null, mobile: string | null = null, instagram: string | null = null) => ({email, instagram, mobile});
const M = ['2026-11-01', '2026-12-01'];

describe('leadSplitByMonth', () => {
  it('counts booth and PawSport by Manila month', () => {
    const r = leadSplitByMonth(M, [{person: p('a@x.com'), at: '2026-11-30T17:00:00Z'}], [{person: p('b@x.com'), at: '2026-11-05T02:00:00Z'}]);
    expect(r).toMatchObject({booth: [0, 1], pawsport: [1, 0]}); // Nov 30 17:00Z = Dec 1 in Manila
  });
  it('counts a person once, under their earliest record', () => {
    const r = leadSplitByMonth(M,
      [{person: p('a@x.com'), at: '2026-11-05T02:00:00Z'}, {person: p('A@x.com'), at: '2026-12-05T02:00:00Z'}],
      [{person: p('a@x.com', '09171234567'), at: '2026-12-06T02:00:00Z'}]);
    expect(r).toEqual({booth: [1, 0], pawsport: [0, 0], boothOwn: [1, 0], pawsportOwn: [0, 1]}); // PawSport alone still counts them
  });
  it('a PawSport first, then a booth spin, counts as PawSport', () => {
    const r = leadSplitByMonth(M, [{person: p(null, '9171234567'), at: '2026-12-05T02:00:00Z'}], [{person: p('a@x.com', '+639171234567'), at: '2026-11-05T02:00:00Z'}]);
    expect(r).toEqual({booth: [0, 0], pawsport: [1, 0], boothOwn: [0, 1], pawsportOwn: [1, 0]});
  });
  it('one phone, two different emails = two people (RET-17)', () => {
    const r = leadSplitByMonth(M, [{person: p('a@x.com', '9171234567'), at: '2026-11-05T02:00:00Z'}, {person: p('b@x.com', '9171234567'), at: '2026-11-06T02:00:00Z'}], []);
    expect(r).toMatchObject({booth: [2, 0], pawsport: [0, 0]});
  });
  it('joins a chain: email links A to B, the handle links B to C', () => {
    const r = leadSplitByMonth(M, [
      {person: p('a@x.com'), at: '2026-11-01T02:00:00Z'},
      {person: p('a@x.com', null, 'mimi'), at: '2026-11-02T02:00:00Z'},
      {person: p(null, null, '@Mimi'), at: '2026-11-03T02:00:00Z'},
    ], []);
    expect(r?.booth).toEqual([1, 0]);
  });
  it('a record with no key counts on its own; one with no time is left out', () => {
    const r = leadSplitByMonth(M, [{person: p(null), at: '2026-11-05T02:00:00Z'}, {person: p(null), at: '2026-11-05T02:00:00Z'}], [{person: p('z@x.com'), at: null}]);
    expect(r).toEqual({booth: [2, 0], pawsport: [0, 0], boothOwn: [2, 0], pawsportOwn: [0, 0]});
  });
  it('PawSport unread is null, never zeros; nothing at all is null', () => {
    expect(leadSplitByMonth(M, [{person: p('a@x.com'), at: '2026-11-05T02:00:00Z'}], null)).toEqual({booth: [1, 0], pawsport: null, boothOwn: [1, 0], pawsportOwn: null});
    expect(leadSplitByMonth(M, [], null)).toBeNull();
  });
});

describe('leadsShown (BHR-17)', () => {
  const past = [true, true, true, false]; // Oct, Nov, Dec, Jan
  const split = {booth: [5, 4, 3, 9], pawsport: [2, 1, 6, 8], boothOwn: [7, 6, 5, 9], pawsportOwn: [4, 3, 8, 8]};
  it('All: total adds booth and PawSport over the months so far and equals the series sum; the future month is null and not counted', () => {
    const r = leadsShown(split, 'all', past);
    expect(r.booth).toEqual([5, 4, 3, 0]);
    expect(r.pawsport).toEqual([2, 1, 6, 0]);
    expect(r.series).toEqual([7, 5, 9, null]);
    expect(r.total).toBe(21);
    expect(r.total).toBe(r.series.reduce<number>((t, v) => t + (v ?? 0), 0));
  });
  it('Booth uses boothOwn, PawSport uses pawsportOwn', () => {
    expect(leadsShown(split, 'booth', past)).toMatchObject({booth: [7, 6, 5, 0], pawsport: null, series: [7, 6, 5, null], total: 18});
    expect(leadsShown(split, 'pawsport', past)).toMatchObject({booth: null, pawsport: [4, 3, 8, 0], series: [4, 3, 8, null], total: 15});
  });
  it('PawSport unread: All is booth only', () => {
    const r = leadsShown({...split, pawsport: null, pawsportOwn: null}, 'all', past);
    expect(r).toMatchObject({pawsport: null, series: [5, 4, 3, null], total: 12});
  });
});
