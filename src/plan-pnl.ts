// BHR-14: the /health-report numbers as plain rows, for Ask Coop's get_plan_pnl. Pure, no I/O.
// The SAME steps as the page (components/analyst/health-report-view.tsx and plan-sheet-rows.tsx): resolveActuals → sheetActuals → sheetStatus per
// sheet row and month, and cmMonths for each channel's GMV → CM1 → CM2 → CM3. The page's loaders feed it through getPlanReport (src/plan-data.ts),
// so the chat and the page read the same inputs and run the same compute. A cell with no actual is null and 'waiting', never 0.
import {GAP, eventCostsMode, monthPhase, resolveActuals, type ActualCell, type ClosedMonth, type LineSeries, type MonthPhase, type PlanData, type Status} from './plan-compute';
import {EVENT_COSTS_ROW, SHEET_ROWS, TYPED_ROW, actualKind, isSingle, rowName, sheetActuals, sheetCtx, sheetStatus, targetId, type SheetRow, type SheetUnit} from './plan-sheet';
import {cmMonths, pctOfGmv, waitingFor, type ChannelId, type CmValue} from './plan-cm3';

/** What the page reads, as getPlanReport returns it (lines = the typed lines, `{}` when unreadable; closes `{}` when unreadable). */
export interface PlanPnlSource {
  plan: PlanData;
  /** Today's Manila month, 'YYYY-MM'. */
  nowKey: string;
  gmv: Readonly<Record<string, ActualCell[]>>;
  lines: LineSeries;
  closes: Readonly<Record<string, ClosedMonth>>;
  /** Why something is missing (the page's notices): unreadable typed lines or closes, demo mode. */
  notes: string[];
}

export type PnlStatus = 'met' | 'missed' | 'waiting' | 'partial' | 'in progress' | 'not started' | 'modelled' | 'not judged';
export interface PnlRow {
  line: string;
  /** The worksheet row (sheet lines only; the per-channel CM lines have none). Not sent to the model. */
  sheetRow?: number;
  /** ₱ (whole pesos), % (one decimal), x, months, count, number, ₱ mn, check (OK or the failing word). */
  unit: string;
  actual: number | string | null;
  target: number | string | null;
  status: PnlStatus;
  /** What a waiting or partial value waits for, when known. */
  why?: string;
}
export interface PnlMonth {month: string; phase: MonthPhase; closed: boolean; rows: PnlRow[]}

const STATUS: Record<Status, PnlStatus> = {ok: 'met', bad: 'missed', waiting: 'waiting', partial: 'partial', live: 'in progress', future: 'not started', modelled: 'modelled', info: 'not judged', nosource: 'waiting', derived: 'not judged'};
const UNIT: Record<SheetUnit, string> = {php: '₱', peso: '₱', pct: '%', x: 'x', months: 'months', count: 'count', num: 'number', mn: '₱ mn', check: 'check'};
const round = (v: number, d: number) => { const k = 10 ** d; const r = Math.round(v * k) / k; return Object.is(r, -0) ? 0 : r; };

/** A sheet value in the row's unit, rounded as the answer quotes it: pesos whole, percent to one decimal (three under 1%), a check as its word. */
export function pnlValue(r: SheetRow, v: number | null | undefined): number | string | null {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  switch (r.unit) {
    case 'php': case 'peso': return round(v, 0);
    case 'pct': { const p = v * 100; return round(p, p !== 0 && Math.abs(p) < 1 ? 3 : 1); }
    case 'check': return v >= 0.5 ? 'OK' : (r.fail ?? 'not OK');
    case 'mn': return round(v, 1);
    default: return round(v, 2);
  }
}

/** The sheet rows with an actual line and a monthly value (settings and labels are left out), in sheet order. */
const PNL_ROWS: readonly SheetRow[] = SHEET_ROWS.filter((r) => r.unit && !isSingle(r) && actualKind(r.row) !== null);
// The worksheet's own line names (rowName); a share-of-GMV driver says so (Marketplace COGS % of GMV beside the ₱ line), CM1 keeps both its names,
// and a name that would still repeat says its sheet row.
const RENAME: Readonly<Record<number, string>> = {56: 'Gross Profit (CM1)', 57: 'Gross Margin % (CM1 %)'};
const NAMES: ReadonlyMap<number, string> = (() => {
  const seen = new Set<string>();
  return new Map(PNL_ROWS.map((r) => {
    const n = RENAME[r.row] ?? (r.label.includes('% of GMV') ? `${rowName(r.row)} % of GMV` : rowName(r.row));
    const name = seen.has(n) ? `${n} (sheet row ${r.row})` : n;
    seen.add(name);
    return [r.row, name];
  }));
})();
const ONCE = new Set(['opening_inventory', 'opening_customers']); // typed once, in the first month only
const ONE_TOTAL = 'typed as one total, not split into booth / venue rent, Ditas & manpower, transport and samples';

export const CHANNEL_LABEL: Readonly<Record<ChannelId, string>> = {mp: 'Marketplace', web: 'Website', ev: 'Events'};
const CM_IDS: readonly ChannelId[] = ['mp', 'web', 'ev'];
const CM_STEPS = ['cm1', 'cm2', 'cm3'] as const;

/** Every line name the tool can return (sheet rows, then the per-channel CM lines), for input validation and error texts. */
export const PNL_LINE_NAMES: readonly string[] = [
  ...PNL_ROWS.map((r) => NAMES.get(r.row) as string),
  ...CM_IDS.flatMap((c) => CM_STEPS.flatMap((s) => [`${CHANNEL_LABEL[c]} ${s.toUpperCase()}`, `${CHANNEL_LABEL[c]} ${s.toUpperCase()} % of GMV`])),
];

/** A channel CM line: not judged on the page (it shows the value and the CM3 target); waiting with what it waits for, partial when an input was. */
function cmStatus(a: CmValue, phase: MonthPhase): {status: PnlStatus; why?: string} {
  if (phase === 'future') return {status: 'not started'};
  if (a.value === null) return {status: 'waiting', why: waitingFor(a.missing)};
  if (phase === 'current') return {status: 'in progress'};
  return a.partial ? {status: 'partial', why: 'an input is understated (partial source)'} : {status: 'not judged'};
}

/** Every plan month: phase, closed, and every row with a value (actual or target) as the worksheet and the CM panel show it. */
export function planPnl(src: Pick<PlanPnlSource, 'plan' | 'nowKey' | 'gmv' | 'lines' | 'closes'>): PnlMonth[] {
  const {plan, nowKey, closes} = src;
  const resolved = resolveActuals(plan, src.gmv, src.lines, closes);
  const sheet = sheetActuals(plan, resolved.actuals, resolved.lines);
  const cm = cmMonths(plan, sheet);
  return plan.months.map((mo, i) => {
    const phase = monthPhase(mo, nowKey);
    const rows: PnlRow[] = [];
    // BHR-15: a month whose Event costs was typed as one total has none of its 4 lines: they are left out, and Event costs says so.
    const oneTotal = eventCostsMode(resolved.lines, i) === 'legacy';
    for (const r of PNL_ROWS) {
      if (i > 0 && ONCE.has(TYPED_ROW[r.row])) continue;
      if (oneTotal && r.actualOnly) continue;
      const id = targetId(r);
      const cell: ActualCell = sheet[r.row]?.[i] ?? GAP;
      const target = plan.targets[id]?.[i] ?? null;
      const s = sheetStatus({row: r, actual: cell, target, phase, ctx: sheetCtx(r, plan, resolved.actuals, i)});
      const actual = phase === 'future' ? null : pnlValue(r, cell.value);
      const t = pnlValue(r, target);
      if (actual === null && t === null && phase === 'future') continue;
      if (actual === null && t === null && s !== 'waiting') continue;
      // The page greys a value whose judgement waits (no target, or the GMV it is measured against is incomplete): a real value, not judged yet.
      const judgeWaits = s === 'waiting' && actual !== null;
      const judged = judgeWaits ? (t === null ? 'no target to judge against' : 'not judged until the GMV it is measured against is complete') : phase !== 'future' ? cell.note : undefined;
      const why = oneTotal && r.row === EVENT_COSTS_ROW ? [ONE_TOTAL, judged].filter(Boolean).join('; ') : judged;
      rows.push({line: NAMES.get(r.row) as string, sheetRow: r.row, unit: UNIT[r.unit as SheetUnit], actual, target: t, status: judgeWaits ? 'not judged' : STATUS[s], ...(why ? {why} : {})});
    }
    for (const c of CM_IDS) {
      const a = cm[i].actual[c], tg = cm[i].target[c];
      for (const step of CM_STEPS) {
        const name = `${CHANNEL_LABEL[c]} ${step.toUpperCase()}`;
        const st = cmStatus(a[step], phase);
        const actual = phase === 'future' ? null : a[step].value;
        rows.push({line: name, unit: '₱', actual: actual === null ? null : round(actual, 0), target: tg[step].value === null ? null : round(tg[step].value as number, 0), ...st});
        const ap = phase === 'future' ? null : pctOfGmv(a[step].value, a.gmv.value), tp = pctOfGmv(tg[step].value, tg.gmv.value);
        rows.push({line: `${name} % of GMV`, unit: '%', actual: ap === null ? null : round(ap, 1), target: tp === null ? null : round(tp, 1), ...st});
      }
    }
    return {month: mo.slice(0, 7), phase, closed: !!closes[mo], rows};
  });
}

