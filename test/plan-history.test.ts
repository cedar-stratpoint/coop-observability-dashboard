// BHR-10 Slice B: the History drawer's data. Lines are named the way the sheet names them, actors by the name part of the email, entries grouped by
// Manila day, and Revert is the same save with the old value. Synthetic names only.
import {describe, expect, it} from 'vitest';
import {changedExisting, undoPayload, actorOf, forCell, fmtLogValue, groupByDay, historyItems, lineName, revertPayload} from '../src/plan-history';
import {LINE_IDS, MEASURE_LINES, type PlanLogEntry} from '../src/plan-compute';

const e = (o: Partial<PlanLogEntry>): PlanLogEntry => ({at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'edit', oldValue: 100000, newValue: 120000, reason: null, ...o});
const NOW = Date.parse('2026-12-03T10:00:00Z');

describe('names', () => {
  it('actor: the name part of the email, initials from it', () => {
    expect(actorOf('syl.owner@example.com')).toEqual({name: 'syl.owner', initials: 'SO'});
    expect(actorOf('syl@example.com')).toEqual({name: 'syl', initials: 'SY'});
  });
  it('every line the page can log has a sheet name, never a raw id', () => {
    for (const id of [...LINE_IDS, ...MEASURE_LINES.map((l) => l.id), 'gmv_marketplace', 'gmv_website', 'gmv_events']) {
      const n = lineName(id);
      expect(n, id).toBeTruthy();
      expect(n).not.toContain('_');
    }
    expect(lineName('gmv_marketplace')).toBe('Marketplace GMV');
    expect(lineName('nope')).toBeNull();
  });
  it('values in full pesos, empty as null', () => {
    expect(fmtLogValue('gmv_marketplace', 120000)).toBe('₱120,000');
    expect(fmtLogValue('gmv_marketplace', null)).toBeNull();
    expect(fmtLogValue('roas', 3.2)).toBe('3.20x');
  });
});

describe('historyItems', () => {
  it('maps an override edit: line · month, old/new, the over synced badge, revertible', () => {
    const [item] = historyItems([e({})], {});
    expect(item).toMatchObject({what: "Marketplace GMV · Oct'26", oldText: '₱100,000', newText: '₱120,000', badge: 'over synced', revertible: true, closedMonth: false, who: {name: 'syl.owner', initials: 'SO'}, time: '2:14 pm', day: '2026-12-03', cell: {month: '2026-10-01', metric: 'gmv_marketplace'}});
  });
  it('a typed line has no badge; a clear has no new value', () => {
    const [it] = historyItems([e({metric: 'rent', action: 'clear', oldValue: 5000, newValue: null})], {});
    expect(it).toMatchObject({badge: null, newText: null, oldText: '₱5,000', what: "Rent · Oct'26"});
  });
  it('flags a closed month; close and unlock entries are shown but never revertible', () => {
    const items = historyItems([e({}), e({metric: null, action: 'unlock', reason: 'COGS was off', oldValue: null, newValue: null}), e({metric: null, action: 'close', oldValue: null, newValue: null})], {'2026-10-01': {}});
    expect(items[0].closedMonth).toBe(true);
    expect(items.slice(1).map((i) => [i.what, i.revertible, i.reason])).toEqual([["Month unlocked · Oct'26", false, 'COGS was off'], ["Month closed · Oct'26", false, null]]);
  });
  it('drops a line the sheet cannot name', () => {
    expect(historyItems([e({metric: 'mystery'})], {})).toEqual([]);
  });
});

describe('grouping and filtering', () => {
  const items = historyItems([e({at: '2026-12-03T06:00:00Z'}), e({at: '2026-12-02T03:00:00Z', metric: 'rent'}), e({at: '2026-12-02T02:00:00Z', metric: 'rent'}), e({at: '2026-11-20T02:00:00Z'})], {});
  it('groups newest-first entries by Manila day with Today / Yesterday labels', () => {
    const g = groupByDay(items, NOW);
    expect(g.map((x) => [x.label, x.items.length])).toEqual([['Today', 1], ['Yesterday', 2], ['Fri, Nov 20, 2026', 1]]);
  });
  it('uses the Manila day, not the UTC one', () => {
    const [it] = historyItems([e({at: '2026-12-02T17:00:00Z'})], {});
    expect(it.day).toBe('2026-12-03');
  });
  it('forCell keeps one cell, null keeps all', () => {
    expect(forCell(items, {month: '2026-10-01', metric: 'rent'})).toHaveLength(2);
    expect(forCell(items, null)).toHaveLength(4);
  });
});

describe('revertPayload', () => {
  const [item] = historyItems([e({})], {});
  it('writes the old value back, expecting the value the cell holds now', () => {
    expect(revertPayload(item, 120000)).toEqual({month: '2026-10-01', metric: 'gmv_marketplace', pesos: 100000, expected: 120000});
  });
  it('an entry whose old value was empty reverts to null (clear)', () => {
    const [x] = historyItems([e({oldValue: null})], {});
    expect(revertPayload(x, 120000)).toMatchObject({pesos: null, expected: 120000});
  });
  it('nothing to revert when the cell already holds the old value, or the entry is a close', () => {
    expect(revertPayload(item, 100000)).toBeNull();
    const [c] = historyItems([e({metric: null, action: 'close'})], {});
    expect(revertPayload(c, 1)).toBeNull();
  });
});

describe('undoPayload and superseded entries', () => {
  it('Undo writes the replaced value back while expecting the value the save wrote', () => {
    expect(undoPayload({month: '2026-10-01', metric: 'rent', pesos: 6000, expected: 5000})).toEqual({month: '2026-10-01', metric: 'rent', pesos: 5000, expected: 6000});
    expect(undoPayload({month: '2026-10-01', metric: 'rent', pesos: null, expected: 5000})).toMatchObject({pesos: 5000, expected: null});
  });
  it('only the newest entry of a cell can be reverted; older ones are superseded', () => {
    const items = historyItems([e({at: '2026-12-03T06:00:00Z', oldValue: 120000, newValue: 130000}), e({at: '2026-12-02T06:00:00Z'}), e({metric: 'rent', at: '2026-12-01T06:00:00Z'})], {});
    expect(items.map((i) => i.superseded)).toEqual([false, true, false]);
    expect(revertPayload(items[1], 130000)).toBeNull();
    expect(revertPayload(items[0], 130000)).toMatchObject({pesos: 120000, expected: 130000});
  });
});

describe('changedExisting', () => {
  const one = (o: Partial<PlanLogEntry>) => historyItems([e({metric: 'rent', ...o})], {})[0];
  it('a first fill is not a change; a changed value and a clear of an existing value are', () => {
    expect(changedExisting(one({oldValue: null, newValue: 5000}))).toBe(false);
    expect(changedExisting(one({oldValue: 5000, newValue: 6000}))).toBe(true);
    expect(changedExisting(one({action: 'clear', oldValue: 5000, newValue: null}))).toBe(true);
    expect(changedExisting(one({oldValue: 5000, newValue: 5000}))).toBe(false);
    expect(changedExisting(undefined)).toBe(false);
  });
});

describe('BHR-15 review 1, Minor 2: Event costs entries and Revert', async () => {
  const {markFollowsParts} = await import('../src/plan-history');
  const months = ['2026-09-01', '2026-10-01', '2026-11-01'];
  const items = historyItems([e({metric: 'event_costs', month: '2026-09-01', oldValue: 48_000, newValue: null}), e({metric: 'event_costs', month: '2026-10-01', at: '2026-12-02T06:00:00Z'}), e({metric: 'event_costs', month: '2026-11-01', at: '2026-12-01T06:00:00Z'}), e({metric: 'rent', month: '2026-10-01', at: '2026-11-30T06:00:00Z'})], {});
  it('no Revert while the month has any of its 4 lines (split or waiting); kept with none (a total typed as one number, or emptied)', () => {
    const lines = {event_rent: [1, 1, null], event_manpower: [null, 1, null], event_drivers: [null, 1, null], event_samples: [null, 1, null], event_costs: [null, 4, 1_000], rent: [null, 5, null]};
    const out = markFollowsParts(items, lines, months);
    expect(out.map((i) => [i.cell?.metric, i.cell?.month, i.revertible, !!i.follows])).toEqual([
      ['event_costs', '2026-09-01', false, true], // waiting (1 of 4)
      ['event_costs', '2026-10-01', false, true], // split
      ['event_costs', '2026-11-01', true, false], // one total, no lines: Revert works
      ['rent', '2026-10-01', true, false],
    ]);
  });
});
