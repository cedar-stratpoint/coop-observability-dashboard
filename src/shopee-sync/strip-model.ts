// What the Sales week sync strip shows (SALES-WEEK-01 W2, owner's v9 mock `.sync`): "Loaded through <day>" + "Last run <ago>", a 4-step
// stepper Requested → Exporting → Importing → Done, and Sync now. Pure functions of the status and a clock: the job states and their
// words come from card-model.ts (statusMeta, syncButton, serverLine, needsSignIn), so the strip and the card can never disagree.
import {agoText, dayLabel, needsSignIn, noWorkerText, serverLine, statusMeta, syncButton, type JobAction, type Tone} from './card-model';
import type {ShopeeSyncStatus, SyncJobView} from './status';

export const STRIP_STEPS = ['Requested', 'Exporting', 'Importing', 'Done'] as const;
/** done ✓ · now (pulses) · wait (stopped on a person: sign-in, review) · bad (failed or expired here) · todo. */
export type StripStepState = 'done' | 'now' | 'wait' | 'bad' | 'todo';
export interface StripStep {
  label: (typeof STRIP_STEPS)[number];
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

/** Shopee exports usually take 1 to 4 minutes once the worker is up. */
const ESTIMATE = '1–4 min';
const ESTIMATE_MS = 4 * 60_000;

/** "0:12 of 1–4 min" while within the usual time, then just "5:03". */
export function elapsedText(fromIso: string, now: Date): string {
  const ms = Math.max(0, now.getTime() - Date.parse(fromIso));
  if (Number.isNaN(ms)) return '';
  const s = Math.floor(ms / 1000);
  const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return ms <= ESTIMATE_MS ? `${clock} of ${ESTIMATE}` : clock;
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
  const pos = stripPosition(job, s.workerOnline, now);
  const live = Boolean(s.currentJob);
  const attention = !live && Boolean(s.lastJob && ['failed', 'expired', 'review'].includes(s.lastJob.status));
  const gate = syncButton(s);
  const retry = !live && (s.lastJob?.status === 'failed' || s.lastJob?.status === 'expired');
  const ran = s.lastJob ? s.lastJob.finishedAt ?? s.lastJob.createdAt : null;

  return {
    live,
    quiet: !live && !attention,
    steps: stripSteps(pos),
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
