import {describe, it, expect} from 'vitest';
import {fixLeadWith, validateFix} from '../src/spin-leads-fix';

describe('validateFix', () => {
  it('normalises the handle (no @, lower case)', () => {
    expect(validateFix(' @Bea.Santos ', 'bea_santo')).toEqual({ok: true, handle: 'bea.santos'});
  });
  it('empty clears the fix', () => {
    expect(validateFix('  ', 'bea')).toEqual({ok: true, handle: null});
    expect(validateFix('@', 'bea')).toEqual({ok: true, handle: null});
  });
  it('the same as the original clears the fix', () => {
    expect(validateFix('@BEA', 'bea')).toEqual({ok: true, handle: null});
    expect(validateFix('bea', '@Bea')).toEqual({ok: true, handle: null});
  });
  it('refuses a handle Instagram would not allow', () => {
    for (const bad of ['has space', 'a'.repeat(31), 'bad-dash', 'emoji😀']) {
      expect(validateFix(bad, 'bea')).toEqual({ok: false, error: 'That is not a valid Instagram handle (letters, numbers, dots and underscores, up to 30).'});
    }
  });
});

describe('fixLeadWith', () => {
  const mk = (over: Partial<Parameters<typeof fixLeadWith>[0]> = {}) => {
    const calls: unknown[][] = [];
    const deps = {
      actor: async () => 'me@x.com',
      original: async () => ({found: true as const, instagram: 'bea' as string | null}),
      update: async (id: string, patch: Record<string, unknown>) => { calls.push([id, patch]); return null; },
      now: () => '2026-12-01T00:00:00.000Z',
      ...over,
    };
    return {deps, calls};
  };

  it('writes the handle, the actor and the time', async () => {
    const {deps, calls} = mk();
    expect(await fixLeadWith(deps, 'L1', '@Bea.S')).toEqual({ok: true, handle: 'bea.s'});
    expect(calls).toEqual([['L1', {instagram_fixed: 'bea.s', fixed_by: 'me@x.com', fixed_at: '2026-12-01T00:00:00.000Z'}]]);
  });
  it('clears all three columns for an empty or unchanged handle', async () => {
    for (const raw of ['', '@bea']) {
      const {deps, calls} = mk();
      expect(await fixLeadWith(deps, 'L1', raw)).toEqual({ok: true, handle: null});
      expect(calls).toEqual([['L1', {instagram_fixed: null, fixed_by: null, fixed_at: null}]]);
    }
  });
  it('needs a session and never writes without one', async () => {
    const {deps, calls} = mk({actor: async () => null});
    expect(await fixLeadWith(deps, 'L1', 'x')).toEqual({ok: false, error: 'Sign in again to fix a handle.'});
    expect(calls).toEqual([]);
  });
  it('rejects an invalid handle before writing', async () => {
    const {deps, calls} = mk();
    expect((await fixLeadWith(deps, 'L1', 'no good')).ok).toBe(false);
    expect(calls).toEqual([]);
  });
  it('says so when the lead is gone', async () => {
    const {deps, calls} = mk({original: async () => ({found: false as const})});
    expect(await fixLeadWith(deps, 'L1', 'x')).toEqual({ok: false, error: 'That lead was not found. Refresh the page.'});
    expect(calls).toEqual([]);
  });
  it('names the SQL file when the columns are missing', async () => {
    const {deps} = mk({update: async () => ({message: 'column "instagram_fixed" does not exist', code: '42703'})});
    const r = await fixLeadWith(deps, 'L1', 'x');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/not set up yet.*spin_wheel_leads_fixes\.sql.*Nothing was saved\./);
  });
  it('reports any other database error without leaking it', async () => {
    const {deps} = mk({update: async () => ({message: 'boom secret'})});
    const r = await fixLeadWith(deps, 'L1', 'x');
    expect(!r.ok && r.error).toBe('Saving the handle failed. Nothing was saved.');
  });
});
