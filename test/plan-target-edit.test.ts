// BHR-10 Slice D: input targets, drivers and one-value settings are edited on the grid as a NEW plan version. Pure parts: which targets may be
// typed (the sheet's input rows, nothing computed), the SQL allowlist kept equal to the TS one, how a setting is read, History entries derived
// from consecutive versions, and the revert payload.
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import SHEET from '../src/plan-sheet.json';
import {INPUT_TARGET_IDS, SETTING_TARGET_IDS, assemblePlan, assumptionsAt, derivedActuals, overlayClosedTargets, settingValue, targetEditable, targetLock, type ActualCell, type ClosedMonth} from '../src/plan-compute';
import {SHEET_TARGET_IDS, sheetActuals} from '../src/plan-sheet';
import {SETTING_CELL, mapTargetChanges, mergeHistory, isAutoReason, targetCell, targetHistoryItems, targetRevertPayload, targetReason, type PlanTargetChange} from '../src/plan-history';

const rows = SHEET as {row: number; kind: string; id?: string; unit?: string; single?: boolean; actualOnly?: boolean}[];
const idOf = (r: {row: number; id?: string}) => r.id ?? `r${r.row}`;
const STATIC_COMPUTED = [103, 107, 108, 110, 111];

describe('which targets may be typed', () => {
  it('every input row of the sheet and the static rows that are inputs; no formula, check or computed static row', () => {
    const expected = rows.filter((r) => r.unit && !r.actualOnly && (r.kind === 'input' || (r.kind === 'static' && !STATIC_COMPUTED.includes(r.row)))).map(idOf);
    expect([...INPUT_TARGET_IDS]).toEqual(expected);
    for (const r of rows.filter((x) => x.kind === 'formula' || x.kind === 'check' || STATIC_COMPUTED.includes(x.row))) expect(INPUT_TARGET_IDS, idOf(r)).not.toContain(idOf(r));
  });
  it('settings are the one-value inputs (single inputs and the static inputs), a subset of the inputs', () => {
    expect([...SETTING_TARGET_IDS]).toEqual(['r44', 'coverage', 'r98', 'r99', 'r100', 'r101', 'r102', 'r105', 'r106', 'r109', 'repeat_rate', 'aov', 'r120']);
    for (const id of SETTING_TARGET_IDS) expect(INPUT_TARGET_IDS).toContain(id);
  });
  it('targetLock: exactly the input ids are open; computed targets stay locked with a plain reason', () => {
    for (const id of INPUT_TARGET_IDS) expect(targetLock(id), id).toEqual({locked: false});
    for (const id of ['gmv_total', 'gmv_events', 'gmv_marketplace', 'overhead', 'cm1', 'ebitda', 'cash', 'cac', 'customers', 'r52', 'r94', 'platform_fees', 'r103', 'r110']) {
      const l = targetLock(id);
      expect(l.locked, id).toBe(true);
      expect((l as {reason: string}).reason, id).toMatch(/calculated|sum of the three channels/i);
    }
    expect(targetLock('nope')).toEqual({locked: true, reason: expect.stringMatching(/cannot be changed/i)});
  });
  it('targetEditable: a monthly target in every month that is not closed (past ones too, BHR-11); a setting whatever the month', () => {
    const closes: Record<string, ClosedMonth> = {'2027-01-01': {by: 'a', at: 'x', planVersion: 1, gmv: {}}};
    expect(targetEditable('2026-12-01', 'r8', '2026-12', {})).toBe(true);
    expect(targetEditable('2026-11-01', 'r8', '2026-12', {})).toBe(true);
    expect(targetEditable('2027-01-01', 'r8', '2026-12', closes)).toBe(false);
    expect(targetEditable('2026-08-01', 'coverage', '2026-12', closes)).toBe(true);
    expect(targetEditable('2027-03-01', 'cm1', '2026-12', {})).toBe(false);
  });
});

describe('the SQL allowlist equals the TS one', () => {
  const sql = readFileSync(path.resolve(__dirname, '../supabase/plan_report.sql'), 'utf8');
  const list = (name: string) => {
    const m = sql.match(new RegExp(`${name}\\s+constant\\s+text\\[\\]\\s*:=\\s*array\\[([^\\]]*)\\]`));
    expect(m, name).not.toBeNull();
    return [...m![1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  };
  // BHR-11: the server action recomputes every formula target and writes those that moved, so the RPC takes any sheet target (it is the only writer).
  it('target_ids: every sheet target, the ones recomputeTargets works out', () => expect(list('target_ids')).toEqual([...SHEET_TARGET_IDS]));
  it('setting_ids', () => expect(list('setting_ids')).toEqual([...SETTING_TARGET_IDS]));
});

describe('a setting is read from the current month', () => {
  const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
  it('the current month, else the last month after the plan, else the first before it', () => {
    expect(settingValue([1, 2, 3], months, '2026-09')).toBe(2);
    expect(settingValue([1, 2, 3], months, '2027-05')).toBe(3);
    expect(settingValue([1, 2, 3], months, '2026-01')).toBe(1);
  });
  it('a gap falls back to the nearest value, never invents one', () => {
    expect(settingValue([1, null, 3], months, '2026-09')).toBe(3);
    expect(settingValue([null, null, null], months, '2026-09')).toBeNull();
    expect(settingValue(undefined, months, '2026-09')).toBeNull();
  });
  it('the customer roll reads each month\'s own settings (a closed month keeps its version\'s); a gap reads the nearest month', () => {
    const t = {targets: {repeat_rate: [0.1, 0.2, 0.2], aov: [400, null, 450]}};
    expect(assumptionsAt(t, 0)).toEqual({repeatRate: 0.1, aov: 400});
    expect(assumptionsAt(t, 1)).toEqual({repeatRate: 0.2, aov: 450});
    expect(assumptionsAt({targets: {}}, 0)).toEqual({repeatRate: null, aov: null});
  });
});

const ch = (o: Partial<PlanTargetChange>): PlanTargetChange => ({planVersion: 3, label: 'v3 2026-12-03', reason: 'Edited on the grid', by: 'syl.owner@x.com', at: '2026-12-03T02:00:00Z', month: '2027-01-01', metric: 'r8', oldValue: 0.05, newValue: 0.08, ...o});

describe('History entries from plan versions', () => {
  it('a version the workbook loader made (created_by seed) is an import: not listed, no Revert', () => {
    const items = targetHistoryItems([ch({by: 'seed', planVersion: 2}), ch({planVersion: 3})], {}, '2026-12');
    expect(items.map((i) => i.key)).toEqual([`v3|${targetCell('r8', '2027-01-01').metric}|2027-01-01`]);
    expect(targetHistoryItems([ch({by: 'seed'})], {}, '2026-12')).toEqual([]);
  });
  it('a monthly target: the sheet name + "target" · month, old -> new in the row\'s unit, badge "target · plan vN", revertible', () => {
    const [it0] = targetHistoryItems([ch({})], {}, '2026-12');
    expect(it0).toMatchObject({what: 'Marketplace GMV growth, month-over-month target · Jan\'27', badge: 'target · plan v3', oldText: '5.0%', newText: '8.0%',
      cell: targetCell('r8', '2027-01-01'), revertible: true, closedMonth: false, superseded: false, oldValue: 0.05, newValue: 0.08});
    expect(it0.who).toEqual({name: 'syl.owner', initials: 'SO'});
  });
  it('a setting: one entry per version (all its months collapse), no month, badge "plan setting · vN"', () => {
    const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
    const items = targetHistoryItems(months.map((month) => ch({metric: 'coverage', month, oldValue: 1.5, newValue: 2})), {}, '2026-12');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({what: 'Inventory coverage target', badge: 'plan setting · v3', cell: targetCell('coverage', SETTING_CELL), revertible: true, closedMonth: false});
  });
  it('the seed label keeps its name in the badge', () => {
    expect(targetHistoryItems([ch({label: 'vSept26'})], {}, '2026-12')[0].badge).toBe('target · plan vSept26');
  });
  it('a closed month says so; a month already over can be reverted (BHR-11); only the newest entry per cell is not superseded', () => {
    const closes = {'2027-01-01': {by: 'a', at: 'x', planVersion: 1, gmv: {}}};
    expect(targetHistoryItems([ch({})], closes, '2026-12')[0].closedMonth).toBe(true);
    expect(targetHistoryItems([ch({month: '2026-11-01'})], {}, '2026-12')[0].revertible).toBe(true);
    const items = targetHistoryItems([ch({planVersion: 4, label: 'v4 x', at: '2026-12-03T03:00:00Z', oldValue: 0.08, newValue: 0.1}), ch({})], {}, '2026-12');
    expect(items.map((i) => [i.badge, i.superseded])).toEqual([['target · plan v4', false], ['target · plan v3', true]]);
  });
  it('an automatic grid reason is not repeated in History; a typed one is', () => {
    expect(isAutoReason(targetReason('edit', 'Marketplace ROAS', "Mar'27"))).toBe(true);
    expect(isAutoReason(targetReason('revert', 'Marketplace ROAS', null))).toBe(true);
    expect(targetHistoryItems([ch({reason: targetReason('edit', 'x', "Jan'27")})], {}, '2026-12')[0].reason).toBeNull();
    expect(targetHistoryItems([ch({reason: 'Lazada fees went up'})], {}, '2026-12')[0].reason).toBe('Lazada fees went up');
  });
  it('a metric that is not an input target is left out (never shown raw)', () => {
    expect(targetHistoryItems([ch({metric: 'gmv_total'}), ch({metric: 'nope'})], {}, '2026-12')).toEqual([]);
  });
  it('mergeHistory: newest first across the line log and the plan versions', () => {
    const a = targetHistoryItems([ch({at: '2026-12-03T01:00:00Z'})], {}, '2026-12');
    const b = targetHistoryItems([ch({metric: 'r10', at: '2026-12-03T05:00:00Z'})], {}, '2026-12');
    expect(mergeHistory(a, b).map((i) => i.at)).toEqual(['2026-12-03T05:00:00Z', '2026-12-03T01:00:00Z']);
  });
});

describe('targetRevertPayload', () => {
  const [item] = targetHistoryItems([ch({})], {}, '2026-12');
  it('a new version putting the old value back, expecting the version the page shows, with an automatic reason', () => {
    expect(targetRevertPayload(item, () => 0.08, 7, '2026-12')).toEqual({changes: [{month: '2027-01-01', metric: 'r8', value: 0.05}], expectedVersion: 7, reason: expect.stringMatching(/^Reverted .* on the grid$/)});
  });
  it('a setting is sent with the current month (the engine writes every month)', () => {
    const [s] = targetHistoryItems([ch({metric: 'aov', month: '2026-08-01', oldValue: 400, newValue: 450})], {}, '2026-12');
    expect(targetRevertPayload(s, () => 450, 7, '2026-12')?.changes).toEqual([{month: '2026-12-01', metric: 'aov', value: 400}]);
  });
  it('null when superseded, closed, not revertible, already at the old value, or no version is known', () => {
    expect(targetRevertPayload({...item, superseded: true}, () => 0.08, 7, '2026-12')).toBeNull();
    expect(targetRevertPayload({...item, closedMonth: true}, () => 0.08, 7, '2026-12')).toBeNull();
    expect(targetRevertPayload({...item, revertible: false}, () => 0.08, 7, '2026-12')).toBeNull();
    expect(targetRevertPayload(item, () => 0.05, 7, '2026-12')).toBeNull();
    expect(targetRevertPayload(item, () => 0.08, null, '2026-12')).toBeNull();
  });
});

describe('mapTargetChanges (the reader\'s rows of plan_target_changes)', () => {
  const row = {plan_version: 3, label: 'v3 2026-12-03', reason: 'x', created_by: 'a@x.com', created_at: '2026-12-03T02:00:00+00:00', month: '2027-01-01', metric: 'r8', old_value: '0.05', new_value: 0.08};
  it('numbers from text, names kept', () => {
    expect(mapTargetChanges([row])).toEqual([{planVersion: 3, label: 'v3 2026-12-03', reason: 'x', by: 'a@x.com', at: '2026-12-03T02:00:00+00:00', month: '2027-01-01', metric: 'r8', oldValue: 0.05, newValue: 0.08}]);
  });
  it('drops a computed target, a bad month, a missing value and an unreadable time', () => {
    expect(mapTargetChanges([{...row, metric: 'gmv_total'}, {...row, month: '2027-01-15'}, {...row, old_value: null}, {...row, created_at: 'x'}])).toEqual([]);
  });
});

describe('a setting edit never rewrites a closed month (customers, CAC, coverage check)', () => {
  const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
  const rows = (aov: number, cov: number) => months.flatMap((month) => [
    {month, metric: 'aov', value: aov}, {month, metric: 'repeat_rate', value: 0.1}, {month, metric: 'coverage', value: cov},
  ]);
  const ok = (v: number): ActualCell => ({value: v, state: 'ok'});
  const live = {gmv_marketplace: months.map(() => ok(60000)), gmv_website: months.map(() => ok(40000)), gmv_total: months.map(() => ok(100000))};
  const lines = {opening_customers: [100, null, null], ad_marketplace: [1000, 1000, 1000], ad_website: [500, 500, 500], event_marketing: [0, 0, 0], content_other: [0, 0, 0]};
  const closes: Record<string, ClosedMonth> = {'2026-08-01': {by: 'a', at: 'x', planVersion: 1, gmv: {}}};
  // v1 = AOV 400, coverage 1.5; v2 (newest) = AOV 800, coverage 3. August closed under v1.
  const v1 = assemblePlan('v1', rows(400, 1.5), 1);
  const v2 = overlayClosedTargets(assemblePlan('v2', rows(800, 3), 2), closes, rows(400, 1.5).filter((r) => r.month === months[0]).map((r) => ({...r, plan_version: 1})));
  it('August keeps its customers and CAC from v1; September follows v2', () => {
    const before = derivedActuals(v1, live, lines), after = derivedActuals(v2, live, lines);
    expect(after.customers[0]).toEqual(before.customers[0]);
    expect(after.cac[0]).toEqual(before.cac[0]);
    expect(after.new_customers[0]).toEqual(before.new_customers[0]);
    expect(after.new_customers[1].value).not.toBe(before.new_customers[1].value);
  });
  it('the coverage check (row 85) of a closed month is judged against its own version\'s target', () => {
    const cov = {...live, coverage: months.map(() => ok(2))};
    const a = sheetActuals(v2, cov, lines);
    expect(a[85][0].value).toBe(1); // 2 months >= v1's 1.5
    expect(a[85][1].value).toBe(0); // 2 months < v2's 3
  });
});
