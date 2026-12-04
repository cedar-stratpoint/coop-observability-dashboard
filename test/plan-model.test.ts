// BHR-11 Task 1: the plan model. Synthetic numbers only (the repo is public and holds no plan figure). The workbook suite at the bottom runs only with
//   PLAN_WORKBOOK="/path/Business Plan.xlsx" npx vitest run test/plan-model.test.ts
// and proves recomputing a version's targets from its inputs gives every stored target (the loader's own read of the workbook).
import {describe, expect, it} from 'vitest';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {makeEvaluator, type Audit} from './support/xlsx-eval';
// @ts-expect-error plain .mjs shared with the private loader
import {readWorkbook} from '../scripts/plan-workbook.mjs';
import {resolveActuals} from '../src/plan-compute';
import {N, each, gmv, inputs, months, planFixture, raw, rep} from './support/plan-fixture';
import {SHEET_ROWS, SHEET_TARGET_IDS, isSingle, sheetActuals, targetId, unitScale} from '../src/plan-sheet';
import {PLUG_MONTHS, STEPPED_FROM, breakdown, isTargetInput, readPins, recompute, recomputeActuals, recomputeTargets, steppedSeries, type Breakdown, type Operand, type Pins, type TargetEdits} from '../src/plan-model';

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const plan = planFixture();
const T = recomputeTargets(plan);

describe('recomputeTargets: the workbook formulas from the inputs', () => {
  it('returns a series for every sheet value row, and leaves every input cell as given', () => {
    expect(Object.keys(T).sort()).toEqual([...SHEET_TARGET_IDS].sort());
    for (const id of SHEET_TARGET_IDS) for (let i = 0; i < N; i++) if (isTargetInput(id, i, months)) expect(T[id][i], `${id} ${i}`).toBe(plan.targets[id]?.[i] ?? null);
  });
  it('the GMV chain: growth, events = # events × revenue per event, total', () => {
    expect(T.gmv_marketplace[0]).toBe(100_000);
    expect(close(T.gmv_marketplace[3] as number, 133_100)).toBe(true);
    expect(close(T.gmv_website[2] as number, 28_800)).toBe(true);
    expect(T.gmv_events).toEqual(rep(20_000));
    expect(close(T.gmv_total[1] as number, 110_000 + 24_000 + 20_000)).toBe(true);
  });
  it('COGS, fees, ad spend, CM ladder and EBITDA follow the sheet', () => {
    const i = 1, mp = 110_000, web = 24_000, ev = 20_000, G = mp + web + ev;
    const cogs = mp * 0.3 + web * 0.35 + ev * 0.4;
    const fees = mp * 0.2 + web * 0.05, ful = (mp + web) * 0.07, evc = 2 * 4_000;
    const ads = (mp * 0.5) / 4 + (web * 0.4) / 5 + 2 * 500 + 2_000 + 3_000;
    const oh = 71_000;
    const want: Record<string, number> = {r52: mp * 0.3, cogs, cm1: G - cogs, cm1_pct: (G - cogs) / G, r58: fees / (mp + web), platform_fees: fees, fulfilment: ful, event_costs: evc,
      cm2: G - cogs - fees - ful - evc, r64: mp * 0.5, ad_marketplace: (mp * 0.5) / 4, r71: ads, cm3: G - cogs - fees - ful - evc - ads, overhead: oh, r74: -oh,
      ebitda: G - cogs - fees - ful - evc - ads - oh, r94: G, r95: G * 12, r82: 40_000};
    for (const [id, v] of Object.entries(want)) expect(close(T[id][i] as number, v), `${id}: ${T[id][i]} vs ${v}`).toBe(true);
    expect(T.r70[0]).toBe(0); // a blank input reads as 0, as in the workbook
  });
  it('cash starts from 0, stock from the opening setting, coverage reads next month (the last month grows its COGS)', () => {
    const cogs = (i: number) => T.cogs[i] as number;
    expect(close(T.cash[0] as number, (T.ebitda[0] as number) + cogs(0) - 40_000 + 100_000)).toBe(true);
    expect(close(T.r83[0] as number, 80_000 + 40_000 - cogs(0))).toBe(true);
    expect(close(T.r84[1] as number, (T.r83[1] as number) / cogs(2))).toBe(true);
    expect(close(T.r84[N - 1] as number, (T.r83[N - 1] as number) / (cogs(N - 1) * 1.1))).toBe(true);
  });
  it('the market-sizing statics and the customer roll', () => {
    expect(close(T.r103[0] as number, 1_000_000 * 0.5 * 0.8 * 0.5 * 0.4)).toBe(true);
    expect(close(T.r108[2] as number, 20 * 1_000_000)).toBe(true);
    expect(close(T.r111[0] as number, (20 * 1_000_000) / 80_000)).toBe(true);
    expect(T.customers[0]).toBe(10);
    expect(close(T.r123[0] as number, 10 * 0.2 * 1_000)).toBe(true);
    expect(close(T.r122[0] as number, (120_000 - 2_000) / 1_000)).toBe(true);
    expect(close(T.customers[1] as number, 10 + 118)).toBe(true);
  });
  it('ignores stored formula targets: only the inputs move the result', () => {
    const junk = {months, targets: {...inputs(), cm1: rep(1), cash: rep(-5), gmv_marketplace: each((i) => (i ? 1 : 100_000)), r46: each((i) => (i ? 9 : 0.1)), inv_purchases: each((i) => (PLUG_MONTHS[months[i].slice(0, 7)] ? 1 : 40_000))}};
    expect(recomputeTargets(junk)).toEqual(T);
  });
  it('an edited input moves every line built from it: a stepped driver carries the edit into every later month', () => {
    const U = recomputeTargets(plan, {r24: {0: 0.25}});
    expect(U.r24.every((v) => close(v as number, 0.25))).toBe(true); // later months are last month + the plan's step (0 here)
    expect(U.r52.every((v, i) => (v as number) < (T.r52[i] as number))).toBe(true);
    expect(U.cm1[1]).toBeGreaterThan(T.cm1[1] as number);
    expect(U.cash[3]).toBe(T.cash[3]); // cash adds COGS back (EBITDA + COGS − stock bought), so a COGS % does not move it outside the plug
    expect(U.r83[3]).toBeGreaterThan(T.r83[3] as number); // stock on hand is a running balance: less COGS, more stock from then on
  });
  it("a stepped driver keeps the base version's steps (the workbook's =C9+0.2 … =L9)", () => {
    const base = {months, targets: {...inputs(), roas: each((i) => 4 + 0.25 * Math.min(i, 5))}};
    const U = recomputeTargets(base, {roas: {0: 5}});
    U.roas.forEach((v, i) => expect(close(v as number, 5 + 0.25 * Math.min(i, 5)), `month ${i}`).toBe(true));
    for (const id of Object.keys(STEPPED_FROM)) months.forEach((_, i) => expect(isTargetInput(id, i, months), `${id} month ${i}`).toBe(true));
    expect(recomputeTargets(base, {r46: {3: 99}})).toEqual(recomputeTargets(base)); // a formula month is never typed over
  });
  it('a stepped driver typed over in a later month: that month takes the value, later months step on from it, earlier months never move', () => {
    const base = {months, targets: {...inputs(), roas: each((i) => 4 + 0.25 * Math.min(i, 5))}};
    const B = recomputeTargets(base);
    const U = recomputeTargets(base, {roas: {3: 9}});
    U.roas.forEach((v, i) => expect(close(v as number, i < 3 ? (B.roas[i] as number) : 9 + 0.25 * (Math.min(i, 5) - 3)), `month ${i}`).toBe(true));
    for (const id of ['ad_marketplace', 'cm3', 'ebitda']) for (let i = 0; i < 3; i++) expect(U[id][i], `${id} month ${i}`).toBe(B[id][i]);
    expect(U.ad_marketplace[3]).toBeLessThan(B.ad_marketplace[3] as number);
    // A second month typed over in the same edit: each holds, each steps on.
    const W = recomputeTargets(base, {roas: {3: 9, 6: 2}});
    expect([W.roas[2], W.roas[3], W.roas[5], W.roas[6], W.roas[9]].map((v) => +(v as number).toFixed(6))).toEqual([B.roas[2], 9, 9.5, 2, 2]);
  });
  describe('a version keeps the months typed over (meta.pins): later saves never move them', () => {
    const base = {months, targets: recomputeTargets({months, targets: {...inputs(), r24: each((i) => 0.3 - 0.01 * Math.min(i, 8))}})}; // uneven steps: −1pt a month to month 8, then flat
    type V = {months: string[]; targets: Record<string, (number | null)[]>; pins?: Pins};
    /** The stored version a save makes: every value as worked out, and the months typed over after it (what editTargetsAction stores as meta.pins). */
    const save = (plan: V, edits: TargetEdits): V => ({months, targets: recomputeTargets(plan, edits), pins: steppedSeries(plan, edits).pins});
    const sameSeries = (a: (number | null)[], b: (number | null)[]) => a.length === b.length && a.every((v, i) => (v === null ? b[i] === null : b[i] !== null && close(v, b[i] as number)));
    const reloadsAsSaved = (v: V) => { const r = recomputeTargets(v); for (const id of Object.keys(v.targets)) expect(sameSeries(r[id], v.targets[id]), id).toBe(true); };
    it('a saved version reloads as saved, and its typed month is a pin with the step it had', () => {
      const v1 = save(base, {r24: {5: 0.2}});
      reloadsAsSaved(v1);
      expect(v1.pins).toEqual({r24: {[months[5]]: expect.closeTo(-0.01, 9)}});
      expect(v1.targets.r24.slice(0, 5)).toEqual(base.targets.r24.slice(0, 5));
      expect(close(v1.targets.r24[6] as number, 0.19)).toBe(true); // the month after steps on from it
    });
    it('v1 types month 7, v2 types month 5: month 7 keeps its value, months 5 and 6 move, the months after 7 step on from it', () => {
      const v1 = save(base, {r24: {7: 0.2}});
      const v2 = save(v1, {r24: {5: 0.1}});
      expect(v2.targets.r24[5]).toBe(0.1);
      expect(close(v2.targets.r24[6] as number, 0.1 + ((base.targets.r24[6] as number) - (base.targets.r24[5] as number)))).toBe(true);
      for (let i = 7; i < N; i++) expect(close(v2.targets.r24[i] as number, v1.targets.r24[i] as number), `month ${i}`).toBe(true);
      expect(Object.keys(v2.pins!.r24).sort()).toEqual([months[5], months[7]]);
      reloadsAsSaved(v2);
    });
    it('pins carry across saves that do not touch them', () => {
      const v1 = save(base, {r24: {7: 0.2}});
      const v2 = save(v1, {r8: {3: 0.3}});
      expect(v2.pins).toEqual(v1.pins);
      const v3 = save(v2, {r24: {2: 0.5}});
      expect(close(v3.targets.r24[7] as number, 0.2)).toBe(true);
    });
    it('Revert / Undo puts the month back on its step: the pin is dropped, and an earlier edit moves that month again', () => {
      const v1 = save(base, {r24: {7: 0.2}});
      const undone = save(v1, {r24: {7: base.targets.r24[7]}}); // Undo: the typed month's old value
      expect(undone.pins).toEqual({});
      expect(sameSeries(undone.targets.r24, base.targets.r24)).toBe(true);
      const reverted = save(v1, {r24: Object.fromEntries(months.map((_, i) => [i, base.targets.r24[i]]).slice(7))}); // History Revert: every month it moved
      expect(reverted.pins).toEqual({});
      const later = save(undone, {r24: {5: 0.1}});
      expect(later.targets.r24[7]).not.toBe(base.targets.r24[7]); // no pin any more: month 7 follows month 5 again
    });
    it('a version with no pin meta (an import, a version saved before this) behaves as before: an earlier edit moves every later month', () => {
      const v1 = {months, targets: recomputeTargets(base, {r24: {7: 0.2}})}; // stored without pins
      const v2 = save(v1, {r24: {5: 0.1}});
      const shift = 0.1 - (v1.targets.r24[5] as number);
      for (let i = 5; i < N; i++) expect(close(v2.targets.r24[i] as number, (v1.targets.r24[i] as number) + shift), `month ${i}`).toBe(true);
    });
    it('readPins keeps only stepped drivers, plan months and finite steps', () => {
      expect(readPins({r24: {'2027-01-01': -0.01, '2027-13-01': 1, x: 2}, r8: {'2027-01-01': 1}, roas: {'2027-02-01': 'a'}})).toEqual({r24: {'2027-01-01': -0.01}});
      for (const bad of [null, [], 'x', 3]) expect(readPins(bad)).toEqual({});
    });
  });
  it('row 46: the buffer months in the first month, then Website GMV ÷ Total GMV', () => {
    expect(T.r46[0]).toBe(0.1);
    for (let i = 1; i < N; i++) expect(close(T.r46[i] as number, (T.gmv_website[i] as number) / (T.gmv_total[i] as number))).toBe(true);
    expect(close(recomputeTargets(plan, {gmv_website: {0: 40_000}}).r46[2] as number, (40_000 * 1.44) / (121_000 + 40_000 * 1.44 + 20_000))).toBe(true);
  });
  it("row 41: the restock plug in its months (buffer in Jan'27, coverage from Mar'27), typed elsewhere", () => {
    const cogs = (i: number) => T.cogs[i] as number, mround = (x: number) => Math.round(Math.max(0, x) / 10_000) * 10_000;
    expect(T.inv_purchases[5]).toBe(mround(0.1 * cogs(7) + cogs(5) + cogs(6) - (T.r83[4] as number)));
    for (const i of [7, 8]) expect(T.inv_purchases[i], `month ${i}`).toBe(mround(2 * cogs(i + 1) - (T.r83[i - 1] as number) + cogs(i)));
    for (const i of [0, 4, 6]) expect(T.inv_purchases[i]).toBe(40_000);
    expect(months.map((_, i) => isTargetInput('inv_purchases', i, months))).toEqual([true, true, true, true, true, false, true, false, false, false]);
    const U = recomputeTargets(plan, {coverage: Object.fromEntries(months.map((_, i) => [i, 3]))});
    expect(U.inv_purchases[7]).toBeGreaterThan(T.inv_purchases[7] as number); // a higher coverage target orders more stock
    expect(U.inv_purchases[4]).toBe(40_000);
    expect(U.r82).toEqual(U.inv_purchases);
  });
});

/* ---------- actuals ---------- */

describe('recomputeActuals: the page pipeline in one step', () => {
  it('equals resolveActuals + sheetActuals, cell for cell', () => {
    const r = resolveActuals(plan, gmv, raw, {});
    const {rows, resolved} = recomputeActuals(plan, gmv, raw, {});
    expect(resolved).toEqual(r);
    expect(rows).toEqual(sheetActuals(plan, r.actuals, r.lines));
    expect(rows[49][1].value).toBe(30_000); // a channel override replaces its synced value
  });
});

describe('recompute: the actuals read the recomputed targets', () => {
  // A stored version holds its formula targets too; recomputed from its inputs they are the same (the workbook equality gate).
  const stored = {months, targets: {...plan.targets, ...T}};
  const actualAt = (lines: ReturnType<typeof recompute>, row: number, m: number) => lines.actual[row][m].value as number;
  it('with no edits, every actual row equals the page pipeline on the stored version', () => {
    expect(recompute({plan: stored, gmv, raw}).actual).toEqual(recomputeActuals(stored, gmv, raw, {}).rows);
  });
  it('an edit reaches the actuals that read the plan: AOV moves new customers, a COGS % moves coverage', () => {
    const base = recompute({plan: stored, gmv, raw});
    const aov = recompute({plan: stored, gmv, raw, edits: {aov: Object.fromEntries(months.map((_, i) => [i, 2_000]))}});
    expect(actualAt(aov, 122, 1)).not.toBeCloseTo(actualAt(base, 122, 1), 3);
    expect(actualAt(aov, 122, 1)).toBeCloseTo(actualAt(aov, 124, 1) / 2_000, 6); // new customers = new GMV ÷ the edited AOV
    const cogs = recompute({plan: stored, gmv, raw, edits: {r24: {0: 0.4}}});
    expect(actualAt(cogs, 84, 2)).toBeLessThan(actualAt(base, 84, 2)); // stock ÷ next month's planned COGS, now higher
  });
});

/* ---------- breakdown ---------- */
const L = recompute({plan, gmv, raw});
const ops = (b: Breakdown | null) => b?.operands.map((o) => [o.op, o.line, o.side, o.month, o.kind]);

/** Evaluates a breakdown's operands as the arithmetic they spell (op before, `after` closing). Null = not arithmetic (a check row). */
function evalOperands(o: readonly Operand[]): number | null {
  const tr: Record<string, string> = {'': '', '=': '', '+': '+', '−': '-', '×': '*', '÷': '/', '(': '(', '÷ (': '/ (', '− (': '- (', ') ×': ') *', ') ÷': ') /', '× (1 +': '* (1 +', '× (1 −': '* (1 -', 'max(0,': 'Math.max(0,'};
  let expr = '';
  for (const x of o) {
    if (!(x.op in tr)) return null;
    expr += `${tr[x.op]} (${x.value})${x.after ?? ''} `;
  }
  return Function(`"use strict"; return (${expr});`)() as number;
}

describe('breakdown: a cell as its operands, in the mockup order', () => {
  it('every computed cell on both sides: its operands, evaluated with their ops, give its result', () => {
    const CHECKS = new Set([85, 91, 125]); // pass / fail rows: compared, not arithmetic
    let n = 0;
    const bad: string[] = [];
    for (const r of SHEET_ROWS.filter((x) => x.unit)) for (const side of ['target', 'actual'] as const) for (let m = 0; m < N; m++) {
      const b = breakdown(r.row, m, side, L);
      if (!b || b.formulaText === null || b.result === null || CHECKS.has(r.row)) continue;
      if (b.operands.some((o) => o.value === null)) continue;
      const opens = b.operands.reduce((t, o) => t + (o.op.match(/\(/g)?.length ?? 0) - (o.op.match(/\)/g)?.length ?? 0) - (o.after?.match(/\)/g)?.length ?? 0), 0);
      if (opens !== 0) bad.push(`${side} row ${r.row} month ${m}: brackets do not balance`);
      const got = evalOperands(b.operands);
      // Row 41's plug rounds to ₱10k; totals are summed to whole centavos (withTotals), so a sum may sit a centavo off its parts.
      const tol = r.row === 41 ? 5_000 : 0.01;
      if (got === null || !(Math.abs(got - b.result) <= Math.max(tol, 1e-6 * Math.abs(b.result)))) bad.push(`${side} row ${r.row} month ${m}: ${got} vs ${b.result}`);
      n++;
    }
    expect(bad).toEqual([]);
    expect(n).toBeGreaterThan(800);
  });
  it('the stepped drivers, the website share and the plug explain themselves on the target side', () => {
    expect(ops(breakdown(24, 0, 'target', L))).toEqual([['', 24, 'target', 0, 'input']]);
    expect(ops(breakdown(24, 2, 'target', L))).toEqual([['', 24, 'target', 2, 'input']]); // typed over in any month; later months step on from it
    expect(ops(breakdown(46, 1, 'target', L))).toEqual([['', 49, 'target', 1, 'computed'], ['÷', 51, 'target', 1, 'computed']]);
    const p = breakdown(41, 7, 'target', L)!;
    expect(p.formulaText).toMatch(/^max\(0, coverage target/);
    expect(ops(p)).toEqual([['max(0,', 45, 'target', null, 'input'], ['×', 55, 'target', 8, 'computed'], ['−', 83, 'target', 6, 'computed'], ['+', 55, 'target', 7, 'computed']]);
    expect(p.operands[3].after).toBe(')');
    expect(ops(breakdown(41, 5, 'target', L))![0]).toEqual(['max(0,', 46, 'target', 0, 'input']);
    expect(ops(breakdown(41, 4, 'target', L))).toEqual([['', 41, 'target', 4, 'input']]);
  });
  it('CM1 target = Total GMV − Total COGS, both computed, valued, with the result', () => {
    const b = breakdown(56, 1, 'target', L)!;
    expect(b.formulaText).toBe('Total GMV − Total COGS');
    expect(ops(b)).toEqual([['', 51, 'target', 1, 'computed'], ['−', 55, 'target', 1, 'computed']]);
    expect(b.operands.map((o) => o.label)).toEqual(['Total GMV', 'Total COGS']);
    expect(close(b.result as number, (b.operands[0].value as number) - (b.operands[1].value as number))).toBe(true);
  });
  it('Marketplace GMV target: an input in the first month, last month × (1 + growth) after', () => {
    expect(ops(breakdown(48, 0, 'target', L))).toEqual([['', 48, 'target', 0, 'input']]);
    expect(breakdown(48, 0, 'target', L)!.formulaText).toBeNull();
    const b = breakdown(48, 2, 'target', L)!;
    expect(b.formulaText).toBe('last month × (1 + growth)');
    expect(ops(b)).toEqual([['', 48, 'target', 1, 'computed'], ['× (1 +', 8, 'target', 2, 'input']]);
    expect(ops(breakdown(48, 1, 'target', L))?.[0]).toEqual(['', 48, 'target', 0, 'input']);
  });
  it('CM1 actual reads the synced and typed lines; Marketplace GMV actual is synced, COGS typed', () => {
    expect(ops(breakdown(56, 0, 'actual', L))).toEqual([['', 51, 'actual', 0, 'computed'], ['−', 55, 'actual', 0, 'computed']]);
    expect(ops(breakdown(51, 0, 'actual', L))!.map((o) => o[4])).toEqual(['synced', 'synced', 'synced']);
    expect(ops(breakdown(55, 0, 'actual', L))!.map((o) => o[4])).toEqual(['typed', 'typed', 'typed']);
    expect(breakdown(48, 0, 'actual', L)!.operands[0].kind).toBe('synced');
  });
  it('cash actual: the first month starts from the typed opening cash, later months from last month', () => {
    const b0 = breakdown(90, 0, 'actual', L)!;
    expect(b0.formulaText).toBe("last month's cash (Aug: opening cash) + EBITDA + COGS − stock bought + bridge funding − settlement − freight");
    expect(ops(b0)).toEqual([['', 'opening_cash', 'actual', 0, 'typed'], ['+', 75, 'actual', 0, 'computed'], ['+', 55, 'actual', 0, 'computed'], ['−', 41, 'actual', 0, 'typed'], ['+', 87, 'actual', 0, 'typed'], ['−', 88, 'actual', 0, 'typed'], ['−', 89, 'actual', 0, 'typed']]);
    expect(b0.operands[0].value).toBe(500_000);
    const sum = b0.operands.reduce((t, o) => t + (o.op === '−' ? -1 : 1) * (o.value as number), 0);
    expect(close(b0.result as number, sum)).toBe(true);
    expect(ops(breakdown(90, 2, 'actual', L))![0]).toEqual(['', 90, 'actual', 1, 'computed']);
  });
  it('plan settings are one-value target operands (month null); constants have no line', () => {
    const b = breakdown(123, 1, 'actual', L)!;
    expect(ops(b)).toEqual([['', 121, 'actual', 1, 'computed'], ['×', 118, 'target', null, 'input'], ['×', 119, 'target', null, 'input']]);
    expect(breakdown(77, 0, 'target', L)!.operands[0]).toMatchObject({kind: 'constant', line: null, value: 1});
    expect(breakdown(103, 0, 'target', L)!.operands.every((o) => o.month === null && o.kind === 'input')).toBe(true);
  });
  it('an actual coverage reads next month PLANNED COGS; the last month says why it is empty', () => {
    expect(ops(breakdown(84, 0, 'actual', L))).toEqual([['', 83, 'actual', 0, 'computed'], ['÷', 55, 'target', 1, 'computed']]);
    expect(breakdown(84, N - 1, 'actual', L)!.note).toMatch(/last month/);
    expect(breakdown(8, 0, 'actual', L)!.note).toMatch(/first month/);
  });
  it('a line with no cell on that side has no breakdown', () => {
    expect(breakdown(64, 0, 'actual', L)).toBeNull(); // paid GMV has no actual
    expect(breakdown(47, 0, 'target', L)).toBeNull(); // a section row
  });
  it('every computed line on both sides has operands, and every operand names a line with that cell or a constant', () => {
    for (const r of SHEET_ROWS.filter((x) => x.unit)) for (const side of ['target', 'actual'] as const) for (let m = 0; m < N; m++) {
      const b = breakdown(r.row, m, side, L);
      if (!b) continue;
      if (b.formulaText === null) { expect(b.operands).toHaveLength(1); continue; }
      if (b.note) continue;
      expect(b.operands.length, `${side} row ${r.row} month ${m}`).toBeGreaterThan(0);
      for (const o of b.operands) if (o.kind !== 'constant') expect(o.label, `${side} row ${r.row}`).not.toBe('');
    }
  });
});

/* ---------- against the real workbook ---------- */
const WORKBOOK = process.env.PLAN_WORKBOOK;
const hasWb = !!WORKBOOK && existsSync(WORKBOOK);
describe.skipIf(!hasWb)('the real workbook: recomputing a version from its stored inputs gives every stored target', () => {
  it('every value row, every month, within the equality tests’ tolerance', async () => {
    const wb = await readWorkbook(WORKBOOK);
    const got = recomputeTargets({months: wb.months, targets: wb.targets});
    const bad: string[] = [];
    for (const r of SHEET_ROWS.filter((x) => x.unit)) {
      const id = targetId(r);
      (wb.targets[id] as (number | null)[]).forEach((want, i) => {
        const g = got[id][i];
        const same = want === null ? g === null : g !== null && close(g, want);
        if (!same) bad.push(`row ${r.row} (${id}) month ${i}`); // no figure printed: the repo is public
      });
    }
    expect(bad).toEqual([]);
  });
});

describe.skipIf(!hasWb)("the real workbook: an edited input ripples exactly as the workbook's own formulas do", () => {
  // The workbook's formula graph (scripts/extract-workbook-audit.py + test/support/xlsx-eval) with the same inputs changed, re-evaluated.
  const audit: Audit = hasWb ? (() => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), 'plan-model-')), 'audit.json');
    execFileSync('python3', ['-I', path.resolve(__dirname, '../scripts/extract-workbook-audit.py'), WORKBOOK as string, out], {stdio: 'pipe'});
    return JSON.parse(readFileSync(out, 'utf8')) as Audit;
  })() : {source: '', sheet: '', months: [], rows: []};
  const COLS = 'CDEFGHIJKLMNOPQRS'.split('');
  /**
   * Changes input cells (sheet units) in a copy of the audit and returns its evaluator. A ref marked `!` (BHR-11 follow-up) is a stepped driver's
   * formula cell typed over, as a person does in Excel: its formula is replaced by the value.
   */
  const edited = (cells: Record<string, (v: number) => number>) => {
    const a: Audit = JSON.parse(JSON.stringify(audit));
    for (const [key, f] of Object.entries(cells)) {
      const over = key.startsWith('!'), ref = over ? key.slice(1) : key;
      const [, c, r] = /^([A-Z]+)(\d+)$/.exec(ref)!;
      const cell = a.rows.find((x) => x.row === Number(r))!.cells.find((x) => x.c === c)!;
      if (over) {
        expect(cell.f, `${ref} is a formula`).toBeTruthy();
        cell.f = null;
      } else expect(cell.f, `${ref} is an input`).toBeFalsy();
      cell.v = f(cell.v as number);
    }
    return makeEvaluator(a);
  };
  const scenarios: [string, Record<string, (v: number) => number>, (wb: {targets: Record<string, (number | null)[]>}) => TargetEdits][] = [
    ['Aug Marketplace COGS % and ROAS up', {C24: (v) => v + 0.02, C9: (v) => v + 0.5}, (wb) => ({r24: {0: (wb.targets.r24[0] as number) + 0.02}, roas: {0: (wb.targets.roas[0] as number) + 0.5}})],
    ['coverage target and stock-up buffer up', {C45: (v) => v + 0.5, C46: (v) => v + 0.5}, (wb) => ({coverage: Object.fromEntries(wb.targets.coverage.map((v, i) => [i, (v as number) + 0.5])), r46: {0: (wb.targets.r46[0] as number) + 0.5}})],
    ['Aug Marketplace and Website GMV up 10%', {C48: (v) => v * 1.1, C49: (v) => v * 1.1}, (wb) => ({gmv_marketplace: {0: (wb.targets.gmv_marketplace[0] as number) * 1.1}, gmv_website: {0: (wb.targets.gmv_website[0] as number) * 1.1}})],
    ['Sep fulfilment % (its last typed month) up', {D30: (v) => v + 0.01}, (wb) => ({r30: {1: (wb.targets.r30[1] as number) + 0.01}})],
    // BHR-11 follow-up: a stepped driver typed over in a later month (its formula replaced by a value), the months after it stepping on from it.
    ["Jan'27 Marketplace COGS % typed over (a stepped driver's later month)", {'!H24': (v) => v - 0.03}, (wb) => ({r24: {5: (wb.targets.r24[5] as number) - 0.03}})],
    ["Nov'26 and Apr'27 Marketplace ROAS typed over, May'27 fulfilment %", {'!F9': (v) => v + 0.4, '!K9': (v) => v - 0.3, '!L30': (v) => v + 0.02}, (wb) => ({roas: {3: (wb.targets.roas[3] as number) + 0.4, 8: (wb.targets.roas[8] as number) - 0.3}, r30: {9: (wb.targets.r30[9] as number) + 0.02}})],
  ];
  // Coop sums its totals to whole centavos (withTotals), so after an edit a line can sit a few centavos off the workbook's unrounded float (seen: under ₱0.02).
  const CENTAVOS = 0.05;
  type Wb = {months: string[]; targets: Record<string, (number | null)[]>};
  /** BHR-11 follow-up: a scenario saved in two steps. The first save is stored with its pins and is the base of the second (as two plan versions). */
  const twoSaves = (first: (wb: Wb) => TargetEdits) => (wb: Wb, second: TargetEdits): Record<string, (number | null)[]> => {
    const base = {months: wb.months, targets: wb.targets}, e1 = first(wb);
    const v1 = {months: wb.months, targets: recomputeTargets(base, e1), pins: steppedSeries(base, e1).pins};
    return recomputeTargets(v1, second);
  };
  it.each([...scenarios.map((x) => [...x, null] as const), [
    "Apr'27 ROAS typed over in one version, then Nov'26 ROAS in the next: Apr'27 stays typed (as in Excel)", {'!F9': (v: number) => v + 0.4, '!K9': (v: number) => v - 0.3},
    (wb: Wb) => ({roas: {3: (wb.targets.roas[3] as number) + 0.4}}), twoSaves((wb) => ({roas: {8: (wb.targets.roas[8] as number) - 0.3}})),
  ] as const])('%s: every value row, every month, equals the re-evaluated workbook', async (_name, cells, toEdits, via) => {
    const wb = await readWorkbook(WORKBOOK);
    const ev = edited(cells as Record<string, (v: number) => number>);
    const got = via ? via(wb, toEdits(wb)) : recomputeTargets({months: wb.months, targets: wb.targets}, toEdits(wb));
    const bad: string[] = [];
    for (const r of SHEET_ROWS.filter((x) => x.unit)) {
      const id = targetId(r);
      COLS.forEach((c, i) => {
        const raw = ev.cellValue(`${isSingle(r) ? 'C' : c}${r.row}`);
        const want = r.unit === 'check' ? (String(raw).startsWith('OK') ? 1 : 0) : typeof raw === 'number' ? raw * unitScale(r.unit!) : null;
        if (r.row === 19 && i === 0) return; // a blank input: the stored target is no value, the model reads it as 0 (as Excel does)
        const g = got[id][i];
        if (want === null ? g !== null : g === null || !(close(g, want) || Math.abs(g - want) <= CENTAVOS)) bad.push(`row ${r.row} (${id}) month ${i}`); // no figure printed
      });
    }
    expect(bad).toEqual([]);
  });
});
