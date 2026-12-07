// BHR-10 (owner, 2026-12-03): every P&L edit gets a visible audit log. plan_actuals_log already records each change in the RPC; mapPlanLog turns its
// rows into the page's log (the reader getPlanLog). The log UI waits on the owner's design call. Synthetic names only.
import {describe, expect, it} from 'vitest';
import {mapPlanLog} from '../src/plan-compute';

const months = ['2026-09-01', '2026-10-01'];
const row = (o: Record<string, unknown>) => ({at: '2026-12-03T06:14:00+00:00', actor: 'syl.owner@example.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'edit', old_value: null, new_value: '70000', reason: null, ...o});

describe('mapPlanLog: the stored rows -> the page log', () => {
  it('maps the columns, numbers as numbers, newest first', () => {
    const log = mapPlanLog([row({at: '2026-12-01T00:00:00Z', new_value: 1}), row({at: '2026-12-03T06:14:00Z', old_value: '1', new_value: '70000.5'})], months);
    expect(log).toEqual([
      {at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'edit', oldValue: 1, newValue: 70000.5, reason: null},
      {at: '2026-12-01T00:00:00Z', actor: 'syl.owner@example.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'edit', oldValue: null, newValue: 1, reason: null},
    ]);
  });
  it('keeps close and unlock rows (no metric) with their reason', () => {
    const log = mapPlanLog([row({metric: null, action: 'unlock', new_value: null, reason: 'COGS was off'}), row({metric: null, action: 'close', new_value: null})], months);
    expect(log.map((l) => [l.action, l.metric, l.reason])).toEqual([['unlock', null, 'COGS was off'], ['close', null, null]]);
  });
  it('drops what it cannot name, never shows a raw id: an unknown metric, an unknown action, a month outside the plan, a broken row', () => {
    const log = mapPlanLog([row({metric: 'revenue'}), row({action: 'drop'}), row({month: '2031-03-01'}), row({at: null}), row({new_value: 'abc'}), row({metric: 'salaries'}), row({metric: 'gmv_marketplace'})], months);
    expect(log.map((l) => l.metric)).toEqual(['salaries', 'gmv_marketplace']);
    expect(log[0].newValue).toBe(70000);
    expect(mapPlanLog([], months)).toEqual([]);
  });
  it('a Reset is a clear row: the old value is the override, no new value', () => {
    const [r] = mapPlanLog([row({action: 'clear', old_value: '70000', new_value: null})], months);
    expect(r).toMatchObject({action: 'clear', oldValue: 70000, newValue: null});
  });
});
