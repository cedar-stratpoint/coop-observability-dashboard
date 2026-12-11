import {describe, expect, it} from 'vitest';
import {coverLine} from './goldline-cover-line';

describe('coverLine', () => {
  it('says until when, and from which of last year’s months', () => {
    expect(coverLine(['2027-01', '2027-02', '2027-03'], ['2026-01', '2026-02', '2026-03'])).toBe("Enough stock to last until March, based on last year's January to March sales");
  });
  it('one month and no months', () => {
    expect(coverLine(['2027-01'], ['2026-01'])).toBe("Enough stock to last until January, based on last year's January sales");
    expect(coverLine([], [])).toBe('Enough stock for the coming months');
  });
});
