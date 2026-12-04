// BHR-11 Task 2: the solver. Synthetic numbers only (the repo is public and holds no plan figure). The workbook suite at the bottom runs only with
//   PLAN_WORKBOOK="/path/Business Plan.xlsx" npx vitest run test/plan-solve.test.ts
// and prints no figure. Exactness = plan-solve's tolerance: a millionth of the value, never under ₱0.02 on money (totals are whole centavos).
import {describe, expect, it} from 'vitest';
import {existsSync} from 'node:fs';
// @ts-expect-error plain .mjs shared with the private loader
import {readWorkbook} from '../scripts/plan-workbook.mjs';
import {SHEET_ROWS} from '../src/plan-sheet';
import {recompute, type ModelInputs, type ModelLine, type ModelLines, type Side} from '../src/plan-model';
import {invalidReason, isSingleDriver, option, optionParts, options, partsOf, solveFor, tolerance, withPart, type Part, type SolveOption} from '../src/plan-solve';
import {gmv, months, planFixture, raw} from './support/plan-fixture';
import {planTargetSave} from '../src/plan-save';

const inputs: ModelInputs = {plan: planFixture(), gmv, raw};
const L = recompute(inputs);
const MONEY = new Set(['php', 'peso', 'mn']);
const isMoney = (line: ModelLine) => line === 'opening_cash' || MONEY.has(SHEET_ROWS.find((r) => r.row === line)?.unit ?? '');
const tol = tolerance; // a millionth of the value, never under ₱0.02 on money (totals are summed to whole centavos)
const read = (lines: ModelLines, line: ModelLine, m: number, side: Side): number | null =>
  line === 'opening_cash' ? lines.openingCash : side === 'target' ? lines.target[line]?.[m] ?? null : lines.actual[line]?.[m]?.value ?? null;
const t = (line: number, month: number | null): Part => ({line, side: 'target', month});
const a = (line: ModelLine, month: number | null): Part => ({line, side: 'actual', month});
const find = (o: SolveOption[], p: Part) => o.find((x) => x.part.line === p.line && x.part.side === p.side && x.part.month === p.month);

/** Applies every usable option and recomputes: the cell must land on the value typed (or, flagged inexact, on what the option said). */
function roundTrip(inp: ModelInputs, line: ModelLine, m: number, side: Side, goal: number, bad: string[]): number {
  let n = 0;
  for (const o of options(inp, line, m, side, goal)) {
    if (o.disabled || o.value === null) continue;
    const got = read(recompute(withPart(inp, o.part, o.value)), line, m, side);
    const where = `${side} ${line} month ${m} via ${o.part.side} ${o.part.line}@${o.part.month}`;
    if (got === null) { bad.push(`${where}: no value`); continue; }
    if (Math.abs(got - (o.achieved as number)) > tol(line, got)) bad.push(`${where}: lands off what it said`);
    if (o.exact ? Math.abs(got - goal) > tol(line, goal) : !isMoney(line) || Math.abs(got - goal) > 5_000) bad.push(`${where}: off the goal (exact ${o.exact})`);
    n++;
  }
  return n;
}

describe('solveFor: the part value whose recompute gives the value typed', () => {
  it('CM1 target, by Marketplace COGS %: the stepped driver is solved in its typed month and carries into the cell', () => {
    // Sep (month 1): CM1 = GMV − (MP GMV × COGS % + Web × 0.35 + Events × 0.4), and Sep's COGS % = Aug's + the plan's step (0 here).
    const r = solveFor(inputs, 56, 1, 'target', 120_000, t(24, 0));
    const mp = 110_000, web = 24_000, ev = 20_000;
    const want = (mp + web + ev - 120_000 - web * 0.35 - ev * 0.4) / mp;
    expect(r && 'value' in r && r.exact).toBe(true);
    if (r && 'value' in r) expect(Math.abs(r.value - want)).toBeLessThan(1e-9);
    expect(read(recompute(withPart(inputs, t(24, 0), want)), 56, 1, 'target')).toBeCloseTo(120_000, 2);
  });
  it('a nonlinear part (ROAS divides) still lands exactly', () => {
    const r = solveFor(inputs, 66, 2, 'target', 20_000, t(9, 0));
    expect(r && 'value' in r && r.exact).toBe(true);
    if (r && 'value' in r) expect(read(recompute(withPart(inputs, t(9, 0), r.value)), 66, 2, 'target')).toBeCloseTo(20_000, 2);
  });
  it('flat when the part does not move the cell; null when no finite value reaches it', () => {
    expect(solveFor(inputs, 90, 3, 'actual', 1, a(52, 3))).toEqual({flat: true}); // cash adds COGS back
    expect(solveFor(inputs, 66, 2, 'target', 0, t(9, 0))).toBeNull(); // ad spend 0 needs an infinite ROAS
  });
  it("the restock plug rounds to ₱10k: a multiple lands exactly, anything else lands on the nearest step and says so", () => {
    const plug = L.target[41][7] as number;
    const hit = solveFor(inputs, 41, 7, 'target', plug + 20_000, t(24, 0));
    expect(hit && 'value' in hit && hit.exact).toBe(true);
    const near = solveFor(inputs, 41, 7, 'target', plug + 23_000, t(24, 0));
    expect(near && 'value' in near && !near.exact && Math.abs(near.achieved - (plug + 23_000)) <= 5_000 && near.achieved % 10_000 === 0).toBe(true);
  });
  it('a plan setting is changed in every month, as the engine writes a setting', () => {
    const r = solveFor(inputs, 122, 2, 'target', 100, t(119, null));
    expect(r && 'value' in r && r.exact).toBe(true);
    if (r && 'value' in r) expect(withPart(inputs, t(119, null), r.value).edits!.aov).toEqual(Object.fromEntries(months.map((_, i) => [i, r.value])));
  });
});

describe('options: the parts that move a cell, in the mockup order', () => {
  it('CM1 target: COGS % first (Marketplace, Website, Events), then the growth drivers, as the mockup lists them, all in the cell\'s month', () => {
    const o = options(inputs, 56, 1, 'target', 110_000);
    expect(o.slice(0, 5).map((x) => [x.part.line, x.part.month])).toEqual([[24, 1], [25, 1], [26, 1], [8, 1], [12, 1]]);
    expect(o.every((x) => x.part.side === 'target' && x.kind === 'input')).toBe(true);
    expect(new Set(o.map((x) => `${x.part.line}@${x.part.month}`)).size).toBe(o.length);
  });
  it("a later month's CM1 target (Jan'27): that month's own drivers first; saving the first option moves that month and later, never earlier", () => {
    const m = 5, cm1 = L.target[56][m] as number;
    const o = options(inputs, 56, m, 'target', cm1 + 5_000);
    const first = o.find((x) => !x.disabled && x.value !== null)!;
    expect(first.part).toEqual(t(24, m)); // Marketplace COGS %, Jan'27 (not the base month's, which moved every month)
    const firstOther = o.findIndex((x) => x.part.month !== m);
    expect(firstOther).toBeGreaterThan(0);
    expect(o.slice(firstOther).every((x) => x.part.month !== m)).toBe(true); // every same-month part comes before any other month's
    const save = planTargetSave({months, targets: L.targets}, {}, [{month: months[m], metric: 'r24', value: first.value as number}]);
    expect(save.ok).toBe(true);
    if (!save.ok) return;
    expect(Math.abs((save.after.cm1[m] as number) - (cm1 + 5_000))).toBeLessThanOrEqual(tol(56, cm1));
    // Before Jan'27 only Dec'26's forward coverage moves (it reads next month's COGS, as the workbook's does).
    expect(save.writes.filter((w) => w.month < months[m]).map((w) => w.metric)).toEqual(['r84']);
    expect(save.after.r24.slice(m)).toEqual(save.after.r24.slice(m).map(() => first.value)); // later months follow (the fixture's step is 0)
  });
  it('a single-driver target in a later month changes that month\'s driver (ROAS for ad spend, COGS % for COGS)', () => {
    expect(optionParts(inputs, 66, 6, 'target')[0]).toEqual(t(9, 6));
    expect(optionParts(inputs, 52, 6, 'target')[0]).toEqual(t(24, 6));
    expect(optionParts(inputs, 48, 6, 'target')[0]).toEqual(t(8, 6));
    expect(isSingleDriver(52, 'target', t(24, 6))).toBe(true);
    expect(isSingleDriver(82, 'target', optionParts(inputs, 82, 7, 'target')[0])).toBe(false); // a plug month has no purchases input: a pick list
  });
  it('cash actual: bridge funding, stock bought, opening cash, settlement and freight first; COGS has no effect on it', () => {
    const o = options(inputs, 90, 3, 'actual', 2_000_000);
    expect(o.slice(0, 5).map((x) => [x.part.line, x.part.month])).toEqual([[87, 3], [41, 3], ['opening_cash', 0], [88, 3], [89, 3]]);
    expect(find(o, a(52, 3))?.disabled).toBe("doesn't move it in Nov");
  });
  it('an actual cell is never solved by a plan driver, only by typed / synced lines and the plan settings it reads', () => {
    const o = options(inputs, 123, 2, 'actual', 50_000);
    expect(o.every((x) => x.part.side === 'actual' || x.part.month === null)).toBe(true);
    expect(find(o, a(48, 1))?.kind).toBe('synced');
    expect(find(o, t(118, null))?.kind).toBe('input');
  });
  it('an input cell is its own one option', () => {
    const o = options(inputs, 24, 0, 'target', 0.25);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({part: t(24, 0), value: 0.25, exact: true, disabled: null});
  });
  it('a check row has no options', () => expect(options(inputs, 85, 1, 'target', 1)).toEqual([]));
  it('optionParts + option, one at a time (solve the shown few first), equal options()', () => {
    const parts = optionParts(inputs, 72, 2, 'target');
    expect(parts.map((p) => option(inputs, 72, 2, 'target', 30_000, p))).toEqual(options(inputs, 72, 2, 'target', 30_000));
  });
});

describe('options: an impossible part is disabled with the reason', () => {
  it('a closed month', () => {
    const closed: ModelInputs = {...inputs, closes: {[months[1]]: {by: 'x', at: '2026-10-01', planVersion: 1, gmv: {}}}};
    const o = options(closed, 56, 1, 'actual', 50_000);
    expect(o.filter((x) => x.part.month === 1).every((x) => x.disabled === 'Sep is closed' && x.value === null)).toBe(true);
  });
  it('a negative %, a share over 100%', () => {
    expect(find(options(inputs, 52, 1, 'target', -1_000), t(24, 1))?.disabled).toBe('needs a negative %');
    expect(find(options(inputs, 52, 1, 'target', 200_000), t(24, 1))?.disabled).toBe('needs over 100%');
  });
  it('a ROAS of 0 or less, growth of −100% or lower', () => {
    expect(find(options(inputs, 66, 2, 'target', -5_000), t(9, 2))?.disabled).toBe('needs a ROAS of 0 or less');
    expect(find(options(inputs, 48, 2, 'target', -10_000), t(8, 2))?.disabled).toBe('needs growth of −100% or lower');
  });
  it('a negative amount on a line that cannot be negative; opening cash may go negative (an overdraft)', () => {
    const ebitda = L.target[75][1] as number;
    expect(find(options(inputs, 75, 1, 'target', ebitda + 80_000), t(33, 1))?.disabled).toBe('needs a negative amount');
    const o = options(inputs, 90, 0, 'actual', -1_000_000);
    expect(find(o, a('opening_cash', 0))).toMatchObject({disabled: null, exact: true});
    expect((find(o, a('opening_cash', 0))?.value as number) < 0).toBe(true);
    expect(find(o, a(87, 0))?.disabled).toBe('needs a negative amount');
  });
  it('a part-event; a whole number of events is fine', () => {
    const ev = L.target[50][1] as number;
    expect(find(options(inputs, 50, 1, 'target', ev * 1.25), t(16, 1))?.disabled).toBe('needs 2.5 events, not a whole number');
    expect(find(options(inputs, 50, 1, 'target', ev * 1.5), t(16, 1))).toMatchObject({value: 3, disabled: null});
  });
  it('the reasons, one by one', () => {
    expect(invalidReason(t(118, null), 1.2)).toBe('needs over 100%');
    expect(invalidReason(t(119, null), 0)).toBe('needs zero or less');
    expect(invalidReason(t(44, null), 0)).toBeNull();
    expect(invalidReason(a('opening_cash', 0), -5)).toBeNull();
    expect(invalidReason(a(9, 1), 0)).toBe('needs a ROAS of 0 or less');
    expect(invalidReason(t(8, 1), -1)).toBe('needs growth of −100% or lower');
    expect(invalidReason(t(8, 1), -0.5)).toBeNull();
    expect(invalidReason(t(30, 2), Infinity)).toBe("can't reach it");
  });
});

/* ---------- every line × part ---------- */
const CHECK = new Set(SHEET_ROWS.filter((r) => r.unit === 'check').map((r) => r.row));
const VALUE_ROWS = SHEET_ROWS.filter((r) => r.unit && !CHECK.has(r.row)).map((r) => r.row);
/** A value a little off the current one (5% up, or a unit's nudge from zero). */
const goalNear = (line: ModelLine, v: number) => (Math.abs(v) > 1e-9 ? v * 1.05 : isMoney(line) ? 1_000 : 0.01);

describe('every line × part round-trips', () => {
  // The first month, the restock buffer month (Jan'27), a coverage plug month (Mar'27); PLAN_SOLVE_ALL_MONTHS=1 adds a stepped month and the last.
  it.each(process.env.PLAN_SOLVE_ALL_MONTHS ? [0, 1, 5, 7, 9] : [0, 5, 7])('month %i: every usable option, applied, gives the value typed', {timeout: 60_000}, (m) => {
    const bad: string[] = [];
    let n = 0;
    for (const side of ['target', 'actual'] as const) for (const line of VALUE_ROWS) {
      const cur = read(L, line, m, side);
      if (cur === null) continue;
      const parts = partsOf(line, m, side, L);
      if (!parts.length) continue;
      n += roundTrip(inputs, line, m, side, goalNear(line, cur), bad);
    }
    expect(bad).toEqual([]);
    expect(n).toBeGreaterThan(150);
  });
});

/* ---------- against the real workbook ---------- */
const WORKBOOK = process.env.PLAN_WORKBOOK;
const hasWb = !!WORKBOOK && existsSync(WORKBOOK);
describe.skipIf(!hasWb)('the real workbook: every usable option round-trips (no figure printed)', () => {
  it('CM1, EBITDA, the plug, stock, coverage and cash, both sides, every month', async () => {
    const wb = await readWorkbook(WORKBOOK);
    const inp: ModelInputs = {plan: {months: wb.months, targets: wb.targets}, gmv, raw};
    const lines = recompute(inp);
    const bad: string[] = [];
    let n = 0;
    for (const line of [56, 75, 41, 83, 84, 90]) for (const side of ['target', 'actual'] as const) wb.months.forEach((_: string, m: number) => {
      const cur = read(lines, line, m, side);
      if (cur !== null && partsOf(line, m, side, lines).length) n += roundTrip(inp, line, m, side, goalNear(line, cur), bad);
    });
    expect(bad).toEqual([]); // row / month / part only: no figure
    expect(n).toBeGreaterThan(100);
  }, 120_000);
});
