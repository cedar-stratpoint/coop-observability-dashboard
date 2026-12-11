import {describe, expect, it} from 'vitest';
import {baselineOf, correctionsFor} from '../src/goldline-review-corrections';

const row = (item_code: string, cells: Partial<Record<'stockroom' | 'drawer' | 'selling_area' | 'delivery' | 'ending_on_hand', number | null>>, extra: Record<string, unknown> = {}) =>
  ({item_code, confidence: 0.45, stockroom: null, drawer: null, selling_area: null, delivery: null, ending_on_hand: null, ...cells, ...extra}) as never;

describe('correctionsFor', () => {
  const baseline = {
    rows: [row('CS0164', {drawer: 60, selling_area: 73, ending_on_hand: 133}, {alt: 'Drawer could be 80'}), row('ELB160', {drawer: 360, selling_area: 30, ending_on_hand: 390})],
    store_code: '851',
    period_start: '2026-09-16',
    period_end: '2026-09-30',
    consultant: 'Vanessa Diamampo',
  } as never;
  it('logs each changed cell with the read value, the reader confidence and its alternative', () => {
    const out = correctionsFor({
      baseline,
      committed: [{item_code: 'CS0164', drawer: 80, selling_area: 73, ending_on_hand: 153}, {item_code: 'ELB160', drawer: 360, selling_area: 30, ending_on_hand: 390}],
      header: {store_code: '851', period_start: '2026-09-16', period_end: '2026-09-30', consultant: 'Vanessa Diamampo'},
    });
    expect(out.filter((c) => c.item_code === 'CS0164')).toEqual([
      {item_code: 'CS0164', field: 'drawer', read_value: '60', committed_value: '80', read_confidence: 0.45, read_alt: 'Drawer could be 80', detail: null},
      {item_code: 'CS0164', field: 'ending_on_hand', read_value: '133', committed_value: '153', read_confidence: 0.45, read_alt: 'Drawer could be 80', detail: null},
    ]);
    // Unchanged rows and header fields aren't corrections.
    expect(out.filter((c) => c.item_code === 'ELB160' || c.field === 'period_end')).toEqual([]);
  });
  it('logs the store, period and BA when the reviewer changed them, the BA ignoring case and spaces', () => {
    const out = correctionsFor({baseline, committed: [], header: {store_code: '852', period_start: '2026-09-16', period_end: '2026-09-30', consultant: 'Vanessa  Diumampo'}});
    expect(out.map((c) => [c.field, c.read_value, c.committed_value])).toEqual([
      ['store_code', '851', '852'],
      ['consultant', 'Vanessa Diamampo', 'Vanessa  Diumampo'],
    ]);
    expect(correctionsFor({baseline, committed: [], header: {store_code: '851', period_start: '2026-09-16', period_end: '2026-09-30', consultant: 'vanessa diamampo'}})).toEqual([]);
  });
  it('a product the reviewer wrote in is one added_row; a band price pick is band_price', () => {
    const out = correctionsFor({
      baseline,
      committed: [{item_code: 'CS0164', drawer: 60, selling_area: 73, ending_on_hand: 133}, {item_code: 'NEW1', ending_on_hand: 4}],
      header: {store_code: '851', period_start: '2026-09-16', period_end: '2026-09-30', consultant: 'Vanessa Diamampo'},
      bands: [{group: 'ULTRA STAY', amount: 6480, written_price: 180, printed_price: 225, pieces: 36, kind: 'written', offer_price: 180, first_index: 0, codes: ['USMLLC01'], use_price: 180}],
    });
    expect(out.map((c) => [c.item_code, c.field, c.read_value, c.committed_value])).toEqual([
      ['NEW1', 'added_row', null, JSON.stringify({stockroom: null, drawer: null, selling_area: null, delivery: null, ending_on_hand: 4})],
      ['USMLLC01', 'band_price', '225', '180'],
    ]);
  });
  it('compares against the first read a reopen kept, not the restored values', () => {
    const page = {rows: [row('CS0164', {drawer: 80}, {reviewed: true})], read_original: {rows: [row('CS0164', {drawer: 60})], store_code: null, period_start: null, period_end: null, consultant: null}} as never;
    expect(baselineOf(page)?.rows[0]).toMatchObject({drawer: 60});
  });
  it('a blank header the reviewer filled is not a correction (pages 2 to 5 print no store or BA)', () => {
    const blank = {rows: [], store_code: '', period_start: null, period_end: null, consultant: null} as never;
    expect(correctionsFor({baseline: blank, committed: [], header: {store_code: '88', period_start: '2026-10-16', period_end: '2026-10-31', consultant: 'Carmie M. Caridad'}})).toEqual([]);
  });
});
