import {createHmac} from 'node:crypto';
import {afterAll, beforeEach, describe, expect, it} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {assertLocalSupabase} from './support/local-only';

// LOCAL INTEGRATION (skipped unless pointed at the throwaway local stack from scripts/local-supabase/up.sh):
//   set -a; source scripts/local-supabase/.local-env; set +a; npx vitest run test/plan-targets-rpc-local.integration.test.ts
// RUN THE PLAN INTEGRATION FILES ONE AT A TIME (npm run test:plan-local): they share one global fact, the newest plan version (this file creates
// versions, plan-close-rpc-local expects a close to record the newest one), so parallel files can interleave.
// Creates short-lived plan versions and removes them afterwards, so the seeded plan is left as it was.
const URL_ = process.env.SB_LOCAL_URL;
const SECRET = process.env.SB_LOCAL_JWT_SECRET;
if (URL_) assertLocalSupabase(URL_);
const local = !!URL_ && !!SECRET;
const FUT = '2027-03-01'; // a future month in the seeded plan
const FUT2 = '2027-04-01';
const PAST = '2026-09-01'; // before the current month

function jwt(role: string): string {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b({alg: 'HS256', typ: 'JWT'})}.${b({role, iss: 'supabase', iat: now, exp: now + 300})}`;
  return `${body}.${createHmac('sha256', SECRET!).update(body).digest('base64url')}`;
}
const as = (role: string) => createClient(URL_!, jwt(role), {auth: {persistSession: false}});
const sb = () => as('service_role');
const newest = async () => (await sb().from('plan_versions').select('*').order('id', {ascending: false}).limit(1)).data![0];
// Paged and ordered: PostgREST caps a read at 1000 rows and the synthetic plan has more (BHR-10 added the sheet's input rows).
const targets = async (v: number) => {
  const out: {month: string; metric: string; value: number}[] = [];
  for (let from = 0; ; from += 1000) {
    const page = (await sb().from('plan_targets').select('month,metric,value').eq('plan_version', v).order('month').order('metric').range(from, from + 999)).data ?? [];
    out.push(...page);
    if (page.length < 1000) return out;
  }
};
const edit = async (changes: unknown, reason: string | null = 'new Lazada pricing', by: string | null = 'a@x.com', expected?: number) =>
  sb().rpc('plan_edit_targets', {p_changes: changes, p_reason: reason, p_by: by, p_expected_version: expected ?? (await newest()).id});
// The base plan is the OLDEST version: the loaded workbook plan, or the synthetic one (scripts/local-supabase/seed-plan-synthetic.sql) on a clean stack.
const SEED_ID = async () => (await sb().from('plan_versions').select('id').order('id', {ascending: true}).limit(1)).data![0].id as number;
const cleanup = async () => {
  await sb().from('plan_month_closes').delete().like('closed_by', 'probe-%');
  const seed = await SEED_ID();
  const extra = (await sb().from('plan_versions').select('id').gt('id', seed).not('label', 'like', 'close-probe-%')).data ?? [];
  for (const v of extra) { await sb().from('plan_targets').delete().eq('plan_version', v.id); await sb().from('plan_versions').delete().eq('id', v.id); }
};

describe.skipIf(!local)('plan_edit_targets on the local stack', () => {
  beforeEach(cleanup);
  afterAll(cleanup);

  it('a future-month edit with a reason makes a new version (who, when, reason), copies every other target and keeps the old version', async () => {
    const old = await newest();
    const oldRows = await targets(old.id);
    const r = await edit([{month: FUT, metric: 'r8', value: 123456}], '  Lazada fees went up  ', 'boss@x.com');
    expect(r.error).toBeNull();
    const nv = await newest();
    expect(nv.id).toBeGreaterThan(old.id);
    expect(nv).toMatchObject({reason: 'Lazada fees went up', created_by: 'boss@x.com'});
    expect(nv.created_at).toBeTruthy();
    expect(await targets(old.id)).toEqual(oldRows); // the old version is untouched
    const rows = await targets(nv.id);
    expect(rows).toHaveLength(oldRows.length);
    const val = (set: typeof rows, m: string, k: string) => Number(set.find((x) => x.month === m && x.metric === k)!.value);
    expect(val(rows, FUT, 'r8')).toBe(123456);
    expect(val(rows, FUT, 'r10')).toBe(val(oldRows, FUT, 'r10')); // copied
    expect(val(rows, FUT2, 'r8')).toBe(val(oldRows, FUT2, 'r8'));
    expect(val(rows, FUT, 'gmv_total')).toBe(val(oldRows, FUT, 'gmv_total')); // the RPC writes what it is sent: the server action recalculates (BHR-11)
  });

  it('rejects a missing or blank reason and writes nothing', async () => {
    const before = (await newest()).id;
    for (const reason of [null, '', '   ']) expect((await edit([{month: FUT, metric: 'r10', value: 1}], reason)).error?.message).toBe('reason_required');
    expect((await newest()).id).toBe(before);
  });

  it('rejects a closed month, whole batch included', async () => {
    const seed = await SEED_ID();
    await sb().from('plan_month_closes').insert({month: FUT2, plan_version: seed, closed_by: 'probe-closer'});
    const before = (await newest()).id;
    const r = await edit([{month: FUT, metric: 'r10', value: 1}, {month: FUT2, metric: 'r10', value: 2}]);
    expect(r.error?.message).toBe('month_closed');
    expect((await newest()).id).toBe(before);
  });

  it('a closed month stays judged against the version recorded at close, whatever later versions say', async () => {
    const seed = await SEED_ID();
    await sb().from('plan_month_closes').insert({month: FUT2, plan_version: seed, closed_by: 'probe-closer'});
    expect((await edit([{month: FUT, metric: 'r10', value: 9}])).error).toBeNull();
    const close = (await sb().from('plan_month_closes').select('plan_version').eq('month', FUT2).single()).data!;
    expect(close.plan_version).toBe(seed);
    const keep = await targets(seed);
    expect(keep.find((x) => x.month === FUT && x.metric === 'r10')!.value).not.toBe(9); // the version it closed under still has the old number
  });

  it('rejects an unknown target, a month outside the plan, a stale version, a bad month, a non-number, an empty list and a meta that is not an object', async () => {
    const before = (await newest()).id;
    expect((await edit([{month: FUT, metric: 'nope', value: 1}])).error?.message).toBe('unknown_target');
    expect((await edit([{month: '2031-01-01', metric: 'r10', value: 1}])).error?.message).toBe('unknown_target');
    expect((await edit([{month: FUT, metric: 'r10', value: 1}], 'why', 'a@x.com', before - 1)).error?.message).toBe('stale_version');
    expect((await sb().rpc('plan_edit_targets', {p_changes: [{month: FUT, metric: 'r10', value: 1}], p_reason: 'x', p_by: 'x', p_expected_version: before, p_meta: [1]})).error?.message).toBe('invalid_meta');
    expect((await edit([{month: '2027-03-15', metric: 'r10', value: 1}])).error?.message).toBe('invalid_month');
    expect((await edit([{month: FUT, metric: 'r10', value: 'x'}])).error?.message).toBe('invalid_change');
    expect((await edit([])).error?.message).toBe('no_changes');
    expect((await newest()).id).toBe(before);
  });

  it('two editors racing from the same version: one wins, the other gets stale_version, exactly one new version', async () => {
    const before = (await newest()).id;
    const rs = await Promise.all([edit([{month: FUT, metric: 'r10', value: 1}], 'a', 'a@x.com', before), edit([{month: FUT, metric: 'r10', value: 2}], 'b', 'b@x.com', before)]);
    expect(rs.filter((r) => !r.error)).toHaveLength(1);
    expect(rs.filter((r) => r.error)[0].error?.message).toBe('stale_version');
    expect((await sb().from('plan_versions').select('id').gt('id', before)).data).toHaveLength(1);
  });

  it('a version a closed month points at cannot be deleted (restrict), and anon / authenticated cannot call the RPC', async () => {
    const seed = await SEED_ID();
    await sb().from('plan_month_closes').insert({month: FUT2, plan_version: seed, closed_by: 'probe-closer'});
    expect((await sb().from('plan_versions').delete().eq('id', seed)).error).not.toBeNull();
    for (const role of ['anon', 'authenticated']) {
      const r = await as(role).rpc('plan_edit_targets', {p_changes: [{month: FUT, metric: 'r10', value: 1}], p_reason: 'x', p_by: 'x', p_expected_version: seed});
      expect(r.error, role).not.toBeNull();
    }
  });

  it('BHR-10 Slice D: every sheet input target can be edited one cell at a time (driver, itemised line, ROAS)', async () => {
    for (const metric of ['r8', 'r33', 'roas', 'inv_purchases']) {
      expect((await edit([{month: FUT, metric, value: 7}])).error, metric).toBeNull();
      const rows = await targets((await newest()).id);
      expect(Number(rows.find((x) => x.month === FUT && x.metric === metric)!.value), metric).toBe(7);
    }
  });

  it('a setting is written to every OPEN month of the new version (BHR-11: a closed month keeps its value); the version a month closed under keeps the old value', async () => {
    const seed = await SEED_ID();
    await sb().from('plan_month_closes').insert({month: PAST, plan_version: seed, closed_by: 'probe-closer'});
    const old = await targets(seed);
    const r = await edit([{month: PAST, metric: 'coverage', value: 2.25}]); // any month is accepted for a setting: it has none
    expect(r.error).toBeNull();
    const rows = await targets((await newest()).id);
    const cov = rows.filter((x) => x.metric === 'coverage');
    expect(cov.length).toBeGreaterThan(1);
    for (const x of cov) expect(Number(x.value), x.month).toBe(x.month === PAST ? Number(old.find((o) => o.month === PAST && o.metric === 'coverage')!.value) : 2.25);
    expect(rows.filter((x) => x.metric !== 'coverage')).toEqual(old.filter((x) => x.metric !== 'coverage')); // nothing else moved
    expect(await targets(seed)).toEqual(old); // the closed month is judged against this one
    expect((await edit([{month: FUT, metric: 'r98', value: 1}])).error).toBeNull(); // a static input (market sizing) is a setting too
  });

  it('BHR-11: any sheet target may be written (the server action sends the formula targets it worked out), in a past open month too; a missing cell is inserted', async () => {
    const before = await targets((await newest()).id);
    const missing = ['r58', 'r103'].find((m) => !before.some((x) => x.month === FUT && x.metric === m)) ?? 'r58';
    const r = await edit([{month: PAST, metric: 'r10', value: 0.4}, {month: FUT, metric: 'gmv_total', value: 99}, {month: FUT, metric: 'cm1', value: 42}, {month: FUT, metric: missing, value: 0.5}]);
    expect(r.error).toBeNull();
    const rows = await targets((await newest()).id);
    const val = (m: string, k: string) => Number(rows.find((x) => x.month === m && x.metric === k)?.value);
    expect([val(PAST, 'r10'), val(FUT, 'gmv_total'), val(FUT, 'cm1'), val(FUT, missing)]).toEqual([0.4, 99, 42, 0.5]);
  });

  it('BHR-11: the meta (what the person typed) is kept on the version and shown by plan_target_changes; a four-argument call (the app before BHR-11) still works', async () => {
    const meta = {line: 56, side: 'target', month: FUT, value: 60000, before: 55000, achieved: 60000};
    expect((await sb().rpc('plan_edit_targets', {p_changes: [{month: FUT, metric: 'r8', value: 0.33}], p_reason: 'probe', p_by: 'probe@x.com', p_expected_version: (await newest()).id, p_meta: meta})).error).toBeNull();
    const v = await newest();
    expect(v.meta).toEqual(meta);
    const {data} = await sb().from('plan_target_changes').select('metric,meta').eq('plan_version', v.id);
    expect(data).toEqual([{metric: 'r8', meta}]);
    expect((await edit([{month: FUT, metric: 'r8', value: 0.34}])).error).toBeNull(); // no p_meta
    expect((await newest()).meta).toBeNull();
  });

  it('plan_target_changes lists what each version changed (old -> new, who, why), one row per changed cell; anon / authenticated read nothing', async () => {
    expect((await edit([{month: FUT, metric: 'r8', value: 4242}], 'probe reason', 'probe@x.com'))).toMatchObject({error: null});
    const v = (await newest()).id;
    const {data, error} = await sb().from('plan_target_changes').select('*').eq('plan_version', v);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({month: FUT, metric: 'r8', created_by: 'probe@x.com', reason: 'probe reason'});
    expect(Number(data![0].new_value)).toBe(4242);
    expect(Number(data![0].old_value)).not.toBe(4242);
    for (const role of ['anon', 'authenticated']) {
      const r = await as(role).from('plan_target_changes').select('*').limit(1);
      expect(r.error !== null || (r.data ?? []).length === 0, role).toBe(true);
    }
  });
});
