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

// RET-19 fix wave Q1: the "not set up" message names the SQL file of the column that is really missing.
import {missingColumnName, spinLeadsNotSetUp} from '../src/supabase-errors';
import {addLeadWith as addWith, ADD_NOT_SET_UP as ADD_MSG} from '../src/spin-leads-add';
describe('missing column -> the right SQL file', () => {
  it.each([
    ['column "name" does not exist', 'name'],
    ['column spin_wheel_leads.added_by does not exist', 'added_by'],
    ["Could not find the 'instagram_fixed' column of 'spin_wheel_leads' in the schema cache", 'instagram_fixed'],
    ['no idea', null],
  ])('parses %s', (message, col) => expect(missingColumnName({message})).toBe(col));
  it.each([
    ['added_by', 'spin_wheel_leads_fixes.sql'], ['instagram_fixed', 'spin_wheel_leads_fixes.sql'], ['fixed_by', 'spin_wheel_leads_fixes.sql'], ['fixed_at', 'spin_wheel_leads_fixes.sql'],
    ['name', 'spin_wheel_leads_name.sql'], ['pet', 'spin_wheel_leads_instagram.sql'], ['instagram', 'spin_wheel_leads_instagram.sql'],
  ])('%s -> %s', (col, file) => {
    const msg = spinLeadsNotSetUp('Adding a lead', {message: `column "${col}" does not exist`, code: '42703'});
    expect(msg).toContain(`supabase/${file}`);
    expect(msg).toContain('Nothing was saved.');
  });
  it('an unknown column is named generically', () => {
    expect(spinLeadsNotSetUp('Adding a lead', {message: 'column "zzz" does not exist', code: '42703'})).toBe('Adding a lead cannot be saved: a column is missing: zzz. Nothing was saved.');
    expect(spinLeadsNotSetUp('Adding a lead', {message: 'x', code: '42703'})).toContain('a column is missing');
  });
  it('Add lead with the name column missing names spin_wheel_leads_name.sql, not the fixes file', async () => {
    const r = await addWith(
      {actor: async () => 'me@x.com', insert: async () => ({message: 'column "name" of relation "spin_wheel_leads" does not exist', code: '42703'}), now: () => new Date('2026-12-01T03:00:00Z')},
      {instagram: 'bea', date: '2026-12-01'},
    );
    expect(r).toMatchObject({ok: false, error: expect.stringContaining('spin_wheel_leads_name.sql')});
    expect(ADD_MSG).toContain('spin_wheel_leads_fixes.sql');
  });
  it('Fix handle with a pet column missing names the instagram file', async () => {
    const r = await fixLeadWith(
      {actor: async () => 'me@x.com', original: async () => ({found: true, instagram: 'a'}), update: async () => ({message: "Could not find the 'fixed_at' column of 'spin_wheel_leads' in the schema cache", code: 'PGRST204'}), now: () => 'x'},
      'id1',
      'b',
    );
    expect(r).toMatchObject({ok: false, error: expect.stringContaining('spin_wheel_leads_fixes.sql')});
  });
});
