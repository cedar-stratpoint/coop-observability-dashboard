import {createHmac} from 'node:crypto';
import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {assertLocalSupabase} from './support/local-only';

// LOCAL INTEGRATION, BHR-11 Task 3 (skipped unless pointed at the throwaway local stack; npm run test:plan-local): the whole target save path. The real
// server action reads the newest version from the local database (getPlanForSave), works the targets out, and writes ONE new version through the real
// plan_edit_targets; History's Revert goes back through the same action and recomputes. Only the sign-in is faked. Versions it makes are removed after.
const URL_ = process.env.SB_LOCAL_URL;
const SECRET = process.env.SB_LOCAL_JWT_SECRET;
if (URL_) assertLocalSupabase(URL_);
const local = !!URL_ && !!SECRET && !!process.env.SUPABASE_URL_ARCHIVE;

vi.mock('server-only', () => ({}));
vi.mock('react', async () => ({...(await vi.importActual<object>('react')), cache: (f: unknown) => f}));
vi.mock('next/cache', () => ({revalidatePath: vi.fn(), updateTag: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (f: unknown) => f}));
vi.mock('@/auth', () => ({auth: async () => ({user: {email: 'probe-saver@x.com'}})}));
vi.mock('@/src/dev-auth', () => ({devSessionWithMemberships: () => null}));
vi.mock('@/src/company', async () => ({...(await vi.importActual<typeof import('../src/company')>('../src/company')), fetchMemberships: async () => [{companyId: null, role: 'coop_admin'}]}));

import {editTargetsAction} from '../src/plan-actions';
import {getPlanForSave, getPlanTargetChanges} from '../src/plan-data';
import {planTargetSave} from '../src/plan-save';
import {targetHistoryItems, targetRevertPayload} from '../src/plan-history';
import {recomputeTargets} from '../src/plan-model';
import {SHEET_TARGET_IDS} from '../src/plan-sheet';
import {inputs} from './support/plan-fixture';

function jwt(role: string): string {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b({alg: 'HS256', typ: 'JWT'})}.${b({role, iss: 'supabase', iat: now, exp: now + 300})}`;
  return `${body}.${createHmac('sha256', SECRET!).update(body).digest('base64url')}`;
}
const sb = () => createClient(URL_!, jwt('service_role'), {auth: {persistSession: false}});
const newest = async () => (await sb().from('plan_versions').select('*').order('id', {ascending: false}).limit(1)).data![0];
const FUT = '2027-03-01', CLOSED = '2027-06-01';
let start = 0, sane = 0;
const dropAfter = async (id: number) => {
  await sb().from('plan_month_closes').delete().like('closed_by', 'probe-%');
  const extra = (await sb().from('plan_versions').select('id').gt('id', id)).data ?? [];
  for (const v of extra) { await sb().from('plan_targets').delete().eq('plan_version', v.id); await sb().from('plan_versions').delete().eq('id', v.id); }
};
/**
 * The seeded synthetic plan holds made-up numbers that are no plan (growth of 100 × n %): first a version with sane inputs (test/support/plan-fixture.ts,
 * its last month repeated) and every formula target as the workbook's formulas give them, written straight through the RPC. The saves start from it.
 */
async function saneVersion(): Promise<number> {
  const months = ((await getPlanForSave())!).plan.months;
  const fx = inputs();
  const targets: Record<string, (number | null)[]> = {};
  for (const [id, series] of Object.entries(fx)) targets[id] = months.map((_, i) => (['gmv_marketplace', 'gmv_website'].includes(id) && i > 0 ? null : series[Math.min(i, series.length - 1)] ?? 0)); // a blank input is written as 0: the seeded one would stay otherwise
  const all = recomputeTargets({months, targets});
  const changes = SHEET_TARGET_IDS.flatMap((id) => months.flatMap((month, i) => (all[id]?.[i] == null ? [] : [{month, metric: id, value: all[id][i] as number}])));
  const {error} = await sb().rpc('plan_edit_targets', {p_changes: changes, p_reason: 'probe: sane base', p_by: 'probe-seed@x.com', p_expected_version: (await newest()).id});
  if (error) throw new Error(error.message);
  return (await newest()).id;
}

describe.skipIf(!local)('the target save path on the local stack (action -> recompute -> plan_edit_targets -> History Revert)', () => {
  beforeAll(async () => { start = (await newest()).id; sane = await saneVersion(); });
  beforeEach(async () => dropAfter(sane));
  afterAll(async () => dropAfter(start));

  it('one save = one version that agrees with its own formulas in every open month; a closed month is left as it was; the typed cell is kept with before / after', async () => {
    const base = await newest();
    await sb().from('plan_month_closes').insert({month: CLOSED, plan_version: base.id, closed_by: 'probe-closer'});
    const baseRows = (await sb().from('plan_targets').select('metric,value').eq('plan_version', base.id).eq('month', CLOSED)).data ?? [];
    const r = await editTargetsAction({changes: [{month: FUT, metric: 'r8', value: 0.42}], reason: 'probe: growth up', expectedVersion: base.id, typed: {line: 48, side: 'target', month: FUT, value: 1}});
    expect(r).toEqual({ok: true});
    const v = await newest();
    expect(v.id).toBeGreaterThan(base.id);
    expect((await sb().from('plan_versions').select('id').gt('id', base.id)).data).toHaveLength(1); // one save = one version
    expect(v).toMatchObject({reason: 'probe: growth up', created_by: 'probe-saver@x.com'});
    expect(v.meta).toMatchObject({line: 48, side: 'target', month: FUT, value: 1});
    expect(typeof v.meta.before === 'number' && typeof v.meta.achieved === 'number' && v.meta.achieved !== v.meta.before).toBe(true);
    const loaded = (await getPlanForSave())!;
    expect(loaded.plan.versionId).toBe(v.id);
    expect(loaded.plan.targets.r8[loaded.plan.months.indexOf(FUT)]).toBe(0.42);
    // Re-typing the same input finds nothing left to write: every target of the new version already follows the formulas.
    expect(planTargetSave(loaded.plan, loaded.closes, [{month: FUT, metric: 'r8', value: 0.42}])).toMatchObject({ok: true, writes: []});
    // The closed month: the new version holds exactly what the base version held there.
    const now = (await sb().from('plan_targets').select('metric,value').eq('plan_version', v.id).eq('month', CLOSED)).data ?? [];
    const byMetric = (rows: {metric: string; value: number}[]) => Object.fromEntries(rows.map((x) => [x.metric, Number(x.value)]));
    expect(byMetric(now)).toEqual(byMetric(baseRows));
    // Nothing before Jan'27 moved: the restock plug's buffer month (Jan'27) reads COGS two months on, so it is the earliest a Mar'27 change reaches.
    const changes = (await sb().from('plan_target_changes').select('month,metric').eq('plan_version', v.id)).data ?? [];
    expect(changes.length).toBeGreaterThan(1);
    expect(changes.filter((c) => c.month < '2027-01-01' || c.month === CLOSED)).toEqual([]);
  });

  it('a stale version is refused and writes nothing', async () => {
    const base = await newest();
    expect((await editTargetsAction({changes: [{month: FUT, metric: 'r8', value: 0.3}], reason: 'probe', expectedVersion: base.id - 1})).ok).toBe(false);
    expect((await newest()).id).toBe(base.id);
  });

  it('History: one entry for the save; Revert writes the input back and the server recomputes every target from it', async () => {
    const base = await newest();
    const before = (await getPlanForSave())!.plan;
    const i = before.months.indexOf(FUT);
    expect((await editTargetsAction({changes: [{month: FUT, metric: 'r8', value: 0.5}], reason: 'probe', expectedVersion: base.id})).ok).toBe(true);
    const saved = (await newest()).id;
    const all = (await getPlanTargetChanges())!;
    const items = targetHistoryItems(all, {}, '2026-12', before.months).filter((x) => x.key.startsWith(`v${saved}|`));
    expect(all.filter((c) => c.planVersion === saved).length).toBeGreaterThan(1); // the version holds the formula targets it moved too
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({what: expect.stringMatching(/target · Mar'27$/), revertible: true, superseded: false, adjusted: null}); // the input only: no formula target listed
    const p = targetRevertPayload(items[0], () => 0.5, saved, '2026-12')!;
    expect(p.changes).toEqual([{month: FUT, metric: 'r8', value: before.targets.r8[i]}]);
    expect((await editTargetsAction(p)).ok).toBe(true);
    const after = (await getPlanForSave())!.plan;
    expect(after.versionId).toBeGreaterThan(saved);
    expect(after.targets.r8[i]).toBe(before.targets.r8[i]);
    // The formula targets come back as the formulas give them from the reverted input (not copies of the edited version's values).
    expect(planTargetSave(after, {}, [{month: FUT, metric: 'r8', value: before.targets.r8[i] as number}])).toMatchObject({ok: true, writes: []});
  });
});
