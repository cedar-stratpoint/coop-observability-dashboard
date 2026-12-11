import {describe, expect, it} from 'vitest';
import {firstIsoDate, isoPeriod, toIsoDate} from '../src/period-date';

describe('toIsoDate', () => {
  it('keeps ISO dates', () => {
    expect(toIsoDate('2024-10-16')).toBe('2024-10-16');
    expect(toIsoDate('2024/10/1')).toBe('2024-10-01');
  });
  it('reads month-first numeric dates', () => {
    expect(toIsoDate('10/16/2026')).toBe('2026-10-16');
    expect(toIsoDate('10-31-24')).toBe('2024-10-31');
    expect(toIsoDate(' 9.1.2024 ')).toBe('2024-09-01');
  });
  it('reads written months', () => {
    expect(toIsoDate('SEPTEMBER 16, 2026')).toBe('2026-09-16');
    expect(toIsoDate('Oct 16 2024')).toBe('2024-10-16');
    expect(toIsoDate('Sept. 1st, 2024')).toBe('2024-09-01');
    expect(toIsoDate('16 October 2024')).toBe('2024-10-16');
  });
  it('uses the fallback year only for a date written without one', () => {
    expect(toIsoDate('06-16')).toBeNull();
    expect(toIsoDate('06-16', 2024)).toBe('2024-06-16');
    expect(toIsoDate('Oct 16', 2024)).toBe('2024-10-16');
  });
  it('rejects what it cannot read safely', () => {
    expect(toIsoDate('')).toBeNull();
    expect(toIsoDate(null)).toBeNull();
    expect(toIsoDate('09/31/2024')).toBeNull(); // Sep has 30 days
    expect(toIsoDate('13/01/2024')).toBeNull();
    expect(toIsoDate('Octember 5, 2024')).toBeNull();
    expect(toIsoDate('sometime in October')).toBeNull();
  });
});

describe('firstIsoDate', () => {
  it('prefers an already-ISO candidate over converting an earlier raw one', () => {
    // The page sort's ISO date (right year) beats the reader's raw text (wrong year).
    expect(firstIsoDate(null, '2024-10-16', '10/16/2026')).toBe('2024-10-16');
    expect(firstIsoDate('10/16/2026', '2024-10-16')).toBe('2024-10-16');
  });
  it('converts a raw candidate when none is ISO', () => {
    expect(firstIsoDate(null, '10/16/2026')).toBe('2026-10-16');
    expect(firstIsoDate(null, 'gibberish')).toBeNull();
  });
});

describe('isoPeriod', () => {
  it('a period written backwards wins over the page sort that ordered it low to high (Lee Plaza p8, Dec 1)', () => {
    expect(isoPeriod(['2024-10-01', 'October-16-2024'], ['2024-10-16', 'October-01-2024'])).toEqual({
      start: '2024-10-16',
      end: '2024-10-31',
      readAs: {start: '2024-10-16', end: '2024-10-01'},
    });
  });
  it('keeps the page sort when the written dates are in order', () => {
    expect(isoPeriod(['2026-10-16', '10/16/2026'], ['2026-10-31', '10/31/2026'])).toEqual({start: '2026-10-16', end: '2026-10-31'});
    expect(isoPeriod(['2026-10-01'], ['2026-10-15'])).toEqual({start: '2026-10-01', end: '2026-10-15'});
  });
  it('borrows the year across the two ends', () => {
    expect(isoPeriod(['10/16'], ['10/31/2024'])).toEqual({start: '2024-10-16', end: '2024-10-31'});
    expect(isoPeriod(['Sep 1, 2026'], ['09/15'])).toEqual({start: '2026-09-01', end: '2026-09-15'});
  });
  it('prefers the page sort ISO date over the written one on each end', () => {
    expect(isoPeriod([null, '2024-10-16', '10/16/2026'], [null, '2024-10-31', '10/31/2026'])).toEqual({start: '2024-10-16', end: '2024-10-31'});
  });
  it('leaves a year-less period empty rather than guessing', () => {
    expect(isoPeriod(['09/15'], ['09/30'])).toEqual({start: null, end: null});
  });
});

import {storableDate, snapPeriodYear} from '../src/period-date';

describe('storableDate', () => {
  it('keeps valid dates and turns an end day past the month into its last day', () => {
    expect(storableDate('2026-09-15')).toBe('2026-09-15');
    expect(storableDate('2026-09-31', true)).toBe('2026-09-30');
    expect(storableDate('2026-02-30', true)).toBe('2026-02-28');
    expect(storableDate('2024-02-30', true)).toBe('2024-02-29');
  });
  it('blanks what it cannot store', () => {
    expect(storableDate('2026-09-31')).toBeNull();
    expect(storableDate('2026-13-01', true)).toBeNull();
    expect(storableDate('2026-09-32', true)).toBeNull();
    expect(storableDate('09/15', true)).toBeNull();
    expect(storableDate(null)).toBeNull();
  });
});

describe('period end past the month (QA Nov 29: "Sept 16 to 31")', () => {
  it('reads a written end past the last day as the month end, and says what was written', () => {
    expect(isoPeriod(['9/16/2026'], ['9/31/2026'])).toEqual({start: '2026-09-16', end: '2026-09-30', endDayRead: 31});
    expect(isoPeriod(['2026-09-16'], ['2026-09-31'])).toEqual({start: '2026-09-16', end: '2026-09-30', endDayRead: 31});
    expect(isoPeriod(['SEPTEMBER 16, 2026'], ['SEPTEMBER 31, 2026'])).toEqual({start: '2026-09-16', end: '2026-09-30', endDayRead: 31});
  });
  it('leaves a start past the month end alone, and a real end untouched', () => {
    expect(isoPeriod(['2026-09-31'], ['2026-10-15']).start).toBeNull();
    expect(isoPeriod(['2026-10-16'], ['2026-10-31'])).toEqual({start: '2026-10-16', end: '2026-10-31'});
  });
  it('the year snap clamps to the month end, never the 28th', () => {
    expect(snapPeriodYear({start: '2024-09-16', end: '2024-09-30'}, 2026)).toMatchObject({start: '2026-09-16', end: '2026-09-30', yearRead: 2024});
    expect(snapPeriodYear({start: '2024-02-16', end: '2024-02-29'}, 2026)).toMatchObject({end: '2026-02-28'});
  });
});

describe('period end before its start (QA Nov 29: "October-16 to October-01")', () => {
  it('uses the start half-month and says what was read', () => {
    expect(isoPeriod(['10/16/2026'], ['10/01/2026'])).toEqual({start: '2026-10-16', end: '2026-10-31', readAs: {start: '2026-10-16', end: '2026-10-01'}});
    expect(isoPeriod(['2026-09-01'], ['2026-08-31'])).toEqual({start: '2026-09-01', end: '2026-09-15', readAs: {start: '2026-09-01', end: '2026-08-31'}});
  });
  it('swaps an odd inverted pair, and leaves a normal period alone', () => {
    expect(isoPeriod(['2026-10-10'], ['2026-10-05'])).toMatchObject({start: '2026-10-05', end: '2026-10-10'});
    expect(isoPeriod(['2026-10-16'], ['2026-10-31'])).toEqual({start: '2026-10-16', end: '2026-10-31'});
  });
});

describe('month name with hyphens (the form header: "October-16-2026")', () => {
  it('reads it, and fixes the backwards period', () => {
    expect(toIsoDate('October-16-2026')).toBe('2026-10-16');
    expect(toIsoDate('Oct-01-26')).toBe('2026-10-01');
    expect(isoPeriod(['October-16-2026'], ['October-01-2026'])).toEqual({start: '2026-10-16', end: '2026-10-31', readAs: {start: '2026-10-16', end: '2026-10-01'}});
  });
});
