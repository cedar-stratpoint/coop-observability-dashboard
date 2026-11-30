import {describe, expect, it} from 'vitest';
import {answeredBandRows, bandFlagRows, flaggedRowIndexes, type PaperBand} from '../src/band-prices';

// Owner QA (Nov 30): a band price flag answered with "Use ₱X" stays in the review's Needs review
// list, resolved, instead of dropping out once the pick reloads the page.
const band = (over: Partial<PaperBand>): PaperBand => ({
  group: 'ICY POUT',
  amount: 12825,
  written_price: 213.75,
  printed_price: 285,
  pieces: 60,
  kind: 'written',
  offer_price: 213.75,
  first_index: 0,
  codes: ['IPSLS01'],
  ...over,
});
const picked = band({use_price: 213.75});
const open = band({group: 'TINT', first_index: 2, codes: ['LCTPFCB'], use_price: undefined});
const quiet = band({group: 'BROW', first_index: 4, kind: null, offer_price: null});
const rows = [{confidence: 0.9}, {confidence: 0.9}, {confidence: 0.9}, {confidence: 0.3}, {confidence: 0.9}];

describe('band flags, answered or not', () => {
  it('open-only by default (the counts on Uploads and in Flags), every flag with answered', () => {
    expect(bandFlagRows([picked, open, quiet])).toEqual([2]);
    expect(bandFlagRows([picked, open, quiet], {answered: true})).toEqual([0, 2]);
  });

  it('flaggedRowIndexes keeps a picked band in the list only when asked', () => {
    expect(flaggedRowIndexes({rows, bands: [picked, open]}, 0.6)).toEqual([2, 3]);
    expect(flaggedRowIndexes({rows, bands: [picked, open]}, 0.6, {answered: true})).toEqual([0, 2, 3]);
  });

  it('a picked band starts resolved unless its row has its own reason to look', () => {
    expect(answeredBandRows({rows, bands: [picked, open]}, 0.6)).toEqual([0]);
    const lowRow = band({group: 'LOW', first_index: 3, use_price: 213.75});
    expect(answeredBandRows({rows, bands: [lowRow]}, 0.6)).toEqual([]);
    const osRow = [{confidence: 0.9, oos: {check: true}}];
    expect(answeredBandRows({rows: osRow, bands: [picked]}, 0.6)).toEqual([]);
  });
});
