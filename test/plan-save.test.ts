// BHR-11 Task 3: what a save writes. Targets: the input(s) plus every target that moved, worked out on the server, open months only. Actuals: one input
// line through plan_set_actual, whose allowlist must hold every input the solver can pick. History: one entry per save naming the typed cell and what
// Coop changed; Revert writes the inputs back and the server recomputes. Synthetic numbers only; the workbook suite runs only with PLAN_WORKBOOK set.
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
// @ts-expect-error plain .mjs shared with the private loader
import {readWorkbook} from '../scripts/plan-workbook.mjs';
import {months, planFixture} from './support/plan-fixture';
import {recomputeTargets} from '../src/plan-model';
import {ACTUAL_INPUT_IDS, cleanTyped, isInputCell, planTargetSave, typedOutcome} from '../src/plan-save';
import {mapPlanLog, readTypedMeta, validateLine, type ClosedMonth, type PlanLogEntry} from '../src/plan-compute';
import {OVERRIDE_ROW, TYPED_ROW} from '../src/plan-sheet';
import {historyItems, targetCell, targetHistoryItems, targetRevertPayload, type PlanTargetChange} from '../src/plan-history';

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
/** A stored version that agrees with its own formulas. */
const stored = () => ({months, targets: recomputeTargets(planFixture())});
const closed = (...ms: string[]): Record<string, ClosedMonth> => Object.fromEntries(ms.map((m) => [m, {by: 'a', at: 'x', planVersion: 1, gmv: {}}]));

describe('planTargetSave', () => {
  it('no change moves nothing: a version that agrees with its formulas gets no write', () => {
    const s = planTargetSave(stored(), {}, [{month: months[3], metric: 'r8', value: 0.1}]);
    expect(s).toMatchObject({ok: true, writes: []});
  });
  it('the writes ARE the recomputed version: stored + writes = recomputeTargets(stored, edit) in every open month', () => {
    const plan = stored();
    const s = planTargetSave(plan, {}, [{month: months[0], metric: 'r24', value: 0.25}]);
    if (!s.ok) throw new Error(s.code);
    const next: Record<string, (number | null)[]> = Object.fromEntries(Object.entries(plan.targets).map(([k, v]) => [k, [...v]]));
    for (const w of s.writes) next[w.metric][months.indexOf(w.month)] = w.value;
    const want = recomputeTargets(plan, {r24: {0: 0.25}});
    for (const [id, series] of Object.entries(want)) series.forEach((v, i) => {
      const got = next[id]?.[i] ?? null;
      expect(v === null ? got === null : got !== null && same(got, v), `${id} ${i}`).toBe(true);
    });
  });
  it('corrects a stale formula target of the stored version (a BHR-10 version never recalculated them)', () => {
    const plan = stored();
    plan.targets.cm1 = plan.targets.cm1.map((v) => (v === null ? null : v + 1)); // stale everywhere
    const s = planTargetSave(plan, {}, [{month: months[9], metric: 'r8', value: 0.2}]);
    if (!s.ok) throw new Error(s.code);
    expect(s.writes.filter((w) => w.metric === 'cm1').map((w) => w.month)).toEqual(months);
  });
  it('closed months: refused as a target month, never written, and later months chain from the closed values (overlaid by the caller)', () => {
    const plan = stored();
    expect(planTargetSave(plan, closed(months[3]), [{month: months[3], metric: 'r8', value: 0.2}])).toEqual({ok: false, code: 'month_closed'});
    // Months 2-3 closed under a version whose Marketplace GMV growth was 0.5: the overlay put those values in; month 4 grows from month 3's closed GMV.
    plan.targets.r8 = plan.targets.r8.map((v, i) => (i === 2 || i === 3 ? 0.5 : v));
    const s = planTargetSave(plan, closed(months[2], months[3]), [{month: months[1], metric: 'r8', value: 0.2}]);
    if (!s.ok) throw new Error(s.code);
    expect(s.writes.some((w) => w.month === months[2] || w.month === months[3])).toBe(false);
    const mp = recomputeTargets(plan, {r8: {1: 0.2}}).gmv_marketplace;
    expect(same(mp[3] as number, (mp[1] as number) * 1.5 * 1.5)).toBe(true); // through the closed months' own growth
    expect(same(s.writes.find((w) => w.metric === 'gmv_marketplace' && w.month === months[4])!.value, (mp[3] as number) * 1.1)).toBe(true);
  });
  it('a setting is written to every open month', () => {
    const s = planTargetSave(stored(), closed(months[0], months[1]), [{month: '2031-01-01', metric: 'repeat_rate', value: 0.3}]); // a setting has no month
    if (!s.ok) throw new Error(s.code);
    expect(s.writes.filter((w) => w.metric === 'repeat_rate').map((w) => w.month)).toEqual(months.slice(2));
  });
  it('refuses a formula cell, Total GMV, an unknown target, a month outside the plan and a target left with no value', () => {
    expect(planTargetSave(stored(), {}, [{month: months[2], metric: 'cm1', value: 1}])).toEqual({ok: false, code: 'derived_target'});
    expect(planTargetSave(stored(), {}, [{month: months[2], metric: 'gmv_marketplace', value: 1}])).toEqual({ok: false, code: 'derived_target'});
    expect(planTargetSave(stored(), {}, [{month: months[2], metric: 'r46', value: 1}])).toEqual({ok: false, code: 'derived_target'}); // the website share after month 0
    expect(planTargetSave(stored(), {}, [{month: months[2], metric: 'gmv_total', value: 1}])).toEqual({ok: false, code: 'calculated_target'});
    expect(planTargetSave(stored(), {}, [{month: months[2], metric: 'nope', value: 1}])).toEqual({ok: false, code: 'unknown_target'});
    expect(planTargetSave(stored(), {}, [{month: '2031-01-01', metric: 'r8', value: 1}])).toEqual({ok: false, code: 'invalid_month'});
    expect(planTargetSave(stored(), {}, [{month: months[0], metric: 'r13', value: 0}])).toMatchObject({ok: false, code: 'no_value', line: 'Website ad spend'});
  });
  it('isInputCell: settings any month; monthly inputs in the months the workbook types them', () => {
    expect(isInputCell('coverage', '2031-01-01', months)).toBe(true);
    expect(isInputCell('gmv_marketplace', months[0], months)).toBe(true);
    expect(isInputCell('gmv_marketplace', months[1], months)).toBe(false);
    expect(isInputCell('r10', months[0], months)).toBe(true);
    expect(isInputCell('r10', months[1], months)).toBe(true); // a stepped driver can be typed over in any month
    expect(isInputCell('r46', months[1], months)).toBe(false);
    expect(isInputCell('inv_purchases', '2027-01-01', months)).toBe(false); // the restock plug's buffer month
    expect(isInputCell('r8', '2031-01-01', months)).toBe(false);
  });
});

describe('what the person typed (meta)', () => {
  it('cleanTyped keeps the cell and the value only (the server works out before / achieved), and refuses the wrong side or no such cell', () => {
    expect(cleanTyped(undefined, 'target')).toBeNull();
    expect(cleanTyped({line: 56, side: 'target', month: months[3], value: 60_000, before: 1, achieved: 2}, 'target')).toEqual({line: 56, side: 'target', month: months[3], value: 60_000});
    expect(cleanTyped({line: 'opening_cash', side: 'actual', month: months[0], value: -5}, 'actual')).toEqual({line: 'opening_cash', side: 'actual', month: months[0], value: -5});
    expect(cleanTyped({line: 56, side: 'actual', month: months[3], value: 1}, 'target')).toBe('bad');
    expect(cleanTyped({line: 56, side: 'actual', month: months[3], value: 1}, 'any')).toEqual({line: 56, side: 'actual', month: months[3], value: 1}); // a target save may carry an actual typed through a setting
    expect(cleanTyped({line: 'opening_cash', side: 'target', month: months[0], value: 1}, 'target')).toBe('bad');
    expect(cleanTyped({line: 2, side: 'target', month: months[0], value: 1}, 'target')).toBe('bad'); // no value row
    expect(cleanTyped({line: 56, side: 'target', month: '2026-13-01', value: 1}, 'target')).toBe('bad');
    expect(cleanTyped({line: 56, side: 'target', month: months[0], value: Infinity}, 'target')).toBe('bad');
    expect(cleanTyped('x', 'target')).toBe('bad');
  });
  it('typedOutcome reads the typed cell before and after from the save', () => {
    const s = planTargetSave(stored(), {}, [{month: months[0], metric: 'r24', value: 0.25}]);
    if (!s.ok) throw new Error(s.code);
    expect(typedOutcome({line: 56, side: 'target', month: months[0], value: 1}, months, s)).toEqual({line: 56, side: 'target', month: months[0], value: 1, before: s.before.cm1[0], achieved: s.after.cm1[0]});
  });
  it('readTypedMeta reads a stored meta, and nothing half-readable', () => {
    expect(readTypedMeta({line: 56, side: 'target', month: '2026-10-01', value: 1, before: null, achieved: 2})).toEqual({line: 56, side: 'target', month: '2026-10-01', value: 1, before: null, achieved: 2});
    for (const bad of [null, [], 'x', {line: 56}, {line: 56, side: 'x', month: '2026-10-01', value: 1}, {line: 56, side: 'target', month: '2026-10-01', value: 1, before: 'x'}]) expect(readTypedMeta(bad)).toBeNull();
  });
  it('the change log keeps a row\'s meta', () => {
    const [e] = mapPlanLog([{at: '2026-12-03T06:14:00Z', actor: 'a@x.com', month: '2026-10-01', metric: 'marketplace_cogs', action: 'edit', old_value: 1, new_value: 2, reason: null, meta: {line: 56, side: 'actual', month: '2026-10-01', value: 60_000}}], ['2026-10-01']);
    expect(e.meta).toEqual({line: 56, side: 'actual', month: '2026-10-01', value: 60_000});
  });
});

describe('the actual side: plan_set_actual takes every input the solver can pick', () => {
  const sql = readFileSync(path.resolve(__dirname, '../supabase/plan_report.sql'), 'utf8');
  const list = [...sql.match(/line_ids\s+constant\s+text\[\]\s*:=\s*array\[([^\]]*)\]/)![1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  it('line_ids = every typed line, the three synced GMV channels and opening cash (src/plan-sheet.ts TYPED_ROW, OVERRIDE_ROW)', () => {
    expect([...list].sort()).toEqual([...ACTUAL_INPUT_IDS].sort());
    for (const id of [...Object.values(TYPED_ROW), ...Object.values(OVERRIDE_ROW), 'opening_cash', 'inv_purchases_paid', 'bridge_funding', 'liability_settlement', 'freight_onetime', 'opening_inventory', 'opening_customers']) expect(list, id).toContain(id);
  });
  it('the action accepts each of them; never negative except opening cash', () => {
    for (const id of ACTUAL_INPUT_IDS) {
      expect(validateLine(id, 1), id).toBeNull();
      expect(validateLine(id, -1) === null, id).toBe(id === 'opening_cash');
    }
    expect(sql).toMatch(/p_amount < 0 and p_metric <> 'opening_cash'/);
  });
});

describe('History: one entry per save', () => {
  const ch = (o: Partial<PlanTargetChange>): PlanTargetChange => ({planVersion: 5, label: 'v5 2026-12-04', reason: 'Edited on the grid', by: 'syl.owner@x.com', at: '2026-12-04T02:00:00Z', month: '2026-10-01', metric: 'r28', oldValue: 0.35, newValue: 0.321, ...o});
  const PM = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'];
  it('a solved target save: names the typed cell (before -> achieved) and what Coop changed; the formula targets it wrote are not listed', () => {
    const meta = {line: 56, side: 'target' as const, month: '2026-10-01', value: 60_000, before: 55_000, achieved: 60_000};
    const items = targetHistoryItems([ch({meta}), ch({metric: 'cm1', oldValue: 55_000, newValue: 60_000, meta}), ch({metric: 'r52', oldValue: 1, newValue: 2, meta})], {}, '2026-12', PM);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({what: "CM1 target · Oct'26", oldText: '₱55,000', newText: '₱60,000', adjusted: "Coop changed Marketplace platform take % target · Oct'26: 35.0% → 32.1%",
      cell: targetCell('r28', '2026-10-01'), revertible: true, revertChanges: [{month: '2026-10-01', metric: 'r28', value: 0.35}]});
  });
  it('Revert writes every input of the save back (the server recomputes the rest); a setting once, with the current month', () => {
    const items = targetHistoryItems([ch({}), ch({metric: 'aov', month: '2026-08-01', oldValue: 400, newValue: 450}), ch({metric: 'aov', month: '2026-09-01', oldValue: 400, newValue: 450})], {}, '2026-12', PM);
    expect(items).toHaveLength(1);
    expect(items[0].adjusted).toBe('Also changed 1 more input');
    expect(targetRevertPayload(items[0], () => 0.321, 9, '2026-12')).toEqual({changes: [{month: '2026-10-01', metric: 'r28', value: 0.35}, {month: '2026-12-01', metric: 'aov', value: 400}], expectedVersion: 9, reason: expect.stringMatching(/^Reverted .* on the grid$/)});
  });
  it('a stepped driver typed over in one month names that month only; its later months follow, and Revert writes every one back', () => {
    const items = targetHistoryItems([ch({metric: 'r24', month: '2026-09-01', oldValue: 0.3, newValue: 0.25}), ch({metric: 'r24', month: '2026-10-01', oldValue: 0.29, newValue: 0.24}), ch({metric: 'r24', month: '2026-11-01', oldValue: 0.28, newValue: 0.23})], {}, '2026-12', PM);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({what: "Marketplace COGS target · Sep'26", oldText: '30.0%', newText: '25.0%', adjusted: null, cell: targetCell('r24', '2026-09-01'), revertible: true});
    expect(items[0].revertChanges?.map((c) => [c.month, c.value])).toEqual([['2026-09-01', 0.3], ['2026-10-01', 0.29], ['2026-11-01', 0.28]]);
  });
  it('a plan version saved for a typed ACTUAL (Coop changed a plan setting) names the typed actual, with no before', () => {
    const [it0] = targetHistoryItems([ch({metric: 'aov', month: '2026-10-01', oldValue: 400, newValue: 450, meta: {line: 122, side: 'actual', month: '2026-10-01', value: 30}})], {}, '2026-12', PM);
    expect(it0).toMatchObject({what: "New customers actual · Oct'26", oldText: null, adjusted: expect.stringMatching(/^Coop changed /)});
  });
  it('typedOutcome leaves an actual typed cell as sent (its value is read at page time)', () => {
    const t = {line: 122, side: 'actual' as const, month: '2026-10-01', value: 30};
    expect(typedOutcome(t, PM, {before: {}, after: {}})).toEqual(t);
  });
  it('Revert is offered while ANY input differs from its old value, not only the first (BHR-11 Task 4)', () => {
    const [it0] = targetHistoryItems([ch({}), ch({metric: 'r29', oldValue: 0.035, newValue: 0.04})], {}, '2026-12', PM);
    const now = (over: Record<string, number>) => (c: {metric: string}) => over[c.metric] ?? null;
    expect(targetRevertPayload(it0, now({r28: 0.35, r29: 0.04}), 9, '2026-12')?.changes).toHaveLength(2); // the first is back, the second is not
    expect(targetRevertPayload(it0, now({r28: 0.35, r29: 0.035}), 9, '2026-12')).toBeNull(); // both already hold their old values
  });
  it('a later save that changed the same input supersedes it; a closed month blocks its Revert', () => {
    const items = targetHistoryItems([ch({planVersion: 6, label: 'v6 x', oldValue: 0.321, newValue: 0.3}), ch({})], {}, '2026-12', PM);
    expect(items.map((i) => i.superseded)).toEqual([false, true]);
    const [c] = targetHistoryItems([ch({})], {'2026-10-01': {}}, '2026-12', PM);
    expect(c.closedMonth).toBe(true);
    expect(targetRevertPayload(c, () => 0.321, 9, '2026-12')).toBeNull();
  });
  it('a solved actual save: names the typed actual and what Coop changed; Revert / Undo still write the input line back', () => {
    const e: PlanLogEntry = {at: '2026-12-04T02:00:00Z', actor: 'syl.owner@x.com', month: '2026-10-01', metric: 'marketplace_cogs', action: 'edit', oldValue: 35_000, newValue: 30_000, reason: null, meta: {line: 56, side: 'actual', month: '2026-10-01', value: 60_000}};
    const [it0] = historyItems([e], {});
    expect(it0).toMatchObject({what: "CM1 actual · Oct'26", oldText: null, newText: '₱60,000', adjusted: 'Coop changed Marketplace COGS: ₱35,000 → ₱30,000', cell: {month: '2026-10-01', metric: 'marketplace_cogs'}, oldValue: 35_000, newValue: 30_000});
  });
});

const WORKBOOK = process.env.PLAN_WORKBOOK;
describe.skipIf(!WORKBOOK || !existsSync(WORKBOOK))('the real workbook: a save writes only what moved', () => {
  it('the stored workbook version agrees with its formulas: an input re-typed as it is writes nothing; a real change writes the recomputed version', async () => {
    const wb = await readWorkbook(WORKBOOK);
    const plan = {months: wb.months, targets: wb.targets};
    const i = 3;
    const now = plan.targets.r24[i];
    expect(planTargetSave(plan, {}, [{month: plan.months[0], metric: 'r24', value: plan.targets.r24[0]}])).toMatchObject({ok: true, writes: []});
    const s = planTargetSave(plan, {}, [{month: plan.months[0], metric: 'r24', value: (plan.targets.r24[0] as number) + 0.01}]);
    if (!s.ok) throw new Error(s.code);
    expect(s.writes.length).toBeGreaterThan(10);
    expect(s.writes.some((w) => w.metric === 'r24' && w.month === plan.months[i] && !same(w.value, now as number))).toBe(true); // the step carries forward
  });
});
