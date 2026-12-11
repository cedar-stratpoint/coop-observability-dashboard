// The HTTP face of the sync for the WORKER: claim (a poll) and progress, plus the wake check. Plain Request -> Response handlers like
// src/shopee-import/api.ts; the files in app/api/shopee/sync/ are thin wrappers. There is ONE worker (the cloud box) and one shared secret:
// SHOPEE_SYNC_WORKER_TOKEN, sent as `Authorization: Bearer`. No field anywhere carries a Shopee password or code: unknown request fields are dropped, never stored.
import {createHash, timingSafeEqual} from 'node:crypto';
import type {SyncStore} from './store';
import {isOnline} from './rules';
import type {ReportPeriod} from '../shopee-import/pipeline';
import {remainingReports, wireWindows} from './missing-reports';
import {remainingDays, stillMissingMessage, sweepJobs} from './service';
import {issuedWindows, MAX_FILES_PER_WINDOW} from './windows';
import {isOrdersPiece, ordersPeriodsFor, type OrdersPeriod} from './orders-periods';
import {isActive, isLiveState, LOGIN_STATES, FILE_STATES, type DayResult, type DayState, type FileState, type Job, type JobStatus, type LoginState, type WorkerReport} from './types';

export interface SyncApiDeps {
  store: SyncStore;
  now: () => Date;
  /** SHOPEE_SYNC_WORKER_TOKEN (env only), the worker's shared secret. Null or unset: claim and progress answer 503 (fail closed). */
  workerToken?: string | null;
  /** SHOPEE_SYNC_WAKE_TOKEN (env only), for the wake route. Null or unset: the route answers 401 to everyone. */
  wakeToken?: string | null;
  /** Days that have figures in the archive (the same list the import coverage uses): a worker's `done` is checked against it, so Done means no closed day is missing. */
  loadLoadedDays: () => Promise<string[]>;
  /** Period of every accepted Ads / SKU / Traffic / Product file: a claim hands the worker only the weekly reports still missing, and `done` is checked against it. */
  loadReportPeriods: () => Promise<ReportPeriod[]>;
  /** Days covered by accepted My Orders imports (weeks with a gap are asked for again). Absent: the claim carries no orders pieces (orders off). */
  ordersCoveredDays?: () => Promise<Set<string>>;
}

const reply = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const readBody = async (req: Request): Promise<Record<string, unknown>> => {
  try {
    const v = await req.json();
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
export const bearerOf = (req: Request): string | null => /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1].trim() || null;

const sha = (v: string): Buffer => createHash('sha256').update(v).digest();
/** Constant-time: both sides are hashed to 32 bytes first, so length leaks nothing. An empty or missing secret never matches. */
export const secretMatches = (given: string | null, expected: string | null | undefined): boolean => Boolean(given && expected) && timingSafeEqual(sha(given as string), sha(expected as string));
const bearerMatches = (req: Request, secret: string | null | undefined): boolean => secretMatches(bearerOf(req), secret);

const denied = (): Response => reply({error: 'Unauthorized.'}, 401);
/** The worker routes' gate: null when the bearer is the shared worker secret; otherwise the 503 (secret not configured) or 401 (wrong) to send. */
const workerGate = (req: Request, d: SyncApiDeps): Response | null => (!d.workerToken ? reply({error: 'The sync worker secret (SHOPEE_SYNC_WORKER_TOKEN) is not configured on this deployment.'}, 503) : bearerMatches(req, d.workerToken) ? null : denied());

const asLogin = (v: unknown): LoginState | null => (typeof v === 'string' && (LOGIN_STATES as readonly string[]).includes(v) ? (v as LoginState) : null);
const FUTURE_SLACK_MS = 5 * 60_000;
/** What a worker said about itself in a poll: only the known fields, each validated; anything else (and any Shopee secret) is dropped, never stored. */
export function readReport(b: Record<string, unknown>, now: Date): WorkerReport {
  const out: WorkerReport = {};
  const login = b.login && typeof b.login === 'object' && !Array.isArray(b.login) ? (b.login as Record<string, unknown>) : null;
  const state = login ? asLogin(login.state) : null;
  if (state) {
    const t = typeof login!.checkedAt === 'string' ? Date.parse(login!.checkedAt) : NaN;
    // an unreadable or future time (a clock that is off) is taken as "just now" rather than trusted
    out.login = {state, checkedAt: (Number.isNaN(t) || t > now.getTime() + FUTURE_SLACK_MS ? now : new Date(t)).toISOString()};
  }
  const remote = b.remote && typeof b.remote === 'object' && !Array.isArray(b.remote) ? (b.remote as Record<string, unknown>) : null;
  if (remote && typeof remote.ready === 'boolean') out.remoteReady = remote.ready;
  return out;
}
/** `windows` are derived from the days as of creation (stable for the job's life, and always accepted by the import routes); `days` stays for older workers. */
/** `orders` (My Orders pieces, plan 2026-12-10) only when the job has some: a worker without orders support ignores the field. */
const toWire = (j: Job, loaded: readonly string[], periods: readonly ReportPeriod[]) => ({
  id: j.id, days: j.days, windows: wireWindows(issuedWindows(j.days, j.createdAt, new Date(j.createdAt)), loaded, periods), status: j.status,
  ...(j.ordersPeriods?.length ? {orders: j.ordersPeriods} : {}),
});

/** The job's My Orders pieces, computed and stored at its FIRST claim (never recomputed). A failure leaves the job without orders, never fails the claim. */
async function withOrdersPeriods(job: Job, loaded: readonly string[], d: SyncApiDeps): Promise<Job> {
  if (!d.ordersCoveredDays || job.ordersPeriods != null) return job;
  try {
    const pieces: OrdersPeriod[] = ordersPeriodsFor(job, {coveredDays: await d.ordersCoveredDays(), earliestShopeeDay: [...loaded].sort()[0] ?? null});
    return (await d.store.transitionJob(job.id, [job.status], {ordersPeriods: pieces})) ?? job;
  } catch {
    return job;
  }
}

export async function handleClaim(req: Request, d: SyncApiDeps): Promise<Response> {
  const gate = workerGate(req, d);
  if (gate) return gate;
  const now = d.now();
  const hb = await d.store.touchHeartbeat(readReport(await readBody(req), now), now);
  const jobs = await sweepJobs(d.store, now);
  const active = jobs.find((j) => isActive(j.status)); // one worker, one sync at a time: an active job is the worker's own
  if (active) {
    await d.store.transitionJob(active.id, [active.status], {heartbeatAt: now.toISOString()}); // a poll is also a heartbeat
    return reply({job: null, activeJobId: active.id});
  }
  if (hb.loginState !== 'ready') return reply({job: null});
  const pick = jobs.filter((j) => j.status === 'queued').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const claimed = pick ? await d.store.claimJob(pick.id, now) : null;
  if (!claimed) return reply({job: null});
  const loaded = await d.loadLoadedDays();
  return reply({job: toWire(await withOrdersPeriods(claimed, loaded, d), loaded, await d.loadReportPeriods())});
}

// Where each status may be reached from. done, failed and review end the job.
const FROM: Record<string, readonly JobStatus[]> = {
  running: ['running', 'awaiting_verification', 'importing'],
  awaiting_verification: ['running', 'awaiting_verification'],
  importing: ['running', 'importing'],
  done: ['running', 'importing'],
  review: ['running', 'importing'],
  failed: ['running', 'awaiting_verification', 'importing'],
};
const ENDS = new Set<string>(['done', 'review', 'failed']);
const DAY_STATES: readonly DayState[] = ['loaded', 'review', 'failed', 'skipped'];
const FILE_KEY = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\/([a-z_]+)$/;
const clip = (v: unknown, n: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);
const ID = /^[A-Za-z0-9-]{1,64}$/;

export async function handleProgress(req: Request, d: SyncApiDeps): Promise<Response> {
  const gate = workerGate(req, d);
  if (gate) return gate;
  const b = await readBody(req);
  const job = typeof b.jobId === 'string' ? await d.store.getJob(b.jobId) : null;
  if (!job) return reply({error: 'No such job.'}, 404);
  if (!isActive(job.status)) return reply({error: `The job is ${job.status}.`, stop: true, status: job.status, reason: job.error}, 409);

  const status = b.status === undefined ? undefined : typeof b.status === 'string' && FROM[b.status] ? (b.status as JobStatus) : null;
  if (status === null) return reply({error: 'Unknown status.'}, 400);
  const progress: Record<string, DayResult> = {...job.progress};
  const importIds = new Set(job.importIds);
  if (b.days !== undefined) {
    if (!b.days || typeof b.days !== 'object' || Array.isArray(b.days)) return reply({error: 'days must be an object keyed by day.'}, 400);
    for (const [day, raw] of Object.entries(b.days as Record<string, unknown>)) {
      const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      if (!job.days.includes(day)) return reply({error: `${day} is not part of this job.`}, 400);
      if (typeof r.state !== 'string' || !DAY_STATES.includes(r.state as DayState)) return reply({error: `Unknown state for ${day}.`}, 400);
      const importId = typeof r.importId === 'string' && ID.test(r.importId) ? r.importId : undefined;
      progress[day] = {state: r.state as DayState, ...(importId && {importId}), ...(clip(r.note, 200) && {note: clip(r.note, 200)})};
      if (importId) importIds.add(importId);
    }
  }
  if (b.files !== undefined) {
    // Per-file results, keyed "<from>..<to>/<type>", kept in the same progress object (no schema change): the window must be one issued for this job and the type one it carries.
    if (!b.files || typeof b.files !== 'object' || Array.isArray(b.files)) return reply({error: 'files must be an object keyed "<from>..<to>/<type>".'}, 400);
    const windows = issuedWindows(job.days, job.createdAt, d.now());
    for (const [key, raw] of Object.entries(b.files as Record<string, unknown>)) {
      const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const m = FILE_KEY.exec(key);
      // My Orders pieces report as "<from>..<to>/orders" (never `days`): accepted for exactly a stored piece of this job.
      const issued = m && (m[3] === 'orders' ? isOrdersPiece(m[1], m[2], job.ordersPeriods) : windows.some((w) => w.from === m[1] && w.to === m[2] && (w.files as readonly string[]).includes(m[3])));
      if (!issued) return reply({error: `${key} is not a file of a window issued for this job.`}, 400);
      if (typeof r.state !== 'string' || !((FILE_STATES as readonly string[]).includes(r.state) || isLiveState(r.state))) return reply({error: `Unknown state for ${key}.`}, 400);
      const was = progress[key];
      if (isLiveState(r.state)) {
        // A live state carries only the state and a SERVER time. Final wins: a late or replayed start never un-finishes an item, `pending`
        // never resets a started one, and a repeated start keeps its first time.
        if (was && !isLiveState(was.state)) continue;
        if (r.state === 'pending') {
          if (!was) progress[key] = {state: 'pending'};
          continue;
        }
        progress[key] = {state: r.state, at: was?.state === r.state && was.at ? was.at : d.now().toISOString()};
        continue;
      }
      const importId = typeof r.importId === 'string' && ID.test(r.importId) ? r.importId : undefined;
      const note = clip(r.note, 200) ?? clip(r.reason, 200); // `reason` is accepted as the note (stored, never shown: the strip maps it)
      // a settled item keeps the time it started (the strip reads it as "this worker sends its plan")
      progress[key] = {state: r.state as FileState, ...(importId && {importId}), ...(note && {note}), ...(was?.at && {at: was.at})};
      if (importId) importIds.add(importId);
    }
    if (importIds.size > issuedWindows(job.days, job.createdAt, d.now()).length * MAX_FILES_PER_WINDOW + (job.ordersPeriods?.length ?? 0)) return reply({error: 'Too many imports for the windows of this job.'}, 400);
  }
  const nowDate = d.now();
  const now = nowDate.toISOString();
  let end: {status: JobStatus; error?: string} | null = status ? {status} : null;
  if (status === 'done') {
    // Done means no closed day of the job is missing. Recompute from the archive; the days that now exist are marked loaded either way.
    const loaded = await d.loadLoadedDays();
    const have = new Set(loaded);
    for (const day of job.days) if (have.has(day) && progress[day]?.state !== 'loaded') progress[day] = {...progress[day], state: 'loaded'};
    const still = remainingDays(job, loaded, nowDate);
    const stillReports = remainingReports(job.days, loaded, await d.loadReportPeriods(), nowDate);
    if (still.length > 0 || stillReports.length > 0) end = {status: 'failed', error: stillMissingMessage(still, progress, stillReports)};
  }
  const ending = end !== null && ENDS.has(end.status);
  const updated = await d.store.transitionJob(job.id, end ? FROM[end.status] : [job.status], {
    ...(end && {status: end.status}),
    heartbeatAt: now,
    progress,
    importIds: [...importIds],
    ...(end?.status === 'failed' && {error: end.error ?? clip(b.error, 300) ?? 'worker reported a failure'}),
    // A Done job keeps the worker's note (contract item 5: "orders: failed <from>..<to>"); the card shows it. Done still means no day is missing.
    ...(end?.status === 'done' && clip(b.error, 300) && {error: clip(b.error, 300)}),
    ...(ending && {finishedAt: now}),
    ...(end?.status === 'awaiting_verification' && job.status !== 'awaiting_verification' && {awaitingSince: now}),
  });
  if (!updated) return reply({error: 'The job changed while reporting. Poll again.', stop: true}, 409);
  await d.store.touchHeartbeat(readReport(b, d.now()), d.now()); // every progress call is a heartbeat too
  return reply({ok: true, job: {id: updated.id, status: updated.status}});
}

/**
 * The Lambda's question, "is there a job and nobody awake to take it?". Bearer SHOPEE_SYNC_WAKE_TOKEN, env only, compared as sha256 in constant
 * time; 401 for anything else (including no token configured). The answer carries no email and no person: just a boolean and the job id.
 */
export async function handleWake(req: Request, d: SyncApiDeps): Promise<Response> {
  if (!bearerMatches(req, d.wakeToken)) return denied();
  const now = d.now();
  const [jobs, hb] = await Promise.all([sweepJobs(d.store, now), d.store.getHeartbeat()]);
  const queued = jobs.filter((j) => j.status === 'queued').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const online = isOnline(hb?.lastSeen ?? null, now);
  return queued && !online ? reply({wake: true, jobId: queued.id}) : reply({wake: false});
}
