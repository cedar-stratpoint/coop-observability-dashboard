// What the Sales week sync strip shows (SALES-WEEK-01 W2, owner's v9 mock `.sync`): "Loaded through <day>" + "Last run <ago>", a 4-step
// stepper, and Sync now. A job whose worker sends its plan (plan 2026-12-11) gets Requested → Reports → Orders → Done with "n of N" under
// each phase, connectors that fill as items finish, an activity line and the item list (activity-model.ts); a job from today's worker
// keeps Requested → Exporting → Importing → Done. Pure functions of the status and a clock: the job states and their
// words come from card-model.ts (statusMeta, syncButton, serverLine, needsSignIn), so the strip and the card can never disagree.
import {agoText, dayLabel, needsSignIn, noWorkerText, serverLine, statusMeta, syncButton, type JobAction, type Tone} from './card-model';
import {activityModel, END_MS, type Activity, type ActivityItem} from './activity-model';
import type {ShopeeSyncStatus, SyncJobView} from './status';

export const STRIP_STEPS = ['Requested', 'Exporting', 'Importing', 'Done'] as const;
/** done ✓ · now (pulses) · wait (stopped on a person: sign-in, review) · bad (failed or expired here) · todo. */
export type StripStepState = 'done' | 'now' | 'wait' | 'bad' | 'todo';
export const PLAN_STEPS = ['Requested', 'Reports', 'Orders', 'Done'] as const;
export interface StripStep {
  label: (typeof STRIP_STEPS)[number] | (typeof PLAN_STEPS)[number];
  state: StripStepState;
  /** The small line under the step in focus (timer, "needs sign-in", "failed"); null on every other step. */
  sub: string | null;
}
/** Where one job sits on the 4 steps. `at` = the step in focus (0..3), 4 = all done, -1 = no job. */
export interface StripPosition {
  at: number;
  state: StripStepState;
  sub: string | null;
}

/**
 * The line joining step i to step i + 1, i.e. the work of step i. `fill` is a real fraction (a phase's finished items, with the
 * progressbar's numbers and words in `bar`); `indeterminate` = work under way whose size is not known (never a made-up percentage).
 */
export type StripLine = {kind: 'fill'; ratio: number; bar: {now: number; max: number; text: string} | null} | {kind: 'indeterminate'};

/** "0:12", "5:03": the job's clock. (The old "of 1–4 min" estimate is gone: an orders run takes 10 to 40 minutes, owner 2026-12-11.) */
export function elapsedText(fromIso: string, now: Date): string {
  const ms = Math.max(0, now.getTime() - Date.parse(fromIso));
  if (Number.isNaN(ms)) return '';
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The real job status → its place on the 4 steps. `workerOnline` false on a queued job means the server is being woken. */
export function stripPosition(j: SyncJobView | null, workerOnline: boolean, now: Date): StripPosition {
  if (!j) return {at: -1, state: 'todo', sub: null};
  const timer = elapsedText(j.createdAt, now);
  switch (j.status) {
    case 'queued':
      return {at: 0, state: 'now', sub: workerOnline ? timer : `waking worker · ${timer}`};
    case 'running':
      return {at: 1, state: 'now', sub: timer};
    case 'awaiting_verification':
      return {at: 1, state: 'wait', sub: 'needs sign-in'};
    case 'importing':
      return {at: 2, state: 'now', sub: timer};
    case 'review':
      return {at: 2, state: 'wait', sub: 'needs review'};
    case 'done':
      return {at: 4, state: 'done', sub: null};
    case 'failed':
      // a day already received means the export got through and the import stopped
      return {at: Object.keys(j.progress).length > 0 ? 2 : 1, state: 'bad', sub: 'failed'};
    case 'expired':
      return {at: 0, state: 'bad', sub: j.error === 'worker offline' ? 'did not wake' : 'expired'};
  }
}

export function stripSteps(p: StripPosition): StripStep[] {
  return STRIP_STEPS.map((label, i) => ({
    label,
    state: p.at === 4 || i < p.at ? 'done' : i === p.at ? p.state : 'todo',
    sub: i === p.at ? p.sub : null,
  }));
}

/** Today's worker: the line after the step in progress is indeterminate while the job is live; a reached step's line is full. */
function oldLines(steps: StripStep[], live: boolean): StripLine[] {
  return steps.slice(1).map((next, i): StripLine => {
    if (live && steps[i].state === 'now') return {kind: 'indeterminate'};
    return {kind: 'fill', ratio: next.state === 'done' || next.state === 'now' ? 1 : 0, bar: null};
  });
}

const PHASE_NOUN = {Reports: 'report files', Orders: 'order weeks'} as const;
const phaseOf = (label: string, a: Activity) => (label === 'Reports' ? a.phases.reports : label === 'Orders' ? a.phases.orders : null);

/** A plan job: Requested, then Reports and / or Orders (only the groups it has), then Done. The step in focus is the first unfinished phase. */
export function planSteps(j: SyncJobView, a: Activity): StripStep[] {
  const labels = PLAN_STEPS.filter((l) => l === 'Requested' || l === 'Done' || (phaseOf(l, a)?.total ?? 0) > 0);
  const first = labels.findIndex((l) => {
    const ph = phaseOf(l, a);
    return ph !== null && ph.done < ph.total;
  });
  const focus = j.status === 'done' ? labels.length : first >= 0 ? first : labels.length - 1;
  const at: Pick<StripStep, 'state' | 'sub'> =
    j.status === 'awaiting_verification' ? {state: 'wait', sub: 'needs sign-in'}
    : j.status === 'review' ? {state: 'wait', sub: 'needs review'}
    : j.status === 'failed' ? {state: 'bad', sub: 'failed'}
    : j.status === 'expired' ? {state: 'bad', sub: 'expired'}
    : {state: 'now', sub: null};
  return labels.map((label, i) => {
    const ph = phaseOf(label, a);
    const count = ph ? `${ph.done} of ${ph.total}` : null;
    if (i < focus) return {label, state: 'done', sub: count};
    if (i === focus) return {label, state: at.state, sub: at.sub ?? count};
    return {label, state: 'todo', sub: count};
  });
}

/** Line i is the work of step i: Requested is full once the worker has the job; a phase fills with its finished items (failed ones count). */
function planLines(steps: StripStep[], a: Activity): StripLine[] {
  return steps.slice(0, -1).map((s): StripLine => {
    const ph = phaseOf(s.label, a);
    if (!ph) return {kind: 'fill', ratio: 1, bar: null};
    const noun = PHASE_NOUN[s.label as keyof typeof PHASE_NOUN];
    return {kind: 'fill', ratio: ph.total ? ph.done / ph.total : 0, bar: {now: ph.done, max: ph.total, text: `${ph.done} of ${ph.total} ${noun}`}};
  });
}

/**
 * The part of line i that shows the moving pulse while the job works on it, as fractions of the line (owner 2026-12-11: "I imagined the
 * green on the line moving while syncing"). A plan phase in progress: the slice of the item being worked on, [done / total, (done + 1) /
 * total]. A line whose amount is not known yet: the whole line. Null when nothing is moving there (finished, not started, waiting on a
 * person, failed). Motion only: the progressbar's numbers stay those of the finished items.
 */
export type PulseSlice = {from: number; to: number} | null;

function pulseSlices(steps: StripStep[], lines: StripLine[], live: boolean): PulseSlice[] {
  return lines.map((l, i): PulseSlice => {
    if (!live) return null;
    if (l.kind === 'indeterminate') return {from: 0, to: 1};
    if (!l.bar || steps[i].state !== 'now' || l.bar.now >= l.bar.max) return null;
    return {from: l.bar.now / l.bar.max, to: (l.bar.now + 1) / l.bar.max};
  });
}

/** "2:41 PM" in Manila time, where the team works. */
export const clockTime = (iso: string): string => new Date(iso).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'});

/** The Sync items dialog's subtitle: the job's state and when it started (and finished): "Running · started 2:41 PM". */
export function itemsSubtitle(s: ShopeeSyncStatus): string {
  const job = s.currentJob ?? s.lastJob;
  if (!job) return '';
  const label = statusMeta(job, {isAdmin: s.isAdmin, workerOnline: s.workerOnline}).label;
  return `${label} · started ${clockTime(job.createdAt)}${job.finishedAt && !s.currentJob ? `, finished ${clockTime(job.finishedAt)}` : ''}`;
}

export interface StripNotice {
  tone: Tone;
  title: string;
  body: string;
  /** Buttons in the notice (Confirm and apply on a review). Cancel and Retry live by the main button. */
  actions: JobAction[];
  /** Admin: show the remote browser link (type the Shopee password in the worker's Chrome, never in Coop). */
  remote: boolean;
}

export interface StripModel {
  /** A sync is queued or in flight: the stepper is in full colour, the current step pulses, the timer runs. */
  live: boolean;
  /** The stepper is quiet (small muted dots, no sub-labels): nothing running and nothing to look at. */
  quiet: boolean;
  steps: StripStep[];
  /** steps.length − 1 connectors, line i joins step i and step i + 1. */
  lines: StripLine[];
  /** Parallel to lines: where each line shows its moving pulse, or null. */
  pulses: PulseSlice[];
  /** Plan jobs only: the one line under the stepper while it runs (warn tone once the item has had no update for 12 minutes). */
  activity: Activity['line'];
  /** Plan jobs only: every item, while the job runs and for 30 minutes after it ends; null otherwise. */
  items: ActivityItem[] | null;
  /** Plan jobs only: the end line for 30 minutes after a Done job. */
  end: string | null;
  loaded: string;
  lastRun: string;
  /** "3 days missing" when Shopee is behind, else null. */
  behind: string | null;
  button: {label: string; disabled: boolean; reason: string | null};
  /** Cancel by the main button while a job you may cancel is current. */
  cancel: boolean;
  notice: StripNotice | null;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function stripModel(s: ShopeeSyncStatus, now: Date): StripModel {
  const job = s.currentJob ?? s.lastJob;
  const meta = job ? statusMeta(job, {isAdmin: s.isAdmin, workerOnline: s.workerOnline}) : null;
  const live = Boolean(s.currentJob);
  const act = job ? activityModel(job, now, live) : null;
  const pos = stripPosition(job, s.workerOnline, now);
  const steps = act && job ? planSteps(job, act) : stripSteps(pos);
  const recent = Boolean(job && (live || (job.finishedAt && now.getTime() - Date.parse(job.finishedAt) <= END_MS)));
  const attention = !live && Boolean(s.lastJob && ['failed', 'expired', 'review'].includes(s.lastJob.status));
  const gate = syncButton(s);
  const retry = !live && (s.lastJob?.status === 'failed' || s.lastJob?.status === 'expired');
  const ran = s.lastJob ? s.lastJob.finishedAt ?? s.lastJob.createdAt : null;

  const lines = act ? planLines(steps, act) : oldLines(steps, live);
  const working = live && s.currentJob?.status !== 'awaiting_verification' && s.currentJob?.status !== 'review';

  return {
    live,
    quiet: !live && !attention,
    steps,
    lines,
    pulses: pulseSlices(steps, lines, working),
    activity: act && live ? act.line : null,
    items: act && recent ? act.items : null,
    end: act ? act.end : null,
    loaded: s.loadedThrough ? `Loaded through ${dayLabel(s.loadedThrough)}` : 'No Shopee days loaded yet',
    lastRun: ran ? `Last run ${agoText(ran, now)}` : 'Never run',
    behind: s.missingDays.length ? `${plural(s.missingDays.length, 'day')}${s.moreMissing > 0 ? '+' : ''} missing` : null,
    button: live ? {label: 'Syncing…', disabled: true, reason: null} : {label: retry ? 'Retry' : 'Sync now', disabled: gate.disabled, reason: gate.reason},
    cancel: live && Boolean(meta?.actions.includes('cancel')),
    notice: noticeFor(s, now, job, meta),
  };
}

/** One message under the strip, the most important first. Every state the old card spelled out still has its words here. */
function noticeFor(s: ShopeeSyncStatus, now: Date, job: SyncJobView | null, meta: ReturnType<typeof statusMeta> | null): StripNotice | null {
  const signIn = s.isAdmin && needsSignIn(s) && !s.currentJob;
  if (job && meta && ['awaiting_verification', 'failed', 'expired', 'review'].includes(job.status)) {
    return {tone: meta.tone, title: meta.title, body: meta.body, actions: meta.actions.filter((a) => a === 'confirm'), remote: s.isAdmin && (job.status === 'awaiting_verification' || signIn)};
  }
  if (s.currentJob && !s.currentJob.mine) return {tone: 'neutral', title: 'Another sync is running', body: 'Yours can start after it.', actions: [], remote: false};
  const server = serverLine(s, now);
  if (server?.kind === 'offline') return {tone: 'crit', title: 'The server did not wake', body: server.text, actions: [], remote: false};
  if (!s.worker) return {tone: 'neutral', title: 'Sync is not set up', body: noWorkerText(s), actions: [], remote: false};
  if (needsSignIn(s) && !s.currentJob) {
    return {
      tone: 'warn',
      title: 'Shopee needs an admin to sign in',
      body: s.isAdmin ? 'Sync is switched off for everyone until an admin signs in to Shopee. The weekly import is unaffected.' : 'Sync is switched off until an admin signs in to Shopee. Please ask an admin. The weekly import is unaffected.',
      actions: [],
      remote: signIn,
    };
  }
  return null;
}

/** The login and server lines the old card showed in full, kept behind the ⓘ on "Last run". */
export function detailText(s: ShopeeSyncStatus, now: Date): string {
  const server = serverLine(s, now);
  if (!server) return noWorkerText(s);
  const login = s.login.state === 'ready' ? `Shopee login: signed in, checked ${agoText(s.login.checkedAt, now)}.` : s.login.state === 'needs_password' ? `Shopee login: needs the password, checked ${agoText(s.login.checkedAt, now)}.` : s.login.state === 'signed_out' ? `Shopee login: signed out, checked ${agoText(s.login.checkedAt, now)}.` : s.login.stale ? `Shopee login: last check was ${agoText(s.login.checkedAt, now)}.` : 'Shopee login: no check has run yet.';
  return `${login} ${server.text}`;
}
