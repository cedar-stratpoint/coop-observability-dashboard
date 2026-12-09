// BHR-11: the plan model. One engine for the Business Plan sheet's TARGETS and ACTUALS: every value line (src/plan-sheet.json) is a formula over
// operands, per month. recomputeTargets() works a plan version's formula targets out again from its input targets (the workbook's own formulas);
// recomputeActuals() is the page's actual pipeline (resolveActuals + sheetActuals). breakdown() explains one cell as its operands, in the approved
// mockup's order and wording (knowledge/tasks/2026-12-04-bhr-11-mockup.html). Pure, no I/O, money in pesos. No figure lives here.
// The formulas are NOT copied: the target side feeds its computed GMV and cost lines through the same functions the actuals use (marginCells,
// cashSeries, inventorySeries, coverageSeries, customerSeries, assumptionsAt via sheetActuals); only the rows the actual side has no formula for
// (the driver rows: GMV growth, cost %, paid share and ROAS, the market-sizing statics) are worked out here, as the workbook has them.
import {
  INPUT_TARGET_IDS, LINE_TARGET_ID, assumptionsAt, holdsTarget, cashSeries, coverageSeries, customerSeries, inventorySeries, marginCells, resolveActuals,
  sheetTargetId, totalCells, valueNear, withTotals, type ActualCell, type ClosedMonth, type LineSeries, type ResolvedActuals,
} from './plan-compute';
import {EVENT_COSTS_ROW, EVENT_PART_ROWS, OVERRIDE_ROW, SHEET_ROWS, actualKind, computedInfo, isSingle, isTypedRow, rowName, sheetActuals, sheetRow, targetId} from './plan-sheet';

type Series = (number | null)[];
/**
 * The stepped-driver months typed over (BHR-11 follow-up), as a plan version keeps them (plan_versions.meta.pins): target id -> 'YYYY-MM-01' ->
 * the month's own step, the one the chain had there before it was typed over. A typed month holds its value when an earlier month changes, as a
 * typed-over cell does in the workbook; put back on its step (a Revert, an Undo), it is not typed over any more.
 */
export type Pins = Readonly<Record<string, Readonly<Record<string, number>>>>;
type Plan = {months: readonly string[]; targets: Record<string, Series>; pins?: Pins};
export type Side = 'target' | 'actual';
/** A line of the model: a sheet row, or opening cash (typed under row 90, no sheet row of its own). */
export type ModelLine = number | 'opening_cash';

/* ---------- which target cells are inputs ---------- */

/** Marketplace and Website GMV: the first month is a workbook input (C48, C49), every later month is last month × (1 + growth). */
const GMV_SEED_IDS: readonly string[] = ['gmv_marketplace', 'gmv_website'];
/**
 * The driver rows the workbook steps month over month (row 9 `=C9+0.2`, row 24 `=C24-0.75%`, ..., then `=L9`): typed up to the month before the
 * first formula month, then last month + a step. The step is the plan's own (this month's stored value − last month's, in the BASE version), so no
 * workbook figure lives here. Every month of these rows is an input, like typing over a cell in the workbook: the month typed takes the value typed,
 * every later month keeps stepping from it, and an earlier month never moves.
 */
export const STEPPED_FROM: Readonly<Record<string, number>> = {roas: 1, r10: 1, r13: 1, r14: 1, r24: 1, r25: 1, r26: 1, r30: 2};
/** Row 46: the first month is the stock-up buffer in months (C46, an input); later months are Website GMV ÷ Total GMV (`=D49/D51`). */
const SHARE_ID = 'r46';
/**
 * Row 41, inventory purchases: the workbook's restock plug in some months, rounded to ₱10k ('YYYY-MM' of the vSept26 plan layout):
 * buffer = MROUND(MAX(0, buffer months (C46) × COGS two months on + this month's and next month's COGS − last month's stock), 10)  (H41)
 * coverage = MROUND(MAX(0, coverage target (C45) × next month's COGS − last month's stock + this month's COGS), 10)                (J41 to Q41)
 * Every other month is typed.
 */
export const PLUG_MONTHS: Readonly<Record<string, 'buffer' | 'coverage'>> = {
  '2027-01': 'buffer', '2027-03': 'coverage', '2027-04': 'coverage', '2027-05': 'coverage', '2027-06': 'coverage', '2027-07': 'coverage',
  '2027-08': 'coverage', '2027-09': 'coverage', '2027-10': 'coverage',
};
export const PLUG_ROUND = 10_000; // MROUND(…, 10) in ₱'000 = to the nearest ₱10k
const plugAt = (months: readonly string[], i: number): 'buffer' | 'coverage' | null => PLUG_MONTHS[months[i]?.slice(0, 7) ?? ''] ?? null;
/**
 * True when a plan version's target `id` in month `i` is an INPUT (typed, never recomputed): the sheet's input rows (INPUT_TARGET_IDS) in the
 * months the workbook types them, plus the first month of Marketplace and Website GMV, plus every month of a stepped driver (typed over, as in the
 * workbook; later months step on from it). The website share after the first month and the restock-plug months of inventory purchases are formulas.
 * Every other target cell is a formula too.
 */
export function isTargetInput(id: string, i: number, months: readonly string[]): boolean {
  if (i === 0 && GMV_SEED_IDS.includes(id)) return true;
  if (!INPUT_TARGET_IDS.includes(id)) return false;
  if (id in STEPPED_FROM) return true;
  if (id === SHARE_ID) return i === 0;
  if (id === 'inv_purchases') return plugAt(months, i) === null;
  return true;
}
/** Changed input cells: target id -> month index -> new value (null = blank). */
export type TargetEdits = Readonly<Record<string, Readonly<Record<number, number | null>>>>;

/* ---------- recompute ---------- */

const ok = (value: number): ActualCell => ({value, state: 'ok'});
const cellOf = (v: number | null): ActualCell => (v === null || !Number.isFinite(v) ? {value: null, state: 'gap'} : ok(v));
const quot = (a: number, b: number): number | null => (b !== 0 ? a / b : null);

/** The month-over-month step of each stepped driver, from the base version: step[i] = stored[i] − stored[i − 1] (null before the first formula month). */
export function driverSteps(plan: Plan): Record<string, Series> {
  const out: Record<string, Series> = {};
  for (const [id, from] of Object.entries(STEPPED_FROM)) out[id] = plan.months.map((_, i) => (i < from ? null : (plan.targets[id]?.[i] ?? 0) - (plan.targets[id]?.[i - 1] ?? 0)));
  return out;
}

const sameStep = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
/**
 * The stepped drivers of a plan version with `edits` on top, and the months typed over after it. A month is last month + its step, unless it is
 * typed over (the version's pins, or an edit now), when it holds its value. The step is the base version's (this month − last month), except at a
 * month typed over, where it is the step the pin keeps. A typed month back on its step is not typed over any more. With no pins and no edits this
 * gives the version's own values back, so a saved version reloads as saved.
 */
export function steppedSeries(plan: Plan, edits: TargetEdits = {}): {series: Record<string, Series>; pins: Record<string, Record<string, number>>} {
  const n = plan.months.length;
  const steps = driverSteps(plan);
  const series: Record<string, Series> = {}, pins: Record<string, Record<string, number>> = {};
  for (const [id, from] of Object.entries(STEPPED_FROM)) {
    const s: Series = plan.months.map((_, i) => plan.targets[id]?.[i] ?? null);
    const typed = new Set<number>();
    for (const [k, v] of Object.entries(edits[id] ?? {})) { const i = Number(k); if (Number.isInteger(i) && i >= 0 && i < n) { s[i] = v; typed.add(i); } }
    const was = plan.pins?.[id] ?? {};
    const kept: Record<string, number> = {};
    for (let i = from; i < n; i++) {
      const key = plan.months[i];
      const step = key in was ? was[key] : steps[id][i] ?? 0;
      const stepped = (s[i - 1] ?? 0) + step;
      if (!typed.has(i) && !(key in was)) { s[i] = stepped; continue; }
      const v = s[i];
      if (v === null || !sameStep(v, stepped)) kept[key] = step;
    }
    series[id] = s;
    if (Object.keys(kept).length) pins[id] = kept;
  }
  return {series, pins};
}
/** A version's pins as stored (plan_versions.meta.pins), checked: only stepped drivers, 'YYYY-MM-01' months, finite steps. Anything else is none. */
export function readPins(x: unknown): Pins {
  const out: Record<string, Record<string, number>> = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
  for (const [id, cells] of Object.entries(x as Record<string, unknown>)) {
    if (!(id in STEPPED_FROM) || !cells || typeof cells !== 'object' || Array.isArray(cells)) continue;
    for (const [m, step] of Object.entries(cells as Record<string, unknown>)) {
      if (/^\d{4}-(0[1-9]|1[0-2])-01$/.test(m) && typeof step === 'number' && Number.isFinite(step)) (out[id] ??= {})[m] = step;
    }
  }
  return out;
}

/**
 * Every value line's target, worked out from a plan version with the workbook's formulas. `plan` = the BASE version: its input cells (isTargetInput),
 * its driver steps (driverSteps) and its typed-over months (pins, steppedSeries); `edits` = changed input cells on top of it (an edit to a formula cell is ignored: formulas are never typed over).
 * Its stored formula targets are never read. Returns a series per sheet target id (src/plan-sheet.json), in pesos, inputs as given.
 * Like the workbook, a blank input reads as 0 (row 19 has no first month) and a divide by zero is no value (null).
 */
export function recomputeTargets(plan: Plan, edits: TargetEdits = {}): Record<string, Series> {
  const n = plan.months.length;
  const idx = Array.from({length: n}, (_, i) => i);
  const inp: Record<string, Series> = {};
  for (const [id, s] of Object.entries(plan.targets)) inp[id] = [...s];
  for (const [id, cells] of Object.entries(edits)) for (const [k, v] of Object.entries(cells)) {
    const i = Number(k);
    if (!isTargetInput(id, i, plan.months)) continue;
    (inp[id] ??= idx.map(() => null))[i] = v;
  }
  // Stepped drivers: last month + its step, so an edit carries forward; a month typed over (now or in an earlier save) holds its value.
  Object.assign(inp, steppedSeries(plan, edits).series);
  const at = (id: string, i: number): number => inp[id]?.[i] ?? 0;
  const one = (id: string, i: number): number => valueNear(inp[id], i) ?? 0; // a one-value setting: that month's own (closed months keep theirs)
  const rid = (row: number): string => targetId(sheetRow(row)!);
  const tin = (row: number, i: number): number => (isSingle(sheetRow(row)!) ? one(rid(row), i) : at(rid(row), i));

  // The market-sizing statics (rows 103, 107, 108, 110, 111), one value each month like every setting.
  const r103 = idx.map((i) => tin(98, i) * tin(99, i) * (1 - tin(100, i)) * tin(101, i) * tin(102, i));
  const r107 = idx.map((i) => (tin(105, i) + tin(106, i)) / 2);
  const r108 = r107.map((v) => v * 1_000_000); // ₱mn -> pesos (the sheet: × 1,000 into ₱'000)
  const r110 = idx.map((i) => r108[i] * tin(109, i));
  const r111 = idx.map((i) => quot(r108[i], r103[i])); // pesos per household (the sheet: ₱'000 × 1,000 ÷ households)

  // The GMV chain (rows 48-50).
  const mp: number[] = [], web: number[] = [];
  for (const i of idx) {
    mp.push(i === 0 ? at('gmv_marketplace', 0) : mp[i - 1] * (1 + tin(8, i)));
    web.push(i === 0 ? at('gmv_website', 0) : web[i - 1] * (1 + tin(12, i)));
  }
  const ev = idx.map((i) => tin(16, i) * tin(17, i));
  // The cost lines the sheet works out from the drivers (rows 52-54, 59-61, 64-70); the overhead and cash lines are inputs.
  const paidMp = idx.map((i) => mp[i] * tin(10, i)), paidWeb = idx.map((i) => web[i] * tin(14, i));
  const driven: Record<string, Series> = {
    marketplace_cogs: idx.map((i) => mp[i] * tin(24, i)), website_cogs: idx.map((i) => web[i] * tin(25, i)), events_cogs: idx.map((i) => ev[i] * tin(26, i)),
    platform_fees: idx.map((i) => mp[i] * tin(28, i) + web[i] * tin(29, i)), fulfilment: idx.map((i) => (mp[i] + web[i]) * tin(30, i)), event_costs: idx.map((i) => tin(16, i) * tin(31, i)),
    ad_marketplace: idx.map((i) => quot(paidMp[i], tin(9, i))), ad_website: idx.map((i) => quot(paidWeb[i], tin(13, i))), event_marketing: idx.map((i) => tin(16, i) * tin(18, i)),
    content_socials: idx.map((i) => tin(20, i)), other_spend: idx.map((i) => tin(19, i)),
  };
  const typed: LineSeries = {};
  for (const [line, target] of Object.entries(LINE_TARGET_ID)) typed[line] = driven[line] ?? idx.map((i) => at(target, i));
  // Row 46 after the first month: Website GMV ÷ Total GMV.
  const share = (inp[SHARE_ID] ??= idx.map(() => null));
  for (let i = 1; i < n; i++) share[i] = quot(web[i], mp[i] + web[i] + ev[i]);
  // Row 41's restock plug, month by month: it reads last month's stock on hand, which reads the purchases before it.
  const preCogs = withTotals(typed).cogs ?? []; // row 55, summed (and rounded) the way every formula reads it; COGS never reads the purchases
  const cogsAt = (i: number): number => preCogs[i] ?? 0; // beyond the plan reads as 0, like a blank cell
  const purchases = (inp.inv_purchases ??= idx.map(() => null));
  let stock = one(rid(44), 0);
  for (const i of idx) {
    const before = stock, kind = plugAt(plan.months, i);
    if (kind === 'buffer') purchases[i] = Math.round(Math.max(0, at(SHARE_ID, 0) * cogsAt(i + 2) + cogsAt(i) + cogsAt(i + 1) - before) / PLUG_ROUND) * PLUG_ROUND;
    if (kind === 'coverage') purchases[i] = Math.round(Math.max(0, one(rid(45), i) * cogsAt(i + 1) - before + cogsAt(i)) / PLUG_ROUND) * PLUG_ROUND;
    stock = before + (purchases[i] ?? 0) - cogsAt(i);
  }
  typed.inv_purchases_paid = idx.map((i) => purchases[i] ?? 0);
  // The workbook's cash starts from 0 (C90 = C87 + C86 − C88 − C89); its opening stock and customers are the settings in rows 44 and 120.
  const lines = withTotals({...typed, opening_cash: [0], opening_inventory: [one(rid(44), 0)], opening_customers: [one(rid(120), 0)]});

  const mpCells = mp.map(cellOf), webCells = web.map(cellOf), evCells = ev.map(cellOf);
  const gmvTotal = totalCells([evCells, webCells, mpCells]);
  const margins = marginCells(gmvTotal, lines);
  const onHand = inventorySeries(lines, n);
  // Forward coverage reads next month's COGS; the last month grows its own COGS with that month's Marketplace growth (S84 = S83 ÷ (S55 × (1 + S8))).
  const cogs = lines.cogs ?? [];
  const nextCogs: Series = [...cogs, n ? (cogs[n - 1] ?? 0) * (1 + tin(8, n - 1)) : null];
  const settings: Plan = {months: plan.months, targets: {...inp, r103: r103, r110: r110}};
  const customers = customerSeries(mpCells, webCells, lines, (i) => assumptionsAt(settings, i));
  const derived: Record<string, ActualCell[]> = {
    gmv_marketplace: mpCells, gmv_website: webCells, gmv_events: evCells, gmv_total: gmvTotal, ...margins,
    cash: cashSeries(margins.ebitda, lines), on_hand: onHand, coverage: coverageSeries(onHand, nextCogs),
    customers: customers.customers, cac: customers.cac, new_customers: customers.newCustomers, repeat_gmv: customers.repeatGmv, new_gmv: customers.newGmv,
  };
  const byRow = sheetActuals(settings, derived, lines);
  const v = (row: number, i: number): number | null => byRow[row]?.[i]?.value ?? null;
  // Rows the actual side has no formula for: paid GMV, ROAS headroom, the plug and the statics.
  const own: Record<number, (i: number) => number | null> = {
    64: (i) => paidMp[i], 65: (i) => paidWeb[i],
    78: (i) => { const ads = v(71, i), be = v(77, i); return ads === null || be === null || ads === 0 ? null : (paidMp[i] + paidWeb[i]) / ads - be; },
    82: (i) => purchases[i] ?? 0,
    103: (i) => r103[i], 107: (i) => r107[i], 108: (i) => r108[i], 110: (i) => r110[i], 111: (i) => r111[i],
  };
  // The stepped drivers, the website share and the plug are worked out above, in place.
  const inPlace = new Set([...Object.keys(STEPPED_FROM), SHARE_ID, 'inv_purchases']);

  const out: Record<string, Series> = {};
  for (const r of SHEET_ROWS) {
    if (!holdsTarget(r)) continue;
    const id = sheetTargetId(r);
    out[id] = idx.map((i) => {
      if (isTargetInput(id, i, plan.months) || inPlace.has(id)) return inp[id]?.[i] ?? null;
      const x = own[r.row] ? own[r.row](i) : v(r.row, i);
      return x === null || !Number.isFinite(x) ? null : x;
    });
  }
  return out;
}

/** The page's actuals, one step: resolveActuals (snapshots, channel overrides, totals, margins, cash, stock, customers) then the sheet's row formulas. */
export function recomputeActuals(plan: Plan, gmv: Readonly<Record<string, ActualCell[]>>, raw: LineSeries, closes: Readonly<Record<string, ClosedMonth>>): {rows: Record<number, ActualCell[]>; resolved: ResolvedActuals} {
  const resolved = resolveActuals(plan, gmv, raw, closes);
  return {rows: sheetActuals(plan, resolved.actuals, resolved.lines), resolved};
}

/** Every line's value on both sides, by sheet row (targets also by target id), plus the typed opening cash: what breakdown() reads. */
export interface ModelLines {
  months: readonly string[];
  targets: Record<string, Series>;
  target: Record<number, Series>;
  actual: Record<number, ActualCell[]>;
  openingCash: number | null;
}
export interface ModelInputs {plan: Plan; edits?: TargetEdits; gmv?: Readonly<Record<string, ActualCell[]>>; raw?: LineSeries; closes?: Readonly<Record<string, ClosedMonth>>}
/** recompute(inputs) -> all lines: the targets from the version's inputs (plus `edits`), the actuals from GMV and the typed lines. */
export function recompute(inputs: ModelInputs): ModelLines {
  return recomputeWith(inputs, recomputeTargets(inputs.plan, inputs.edits ?? {}));
}
/** recompute() with the targets already worked out (recomputeTargets of the same plan and edits): a change to an actual never moves a target. */
export function recomputeWith({plan, gmv = {}, raw = {}, closes = {}}: ModelInputs, targets: Record<string, Series>): ModelLines {
  const g: Record<string, ActualCell[]> = {};
  for (const id of ['gmv_events', 'gmv_website', 'gmv_marketplace', 'gmv_total']) g[id] = plan.months.map((_, i) => gmv[id]?.[i] ?? {value: null, state: 'gap'});
  // The actuals read plan values too (next month's planned COGS for coverage, the repeat rate and AOV): the recomputed ones, so an edit reaches them.
  const {rows, resolved} = recomputeActuals({months: plan.months, targets: {...plan.targets, ...targets}}, g, raw, closes);
  const target: Record<number, Series> = {};
  for (const r of SHEET_ROWS) if (holdsTarget(r)) target[r.row] = targets[sheetTargetId(r)];
  return {months: plan.months, targets, target, actual: rows, openingCash: resolved.lines.opening_cash?.[0] ?? null};
}

/* ---------- breakdown ---------- */

export type OperandKind = 'input' | 'typed' | 'synced' | 'computed' | 'constant';
/** One operand of a formula. `op` is the operator before it, as the mockup shows it ('', '+', '−', '×', '÷', '× (1 +', ...). A constant has no line. */
export interface Operand {op: string; /** Text after the operand that closes a bracket the formula opened (')'). */ after?: string; line: ModelLine | null; side: Side | null; month: number | null; value: number | null; kind: OperandKind; label: string}
export interface Breakdown {
  line: ModelLine; month: number; side: Side; label: string;
  /** The formula in words (the mockup's wording); null for an input, typed or synced line, which is its own single operand. */
  formulaText: string | null;
  operands: Operand[];
  result: number | null;
  /** Why the line has no value here (the first month of a growth line, the last month of an actual coverage). */
  note?: string;
  /** BHR-15: a line shown above the parts, beside them (not instead of them): how Event costs stands this month (one total, or waiting for its 4 lines). */
  hint?: string;
}

/** Short names, the mockup's (by sheet row); any other row uses its sheet label (rowName). */
const LABEL: Readonly<Record<number, string>> = {
  8: 'Marketplace GMV growth', 9: 'Marketplace ROAS', 10: 'Marketplace paid share', 12: 'Website GMV growth', 13: 'Website ROAS', 14: 'Website paid share',
  16: '# of events', 17: 'Revenue per event', 18: 'Marketing spend per event', 19: 'Other spend costs', 20: 'Content & Socials spend',
  24: 'Marketplace COGS %', 25: 'Website COGS %', 26: 'Events COGS %', 28: 'Marketplace take %', 29: 'Website take %', 30: 'Fulfilment %', 31: 'Cost per event',
  33: 'Salaries', 34: 'Rent', 35: 'Accounting', 36: 'Tech costs', 37: 'Growth consultant', 38: 'R&D / sampling', 39: 'Total overhead', 41: 'Inventory purchases',
  44: 'Opening inventory', 45: 'Coverage target', 46: 'Batch stock-up buffer',
  48: 'Marketplace GMV', 49: 'Website GMV', 50: 'Events GMV', 51: 'Total GMV', 52: 'Marketplace COGS', 53: 'Website COGS', 54: 'Events COGS', 55: 'Total COGS',
  56: 'CM1', 57: 'Gross Margin %', 58: 'Blended take %', 59: 'Platform fees', 60: 'Fulfilment + payment', 61: 'Events cost', 62: 'CM2', 63: 'CM2 Margin %',
  64: 'Marketplace paid GMV', 65: 'Website paid GMV', 66: 'Marketplace ad spend', 67: 'Website ad spend', 68: 'Events ad spend', 69: 'Content & Socials', 70: 'Other spend',
  71: 'Total ad spend', 72: 'CM3', 73: 'CM3 Margin %', 74: 'Company overhead', 75: 'EBITDA', 76: 'EBITDA margin %', 77: 'Break-even ROAS', 78: 'ROAS headroom',
  81: 'Operating cash flow', 82: 'Inventory purchases (plug)', 83: 'Inventory on hand', 84: 'Forward coverage', 86: 'Net operating cash flow',
  87: 'Bridge funding in', 88: 'Liability settlement', 89: 'Large shipping / freight', 90: 'Cash balance', 94: 'MRR', 95: 'ARR', 96: 'CAC',
  113: 'Active customers', 114: 'Customer penetration', 115: 'Revenue penetration of SAM', 118: 'Repeat purchase rate', 119: 'AOV', 120: 'Opening customer base',
  121: 'Active base, start of month', 122: 'New customers', 123: 'Repeat GMV', 124: 'New GMV',
};
/**
 * A line's short name. `month` matters for row 46 only: its first month is the batch stock-up buffer (an input, in months); from the second month on the
 * row is the website share of GMV (Website GMV ÷ Total GMV), as the workbook has it.
 */
export const lineLabel = (line: ModelLine, month?: number | null): string => (line === 'opening_cash' ? 'Opening cash' : line === 46 && month != null && month > 0 ? 'Website share of GMV' : LABEL[line] ?? rowName(line));

/** The mockup's formula wording, targets and shared rows (FORMULA). */
const FORMULA: Readonly<Record<number, string>> = {
  48: 'last month × (1 + growth)', 49: 'last month × (1 + growth)', 50: '# events × revenue per event', 51: 'Marketplace + Website + Events GMV',
  52: 'Marketplace GMV × Marketplace COGS %', 53: 'Website GMV × Website COGS %', 54: 'Events GMV × Events COGS %', 55: 'Marketplace + Website + Events COGS',
  56: 'Total GMV − Total COGS', 57: 'CM1 ÷ Total GMV', 58: 'platform fees ÷ (Marketplace + Website GMV)', 59: 'Marketplace GMV × take % + Website GMV × take %',
  60: '(Marketplace + Website GMV) × fulfilment %', 61: '# events × cost per event', 62: 'CM1 − platform fees − fulfilment − events cost', 63: 'CM2 ÷ Total GMV',
  64: 'Marketplace GMV × paid share', 65: 'Website GMV × paid share', 66: 'paid GMV ÷ ROAS', 67: 'paid GMV ÷ ROAS', 68: '# events × marketing per event',
  69: 'Content & Socials spend', 70: 'Other spend costs', 71: 'the five ad spend lines', 72: 'CM2 − total ad spend', 73: 'CM3 ÷ Total GMV',
  39: 'the six overhead lines', 74: 'the six overhead lines', 75: 'CM3 − overhead', 76: 'EBITDA ÷ Total GMV', 77: '1 ÷ CM2 %', 78: 'paid GMV ÷ total ad spend − break-even ROAS',
  81: 'EBITDA', 82: 'inventory purchases', 83: 'last month + purchases − COGS', 84: "inventory ÷ next month's COGS", 86: 'EBITDA − inventory build',
  90: "last month's cash + net cash flow + bridge funding − one-time payments", 94: 'Total GMV', 95: 'MRR × 12', 96: 'total ad spend ÷ new customers',
  103: 'households × dog/cat % × (1 − stray %) × urban % × middle-income %', 107: '(low + high) ÷ 2', 108: 'midpoint × 1,000', 110: 'TAM × online %', 111: 'TAM ÷ net addressable households',
  113: 'active base, start of month', 114: 'active customers ÷ addressable households', 115: 'ARR ÷ SAM',
  121: 'last month + new customers', 122: 'new GMV ÷ AOV', 123: 'active base × repeat rate × AOV', 124: 'max(0, Marketplace + Website GMV − repeat GMV)',
};
/** The mockup's actual-side wording where it differs (AFORM). `first` = the first plan month's short name. */
const AFORMULA = (first: string): Readonly<Record<number, string>> => ({
  90: `last month's cash (${first}: opening cash) + EBITDA + COGS − stock bought + bridge funding − settlement − freight`, 86: 'EBITDA + COGS − stock bought',
  83: `last month's stock (${first}: opening stock) + stock bought − COGS`, 84: "stock on hand ÷ next month's planned COGS",
  121: `last month's base + last month's new customers (${first}: opening customers)`,
  8: "this month's Marketplace GMV ÷ last month's − 1", 12: "this month's Website GMV ÷ last month's − 1",
  61: 'booth / venue rent + Ditas & manpower + transport + samples',
  24: 'Marketplace COGS ÷ Marketplace GMV', 25: 'Website COGS ÷ Website GMV', 26: 'Events COGS ÷ Events GMV', 30: 'fulfilment ÷ (Marketplace + Website GMV)',
});
/** Target-only wording for the rows the workbook makes formulas in some months (the website share, the restock plug). */
const PLUG_TEXT = {
  coverage: "max(0, coverage target × next month's COGS − last month's stock + this month's COGS), to the nearest ₱10k",
  buffer: "max(0, stock-up buffer × COGS two months on + this and next month's COGS − last month's stock), to the nearest ₱10k",
} as const;
function TFORMULA(months: readonly string[], m: number): Readonly<Record<number, string>> {
  const out: Record<number, string> = {46: 'Website GMV ÷ Total GMV'};
  const kind = plugAt(months, m);
  if (kind) out[41] = PLUG_TEXT[kind];
  return out;
}
const shortMonth = (month: string | undefined): string => (month ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.slice((+month.slice(5, 7) - 1) * 3, +month.slice(5, 7) * 3) : 'first month');

/** An operand reference before it is valued: a line on a side at a month offset (`at`: absolute month, null = a one-value setting), or a constant. */
type Ref = ({op: string; line: ModelLine; side?: Side; at?: number | null} | {op: string; label: string; value: number}) & {after?: string};
const span = (a: number, b: number): number[] => Array.from({length: b - a + 1}, (_, k) => a + k);
const chain = (rows: readonly number[], op = '+'): Ref[] => rows.map((line, k) => ({op: k ? op : '', line}));

/** The operands of a computed line, in the mockup's order. Null = not a computed line on that side (an input, a typed or synced line, or no line). */
function parts(row: ModelLine, m: number, side: Side, lines: ModelLines): Ref[] | null {
  if (row === 'opening_cash') return null;
  const n = lines.months.length;
  const r = (op: string, line: ModelLine, at?: number | null, s?: Side): Ref => ({op, line, ...(at !== undefined ? {at} : {}), ...(s ? {side: s} : {})});
  const c = (op: string, label: string, value: number): Ref => ({op, label, value});
  const S = (line: number) => r('', line, null, 'target'); // a plan setting (one value)
  const set = (op: string, line: number) => ({...S(line), op});
  const close = (ref: Ref, after = ')'): Ref => ({...ref, after});
  // Shared by targets and actuals.
  switch (row) {
    case 51: return chain([48, 49, 50]);
    case 55: return chain([52, 53, 54]);
    case 56: return [r('', 51), r('−', 55)];
    case 57: return [r('', 56), r('÷', 51)];
    case 58: return [r('', 59), r('÷ (', 48), close(r('+', 49))];
    case 62: return [r('', 56), r('−', 59), r('−', 60), r('−', 61)];
    case 63: return [r('', 62), r('÷', 51)];
    case 71: return chain(span(66, 70));
    case 72: return [r('', 62), r('−', 71)];
    case 73: return [r('', 72), r('÷', 51)];
    case 39: return chain(span(33, 38));
    case 74: return [r('−', 39)];
    case 75: return [r('', 72), r('+', 74)];
    case 76: return [r('', 75), r('÷', 51)];
    case 77: return [c('', '1', 1), r('÷', 63)];
    case 81: return [r('=', 75)];
    case 94: return [r('=', 51)];
    case 95: return [r('', 94), c('×', 'months', 12)];
    case 96: return [r('', 71), r('÷', 122)];
    case 113: return [r('=', 121)];
    case 114: return [r('', 113), set('÷', 103)];
    case 115: return [r('', 95), set('÷', 110)];
    case 122: return [r('', 124), set('÷', 119)];
    case 123: return [r('', 121), set('×', 118), set('×', 119)];
    case 124: return [r('max(0,', 48), r('+', 49), close(r('−', 123))];
    case 85: return [r('', 84), set('vs', 45)];
    case 91: return [r('', 90), c('≥', 'zero', 0)];
    case 125: return [r('', 123), r('within (', 48), close(r('+', 49))];
  }
  if (side === 'target') switch (row) {
    case 48: case 49: return m === 0 ? null : [r('', row, m - 1), close(r('× (1 +', row === 48 ? 8 : 12))];
    case 46: return m === 0 ? null : [r('', 49), r('÷', 51)];
    case 41: {
      const kind = plugAt(lines.months, m);
      if (kind === 'coverage') return [set('max(0,', 45), r('×', 55, m + 1), r('−', 83, m - 1), close(r('+', 55))];
      if (kind === 'buffer') return [r('max(0,', 46, 0), r('×', 55, m + 2), r('+', 55), r('+', 55, m + 1), close(r('−', 83, m - 1))];
      return null;
    }
    case 50: return [r('', 16), r('×', 17)];
    case 52: return [r('', 48), r('×', 24)];
    case 53: return [r('', 49), r('×', 25)];
    case 54: return [r('', 50), r('×', 26)];
    case 59: return [r('', 48), r('×', 28), r('+', 49), r('×', 29)];
    case 60: return [r('(', 48), r('+', 49), r(') ×', 30)];
    case 61: return [r('', 16), r('×', 31)];
    case 64: return [r('', 48), r('×', 10)];
    case 65: return [r('', 49), r('×', 14)];
    case 66: return [r('', 64), r('÷', 9)];
    case 67: return [r('', 65), r('÷', 13)];
    case 68: return [r('', 16), r('×', 18)];
    case 69: return [r('=', 20)];
    case 70: return [r('=', 19)];
    case 82: return [r('=', 41)];
    case 78: return [r('(', 64), r('+', 65), r(') ÷', 71), r('−', 77)];
    case 83: return [m ? r('', 83, m - 1) : S(44), r('+', 41), r('−', 55)];
    // The last month: next month's COGS is this month's grown like Marketplace GMV (the workbook's S84).
    case 84: return m + 1 < n ? [r('', 83), r('÷', 55, m + 1)] : [r('', 83), r('÷ (', 55), close(r('× (1 +', 8), '))')];
    case 86: return [r('', 81), r('− (', 83), close(m ? r('−', 83, m - 1) : set('−', 44))];
    case 90: return [m ? r('', 90, m - 1) : c('', 'Opening cash', 0), r('+', 86), r('+', 87), r('−', 88), r('−', 89)];
    case 121: return m ? [r('', 121, m - 1), r('+', 122, m - 1)] : [set('=', 120)];
    case 103: return [S(98), set('×', 99), close(set('× (1 −', 100)), set('×', 101), set('×', 102)];
    case 107: return [set('(', 105), set('+', 106), c(') ÷', 'two estimates', 2)];
    case 108: return [S(107), c('×', '₱mn → ₱', 1_000_000)];
    case 110: return [S(108), set('×', 109)];
    case 111: return [S(108), set('÷', 103)];
    default: return null;
  }
  switch (row) {
    case 8: case 12: { const g = row === 8 ? 48 : 49; return m === 0 ? [] : [r('', g), r('÷', g, m - 1), c('−', '', 1)]; }
    case 24: return [r('', 52), r('÷', 48)];
    case 25: return [r('', 53), r('÷', 49)];
    case 26: return [r('', 54), r('÷', 50)];
    case 30: return [r('', 60), r('÷ (', 48), close(r('+', 49))];
    case EVENT_COSTS_ROW: return chain(EVENT_PART_ROWS); // BHR-15: Event costs = its 4 typed lines
    case 90: return [m ? r('', 90, m - 1) : r('', 'opening_cash', 0), r('+', 75), r('+', 55), r('−', 41), r('+', 87), r('−', 88), r('−', 89)];
    case 86: return [r('', 75), r('+', 55), r('−', 41)];
    case 83: return [m ? r('', 83, m - 1) : r('', 44, 0), r('+', 41), r('−', 55)];
    case 84: return m + 1 < n ? [r('', 83), r('÷', 55, m + 1, 'target')] : [r('', 83)];
    case 121: return m ? [r('', 121, m - 1), r('+', 122, m - 1)] : [r('=', 120, 0)];
    default: return null;
  }
}

/** What kind of operand a line is on a side in a month: an input / typed / synced line, or computed. */
function kindOf(line: ModelLine, side: Side, m: number | null, months: readonly string[]): OperandKind {
  if (line === 'opening_cash') return 'typed';
  if (side === 'actual') return OVERRIDE_ROW[line] ? 'synced' : isTypedRow(line) ? 'typed' : 'computed';
  const r = sheetRow(line);
  return r && isTargetInput(targetId(r), m ?? 0, months) ? 'input' : 'computed';
}
function valueOf(lines: ModelLines, line: ModelLine, side: Side, m: number | null, at: number): number | null {
  if (line === 'opening_cash') return lines.openingCash;
  if (side === 'target') return m === null ? valueNear(lines.target[line], at) : lines.target[line]?.[m] ?? null;
  return lines.actual[line]?.[m ?? at]?.value ?? null;
}
/** True when the line has a cell on that side: every value row has a target; an actual exists on the rows Coop computes or takes typed / synced. */
function hasLine(line: ModelLine, side: Side): boolean {
  if (line === 'opening_cash') return side === 'actual';
  const r = sheetRow(line);
  if (!r?.unit) return false;
  return side === 'target' ? holdsTarget(r) : actualKind(line) !== null;
}

/**
 * One cell explained: its formula in words, its operands (each with its line, side, month, value, kind and label) in the mockup's order, and its
 * value. An input, typed or synced cell is its own single operand (formulaText null). Null when the line has no cell on that side.
 * `lines` = recompute(...)'s output.
 */
export function breakdown(line: ModelLine, month: number, side: Side, lines: ModelLines): Breakdown | null {
  if (!hasLine(line, side)) return null;
  const n = lines.months.length;
  const label = lineLabel(line, month);
  const single = typeof line === 'number' && side === 'target' && isSingle(sheetRow(line)!);
  const result = valueOf(lines, line, side, single ? null : month, month);
  const self = kindOf(line, side, month, lines.months);
  if (self !== 'computed') {
    return {line, month, side, label, formulaText: null, operands: [{op: '', line, side, month: single ? null : month, value: result, kind: self, label}], result};
  }
  const refs = parts(line, month, side, lines) ?? [];
  const operands: Operand[] = refs.map((p) => {
    const after = p.after ? {after: p.after} : {};
    if ('label' in p) return {op: p.op, ...after, line: null, side: null, month: null, value: p.value, kind: 'constant', label: p.label};
    const s = p.side ?? side;
    const m = p.at === undefined ? month : p.at;
    const one = typeof p.line === 'number' && s === 'target' && isSingle(sheetRow(p.line)!);
    const mm = one ? null : m;
    return {op: p.op, ...after, line: p.line, side: s, month: mm, value: valueOf(lines, p.line, s, mm, month), kind: kindOf(p.line, s, mm, lines.months), label: lineLabel(p.line, mm)};
  });
  const text = (side === 'actual' ? AFORMULA(shortMonth(lines.months[0]))[line as number] : TFORMULA(lines.months, month)[line as number]) ?? FORMULA[line as number] ?? computedInfo(line as number, side)?.formula ?? null;
  const note = side === 'actual' && (line === 8 || line === 12) && month === 0 ? "Growth compares with last month's GMV, and this is the plan's first month, so there is nothing to compare with."
    : side === 'actual' && line === 84 && month + 1 >= n ? "Coverage needs next month's planned COGS, and this is the plan's last month."
    : undefined;
  const hint = side === 'actual' && line === EVENT_COSTS_ROW ? eventCostsNote(operands.map((o) => o.value), result) : undefined;
  return {line, month, side, label, formulaText: text, operands, result, ...(note ? {note} : {}), ...(hint ? {hint} : {})};
}

/**
 * BHR-15: can a result be typed into this cell (Coop then adjusts a part)? Not into the Event costs actual until all 4 lines are in: one line
 * alone can't land a total (the total waits for the other 3), so every option would read "can't". The hint says what to do instead.
 */
export const resultTypeable = (b: Breakdown): boolean => !(b.side === 'actual' && b.line === EVENT_COSTS_ROW && b.operands.some((o) => o.value === null));

/**
 * BHR-15: what the Event costs actual says beside its 4 lines. A total typed as one number before the split (no line typed) stands until a line is
 * typed; a month with some lines waits for the rest. Undefined when all 4 are in (the total is their sum) or nothing is typed.
 */
export function eventCostsNote(parts: readonly (number | null)[], total: number | null): string | undefined {
  const n = parts.filter((v) => v !== null).length;
  if (n === 0 && total !== null) return 'Typed as one total. Type the 4 lines to split it: the total then follows them, and waits until all 4 are in.';
  if (n > 0 && n < parts.length) return `Waiting: ${parts.length - n} of the 4 lines still to type. Event costs is their sum once all 4 are in.`;
  return undefined;
}
