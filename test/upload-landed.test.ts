import {describe, expect, it} from 'vitest';
import {landedRows, nextToRun, salesFiled, type LandedItem} from '../src/upload-landed';

const month = (mm: string, over: Record<string, unknown> = {}): LandedItem => ({
  kind: 'xlsx', state: 'done', name: `[2026 ${mm}].xlsx`, uploadId: `u${mm}`, finishedAt: Date.UTC(2026, 11, 16, 5, 27),
  watsons: {month: {start: `2026-${mm}-01`, end: `2026-${mm}-30`}, salesRows: 100, stores: 300, storesAdded: 0, skus: 280, skusNew: 1, linkedNow: [], units: 1000, linkedUnits: 999, ...over},
});

describe('nextToRun', () => {
  const q = (kind: string, state = 'queued') => ({kind, state});
  it('starts Watsons months one at a time, and fills the other slot with something else', () => {
    const a = q('xlsx'), b = q('xlsx'), c = q('pdf');
    expect(nextToRun([a, b], 2)).toEqual([a]);
    expect(nextToRun([a, b, c], 2)).toEqual([a, c]);
    expect(nextToRun([q('xlsx', 'running'), b, c], 2)).toEqual([c]);
    expect(nextToRun([q('xlsx', 'done'), b], 2)).toEqual([b]);
  });
  it('still reads scan pages two at a time', () => {
    expect(nextToRun([q('pdf'), q('pdf'), q('pdf')], 2)).toHaveLength(2);
    expect(nextToRun([q('pdf', 'running'), q('pdf', 'running'), q('pdf')], 2)).toHaveLength(0);
  });
});

describe('landedRows', () => {
  it('shows saved sales files the list does not have yet, newest first', () => {
    expect(landedRows([month('10'), month('11')], new Set(), 'goldline').map((r) => r.id)).toEqual(['u11', 'u10']);
  });
  it('drops a file the list has shown, and leaves scans to the server', () => {
    const pdf: LandedItem = {kind: 'pdf', state: 'done', name: 'a.pdf', uploadId: 'p'};
    expect(landedRows([month('10'), pdf], new Set(['u10']), 'goldline')).toEqual([]);
    expect(landedRows([{...month('10'), state: 'failed'}], new Set(), 'goldline')).toEqual([]);
  });
});

describe('salesFiled', () => {
  it('names the months in order and adds them up', () => {
    const s = salesFiled([month('11'), month('10', {storesAdded: 1})])!;
    expect(s.title).toBe('October and November sales are in');
    expect(s.months.map((m) => m.label)).toEqual(['October 2026', 'November 2026']);
    expect([s.units, s.rows, s.storesAdded, s.skusNew]).toEqual([2000, 200, 1, 2]);
  });
  it('never rounds a partly matched month up to 100%', () => {
    expect(salesFiled([month('10')])!.linkedPct).toBe(99);
    expect(salesFiled([month('10', {linkedUnits: 1000})])!.linkedPct).toBe(100);
  });
  it('waits for every file, including one about to retry, and leaves drops with scans alone', () => {
    expect(salesFiled([month('10'), {...month('11'), state: 'running'}])).toBeNull();
    expect(salesFiled([month('10'), {...month('11'), state: 'failed', retrying: true}])).toBeNull();
    expect(salesFiled([month('10'), {kind: 'pdf', state: 'done', name: 'a.pdf'}])).toBeNull();
    expect(salesFiled([{...month('10'), state: 'failed'}])).toBeNull();
  });
  it('counts a month uploaded twice once, and says the year when months span two', () => {
    expect(salesFiled([month('10'), {...month('10'), uploadId: 'again'}])!.units).toBe(1000);
    expect(salesFiled([month('10', {month: {start: '2025-12-01', end: '2025-12-31'}}), month('01')])!.title).toBe('December 2025 and January 2026 sales are in');
  });
  it('handles a sales export on its own', () => {
    const s = salesFiled([{kind: 'csv', state: 'done', name: 'a.csv', uploadId: 'c', rowsCommitted: 12}])!;
    expect([s.title, s.units, s.rows]).toEqual(['Your sales export is in', null, 12]);
  });
});
