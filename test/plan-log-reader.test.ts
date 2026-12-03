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
        range: async (from: number) => (env.error ? {data: null, error: env.error} : {data: from === 0 ? env.rows : [], error: null}),
      };
      return q;
    },
  }),
}));

import {getPlanLog} from '../src/plan-data';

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
    expect(env.calls).toEqual(['plan_actuals_log:at,actor,month,metric,action,old_value,new_value,reason']);
    expect(log?.map((l) => [l.actor, l.action, l.oldValue, l.newValue])).toEqual([['b@x.com', 'clear', 70000, null], ['a@x.com', 'edit', null, 70000]]);
  });
  it('a failed read is null (the page shows no log), never an empty or partial one', async () => {
    env.error = {message: 'boom'};
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await getPlanLog(months)).toBeNull();
  });
});
