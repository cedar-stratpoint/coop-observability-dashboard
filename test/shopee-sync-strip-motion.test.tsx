// Sync strip motion + Sync items dialog (owner 2026-12-11: "I imagined the green on the line moving while syncing, and Show items even
// just a modal; the accordion is ugly"). The pulse slice per connector (model), the connector markup (solid fill + moving slice, the
// progressbar numbers untouched) and the dialog body / subtitle. Synthetic jobs only.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/shopee-sync-actions', () => ({cancelSyncJob: vi.fn(), confirmSyncReview: vi.fn(), createSyncJob: vi.fn()}));
vi.mock('@/src/shopee-sync/strip-model', async () => await import('../src/shopee-sync/strip-model'));
vi.mock('../components/analyst/shopee-sync-card', () => ({RemoteBrowser: () => null, TONE: {}}));
vi.mock('../components/analyst/info-tip', () => ({InfoTip: () => null}));
vi.mock('../components/analyst/back-nav', () => ({useBackToClose: () => {}}));
import {Connector, SyncItemsBody} from '../components/analyst/shopee-sync-strip';
import {itemsSubtitle, stripModel} from '../src/shopee-sync/strip-model';
import type {ShopeeSyncStatus, SyncJobView} from '../src/shopee-sync/status';

const now = new Date('2026-12-11T06:45:00Z');
const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString();
const job = (o: Partial<SyncJobView> = {}): SyncJobView => ({id: 'j', requestedBy: 'a@x.com', mine: true, days: ['2026-12-07'], status: 'running', error: null, progress: {}, createdAt: '2026-12-11T06:41:00Z', finishedAt: null, awaitingSince: null, ...o});
const status = (o: Partial<ShopeeSyncStatus> = {}): ShopeeSyncStatus => ({signedInAs: 'a@x.com', isAdmin: false, mock: false, worker: {state: 'online', lastSeen: ago(30)}, login: {state: 'ready', checkedAt: ago(600), ageSeconds: 600, stale: false}, workerOnline: true, remoteReady: false, remoteUrl: null, currentJob: null, lastJob: null, loadedThrough: '2026-12-07', missingDays: [], moreMissing: 0, canSync: {ok: true, days: 1, refresh: true}, ...o});

const R = '2026-12-07..2026-12-07/sales_overview';
const O = ['2025-08-04..2025-08-10', '2025-08-11..2025-08-17', '2025-08-18..2025-08-24', '2025-08-25..2025-08-31'].map((p) => `${p}/orders`);
const run = (progress: SyncJobView['progress'], o: Partial<SyncJobView> = {}) => stripModel(status({currentJob: job({progress, ...o})}), now);

describe('pulses: where each connector moves', () => {
  it('Reports 0 of 1: the whole Reports line pulses, the rest is still', () => {
    const m = run({[R]: {state: 'exporting', at: ago(20)}, ...Object.fromEntries(O.map((k) => [k, {state: 'pending' as const}]))});
    expect(m.pulses).toEqual([null, {from: 0, to: 1}, null]);
  });
  it('Orders 2 of 4: the third quarter of the Orders line pulses; Reports (complete) is solid and still', () => {
    const m = run({[R]: {state: 'loaded', at: ago(300)}, [O[0]]: {state: 'loaded', at: ago(200)}, [O[1]]: {state: 'failed', at: ago(100)}, [O[2]]: {state: 'exporting', at: ago(40)}, [O[3]]: {state: 'pending'}});
    expect(m.pulses).toEqual([null, null, {from: 0.5, to: 0.75}]);
    expect(m.lines[2]).toEqual({kind: 'fill', ratio: 0.5, bar: {now: 2, max: 4, text: '2 of 4 order weeks'}});
  });
  it('before the size is known (today\'s worker, queued): the whole line pulses', () => {
    expect(stripModel(status({currentJob: job({status: 'queued'})}), now).pulses[0]).toEqual({from: 0, to: 1});
  });
  it('nothing moves while waiting on a sign-in, or after the job ends', () => {
    expect(run({[R]: {state: 'exporting', at: ago(20)}}, {status: 'awaiting_verification'}).pulses.every((p) => p === null)).toBe(true);
    const done = stripModel(status({lastJob: job({status: 'done', finishedAt: ago(60), progress: {[R]: {state: 'loaded', at: ago(300)}}})}), now);
    expect(done.pulses.every((p) => p === null)).toBe(true);
  });
});

describe('Connector markup', () => {
  it('solid fill for the finished items, the moving slice on top, progressbar numbers unchanged', () => {
    const h = renderToStaticMarkup(<Connector line={{kind: 'fill', ratio: 0.5, bar: {now: 2, max: 4, text: '2 of 4 order weeks'}}} pulse={{from: 0.5, to: 0.75}} quiet={false} />);
    expect(h).toContain('role="progressbar"');
    expect(h).toContain('aria-valuenow="2"');
    expect(h).toContain('aria-valuemax="4"');
    expect(h).toContain('transform:scaleX(0.5)');
    expect(h).toContain('sync-line-slice');
    expect(h).toContain('left:50%;width:25%');
    expect(h).toContain('sync-line-sweep');
  });
  it('a complete or future line has no moving part', () => {
    expect(renderToStaticMarkup(<Connector line={{kind: 'fill', ratio: 1, bar: null}} pulse={null} quiet={false} />)).not.toContain('sync-line');
    expect(renderToStaticMarkup(<Connector line={{kind: 'fill', ratio: 0, bar: null}} pulse={null} quiet />)).not.toContain('sync-line');
  });
  it('indeterminate: the whole line pulses, no made-up fill or numbers', () => {
    const h = renderToStaticMarkup(<Connector line={{kind: 'indeterminate'}} pulse={{from: 0, to: 1}} quiet={false} />);
    expect(h).toContain('aria-label="Working, size not known yet"');
    expect(h).not.toContain('aria-valuenow');
    expect(h).not.toContain('scaleX');
    expect(h).toContain('left:0%;width:100%');
  });
});

describe('Sync items dialog', () => {
  it('subtitle: the job state and start time in Manila time; finished time once it ended', () => {
    expect(itemsSubtitle(status({currentJob: job()}))).toBe('Running · started 2:41 PM');
    expect(itemsSubtitle(status({lastJob: job({status: 'done', finishedAt: '2026-12-11T06:55:00Z'})}))).toBe('Done · started 2:41 PM, finished 2:55 PM');
    expect(itemsSubtitle(status())).toBe('');
  });
  it('body: the two groups with every item mark', () => {
    const m = run({[R]: {state: 'loaded', at: ago(300)}, [O[0]]: {state: 'loaded', at: ago(200)}, [O[1]]: {state: 'failed', at: ago(100), reason: 'Shopee took too long'}, [O[2]]: {state: 'exporting', at: ago(40)}, [O[3]]: {state: 'pending'}});
    const h = renderToStaticMarkup(<SyncItemsBody items={m.items ?? []} />);
    expect(h).toContain('Sales reports');
    expect(h).toContain('Shopee orders');
    expect(h).toContain('Shopee took too long');
    expect(h).toContain('exporting · 0:40');
    expect(h).toContain('waiting');
    for (const sr of ['done', 'failed', 'in progress', 'not started']) expect(h).toContain(`, ${sr}`);
  });
});
