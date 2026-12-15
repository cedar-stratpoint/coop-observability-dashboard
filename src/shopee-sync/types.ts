// Shared shapes of the Shopee same-day sync: the ONE cloud worker's heartbeat, and jobs.
// Nothing here carries a Shopee password or code: an admin types it in the worker's own Chrome through the remote browser (see the plan, SYN-05).
export const JOB_STATUSES = ['queued', 'running', 'awaiting_verification', 'importing', 'done', 'failed', 'review', 'expired'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
/** In flight on a worker: counts toward the one-sync-at-a-time rule and needs a heartbeat. */
export const ACTIVE_STATUSES = ['running', 'awaiting_verification', 'importing'] as const satisfies readonly JobStatus[];
export const isActive = (s: JobStatus): boolean => (ACTIVE_STATUSES as readonly string[]).includes(s);

/** What the cloud worker's login checker last saw at Seller Centre. 'needs_password' and 'signed_out' both need an admin to sign in. */
export type LoginState = 'ready' | 'needs_password' | 'signed_out';
export const LOGIN_STATES: readonly LoginState[] = ['ready', 'needs_password', 'signed_out'];
/** What the worker says about itself in a poll: its Shopee login, and whether its remote browser is up. Both optional. */
export interface WorkerReport {
  login?: {state: LoginState; checkedAt: string};
  remoteReady?: boolean;
}

/** The cloud worker's one heartbeat row: written by every claim and progress call, read by the card and the wake decision. */
export interface Heartbeat {
  lastSeen: string | null;
  /** Last known Shopee login (null until the worker has reported one). Survives the server sleeping. */
  loginState: LoginState | null;
  loginCheckedAt: string | null;
  /** The worker's remote browser (noVNC) is up. */
  remoteReady: boolean;
}
/** What the worker reports for one day of a job. */
export type DayState = 'loaded' | 'review' | 'failed' | 'skipped';
/** What the worker reports for one file of one window (progress key `<from>..<to>/<type>`); `unchanged` = the import found nothing new in it. */
export type FileState = DayState | 'unchanged';
/** The FINAL file states: once a file key holds one, a live state never overwrites it. */
export const FILE_STATES: readonly FileState[] = ['loaded', 'unchanged', 'review', 'failed', 'skipped'];
/**
 * Transient file states (plan 2026-12-11, sync progress strip), on file keys only, never on day keys: `pending` = in the worker's plan, not
 * started; `exporting` / `importing` = the worker is on it now. The server stamps `at` when an item moves to exporting or importing.
 */
export const LIVE_FILE_STATES = ['pending', 'exporting', 'importing'] as const;
export type LiveFileState = (typeof LIVE_FILE_STATES)[number];
export const isLiveState = (s: string): s is LiveFileState => (LIVE_FILE_STATES as readonly string[]).includes(s);
export interface DayResult {
  state: FileState | LiveFileState;
  importId?: string;
  note?: string;
  /** Server time the item last moved to exporting or importing (kept when it settles). Never taken from the worker. */
  at?: string;
}
/** One progress entry as the browser gets it: the state, the server time, and a short phrase from a fixed list. Never the worker's note. */
export interface ProgressView {
  state: FileState | LiveFileState;
  at?: string;
  reason?: string;
}
export interface Job {
  id: string;
  requestedBy: string;
  days: string[];
  status: JobStatus;
  claimedAt: string | null;
  heartbeatAt: string | null;
  importIds: string[];
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  progress: Record<string, DayResult>;
  /** When the job last paused for a person to sign in to Shopee (null otherwise). Drives the 60-minute expiry. */
  awaitingSince: string | null;
  /** The My Orders pieces ({from, to}, ≤ 7 days, oldest first), fixed at the first claim (src/shopee-sync/orders-periods.ts). Null/absent = not computed. */
  ordersPeriods?: {from: string; to: string}[] | null;
}
