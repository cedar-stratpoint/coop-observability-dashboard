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
