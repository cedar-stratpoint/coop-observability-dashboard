// BHR-11: the solver. Type a RESULT into a computed cell and Coop works out the one part (an input, typed or synced cell feeding it, possibly several
// formulas down) that gives it, so the formulas are never broken. One generic mechanism, no inverse formulas: set the part to x, recompute the whole
// model (src/plan-model.ts), read the cell, and solve f(x) = value — a secant (exact in one step for the many lines that are linear in the part), then
// a bracketed bisection for what is not smooth (the restock plug rounds to ₱10k). options() lists the parts that feed a cell, in the approved mockup's
// order (knowledge/tasks/2026-12-04-bhr-11-mockup.html, its PREF / candidates / valid), each with the value it needs or why it can't. Pure, no I/O.
import {OVERRIDE_ROW, TYPED_ROW, sheetRow, targetId} from './plan-sheet';
import {PLUG_ROUND, breakdown, lineLabel, recompute, recomputeTargets, recomputeWith, type ModelInputs, type ModelLine, type ModelLines, type OperandKind, type Side} from './plan-model';

/** An editable part of the model: an input target, a typed actual or a synced actual GMV (overridden). month null = a one-value plan setting. */
export interface Part {line: ModelLine; side: Side; month: number | null}
export interface Solved {
  /** The part's new value. */
  value: number;
  /** What the cell then shows: `value` asked for, unless the cell can't land on it exactly (exact false). */
  achieved: number;
  exact: boolean;
  /** Set when the goal lies only where the part can't go (invalidReason, e.g. a negative %): `value` is a point there, not solved further. */
  reason?: string;
}
/** solveFor's answer: a value, `flat` (the part does not move the cell), or null (no finite value reaches it). */
export type SolveResult = Solved | {flat: true} | null;
export interface SolveOption {
  part: Part;
  label: string;
  kind: OperandKind;
  /** The part's value now. */
  current: number | null;
  /** The value it needs (null when it can't). */
  value: number | null;
  /** What the cell would show with it, and whether that is exactly the value typed (the ₱10k-rounded restock plug may not be). */
  achieved: number | null;
  exact: boolean;
  /** Why this part can't be used (the option is shown disabled), or null. */
  disabled: string | null;
}

const MON = 'JanFebMarAprMayJunJulAugSepOctNovDec';
const monthName = (months: readonly string[], i: number): string => { const m = +(months[i]?.slice(5, 7) ?? 0); return m ? MON.slice(m * 3 - 3, m * 3) : 'that month'; };
const unitOf = (line: ModelLine): string => (line === 'opening_cash' ? 'php' : sheetRow(line)?.unit ?? 'php');
const isMoney = (line: ModelLine): boolean => ['php', 'peso', 'mn'].includes(unitOf(line));

/* ---------- reading and writing the model ---------- */

/** The cell's value in a recomputed model (a one-value setting reads its month's value). */
function read(lines: ModelLines, line: ModelLine, month: number, side: Side): number | null {
  if (line === 'opening_cash') return lines.openingCash;
  const v = side === 'target' ? lines.target[line]?.[month] : lines.actual[line]?.[month]?.value;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
/**
 * The cell as a function of the part: a target needs only the targets recomputed; an actual changed by an actual part keeps the targets as they are
 * (a change to an actual never moves a target), so the caller's `targets` are reused. The targets are the slow part of a recompute.
 */
function cellOf(inputs: ModelInputs, line: ModelLine, month: number, side: Side, part: Part, targets: ModelLines['targets']): (x: number) => number | null {
  if (side === 'target' && line !== 'opening_cash') {
    const id = targetId(sheetRow(line)!);
    return (x) => { const e = withPart(inputs, part, x); const v = recomputeTargets(e.plan, e.edits)[id]?.[month]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
  }
  if (part.side === 'actual') return (x) => read(recomputeWith(withPart(inputs, part, x), targets), line, month, side);
  return (x) => read(recompute(withPart(inputs, part, x)), line, month, side);
}
const isClosed = (inputs: ModelInputs, i: number): boolean => !!inputs.closes?.[inputs.plan.months[i]];

/**
 * The model's inputs with one part set to x: an input target is an edit (a plan setting: every open month, as the engine writes a setting), a typed
 * actual is its typed line, a synced GMV actual is its override, opening cash is the typed opening balance. Never mutates `inputs`.
 */
export function withPart(inputs: ModelInputs, part: Part, x: number): ModelInputs {
  const {line, side, month} = part;
  if (side === 'target') {
    if (line === 'opening_cash') throw new Error('opening cash has no target');
    const id = targetId(sheetRow(line)!);
    const cells: Record<number, number | null> = {...(inputs.edits?.[id] ?? {})};
    if (month === null) inputs.plan.months.forEach((_, i) => { if (!isClosed(inputs, i)) cells[i] = x; });
    else cells[month] = x;
    return {...inputs, edits: {...(inputs.edits ?? {}), [id]: cells}};
  }
  const key = line === 'opening_cash' ? 'opening_cash' : TYPED_ROW[line] ?? OVERRIDE_ROW[line];
  if (!key) throw new Error(`actual row ${line} is not typed or synced`);
  const at = month ?? 0;
  const series = [...(inputs.raw?.[key] ?? [])];
  while (series.length <= at) series.push(null);
  series[at] = x;
  return {...inputs, raw: {...(inputs.raw ?? {}), [key]: series}};
}

/* ---------- the parts that feed a cell ---------- */

const EDITABLE: ReadonlySet<OperandKind> = new Set(['input', 'typed', 'synced']);
const keyOf = (p: Part): string => `${p.side}|${p.line}|${p.month}`;

/**
 * Every editable part a cell is built from, found by walking its breakdown down through the computed operands (CM1 → Total COGS → Marketplace COGS
 * → Marketplace COGS %). An actual cell stops at plan lines: only the plan settings it reads count (an actual is never solved by changing the plan's
 * drivers). An input, typed or synced cell is its own one part. Unordered; see options().
 */
export function partsOf(line: ModelLine, month: number, side: Side, lines: ModelLines): Part[] {
  const n = lines.months.length;
  const out = new Map<string, Part>();
  const seen = new Set<string>();
  const walk = (l: ModelLine, m: number, s: Side) => {
    const k = `${s}|${l}|${m}`;
    if (seen.has(k)) return;
    seen.add(k);
    const b = breakdown(l, m, s, lines);
    if (!b) return;
    for (const o of b.operands) {
      if (o.kind === 'constant' || o.line === null || o.side === null) continue;
      if (o.month !== null && (o.month < 0 || o.month >= n)) continue; // the plug reads COGS past the plan's end: a blank cell, nothing to edit
      if (EDITABLE.has(o.kind)) { const p: Part = {line: o.line, side: o.side, month: o.month}; out.set(keyOf(p), p); continue; }
      if (o.side === 'target' && side === 'actual') continue;
      if (o.line === l && o.side === s && o.month === m) continue;
      walk(o.line, o.month ?? m, o.side);
    }
  };
  walk(line, month, side);
  return [...out.values()];
}

/* ---------- the mockup's order ---------- */

const OH = [33, 34, 35, 36, 37, 38];
const GROWTH = [8, 12, 17];
const CM2_DRIVERS = [24, 28, 30, 31, 25, 26, ...GROWTH];
const EBITDA_DRIVERS = [24, 9, ...OH, 28, 30, ...GROWTH];
/** Target lines: the parts a person reaches for first (the mockup's PREF, in sheet rows). */
const PREF: Readonly<Record<number, readonly number[]>> = {
  48: [8], 49: [12], 50: [17], 52: [24], 53: [25], 54: [26], 59: [28], 60: [30], 61: [31], 64: [10], 65: [14], 66: [9], 67: [13], 68: [18], 69: [20], 70: [19],
  82: [41], 83: [41], 84: [41],
  51: [...GROWTH, 16], 94: [...GROWTH, 16], 95: [...GROWTH, 16],
  55: [24, 25, 26, ...GROWTH], 56: [24, 25, 26, ...GROWTH], 57: [24, 25, 26, ...GROWTH],
  58: [28, 29], 62: CM2_DRIVERS, 63: CM2_DRIVERS, 77: CM2_DRIVERS,
  71: [9, 13, 10, 14, 18, 20, 19], 72: [24, 9, 28, 30, 13, 20, 19, ...GROWTH], 73: [24, 9, 28, 30, 13, 20, 19, ...GROWTH],
  39: OH, 74: OH, 75: EBITDA_DRIVERS, 76: EBITDA_DRIVERS, 81: EBITDA_DRIVERS, 78: [9, 13, 10, 14, 20, 19],
  86: [41, 24, 9, 33, 8], 90: [87, 41, 88, 89, 24, 9, 33, 8],
};
/**
 * True when a target cell has ONE driver a person reaches for (its GMV growth, its COGS %, ...) and it heads the options (`first`, optionParts()[0]):
 * the modal says "Coop changes X" instead of a pick list. A restock-plug month has no purchases input of its own, so it gets the pick list.
 */
export const isSingleDriver = (line: ModelLine, side: Side, first?: Part): boolean =>
  side === 'target' && typeof line === 'number' && PREF[line]?.length === 1 && (first === undefined || (first.side === 'target' && first.line === PREF[line][0]));
/** Every other target part: the drivers in sheet order (the mockup's TD), then the GMV seeds, then the plan settings (SIN). */
const TARGET_ORDER: readonly ModelLine[] = [8, 9, 10, 12, 13, 14, 16, 17, 18, 19, 20, 24, 25, 26, 28, 29, 30, 31, ...OH, 41, 87, 88, 89, 48, 49, 46, 44, 45, 98, 99, 100, 101, 102, 105, 106, 109, 118, 119, 120];
/** Actual parts (the mockup's candidates): cash moves first, then the openings, the typed lines (typed first, synced last), then the settings. */
const ACTUAL_ORDER: readonly ModelLine[] = [87, 41, 'opening_cash', 88, 89, 44, 120, 52, 53, 54, 59, 60, 61, 66, 67, 68, 69, 70, ...OH, 48, 49, 50, 9, 118, 119];

const byRank = (a: number[], b: number[]): number => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
/**
 * The mockup's order. On a target cell, the parts in the cell's own month come first (that month's drivers: a target edit changes its own month
 * and, through the chains, the months after it, never an earlier one), then every other part. Within each, each line's part nearest the cell's
 * month comes first: the preferred ones in their PREF order, then the rest in the side's order (settings last); then the same lines' other months,
 * nearest first.
 */
function ordered(parts: readonly Part[], line: ModelLine, month: number, side: Side): Part[] {
  const dist = (p: Part) => (p.month === null ? 1_000 : Math.abs(month - p.month) + (p.month > month ? 0.5 : 0));
  const nearest = new Map<string, number>();
  for (const p of parts) { const k = `${p.side}|${p.line}`; nearest.set(k, Math.min(nearest.get(k) ?? Infinity, dist(p))); }
  const rank = (p: Part): number[] => {
    const order = p.side === 'actual' ? ACTUAL_ORDER : TARGET_ORDER;
    const pos = order.indexOf(p.line);
    const at = pos < 0 ? order.length + (typeof p.line === 'number' ? p.line : 0) : pos;
    const own = p.side === side ? 0 : 1;
    const tier = side === 'target' && p.month !== month ? 1 : 0;
    if (dist(p) > (nearest.get(`${p.side}|${p.line}`) as number)) return [tier, 2, dist(p), own, at];
    const pref = side === 'target' && typeof line === 'number' && p.side === 'target' ? (PREF[line] ?? []).indexOf(p.line as number) : -1;
    return pref >= 0 ? [tier, 0, pref, 0, 0] : [tier, 1, own, at, 0];
  };
  return parts.map((p) => ({p, r: rank(p)})).sort((a, b) => byRank(a.r, b.r)).map((x) => x.p);
}

/* ---------- what a part may be ---------- */

const PCT_SETTINGS: ReadonlySet<number> = new Set([99, 100, 101, 102, 109, 118]);
const SHARES: ReadonlySet<number> = new Set([10, 14, 24, 25, 26, 28, 29, 30]);
/** Why x can't be this part's value (the mockup's valid()), or null. Opening cash may be negative (an overdraft). */
export function invalidReason(part: Part, x: number): string | null {
  const {line, side} = part;
  if (!Number.isFinite(x)) return "can't reach it";
  if (line === 'opening_cash') return null;
  if (side === 'target' && part.month === null) {
    if (PCT_SETTINGS.has(line)) return x < 0 ? 'needs a negative %' : x > 1 ? 'needs over 100%' : null;
    if (line === 44 || line === 120) return x < 0 ? 'needs a negative amount' : null;
    return x <= 0 ? 'needs zero or less' : null;
  }
  if (line === 9 || line === 13) return x <= 0 ? 'needs a ROAS of 0 or less' : null;
  if (side === 'actual') return x < 0 ? 'needs a negative amount' : null;
  if (line === 8 || line === 12) return x <= -1 ? 'needs growth of −100% or lower' : null;
  if (SHARES.has(line)) return x < 0 ? 'needs a negative %' : x > 1 ? 'needs over 100%' : null;
  if (line === 16) {
    if (x < 0) return 'needs fewer than 0 events';
    if (Math.abs(x - Math.round(x)) > 0.005) return `needs ${x.toFixed(1)} events, not a whole number`;
    return null;
  }
  return x < 0 ? 'needs a negative amount' : null;
}

/* ---------- solving ---------- */

/**
 * A first step for the secant: 5% of the part's value; from zero (a month with no stock bought), 5% of the line's typical size in the other months;
 * else one unit-sized nudge.
 */
function firstStep(part: Part, x0: number, lines: ModelLines): number {
  if (Math.abs(x0) > 1e-9) return Math.abs(x0) * 0.05;
  const series = part.line === 'opening_cash' ? [] : part.side === 'target' ? lines.target[part.line] ?? [] : (lines.actual[part.line] ?? []).map((c) => c.value);
  const sizes = series.filter((v): v is number => typeof v === 'number' && v !== 0).map(Math.abs);
  if (sizes.length) return 0.05 * (sizes.reduce((t, v) => t + v, 0) / sizes.length);
  const u = unitOf(part.line);
  return u === 'pct' ? 0.01 : u === 'x' || u === 'months' || u === 'num' ? 0.1 : u === 'count' || u === 'mn' ? 1 : 1_000;
}
/**
 * How close counts as exact: a millionth of the value (₱1 in ₱1M, far below the ₱'000 the sheet shows). Totals are summed to whole centavos, so a
 * money cell is never asked for better than ₱0.02 (ARR, 12 × a rounded MRR, steps by more than a centavo).
 */
export const tolerance = (line: ModelLine, goal: number): number => Math.max(isMoney(line) ? 0.02 : 1e-6, 1e-6 * Math.abs(goal));

/**
 * Solves f(x) = goal from x0: secant first, then a bracketed search (false position with halvings). A jump `landable` by the caller (the restock plug's ₱10k step on a money
 * cell) is landed on its nearer side as soon as it is bracketed, unless `pole` (paid GMV ÷ ROAS: a root may lie past the pole); past any other
 * jump the search steps out a while longer for a root beyond it.
 */
function solveScalar(cell: (x: number) => number | null, x0: number, step: number, goal: number, tol: number, pole: boolean, landable: (jump: number) => boolean, invalid: (x: number) => string | null, known?: number | null): (Solved & {jump?: number}) | {flat: true} | null {
  const memo = new Map<number, number | null>(known === undefined ? [] : [[x0, known]]); // the cell at x0 is already known
  const f = (x: number): number | null => { if (!memo.has(x)) memo.set(x, cell(x)); return memo.get(x) as number | null; };
  const y0 = f(x0);
  if (y0 === null) return null;
  if (Math.abs(y0 - goal) <= tol) return {value: x0, achieved: y0, exact: true};
  const all: {x: number; y: number}[] = [{x: x0, y: y0}];
  // A first point that moves the cell: a bigger nudge each time, either way (the plug is flat between its ₱10k steps).
  let p1: {x: number; y: number} | null = null;
  for (const k of [1, -1, 10, -10, 100, -100, 1_000, -1_000]) {
    const x = x0 + k * step, y = f(x);
    if (y === null) continue;
    all.push({x, y});
    if (y !== y0) { p1 = {x, y}; break; }
  }
  if (!p1) return {flat: true};
  // Secant: exact in one step when the cell is linear in the part; on a jagged cell (the plug) it wanders into roots too, until a flat step or a
  // stray far out hands over to the bracketed search.
  let a = {x: x0, y: y0}, b = p1;
  for (let i = 0; i < 12 && b.y !== a.y; i++) {
    const x = b.x - ((b.y - goal) * (b.x - a.x)) / (b.y - a.y);
    if (!Number.isFinite(x) || (i > 0 && Math.abs(x - x0) > 1_000 * step)) break; // far values are stepped out to in order (a linear cell lands at once)
    const y = f(x);
    if (y === null) break;
    all.push({x, y});
    if (Math.abs(y - goal) <= tol) return {value: x, achieved: y, exact: true};
    if (y === b.y) break;
    a = b;
    b = {x, y};
  }
  // A bracketed search between neighbouring points either side of the goal, stepping out from x0 both ways for more. Each such pair holds a root
  // or a jump. A jump shows once the bracket is narrow (5% of the part's scale, where a smooth cell is near-linear; finer near a ROAS pole) and its
  // gap stops shrinking: three more steps leave it over half. A bracket wholly where the part can't go is not pinned down: its reason is the answer.
  const side = (y: number) => Math.sign(y - goal);
  const tried = new Set<string>();
  let jump: (Solved & {jump: number}) | null = null;
  let outside: Solved | null = null;
  const bisect = (): Solved | null => {
    all.sort((p, q) => p.x - q.x);
    for (let k = 0; k + 1 < all.length; k++) {
      let lo = all[k], hi = all[k + 1];
      const key = `${lo.x}|${hi.x}`;
      if (side(lo.y) * side(hi.y) >= 0 || tried.has(key)) continue;
      tried.add(key);
      const narrow = (pole ? 1e-4 : 0.05) * Math.max(step, Math.abs(lo.x));
      const gaps: number[] = [];
      let out: string | null = null;
      let wl = 1, wh = 1, slow = 0, kept: 'lo' | 'hi' | null = null;
      for (let i = 0; i < 200 && Math.abs(hi.x - lo.x) > 1e-7 * Math.max(step, Math.abs(lo.x)); i++) {
        // Both ends where the part can't go, for the same reason (every rule is a threshold, so the whole bracket is): no need to pin the root.
        const why = invalid(lo.x);
        if (why !== null && why === invalid(hi.x)) { out = why; break; }
        // False position (Illinois: the end kept twice has its miss halved), fast on a smooth cell; a halving when that has not halved the bracket.
        const width = hi.x - lo.x;
        const fl = (lo.y - goal) * wl, fh = (hi.y - goal) * wh;
        const fp = lo.x - (fl * width) / (fh - fl);
        const x = slow >= 2 || !(fp > lo.x && fp < hi.x) ? (lo.x + hi.x) / 2 : fp, y = f(x);
        if (y === null) break;
        if (Math.abs(y - goal) <= tol) return {value: x, achieved: y, exact: true};
        if (side(y) === side(lo.y)) { lo = {x, y}; wl = 1; wh = kept === 'hi' ? wh / 2 : 1; kept = 'hi'; } else { hi = {x, y}; wh = 1; wl = kept === 'lo' ? wl / 2 : 1; kept = 'lo'; }
        slow = hi.x - lo.x > 0.5 * width ? slow + 1 : 0;
        if (Math.abs(hi.x - lo.x) > narrow) continue;
        const gap = Math.abs(hi.y - lo.y);
        gaps.push(gap);
        if (gaps.length > 3 && gap > tol && gap >= 0.5 * gaps[gaps.length - 4]) break; // a discontinuity: no root here
      }
      if (out !== null) { outside ??= {value: lo.x, achieved: lo.y, exact: false, reason: out}; continue; }
      const near = Math.abs(lo.y - goal) <= Math.abs(hi.y - goal) ? lo : hi, size = Math.abs(hi.y - lo.y);
      if (!jump || size < jump.jump) jump = {value: near.x, achieved: near.y, exact: false, jump: size};
    }
    return null;
  };
  // Step out both ways, doubling. A direction is given up once it crosses a threshold the part can't cross; when three doublings in a row each
  // move the cell further from the goal than the one before AND over twice its best miss there (it heads away for good: the plug's sawtooth, which
  // dips away and comes back, does not count); or when ten in a row bring it no closer by 1% than its best (creeping to a limit short of the goal).
  // A root wins; a bracket wholly where the part can't go, then a jump, only when the search ends.
  const ways = [{dir: 1, best: Math.abs(y0 - goal), last: Math.abs(y0 - goal), away: 0, strikes: 0}, {dir: -1, best: Math.abs(y0 - goal), last: Math.abs(y0 - goal), away: 0, strikes: 0}];
  const live = (w: (typeof ways)[number]) => (pole || w.away < 3) && w.strikes < 10; // past a ROAS pole the cell heads away, then wraps
  for (let d = step, i = 0, past = 0; i < 40 && past < 8 && ways.some(live); i++, d *= 2) {
    const root = bisect();
    if (root) return root;
    const j = jump as (Solved & {jump: number}) | null;
    if (j && !pole && landable(j.jump)) return j;
    if (jump) past++;
    for (const w of ways) {
      if (!live(w)) continue;
      const x = x0 + w.dir * d, y = f(x);
      if (y === null) { w.strikes++; continue; }
      all.push({x, y});
      // Past a threshold the part can't cross (a negative amount, a share over 100%), every further step is out too: that way is done.
      const why = invalid(x);
      if (why !== null && !pole && !why.includes('whole number')) {
        if (Math.abs(y - goal) < w.best) outside ??= {value: x, achieved: y, exact: false, reason: why}; // still closing in: the goal lies past it
        w.strikes = Infinity;
        continue;
      }
      const miss = Math.abs(y - goal);
      w.away = miss > w.last && miss > 2 * w.best ? w.away + 1 : 0;
      w.strikes = miss < 0.99 * w.best || side(y) !== side(y0) ? 0 : w.strikes + 1;
      w.last = miss;
      w.best = Math.min(w.best, miss);
    }
  }
  const root = bisect();
  if (root) return root;
  const j = jump as (Solved & {jump: number}) | null;
  return j && landable(j.jump) ? j : outside ?? j;
}

/**
 * The value `part` needs so that the cell (line, month, side) shows `value`, every formula recomputed. Exact for every cell that is continuous in
 * the part (within a centavo on money lines); the restock plug (row 41's plug months, and the stock and cash after them) rounds to ₱10k, so there
 * `exact` may be false and `achieved` is the nearest the cell gets. `flat` = the part does not move the cell; null = no finite value reaches it.
 * `lines` = recompute(inputs), when the caller has it.
 */
export function solveFor(inputs: ModelInputs, line: ModelLine, month: number, side: Side, value: number, part: Part, lines: ModelLines = recompute(inputs)): SolveResult {
  if (!Number.isFinite(value)) return null;
  const f = cellOf(inputs, line, month, side, part, lines.targets);
  const now = read(lines, part.line, part.month ?? 0, part.side), x0 = now ?? 0; // a blank part starts from 0 (the cell at 0 is not the one shown)
  const pole = part.line === 9 || part.line === 13; // ad spend = paid GMV ÷ ROAS
  // Off the value only by the restock plug's ₱10k step (a money cell that jumps over it): usable, flagged inexact. Any other jump can't be landed.
  const landable = (jump: number) => isMoney(line) && jump <= PLUG_ROUND + 2 * tolerance(line, value);
  const known = now === null ? undefined : read(lines, line, month, side);
  const r = solveScalar(f, x0, firstStep(part, x0, lines), value, tolerance(line, value), pole, landable, (x) => invalidReason(part, x), known);
  if (!r || 'flat' in r) return r;
  if (r.reason) return {value: r.value, achieved: r.achieved, exact: false, reason: r.reason};
  if (!r.exact && !landable(r.jump ?? Infinity)) return null;
  // A count of events is whole: take the nearest whole number when it lands within half a hundredth.
  if (part.line === 16 && part.side === 'target' && Math.abs(r.value - Math.round(r.value)) < 0.005) {
    const x = Math.round(r.value), y = f(x);
    if (y !== null) return {value: x, achieved: y, exact: Math.abs(y - value) <= tolerance(line, value)};
  }
  return {value: r.value, achieved: r.achieved, exact: r.exact};
}

/**
 * The parts a cell is built from, in the mockup's order (the part a person reaches for first), not yet solved: cheap, so a caller can solve the few
 * it shows first (option()) and the rest on "Show more". [] for a check row or no cell. `lines` = recompute(inputs), when the caller has it.
 */
export function optionParts(inputs: ModelInputs, line: ModelLine, month: number, side: Side, lines: ModelLines = recompute(inputs)): Part[] {
  if (typeof line === 'number' && sheetRow(line)?.unit === 'check') return [];
  return ordered(partsOf(line, month, side, lines), line, month, side);
}

/**
 * One part as an option for making the cell show `value`: the value it needs, or why it can't: its month is closed, no finite value reaches it, it
 * does not move the cell, or it would need an impossible value (a negative amount or %, a share over 100%, a ROAS of 0 or less, growth of −100% or
 * lower, a part-event; opening cash may go negative).
 */
export function option(inputs: ModelInputs, line: ModelLine, month: number, side: Side, value: number, part: Part, lines: ModelLines = recompute(inputs)): SolveOption {
  const kind = part.side === 'target' ? 'input' : part.line !== 'opening_cash' && OVERRIDE_ROW[part.line] ? 'synced' : 'typed';
  const base = {part, label: lineLabel(part.line, part.month), kind, current: read(lines, part.line, part.month ?? month, part.side)} as const;
  const none = {value: null, achieved: null, exact: false};
  if (part.month !== null && isClosed(inputs, part.month)) return {...base, ...none, disabled: `${monthName(inputs.plan.months, part.month)} is closed`};
  const r = solveFor(inputs, line, month, side, value, part, lines);
  if (r === null) return {...base, ...none, disabled: "can't reach it"};
  if ('flat' in r) return {...base, ...none, disabled: `doesn't move it in ${monthName(inputs.plan.months, part.month ?? month)}`};
  if (r.reason) return {...base, ...none, disabled: r.reason};
  return {...base, value: r.value, achieved: r.achieved, exact: r.exact, disabled: invalidReason(part, r.value)};
}

/** Every option for making the cell show `value`, in the mockup's order (optionParts, each solved by option()). A plug-heavy cell takes ~1-3 s. */
export function options(inputs: ModelInputs, line: ModelLine, month: number, side: Side, value: number): SolveOption[] {
  const lines = recompute(inputs);
  return optionParts(inputs, line, month, side, lines).map((p) => option(inputs, line, month, side, value, p, lines));
}
