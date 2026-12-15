import {describe, expect, it} from 'vitest';
import {elapsedText, stripModel, stripPosition, stripSteps} from '../src/shopee-sync/strip-model';
import type {ShopeeSyncStatus, SyncJobView} from '../src/shopee-sync/status';
import {JOB_STATUSES} from '../src/shopee-sync/types';

const now = new Date('2026-12-08T06:00:00Z');
const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString();
const job = (o: Partial<SyncJobView> = {}): SyncJobView => ({id: 'j', requestedBy: 'a@x.com', mine: true, days: ['2026-12-07'], status: 'running', error: null, progress: {}, createdAt: ago(12), finishedAt: null, awaitingSince: null, ...o});
const status = (o: Partial<ShopeeSyncStatus> = {}): ShopeeSyncStatus => ({signedInAs: 'a@x.com', isAdmin: false, mock: false, worker: {state: 'online', lastSeen: ago(30)}, login: {state: 'ready', checkedAt: ago(600), ageSeconds: 600, stale: false}, workerOnline: true, remoteReady: false, remoteUrl: null, currentJob: null, lastJob: job({status: 'done', progress: {'2026-12-07': {state: 'loaded'}}, finishedAt: ago(3600)}), loadedThrough: '2026-12-07', missingDays: [], moreMissing: 0, canSync: {ok: true, days: 1, refresh: true}, ...o});

describe('elapsedText', () => {
  it('counts up m:ss (the 1 to 4 minute estimate is gone, owner 2026-12-11)', () => {
    expect(elapsedText(ago(12), now)).toBe('0:12');
    expect(elapsedText(ago(65), now)).toBe('1:05');
    expect(elapsedText(ago(303), now)).toBe('5:03');
    expect(elapsedText(ago(-3), now)).toBe('0:00');
  });
});

describe('stripPosition: every job status maps to one place on Requested → Exporting → Importing → Done', () => {
  const cases: [string, Partial<SyncJobView>, boolean, {at: number; state: string; sub: string | null}][] = [
    ['queued, worker asleep', {status: 'queued'}, false, {at: 0, state: 'now', sub: 'waking worker · 0:12'}],
    ['queued, worker online', {status: 'queued'}, true, {at: 0, state: 'now', sub: '0:12'}],
    ['running', {status: 'running'}, true, {at: 1, state: 'now', sub: '0:12'}],
    ['awaiting_verification', {status: 'awaiting_verification'}, true, {at: 1, state: 'wait', sub: 'needs sign-in'}],
    ['importing', {status: 'importing'}, true, {at: 2, state: 'now', sub: '0:12'}],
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
    expect(stripSteps({at: 2, state: 'now', sub: '0:30'})).toEqual([
      {label: 'Requested', state: 'done', sub: null},
      {label: 'Exporting', state: 'done', sub: null},
      {label: 'Importing', state: 'now', sub: '0:30'},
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
    expect(m.steps[1]).toEqual({label: 'Exporting', state: 'now', sub: '0:12'});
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

describe('plan jobs (worker sends pending / exporting / importing): Requested → Reports → Orders → Done', () => {
  const R = ['2025-08-04..2025-08-10/sales_overview', '2025-08-04..2025-08-10/ads', '2026-12-07..2026-12-07/sales_overview'];
  const O = ['2025-07-28..2025-08-03', '2025-08-04..2025-08-10', '2025-08-11..2025-08-17', '2025-08-18..2025-08-24', '2025-08-25..2025-08-31', '2025-09-01..2025-09-07', '2025-09-08..2025-09-14', '2025-09-15..2025-09-21'].map((p) => `${p}/orders`);
  const pend = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, {state: 'pending' as const}]));
  const settled = (keys: string[], state: 'loaded' | 'failed' = 'loaded') => Object.fromEntries(keys.map((k) => [k, {state, at: ago(300)}]));
  const run = (progress: SyncJobView['progress'], o: Partial<SyncJobView> = {}) => stripModel(status({currentJob: job({status: 'running', progress, ...o})}), now);

  it('AC 1: Reports is the step in progress with "n of N" for the files the worker was sent', () => {
    const m = run({...pend([...R, ...O]), [R[0]]: {state: 'loaded', at: ago(60)}, [R[1]]: {state: 'exporting', at: ago(20)}});
    expect(m.steps.map((s) => [s.label, s.state, s.sub])).toEqual([['Requested', 'done', null], ['Reports', 'now', '1 of 3'], ['Orders', 'todo', '0 of 8'], ['Done', 'todo', null]]);
    expect(m.activity).toEqual({text: 'Exporting ads report · Mon 4 Aug to Sun 10 Aug · 0:20', tone: 'live'});
  });
  it('AC 2: the last report file final moves the stepper to Orders with no status change; Reports shows ✓', () => {
    const m = run({...pend(O), ...settled(R)});
    expect(m.steps.map((s) => s.state)).toEqual(['done', 'done', 'now', 'todo']);
    expect(m.steps[1].sub).toBe('3 of 3');
  });
  it('AC 12: 3 of 8 order weeks finished (one failed) fills the Orders connector 3/8 with progressbar numbers and words', () => {
    const m = run({...settled(R), ...pend(O), ...settled(O.slice(0, 2)), ...settled([O[2]], 'failed'), [O[3]]: {state: 'exporting', at: ago(102)}});
    expect(m.steps[2]).toEqual({label: 'Orders', state: 'now', sub: '3 of 8'});
    expect(m.lines).toEqual([
      {kind: 'fill', ratio: 1, bar: null},
      {kind: 'fill', ratio: 1, bar: {now: 3, max: 3, text: '3 of 3 report files'}},
      {kind: 'fill', ratio: 3 / 8, bar: {now: 3, max: 8, text: '3 of 8 order weeks'}},
    ]);
    expect(m.items?.filter((i) => i.mark === 'bad')).toHaveLength(1);
    expect(m.activity?.text).toBe('Exporting orders · Mon 18 Aug to Sun 24 Aug · 1:42');
  });
  it('AC 6: no orders pieces → Requested → Reports → Done; orders only → Requested → Orders → Done', () => {
    expect(run(pend(R)).steps.map((s) => s.label)).toEqual(['Requested', 'Reports', 'Done']);
    expect(run(pend(O)).steps.map((s) => s.label)).toEqual(['Requested', 'Orders', 'Done']);
    expect(run(pend(O)).lines).toHaveLength(2);
  });
  it('sign-in, review and failure stop on the step in focus', () => {
    expect(run(pend(R), {status: 'awaiting_verification'}).steps[1]).toEqual({label: 'Reports', state: 'wait', sub: 'needs sign-in'});
    const f = stripModel(status({lastJob: job({status: 'failed', finishedAt: ago(60), error: 'x', progress: {...settled(R), ...pend(O)}})}), now);
    expect(f.steps.map((s) => s.state)).toEqual(['done', 'done', 'bad', 'todo']);
    expect(f.items?.filter((i) => i.mark === 'stopped')).toHaveLength(8);
    expect(f.end).toBeNull();
  });
  it('AC 5: Done shows all steps done and the end line for 30 minutes; items stay openable that long', () => {
    const d = stripModel(status({lastJob: job({status: 'done', finishedAt: ago(120), progress: {...settled(R), ...settled(O)}})}), now);
    expect(d.steps.every((s) => s.state === 'done')).toBe(true);
    expect(d.end).toBe('Done · 3 report files and 8 of 8 order weeks loaded.');
    expect(d.items).toHaveLength(11);
    expect(d.activity).toBeNull();
    const later = stripModel(status({lastJob: job({status: 'done', finishedAt: ago(31 * 60), progress: {...settled(R), ...settled(O)}})}), now);
    expect([later.end, later.items]).toEqual([null, null]);
  });
});

describe('Negative (compat): a job from today\'s worker renders as before', () => {
  it('same steps and subs; the line after the step in progress is indeterminate, never a made-up fill', () => {
    const progress = {'2026-12-07': {state: 'loaded' as const}, '2026-12-07..2026-12-07/sales_overview': {state: 'loaded' as const}};
    const m = stripModel(status({currentJob: job({status: 'running', progress})}), now);
    expect(m.steps.map((s) => s.label)).toEqual(['Requested', 'Exporting', 'Importing', 'Done']);
    expect(m.steps[1]).toEqual({label: 'Exporting', state: 'now', sub: '0:12'});
    expect(m.lines).toEqual([{kind: 'fill', ratio: 1, bar: null}, {kind: 'indeterminate'}, {kind: 'fill', ratio: 0, bar: null}]);
    expect([m.activity, m.items, m.end]).toEqual([null, null, null]);
  });
  it('queued: the line after Requested is indeterminate (waking the worker)', () => {
    expect(stripModel(status({currentJob: job({status: 'queued'})}), now).lines[0]).toEqual({kind: 'indeterminate'});
  });
  it('idle after an old Done job: plain full lines, no activity', () => {
    const m = stripModel(status(), now);
    expect(m.lines.every((l) => l.kind === 'fill' && l.ratio === 1)).toBe(true);
    expect(m.items).toBeNull();
  });
});
