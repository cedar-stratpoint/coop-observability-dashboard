// BHR-11: what the breakdown modal needs, pure (components/analyst/breakdown-modal.tsx). A grid cell is a model cell {line, side, month}
// (src/plan-model.ts); the modal keeps a draft of changed PARTS (input targets, typed actuals, synced GMV overrides, opening cash) on top of the page's
// model inputs, recomputes the whole model per keystroke (< 1 ms), and lists the lines whose shown value moves. A save writes the parts only: target
// parts as ONE plan version (the server works every formula target out again), actual parts through the line save. No figure lives here.
import {holdsTarget, lineUnit, monthTag, setLine, type TypedMeta} from './plan-compute';
import {OVERRIDE_ROW, SHEET_ROWS, TYPED_ROW, actualKind, fmtCell, isSingle, sheetRow, targetId, type SheetUnit} from './plan-sheet';
import {breakdown, lineLabel, recomputeTargets, recomputeWith, type ModelInputs, type ModelLine, type ModelLines, type OperandKind, type Side} from './plan-model';
import {withPart, type Part} from './plan-solve';
import type {TargetChange} from './plan-save';

/** One grid cell of the model (the same shape as a solver Part). month null = a one-value plan setting. */
export type Cell = Part;
export const cellKey = (c: Cell): string => `${c.side}|${c.line}|${c.month}`;
export const sameCell = (a: Cell, b: Cell): boolean => cellKey(a) === cellKey(b);

/** A drafted part: its new value (null = an actual line emptied: a typed line cleared, a synced GMV back to its synced value). */
export interface DraftEntry {cell: Cell; value: number | null}

/** The month index the page treats as now (a setting shows this month's value), clamped into the plan. */
export const nowIndex = (months: readonly string[], nowKey: string): number => {
  const i = months.indexOf(`${nowKey}-01`);
  if (i >= 0) return i;
  return `${nowKey}-01` < (months[0] ?? '') ? 0 : Math.max(0, months.length - 1);
};

/* ---------- units, text in and out ---------- */

export const unitOfLine = (line: ModelLine): SheetUnit => (line === 'opening_cash' ? 'php' : sheetRow(line)?.unit ?? 'php');
/** What sits before and after an input's number (money in thousands of pesos, like the grid). */
export function affix(line: ModelLine): {pre: string; suf: string} {
  const u = unitOfLine(line);
  return u === 'php' ? {pre: '₱', suf: 'k'} : u === 'peso' ? {pre: '₱', suf: ''} : u === 'mn' ? {pre: '₱', suf: 'mn'} : u === 'pct' ? {pre: '', suf: '%'} : u === 'x' ? {pre: '', suf: 'x'} : u === 'months' ? {pre: '', suf: 'mo'} : {pre: '', suf: ''};
}
const round = (v: number, dp: number): number => Math.round(v * 10 ** dp) / 10 ** dp;
/** A value as its input shows it: thousands for money, percent for a share, else the number. */
export function inputText(line: ModelLine, v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '';
  const u = unitOfLine(line);
  return String(u === 'php' ? round(v / 1000, 4) : u === 'pct' ? round(v * 100, 4) : round(v, 6));
}
/** What a person typed, in the input's unit -> the stored value. Empty and unreadable are told apart. */
export function parseInput(line: ModelLine, text: string): {empty: true} | {bad: true} | {value: number} {
  const t = text.trim().replace(/[₱,\s%]/g, '').replace(/(mo|mn|x|k)$/i, '').replace(/^−/, '-');
  if (t === '') return {empty: true};
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return {bad: true};
  const n = Number(t), u = unitOfLine(line);
  return {value: u === 'php' ? round(n * 1000, 2) : u === 'pct' ? n / 100 : n};
}
/** A value in full, as the modal says it: ₱104.5k, 30.0%, 2.50x; a check row says OK or its own word. */
export function fmtValue(line: ModelLine, v: number | null | undefined, i = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const row = line === 'opening_cash' ? undefined : sheetRow(line);
  const u = unitOfLine(line);
  if (u === 'check' && row) return fmtCell(row, v, i);
  const body = row ? fmtCell(row, Math.abs(v), i) : (Math.abs(v) / 1000).toLocaleString('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const neg = v < 0 && /[1-9]/.test(body) ? '−' : '';
  if (u === 'php') return `${neg}₱${body}k`;
  if (u === 'peso' && !body.startsWith('₱')) return `${neg}₱${body}`;
  return `${neg}${body}`;
}

/* ---------- names ---------- */

/** "CM1 target · Oct'26", "Coverage target (plan setting)", "Opening cash". */
export function cellName(c: Cell, months: readonly string[]): string {
  if (c.line === 'opening_cash') return 'Opening cash';
  if (c.month === null) return `${lineLabel(c.line)} (plan setting)`;
  return `${lineLabel(c.line, c.month)} ${c.side} · ${monthTag(months[c.month])}`;
}
/** A part as an option or a "Coop changes" line names it (the mockup's optLabel). */
export function partName(p: Cell, months: readonly string[]): string {
  if (p.line === 'opening_cash') return 'Opening cash';
  if (p.side === 'target') return p.month === null ? `${lineLabel(p.line)} (plan setting)` : `${lineLabel(p.line, p.month)}, ${monthTag(months[p.month])}`;
  return `${lineLabel(p.line)} actual${OVERRIDE_ROW[p.line] ? ' (type over synced)' : ''}`;
}
/** The line id an actual part is saved under (a typed line, a synced GMV override, opening cash). */
export const actualKey = (line: ModelLine): string | null => (line === 'opening_cash' ? 'opening_cash' : TYPED_ROW[line] ?? OVERRIDE_ROW[line] ?? null);

/* ---------- reading the model ---------- */

/** A cell's value in a recomputed model (a setting: the month the page treats as now). */
export function valueAt(lines: ModelLines, c: Cell, nowIdx: number): number | null {
  if (c.line === 'opening_cash') return lines.openingCash;
  const m = c.month ?? nowIdx;
  const v = c.side === 'target' ? lines.target[c.line]?.[m] : lines.actual[c.line]?.[m]?.value;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
/** What kind of cell this is: an input / typed / synced one is edited in place; a computed one is explained and solved. */
export function cellKind(c: Cell, lines: ModelLines, nowIdx: number): OperandKind | null {
  const b = breakdown(c.line, c.month ?? nowIdx, c.side, lines);
  if (!b) return null;
  return b.formulaText === null && b.operands.length === 1 ? b.operands[0].kind : 'computed';
}

/* ---------- what the page shows ---------- */

type Series = (number | null)[];
/**
 * The model as the PAGE shows it, with `at`'s changes: every target is its stored value plus what the change moves it by (recomputed with the change
 * − recomputed without), and the actuals are worked out from those targets as the page does. With no change it is exactly the page's numbers, even
 * on a version whose stored formula targets disagree with its inputs (a BHR-10 version, rounded workbook drivers): the modal never shows a number
 * the grid does not. `baseTargets` = recomputeTargets(page.plan).
 */
export function displayLines(page: ModelInputs, baseTargets: Record<string, Series>, at: ModelInputs = page, written = false): ModelLines {
  const now = at === page ? baseTargets : recomputeTargets(at.plan, at.edits ?? {});
  const stored = page.plan.targets;
  const closed = (i: number) => !!page.closes?.[page.plan.months[i]];
  const shown: Record<string, Series> = {};
  // A closed month is never written: it keeps its stored value whatever the draft (recomputeTargets reads forward: coverage and the plug read later COGS).
  // `written`: what a target save writes on a STALE version (src/plan-save.ts rewrites every open formula target to its recompute), not stored + delta.
  for (const [id, series] of Object.entries(now)) series.forEach((v, i) => {
    const st = stored[id]?.[i], b = baseTargets[id]?.[i];
    (shown[id] ??= [])[i] = st != null && closed(i) ? st : written || v === null || st == null || b == null ? v : st + (v - b);
  });
  return recomputeWith(at, shown);
}
/** True when some stored formula target of an OPEN month is off its recompute by more than rounding: a target save then rewrites it too (src/plan-save.ts). */
export function storedStale(page: ModelInputs, baseTargets: Record<string, Series>): boolean {
  return Object.entries(baseTargets).some(([id, s]) => s.some((b, i) => { const st = page.plan.targets[id]?.[i]; return !page.closes?.[page.plan.months[i]] && b !== null && st != null && Math.abs(st - b) > Math.max(1, 1e-4 * Math.abs(b)); }));
}

/* ---------- the draft ---------- */

/** The model inputs with the draft applied (never mutates `inputs`). */
export function applyDraft(inputs: ModelInputs, draft: readonly DraftEntry[]): ModelInputs {
  let out = inputs;
  for (const d of draft) {
    if (d.value !== null) { out = withPart(out, d.cell, d.value); continue; }
    if (d.cell.side !== 'actual') continue; // a target input is never blank
    const key = actualKey(d.cell.line);
    if (!key) continue;
    out = {...out, raw: setLine(out.raw ?? {}, key, d.cell.month ?? 0, null)}; // BHR-15: clearing an event cost line rolls Event costs up, as the save does
  }
  return out;
}

const differs = (a: number | null, b: number | null): boolean => (a === null || b === null ? a !== b : Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));

/** One line whose shown value moves: the cell, and its text before and after. */
export interface LineChange {cell: Cell; before: string; after: string}
/**
 * Every cell whose SHOWN value differs between two recomputes (targets and actuals, a setting once), in sheet order, targets before actuals:
 * what "Lines that change" lists and what flashes after a save. A number that moves below the grid's precision is not a change.
 */
export function changedLines(base: ModelLines, next: ModelLines, nowIdx: number): LineChange[] {
  const out: LineChange[] = [];
  const n = base.months.length;
  const push = (cell: Cell, a: number | null, b: number | null, i: number) => {
    if (!differs(a, b)) return;
    const before = fmtValue(cell.line, a, i), after = fmtValue(cell.line, b, i);
    if (before !== after) out.push({cell, before, after});
  };
  for (const r of SHEET_ROWS) {
    if (!r.unit) continue;
    if (!holdsTarget(r)) { /* BHR-15: an actual-only line has no target */ } else if (isSingle(r)) push({line: r.row, side: 'target', month: null}, base.target[r.row]?.[nowIdx] ?? null, next.target[r.row]?.[nowIdx] ?? null, nowIdx);
    else for (let m = 0; m < n; m++) push({line: r.row, side: 'target', month: m}, base.target[r.row]?.[m] ?? null, next.target[r.row]?.[m] ?? null, m);
    if (actualKind(r.row) !== null) for (let m = 0; m < n; m++) push({line: r.row, side: 'actual', month: m}, base.actual[r.row]?.[m]?.value ?? null, next.actual[r.row]?.[m]?.value ?? null, m);
    if (r.row === 90) push({line: 'opening_cash', side: 'actual', month: 0}, base.openingCash, next.openingCash, 0);
  }
  return out;
}

/**
 * "Lines that change", grouped the mockup's way: the lines of one month (the cell's own month; for a setting, the first month that moves), the cell
 * itself first and the drafted parts left out; then the other months that change too.
 */
export function groupChanges(changes: readonly LineChange[], focus: Cell, exclude: ReadonlySet<string>): {month: number; here: LineChange[]; others: number[]} {
  const list = changes.filter((c) => !exclude.has(cellKey(c.cell)));
  const months = list.map((c) => c.cell.month).filter((m): m is number => m !== null);
  const pm = focus.month ?? (months.length ? Math.min(...months) : -1);
  const here = list.filter((c) => c.cell.month === null || c.cell.month === pm);
  const self = here.findIndex((c) => sameCell(c.cell, focus));
  if (self > 0) here.unshift(...here.splice(self, 1));
  return {month: pm, here, others: [...new Set(months.filter((m) => m !== pm))].sort((a, b) => a - b)};
}

/* ---------- saving ---------- */

export interface ActualSave {month: string; metric: string; amountPhp: number | null; expected: number | null}
/**
 * The writes of one save: the target parts as one editTargetsAction change list (a setting with the current month: the engine writes it to every
 * open month), the actual parts as line saves expecting the value stored now. Formula cells are never written.
 */
export function savePayload(draft: readonly DraftEntry[], inputs: ModelInputs, nowKey: string): {targets: TargetChange[]; actuals: ActualSave[]} {
  const {months} = inputs.plan;
  const targets: TargetChange[] = [], actuals: ActualSave[] = [];
  for (const d of draft) {
    if (d.cell.side === 'target') {
      if (d.cell.line === 'opening_cash' || d.value === null) continue;
      targets.push({month: d.cell.month === null ? `${nowKey}-01` : months[d.cell.month], metric: targetId(sheetRow(d.cell.line)!), value: d.value});
      continue;
    }
    const key = actualKey(d.cell.line);
    if (!key) continue;
    const m = d.cell.month ?? 0;
    // A peso line the solver worked out is saved in whole centavos (as typed ones are), so the page's Event costs roll-up equals the SQL sum.
    const amountPhp = d.value !== null && lineUnit(key) === 'php' ? Math.round(d.value * 100) / 100 : d.value;
    actuals.push({month: months[m], metric: key, amountPhp, expected: inputs.raw?.[key]?.[m] ?? null});
  }
  return {targets, actuals};
}
/** What the person typed into a computed cell, for History ({line, side, month, value}). */
export const typedMeta = (c: Cell, value: number, months: readonly string[], nowIdx: number): TypedMeta => ({line: c.line, side: c.side, month: months[c.month ?? nowIdx], value});
/** The draft that takes a save back: every part to the value it had (from the model before the save). */
export function undoDraft(draft: readonly DraftEntry[], base: ModelLines, inputs: ModelInputs, nowIdx: number): DraftEntry[] {
  return draft.map((d) => {
    if (d.cell.side === 'actual') { const key = actualKey(d.cell.line); return {cell: d.cell, value: key ? inputs.raw?.[key]?.[d.cell.month ?? 0] ?? null : null}; }
    return {cell: d.cell, value: valueAt(base, d.cell, nowIdx)};
  });
}
/** "Marketplace COGS %, Oct'26 35.0% → 32.1%" for each part, as the toast says it. */
export function draftText(draft: readonly DraftEntry[], base: ModelLines, next: ModelLines, months: readonly string[], nowIdx: number): string {
  const v = (lines: ModelLines, c: Cell) => { const x = valueAt(lines, c, nowIdx); return x === null ? 'empty' : fmtValue(c.line, x, c.month ?? nowIdx); };
  return draft.map((d) => `${partName(d.cell, months)}${d.cell.side === 'actual' && d.cell.line !== 'opening_cash' && d.cell.month !== null ? ` · ${monthTag(months[d.cell.month])}` : ''} ${v(base, d.cell)} → ${v(next, d.cell)}`).join('; ');
}
/** The month a part sits in is closed, or the part is an actual of a month not yet started: it can't be changed. */
export function partLocked(p: Cell, inputs: ModelInputs, nowIdx: number): boolean {
  if (p.month === null) return false;
  if (inputs.closes?.[inputs.plan.months[p.month]]) return true;
  return p.side === 'actual' && p.month > nowIdx;
}
export type {Side};
