import {beforeEach, describe, expect, it, vi} from 'vitest';

// The plan's computed targets are never written from the browser. BHR-10 Slice D / BHR-11: the sheet's INPUT targets (drivers, input lines, settings) are
// edited through the breakdown modal and the server works every target built from them out again; test/plan-target-edit.test.ts covers the open side. The action enforces the lock before the RPC.
const session = vi.hoisted(() => ({email: 'a@x.com' as string | null}));
const saved = vi.hoisted(() => ({closes: {} as Record<string, unknown>}));
const rpc = vi.hoisted(() => vi.fn(async () => ({error: null as null | {message: string}})));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({revalidatePath: vi.fn(), updateTag: vi.fn(), unstable_cache: (f: unknown) => f}));
vi.mock('@/auth', () => ({auth: async () => (session.email ? {user: {email: session.email}} : null)}));
vi.mock('@/src/dev-auth', () => ({devSessionWithMemberships: () => null}));
vi.mock('@/src/company', async () => ({...(await vi.importActual<typeof import('../src/company')>('../src/company')), fetchMemberships: async () => [{companyId: null, role: 'coop_admin'}]}));
// BHR-11: the action works the targets out from the stored version itself: a small synthetic one (test/support/plan-fixture.ts) stands in for it.
vi.mock('../src/plan-data', async () => {
  const {planFixture} = await import('./support/plan-fixture');
  return {planClient: () => ({rpc}), getGmvActuals: vi.fn(), PLAN_TAG: 'plan-report', getPlanForSave: async () => ({plan: {...planFixture(), versionId: 1}, closes: saved.closes})};
});

import {editTargetsAction} from '../src/plan-actions';
import {METRICS, metricStatus, targetEditable, targetLock} from '../src/plan-compute';

const DERIVED = ['cm1', 'cm1_pct', 'cm2', 'cm2_pct', 'cm3', 'cm3_pct', 'ebitda', 'ebitda_pct', 'cash', 'cac', 'customers', 'gmv_events', 'gmv_website', 'gmv_marketplace', 'overhead'];

describe('targetLock', () => {
  it.each(DERIVED)('%s is derived: locked, with a plain reason', (id) => {
    const l = targetLock(id);
    expect(l.locked).toBe(true);
    expect((l as {reason: string}).reason).toMatch(/calculated/i);
    expect(targetEditable('2027-01-01', id, '2026-11', {})).toBe(false);
  });
  it('Total GMV is locked: it is the sum of its channels', () => {
    expect(targetLock('gmv_total')).toEqual({locked: true, reason: expect.stringMatching(/sum of the three channels/i)});
  });
  it.each(['roas', 'coverage', 'r8', 'r33', 'aov'])('input %s is open (BHR-10 Slice D)', (id) => {
    expect(targetLock(id)).toEqual({locked: false});
    expect(targetEditable('2027-01-01', id, '2026-11', {})).toBe(true);
  });
  it('an unknown metric is locked too', () => expect(targetLock('nope').locked).toBe(true));
});

describe('editTargetsAction refuses a locked target before the RPC', () => {
  beforeEach(() => { session.email = 'a@x.com'; rpc.mockClear(); });
  it.each(DERIVED)('%s', async (metric) => {
    const r = await editTargetsAction({changes: [{month: '2027-01-01', metric, value: 1}], reason: 'why', expectedVersion: 1});
    expect(r.ok).toBe(false);
    expect((r as {error: string}).error).toMatch(/calculated/i);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('editTargetsAction passes an input target (a sheet r-id or a setting) to the RPC, with the targets worked out from it', () => {
  beforeEach(() => { session.email = 'a@x.com'; rpc.mockClear(); });
  it.each([['r8', '2027-01-01'], ['roas', '2026-08-01'], ['coverage', '2027-01-01'], ['r98', '2027-01-01']])('%s', async (metric, month) => {
    const r = await editTargetsAction({changes: [{month, metric, value: 1}], reason: 'why', expectedVersion: 1});
    expect(r).toEqual({ok: true});
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0] as unknown as [string, {p_changes: {month: string; metric: string; value: number}[]; p_reason: string; p_by: string; p_expected_version: number}];
    expect(name).toBe('plan_edit_targets');
    expect(args).toMatchObject({p_reason: 'why', p_by: 'a@x.com', p_expected_version: 1});
    expect(args.p_changes).toContainEqual({month, metric, value: 1});
  });
});

describe('editTargetsAction: a change that moves nothing writes no version and says so (BHR-11 final review)', () => {
  beforeEach(() => { session.email = 'a@x.com'; rpc.mockClear(); });
  it('a setting edited when every month is closed: {ok, unchanged}, no RPC', async () => {
    const {months} = await import('./support/plan-fixture');
    saved.closes = Object.fromEntries(months.map((m) => [m, {month: m, versionId: 1}]));
    try {
      const r = await editTargetsAction({changes: [{month: months[0], metric: 'aov', value: 9}], reason: 'why', expectedVersion: 1});
      expect(r).toEqual({ok: true, unchanged: true});
      expect(rpc).not.toHaveBeenCalled();
    } finally { saved.closes = {}; }
  });
});

describe('customers and CAC are modelled: shown beside their target, never red or green', () => {
  it('are flagged and say so', () => {
    for (const id of ['customers', 'cac']) {
      const m = METRICS.find((x) => x.id === id)!;
      expect(m.modelled).toBe(true);
      expect(m.hint).toMatch(/modelled from plan assumptions/);
    }
    expect(METRICS.filter((m) => m.modelled).map((m) => m.id).sort()).toEqual(['cac', 'customers']);
  });
  it('metricStatus: a modelled value in a past month is "modelled", whether above or below target; empty still waits; the month in progress stays live', () => {
    const base = {actual: 900, target: 400, phase: 'past' as const, hasSource: true, modelled: true};
    expect(metricStatus({...base, direction: 'higher'})).toBe('modelled');
    expect(metricStatus({...base, direction: 'higher', actual: 100})).toBe('modelled');
    expect(metricStatus({...base, direction: 'lower'})).toBe('modelled');
    expect(metricStatus({...base, direction: 'lower', actual: null})).toBe('waiting');
    expect(metricStatus({...base, direction: 'lower', phase: 'current'})).toBe('live');
  });
});
