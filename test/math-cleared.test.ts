import {describe, expect, it} from 'vitest';
import {bandTotalMatches, flaggedRowIndexes, mathClearedRows, rowAddsUp, type PaperBand} from '../src/band-prices';

const band = (over: Partial<PaperBand> = {}): PaperBand => ({
  group: 'NICHIDO LIP AND CHEEK TINT',
  amount: 4000,
  written_price: null,
  printed_price: 125,
  pieces: 32,
  kind: null,
  offer_price: null,
  first_index: 0,
  codes: ['LCT01', 'LCT02'],
  ...over,
});

describe('rowAddsUp', () => {
  it('Stockroom + Drawer + Selling area = Ending; Delivery is not part of it', () => {
    expect(rowAddsUp({stockroom: 4, drawer: 8, selling_area: 5, ending_on_hand: 17})).toBe(true);
    expect(rowAddsUp({drawer: 33, selling_area: 12, ending_on_hand: 45})).toBe(true);
    expect(rowAddsUp({drawer: 33, selling_area: 12, ending_on_hand: 50})).toBe(false);
    expect(rowAddsUp({stockroom: 1, ending_on_hand: 4, ...{delivery: 3}} as never)).toBe(false);
  });
  it('a row with no location counts or no Ending cannot be checked', () => {
    expect(rowAddsUp({ending_on_hand: 5})).toBe(false);
    expect(rowAddsUp({drawer: 5})).toBe(false);
  });
});

describe('bandTotalMatches', () => {
  const rows = [
    {item_code: 'LCT01', ending_on_hand: 20},
    {item_code: 'LCT02', ending_on_hand: 12},
  ];
  it('pieces x printed price = paper total (to the peso)', () => {
    const b = band();
    expect(bandTotalMatches(b, rows, [b])).toBe(true);
    const off = band({amount: 4100});
    expect(bandTotalMatches(off, rows, [off])).toBe(false);
  });
  it('also matches at the paper price or the picked one', () => {
    const b = band({amount: 3168, kind: 'written', offer_price: 99});
    expect(bandTotalMatches(b, rows, [b])).toBe(true);
  });
  it('cannot tell without a paper total, or when a code sits in two bands', () => {
    const none = band({amount: null});
    expect(bandTotalMatches(none, rows, [none])).toBeNull();
    const a = band();
    const other = band({group: 'OTHER', codes: ['LCT02', 'X']});
    expect(bandTotalMatches(a, rows, [a, other])).toBeNull();
  });
});

describe('mathClearedRows and flaggedRowIndexes', () => {
  const page = (rows: object[], bands: PaperBand[]) => ({rows, bands}) as Parameters<typeof mathClearedRows>[0];

  it('clears a low-confidence row only when it adds up AND its group total matches', () => {
    const rows = [
      {item_code: 'LCT01', confidence: 0.45, drawer: 14, selling_area: 6, ending_on_hand: 20},
      {item_code: 'LCT02', confidence: 0.9, drawer: 12, ending_on_hand: 12},
    ];
    expect(mathClearedRows(page(rows, [band()]), 0.6)).toEqual([0]);
    expect(flaggedRowIndexes(page(rows, [band()]), 0.6)).toEqual([]);
    // The read logs keep the reader's own count.
    expect(flaggedRowIndexes(page(rows, [band()]), 0.6, {readerOnly: true})).toEqual([0]);
  });

  it('keeps the flag when the group total is off (a misread that still adds up)', () => {
    const rows = [
      {item_code: 'LCT01', confidence: 0.45, drawer: 14, selling_area: 6, ending_on_hand: 20},
      {item_code: 'LCT02', confidence: 0.9, drawer: 18, ending_on_hand: 18},
    ];
    expect(mathClearedRows(page(rows, [band()]), 0.6)).toEqual([]);
    expect(flaggedRowIndexes(page(rows, [band()]), 0.6)).toEqual([0]);
  });

  it('keeps the flag when the row does not add up, has no group, or wants an O/S look', () => {
    const off = [{item_code: 'LCT01', confidence: 0.45, drawer: 14, selling_area: 6, ending_on_hand: 21}, {item_code: 'LCT02', ending_on_hand: 11, drawer: 11}];
    expect(mathClearedRows(page(off, [band({amount: 4000})]), 0.6)).toEqual([]);
    const lone = [{item_code: 'ZZZ', confidence: 0.45, drawer: 2, ending_on_hand: 2}];
    expect(mathClearedRows(page(lone, [band()]), 0.6)).toEqual([]);
    const os = [{item_code: 'LCT01', confidence: 0.45, drawer: 14, selling_area: 6, ending_on_hand: 20, oos: {check: true}}, {item_code: 'LCT02', drawer: 12, ending_on_hand: 12}];
    expect(mathClearedRows(page(os, [band()]), 0.6)).toEqual([]);
  });

  it("never clears the band's own price flag row", () => {
    const b = band({kind: 'written', offer_price: 99, amount: 3168});
    const rows = [
      {item_code: 'LCT01', confidence: 0.45, drawer: 14, selling_area: 6, ending_on_hand: 20},
      {item_code: 'LCT02', confidence: 0.45, drawer: 12, ending_on_hand: 12},
    ];
    // Row 0 carries the band's price flag; row 1 is checked by Coop.
    expect(mathClearedRows(page(rows, [b]), 0.6)).toEqual([1]);
    expect(flaggedRowIndexes(page(rows, [b]), 0.6)).toEqual([0]);
  });
});

describe('isPageTotalName (the reader puts the page TOTAL in family_totals, Dec 16)', () => {
  it('knows the TOTAL entry and no band', async () => {
    const {isPageTotalName} = await import('../src/goldline-anchored-extract');
    expect(isPageTotalName('TOTAL')).toBe(true);
    expect(isPageTotalName(' Page Total ')).toBe(true);
    expect(isPageTotalName('TOTAL AMOUNT OF ENDING INVENTORY')).toBe(false);
    expect(isPageTotalName('NICHIDO LIP AND CHEEK TINT')).toBe(false);
    expect(isPageTotalName(null)).toBe(false);
  });
});
