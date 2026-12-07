// BHR-11: what a target save writes, pure. The client sends only the INPUT change(s) it wants (an input target, or the input Coop's solver picked,
// src/plan-solve.ts withPart); the server action loads the newest plan version itself and calls planTargetSave(), which applies the change(s) and works
// every formula target out again with the workbook's formulas (src/plan-model.ts recomputeTargets). The result is the inputs plus every target that
// moved, in open months only, written as ONE new plan version by plan_edit_targets (supabase/plan_report.sql). A closed month is never written: it
// keeps the version it closed under (overlayClosedTargets), and the chains that run through it (stock, cash, customers, the GMV growth) carry on from
// its closed values, as the page shows them. No figure lives here.
import {INPUT_TARGET_IDS, holdsTarget, isSettingTarget, readTypedMeta, type ClosedMonth, type TypedMeta} from './plan-compute';
import {SHEET_ROWS, SHEET_TARGET_IDS, TYPED_ROW, OVERRIDE_ROW, sheetRow, targetId} from './plan-sheet';
import {isTargetInput, lineLabel, recomputeTargets, steppedSeries, type Pins, type TargetEdits} from './plan-model';

type Series = (number | null)[];
type Plan = {months: readonly string[]; targets: Record<string, Series>; pins?: Pins};
/** One target cell as plan_edit_targets takes it: 'YYYY-MM-01', a sheet target id, the value (pesos for money, a ratio for a %). */
export interface TargetChange {month: string; metric: string; value: number}

/** Marketplace and Website GMV: their first month is a workbook input (C48, C49); every other target of theirs is a formula. */
const GMV_SEEDS: readonly string[] = ['gmv_marketplace', 'gmv_website'];
/** True when a target id can be an input in some month: the sheet's input rows and the two GMV seeds. */
export const isInputTargetId = (metric: string): boolean => INPUT_TARGET_IDS.includes(metric) || GMV_SEEDS.includes(metric);
/** An input cell of the plan: a setting (one value, any month) or a monthly input target in a month the workbook types it (isTargetInput). */
export function isInputCell(metric: string, month: string, months: readonly string[]): boolean {
  if (isSettingTarget(metric)) return true;
  const i = months.indexOf(month);
  return i >= 0 && isTargetInput(metric, i, months);
}

/** Two stored numbers are the same target: within the workbook equality tests' tolerance (a millionth), so recompute noise is never written. */
const same = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

export type TargetSaveCode = 'invalid_month' | 'month_closed' | 'derived_target' | 'calculated_target' | 'unknown_target' | 'invalid_change' | 'no_value';
export type TargetSave =
  | {ok: true; writes: TargetChange[]; edits: TargetEdits; before: Record<string, Series>; after: Record<string, Series>; /** The stepped-driver months typed over after the save (the new version's meta.pins). */ pins: Pins}
  | {ok: false; code: TargetSaveCode; /** The line a 'no_value' refusal is about. */ line?: string};

/**
 * The cells one save writes. `plan` = the newest version with the closed months overlaid (the plan the page shows); `changes` = the input cells the
 * person changed. A setting is written to every open month. Refused: a month outside the plan, a closed month, a formula cell ('derived_target',
 * Total GMV 'calculated_target'), an unknown target, and a change that leaves a target with no value (a divide by zero; 'no_value'). `writes` holds
 * the changed inputs and every target that moved against the stored version (it also corrects a formula the version had stale), in sheet order.
 */
export function planTargetSave(plan: Plan, closes: Readonly<Record<string, ClosedMonth>>, changes: readonly TargetChange[]): TargetSave {
  const {months} = plan;
  const open = months.map((m) => !closes[m]);
  const edits: Record<string, Record<number, number>> = {};
  for (const c of changes) {
    if (c.metric === 'gmv_total') return {ok: false, code: 'calculated_target'};
    if (!SHEET_TARGET_IDS.includes(c.metric)) return {ok: false, code: 'unknown_target'};
    if (!Number.isFinite(c.value) || Math.abs(c.value) > 1e12) return {ok: false, code: 'invalid_change'};
    const cells = (edits[c.metric] ??= {});
    if (isSettingTarget(c.metric)) { months.forEach((_, i) => { if (open[i]) cells[i] = c.value; }); continue; }
    const i = months.indexOf(c.month);
    if (i < 0) return {ok: false, code: 'invalid_month'};
    if (!open[i]) return {ok: false, code: 'month_closed'};
    if (!isTargetInput(c.metric, i, months)) return {ok: false, code: 'derived_target'};
    cells[i] = c.value;
  }
  const before = recomputeTargets(plan);
  const after = recomputeTargets(plan, edits);
  const writes: TargetChange[] = [];
  for (const id of SHEET_TARGET_IDS) {
    for (let i = 0; i < months.length; i++) {
      if (!open[i]) continue;
      const a = after[id]?.[i] ?? null, b = before[id]?.[i] ?? null, stored = plan.targets[id]?.[i] ?? null;
      if (a === null || !Number.isFinite(a)) {
        if (b !== null) return {ok: false, code: 'no_value', line: lineLabel(ROW_OF.get(id)!)};
        continue;
      }
      if (Math.abs(a) > 1e12) return {ok: false, code: 'invalid_change'};
      if (stored === null || !same(a, stored)) writes.push({month: months[i], metric: id, value: a});
    }
  }
  return {ok: true, writes, edits, before, after, pins: steppedSeries(plan, edits).pins};
}
const ROW_OF = new Map<string, number>(SHEET_ROWS.filter(holdsTarget).map((r) => [targetId(r), r.row]));

/** The actual-side inputs a save may write (plan_set_actual's line_ids): every typed line, the three synced GMV channels and opening cash. */
export const ACTUAL_INPUT_IDS: readonly string[] = [...new Set([...Object.values(TYPED_ROW), ...Object.values(OVERRIDE_ROW), 'opening_cash'])];

/**
 * What the person typed, from the browser, checked before it is stored: a TypedMeta on the given side whose cell exists (a sheet value row; opening
 * cash on the actual side), with no before / achieved (the server works those out itself). Undefined / null = none; 'bad' = unreadable.
 */
export function cleanTyped(x: unknown, side: 'target' | 'actual' | 'any'): TypedMeta | null | 'bad' {
  if (x === undefined || x === null) return null;
  const t = readTypedMeta(x);
  if (!t || (side !== 'any' && t.side !== side) || Math.abs(t.value) > 1e12) return 'bad';
  side = t.side;
  if (t.line === 'opening_cash' ? side !== 'actual' : !sheetRow(t.line)?.unit) return 'bad';
  return {line: t.line, side: t.side, month: t.month, value: t.value};
}

/** A typed target with what its cell held before the save and holds after it (worked out here, never taken from the browser). */
export function typedOutcome(t: TypedMeta, months: readonly string[], save: {before: Record<string, Series>; after: Record<string, Series>}): TypedMeta {
  if (t.side !== 'target') return t; // an actual the person typed, solved through a plan setting: its value is read at page time, not stored on the version
  const id = t.line === 'opening_cash' ? null : targetId(sheetRow(t.line)!);
  const i = months.indexOf(t.month);
  const at = (s: Record<string, Series>) => (id === null || i < 0 ? null : s[id]?.[i] ?? null);
  return {...t, before: at(save.before), achieved: at(save.after)};
}
