import {describe, expect, it} from 'vitest';
import {progressAfterCommit, progressCounts, progressState} from '../src/scan-progress';

const p = (id: string, status: string, kind: string | null = 'inventory') => ({id, n: Number(id.slice(1)), status, kind});

describe('scan progress', () => {
  it('sorts pages into states', () => {
    expect(progressState({status: 'committed', kind: 'inventory'})).toBe('done');
    expect(progressState({status: 'needs_review', kind: 'inventory'})).toBe('todo');
    expect(progressState({status: 'rejected', kind: 'blank'})).toBe('aside');
    expect(progressState({status: 'needs_review', kind: 'sales'})).toBe('aside');
    expect(progressState({status: 'processing', kind: null})).toBe('reading');
    expect(progressState({status: 'failed', kind: 'inventory'})).toBe('failed');
  });
  it('counts only pages to review, done or still reading', () => {
    expect(progressCounts([p('p1', 'committed'), p('p2', 'needs_review'), p('p3', 'rejected', 'blank'), p('p4', 'failed')])).toEqual({done: 1, total: 2});
  });
  it('says halfway once, on the commit that crosses it', () => {
    const pages = [p('p1', 'committed'), p('p2', 'needs_review'), p('p3', 'needs_review'), p('p4', 'needs_review')];
    expect(progressAfterCommit(pages, 'p2')).toEqual({done: 2, total: 4, halfway: true});
    const later = [p('p1', 'committed'), p('p2', 'committed'), p('p3', 'needs_review'), p('p4', 'needs_review')];
    expect(progressAfterCommit(later, 'p3')).toEqual({done: 3, total: 4, halfway: false});
  });
  it('does not count a page twice when it was already committed', () => {
    expect(progressAfterCommit([p('p1', 'committed'), p('p2', 'needs_review')], 'p1')).toEqual({done: 1, total: 2, halfway: false});
  });
  it('skips the halfway note on tiny scans', () => {
    expect(progressAfterCommit([p('p1', 'needs_review'), p('p2', 'needs_review')], 'p1').halfway).toBe(false);
  });
});
