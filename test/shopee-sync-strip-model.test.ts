import {describe, expect, it} from 'vitest';
import {elapsedText, stripModel, stripPosition, stripSteps} from '../src/shopee-sync/strip-model';
import type {ShopeeSyncStatus, SyncJobView} from '../src/shopee-sync/status';
import {JOB_STATUSES} from '../src/shopee-sync/types';

const now = new Date('2026-12-08T06:00:00Z');
const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString();
const job = (o: Partial<SyncJobView> = {}): SyncJobView => ({id: 'j', requestedBy: 'a@x.com', mine: true, days: ['2026-12-07'], status: 'running', error: null, progress: {}, createdAt: ago(12), finishedAt: null, awaitingSince: null, ...o});
const status = (o: Partial<ShopeeSyncStatus> = {}): ShopeeSyncStatus => ({signedInAs: 'a@x.com', isAdmin: false, mock: false, worker: {state: 'online', lastSeen: ago(30)}, login: {state: 'ready', checkedAt: ago(600), ageSeconds: 600, stale: false}, workerOnline: true, remoteReady: false, remoteUrl: null, currentJob: null, lastJob: job({status: 'done', progress: {'2026-12-07': {state: 'loaded'}}, finishedAt: ago(3600)}), loadedThrough: '2026-12-07', missingDays: [], moreMissing: 0, canSync: {ok: true, days: 1, refresh: true}, ...o});

describe('elapsedText', () => {
  it('counts up against the usual 1–4 minutes, then drops the estimate', () => {
    expect(elapsedText(ago(12), now)).toBe('0:12 of 1–4 min');
    expect(elapsedText(ago(65), now)).toBe('1:05 of 1–4 min');
    expect(elapsedText(ago(303), now)).toBe('5:03');
    expect(elapsedText(ago(-3), now)).toBe('0:00 of 1–4 min');
  });
});

describe('stripPosition: every job status maps to one place on Requested → Exporting → Importing → Done', () => {
  const cases: [string, Partial<SyncJobView>, boolean, {at: number; state: string; sub: string | null}][] = [
    ['queued, worker asleep', {status: 'queued'}, false, {at: 0, state: 'now', sub: 'waking worker · 0:12 of 1–4 min'}],
    ['queued, worker online', {status: 'queued'}, true, {at: 0, state: 'now', sub: '0:12 of 1–4 min'}],
    ['running', {status: 'running'}, true, {at: 1, state: 'now', sub: '0:12 of 1–4 min'}],
    ['awaiting_verification', {status: 'awaiting_verification'}, true, {at: 1, state: 'wait', sub: 'needs sign-in'}],
    ['importing', {status: 'importing'}, true, {at: 2, state: 'now', sub: '0:12 of 1–4 min'}],
    ['review', {status: 'review'}, true, {at: 2, state: 'wait', sub: 'needs review'}],
    ['done', {status: 'done'}, true, {at: 4, state: 'done', sub: null}],
    ['failed before any day came back', {status: 'failed'}, true, {at: 1, state: 'bad', sub: 'failed'}],
    ['failed after a day came back', {status: 'failed', progress: {'2026-12-07': {state: 'failed'}}}, true, {at: 2, state: 'bad', sub: 'failed'}],
    ['expired, server did not wake', {status: 'expired', error: 'worker offline'}, false, {at: 0, state: 'bad', sub: 'did not wake'}],
    ['expired, nobody signed in', {status: 'expired', error: 'Nobody signed in to Shopee within 60 minutes'}, true, {at: 0, state: 'bad', sub: 'expired'}],
  ];
  it.each(cases)('%s', (_n, o, online, want) => {
    expect(stripPosition(job(o), online, now)).toEqual(want);
  });
  it('covers every JobStatus', () => {
    const covered = new Set(cases.map(([, o]) => o.status));
    expect([...JOB_STATUSES].filter((s) => !covered.has(s))).toEqual([]);
  });
  it('no job: nothing in focus', () => {
    expect(stripPosition(null, true, now)).toEqual({at: -1, state: 'todo', sub: null});
  });
});

describe('stripSteps', () => {
  it('marks steps before the focus done, the focus with its state and sub, the rest todo', () => {
    expect(stripSteps({at: 2, state: 'now', sub: '0:30 of 1–4 min'})).toEqual([
      {label: 'Requested', state: 'done', sub: null},
      {label: 'Exporting', state: 'done', sub: null},
      {label: 'Importing', state: 'now', sub: '0:30 of 1–4 min'},
      {label: 'Done', state: 'todo', sub: null},
    ]);
    expect(stripSteps({at: 4, state: 'done', sub: null}).every((s) => s.state === 'done')).toBe(true);
    expect(stripSteps({at: -1, state: 'todo', sub: null}).every((s) => s.state === 'todo')).toBe(true);
  });
});

describe('stripModel', () => {
  it('idle after a good run: quiet, last run, loaded through, Sync now', () => {
    const m = stripModel(status(), now);
    expect(m).toMatchObject({live: false, quiet: true, loaded: 'Loaded through Mon 7 Dec', lastRun: 'Last run 1 hour ago', behind: null, cancel: false, notice: null});
    expect(m.button).toEqual({label: 'Sync now', disabled: false, reason: null});
  });
  it('never run, nothing loaded', () => {
    expect(stripModel(status({lastJob: null, loadedThrough: null}), now)).toMatchObject({lastRun: 'Never run', loaded: 'No Shopee days loaded yet', quiet: true});
  });
  it('behind: says how many days are missing', () => {
    expect(stripModel(status({missingDays: ['2026-12-05', '2026-12-06'], moreMissing: 3}), now).behind).toBe('2 days+ missing');
    expect(stripModel(status({missingDays: ['2026-12-06']}), now).behind).toBe('1 day missing');
  });
  it('running: live, Syncing… disabled, Cancel offered to the requester', () => {
    const m = stripModel(status({currentJob: job({status: 'running'})}), now);
    expect(m).toMatchObject({live: true, quiet: false, cancel: true, button: {label: 'Syncing…', disabled: true}});
    expect(m.steps[1]).toEqual({label: 'Exporting', state: 'now', sub: '0:12 of 1–4 min'});
  });
  it("someone else's sync: no Cancel, says so", () => {
    const m = stripModel(status({currentJob: job({status: 'queued', mine: false})}), now);
    expect(m.cancel).toBe(false);
    expect(m.notice?.title).toBe('Another sync is running');
  });
  it('needs sign-in mid-sync: admin gets the remote browser, others are asked to fetch an admin', () => {
    const a = stripModel(status({isAdmin: true, currentJob: job({status: 'awaiting_verification'})}), now);
    expect(a.notice).toMatchObject({tone: 'warn', title: 'Shopee needs your sign-in', remote: true});
    expect(a.cancel).toBe(true);
    const u = stripModel(status({currentJob: job({status: 'awaiting_verification', mine: false})}), now);
    expect(u.notice).toMatchObject({title: 'Waiting for an admin', remote: false});
  });
  it('failed / expired: full colour, the message, and the main button becomes Retry', () => {
    const f = stripModel(status({lastJob: job({status: 'failed', error: 'Seller Centre timed out', finishedAt: ago(120)})}), now);
    expect(f).toMatchObject({quiet: false, live: false, button: {label: 'Retry'}, notice: {tone: 'crit', title: 'Sync failed'}});
    const e = stripModel(status({lastJob: job({status: 'expired', error: 'worker offline', finishedAt: ago(120)})}), now);
    expect(e.notice).toMatchObject({title: 'The server did not wake'});
    expect(e.steps[0]).toMatchObject({state: 'bad', sub: 'did not wake'});
  });
  it('review: the Confirm action stays', () => {
    const r = stripModel(status({lastJob: job({status: 'review', finishedAt: ago(60)})}), now);
    expect(r.notice).toMatchObject({title: 'Needs your review', actions: ['confirm']});
    expect(r.quiet).toBe(false);
  });
  it('idle with the login needing a password, the server offline, or no worker', () => {
    expect(stripModel(status({login: {state: 'needs_password', checkedAt: ago(60), ageSeconds: 60, stale: false}, isAdmin: true}), now).notice).toMatchObject({title: 'Shopee needs an admin to sign in', remote: true});
    expect(stripModel(status({workerOnline: false, worker: {state: 'offline', lastSeen: ago(7200)}}), now).notice).toMatchObject({tone: 'crit', title: 'The server did not wake'});
    expect(stripModel(status({worker: null, workerOnline: false}), now).notice).toMatchObject({title: 'Sync is not set up', body: 'Sync is not set up yet.'});
  });
  it('a disabled button carries the server reason', () => {
    expect(stripModel(status({canSync: {ok: false, reason: 'Please wait 4 more minute(s) after the last sync.'}}), now).button).toEqual({label: 'Sync now', disabled: true, reason: 'Please wait 4 more minute(s) after the last sync.'});
  });
});
