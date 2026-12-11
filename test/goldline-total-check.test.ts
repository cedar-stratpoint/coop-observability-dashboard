import {describe, expect, it} from 'vitest';
import {countedValue, gapFixes, totalGap, totalMarkReason} from '../src/goldline-total-check';

const row = (code: string, ending: number | null) => ({item_code: code, stockroom: null, drawer: null, selling_area: null, delivery: null, ending_on_hand: ending});

describe('totalGap', () => {
  it('matches within ₱1 and says which way it is off', () => {
    expect(totalGap(130426, 130425.5)).toEqual({state: 'match', diff: 0.5});
    expect(totalGap(130426, 129870)).toEqual({state: 'off', diff: 556});
    expect(totalGap(1000, 1250).diff).toBe(-250);
  });
});

describe('countedValue', () => {
  it('adds on hand × price and skips unpriced rows', () => {
    expect(countedValue([row('A', 5), row('B', 2), row('C', 3)], (c) => ({A: 288, B: 268}[c] ?? null))).toBe(5 * 288 + 2 * 268);
  });
});

describe('totalMarkReason', () => {
  it('names both totals', () => {
    expect(totalMarkReason(130426, 129870)).toBe('Paper TOTAL ₱129,870, Coop counted ₱130,426 (₱556 more than the paper).');
  });
});

describe('gapFixes (page 79)', () => {
  const rows = [
    {code: 'MUIS09', index: 0, onHand: 5, price: 288},
    {code: 'HSGCA', index: 1, onHand: 19, price: 268},
    {code: 'HSGCWO', index: 2, onHand: 6, price: 268},
    {code: 'TCPBT02', index: 3, onHand: 32, price: 160},
    {code: 'MPMLSCB11', index: 4, onHand: 25, price: 250},
  ];
  it('finds the ₱288 + ₱268 pair, once per price combination', () => {
    const fixes = gapFixes(rows, 556);
    expect(fixes[0]).toEqual([
      {code: 'MUIS09', index: 0, delta: -1, price: 288},
      {code: 'HSGCA', index: 1, delta: -1, price: 268, others: ['HSGCWO']},
    ]);
    expect(fixes.filter((f) => f.some((c) => c.code === 'HSGCWO'))).toHaveLength(0);
  });
  it('prefers a single row when one closes the gap', () => {
    expect(gapFixes(rows, 500)[0]).toEqual([{code: 'MPMLSCB11', index: 4, delta: -2, price: 250}]);
  });
  it('only exact fixes, and one per price (3 × ₱185 = ₱555 is not ₱556)', () => {
    const same = [
      {code: 'TWC01151', index: 0, onHand: 5, price: 185},
      {code: 'TWC01152', index: 1, onHand: 5, price: 185},
    ];
    expect(gapFixes(same, 556)).toEqual([]);
    expect(gapFixes(same, 555)).toEqual([[{code: 'TWC01151', index: 0, delta: -3, price: 185, others: ['TWC01152']}]]);
  });
  it('never takes a row below zero, and is empty on a match', () => {
    expect(gapFixes([{code: 'X', index: 0, onHand: 0, price: 100}], 100)).toEqual([]);
    expect(gapFixes(rows, 0.5)).toEqual([]);
  });
});
