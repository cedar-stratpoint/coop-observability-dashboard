import {describe, expect, it} from 'vitest';
import {anchorIndex, placeWriteIns} from '../src/goldline-write-ins';
import {estimateRowBoxes, unplacedWriteIn} from '../src/row-box-fill';
import {scanPointNote} from '../components/analyst/scan-rotation';

// Owner QA (Nov 30): "Caramel", written under Electric Pink, pointed at the bottom of the page.
const printed = [
  {code: 'TCES17316', key: 'TCES17316', name: 'Iced Violet'},
  {code: 'TCES17317', key: 'TCES17317', name: 'Electric Pink'},
  {code: 'TCPBPP01', key: 'TCPBPP01', name: 'Peach Pop'},
];
const rows = () => [
  {item_code: 'TCES17316'},
  {item_code: 'TCES17317'},
  {item_code: 'TCPBPP01'},
  {item_code: '', printed_name: 'Caramel', off_manifest: true, written_after: 'TCES17317'},
  {item_code: '', printed_name: 'Smudge', off_manifest: true, written_after: null},
];

describe('placeWriteIns', () => {
  it('moves a write-in under the printed row it is written beneath, and keeps band indexes right', () => {
    const page = {rows: rows(), bands: [{first_index: 2} as never]};
    placeWriteIns(page, printed);
    expect(page.rows.map((r) => r.item_code || (r as {printed_name: string}).printed_name)).toEqual(['TCES17316', 'TCES17317', 'Caramel', 'TCPBPP01', 'Smudge']);
    expect((page.bands[0] as {first_index: number}).first_index).toBe(3);
    expect(page.rows[2].written_after).toBe('TCES17317');
    expect(page.rows[4].written_after).toBeNull();
  });
  it('an unknown "after" leaves it at the end, unplaced', () => {
    const page = {rows: rows().map((r) => (r.off_manifest ? {...r, written_after: 'NOPE'} : r))};
    placeWriteIns(page, printed);
    expect(page.rows.slice(3).every((r) => r.written_after === null)).toBe(true);
  });
  it('matches the row key, the ITEM#, or the printed name', () => {
    expect(anchorIndex('tces17317', printed)).toBe(1);
    expect(anchorIndex('Electric Pink', printed)).toBe(1);
    expect(anchorIndex('', printed)).toBe(-1);
  });
});

describe('no pointer for a write-in Coop could not place', () => {
  const box = (i: number) => ({y_top: 0.1 + i * 0.02, y_bottom: 0.118 + i * 0.02});
  it('a placed write-in is estimated one line under its row; an unplaced one gets nothing', () => {
    const r = [
      ...Array.from({length: 6}, (_, i) => ({item_code: `A${i}`, box: box(i)})),
      {item_code: '', off_manifest: true, written_after: 'A5'},
      {item_code: 'B0', box: box(7)},
      {item_code: '', off_manifest: true, written_after: null},
    ];
    const est = estimateRowBoxes(r, () => 'FAMILY', () => 'x');
    expect(est[6].y_top).toBeCloseTo(box(6).y_top, 3);
    expect(est[8]).toBeUndefined();
    expect(unplacedWriteIn(r[8])).toBe(true);
    expect(unplacedWriteIn(r[6])).toBe(false);
  });
  it('the scan says so instead', () => {
    expect(scanPointNote({off_manifest: true}, false)).toMatch(/spot on the page isn’t known/);
    expect(scanPointNote({off_manifest: true}, true)).toBeNull();
    expect(scanPointNote({item_code: 'A1'}, false)).toBeNull();
  });
});

describe('the reader places write-ins (mapAnchoredOutput)', () => {
  it('a write-in with "after" lands under that row; an unknown one stays last with no position', async () => {
    const {buildFormTemplate} = await import('../src/goldline-form-template');
    const {mapAnchoredOutput} = await import('../src/goldline-anchored-extract');
    const items = [
      {code: 'TCES17316', product: 'Iced Violet'},
      {code: 'TCES17317', product: 'Electric Pink'},
      {code: 'TCPBPP01', product: 'Peach Pop'},
    ];
    const t = buildFormTemplate(2, 'v2', items, {
      TCES17316: {productLine: 'TRUE COLORS EYE SHADOW', unitPrice: 68},
      TCES17317: {productLine: 'TRUE COLORS EYE SHADOW', unitPrice: 68},
      TCPBPP01: {productLine: 'TRUE COLORS POWDER BLUSH', unitPrice: 160},
    });
    const res = mapAnchoredOutput(t, {
      rows: [
        {i: 0, ending_on_hand: 5, confidence: 0.9},
        {i: 1, ending_on_hand: 0, confidence: 0.9},
        {i: 2, ending_on_hand: 15, confidence: 0.9},
      ],
      extras: [
        {name: 'Caramel', ending_on_hand: 0, confidence: 0.5, after: 'TCES17317'},
        {name: 'Mystery', ending_on_hand: 1, confidence: 0.5, after: null},
      ],
    });
    const names = res.page.rows.map((r) => r.item_code || r.printed_name);
    expect(names).toEqual(['TCES17316', 'TCES17317', 'Caramel', 'TCPBPP01', 'Mystery']);
    expect(res.page.rows[2].written_after).toBe('TCES17317');
    expect(res.page.rows[4].written_after).toBeNull();
  });
});
