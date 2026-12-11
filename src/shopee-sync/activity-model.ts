// What the Sync strip says about the work behind a running job (plan knowledge/tasks/2026-12-11-sync-progress-card-plan.md): how far through
// each group it is (n of N), which item the worker is on and for how long, every item with a short reason, and a 30-minute end line.
// Pure: no clock of its own, no React. Built only from the job's file keys ("<from>..<to>/<type>", "<from>..<to>/orders"), their states and
// the server's start times. The worker's note NEVER reaches the browser: progressView() maps it on the server to a phrase from REASONS.
import {dayLabel} from './card-model';
import type {SyncJobView} from './status';
import {FILE_STATES, isLiveState, type DayResult, type FileState, type JobStatus, type ProgressView} from './types';
import {WEEK_FILES} from './windows';

/** A current item with no progress call for longer than this shows "no update for <clock>" (the orders wait cap is 10 minutes). */
export const STALL_MS = 12 * 60_000;
/** The end line stays this long after a Done job finishes. */
export const END_MS = 30 * 60_000;

const KEY = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\/([a-z_]+)$/;

/** Every phrase the strip may show for an item. Anything else is shown as "failed". */
export const REASONS = [
  'loaded', 'no change', 'needs review', 'skipped', 'failed', 'stopped',
  'not tried: Shopee blocked', 'not tried: signed out', 'not tried: second password prompt', 'not tried: sign-in timed out', 'not tried',
  'Shopee took too long', 'file failed checks', 'could not save', 'page did not load', 'export failed',
] as const;
const FINAL_REASON: Record<FileState, string> = {loaded: 'loaded', unchanged: 'no change', review: 'needs review', skipped: 'skipped', failed: 'failed'};
const NOT_TRIED: Record<string, string> = {captcha: 'not tried: Shopee blocked', login_wall: 'not tried: signed out', verification_again: 'not tried: second password prompt', password_timeout: 'not tried: sign-in timed out'};

/** The short phrase for a failed item, from the worker's note (server side only). Order matters: "password_timeout" is a block, not Shopee being slow. */
export function reasonFor(state: string, note: string | undefined): string | undefined {
  if (state !== 'failed') return undefined;
  const n = note ?? '';
  const block = /not attempted(?: \(([a-z_]+)\))?/.exec(n);
  if (block) return NOT_TRIED[block[1] ?? ''] ?? 'not tried';
  if (/timed? ?out|within \d+ minutes/i.test(n)) return 'Shopee took too long';
  if (/rejected by the import gates/.test(n)) return 'file failed checks';
  if (/apply refused/.test(n)) return 'could not save';
  if (/page_not_ready/.test(n)) return 'page did not load';
  if (/export_failed|orders export failed/.test(n)) return 'export failed';
  return 'failed';
}

/** The job's progress as the browser may see it: state, server time, mapped phrase. Drops the note and import ids. */
export function progressView(progress: Record<string, DayResult>): Record<string, ProgressView> {
  return Object.fromEntries(
    Object.entries(progress).map(([k, r]) => {
      const reason = reasonFor(r.state, r.note);
      return [k, {state: r.state, ...(r.at && {at: r.at}), ...(reason && {reason})}];
    }),
  );
}

/** The worker sent its plan: a file key holds a live state, or a settled one with a server start time. Today's worker does neither. */
export const hasPlan = (j: Pick<SyncJobView, 'progress'>): boolean => Object.entries(j.progress).some(([k, r]) => KEY.test(k) && (isLiveState(r.state) || Boolean(r.at)));

export type Group = 'reports' | 'orders';
/** done ✓ · warn (needs review) · bad ✗ · now (the worker is on it) · todo (pending) · stopped (left live when the job ended). */
export type ItemMark = 'done' | 'warn' | 'bad' | 'now' | 'todo' | 'stopped';
export interface ActivityItem {
  key: string;
  group: Group;
  /** The window or week, "Mon 4 Aug to Sun 10 Aug" or "Tue 9 Dec". */
  window: string;
  /** Reports: the file ("sales", "ads"); orders: the week again. */
  label: string;
  mark: ItemMark;
  reason: string | null;
}
export interface Activity {
  phases: Record<Group, {done: number; total: number}>;
  current: {key: string; group: Group; verb: 'Exporting' | 'Importing'; since: string} | null;
  /** The one line under the stepper while the job is live. */
  line: {text: string; tone: 'live' | 'warn' | 'muted'} | null;
  stalled: boolean;
  items: ActivityItem[];
  /** "Done · 9 report files and 7 of 8 order weeks loaded · …" for 30 minutes after a Done job. */
  end: string | null;
}

const FILE_LABEL: Record<string, string> = {sales_overview: 'sales', traffic: 'traffic', product_overview: 'product', ads: 'ads', sku_detail: 'SKU'};
const fileOrder = (t: string) => {
  const i = (WEEK_FILES as readonly string[]).indexOf(t);
  return i < 0 ? 99 : i;
};
const range = (from: string, to: string) => (from === to ? dayLabel(from) : `${dayLabel(from)} to ${dayLabel(to)}`);
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const isFinal = (s: string): s is FileState => (FILE_STATES as readonly string[]).includes(s);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const ENDED = new Set<JobStatus>(['done', 'failed', 'review', 'expired']);

interface Row {
  key: string;
  group: Group;
  from: string;
  to: string;
  type: string;
  r: ProgressView;
}

/** The activity of a job whose worker sends its plan, or null (today's worker: the strip stays exactly as it was). `live` = the job is current. */
export function activityModel(j: SyncJobView, now: Date, live: boolean): Activity | null {
  if (!hasPlan(j)) return null;
  const rows: Row[] = [];
  for (const [key, r] of Object.entries(j.progress)) {
    const m = KEY.exec(key);
    if (m) rows.push({key, group: m[3] === 'orders' ? 'orders' : 'reports', from: m[1], to: m[2], type: m[3], r});
  }
  // a stored orders piece the plan call did not list still counts
  for (const p of j.ordersPeriods ?? []) {
    const key = `${p.from}..${p.to}/orders`;
    if (!j.progress[key]) rows.push({key, group: 'orders', from: p.from, to: p.to, type: 'orders', r: {state: 'pending'}});
  }
  rows.sort((a, b) => (a.group === b.group ? a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || fileOrder(a.type) - fileOrder(b.type) : a.group === 'reports' ? -1 : 1));

  const running = live && !ENDED.has(j.status);
  const t = now.getTime();
  const items: ActivityItem[] = rows.map(({key, group, from, to, type, r}) => {
    const window = range(from, to);
    const label = group === 'orders' ? window : FILE_LABEL[type] ?? type;
    if (isFinal(r.state)) {
      const mark: ItemMark = r.state === 'failed' ? 'bad' : r.state === 'review' ? 'warn' : 'done';
      // a failed item shows only a phrase from the fixed list; anything else that got into the view is just "failed"
      const reason = r.state === 'failed' ? ((REASONS as readonly string[]).includes(r.reason ?? '') ? (r.reason as string) : 'failed') : FINAL_REASON[r.state];
      return {key, group, window, label, mark, reason};
    }
    if (!running) return {key, group, window, label, mark: 'stopped', reason: 'stopped'};
    if (r.state === 'pending') return {key, group, window, label, mark: 'todo', reason: null};
    return {key, group, window, label, mark: 'now', reason: `${r.state}${r.at ? ` · ${clock(t - Date.parse(r.at))}` : ''}`};
  });

  const phase = (g: Group) => ({done: rows.filter((x) => x.group === g && isFinal(x.r.state)).length, total: rows.filter((x) => x.group === g).length});
  const phases = {reports: phase('reports'), orders: phase('orders')};

  // the item the worker is on: the newest exporting / importing one
  const cur = running ? rows.filter((x) => x.r.state === 'exporting' || x.r.state === 'importing').sort((a, b) => (b.r.at ?? '').localeCompare(a.r.at ?? ''))[0] : undefined;
  const current = cur ? {key: cur.key, group: cur.group, verb: cur.r.state === 'importing' ? ('Importing' as const) : ('Exporting' as const), since: cur.r.at ?? ''} : null;
  const age = cur?.r.at ? t - Date.parse(cur.r.at) : 0;
  const stalled = Boolean(cur) && age > STALL_MS;
  const what = (x: Row) => (x.group === 'orders' ? 'orders' : `${FILE_LABEL[x.type] ?? x.type} report`);

  let line: Activity['line'] = null;
  if (running && j.status !== 'awaiting_verification') {
    if (cur && current) {
      const head = `${current.verb} ${what(cur)} · ${range(cur.from, cur.to)}`;
      line = stalled ? {text: `${head} · no update for ${clock(age)}`, tone: 'warn'} : {text: cur.r.at ? `${head} · ${clock(age)}` : head, tone: 'live'};
    } else {
      const next = rows.find((x) => x.r.state === 'pending');
      line = next ? {text: `Up next: ${what(next)} · ${range(next.from, next.to)}`, tone: 'muted'} : {text: 'Finishing up', tone: 'muted'};
    }
  }

  return {phases, current, line, stalled, items, end: endLine(j, rows, items, now)};
}

function endLine(j: SyncJobView, rows: Row[], items: ActivityItem[], now: Date): string | null {
  if (j.status !== 'done' || !j.finishedAt || now.getTime() - Date.parse(j.finishedAt) > END_MS) return null;
  const ok = (g: Group) => rows.filter((x) => x.group === g && (x.r.state === 'loaded' || x.r.state === 'unchanged')).length;
  const total = (g: Group) => rows.filter((x) => x.group === g).length;
  const parts: string[] = [];
  if (total('reports')) parts.push(ok('reports') === total('reports') ? plural(total('reports'), 'report file') : `${ok('reports')} of ${plural(total('reports'), 'report file')}`);
  if (total('orders')) parts.push(`${ok('orders')} of ${plural(total('orders'), 'order week')}`);
  const failed = items.filter((i) => i.group === 'orders' && i.mark === 'bad');
  const head = `Done · ${parts.join(' and ')} loaded`;
  if (!failed.length) return `${head}.`;
  return `${head} · ${failed.map((i) => `${i.window} orders: ${i.reason}`).join('; ')}, the next Sync retries ${failed.length === 1 ? 'it' : 'them'}.`;
}
