import {describe, expect, it} from 'vitest';
import {activityModel, hasPlan, progressView, reasonFor, REASONS, STALL_MS} from '../src/shopee-sync/activity-model';
import type {SyncJobView} from '../src/shopee-sync/status';
import type {DayResult} from '../src/shopee-sync/types';

const now = new Date('2026-12-11T06:00:00Z');
const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString();
const W1 = '2025-08-04..2025-08-10';
const W2 = '2025-08-11..2025-08-17';
const DAY = '2026-12-09..2026-12-09/sales_overview';
const ORD = ['2025-07-28..2025-08-03', '2025-08-04..2025-08-10', '2025-08-11..2025-08-17', '2025-08-18..2025-08-24'].map((p) => `${p}/orders`);
const job = (o: Partial<SyncJobView> = {}): SyncJobView => ({id: 'j', requestedBy: 'a@x.com', mine: true, days: ['2026-12-09'], status: 'running', error: null, progress: {}, createdAt: ago(600), finishedAt: null, awaitingSince: null, ...o});
const plan = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, {state: 'pending' as const}]));

describe('hasPlan: a job whose worker sent the plan (live states or a server start time on a file key)', () => {
  it('today\'s worker (final states only, no time) has no plan', () => {
    expect(hasPlan(job({progress: {'2026-12-09': {state: 'loaded'}, [DAY]: {state: 'loaded'}, [ORD[0]]: {state: 'failed'}}}))).toBe(false);
    expect(hasPlan(job())).toBe(false);
  });
  it('a pending key, a live key, or a settled key with a start time is a plan', () => {
    expect(hasPlan(job({progress: {[DAY]: {state: 'pending'}}}))).toBe(true);
    expect(hasPlan(job({progress: {[DAY]: {state: 'loaded', at: ago(60)}}}))).toBe(true);
  });
  it('a day key never counts (live states are refused on day keys)', () => {
    expect(hasPlan(job({progress: {'2026-12-09': {state: 'loaded', at: ago(5)}}}))).toBe(false);
  });
  it('activityModel is null without a plan, so the old strip renders', () => {
    expect(activityModel(job({progress: {[DAY]: {state: 'loaded'}}}), now, true)).toBeNull();
  });
});

describe('phases: n of N per group; a failed item counts as finished', () => {
  it('counts report files and order weeks from the plan', () => {
    const a = activityModel(job({progress: {...plan([`${W1}/sales_overview`, `${W1}/ads`, DAY, ...ORD]), [`${W1}/sales_overview`]: {state: 'loaded', at: ago(300)}, [`${W1}/ads`]: {state: 'failed', at: ago(200), reason: 'file failed checks'}, [ORD[0]]: {state: 'unchanged', at: ago(100)}}}), now, true)!;
    expect(a.phases).toEqual({reports: {done: 2, total: 3}, orders: {done: 1, total: 4}});
  });
  it('fills in stored orders pieces the plan call missed', () => {
    const a = activityModel(job({ordersPeriods: [{from: '2025-07-28', to: '2025-08-03'}, {from: '2025-08-04', to: '2025-08-10'}], progress: plan([DAY, ORD[0]])}), now, true)!;
    expect(a.phases.orders).toEqual({done: 0, total: 2});
  });
});

describe('the activity line names the item in progress with its own clock (AC 3)', () => {
  it('Exporting orders · Mon 11 Aug to Sun 17 Aug · 1:42', () => {
    const a = activityModel(job({progress: {...plan(ORD), [ORD[2]]: {state: 'exporting', at: ago(102)}}}), now, true)!;
    expect(a.line).toEqual({text: 'Exporting orders · Mon 11 Aug to Sun 17 Aug · 1:42', tone: 'live'});
    expect(a.current).toMatchObject({group: 'orders', verb: 'Exporting'});
    expect(a.stalled).toBe(false);
  });
  it('Importing a report file names the report and a single day plainly', () => {
    const a = activityModel(job({progress: {[DAY]: {state: 'importing', at: ago(7)}}}), now, true)!;
    expect(a.line?.text).toBe('Importing sales report · Wed 9 Dec · 0:07');
    const w = activityModel(job({progress: {[`${W1}/sku_detail`]: {state: 'exporting', at: ago(61)}}}), now, true)!;
    expect(w.line?.text).toBe('Exporting SKU report · Mon 4 Aug to Sun 10 Aug · 1:01');
  });
  it('between items: says what is next; everything settled: finishing up', () => {
    expect(activityModel(job({progress: {...plan(ORD), [ORD[0]]: {state: 'loaded', at: ago(90)}}}), now, true)!.line).toEqual({text: 'Up next: orders · Mon 4 Aug to Sun 10 Aug', tone: 'muted'});
    expect(activityModel(job({progress: {[DAY]: {state: 'loaded', at: ago(90)}}}), now, true)!.line).toEqual({text: 'Finishing up', tone: 'muted'});
  });
  it('a live state on a job that is no longer live is not current (it shows stopped in the list)', () => {
    const a = activityModel(job({status: 'failed', finishedAt: ago(30), progress: {[ORD[0]]: {state: 'exporting', at: ago(400)}}}), now, false)!;
    expect(a.current).toBeNull();
    expect(a.items[0]).toMatchObject({mark: 'stopped', reason: 'stopped'});
  });
});

describe('stalled: no progress call on the current item for more than 12 minutes (AC 10)', () => {
  it('at 12:00 it is not stalled, at 12:30 it says "no update for 12:30" in warn tone', () => {
    expect(STALL_MS).toBe(12 * 60_000);
    expect(activityModel(job({progress: {[ORD[0]]: {state: 'exporting', at: ago(720)}}}), now, true)!.stalled).toBe(false);
    const a = activityModel(job({progress: {[ORD[0]]: {state: 'exporting', at: ago(750)}}}), now, true)!;
    expect(a.stalled).toBe(true);
    expect(a.line).toEqual({text: 'Exporting orders · Mon 28 Jul to Sun 3 Aug · no update for 12:30', tone: 'warn'});
  });
});

describe('items: two groups, every item, ✓ / ◉ / · / ✗ with the mapped reason (AC 4)', () => {
  it('reports sorted by window then file order, orders by date; one row each', () => {
    const a = activityModel(job({progress: {...plan([DAY, `${W2}/ads`, `${W2}/sales_overview`, `${W1}/sales_overview`, ORD[1], ORD[0]]), [`${W2}/ads`]: {state: 'failed', at: ago(50), reason: 'file failed checks'}, [ORD[0]]: {state: 'importing', at: ago(3)}}}), now, true)!;
    expect(a.items.map((i) => [i.group, i.window, i.label, i.mark, i.reason])).toEqual([
      ['reports', 'Mon 4 Aug to Sun 10 Aug', 'sales', 'todo', null],
      ['reports', 'Mon 11 Aug to Sun 17 Aug', 'sales', 'todo', null],
      ['reports', 'Mon 11 Aug to Sun 17 Aug', 'ads', 'bad', 'file failed checks'],
      ['reports', 'Wed 9 Dec', 'sales', 'todo', null],
      ['orders', 'Mon 28 Jul to Sun 3 Aug', 'Mon 28 Jul to Sun 3 Aug', 'now', 'importing · 0:03'],
      ['orders', 'Mon 4 Aug to Sun 10 Aug', 'Mon 4 Aug to Sun 10 Aug', 'todo', null],
    ]);
  });
  it('final states map to fixed phrases', () => {
    const a = activityModel(job({progress: {[ORD[0]]: {state: 'loaded', at: ago(9)}, [ORD[1]]: {state: 'unchanged'}, [ORD[2]]: {state: 'review'}, [ORD[3]]: {state: 'skipped'}}}), now, true)!;
    expect(a.items.map((i) => [i.mark, i.reason])).toEqual([['done', 'loaded'], ['done', 'no change'], ['warn', 'needs review'], ['done', 'skipped']]);
  });
});

describe('Negative (PII): no worker note text ever reaches the browser (AC 8)', () => {
  const raw: Record<string, DayResult> = {
    [ORD[0]]: {state: 'failed', note: 'Juan Dela Cruz 0917 555 1234 order 2508AB timed out', at: ago(60)},
    [ORD[1]]: {state: 'failed', note: 'Maria, 12 Rizal St: something odd'},
    [ORD[2]]: {state: 'loaded', importId: 'imp-1', note: 'buyer Ana Reyes'},
    [ORD[3]]: {state: 'exporting', at: ago(5)},
  };
  it('progressView drops note and importId, keeping state, server time and a phrase from the fixed list', () => {
    const v = progressView(raw);
    expect(v).toEqual({
      [ORD[0]]: {state: 'failed', at: ago(60), reason: 'Shopee took too long'},
      [ORD[1]]: {state: 'failed', reason: 'failed'},
      [ORD[2]]: {state: 'loaded'},
      [ORD[3]]: {state: 'exporting', at: ago(5)},
    });
    expect(JSON.stringify(v)).not.toMatch(/Juan|Maria|Rizal|Ana|0917|imp-1/);
  });
  it('the model renders only phrases from the fixed list, even if a raw note or odd reason sneaks into the view', () => {
    const sneaky = {...raw, [ORD[1]]: {state: 'failed', note: 'Maria, 12 Rizal St', reason: 'Maria, 12 Rizal St'}} as unknown as SyncJobView['progress'];
    const a = activityModel(job({status: 'done', finishedAt: ago(10), progress: sneaky}), now, false)!;
    expect(JSON.stringify(a)).not.toMatch(/Juan|Maria|Rizal|Ana|0917|imp-1/);
    for (const i of a.items) if (i.reason && i.mark !== 'now') expect(REASONS).toContain(i.reason);
    expect(a.items[1].reason).toBe('failed');
  });
});

describe('reasonFor: the fixed map (unknown → "failed")', () => {
  it.each([
    ['not attempted (captcha)', 'not tried: Shopee blocked'],
    ['not attempted (login_wall)', 'not tried: signed out'],
    ['not attempted (verification_again)', 'not tried: second password prompt'],
    ['not attempted (password_timeout)', 'not tried: sign-in timed out'],
    ['not attempted (something new)', 'not tried'],
    ['My Orders report timed out', 'Shopee took too long'],
    ['the export did not appear within 10 minutes', 'Shopee took too long'],
    ['rejected by the import gates: dates', 'file failed checks'],
    ['apply refused (409)', 'could not save'],
    ['page_not_ready', 'page did not load'],
    ['export_failed', 'export failed'],
    ['orders export failed: 500', 'export failed'],
    ['', 'failed'],
    [undefined, 'failed'],
    ['some brand new worker text', 'failed'],
  ])('%s → %s', (note, want) => {
    expect(reasonFor('failed', note)).toBe(want);
  });
  it('non-failed states carry no reason in the view (the model maps them)', () => {
    expect(reasonFor('loaded', 'anything')).toBeUndefined();
  });
});

describe('end line: on Done, 30 minutes of real counts and each failed orders week (AC 5)', () => {
  const finished = (o: Partial<SyncJobView> = {}) =>
    job({status: 'done', finishedAt: ago(60), progress: {[`${W1}/sales_overview`]: {state: 'loaded', at: ago(900)}, [`${W1}/ads`]: {state: 'unchanged', at: ago(800)}, [DAY]: {state: 'loaded', at: ago(700)}, [ORD[0]]: {state: 'loaded', at: ago(600)}, [ORD[1]]: {state: 'loaded', at: ago(500)}, [ORD[2]]: {state: 'failed', at: ago(400), reason: 'Shopee took too long'}, [ORD[3]]: {state: 'loaded', at: ago(300)}}, ...o});
  it('names the counts and the failed week with its reason', () => {
    expect(activityModel(finished(), now, false)!.end).toBe('Done · 3 report files and 3 of 4 order weeks loaded · Mon 11 Aug to Sun 17 Aug orders: Shopee took too long, the next Sync retries it.');
  });
  it('all good: just the counts', () => {
    const p = finished().progress;
    expect(activityModel(finished({progress: {...p, [ORD[2]]: {state: 'loaded', at: ago(400)}}}), now, false)!.end).toBe('Done · 3 report files and 4 of 4 order weeks loaded.');
  });
  it('reports only / orders only', () => {
    expect(activityModel(job({status: 'done', finishedAt: ago(60), progress: {[DAY]: {state: 'loaded', at: ago(90)}}}), now, false)!.end).toBe('Done · 1 report file loaded.');
    expect(activityModel(job({status: 'done', finishedAt: ago(60), progress: {[ORD[0]]: {state: 'failed', at: ago(90), reason: 'export failed'}, [ORD[1]]: {state: 'failed', at: ago(90), reason: 'Shopee took too long'}}}), now, false)!.end).toBe(
      'Done · 0 of 2 order weeks loaded · Mon 28 Jul to Sun 3 Aug orders: export failed; Mon 4 Aug to Sun 10 Aug orders: Shopee took too long, the next Sync retries them.',
    );
  });
  it('a report file that did not load shows as n of N', () => {
    const p = finished().progress;
    expect(activityModel(finished({progress: {...p, [`${W1}/ads`]: {state: 'failed', at: ago(800), reason: 'file failed checks'}}}), now, false)!.end).toMatch(/^Done · 2 of 3 report files and 3 of 4 order weeks loaded/);
  });
  it('gone after 30 minutes; never for failed or review jobs (their notice stays)', () => {
    expect(activityModel(finished({finishedAt: ago(30 * 60 + 1)}), now, false)!.end).toBeNull();
    expect(activityModel(finished({finishedAt: ago(30 * 60 - 1)}), now, false)!.end).not.toBeNull();
    expect(activityModel(finished({status: 'failed'}), now, false)!.end).toBeNull();
    expect(activityModel(finished({status: 'review'}), now, false)!.end).toBeNull();
  });
  it('no activity line once the job is not live', () => {
    expect(activityModel(finished(), now, false)!.line).toBeNull();
  });
});
