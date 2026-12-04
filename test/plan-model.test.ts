// BHR-11 Task 1: the plan model. Synthetic numbers only (the repo is public and holds no plan figure). The workbook suite at the bottom runs only with
//   PLAN_WORKBOOK="/path/Business Plan.xlsx" npx vitest run test/plan-model.test.ts
// and proves recomputing a version's targets from its inputs gives every stored target (the loader's own read of the workbook).
import {describe, expect, it} from 'vitest';
import {existsSync} from 'node:fs';
// @ts-expect-error plain .mjs shared with the private loader
import {readWorkbook} from '../scripts/plan-workbook.mjs';
import {INPUT_TARGET_IDS, LINES, resolveActuals, type ActualCell, type LineSeries} from '../src/plan-compute';
import {SHEET_ROWS, SHEET_TARGET_IDS, sheetActuals, targetId} from '../src/plan-sheet';
import {breakdown, isTargetInput, recompute, recomputeActuals, recomputeTargets, type Breakdown} from '../src/plan-model';

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const N = 4;
const months = Array.from({length: N}, (_, i) => `2026-${String(8 + i).padStart(2, '0')}-01`);
const rep = (v: number) => months.map(() => v);
/** A small synthetic plan version: input targets only. */
function inputs(): Record<string, (number | null)[]> {
  const t: Record<string, (number | null)[]> = {};
  for (const id of INPUT_TARGET_IDS) t[id] = rep(0);
  Object.assign(t, {
    gmv_marketplace: [100_000, null, null, null], gmv_website: [20_000, null, null, null],
    r8: rep(0.1), r12: rep(0.2), roas: rep(4), r13: rep(5), r10: rep(0.5), r14: rep(0.4), r16: rep(2), r17: rep(10_000), r18: rep(500), r19: [null, 3_000, 3_000, 3_000], r20: rep(2_000),
    r24: rep(0.3), r25: rep(0.35), r26: rep(0.4), r28: rep(0.2), r29: rep(0.05), r30: rep(0.07), r31: rep(4_000),
    r33: rep(50_000), r34: rep(10_000), r35: rep(5_000), r36: rep(2_000), r37: rep(1_000), r38: rep(3_000), inv_purchases: rep(40_000),
    r44: rep(80_000), coverage: rep(2), r46: rep(0.1), bridge_funding: [100_000, 0, 0, 0], liability_settlement: rep(0), freight_onetime: [0, 5_000, 0, 0],
    r98: rep(1_000_000), r99: rep(0.5), r100: rep(0.2), r101: rep(0.5), r102: rep(0.4), r105: rep(10), r106: rep(30), r109: rep(0.1),
    repeat_rate: rep(0.2), aov: rep(1_000), r120: rep(10),
  });
  return t;
}
const plan = {months, targets: inputs()};
const T = recomputeTargets(plan);

describe('recomputeTargets: the workbook formulas from the inputs', () => {
  it('returns a series for every sheet value row, and leaves every input cell as given', () => {
    expect(Object.keys(T).sort()).toEqual([...SHEET_TARGET_IDS].sort());
    for (const id of SHEET_TARGET_IDS) for (let i = 0; i < N; i++) if (isTargetInput(id, i)) expect(T[id][i], `${id} ${i}`).toBe(plan.targets[id]?.[i] ?? null);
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
    expect(close(T.r84[3] as number, (T.r83[3] as number) / (cogs(3) * 1.1))).toBe(true);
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
    const junk = {months, targets: {...inputs(), cm1: rep(1), cash: rep(-5), gmv_marketplace: [100_000, 1, 1, 1]}};
    expect(recomputeTargets(junk)).toEqual(T);
  });
  it('an edited input moves every line built from it, in that month and later', () => {
    const p = {months, targets: {...inputs(), r24: [0.3, 0.25, 0.3, 0.3]}};
    const U = recomputeTargets(p);
    expect(U.r52[0]).toBe(T.r52[0]);
    expect(U.r52[1]).toBeLessThan(T.r52[1] as number);
    expect(U.cm1[1]).toBeGreaterThan(T.cm1[1] as number);
    expect(U.cash[3]).toBe(T.cash[3]); // cash adds COGS back (EBITDA + COGS − stock bought), so a COGS % does not move it
    expect(U.r83[3]).toBeGreaterThan(T.r83[3] as number); // stock on hand is a running balance: less COGS, more stock from then on
  });
});

/* ---------- actuals ---------- */
const cell = (v: number): ActualCell => ({value: v, state: 'ok'});
const gmv = {gmv_marketplace: rep(90_000).map(cell), gmv_website: rep(25_000).map(cell), gmv_events: rep(15_000).map(cell), gmv_total: rep(130_000).map(cell)};
const raw: LineSeries = {...Object.fromEntries(LINES.map((l) => [l.id, rep(1_000)])), opening_cash: [500_000], opening_inventory: [70_000], opening_customers: [5], gmv_website: [null, 30_000, null, null]};

describe('recomputeActuals: the page pipeline in one step', () => {
  it('equals resolveActuals + sheetActuals, cell for cell', () => {
    const r = resolveActuals(plan, gmv, raw, {});
    const {rows, resolved} = recomputeActuals(plan, gmv, raw, {});
    expect(resolved).toEqual(r);
    expect(rows).toEqual(sheetActuals(plan, r.actuals, r.lines));
    expect(rows[49][1].value).toBe(30_000); // a channel override replaces its synced value
  });
});

/* ---------- breakdown ---------- */
const L = recompute({plan, gmv, raw});
const ops = (b: Breakdown | null) => b?.operands.map((o) => [o.op, o.line, o.side, o.month, o.kind]);

describe('breakdown: a cell as its operands, in the mockup order', () => {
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
