import {describe, expect, it} from 'vitest';
import {isPulledOut, linkedCounts, pulledOutExtra, reapplyLinks, writtenInFrom, writtenInKey, writtenInRows, writtenInValue} from '../src/goldline-written-in';
import {unknownRow} from '../src/review-add-row';
import {packPage, pageEdited, unpackPage} from '../src/review-draft';
import {pageTotal} from '../src/review-workbench';

// Owner QA (Nov 30): "Liquid Eyebrow Duo" (not in the catalog, 93 pieces for pull out) was dropped
// at commit with every other code-less written-in row.
const blank: Record<'stockroom' | 'drawer' | 'selling_area' | 'delivery' | 'ending_on_hand', number | null> = {stockroom: null, drawer: null, selling_area: null, delivery: null, ending_on_hand: null};

describe('written-in rows', () => {
  it('a code-less row with a name is a written-in product; a coded row is not', () => {
    const w = writtenInFrom({item_code: '', printed_name: '  Liquid  Eyebrow Duo ', ending_on_hand: '93', unit_price: 298, pulled_out: true});
    expect(w).toMatchObject({name: 'Liquid Eyebrow Duo', nameKey: 'liquid eyebrow duo', ending_on_hand: 93, unitPrice: 298, pulledOut: true});
    expect(writtenInFrom({item_code: 'ELDF01', printed_name: 'Black', ending_on_hand: 3})).toBeNull();
    expect(writtenInFrom({item_code: '', printed_name: '  '})).toBeNull();
  });
  it('one entry per product per page, whatever the spelling of spaces and case', () => {
    expect(writtenInRows([{item_code: '', printed_name: 'Caramel'}, {item_code: '', printed_name: 'CARAMEL ', ending_on_hand: 2}])).toHaveLength(1);
    expect(writtenInKey('Raspberry-Float!')).toBe('raspberry float');
  });
  it('a silly price is dropped, a written one kept', () => {
    expect(writtenInFrom({item_code: '', printed_name: 'X', unit_price: -3})?.unitPrice).toBeNull();
    expect(writtenInFrom({item_code: '', printed_name: 'X', unit_price: '298.50'})?.unitPrice).toBe(298.5);
  });
  it('pull out rides on the row and reads back from inventory.extra', () => {
    expect(isPulledOut({pulled_out: true})).toBe(true);
    expect(isPulledOut({pulled_out: 'yes'})).toBe(false);
    expect(pulledOutExtra({pulled_out: 1})).toBe(true);
    expect(pulledOutExtra(null)).toBe(false);
  });
  it('value is ending × the written price', () => {
    expect(writtenInValue({ending_on_hand: 93, unitPrice: 298})).toBe(27714);
    expect(writtenInValue({ending_on_hand: 93, unitPrice: null})).toBe(0);
  });
});

describe('linking', () => {
  const entry = {...blank, selling_area: 90, ending_on_hand: 93};
  it('new: the entry becomes the count; add: cell by cell; keep: unchanged', () => {
    expect(linkedCounts(null, entry, 'new')).toEqual(entry);
    expect(linkedCounts({...blank, ending_on_hand: 12, drawer: 2}, entry, 'add')).toEqual({stockroom: null, drawer: 2, selling_area: 90, delivery: null, ending_on_hand: 105});
    expect(linkedCounts({...blank, ending_on_hand: 12}, entry, 'keep')).toEqual({...blank, ending_on_hand: 12});
  });
  it('a reopened page committed again keeps its links', () => {
    const rows: Array<{item_code: string; extra?: Record<string, number | null> | null} & typeof blank> = [{item_code: 'A1', ...blank, ending_on_hand: 5}];
    const back = reapplyLinks(rows, [{...entry, itemCode: 'A1', mode: 'add', pulledOut: false}, {...entry, itemCode: 'B2', mode: 'new', pulledOut: true}], (code) => ({item_code: code, ...blank}));
    expect(back[0].ending_on_hand).toBe(98);
    expect(back[1]).toMatchObject({item_code: 'B2', ending_on_hand: 93, extra: {pulled_out: 1}});
  });
});

describe('review side', () => {
  it('an unknown product row has no code, the name, and its written price', () => {
    expect(unknownRow('  Liquid Eyebrow Duo', 298)).toMatchObject({item_code: '', printed_name: 'Liquid Eyebrow Duo', added: true, off_manifest: true, unit_price: 298, written_after: null});
    expect(unknownRow('X', -1).unit_price).toBeNull();
  });
  it('the draft keeps it (name and price) and a pull-out mark, and both count as changes', () => {
    const original: Array<{item_code: string; ending_on_hand: number; pulled_out?: boolean}> = [{item_code: 'A1', ending_on_hand: 5}];
    const edited = [{item_code: 'A1', ending_on_hand: 5, pulled_out: true}, {...unknownRow('Liquid Eyebrow Duo', 298), ending_on_hand: 93}];
    const page = packPage(original, edited, [])!;
    const back = unpackPage(original, page)!;
    expect(back.rows[0].pulled_out).toBe(true);
    expect(back.rows[1]).toMatchObject({item_code: '', printed_name: 'Liquid Eyebrow Duo', unit_price: 298, ending_on_hand: 93, off_manifest: true});
    expect(pageEdited(original, [{item_code: 'A1', ending_on_hand: 5, pulled_out: true}])).toBe(true);
  });
  it('the totals check values it at the written price', () => {
    const t = pageTotal([{item_code: 'A1', stockroom: null, drawer: null, selling_area: null, delivery: null, ending_on_hand: 2}, {...unknownRow('Liquid Eyebrow Duo', 298), ending_on_hand: 93}] as never, {A1: {unitPrice: 100}} as never);
    expect(t.total).toBe(200 + 93 * 298);
  });
});
