import {describe, expect, it} from 'vitest';
import {leadSplitByMonth} from '../src/plan-leads';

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
