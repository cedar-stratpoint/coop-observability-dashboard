import {describe, expect, it} from 'vitest';
import {openingMonth} from '../src/calendar-month';

describe('openingMonth', () => {
  const bounds = {today: '2026-12-10', min: '2026-07-13', max: '2026-12-10'};
  it('opens on the current month when nothing is picked, not the first month with data', () => {
    expect(openingMonth({start: null, end: null}, bounds)).toBe('2026-12');
  });
  it('opens on the picked range’s end month (or its start when only a start is picked)', () => {
    expect(openingMonth({start: '2026-09-28', end: '2026-10-04'}, bounds)).toBe('2026-10');
    expect(openingMonth({start: '2026-08-03', end: null}, bounds)).toBe('2026-08');
  });
  it('keeps the opening month inside min..max', () => {
    // The browser's local day can be a day past PH "today" (max): still opens on max's month.
    expect(openingMonth({start: null, end: null}, {today: '2027-01-01', min: '2026-07-13', max: '2026-12-31'})).toBe('2026-12');
    expect(openingMonth({start: null, end: null}, {today: '2026-05-01', min: '2026-07-13'})).toBe('2026-07');
    expect(openingMonth({start: null, end: null}, {today: '2026-12-10'})).toBe('2026-12');
  });
});
