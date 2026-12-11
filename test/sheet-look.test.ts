import {describe, expect, it} from 'vitest';
import {sheetLook} from '../src/sheet-columns';

describe('sheetLook', () => {
  it('gives the Watsons sheets fixed colours by what Coop does with them', () => {
    expect(sheetLook('Per_Store_Per_SKU', 0).color).toBe('var(--sheet-1)');
    expect(sheetLook('per_subclass_per_sku', 3).color).toBe('var(--sheet-2)');
    expect(sheetLook('Per_SKU', 1).use).toMatch(/doesn’t load/);
    expect(sheetLook(' Per_Store_Per_Class ', 2).color).toBe('var(--sheet-4)');
  });
  it('colours any other sheet by its place in the file, cycling through four', () => {
    expect(sheetLook('Sheet1', 0).color).toBe('var(--sheet-1)');
    expect(sheetLook('Notes', 5).color).toBe('var(--sheet-2)');
  });
});
