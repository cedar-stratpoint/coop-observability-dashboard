// The My Orders part of the worker contract (plan knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md, contract items 1, 2, 4, 5):
// pieces fixed at the first claim, the `orders` wire field, the import gate, the import cap, progress keys and the Done note.
import {beforeEach, describe, expect, it} from 'vitest';
import {handleClaim, handleProgress, type SyncApiDeps} from '../src/shopee-sync/api';
import {ordersFailedNote, statusMeta} from '../src/shopee-sync/card-model';
import {daysBetween, MAX_PIECE_DAYS, ordersPeriodsFor, splitPeriods} from '../src/shopee-sync/orders-periods';
import {requestSync, type SyncDeps} from '../src/shopee-sync/service';
import {workerAuthFor} from '../src/shopee-sync/worker-auth';
import {handleApply, handlePlan} from '../src/shopee-import/api';
import type {SyncJobView} from '../src/shopee-sync/status';
import {activityModel, progressView} from '../src/shopee-sync/activity-model';
import type {Job} from '../src/shopee-sync/types';
import {FakeSyncStore} from './support/shopee-sync-fake-store';
import {FakeStore} from './support/shopee-fake-store';
import {exactReports} from './support/shopee-sync-reports';
import {ordersFile} from './support/shopee-orders-fixture';

describe('ordersPeriodsFor (contract item 2)', () => {
  const job = (createdAt: string, days: string[]) => ({createdAt, days});
  const DEC10 = '2026-12-10T03:00:00Z'; // to = 2026-12-09
  const all = new Set(daysBetween('2026-01-01', '2026-12-09'));
  const without = (...gone: string[]) => new Set([...all].filter((d) => !gone.includes(d)));
  it('splits into week pieces, oldest first', () => {
    expect(MAX_PIECE_DAYS).toBe(7);
    expect(splitPeriods('2026-11-01', '2026-11-16')).toEqual([{from: '2026-11-01', to: '2026-11-07'}, {from: '2026-11-08', to: '2026-11-14'}, {from: '2026-11-15', to: '2026-11-16'}]);
    expect(splitPeriods('2026-12-01', '2026-12-01')).toEqual([{from: '2026-12-01', to: '2026-12-01'}]);
  });
  it('to = the day before createdAt in Manila (00:30 PH on Dec 10 is still Dec 10 there)', () => {
    const p = ordersPeriodsFor(job('2026-12-09T16:30:00Z', ['2026-12-09']), {coveredDays: all, earliestShopeeDay: '2026-11-26'});
    expect(p).toEqual([{from: '2026-11-26', to: '2026-12-02'}, {from: '2026-12-03', to: '2026-12-09'}]);
  });
  it('empty coverage: every week from the floor', () => {
    expect(ordersPeriodsFor(job(DEC10, ['2026-12-09']), {coveredDays: new Set(), earliestShopeeDay: '2026-11-01'})).toEqual([
      {from: '2026-11-01', to: '2026-11-07'}, {from: '2026-11-08', to: '2026-11-14'}, {from: '2026-11-15', to: '2026-11-21'},
      {from: '2026-11-22', to: '2026-11-28'}, {from: '2026-11-29', to: '2026-12-05'}, {from: '2026-12-06', to: '2026-12-09'},
    ]);
  });
  it('partial coverage: the weeks with a gap plus the last two weeks', () => {
    expect(ordersPeriodsFor(job(DEC10, ['2026-12-09']), {coveredDays: without('2026-11-10'), earliestShopeeDay: '2026-11-01'})).toEqual([
      {from: '2026-11-08', to: '2026-11-14'}, {from: '2026-11-22', to: '2026-11-28'}, {from: '2026-11-29', to: '2026-12-05'}, {from: '2026-12-06', to: '2026-12-09'},
    ]);
  });
  it('full coverage: only the weeks overlapping the 14-day look-back', () => {
    expect(ordersPeriodsFor(job(DEC10, ['2026-12-09']), {coveredDays: all, earliestShopeeDay: '2026-11-01'})).toEqual([
      {from: '2026-11-22', to: '2026-11-28'}, {from: '2026-11-29', to: '2026-12-05'}, {from: '2026-12-06', to: '2026-12-09'},
    ]);
  });
  it("the job's earliest day before the look-back extends it", () => {
    expect(ordersPeriodsFor(job(DEC10, ['2026-11-10', '2026-12-09']), {coveredDays: all, earliestShopeeDay: '2026-11-01'})).toEqual([
      {from: '2026-11-08', to: '2026-11-14'}, {from: '2026-11-15', to: '2026-11-21'}, {from: '2026-11-22', to: '2026-11-28'},
      {from: '2026-11-29', to: '2026-12-05'}, {from: '2026-12-06', to: '2026-12-09'},
    ]);
  });
  it('floor clamps to the earliest Shopee day, and to at most 180 days back', () => {
    expect(ordersPeriodsFor(job(DEC10, ['2026-10-01']), {coveredDays: new Set(), earliestShopeeDay: '2026-12-01'})).toEqual([{from: '2026-12-01', to: '2026-12-07'}, {from: '2026-12-08', to: '2026-12-09'}]);
    expect(ordersPeriodsFor(job(DEC10, ['2026-12-09']), {coveredDays: new Set(), earliestShopeeDay: '2026-12-10'})).toEqual([]);
    const far = ordersPeriodsFor(job(DEC10, ['2026-01-01']), {coveredDays: new Set(), earliestShopeeDay: '2025-01-01'});
    expect(far[0].from).toBe('2026-06-13');
    expect(far[far.length - 1].to).toBe('2026-12-09');
    expect(far).toHaveLength(26);
    expect(ordersPeriodsFor(job(DEC10, ['2026-01-01']), {coveredDays: all, earliestShopeeDay: '2025-01-01'})[0].from).toBe('2026-06-13');
  });
});

const at = (phIso: string) => new Date(`${phIso}+08:00`);
const WORKER = 'worker-secret-for-tests';
const IMPORT = 'import-token-for-tests';
const LOADED = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'];
const PIECES = [{from: '2026-10-12', to: '2026-10-18'}, {from: '2026-10-19', to: '2026-10-25'}, {from: '2026-10-26', to: '2026-10-26'}];
const EVERYTHING = [...LOADED, '2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26'];
let store: FakeSyncStore;
let clock: Date;
let covered: Set<string>;
const ready = () => ({login: {state: 'ready', checkedAt: clock.toISOString()}});
const sd = (): SyncDeps => ({store, now: () => clock, loadLoadedDays: async () => LOADED, loadReportPeriods: async () => exactReports(LOADED)});
const api = (o: Partial<SyncApiDeps> = {}): SyncApiDeps => ({store, now: () => clock, workerToken: WORKER, wakeToken: 'w', loadLoadedDays: async () => EVERYTHING, loadReportPeriods: async () => exactReports(EVERYTHING), ordersCoveredDays: async () => covered, ...o});
const post = (path: string, body: unknown) => new Request(`https://coop.example/api/shopee/sync/${path}`, {method: 'POST', body: JSON.stringify(body), headers: {'content-type': 'application/json', authorization: `Bearer ${WORKER}`}});
async function claimed(o: Partial<SyncApiDeps> = {}) {
  await handleClaim(post('claim', ready()), api(o));
  const r = await requestSync(sd(), 'a@x.com');
  if (!r.ok) throw new Error(r.error);
  return (await (await handleClaim(post('claim', ready()), api(o))).json()).job as {id: string; days: string[]; windows: {from: string; to: string; files: string[]}[]; orders?: {from: string; to: string}[]};
}
const prog = (body: unknown, o: Partial<SyncApiDeps> = {}) => handleProgress(post('progress', body), api(o));

beforeEach(() => {
  store = new FakeSyncStore();
  clock = at('2026-10-27T14:00:00');
  covered = new Set(EVERYTHING);
});

describe('claim: the `orders` field (contract items 1 and 2)', () => {
  it('stores the pieces on the job at the first claim and sends them; `windows` is unchanged', async () => {
    const job = await claimed();
    expect(job.orders).toEqual(PIECES);
    expect((await store.getJob(job.id))?.ordersPeriods).toEqual(job.orders);
    expect(job.windows.length).toBeGreaterThan(0);
  });
  it('the first Sync with no orders data gets every week from the earliest loaded Shopee day', async () => {
    covered = new Set();
    const job = await claimed();
    expect(job.orders).toEqual(PIECES);
  });
  it('a week left uncovered by an earlier Sync is asked for again, with the last two weeks', async () => {
    const loaded = ['2026-09-28', ...EVERYTHING];
    covered = new Set(daysBetween('2026-09-28', '2026-10-26').filter((d) => d !== '2026-10-01'));
    const job = await claimed({loadLoadedDays: async () => loaded});
    expect(job.orders).toEqual([{from: '2026-09-28', to: '2026-10-04'}, ...PIECES]);
  });
  it('without the orders dependency (orders off) the claim has no `orders` field at all', async () => {
    const job = await claimed({ordersCoveredDays: undefined});
    expect('orders' in job).toBe(false);
  });
  it('a failing orders lookup never fails the claim', async () => {
    const job = await claimed({ordersCoveredDays: async () => { throw new Error('db down'); }});
    expect(job.id).toBeTruthy();
    expect('orders' in job).toBe(false);
  });
  it('an old worker that ignores `orders` still ends the job done (wire test, Acceptance 9)', async () => {
    const job = await claimed();
    expect(job.orders?.length).toBe(3);
    // What today's PROD worker does: the windows' files, then done. It never reads `orders`.
    const files = Object.fromEntries(job.windows.flatMap((w) => w.files.map((t) => [`${w.from}..${w.to}/${t}`, {state: 'loaded'}])));
    expect((await prog({jobId: job.id, status: 'running', files})).status).toBe(200);
    expect((await (await prog({jobId: job.id, status: 'done'})).json()).job.status).toBe('done');
  });
});

describe('progress: "<from>..<to>/orders" (contract item 5)', () => {
  it('accepted for a stored piece, never touching days; refused for any other period', async () => {
    const job = await claimed();
    const key = '2026-10-19..2026-10-25/orders';
    expect((await prog({jobId: job.id, status: 'running', files: {[key]: {state: 'loaded', importId: 'ord-1'}}})).status).toBe(200);
    const j = await store.getJob(job.id);
    expect(j?.progress).toEqual({[key]: {state: 'loaded', importId: 'ord-1'}});
    expect(j?.importIds).toEqual(['ord-1']);
    for (const bad of ['2026-10-13..2026-10-26/orders', '2026-10-19..2026-10-26/orders']) expect((await prog({jobId: job.id, files: {[bad]: {state: 'loaded'}}})).status).toBe(400);
  });
  it('a job without stored pieces accepts no orders key', async () => {
    const job = await claimed({ordersCoveredDays: undefined});
    expect((await prog({jobId: job.id, files: {'2026-10-19..2026-10-25/orders': {state: 'loaded'}}})).status).toBe(400);
  });
  it('the import cap is windows × 5 + the number of pieces', async () => {
    const job = await claimed();
    store.jobs[0].days = ['2026-10-26']; // one day window → 5 + 3 pieces = 8 ids
    for (let i = 0; i < 5; i++) await prog({jobId: job.id, days: {'2026-10-26': {state: 'loaded', importId: `d-${i}`}}});
    for (const [i, p] of PIECES.entries()) expect((await prog({jobId: job.id, files: {[`${p.from}..${p.to}/orders`]: {state: 'loaded', importId: `ord-${i}`}}})).status).toBe(200);
    expect((await prog({jobId: job.id, files: {'2026-10-26..2026-10-26/sales_overview': {state: 'loaded', importId: 'one-too-many'}}})).status).toBe(400);
  });
  it('a failed orders piece leaves the job done, and the Sync card names it (Acceptance 10)', async () => {
    const job = await claimed();
    await prog({jobId: job.id, status: 'running', files: {'2026-10-19..2026-10-25/orders': {state: 'failed', note: 'export did not appear'}}});
    expect((await (await prog({jobId: job.id, status: 'done'})).json()).job.status).toBe('done');
    const j = (await store.getJob(job.id))!;
    for (const d of j.days) expect(j.progress[d]?.state).toBe('loaded');
    const view: SyncJobView = {id: j.id, requestedBy: j.requestedBy, mine: true, days: j.days, status: j.status, error: j.error, progress: j.progress, createdAt: j.createdAt, finishedAt: j.finishedAt, awaitingSince: j.awaitingSince};
    expect(statusMeta(view).body).toContain('Shopee order files failed for Mon 19 Oct to Sun 25 Oct; Gross and Net for those dates update on the next Sync.');
  });
  it('a Done job keeps the worker\'s "orders: failed" note from the final progress call, and the card shows it', async () => {
    const job = await claimed();
    const res = await prog({jobId: job.id, status: 'done', error: 'orders: failed 2026-10-19..2026-10-25'});
    expect((await res.json()).job.status).toBe('done');
    const j = (await store.getJob(job.id))!;
    expect(j.error).toBe('orders: failed 2026-10-19..2026-10-25');
    const view: SyncJobView = {id: j.id, requestedBy: j.requestedBy, mine: true, days: j.days, status: j.status, error: j.error, progress: j.progress, createdAt: j.createdAt, finishedAt: j.finishedAt, awaitingSince: j.awaitingSince};
    expect(statusMeta(view).body).toMatch(/orders: failed 2026-10-19\.\.2026-10-25\.$/);
  });
  it('a Done job with no note keeps error null', async () => {
    const job = await claimed();
    await prog({jobId: job.id, status: 'done'});
    expect((await store.getJob(job.id))?.error).toBeNull();
  });
  it('the note is empty when no orders piece failed', () => {
    expect(ordersFailedNote({progress: {'2026-10-19..2026-10-25/orders': {state: 'loaded'}, '2026-10-19..2026-10-25/traffic': {state: 'failed'}}})).toBe('');
  });
});

describe('import routes: a worker may load an orders file only for a stored piece (contract item 4, Acceptance 7)', () => {
  const NOW = at('2026-10-27T14:00:00');
  async function setup() {
    const job = await claimed();
    const imports = new FakeStore();
    const deps = {store: imports, token: IMPORT, now: () => NOW, workerAuth: workerAuthFor(store, WORKER, () => NOW)};
    return {job, imports, deps};
  }
  const planReq = (token: string, name: string, bytes: Buffer) => {
    const form = new FormData();
    form.append('files', new File([new Uint8Array(bytes)], name));
    return new Request('https://coop.example/p', {method: 'POST', body: form, headers: {authorization: `Bearer ${token}`}});
  };
  const applyReq = (token: string, ids: string[]) => new Request('https://coop.example/a', {method: 'POST', body: JSON.stringify({importIds: ids}), headers: {'content-type': 'application/json', authorization: `Bearer ${token}`}});
  const file = () => ordersFile([{id: 'A', created: '2026-10-20 10:00', lines: [{subtotal: 100}], serviceFee: 12}]);

  it('plans and applies the stored piece', async () => {
    const {imports, deps} = await setup();
    const res = await handlePlan(planReq(WORKER, 'Order.all.20261019_20261025.xlsx', await file()), deps);
    expect(res.status).toBe(200);
    const id = (await res.json()).results[0].importId;
    expect(imports.runs[0]).toMatchObject({reportType: 'orders', status: 'staged', importedBy: expect.stringMatching(/^sync:/)});
    const ap = await handleApply(applyReq(WORKER, [id]), deps);
    expect((await ap.json()).results[0].ok).toBe(true);
  });
  it('refuses any other period at plan, and at apply for a run a person planned, writing nothing', async () => {
    const {imports, deps} = await setup();
    for (const name of ['Order.all.20261013_20261026.xlsx', 'Order.all.20261019_20261026.xlsx', 'Order.all.20261001_20261007.xlsx']) {
      expect((await handlePlan(planReq(WORKER, name, await file()), deps)).status).toBe(403);
    }
    expect(imports.runs).toHaveLength(0);
    const planned = await (await handlePlan(planReq(IMPORT, 'Order.all.20261013_20261026.xlsx', await file()), deps)).json();
    expect((await handleApply(applyReq(WORKER, [planned.results[0].importId]), deps)).status).toBe(403);
  });
  it('a job without stored pieces gets no orders file in', async () => {
    store = new FakeSyncStore();
    await claimed({ordersCoveredDays: undefined});
    const deps = {store: new FakeStore(), token: IMPORT, now: () => NOW, workerAuth: workerAuthFor(store, WORKER, () => NOW)};
    expect((await handlePlan(planReq(WORKER, 'Order.all.20261019_20261025.xlsx', await file()), deps)).status).toBe(403);
  });
});

describe('progress: live item states pending / exporting / importing (plan 2026-12-11, sync progress strip)', () => {
  const ORD = '2026-10-19..2026-10-25/orders';
  it('accepts the plan call (every item pending) on window files and orders pieces, storing no time', async () => {
    const job = await claimed();
    const fileKeys = job.windows.flatMap((w) => w.files.map((t) => `${w.from}..${w.to}/${t}`));
    const pieceKeys = (job.orders ?? []).map((p) => `${p.from}..${p.to}/orders`);
    const files = Object.fromEntries([...fileKeys, ...pieceKeys].map((k) => [k, {state: 'pending'}]));
    expect((await prog({jobId: job.id, status: 'running', files})).status).toBe(200);
    const j = (await store.getJob(job.id))!;
    for (const k of [...fileKeys, ...pieceKeys]) expect(j.progress[k]).toEqual({state: 'pending'});
  });
  it('stamps the server time when an item starts exporting, and again when it moves to importing', async () => {
    const job = await claimed();
    await prog({jobId: job.id, files: {[ORD]: {state: 'pending'}}});
    await prog({jobId: job.id, files: {[ORD]: {state: 'exporting', at: '1999-01-01T00:00:00Z', note: 'secret buyer text', importId: 'x-1'}}});
    expect((await store.getJob(job.id))!.progress[ORD]).toEqual({state: 'exporting', at: clock.toISOString()});
    const started = clock.toISOString();
    clock = new Date(clock.getTime() + 90_000);
    await prog({jobId: job.id, files: {[ORD]: {state: 'exporting'}}}); // a replayed start keeps the first time
    expect((await store.getJob(job.id))!.progress[ORD].at).toBe(started);
    await prog({jobId: job.id, status: 'importing', files: {[ORD]: {state: 'importing'}}});
    expect((await store.getJob(job.id))!.progress[ORD]).toEqual({state: 'importing', at: clock.toISOString()});
  });
  it('a final state keeps the start time, so the strip knows the job sent a plan', async () => {
    const job = await claimed();
    await prog({jobId: job.id, files: {[ORD]: {state: 'exporting'}}});
    const started = clock.toISOString();
    clock = new Date(clock.getTime() + 60_000);
    await prog({jobId: job.id, files: {[ORD]: {state: 'loaded', importId: 'ord-1'}}});
    expect((await store.getJob(job.id))!.progress[ORD]).toEqual({state: 'loaded', importId: 'ord-1', at: started});
  });
  it('Negative: a late or replayed start never undoes a finished item, and pending never resets a started one', async () => {
    const job = await claimed();
    await prog({jobId: job.id, files: {[ORD]: {state: 'loaded', importId: 'ord-1'}}});
    for (const state of ['pending', 'exporting', 'importing']) expect((await prog({jobId: job.id, files: {[ORD]: {state}}})).status).toBe(200);
    expect((await store.getJob(job.id))!.progress[ORD]).toEqual({state: 'loaded', importId: 'ord-1'});
    const other = '2026-10-12..2026-10-18/orders';
    await prog({jobId: job.id, files: {[other]: {state: 'exporting'}}});
    await prog({jobId: job.id, files: {[other]: {state: 'pending'}}});
    expect((await store.getJob(job.id))!.progress[other].state).toBe('exporting');
  });
  it('Negative: a live state on a day key, or on a key that is not an issued file / stored piece, is refused and stores nothing', async () => {
    const job = await claimed();
    for (const body of [
      {days: {[job.days[0]]: {state: 'exporting'}}},
      {days: {[job.days[0]]: {state: 'pending'}}},
      {files: {[job.days[0]]: {state: 'pending'}}},
      {files: {'2026-10-13..2026-10-26/orders': {state: 'exporting'}}},
      {files: {'2026-10-05..2026-10-11/traffic': {state: 'pending'}}},
      {files: {[ORD]: {state: 'started'}}},
    ]) expect((await prog({jobId: job.id, ...body})).status).toBe(400);
    expect((await store.getJob(job.id))!.progress).toEqual({});
  });
  it('a job ended while items were still pending: the progress readers ignore live states (Done still means no day missing)', async () => {
    const job = await claimed();
    await prog({jobId: job.id, files: {[ORD]: {state: 'pending'}}});
    expect((await (await prog({jobId: job.id, status: 'done'})).json()).job.status).toBe('done');
    expect(ordersFailedNote({progress: (await store.getJob(job.id))!.progress})).toBe('');
  });
});

describe('the worker\'s exact call sequence (coop-shopee-worker efc4bed) through the API into the strip model', () => {
  it('plan → exporting → heartbeat → importing → final; a block leaves items pending (stopped at the end) or "not attempted"', async () => {
    const job = await claimed();
    const reportKeys = job.windows.flatMap((w) => w.files.map((t) => `${w.from}..${w.to}/${t}`));
    const pieceKeys = (job.orders ?? []).map((p) => `${p.from}..${p.to}/orders`);
    expect(pieceKeys.length).toBeGreaterThan(1);
    const [first, ...restReports] = reportKeys;
    const t0 = clock.getTime();
    const tick = (s: number) => (clock = new Date(clock.getTime() + s * 1000));
    const ok = async (body: Record<string, unknown>) => expect((await prog({jobId: job.id, ...body})).status).toBe(200);

    // 1. the plan: report files first, then orders pieces oldest first, each {state:'pending'} only
    await ok({status: 'running', files: Object.fromEntries([...reportKeys, ...pieceKeys].map((k) => [k, {state: 'pending'}]))});
    // 2. before the item
    tick(2);
    await ok({status: 'running', files: {[first]: {state: 'exporting'}}});
    const exportedAt = clock.toISOString();
    // 5. heartbeats during the item's wait: no files, the item's clock keeps running from its exporting call
    tick(60);
    await ok({status: 'running'});
    const mid = (await store.getJob(job.id))!;
    expect(mid.progress[first]).toEqual({state: 'exporting', at: exportedAt});
    const midView = activityModel(viewOf(mid), clock, true)!;
    expect(midView.line?.text).toMatch(/^Exporting sales report · .+ · 1:00$/);
    expect(midView.phases.reports).toEqual({done: 0, total: reportKeys.length});
    // 3. import
    tick(5);
    await ok({status: 'importing', files: {[first]: {state: 'importing'}}});
    expect((await store.getJob(job.id))!.status).toBe('importing');
    // 4. end of the item: as today (+ days on sales)
    tick(3);
    await ok({status: 'running', days: {[job.days[0]]: {state: 'loaded', importId: 'imp-1'}}, files: {[first]: {state: 'loaded', importId: 'imp-1'}}});

    // orders piece 1: exporting, then failed with a raw worker note
    const [p1, p2, ...pRest] = pieceKeys;
    await ok({status: 'running', files: {[p1]: {state: 'exporting'}}});
    tick(600);
    await ok({status: 'running', files: {[p1]: {state: 'failed', note: 'My Orders report did not appear within 10 minutes'}}});
    // a block inside the orders step: the next piece is "not attempted" (sent as `reason`, an alias of note)
    await ok({status: 'running', files: {[p2]: {state: 'failed', reason: 'not attempted (captcha)'}}});
    // the other report files and pieces stay pending (window step blocked); the job ends
    await ok({status: 'done', error: 'orders: failed'});

    const end = (await store.getJob(job.id))!;
    expect(end.status).toBe('done');
    const v = viewOf(end);
    expect(JSON.stringify(v.progress)).not.toMatch(/My Orders report|within 10 minutes|imp-1/);
    const a = activityModel(v, new Date(clock.getTime() + 60_000), false)!;
    expect(a.phases.reports).toEqual({done: 1, total: reportKeys.length});
    expect(a.phases.orders).toEqual({done: 2, total: pieceKeys.length});
    const byKey = Object.fromEntries(a.items.map((i) => [i.key, i]));
    expect(byKey[first]).toMatchObject({mark: 'done', reason: 'loaded'});
    expect(byKey[p1]).toMatchObject({mark: 'bad', reason: 'Shopee took too long'});
    expect(byKey[p2]).toMatchObject({mark: 'bad', reason: 'not tried: Shopee blocked'});
    for (const k of [...restReports, ...pRest]) expect(byKey[k]).toMatchObject({mark: 'stopped', reason: 'stopped'});
    expect(a.line).toBeNull();
    expect(a.end).toMatch(/^Done · 1 of \d+ report files and 0 of \d+ order weeks loaded · .+ orders: Shopee took too long; .+ orders: not tried: Shopee blocked, the next Sync retries them\.$/);
    expect(clock.getTime() - t0).toBeGreaterThan(0);
  });
});

function viewOf(j: Job): SyncJobView {
  return {id: j.id, requestedBy: j.requestedBy, mine: true, days: j.days, status: j.status, error: j.error, progress: progressView(j.progress), createdAt: j.createdAt, finishedAt: j.finishedAt, awaitingSince: j.awaitingSince, ordersPeriods: j.ordersPeriods};
}
