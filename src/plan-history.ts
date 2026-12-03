// BHR-10 Slice B: the History drawer's data, pure. plan_actuals_log entries (PlanLogEntry, newest first) become what the drawer shows: who, when, the
// line named the way the sheet names it (rowName, never a raw metric id), old -> new, a badge, and whether Revert is offered. Revert is the same save
// the grid makes with the entry's old value, so it is logged as a new entry and nothing is deleted.
import {lineUnit, monthTag, fmtPlan, isOverride, OVERRIDE_LABEL, type PlanLogEntry} from './plan-compute';
import {OVERRIDE_ROW, TYPED_ROW, rowName} from './plan-sheet';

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
  /** Data-only badge kinds. Task 4 adds target / setting entries and their badges. */
  badge: 'over synced' | null;
  reason: string | null;
  cell: CellRef | null;
  /** Revert target: a line edit or clear can be reverted (to oldValue; null = empty). */
  revertible: boolean;
  oldValue: number | null;
  newValue: number | null;
  closedMonth: boolean;
  /** A later entry for the same cell exists: reverting this one would silently overwrite it, so only the newest entry per cell offers Revert. */
  superseded: boolean;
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
      out.push({...base, what: `${name} · ${tag}`, oldText: fmtLogValue(e.metric, e.oldValue), newText: fmtLogValue(e.metric, e.newValue),
        badge: isOverride(e.metric) ? 'over synced' : null, cell: {month: e.month, metric: e.metric}, revertible: true, closedMonth: !!closes[e.month], superseded: seen.has(`${e.metric}|${e.month}`)});
      seen.add(`${e.metric}|${e.month}`);
    } else {
      out.push({...base, what: `${e.action === 'close' ? 'Month closed' : 'Month unlocked'}${tag ? ` · ${tag}` : ''}`, oldText: null, newText: null, badge: null, cell: null, revertible: false, closedMonth: false, superseded: false});
    }
  }
  return out;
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
