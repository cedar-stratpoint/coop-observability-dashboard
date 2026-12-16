import {describe, expect, it} from 'vitest';
import {pageReadiness} from '../src/review-readiness';
import type {PaperBand} from '../src/band-prices';

const band: PaperBand = {group: 'LIP TINT', amount: 4000, written_price: null, printed_price: 125, pieces: 32, kind: null, offer_price: null, first_index: 0, codes: ['A', 'B']};
const rows = [
  {item_code: 'A', drawer: 14, selling_area: 6, ending_on_hand: 20},
  {item_code: 'B', drawer: 12, ending_on_hand: 12},
];
const base = {
  rows,
  bands: [band],
  openFlags: [] as number[],
  answered: new Set<number>(),
  storeCode: '473',
  periodStart: '2026-10-16',
  periodEnd: '2026-10-31',
  consultant: 'Ana',
  paperTotal: 4000,
  coopTotal: 4000,
};
const miss = (r: ReturnType<typeof pageReadiness>) => r.checks.filter((c) => !c.ok).map((c) => `${c.key}: ${c.miss}`);

describe('pageReadiness', () => {
  it('is Ready when all four checks pass', () => {
    const r = pageReadiness(base);
    expect(r.ready).toBe(true);
    expect(miss(r)).toEqual([]);
  });

  it("a row that doesn't add up blocks, unless a person answered it", () => {
    const off = [{...rows[0], ending_on_hand: 21}, rows[1]];
    expect(miss(pageReadiness({...base, rows: off}))).toContain("rows: 1 row doesn't add up");
    expect(pageReadiness({...base, rows: off, answered: new Set([0])}).checks[0].ok).toBe(true);
  });

  it('a group total that does not match blocks; a group with no paper total does not', () => {
    expect(miss(pageReadiness({...base, bands: [{...band, amount: 4100}], paperTotal: 4000}))).toContain("groups: 1 group total doesn't match");
    expect(pageReadiness({...base, bands: [{...band, amount: null}]}).checks[1].ok).toBe(true);
  });

  it('the page TOTAL must be there and match to the peso', () => {
    expect(miss(pageReadiness({...base, paperTotal: null}))).toContain('total: No paper TOTAL yet');
    expect(miss(pageReadiness({...base, paperTotal: 4500}))).toContain('total: Paper ₱4,500, Coop ₱4,000');
    expect(pageReadiness({...base, paperTotal: 4000.6}).ready).toBe(true);
  });

  it('store, period, BA, open flags and prices to pick all block', () => {
    const r = pageReadiness({...base, storeCode: '', consultant: null, openFlags: [1], bands: [{...band, kind: 'written', offer_price: 99, amount: 3168}], paperTotal: 3168, coopTotal: 3168});
    expect(miss(r)).toContain('open: No store, BA · 1 flag open · 1 price to pick');
  });
});
