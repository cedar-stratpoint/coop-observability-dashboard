import {describe, expect, it} from 'vitest';
import {endMomentsEnabled, scanFiledFrom} from '../src/goldline-scan-filed';

const pg = (n: number, status: string, id = `u${n}-${status}`) => ({id, filename: `Scan A (page ${n} of 4).pdf`, status});
const inv = (store: string, month = '2026-10-16') => ({source_upload_id: 'x', store_code: store, period_start: month});

describe('scanFiledFrom', () => {
  it('is null while any page still needs review', () => {
    expect(scanFiledFrom({name: 'Scan A', pages: [pg(1, 'committed'), pg(2, 'needs_review')], inventory: [], fixes: 0})).toBeNull();
  });
  it('is null while a re-read of a failed page is queued', () => {
    expect(scanFiledFrom({name: 'Scan A', pages: [pg(1, 'committed'), pg(2, 'failed'), pg(2, 'queued')], inventory: [], fixes: 0})).toBeNull();
  });
  it('ignores an older open copy of a page that was committed', () => {
    expect(scanFiledFrom({name: 'Scan A', pages: [pg(1, 'committed'), pg(1, 'needs_review')], inventory: [inv('473')], fixes: 0})).not.toBeNull();
  });
  it('is null when nothing was committed (all set aside)', () => {
    expect(scanFiledFrom({name: 'Scan A', pages: [pg(1, 'rejected'), pg(2, 'rejected')], inventory: [], fixes: 0})).toBeNull();
  });
  it('tallies pages, set-asides, unread pages, rows, stores, fixes and the main month', () => {
    const s = scanFiledFrom({
      name: 'Scan A',
      pages: [pg(1, 'committed'), pg(2, 'committed'), pg(2, 'failed'), pg(3, 'rejected'), pg(4, 'failed')],
      inventory: [inv('473'), inv('473'), inv('2414'), inv('854', '2026-09-16')],
      fixes: 7,
    });
    expect(s).toEqual({name: 'Scan A', pages: 4, committedPages: 2, setAside: 1, unread: 1, rows: 4, stores: 3, yourFixes: 7, month: '2026-10'});
  });
});

describe('endMomentsEnabled', () => {
  it('reads the company list', () => {
    expect(endMomentsEnabled('goldline', 'goldline, zoomy')).toBe(true);
    expect(endMomentsEnabled('goldline', '')).toBe(false);
    expect(endMomentsEnabled('goldline', undefined)).toBe(false);
  });
});
