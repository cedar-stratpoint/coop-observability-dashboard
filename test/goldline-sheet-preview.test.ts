import {describe, expect, it} from 'vitest';
import {csvPreview, sheetPage, trimRow, MAX_COLS} from '../src/goldline-sheet-preview';
import {columnName} from '../src/sheet-columns';

describe('sheet preview', () => {
  it('names columns like Excel', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnName)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
  });
  it('drops trailing empty cells and caps the columns', () => {
    expect(trimRow(['a', '', 'b', '', ' '])).toEqual(['a', '', 'b']);
    expect(trimRow(Array.from({length: 100}, () => 'x'))).toHaveLength(MAX_COLS);
  });
  it('reads a CSV with quotes, commas and line breaks inside quotes', () => {
    const p = csvPreview('﻿Store,SKU,Name\r\n473,"12,34","Lip ""Tint""\nRed"\n\n854,9,Plain\n');
    expect(p.error).toBeNull();
    expect(p.sheets[0].rows).toEqual([
      {n: 1, cells: ['Store', 'SKU', 'Name']},
      {n: 2, cells: ['473', '12,34', 'Lip "Tint"\nRed']},
      {n: 4, cells: ['854', '9', 'Plain']},
    ]);
    expect(p.sheets[0].cols).toBe(3);
  });
  it('pages and searches one sheet, sending only those rows', () => {
    const p = csvPreview(['Store,SKU', ...Array.from({length: 250}, (_, i) => `${i % 2 ? 473 : 854},SKU${i}`)].join('\n'));
    const first = sheetPage(p, {sheet: 0, q: '', offset: 0, limit: 100});
    expect(first.total).toBe(251);
    expect(first.rows).toHaveLength(100);
    expect(first.sheets).toEqual([{name: 'Sheet 1', rows: 251, truncated: false}]);
    const hit = sheetPage(p, {sheet: 0, q: ' 473 ', offset: 100, limit: 100});
    expect(hit.total).toBe(125);
    expect(hit.rows).toHaveLength(25);
    expect(sheetPage(p, {sheet: 9, q: '', offset: 0, limit: 9999}).rows).toHaveLength(251);
  });
});
