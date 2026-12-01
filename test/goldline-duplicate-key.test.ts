import {describe, expect, it} from 'vitest';
import {duplicateCheckKey, formAnchor, formRunOf, isMatchablePageKey, pageKey, type ClassifiedPage} from '../src/goldline-segment';

// QA Nov 30: store-less pages 2 to 5 shared `unknown-store|…|pN` and every one was flagged
// "already uploaded" against another store's page.
const base = {period_start: '2026-10-16', period_end: '2026-10-31', version: 'v2' as const, page: 2};

describe('duplicateCheckKey', () => {
  it('keys a page with a store exactly as pageKey does', () => {
    const c = {...base, store_code: '5300'};
    expect(duplicateCheckKey(c)).toBe(pageKey(c));
    expect(duplicateCheckKey(c)).toBe('5300|2026-10-H2|v2|p2');
  });

  it('gives no key when the page has no store', () => {
    expect(duplicateCheckKey({...base, store_code: null})).toBeNull();
    expect(duplicateCheckKey({...base, store_code: '  '})).toBeNull();
  });

  it('keeps two different stores apart and the same store/period/version/page together', () => {
    const a = duplicateCheckKey({...base, store_code: '473'});
    expect(a).not.toBe(duplicateCheckKey({...base, store_code: '854'}));
    expect(a).toBe(duplicateCheckKey({...base, store_code: '473', period_start: '2026-10-17'}));
    expect(a).not.toBe(duplicateCheckKey({...base, store_code: '473', page: 3}));
  });
});

describe('isMatchablePageKey', () => {
  it('matches real store keys', () => {
    expect(isMatchablePageKey('5300|2026-10-H2|v2|p1')).toBe(true);
  });

  it('never matches the store-less placeholder older reads saved, or no key', () => {
    expect(isMatchablePageKey('unknown-store|2026-10-H2|v2|p2')).toBe(false);
    expect(isMatchablePageKey(null)).toBe(false);
    expect(isMatchablePageKey(undefined)).toBe(false);
    expect(isMatchablePageKey('')).toBe(false);
  });
});

// QA Nov 30 follow-up: a store-less page 2 to 5 follows its own form's page with the store.
describe('formRunOf / formAnchor', () => {
  const pg = (id: string, page: number): ClassifiedPage => ({
    id,
    page,
    kind: 'inventory',
    orientation: 0,
    version: 'v2',
    store_code: null,
    period_start: '2026-10-16',
    period_end: '2026-10-31',
    consultant: null,
    confidence: 0.9,
  });
  // One scan: form A (positions 1 to 5), then form B (positions 6 to 8, pages 1 to 3).
  const scan = [pg('a1', 1), pg('a2', 2), pg('a3', 3), pg('a4', 4), pg('a5', 5), pg('b1', 1), pg('b2', 2), pg('b3', 3)];
  const pos = new Map(scan.map((p, i) => [p.id, {source: 'Scan2026-11-20_115129', index: i + 1}]));
  const posOf = (p: ClassifiedPage) => pos.get(p.id) ?? null;
  const keys = (m: Record<string, string>) => (p: ClassifiedPage) => m[p.id] ?? null;

  it('finds the physical form a page belongs to', () => {
    expect(formRunOf(scan, 'a3', posOf)?.map((p) => p.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
    expect(formRunOf(scan, 'b2', posOf)?.map((p) => p.id)).toEqual(['b1', 'b2', 'b3']);
    expect(formRunOf(scan, 'zz', posOf)).toBeNull();
    expect(formRunOf(scan, 'a3', () => null)).toBeNull();
  });

  it('follows page 1 of the same form, never another form', () => {
    const k = keys({a1: '5300|2026-10-H2|v2|p1', b1: '473|2026-10-H2|v2|p1'});
    expect(formAnchor(formRunOf(scan, 'a2', posOf)!, 'a2', k)).toMatchObject({page: {id: 'a1'}, key: '5300|2026-10-H2|v2|p1'});
    expect(formAnchor(formRunOf(scan, 'b3', posOf)!, 'b3', k)?.page.id).toBe('b1');
  });

  it('uses the lowest page with a store when page 1 has none', () => {
    const k = keys({a4: '5300|2026-10-H2|v2|p4', a3: '5300|2026-10-H2|v2|p3'});
    expect(formAnchor(formRunOf(scan, 'a2', posOf)!, 'a2', k)?.page.id).toBe('a3');
  });

  it('gives nothing when no page of the form has a store, or only placeholder keys', () => {
    const run = formRunOf(scan, 'a2', posOf)!;
    expect(formAnchor(run, 'a2', () => null)).toBeNull();
    expect(formAnchor(run, 'a2', () => 'unknown-store|2026-10-H2|v2|p1')).toBeNull();
  });

  it('never anchors on the page itself', () => {
    expect(formAnchor(formRunOf(scan, 'a1', posOf)!, 'a1', keys({a1: '5300|2026-10-H2|v2|p1'}))).toBeNull();
  });

  it('refuses a form whose pages read two different stores', () => {
    const k = keys({a1: '5300|2026-10-H2|v2|p1', a4: '854|2026-10-H2|v2|p4'});
    expect(formAnchor(formRunOf(scan, 'a2', posOf)!, 'a2', k)).toBeNull();
  });
});
