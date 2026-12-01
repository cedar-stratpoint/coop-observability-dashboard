import {describe, expect, it} from 'vitest';
import {recoUnlinked, unlinkedShare} from '../src/goldline-reco-unlinked';
import type {SkuLinkRow} from '../src/goldline-sku-links-data';

const item = (itemCode: string) => ({itemCode, productLine: 'Professional Eye Pencil', variant: itemCode, price: null, formSpot: null});
const row = (skuCode: string, o: Partial<SkuLinkRow> = {}): SkuLinkRow => ({skuCode, name: `W ${skuCode}`, subclass: null, units: 1, avgPrice: null, lastMonth: null, linked: null, suggestion: null, review: null, ...o});

describe('recoUnlinked', () => {
  const raw = {units: 1000, skus: [{sku: 'A', units: 50, stores: 9}, {sku: 'B', units: 20, stores: 4}, {sku: 'C', units: 5, stores: 1}, {sku: 'D', units: 3, stores: 1}]};
  const rows = [
    row('A', {suggestion: {...item('PEP092'), tier: 'low', score: 0.4}}),
    row('B', {review: {action: 'rejected'} as SkuLinkRow['review']}),
    row('C', {linked: {...item('X1'), source: 'admin'}}),
  ];
  const r = recoUnlinked('2026-09', null, raw, rows, (c, l) => `${c} ${l}`);
  it('keeps the order, carries Coop’s guess, and marks a turned-down guess', () => {
    expect(r.skus.map((s) => s.sku)).toEqual(['A', 'B', 'D']);
    expect(r.skus[0].guess).toEqual({itemCode: 'PEP092', label: 'PEP092 Professional Eye Pencil', tier: 'low'});
    expect(r.skus[1]).toMatchObject({guess: null, rejected: true});
    expect(r.skus[2]).toMatchObject({name: 'D', guess: null, rejected: false});
  });
  it('drops a SKU linked since the sales were read, and totals what is left', () => {
    expect(r.units).toBe(73);
    expect(r.totalUnits).toBe(1000);
  });
});

describe('unlinkedShare', () => {
  it('rounds, and never shows 0% when some units are missing', () => {
    expect(unlinkedShare(17344, 195958)).toBe(9);
    expect(unlinkedShare(3, 195958)).toBe(1);
    expect(unlinkedShare(0, 100)).toBe(0);
  });
});

import {guessProduct, spellingKeys, writtenInGroups} from '../src/goldline-reco-unlinked';

const w = (id: number, name: string, o: Record<string, unknown> = {}) => ({id, name, storeCode: '2166', periodStart: '2026-09-01', periodEnd: '2026-09-15', stockroom: null, drawer: null, selling_area: null, ending_on_hand: 1, status: 'open', ...o});
const catalog = [
  {item_code: 'PPA01', product_line: 'Pressed Powder', variant: 'Amber'},
  {item_code: 'PPN01', product_line: 'Pressed Powder', variant: 'So Natural'},
  {item_code: 'EBSB', product_line: 'Eyebrow Pencil', variant: 'Soft Black'},
  {item_code: 'ELSB', product_line: 'Eyeliner', variant: 'Soft Black'},
];
const label = (p: {item_code: string; product_line: string | null; variant: string | null}) => `${p.product_line} ${p.variant}`;

describe('written-in spellings', () => {
  it('groups case, word order and a bracketed note, but not a lone shared word', () => {
    expect(spellingKeys('So Natural (Final Powder)')).toEqual(['final natural powder so', 'natural so']);
    expect(spellingKeys('Amber (Pressed Powder)')).toEqual(['amber powder pressed']);
    const g = writtenInGroups(
      [w(1, 'So Natural (Final Powder)', {ending_on_hand: 5}), w(2, 'SO NATURAL', {ending_on_hand: 3}), w(3, 'Soft Black'), w(4, 'Soft black', {storeCode: '317'}), w(5, 'Amber (Pressed Powder)'), w(6, 'PRESSED POWDER AMBER'), w(7, 'Amber (Lip Tint)')],
      '2026-09',
      null,
      catalog,
      label,
    );
    const byName = Object.fromEntries(g.map((x) => [x.name, x]));
    expect(byName['So Natural (Final Powder)']).toMatchObject({also: ['SO NATURAL'], onHand: 8});
    expect(byName['Soft Black']).toMatchObject({also: ['Soft black'], stores: 2});
    expect(byName['Amber (Pressed Powder)'].also).toEqual(['PRESSED POWDER AMBER']);
    expect(byName['Amber (Lip Tint)'].also).toEqual([]);
    expect(g[0].name).toBe('So Natural (Final Powder)');
  });
  it('keeps the month, the store and open entries only', () => {
    const g = writtenInGroups([w(1, 'Sugar rush'), w(2, 'Sugar rush', {periodStart: '2026-10-01'}), w(3, 'Sugar rush', {status: 'linked'}), w(4, 'Sugar rush', {storeCode: '9'})], '2026-09', '2166', catalog, label);
    expect(g).toHaveLength(1);
    expect(g[0].entries.map((e) => e.id)).toEqual([1]);
  });
});

describe('guessProduct', () => {
  it('is sure when every written word matches one product', () => {
    expect(guessProduct('PRESSED POWDER AMBER', catalog, label)).toEqual({itemCode: 'PPA01', label: 'Pressed Powder Amber', sure: true});
  });
  it('is not sure on a tie, and has no guess without a shared word', () => {
    expect(guessProduct('Soft Black', catalog, label)?.sure).toBe(false);
    expect(guessProduct('Sugar rush', catalog, label)).toBeNull();
  });
  it('gives no guess when the best match ties (shade missing from the catalog)', () => {
    const lines = [
      {item_code: 'PPN', product_line: 'Pressed Powder', variant: 'Natural'},
      {item_code: 'PPI', product_line: 'Pressed Powder', variant: 'Ivory'},
    ];
    expect(guessProduct('PRESSED POWDER AMBER', lines, label)).toBeNull();
  });
});
