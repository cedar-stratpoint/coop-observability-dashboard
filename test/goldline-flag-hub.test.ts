import {describe, expect, it} from 'vitest';
import {KIND_MEANING, meaningOf, sampleLine, blocksCommit, categoryOf, clearableIds, flagsHubEnabled, hubTiles, isTileKey, kindKey, kindMeta, lineMeta, lineTitle, linesIn, pageOf, parseHubView, tileKeyOf, tileLines, todoCounts, viewOf} from '../src/goldline-flag-hub';
import type {FlagLine} from '../src/goldline-flag-lines';

let n = 0;
const line = (p: Partial<FlagLine>): FlagLine => ({
  key: `k${++n}`,
  source: 'reader',
  why: 'Note or revision',
  note: null,
  open: true,
  storeCode: '473',
  storeName: 'SM CITY-SAN PABLO 1',
  ba: null,
  month: '2026-10',
  itemCode: null,
  product: null,
  uploadId: 'u1',
  file: 'Oct scan',
  page: 23,
  pageOf: 98,
  createdAt: '2026-11-25T00:00:00Z',
  id: `id${n}`,
  kind: 'note',
  uploadStatus: 'committed',
  ...p,
});

describe('flagsHubEnabled', () => {
  it('is on only for exactly 1', () => {
    expect(flagsHubEnabled({GOLDLINE_FLAGS_HUB: '1'})).toBe(true);
    expect(flagsHubEnabled({GOLDLINE_FLAGS_HUB: 'true'})).toBe(false);
    expect(flagsHubEnabled({})).toBe(false);
  });
});

describe('views', () => {
  it('reads the view from the URL, To do by default', () => {
    expect(parseHubView('handled')).toBe('handled');
    expect(parseHubView(null)).toBe('todo');
    expect(parseHubView('x')).toBe('todo');
  });
  it('hands every flag on a committed page to Handled, Coop checks included', () => {
    expect(viewOf(line({kind: 'note', uploadStatus: 'committed'}))).toBe('handled');
    expect(viewOf(line({source: 'check', kind: 'sales_gap', uploadStatus: 'committed'}))).toBe('handled');
  });
  it('keeps open flags on a page in review in To do, and closed ones in Handled', () => {
    expect(viewOf(line({kind: 'price', uploadStatus: 'needs_review'}))).toBe('todo');
    expect(viewOf(line({kind: 'price', uploadStatus: 'needs_review', open: false}))).toBe('handled');
  });
  it('splits lines by view', () => {
    const ls = [line({uploadStatus: 'needs_review'}), line({uploadStatus: 'committed'})];
    expect(linesIn(ls, 'todo')).toHaveLength(1);
    expect(linesIn(ls, 'handled')).toHaveLength(1);
  });
});

describe('categories and blocking', () => {
  it('files each kind under the job it asks for', () => {
    expect(categoryOf(line({kind: 'price'}))).toBe('prices');
    expect(categoryOf(line({source: 'check', kind: 'row_math'}))).toBe('math');
    expect(categoryOf(line({kind: 'total'}))).toBe('math');
    expect(categoryOf(line({source: 'check', kind: 'zero_or_below'}))).toBe('stock');
    expect(categoryOf(line({source: 'check', kind: 'sales_gap'}))).toBe('stock');
    expect(categoryOf(line({source: 'reviewer', kind: 'illegible'}))).toBe('reading');
    expect(categoryOf(line({kind: 'damage'}))).toBe('other');
    expect(categoryOf(line({kind: 'something_new'}))).toBe('other');
    for (const kind of ['note', 'added_row', 'column_changed']) expect(categoryOf(line({kind}))).toBe('fyi');
  });
  it('blocks a commit only on an open band price mark on a page in review', () => {
    expect(blocksCommit(line({kind: 'price', uploadStatus: 'needs_review'}))).toBe(true);
    // Dec 1 (owner, Syl's rule): "Can't read the number" never blocks, as on the review page.
    expect(blocksCommit(line({source: 'reviewer', kind: 'illegible', uploadStatus: 'needs_review'}))).toBe(false);
    expect(blocksCommit(line({source: 'reader', kind: 'illegible', uploadStatus: 'needs_review'}))).toBe(false);
    expect(blocksCommit(line({kind: 'price', uploadStatus: 'committed'}))).toBe(false);
    expect(blocksCommit(line({kind: 'price', uploadStatus: 'needs_review', open: false}))).toBe(false);
    expect(blocksCommit(line({source: 'check', kind: 'unreadable', uploadStatus: 'needs_review'}))).toBe(false);
  });
  it('counts the drawer badge as To do without notes, with how many block', () => {
    const ls = [
      line({kind: 'price', uploadStatus: 'needs_review'}),
      line({kind: 'other', uploadStatus: 'needs_review'}),
      line({kind: 'note', uploadStatus: 'needs_review'}),
      line({source: 'check', kind: 'sales_gap', uploadStatus: 'committed'}),
    ];
    expect(todoCounts(ls)).toEqual({todo: 2, blocking: 1});
  });
  it('leaves an unreadable mark in To do without blocking (Dec 1)', () => {
    const ls = [line({kind: 'illegible', uploadStatus: 'needs_review'}), line({kind: 'note', uploadStatus: 'needs_review'})];
    expect(todoCounts(ls)).toEqual({todo: 1, blocking: 0});
  });
});

describe('tiles', () => {
  const lines = [
    line({source: 'check', kind: 'zero_or_below', why: 'Count at 0 or below', storeCode: '473', uploadId: 'a'}),
    line({source: 'check', kind: 'zero_or_below', why: 'Count at 0 or below', storeCode: '5300', uploadId: 'b'}),
    line({source: 'check', kind: 'sales_gap', why: 'Counts and POS sales disagree', uploadId: 'a'}),
    line({source: 'check', kind: 'row_math', why: 'Row doesn’t add up', uploadId: 'a'}),
    line({kind: 'damage', why: 'Damage written'}),
    line({source: 'reviewer', kind: 'damage', why: 'Damage written'}),
    line({kind: 'price', why: 'Price written', uploadStatus: 'needs_review'}),
    line({kind: 'note', why: 'Note or revision'}),
  ];
  const tiles = hubTiles(lines);
  it('keys a kind by check or mark, so reader and reviewer marks of a kind share a tile', () => {
    expect(kindKey(lines[4])).toBe(kindKey(lines[5]));
    expect(tileKeyOf(lines[0])).toBe('check:zero_or_below');
  });
  it('makes one tile per kind within its category, biggest first, with stores and pages', () => {
    expect(tiles.stock.map((t) => [t.label, t.count])).toEqual([
      ['Count at 0 or below', 2],
      ['Counts and POS sales disagree', 1],
    ]);
    expect(tiles.stock[0]).toMatchObject({stores: 2, pages: 2, blocking: 0});
    expect(tiles.math.map((t) => t.key)).toEqual(['check:row_math']);
    expect(tiles.other).toEqual([expect.objectContaining({key: 'mark:damage', count: 2})]);
    expect(tiles.fyi).toEqual([expect.objectContaining({key: 'mark:note', count: 1})]);
  });
  it('counts what blocks a commit on a tile', () => {
    expect(tiles.prices).toEqual([expect.objectContaining({key: 'mark:price', count: 1, blocking: 1})]);
  });
  it('finds a tile’s lines by its kind', () => {
    expect(tileLines(lines, 'mark:damage')).toHaveLength(2);
  });
  it('accepts only tile keys it can make', () => {
    expect(isTileKey('mark:price')).toBe(true);
    expect(isTileKey('check:row_math')).toBe(true);
    expect(isTileKey('needs.mark:price')).toBe(false);
    expect(isTileKey('mark:<x>')).toBe(false);
    expect(isTileKey(null)).toBe(false);
  });
});

describe('pageOf', () => {
  const rows = Array.from({length: 53}, (_, i) => i);
  it('pages 25 at a time with a 1-based range', () => {
    expect(pageOf(rows, 3)).toMatchObject({rows: [50, 51, 52], page: 3, pageCount: 3, from: 51, to: 53});
  });
  it('clamps a page out of range and copes with none', () => {
    expect(pageOf(rows, 9).page).toBe(3);
    expect(pageOf(rows, 0).page).toBe(1);
    expect(pageOf([], 1)).toMatchObject({rows: [], page: 1, pageCount: 1, from: 0, to: 0});
  });
});

describe('clearableIds and lineTitle', () => {
  it('never offers to clear a check or a closed mark', () => {
    const a = line({id: 'a'});
    expect(clearableIds([a, line({source: 'check', id: 'b'}), line({open: false, id: 'c'})])).toEqual(['a']);
  });
  it('titles by store and page, with a plain fallback', () => {
    expect(lineTitle(line({}))).toBe('SM CITY-SAN PABLO 1 · Page 23 of 98');
    expect(lineTitle(line({storeName: null, storeCode: null, page: null}))).toBe('Store not known yet');
  });
});

describe('kindMeta and lineMeta', () => {
  it('uses the scorecard cause tones for checks', () => {
    expect(kindMeta('check:zero_or_below')).toMatchObject({tone: 'crit', cause: 'Padding'});
    expect(kindMeta('check:row_math')).toMatchObject({tone: 'warn', cause: 'Incorrect total', todo: 'Fix the total'});
    expect(kindMeta('check:unreadable')).toMatchObject({tone: 'info', cause: 'Messy handwriting'});
  });
  it('makes a blocking mark critical', () => {
    expect(kindMeta('mark:illegible', {blocking: true}).tone).toBe('crit');
    expect(kindMeta('mark:illegible').tone).toBe('warn');
  });
  it('keeps the quiet kinds neutral', () => {
    expect(kindMeta('mark:note').tone).toBe('neutral');
  });
  it('says how a handled line was handled, keeping a check’s cause', () => {
    expect(lineMeta(line({uploadStatus: 'committed'}))).toMatchObject({tone: 'good', todo: 'Page committed'});
    expect(lineMeta(line({kind: 'price', open: false, closedAs: 'cleared', uploadStatus: 'committed'}))).toMatchObject({tone: 'good', todo: 'Price picked'});
    expect(lineMeta(line({source: 'check', kind: 'zero_or_below', uploadStatus: 'committed'}))).toMatchObject({tone: 'good', todo: 'Page committed', cause: 'Padding'});
    expect(lineMeta(line({source: 'check', kind: 'zero_or_below', open: false, closedAs: 'withdrawn'})).todo).toBe('Withdrawn by reopen');
  });
  it('splits a sales gap by direction while it is to do', () => {
    const inReview = {source: 'check' as const, kind: 'sales_gap', uploadStatus: 'needs_review'};
    expect(lineMeta(line({...inReview, details: {gap: -3}}))).toMatchObject({tone: 'crit', cause: 'Padding'});
    expect(lineMeta(line({...inReview, details: {gap: 2}}))).toMatchObject({tone: 'warn', cause: 'Incorrect total'});
    expect(lineMeta(line({source: 'check', kind: 'sales_gap', open: false, details: {gap: 2}}))).toMatchObject({tone: 'good', cause: 'Incorrect total'});
  });
});

describe('hover meanings and samples', () => {
  it('has a plain meaning for every kind a category knows, with no dashes', () => {
    for (const k of ['mark:price', 'mark:total', 'mark:illegible', 'mark:damage', 'mark:other', 'mark:note', 'mark:added_row', 'mark:column_changed', 'check:row_math', 'check:zero_or_below', 'check:sales_gap', 'check:unreadable']) {
      expect(KIND_MEANING[k]).toBeTruthy();
      expect(KIND_MEANING[k]).not.toMatch(/[–—]/);
    }
    expect(meaningOf('mark:new_kind')).toMatch(/worth a look/);
  });
  it('picks a real flag with something to say, a known product first', () => {
    const reason = (l: {note?: string | null}) => l.note ?? null;
    const a = line({product: null, note: null});
    const b = line({product: 'Whole page', note: 'Total circled'});
    const c = line({product: 'Ultra Stay Matte', note: '₱180 written beside the band'});
    expect(sampleLine([a, b, c], reason)).toBe(c);
    expect(sampleLine([a, b], reason)).toBe(b);
    expect(sampleLine([a], reason)).toBe(a);
    expect(sampleLine([], reason)).toBeNull();
  });
});

