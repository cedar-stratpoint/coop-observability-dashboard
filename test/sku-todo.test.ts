import {describe, expect, it} from 'vitest';
import {skuTodo} from '../src/goldline-sku-tags';

const row = (o: Partial<{linked: boolean; units: number; suggestion: boolean; rejected: boolean}>) => ({
  linked: o.linked ? {source: 'match' as const} : null,
  suggestion: o.suggestion ? {tier: 'low' as const} : null,
  review: o.rejected ? {action: 'rejected' as const} : null,
  units: o.units ?? 0,
});

describe('skuTodo', () => {
  it('counts unlinked Watsons SKUs that sold, with or without a guess, and open write-ins', () => {
    const rows = [row({units: 5, suggestion: true}), row({units: 2}), row({units: 1, rejected: true}), row({units: 9, linked: true}), row({units: 0})];
    const w = [{status: 'open'}, {status: 'open'}, {status: 'linked'}, {status: 'dismissed'}];
    expect(skuTodo(rows, w)).toEqual({skus: 3, writtenIn: 2});
  });
  it('is zero when everything is linked', () => {
    expect(skuTodo([row({units: 3, linked: true})], [])).toEqual({skus: 0, writtenIn: 0});
  });
});
