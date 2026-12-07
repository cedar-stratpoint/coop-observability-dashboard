// BHR-14: get_plan_pnl, the Business Health Report's P&L for Ask Coop. Not strict (the compiled-grammar cap, knowledge/lessons/strict-tool-grammar-cap.md):
// its input is validated here. The figures come from src/plan-pnl.ts over the page's own loaders (app/api/chat/plan-seam.ts), so the chat quotes
// exactly what /health-report shows. Pure: no I/O.
import {PNL_LINE_NAMES, planPnl, type PlanPnlSource, type PnlMonth} from '../plan-pnl';
import type {MetricResult, MetricRow} from './result-types';

export const MAX_PNL_MONTHS = 12;
export const MAX_PNL_LINES = 20;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const KEYS = new Set(['months', 'lines']);

export interface PlanPnlRequest {months: string[] | null; lines: string[] | null}

/** The tool input, or {error} naming the allowed values. Both keys are optional; nothing else is accepted. */
export function readPlanPnlInput(input: unknown): PlanPnlRequest | {error: string} {
  if (input === undefined || input === null) return {months: null, lines: null};
  if (typeof input !== 'object' || Array.isArray(input)) return {error: 'get_plan_pnl takes an object with optional months and lines.'};
  const o = input as Record<string, unknown>;
  const extra = Object.keys(o).filter((k) => !KEYS.has(k));
  if (extra.length) return {error: `Unknown key ${extra.join(', ')}. Allowed keys: months (["YYYY-MM", ...], at most ${MAX_PNL_MONTHS}), lines (line names, at most ${MAX_PNL_LINES}). Omit both for every month so far.`};
  let months: string[] | null = null;
  if (o.months !== undefined) {
    if (!Array.isArray(o.months) || o.months.length === 0 || o.months.length > MAX_PNL_MONTHS || !o.months.every((m) => typeof m === 'string' && MONTH_RE.test(m))) {
      return {error: `months must be a list of 1 to ${MAX_PNL_MONTHS} months written YYYY-MM (for example ["2026-11"]), or omitted for every month so far.`};
    }
    months = [...new Set(o.months as string[])];
  }
  let lines: string[] | null = null;
  if (o.lines !== undefined) {
    if (!Array.isArray(o.lines) || o.lines.length === 0 || o.lines.length > MAX_PNL_LINES || !o.lines.every((l) => typeof l === 'string' && l.trim() !== '')) {
      return {error: `lines must be a list of 1 to ${MAX_PNL_LINES} line names, or omitted for every line.`};
    }
    const want = (o.lines as string[]).map((l) => l.trim().toLowerCase());
    const bad = want.filter((w) => !PNL_LINE_NAMES.some((n) => n.toLowerCase() === w));
    if (bad.length) return {error: `Unknown line ${bad.map((b) => `"${b}"`).join(', ')}. Allowed values: ${PNL_LINE_NAMES.join('; ')}.`};
    lines = PNL_LINE_NAMES.filter((n) => want.includes(n.toLowerCase()));
  }
  return {months, lines};
}

const COLUMNS: MetricResult['columns'] = [
  {key: 'month', label: 'Month', unit: 'text', role: 'time'},
  {key: 'line', label: 'Line', unit: 'text', role: 'category'},
  {key: 'unit', label: 'Unit', unit: 'text', role: 'category'},
  {key: 'actual', label: 'Actual', unit: 'text', role: 'measure'},
  {key: 'target', label: 'Target', unit: 'text', role: 'measure'},
  {key: 'status', label: 'Status', unit: 'text', role: 'category'},
  {key: 'why', label: 'Why', unit: 'text', role: 'category'},
];
const UNIT_COLUMN: Record<string, MetricResult['columns'][number]['unit']> = {'₱': 'PHP', '%': 'percent', count: 'count'};

const NOTE = 'Same numbers as the Business Health Report page (/health-report). ₱ in whole pesos, % to one decimal. status: met / missed (past month vs its target), waiting (no actual yet: say it is waiting, never 0), partial (a source is incomplete, so the value is understated), in progress (current month, not judged), not started (a future month), modelled (from plan assumptions, never judged), not judged. A closed month is locked and judged against the plan version it closed under. The worksheet has no tax or interest lines: its bottom line is EBITDA. Quote these figures; never compute a P&L figure yourself.';

/** The stored result (for render_table / render_chart / render_kpi) and the compact payload the model reads. */
export function shapePlanPnl(req: PlanPnlRequest, src: PlanPnlSource): {result: MetricResult; model: Record<string, unknown>} | {error: string} {
  const all = planPnl(src);
  const keys = all.map((m) => m.month);
  if (keys.length === 0) return {error: 'The plan has no months loaded, so there is no P&L to read. Say so plainly; do not guess any figure.'};
  let picked: PnlMonth[];
  if (req.months) {
    const missing = req.months.filter((m) => !keys.includes(m));
    if (missing.length) return {error: `${missing.join(', ')} is not in the plan. Allowed values: ${keys[0]} to ${keys[keys.length - 1]} (YYYY-MM).`};
    picked = all.filter((m) => req.months!.includes(m.month));
  } else {
    picked = all.filter((m) => m.phase !== 'future');
    if (picked.length === 0) picked = all.slice(0, 1); // the plan starts after today: its first month (targets only)
  }
  const months = picked.map((m) => ({...m, rows: req.lines ? m.rows.filter((r) => req.lines!.includes(r.line)) : m.rows}));
  const rows: MetricRow[] = months.flatMap((m) => m.rows.map((r) => ({month: m.month, line: r.line, unit: r.unit, actual: r.actual, target: r.target, status: r.status, why: r.why ?? null})));
  const first = months[0].month, last = months[months.length - 1].month;
  // Demo mode or an empty plan: nothing to quote, so one short answer instead of a page of empty "waiting" rows. Judged on the whole months, before
  // the lines filter: one waiting line with no target is "waiting", not an empty plan.
  if (picked.every((m) => m.rows.every((r) => r.actual === null && r.target === null))) {
    return {error: `The plan has no targets or results for ${first === last ? first : `${first} to ${last}`}${src.notes.length ? ` (${src.notes.join(' ')})` : ''}. Say so plainly; do not guess any figure.`};
  }
  // Exactly ONE line kept (e.g. Marketplace CM3 by month): the value columns carry its unit, so a chart draws one series. Several lines stay text
  // columns, so a chart refuses instead of zig-zagging two lines into one series.
  const lineSet = new Set(rows.map((r) => r.line as string));
  const one = lineSet.size === 1 ? UNIT_COLUMN[rows[0].unit as string] : undefined;
  // Several lines (or a unit with no chart format): the values are plain text cells, not measures, so render_chart has nothing to plot and says so.
  const columns = COLUMNS.map((c) => (c.key === 'actual' || c.key === 'target' ? (one ? {...c, unit: one} : {...c, role: 'category' as const}) : c));
  const caveats = [...src.notes];
  if (months.some((m) => m.phase === 'current')) caveats.push(`${src.nowKey} is the current month: its figures are so far, not judged.`);
  const result: MetricResult = {
    id: '',
    metric: 'plan_pnl',
    dimension: 'month',
    columns,
    rows,
    meta: {
      source: src.plan.source === 'db' ? 'live' : 'mock',
      range: {from: `${first}-01`, to: `${last}-01`, label: first === last ? first : `${first} to ${last}`},
      dataFrom: null, dataTo: null, rowCount: rows.length, coverage: 'full', coveredFrom: null, coveredTo: null,
      caveats, share_basis: null, measure: 'actual',
      // derived: render_table never adds P&L lines into a "Total" (CM3 across months, month-end cash balances, waiting months left out).
      measures: (['actual', 'target'] as const).map((key) => ({key, label: key === 'actual' ? 'Actual' : 'Target', kind: 'derived' as const, unit: one ?? 'text', method: 'The Business Health Report worksheet: synced GMV, typed lines and the sheet formulas (same compute as the page).'})),
      insights: [], checks: [], reliable: true,
    },
  };
  const model = {
    plan: src.plan.label,
    note: NOTE,
    ...(caveats.length ? {caveats} : {}),
    row_fields: ['line', 'actual', 'target', 'status', 'why'],
    // Each line's unit once, not on every row (the model's context is the budget).
    units: {'every other line': '₱', ...Object.fromEntries([...new Set(rows.map((r) => r.unit as string))].filter((u) => u !== '₱').map((u) => [u, [...new Set(rows.filter((r) => r.unit === u).map((r) => r.line as string))]]))},
    months: months.map((m) => ({month: m.month, phase: m.phase, closed: m.closed, rows: m.rows.map((r) => (r.why ? [r.line, r.actual, r.target, r.status, r.why] : [r.line, r.actual, r.target, r.status]))})),
  };
  return {result, model};
}
