// RET-23 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 2, P2): the team sets a lead's attempts by hand.
// A set is a row in customer_contacts with attempts_set (a base count, never a contact). Pure rules; the action only wires them.
import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {ATTEMPTS_NOT_SET_UP, ATTEMPTS_SET_MAX, attemptsSetRow, canSetAttempts, readAttemptsInput, readAttemptsText, setAttemptsWith} from '../src/attempts-set';
import type {DbError} from '../src/supabase-errors';
import type {ContactState, ContactStatus, Person} from '../src/person-identity';

const ME = 'ana@zoomy.ph';
const ID = '0b6f6a52-2f6e-4f5e-9d33-6f1b8a3c9e01';
// RET-29: Customer is a tag; 'customer' here = a replied lead tagged Customer.
const status = (k: ContactState | 'customer'): ContactStatus => {
  const customer = k === 'customer';
  const state = customer ? 'replied' : k;
  return {state, lastAt: null, lastChannel: null, contacts: state === 'unknown' ? null : 1, attempts: state === 'unknown' ? null : 1, stop: false, lastReplyAt: null, customer, customerAt: null, streakAt: [], streakSetAt: null};
};

function fake(o: {actor?: string | null; state?: ContactState | 'customer'; error?: DbError | null} = {}) {
  const inserted: Record<string, unknown>[] = [];
  const asked: Person[] = [];
  const deps = {
    actor: async () => (o.actor === undefined ? ME : o.actor),
    statusOf: async (p: Person) => {
      asked.push(p);
      return status(o.state ?? 'contacted');
    },
    insert: async (row: Record<string, unknown>) => {
      if (o.error) return {error: o.error, id: null};
      inserted.push(row);
      return {error: null, id: ID};
    },
  };
  return {deps, inserted, asked};
}

describe('readAttemptsInput', () => {
  it('accepts a whole number from 0 to the max (20)', () => {
    expect(ATTEMPTS_SET_MAX).toBe(20);
    expect(readAttemptsInput(0)).toBe(0);
    expect(readAttemptsInput(20)).toBe(20);
  });
  it.each([21, -1, 2.5, '2', null, Number.NaN])('refuses %j', (n) => {
    expect(readAttemptsInput(n)).toEqual({error: `Times contacted must be a whole number from 0 to ${ATTEMPTS_SET_MAX}.`});
  });
});

describe('readAttemptsText (the editor box)', () => {
  it('reads the typed text through readAttemptsInput', () => {
    expect(readAttemptsText('3')).toBe(3);
    expect(readAttemptsText(' 0 ')).toBe(0);
    expect(readAttemptsText(String(ATTEMPTS_SET_MAX))).toBe(ATTEMPTS_SET_MAX);
  });
  it.each(['', '  ', '21', '-1', '2.5', 'abc'])('refuses %j (an empty box is not 0)', (t) => {
    expect(readAttemptsText(t)).toEqual({error: `Times contacted must be a whole number from 0 to ${ATTEMPTS_SET_MAX}.`});
  });
});

describe('canSetAttempts (P2)', () => {
  it.each([['contacted', true], ['not_contacted', true], ['replied', true], ['liked', true], ['customer', true], ['invalid_handle', true], ['private_account', true], ['unknown', false]] as const)('%s: %s', (state, ok) => {
    expect(canSetAttempts(status(state))).toBe(ok);
  });
});

describe('attemptsSetRow', () => {
  it('a set row: channel other, no note, no outcome, no contacted_at, only the keys given', () => {
    expect(attemptsSetRow({email: 'mia@example.com', instagram: null, mobile: '9171488749'}, 2, ME)).toEqual({customer_email: 'mia@example.com', contact_mobile: '9171488749', channel: 'other', note: null, created_by: ME, attempts_set: 2});
  });
});

describe('setAttemptsWith', () => {
  const LEAD = {email: 'Mia@Example.com', instagram: '@Karla.Sy', mobile: 'N/A'};
  it('refuses with no session, before any write', async () => {
    const f = fake({actor: null});
    expect(await setAttemptsWith(f.deps, LEAD, 2)).toEqual({ok: false, error: expect.stringMatching(/sign in/i)});
    expect(f.inserted).toEqual([]);
  });
  it('refuses a bad count and a person with no loggable key', async () => {
    const f = fake();
    expect(await setAttemptsWith(f.deps, LEAD, 21)).toMatchObject({ok: false});
    expect(await setAttemptsWith(f.deps, {email: 'nope', instagram: '@bad handle', mobile: '12'}, 2)).toEqual({ok: false, error: expect.stringMatching(/no email, Instagram or mobile/)});
    expect(await setAttemptsWith(f.deps, null, 2)).toMatchObject({ok: false});
    expect(f.inserted).toEqual([]);
  });
  it('refuses only a lead whose status is unknown (the status is read first)', async () => {
    const f = fake({state: 'unknown'});
    const r = await setAttemptsWith(f.deps, LEAD, 2);
    expect(r).toEqual({ok: false, error: 'The count cannot be set for a lead whose status is unknown.'});
    expect(f.inserted).toEqual([]);
  });
  it.each(['customer', 'invalid_handle', 'private_account', 'not_contacted'] as const)('sets the total on a %s lead', async (state) => {
    const f = fake({state});
    expect(await setAttemptsWith(f.deps, LEAD, 5)).toEqual({ok: true, id: ID});
    expect(f.inserted).toHaveLength(1);
  });
  it('inserts the set with only the lead\'s loggable keys and returns the id', async () => {
    const f = fake();
    expect(await setAttemptsWith(f.deps, LEAD, 2)).toEqual({ok: true, id: ID});
    expect(f.inserted).toEqual([{customer_email: 'mia@example.com', contact_instagram: 'karla.sy', channel: 'other', note: null, created_by: ME, attempts_set: 2}]);
    expect(f.asked[0]).toMatchObject({email: 'Mia@Example.com', instagram: '@Karla.Sy'});
  });
  it('the column is missing (SQL not applied): says so, nothing saved', async () => {
    const r = await setAttemptsWith(fake({error: {code: '42703', message: 'column customer_contacts.attempts_set does not exist'}}).deps, LEAD, 2);
    expect(r).toEqual({ok: false, error: ATTEMPTS_NOT_SET_UP});
    const pgrst = await setAttemptsWith(fake({error: {code: 'PGRST204', message: "Could not find the 'attempts_set' column of 'customer_contacts' in the schema cache"}}).deps, LEAD, 2);
    expect(pgrst).toEqual({ok: false, error: ATTEMPTS_NOT_SET_UP});
  });
  it('a 23514 on customer_contacts_attempts_set_check says the same', async () => {
    const r = await setAttemptsWith(fake({error: {code: '23514', message: 'new row for relation "customer_contacts" violates check constraint "customer_contacts_attempts_set_check"'}}).deps, LEAD, 2);
    expect(r).toEqual({ok: false, error: ATTEMPTS_NOT_SET_UP});
  });
  it('the not-set-up message names the SQL file and saves nothing', () => {
    expect(ATTEMPTS_NOT_SET_UP).toContain('supabase/customer_contacts_attempts_set.sql');
    expect(ATTEMPTS_NOT_SET_UP.endsWith('Nothing was saved.')).toBe(true);
  });
  it('any other error: a plain failure, nothing saved', async () => {
    const r = await setAttemptsWith(fake({error: {code: '57014', message: 'timeout'}}).deps, LEAD, 2);
    expect(r).toEqual({ok: false, error: expect.stringMatching(/Nothing was saved/)});
  });
});

describe('supabase/customer_contacts_attempts_set.sql', () => {
  const up = readFileSync('supabase/customer_contacts_attempts_set.sql', 'utf8');
  const down = readFileSync('supabase/customer_contacts_attempts_set_down.sql', 'utf8');
  const code = (s: string) => s.replace(/--.*$/gm, '');
  it('adds the column and its check in one transaction, idempotently', () => {
    expect(code(up)).toMatch(/^\s*begin;/m);
    expect(code(up)).toMatch(/^\s*commit;/m);
    expect(code(up)).toMatch(/add column if not exists attempts_set smallint/i);
    expect(code(up)).toMatch(/drop constraint if exists customer_contacts_attempts_set_check/i);
    expect(code(up)).toMatch(/attempts_set is null or \(attempts_set between 0 and 20 and outcome is null\)/);
    expect(code(up)).not.toMatch(/create policy|grant /i);
    expect(up).toMatch(/coop_chat_explore\.sql/);
    expect(up).toMatch(/reapply_all\(\)/);
  });
  it('the down file refuses while a set row exists, else drops the check and the column', () => {
    expect(code(down)).toMatch(/^\s*begin;/m);
    expect(code(down)).toMatch(/attempts_set is not null/);
    expect(code(down)).toMatch(/raise exception/);
    expect(code(down)).toMatch(/drop constraint if exists customer_contacts_attempts_set_check/i);
    expect(code(down)).toMatch(/drop column if exists attempts_set/i);
  });
});
