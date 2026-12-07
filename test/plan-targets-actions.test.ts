import {beforeEach, describe, expect, it, vi} from 'vitest';

// The target action is a real gate: a non-editor writes NOTHING; bad input never reaches the database; the RPC's codes become words.
const session = vi.hoisted(() => ({email: 'a@x.com' as string | null}));
const memberships = vi.hoisted(() => ({rows: [] as Array<{companyId: string | null; role: string; status?: string}>}));
const rpc = vi.hoisted(() => vi.fn(async () => ({error: null as null | {message: string}})));
const revalidatePath = vi.hoisted(() => vi.fn());
const updateTag = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({revalidatePath, updateTag, unstable_cache: (f: unknown) => f}));
vi.mock('@/auth', () => ({auth: async () => (session.email ? {user: {email: session.email}} : null)}));
vi.mock('@/src/dev-auth', () => ({devSessionWithMemberships: () => null}));
vi.mock('@/src/company', async () => ({...(await vi.importActual<typeof import('../src/company')>('../src/company')), fetchMemberships: async () => memberships.rows}));
// BHR-11: the action loads the stored version itself (getPlanForSave). Here: the synthetic plan (test/support/plan-fixture.ts) with every formula target
// stored as the workbook's formulas give it, so a version agrees with itself; `loaded` is what the next getPlanForSave returns.
const loaded = vi.hoisted(() => ({value: null as unknown}));
vi.mock('../src/plan-data', () => ({planClient: () => ({rpc}), getGmvActuals: vi.fn(), PLAN_TAG: 'plan-report', getPlanForSave: async () => loaded.value}));

import {editTargetsAction} from '../src/plan-actions';
import {planFixture, months} from './support/plan-fixture';
import {recomputeTargets} from '../src/plan-model';
import {planTargetSave} from '../src/plan-save';
import type {ClosedMonth} from '../src/plan-compute';

const stored = () => ({months, versionId: 4, targets: recomputeTargets(planFixture())});
const JAN = '2027-01-01';
const edit = {changes: [{month: JAN, metric: 'r8', value: 0.15}], reason: 'new Lazada pricing', expectedVersion: 4};
type Args = {p_changes: {month: string; metric: string; value: number}[]; p_reason: string; p_by: string; p_expected_version: number; p_meta?: Record<string, unknown>};
const sent = (): Args => (rpc.mock.calls[0] as unknown as [string, Args])[1];

beforeEach(() => {
  session.email = 'a@x.com'; memberships.rows = [{companyId: null, role: 'coop_admin'}]; rpc.mockClear(); rpc.mockResolvedValue({error: null}); revalidatePath.mockClear(); updateTag.mockClear();
  loaded.value = {plan: stored(), closes: {}};
});

describe('editTargetsAction', () => {
  it('an admin saves through the one RPC with their email and the trimmed reason', async () => {
    expect(await editTargetsAction({...edit, reason: '  new Lazada pricing '})).toEqual({ok: true});
    expect(rpc).toHaveBeenCalledTimes(1);
    expect((rpc.mock.calls[0] as unknown as [string])[0]).toBe('plan_edit_targets');
    expect(sent()).toMatchObject({p_reason: 'new Lazada pricing', p_by: 'a@x.com', p_expected_version: 4});
    expect(sent()).not.toHaveProperty('p_meta'); // no typed cell: the RPC is called as before BHR-11
    expect(revalidatePath).toHaveBeenCalledWith('/health-report');
    expect(updateTag).toHaveBeenCalledWith('plan-report'); // the cached plan read is expired, so the next load sees the new version
  });
  it('a Zoomy company admin may too', async () => {
    memberships.rows = [{companyId: 'zoomy', role: 'company_admin'}];
    expect((await editTargetsAction(edit)).ok).toBe(true);
  });
  it.each([
    ['a store manager', [{companyId: 'zoomy', role: 'store_manager'}]], ['a viewer', [{companyId: 'zoomy', role: 'analyst'}]],
    ['another company admin', [{companyId: 'goldline', role: 'company_admin'}]], ['a suspended admin', [{companyId: null, role: 'coop_admin', status: 'suspended'}]], ['no membership', []],
  ])('%s writes nothing', async (_n, rows) => {
    memberships.rows = rows;
    expect((await editTargetsAction(edit)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('signed out writes nothing', async () => { session.email = null; expect((await editTargetsAction(edit)).ok).toBe(false); expect(rpc).not.toHaveBeenCalled(); });
  it.each([
    ['no reason', {...edit, reason: ''}], ['a blank reason', {...edit, reason: '   '}], ['a non-string reason', {...edit, reason: 5 as unknown as string}], ['a reason over 500 characters', {...edit, reason: 'x'.repeat(501)}],
    ['no changes', {...edit, changes: []}], ['changes that are not a list', {...edit, changes: 'x' as unknown as []}],
    ['a bad month', {...edit, changes: [{month: '2027-01-15', metric: 'r8', value: 1}]}],
    ['an unknown metric', {...edit, changes: [{month: JAN, metric: 'nope', value: 1}]}],
    ['Total GMV (calculated)', {...edit, changes: [{month: JAN, metric: 'gmv_total', value: 1}]}],
    ['a formula target sent as a number (CM1): the client never sends computed numbers', {...edit, changes: [{month: JAN, metric: 'cm1', value: 1}]}],
    ['NaN', {...edit, changes: [{month: JAN, metric: 'r8', value: NaN}]}],
    ['a string value', {...edit, changes: [{month: JAN, metric: 'r8', value: '1' as unknown as number}]}],
    ['an unreadable typed cell', {...edit, typed: {line: 56, side: 'sideways', month: JAN, value: 1}}], ['a typed cell with no value row', {...edit, typed: {line: 2, side: 'actual', month: JAN, value: 1}}],
    ['a missing version', {...edit, expectedVersion: undefined as unknown as number}],
  ])('rejects %s before the RPC', async (_n, input) => { expect((await editTargetsAction(input)).ok).toBe(false); expect(rpc).not.toHaveBeenCalled(); });
  it.each([
    ['month_closed', /closed/], ['reason_required', /why/i], ['stale_version', /Someone else/], ['unknown_target', /not in the plan/i], ['calculated_target', /calculated/i],
  ])('the RPC code %s becomes words (closed month and missing reason are rejected)', async (code, re) => {
    rpc.mockResolvedValue({error: {message: code}});
    const r = await editTargetsAction(edit);
    expect(r.ok).toBe(false);
    expect((r as {error: string}).error).toMatch(re);
  });
  it('a stale version refreshes the page', async () => {
    rpc.mockResolvedValue({error: {message: 'stale_version'}});
    await editTargetsAction(edit);
    expect(revalidatePath).toHaveBeenCalledWith('/health-report');
  });
});

describe('BHR-11: the server works the targets out; the client sends inputs only', () => {
  it('writes the input and every formula target that moved (this month and later), exactly what planTargetSave works out', async () => {
    expect((await editTargetsAction(edit)).ok).toBe(true);
    const want = planTargetSave(stored(), {}, edit.changes);
    expect(want.ok).toBe(true);
    expect(sent().p_changes).toEqual((want as {writes: unknown[]}).writes);
    const ids = new Set(sent().p_changes.map((c) => c.metric));
    for (const id of ['r8', 'gmv_marketplace', 'gmv_total', 'r52', 'cogs', 'cm1', 'ebitda', 'cash']) expect(ids, id).toContain(id);
    // Before the edited month only last month's forward coverage moves (it reads next month's COGS); nothing earlier.
    expect(sent().p_changes.filter((c) => c.month < JAN).map((c) => `${c.month} ${c.metric}`).sort()).toEqual([`${months[4]} r84`, `${months[4]} r85`].filter((k) => sent().p_changes.some((c) => `${c.month} ${c.metric}` === k)));
    expect(sent().p_changes.some((c) => c.month === months[4] && c.metric === 'r84')).toBe(true);
    expect(sent().p_changes).toContainEqual({month: JAN, metric: 'r8', value: 0.15});
  });
  it('a past open month can be changed (every month that is not closed)', async () => {
    expect((await editTargetsAction({...edit, changes: [{month: months[0], metric: 'r24', value: 0.25}]})).ok).toBe(true);
    expect(sent().p_changes).toContainEqual({month: months[0], metric: 'r24', value: 0.25});
  });
  it('a closed month is refused, and never written when an earlier change ripples through it; later months carry on from its closed values', async () => {
    const closes: Record<string, ClosedMonth> = {[months[6]]: {by: 'a', at: 'x', planVersion: 3, gmv: {}}};
    loaded.value = {plan: stored(), closes};
    const r = await editTargetsAction({...edit, changes: [{month: months[6], metric: 'r8', value: 0.2}]});
    expect(r).toEqual({ok: false, error: expect.stringMatching(/closed/)});
    expect(rpc).not.toHaveBeenCalled();
    expect((await editTargetsAction(edit)).ok).toBe(true); // Jan'27 = months[5], ripples into Feb'27 (closed) and later
    expect(sent().p_changes.some((c) => c.month === months[6])).toBe(false);
    expect(sent().p_changes.some((c) => c.month === months[7] && c.metric === 'cash')).toBe(true);
  });
  it('a setting is written to every open month, never a closed one', async () => {
    loaded.value = {plan: stored(), closes: {[months[0]]: {by: 'a', at: 'x', planVersion: 3, gmv: {}}}};
    expect((await editTargetsAction({...edit, changes: [{month: JAN, metric: 'aov', value: 1_500}]})).ok).toBe(true);
    const aov = sent().p_changes.filter((c) => c.metric === 'aov');
    expect(aov.map((c) => c.month)).toEqual(months.slice(1));
  });
  it('a stale version is refused before anything is worked out, and the page refreshes', async () => {
    const r = await editTargetsAction({...edit, expectedVersion: 3});
    expect(r).toEqual({ok: false, error: expect.stringMatching(/Someone else/)});
    expect(rpc).not.toHaveBeenCalled();
    expect(updateTag).toHaveBeenCalledWith('plan-report');
    expect(revalidatePath).toHaveBeenCalledWith('/health-report');
  });
  it('a stepped driver is typed over in a later month: that month and the months after it move, never an earlier one', async () => {
    expect(await editTargetsAction({...edit, changes: [{month: JAN, metric: 'r24', value: 0.2}]})).toEqual({ok: true});
    const c = sent().p_changes;
    expect(c).toContainEqual({month: JAN, metric: 'r24', value: 0.2});
    expect(c.filter((x) => x.metric === 'r24').map((x) => x.month)).toEqual(months.slice(5)); // the fixture's step is 0: every later month follows
    // Before Jan'27 only Dec'26's forward coverage moves: it reads next month's COGS, as the workbook's does.
    expect(c.filter((x) => x.month < JAN).map((x) => [x.month, x.metric])).toEqual([[months[4], 'r84']]);
  });
  it('the version stores the months typed over (meta.pins, worked out on the server); the next save keeps them where they are', async () => {
    expect((await editTargetsAction({...edit, changes: [{month: months[7], metric: 'r24', value: 0.2}]})).ok).toBe(true);
    const pins = (sent().p_meta as {pins: Record<string, Record<string, number>>}).pins;
    expect(Object.keys(pins)).toEqual(['r24']);
    expect(Object.keys(pins.r24)).toEqual([months[7]]);
    expect(sent().p_meta).not.toHaveProperty('line'); // nothing typed into a result: pins only
    // The next version as the RPC stores it: the writes on top, with that meta. Typing an earlier month leaves month 7 alone.
    const v = stored();
    for (const c of sent().p_changes) v.targets[c.metric][months.indexOf(c.month)] = c.value;
    loaded.value = {plan: {...v, versionId: 5, pins}, closes: {}};
    rpc.mockClear();
    expect((await editTargetsAction({...edit, expectedVersion: 5, changes: [{month: JAN, metric: 'r24', value: 0.25}]})).ok).toBe(true);
    expect(sent().p_changes.some((c) => c.metric === 'r24' && c.month >= months[7])).toBe(false);
    expect(Object.keys((sent().p_meta as {pins: Record<string, Record<string, number>>}).pins.r24).sort()).toEqual([JAN, months[7]]);
  });
  it('a formula cell is still refused (the website share after its first month)', async () => {
    const r = await editTargetsAction({...edit, changes: [{month: JAN, metric: 'r46', value: 0.2}]});
    expect(r).toEqual({ok: false, error: expect.stringMatching(/calculated/)});
    expect(rpc).not.toHaveBeenCalled();
  });
  it('Marketplace GMV: its first month is an input, a later month is a formula', async () => {
    expect((await editTargetsAction({...edit, changes: [{month: months[0], metric: 'gmv_marketplace', value: 120_000}]})).ok).toBe(true);
    rpc.mockClear();
    expect((await editTargetsAction({...edit, changes: [{month: JAN, metric: 'gmv_marketplace', value: 120_000}]})).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('a change that would leave a target with no value (a ROAS of 0 divides by zero) is refused with the line named', async () => {
    const r = await editTargetsAction({...edit, changes: [{month: months[0], metric: 'roas', value: 0}]});
    expect(r).toEqual({ok: false, error: expect.stringMatching(/Marketplace ad spend with no value/)});
    expect(rpc).not.toHaveBeenCalled();
  });
  it('a change that moves nothing makes no version, and says so (the page shows "Nothing changed", no Undo)', async () => {
    expect(await editTargetsAction({...edit, changes: [{month: JAN, metric: 'r8', value: 0.1}]})).toEqual({ok: true, unchanged: true});
    expect(rpc).not.toHaveBeenCalled();
  });
  it('the plan cannot be read: nothing is saved', async () => {
    loaded.value = null;
    expect((await editTargetsAction(edit)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('a typed computed cell is stored with what it held before and holds now, worked out on the server (never the browser\'s numbers)', async () => {
    const before = stored().targets.cm1[5] as number;
    expect((await editTargetsAction({...edit, changes: [{month: months[0], metric: 'r24', value: 0.25}],
      typed: {line: 56, side: 'target', month: JAN, value: 12_345, before: 1, achieved: 2}})).ok).toBe(true);
    const meta = sent().p_meta!;
    expect(meta).toMatchObject({line: 56, side: 'target', month: JAN, value: 12_345, before});
    const after = sent().p_changes.find((c) => c.metric === 'cm1' && c.month === JAN)!.value;
    expect(meta.achieved).toBe(after);
    expect(meta.before).not.toBe(1);
  });
});
