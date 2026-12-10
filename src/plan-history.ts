// BHR-10 Slice B: the History drawer's data, pure. plan_actuals_log entries (PlanLogEntry, newest first) become what the drawer shows: who, when, the
// line named the way the sheet names it (rowName, never a raw metric id), old -> new, a badge, and whether Revert is offered. Revert is the same save
// the grid makes with the entry's old value, so it is logged as a new entry and nothing is deleted.
import {INPUT_TARGET_IDS, PLAN_MONTHS, eventCostsMode, type LineSeries, holdsTarget, isSettingTarget, lineUnit, monthTag, fmtPlan, isOverride, OVERRIDE_LABEL, readTypedMeta, type PlanLogEntry, type TypedMeta} from './plan-compute';
import {OVERRIDE_ROW, SHEET_ROWS, TYPED_ROW, fmtCell, isSingle, rowName, sheetRow, targetId, type SheetRow} from './plan-sheet';
import {STEPPED_FROM, lineLabel} from './plan-model';
import {isInputCell, isInputTargetId, type TargetChange} from './plan-save';

/** A grid cell: one line of one month. */
export interface CellRef {month: string; metric: string}

export interface HistoryItem {
  /** Stable key: the log has no id column, so time + cell + action identifies an entry (the RPC writes one row per statement). */
  key: string;
  at: string;
  /** Manila calendar day, 'YYYY-MM-DD'. */
  day: string;
  who: {name: string; initials: string};
  time: string;
  /** "Marketplace GMV · SEP'26", or "Month closed · SEP'26". */
  what: string;
  action: PlanLogEntry['action'];
  oldText: string | null;
  newText: string | null;
  /** 'over synced' for a GMV override; 'target · plan vN' / 'plan setting · vN' for a target or setting edit (BHR-10 Slice D). */
  badge: string | null;
  reason: string | null;
  cell: CellRef | null;
  /** Revert target: a line edit or clear can be reverted (to oldValue; null = empty). */
  revertible: boolean;
  oldValue: number | null;
  newValue: number | null;
  closedMonth: boolean;
  /** A later entry for the same cell exists: reverting this one would silently overwrite it, so only the newest entry per cell offers Revert. */
  superseded: boolean;
  /**
   * BHR-11: when the person typed a computed cell and Coop worked the input out for them, `what` / `oldText` / `newText` name the TYPED cell and
   * this says what Coop changed ("Coop changed Marketplace COGS % target · Oct'26: 35.0% → 32.1%"). A target save that moved several inputs says
   * how many more. Null / absent otherwise. `cell`, `oldValue` and `newValue` stay the input's: they are what Revert and Undo write back.
   */
  adjusted?: string | null;
  /** BHR-11, a target save: the input cells a Revert writes back (their old values); the server works every formula target out again from them. */
  revertChanges?: TargetChange[];
  /** BHR-15: an Event costs entry while its month has any of its 4 lines: the total follows them, so no Revert (the RPC would refuse it). */
  follows?: boolean;
}

const PH_MS = 8 * 3600_000;
const phDayOf = (ms: number) => new Date(ms + PH_MS).toISOString().slice(0, 10);
const TIME = new Intl.DateTimeFormat('en-PH', {timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true});
const DAY = new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'});

/** The name part of an email ("syl.owner@x" -> "syl.owner"); initials from its words ("SO"), one letter when it is one word. */
export function actorOf(actor: string): {name: string; initials: string} {
  const name = actor.split('@')[0] || actor;
  const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
  return {name, initials};
}

/** The sheet row a line's cell sits on. */
const rowOfMetric = (metric: string): number | undefined =>
  metric === 'opening_cash' ? 90 : Number(Object.entries({...TYPED_ROW, ...OVERRIDE_ROW}).find(([, l]) => l === metric)?.[0]) || undefined;

/** A line's name as the sheet has it. Null when the sheet does not know the line (the entry is then left out, never shown raw). */
export function lineName(metric: string): string | null {
  if (isOverride(metric)) return OVERRIDE_LABEL[metric];
  const row = rowOfMetric(metric);
  return row === undefined ? null : rowName(row);
}

/** A logged value in full: pesos as ₱70,000, a multiple as 3.20x, a count as a number. Null = empty. */
export function fmtLogValue(metric: string, v: number | null): string | null {
  if (v === null) return null;
  const u = lineUnit(metric);
  return u === 'php' ? `${v < 0 ? '−' : ''}₱${Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: 2})}` : fmtPlan(u, v);
}

export function historyItems(log: readonly PlanLogEntry[], closes: Readonly<Record<string, unknown>>): HistoryItem[] {
  const out: HistoryItem[] = [];
  const seen = new Set<string>(); // newest first: the first entry met for a cell is its latest
  for (const e of log) {
    const t = Date.parse(e.at);
    const who = actorOf(e.actor);
    const base = {key: `${e.at}|${e.action}|${e.metric ?? ''}|${e.month ?? ''}`, at: e.at, day: phDayOf(t), who, time: TIME.format(t).toLowerCase(), action: e.action, reason: e.reason, oldValue: e.oldValue, newValue: e.newValue};
    const tag = e.month ? monthTag(e.month) : '';
    if (e.metric) {
      const name = lineName(e.metric);
      if (!name || !e.month) continue;
      const input = {what: `${name} · ${tag}`, oldText: fmtLogValue(e.metric, e.oldValue), newText: fmtLogValue(e.metric, e.newValue)};
      // BHR-11: the person typed a computed actual and Coop changed this line for them: the entry names what they typed, and what Coop changed.
      const typed = e.meta?.side === 'actual' ? {what: typedName(e.meta), oldText: null, newText: fmtModelValue(e.meta.line, e.meta.value), adjusted: `Coop changed ${name}: ${input.oldText ?? 'empty'} → ${input.newText ?? 'empty'}`} : null;
      out.push({...base, ...(typed ?? input), badge: isOverride(e.metric) ? 'over synced' : null, cell: {month: e.month, metric: e.metric}, revertible: true, closedMonth: !!closes[e.month], superseded: seen.has(`${e.metric}|${e.month}`)});
      seen.add(`${e.metric}|${e.month}`);
    } else {
      out.push({...base, what: `${e.action === 'close' ? 'Month closed' : 'Month unlocked'}${tag ? ` · ${tag}` : ''}`, oldText: null, newText: null, badge: null, cell: null, revertible: false, closedMonth: false, superseded: false});
    }
  }
  return out;
}

/** BHR-15: shown in place of Revert on an Event costs entry whose month has any of its 4 lines. */
export const FOLLOWS_TEXT = 'Follows its 4 lines: change those.';

/**
 * BHR-15: Event costs entries of a month that has any of its 4 lines (split or waiting) offer no Revert: the total follows the 4 lines and
 * plan_set_actual refuses it (event_costs_split). A month with none of them (typed as one total, or emptied) keeps Revert: reverting the roll-up's
 * clear is the way back to a total typed as one number.
 */
export function markFollowsParts(items: readonly HistoryItem[], lines: LineSeries, months: readonly string[]): HistoryItem[] {
  return items.map((it) => {
    if (it.cell?.metric !== 'event_costs' || !it.revertible) return it;
    const mode = eventCostsMode(lines, months.indexOf(it.cell.month));
    return mode === 'split' || mode === 'waiting' ? {...it, revertible: false, follows: true} : it;
  });
}

/** A value of a model line as History says it: pesos in full (₱1,250,000), anything else as the grid formats the row. */
export function fmtModelValue(line: TypedMeta['line'], v: number | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const r = line === 'opening_cash' ? undefined : sheetRow(line);
  return !r || r.unit === 'php' ? `${v < 0 ? '−' : ''}₱${Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: 2})}` : fmtCell(r, v);
}
/** The typed cell's name: "CM1 target · Oct'26", "Cash balance actual · Oct'26", a one-value setting by its name only. */
export function typedName(t: TypedMeta): string {
  const single = t.line !== 'opening_cash' && t.side === 'target' && isSingle(sheetRow(t.line)!);
  return single ? lineLabel(t.line) : `${lineLabel(t.line)} ${t.side} · ${monthTag(t.month)}`;
}

/** Entries of one cell, or all of them. */
export const forCell = (items: readonly HistoryItem[], cell: CellRef | null): HistoryItem[] =>
  cell ? items.filter((i) => i.cell?.month === cell.month && i.cell.metric === cell.metric) : [...items];

/** Day groups in the order given (newest first in, newest first out). The label says Today / Yesterday, else the date. */
export function groupByDay(items: readonly HistoryItem[], now = Date.now()): {day: string; label: string; items: HistoryItem[]}[] {
  const today = phDayOf(now), yesterday = phDayOf(now - 86_400_000);
  const groups: {day: string; label: string; items: HistoryItem[]}[] = [];
  for (const it of items) {
    let g = groups[groups.length - 1];
    if (!g || g.day !== it.day) {
      g = {day: it.day, label: it.day === today ? 'Today' : it.day === yesterday ? 'Yesterday' : DAY.format(new Date(`${it.day}T00:00:00Z`)), items: []};
      groups.push(g);
    }
    g.items.push(it);
  }
  return groups;
}

/**
 * The save that reverts an entry: the old value goes back through the same action (null clears), and the cell's value now is what the save expects, so a
 * change somebody else made in between is refused as stale instead of overwritten. Null when the entry cannot be reverted, or the cell already holds that value.
 */
export function revertPayload(item: HistoryItem, current: number | null): {month: string; metric: string; pesos: number | null; expected: number | null} | null {
  if (!item.revertible || item.superseded || !item.cell || current === item.oldValue) return null;
  return {month: item.cell.month, metric: item.cell.metric, pesos: item.oldValue, expected: current};
}

/** The save that takes back a save just made: the value it replaced goes back, expecting the value it wrote (so a change made meanwhile is refused). */
export const undoPayload = (s: {month: string; metric: string; pesos: number | null; expected: number | null}) => ({month: s.month, metric: s.metric, pesos: s.expected, expected: s.pesos});

/** A typed cell counts as edited only when its latest entry changed or cleared an existing value; a first fill (nothing before it) is normal. */
export const changedExisting = (latest: HistoryItem | undefined): boolean => !!latest && latest.oldValue !== null && latest.oldValue !== latest.newValue;

/* ---------- BHR-10 Slice D: target and setting edits, from the plan versions ---------- */

/**
 * One changed target cell: a version's value against the version before it (view plan_target_changes, supabase/plan_report.sql). The engine has no
 * per-change log: a version IS the change, with who, when and why, so History derives its entries from consecutive versions.
 */
export interface PlanTargetChange {planVersion: number; label: string; reason: string | null; by: string | null; at: string; month: string; metric: string; oldValue: number; newValue: number; /** BHR-11: the version's meta (what the person typed). */ meta?: TypedMeta}

/**
 * Rows of plan_target_changes -> changes. Only input targets (the sheet's input rows and the two GMV seeds) are kept: History lists the inputs a
 * version changed, never the formula targets it worked out from them (BHR-11 writes those too). A row that is not readable is dropped (never shown raw).
 */
export function mapTargetChanges(rows: readonly Record<string, unknown>[]): PlanTargetChange[] {
  const out: PlanTargetChange[] = [];
  for (const r of rows) {
    const metric = String(r.metric ?? ''), month = typeof r.month === 'string' ? r.month : '', at = typeof r.created_at === 'string' ? r.created_at : '';
    const oldValue = Number(r.old_value), newValue = Number(r.new_value), planVersion = Number(r.plan_version);
    if (!isInputTargetId(metric) || !/^\d{4}-\d{2}-01$/.test(month) || Number.isNaN(Date.parse(at)) || r.old_value == null || r.new_value == null || !Number.isFinite(oldValue) || !Number.isFinite(newValue) || !Number.isInteger(planVersion)) continue;
    const meta = readTypedMeta(r.meta);
    out.push({planVersion, label: String(r.label ?? `v${planVersion}`), reason: typeof r.reason === 'string' ? r.reason : null, by: typeof r.created_by === 'string' ? r.created_by : null, at, month, metric, oldValue, newValue, ...(meta ? {meta} : {})});
  }
  return out;
}

/** A target cell's key in History and the grid: namespaced, since some target ids (roas, bridge_funding) are typed actual lines too. */
export const TARGET_PREFIX = 'target:';
/** A setting has no month: its cell is the whole one-value line. */
export const SETTING_CELL = 'setting';
export const targetCell = (metric: string, month: string): CellRef => ({month: isSettingTarget(metric) ? SETTING_CELL : month, metric: `${TARGET_PREFIX}${metric}`});
/** The target id of a target cell, null for any other cell. */
export const targetOf = (cell: CellRef | null | undefined): string | null => (cell?.metric.startsWith(TARGET_PREFIX) ? cell.metric.slice(TARGET_PREFIX.length) : null);
const TARGET_ROW = new Map<string, SheetRow>(SHEET_ROWS.filter(holdsTarget).map((r) => [targetId(r), r]));
export const targetRow = (metric: string): SheetRow | undefined => TARGET_ROW.get(metric);

/** A target value as History says it: pesos in full (₱1,250,000), anything else as the grid formats the row. */
export function fmtTargetValue(metric: string, v: number): string {
  const r = TARGET_ROW.get(metric);
  if (!r) return String(v);
  return r.unit === 'php' ? `${v < 0 ? '−' : ''}₱${Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: 2})}` : fmtCell(r, v);
}

/** The reason the grid writes when the person gives none (the engine requires one). History does not repeat it: the entry already says it. */
export function targetReason(kind: 'edit' | 'revert', name: string, tag: string | null): string {
  return `${kind === 'edit' ? 'Edited' : 'Reverted'} ${name}${tag ? ` for ${tag}` : ''} on the grid`;
}
export const isAutoReason = (reason: string | null): boolean => !!reason && /^(Edited|Reverted) .+ on the grid$/.test(reason);

/** A grid cell's name for the drawer's filter chip: "Marketplace ROAS target · Mar'27", a setting by its name only, a line as lineName has it. */
export function cellName(cell: CellRef): string {
  const t = targetOf(cell);
  if (t !== null) { const r = TARGET_ROW.get(t); const name = r ? rowName(r.row) : t; return cell.month === SETTING_CELL ? name : `${name} target · ${monthTag(cell.month)}`; }
  return `${lineName(cell.metric) ?? ''} · ${monthTag(cell.month)}`;
}

/**
 * History entries for target and setting saves, newest first: ONE entry per plan version (BHR-11: a save writes its input(s) and every formula target
 * that moved; the entry names the input, or the cell the person typed when Coop worked the input out for them, see `adjusted`). The inputs of a version
 * are the cells the workbook types in that month (src/plan-save.ts isInputCell); a version from before BHR-11 that only changed a stepped driver's
 * formula month falls back to its input-row cells. Revert writes every input of the version back (`revertChanges`, a setting once) and the server
 * works the formulas out again; offered on the newest entry for those cells only (a later version changed none of them), never when one of them is in
 * a closed month. `months` = the plan months (which months a row is typed in depends on them). A stepped driver is an input in every month, but the
 * months after the one typed only step on from it: the entry names the version's earliest month of each stepped row, and Revert still writes every
 * month of it back (exact even when one save typed over two months of the row).
 */
export function targetHistoryItems(changes: readonly PlanTargetChange[], closes: Readonly<Record<string, unknown>>, nowKey: string, months: readonly string[] = PLAN_MONTHS): HistoryItem[] {
  // A version the workbook loader made (created_by 'seed') is an import, not an edit: it is not listed and has no Revert, so a re-import cannot flood History.
  const byVersion = new Map<number, PlanTargetChange[]>();
  for (const c of changes) if (c.by !== 'seed' && TARGET_ROW.has(c.metric)) (byVersion.get(c.planVersion) ?? byVersion.set(c.planVersion, []).get(c.planVersion)!).push(c);
  const order = (c: PlanTargetChange) => TARGET_ROW.get(c.metric)!.row;
  const out: HistoryItem[] = [];
  const seen = new Set<string>(); // cells a newer version changed
  for (const v of [...byVersion.keys()].sort((a, b) => b - a)) {
    const all = byVersion.get(v)!.sort((a, b) => order(a) - order(b) || a.month.localeCompare(b.month));
    let inputs = all.filter((c) => isInputCell(c.metric, c.month, months));
    if (!inputs.length) inputs = all.filter((c) => INPUT_TARGET_IDS.includes(c.metric));
    const settingsSeen = new Set<string>();
    inputs = inputs.filter((c) => !isSettingTarget(c.metric) || (!settingsSeen.has(c.metric) && !!settingsSeen.add(c.metric))); // a setting's months collapse
    if (!inputs.length) continue;
    const named = inputs.filter((c, k) => !(c.metric in STEPPED_FROM) || inputs.findIndex((d) => d.metric === c.metric) === k); // sorted: the earliest month
    const first = named[0];
    const setting = isSettingTarget(first.metric);
    const cell = targetCell(first.metric, first.month);
    const keys = inputs.map((c) => { const k = targetCell(c.metric, c.month); return `${k.metric}|${k.month}`; });
    const superseded = keys.some((k) => seen.has(k));
    keys.forEach((k) => seen.add(k));
    const closedMonth = inputs.some((c) => !isSettingTarget(c.metric) && !!closes[c.month]);
    const revertChanges = inputs.filter((c) => isInputCell(c.metric, c.month, months)).map((c) => ({month: isSettingTarget(c.metric) ? `${nowKey}-01` : c.month, metric: c.metric, value: c.oldValue}));
    const t = Date.parse(first.at);
    const nameOf = (c: PlanTargetChange) => { const n = rowName(TARGET_ROW.get(c.metric)!.row); return isSettingTarget(c.metric) ? n : `${n} target · ${monthTag(c.month)}`; };
    const ver = first.label.split(' ')[0] || `v${v}`;
    const more = named.length > 1 ? `, and ${named.length - 1} more input${named.length > 2 ? 's' : ''}` : '';
    const change = `${fmtTargetValue(first.metric, first.oldValue)} → ${fmtTargetValue(first.metric, first.newValue)}`;
    const meta = first.meta ?? null;
    const shown = meta
      ? {what: typedName(meta), oldText: meta.side === 'target' ? fmtModelValue(meta.line, meta.before) : null, newText: fmtModelValue(meta.line, meta.side === 'target' ? meta.achieved ?? meta.value : meta.value), adjusted: `Coop changed ${nameOf(first)}: ${change}${more}`}
      : {what: nameOf(first), oldText: fmtTargetValue(first.metric, first.oldValue), newText: fmtTargetValue(first.metric, first.newValue), adjusted: more ? `Also changed${more.slice(5)}` : null};
    out.push({
      key: `v${v}|${cell.metric}|${cell.month}`, at: first.at, day: phDayOf(t), who: actorOf(first.by ?? 'unknown'), time: TIME.format(t).toLowerCase(), action: 'edit', ...shown,
      badge: setting && inputs.length === 1 ? `plan setting · ${ver}` : `target · plan ${ver}`, reason: isAutoReason(first.reason) ? null : first.reason, cell,
      revertible: revertChanges.length === inputs.length, revertChanges, oldValue: first.oldValue, newValue: first.newValue, closedMonth, superseded,
    });
  }
  return out;
}

/** The line log's entries and the plan versions' entries, newest first (stable within the same instant). */
export const mergeHistory = (a: readonly HistoryItem[], b: readonly HistoryItem[]): HistoryItem[] =>
  [...a, ...b].map((it, k) => ({it, k, t: Date.parse(it.at)})).sort((x, y) => y.t - x.t || x.k - y.k).map((x) => x.it);

/**
 * The edit that reverts a target entry: a NEW version with the entry's inputs back at their old values (BHR-11: the server works every formula target
 * out again from them), expecting the version the page shows (a version saved meanwhile is refused as stale). A setting is sent with the current
 * month: the engine writes it to every open month. Null when it cannot be reverted, or every input already holds its old value
 * (`currentOf`: an input cell's value now).
 */
export function targetRevertPayload(item: HistoryItem, currentOf: (c: TargetChange) => number | null, versionId: number | null, nowKey: string): {changes: TargetChange[]; reason: string; expectedVersion: number} | null {
  const metric = targetOf(item.cell);
  if (!metric || !item.cell || !item.revertible || item.superseded || item.closedMonth || item.oldValue === null || versionId === null) return null;
  const changes = item.revertChanges?.length ? item.revertChanges : [{month: item.cell.month === SETTING_CELL ? `${nowKey}-01` : item.cell.month, metric, value: item.oldValue}];
  if (changes.every((c) => currentOf(c) === c.value)) return null; // every input already holds its old value: nothing to revert
  const r = TARGET_ROW.get(metric);
  return {changes, expectedVersion: versionId, reason: targetReason('revert', r ? rowName(r.row) : metric, item.cell.month === SETTING_CELL ? null : monthTag(item.cell.month))};
}
