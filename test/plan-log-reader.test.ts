// BHR-10: getPlanLog, the server-only reader of plan_actuals_log for the page. It selects only the log columns, newest first, maps them with
// mapPlanLog (an unknown metric is dropped, not shown), returns [] in mock mode and null when the read fails. The Supabase client is a fake.
import {beforeEach, describe, expect, it, vi} from 'vitest';

const env = vi.hoisted(() => {
  process.env.SUPABASE_URL_ARCHIVE = 'http://127.0.0.1:1';
  process.env.SUPABASE_SERVICE_ROLE_KEY_ARCHIVE = 'test-key';
  return {calls: [] as string[], rows: [] as unknown[], error: null as null | {message: string}};
});
vi.mock('server-only', () => ({}));
vi.mock('react', async () => ({...(await vi.importActual<object>('react')), cache: (f: unknown) => f}));
vi.mock('next/cache', () => ({unstable_cache: (f: unknown) => f, revalidateTag: () => {}, updateTag: () => {}}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      const q = {
        select: (cols: string) => { env.calls.push(`${table}:${cols}`); return q; },
        order: () => q,
        in: () => q,
        range: async (from: number) => (env.error ? {data: null, error: env.error} : {data: from === 0 ? env.rows : [], error: null}),
      };
      return q;
    },
  }),
}));

import {getClosedTargets, getPlanLog, getPlanTargetChanges} from '../src/plan-data';

const months = ['2026-09-01', '2026-10-01'];
describe('getPlanLog', () => {
  beforeEach(() => { env.calls = []; env.error = null; env.rows = []; });
  it('selects only the log columns and maps the rows newest first, dropping a metric it cannot name', async () => {
    env.rows = [
      {at: '2026-12-01T00:00:00Z', actor: 'a@x.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'edit', old_value: null, new_value: '70000', reason: null},
      {at: '2026-12-03T00:00:00Z', actor: 'b@x.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'clear', old_value: '70000', new_value: null, reason: null},
      {at: '2026-12-02T00:00:00Z', actor: 'a@x.com', month: '2026-10-01', metric: 'legacy_line', action: 'edit', old_value: null, new_value: 1, reason: null},
    ];
    const log = await getPlanLog(months);
    expect(env.calls).toEqual(['plan_actuals_log:at,actor,month,metric,action,old_value,new_value,reason,meta']);
    expect(log?.map((l) => [l.actor, l.action, l.oldValue, l.newValue])).toEqual([['b@x.com', 'clear', 70000, null], ['a@x.com', 'edit', null, 70000]]);
  });
  it('a failed read is null (the page shows no log), never an empty or partial one', async () => {
    env.error = {message: 'boom'};
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await getPlanLog(months)).toBeNull();
  });
});

describe('getPlanTargetChanges (BHR-10 Slice D)', () => {
  beforeEach(() => { env.calls = []; env.error = null; env.rows = []; });
  it('reads the view\'s columns and keeps input-target changes only', async () => {
    env.rows = [
      {plan_version: 2, label: 'v2 x', reason: 'r', created_by: 'a@x.com', created_at: '2026-12-03T00:00:00Z', month: '2027-01-01', metric: 'r8', old_value: '0.05', new_value: '0.08'},
      {plan_version: 2, label: 'v2 x', reason: 'r', created_by: 'a@x.com', created_at: '2026-12-03T00:00:00Z', month: '2027-01-01', metric: 'cm1', old_value: '1', new_value: '2'},
    ];
    const out = await getPlanTargetChanges();
    expect(env.calls).toEqual(['plan_target_changes:plan_version,label,reason,created_by,created_at,month,metric,old_value,new_value,meta']);
    expect(out?.map((c) => [c.metric, c.oldValue, c.newValue])).toEqual([['r8', 0.05, 0.08]]);
  });
  it('a failed read is null (no History); a view not applied yet is [] (no target edits can exist without it)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    env.error = {message: 'boom'};
    expect(await getPlanTargetChanges()).toBeNull();
    env.error = {message: "Could not find the table 'public.plan_target_changes' in the schema cache"};
    expect(await getPlanTargetChanges()).toEqual([]);
    env.error = {message: 'relation "public.plan_target_changes" does not exist'};
    expect(await getPlanTargetChanges()).toEqual([]);
    env.error = {message: 'column plan_target_changes.old_value does not exist'}; // schema drift is a failed read, not "no edits"
    expect(await getPlanTargetChanges()).toBeNull();
  });
});

describe('getClosedTargets (BHR-10 final fix)', () => {
  beforeEach(() => { env.calls = []; env.error = null; env.rows = []; });
  const closes = {'2026-09-01': {by: 'a@x.com', at: '2026-10-02T00:00:00Z', planVersion: 1, gmv: {}}};
  it('reads the closing versions\' targets; no closed month reads nothing', async () => {
    env.rows = [{plan_version: 1, month: '2026-09-01', metric: 'r8', value: 0.05}];
    expect(await getClosedTargets(closes)).toEqual(env.rows);
    env.calls = [];
    expect(await getClosedTargets({})).toEqual([]);
    expect(env.calls).toEqual([]);
  });
  it('a failed read is null, never [] (an empty list would silently show a closed month with the newest version)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    env.error = {message: 'boom'};
    expect(await getClosedTargets(closes)).toBeNull();
  });
});
