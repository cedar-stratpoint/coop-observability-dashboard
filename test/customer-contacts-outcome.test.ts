// RET-19 Task 1: the Contact Result (outcome) on a logged contact. supabase/customer_contacts_outcome.sql adds the column; until it
// runs, 'replied' / no result still save and liked / invalid_handle refuse with a clear message and save nothing.
import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {
  CONTACT_OUTCOMES, loadContactLog, loadContactRows, logContactWith, NEEDS_INSTAGRAM, needsInstagram, OUTCOME_LABEL, readContactInput, resultChoices,
  type ContactLogDeps, type NewContactRow,
} from '../src/customer-contacts';
import {contactStatus} from '../src/person-identity';
import type {CustomerContact} from '../src/customer-contacts';

const ME = 'ana@zoomy.ph';
const ID = '11111111-1111-4111-8111-111111111111';
const MISSING_COLUMN = {code: '42703', message: 'column customer_contacts.outcome does not exist'};
const base = {instagram: 'karla.sy', channel: 'instagram', note: ''};

function deps(insert: (r: NewContactRow) => Promise<{code?: string; message: string} | null>): ContactLogDeps {
  return {actor: async () => ME, insert, deleteOwn: async () => ({error: null, deleted: 0}), deleteCustomerMark: async () => ({error: null, deleted: 0})};
}

describe('readContactInput: the outcome', () => {
  it.each(CONTACT_OUTCOMES)('%s round-trips to the input and the derived replied', (outcome) => {
    expect(readContactInput({...base, outcome})).toMatchObject({outcome, replied: outcome === 'replied'});
  });
  it('no outcome = null, replied false', () => {
    expect(readContactInput({...base})).toMatchObject({outcome: null, replied: false});
  });
  it("legacy replied: true maps to 'replied'; outcome wins when both are given", () => {
    expect(readContactInput({...base, replied: true})).toMatchObject({outcome: 'replied', replied: true});
    expect(readContactInput({...base, replied: true, outcome: 'liked'})).toMatchObject({outcome: 'liked', replied: false});
  });
  it('refuses an unknown outcome', () => {
    expect(readContactInput({...base, outcome: 'ghosted'})).toEqual({error: expect.stringMatching(/result/i)});
  });
  it('has the labels', () => {
    expect(OUTCOME_LABEL).toEqual({liked: 'Liked, no reply', replied: 'Replied', invalid_handle: "Wrong / can't find IG", private_account: 'Private IG (DM in requests)', customer: 'Customer (already bought)'});
  });
});

describe('logContactWith: the row written', () => {
  it.each([
    ['liked', {outcome: 'liked'}],
    ['replied', {outcome: 'replied', replied: true}],
    ['invalid_handle', {outcome: 'invalid_handle'}],
  ] as const)('%s writes outcome (and replied only for replied)', async (outcome, extra) => {
    const rows: NewContactRow[] = [];
    expect(await logContactWith(deps(async (r) => (rows.push(r), null)), {...base, outcome})).toEqual({ok: true});
    expect(rows).toEqual([{customer_email: null, contact_instagram: 'karla.sy', ...extra, channel: 'instagram', note: null, created_by: ME}]);
  });
  it('no outcome writes neither column', async () => {
    const rows: NewContactRow[] = [];
    await logContactWith(deps(async (r) => (rows.push(r), null)), base);
    expect(rows[0]).not.toHaveProperty('outcome');
    expect(rows[0]).not.toHaveProperty('replied');
  });
});

describe('logContactWith: the outcome column is not there yet', () => {
  const legacyDb = (rows: NewContactRow[]) => deps(async (r) => {
    if ('outcome' in r) return MISSING_COLUMN;
    rows.push(r);
    return null;
  });
  it.each(['liked', 'invalid_handle', 'private_account'])('%s is refused naming the SQL file, and nothing is saved', async (outcome) => {
    const rows: NewContactRow[] = [];
    const r = await logContactWith(legacyDb(rows), {...base, outcome});
    expect(r).toEqual({ok: false, error: expect.stringContaining('supabase/customer_contacts_outcome.sql')});
    expect(r.ok === false && r.error).toMatch(/Nothing was saved/);
    expect(rows).toEqual([]);
  });
  it("replied still saves through the old replied column", async () => {
    const rows: NewContactRow[] = [];
    expect(await logContactWith(legacyDb(rows), {...base, outcome: 'replied'})).toEqual({ok: true});
    expect(rows).toEqual([{customer_email: null, contact_instagram: 'karla.sy', replied: true, channel: 'instagram', note: null, created_by: ME}]);
  });
  it('no result still saves', async () => {
    const rows: NewContactRow[] = [];
    expect(await logContactWith(legacyDb(rows), base)).toEqual({ok: true});
    expect(rows).toHaveLength(1);
  });
});

describe('the read', () => {
  const row = {id: ID, customer_email: 'mia@example.com', channel: 'sms', note: null, contacted_at: '2026-11-10T02:00:00Z', created_by: ME};
  const page = (rows: Record<string, unknown>[]) => async () => ({data: rows, error: null});
  it('maps outcome and derives replied', async () => {
    const rows = (await loadContactRows(page([{...row, outcome: 'liked'}, {...row, outcome: 'replied'}, {...row, outcome: null}])))?.rows;
    expect(rows?.map((r) => [r.outcome, r.replied])).toEqual([['liked', false], ['replied', true], [null, false]]);
  });
  it("an older row with replied but no outcome reads as 'replied'", async () => {
    const rows = (await loadContactRows(page([{...row, replied: true}])))?.rows;
    expect(rows?.[0]).toMatchObject({outcome: 'replied', replied: true});
  });
  it('outcome column missing: falls back to the RET-17 select, which is not legacy', async () => {
    const log = await loadContactLog(
      async () => ({data: null, error: MISSING_COLUMN}),
      async () => ({data: [], error: null}),
      async () => ({data: [{...row, contact_instagram: null, contact_mobile: null, replied: true}], error: null}),
    );
    expect(log?.legacy).toBe(false);
    expect(log?.rows[0]).toMatchObject({outcome: 'replied', replied: true});
  });
  it('both newer selects missing: legacy', async () => {
    const log = await loadContactLog(
      async () => ({data: null, error: MISSING_COLUMN}),
      async () => ({data: [row], error: null}),
      async () => ({data: null, error: MISSING_COLUMN}),
    );
    expect(log).toMatchObject({legacy: true});
    expect(log?.rows[0]).toMatchObject({outcome: null, replied: false});
  });
});

describe('contactStatus precedence: replied > liked > invalid_handle > contacted', () => {
  let n = 0;
  const c = (outcome: CustomerContact['outcome']): CustomerContact => ({
    id: `c${++n}`, email: null, instagram: 'karla.sy', mobile: null, channel: 'instagram', note: null,
    replied: outcome === 'replied', outcome, contactedAt: '2026-11-20T02:00:00Z', createdBy: ME,
  });
  const P = {email: null, instagram: 'karla.sy', mobile: null};
  it.each([
    [[null], 'contacted'],
    [['invalid_handle'], 'invalid_handle'],
    [['invalid_handle', null], 'invalid_handle'],
    [['liked', 'invalid_handle'], 'liked'],
    [['liked', null], 'liked'],
    [['invalid_handle', 'liked', 'replied'], 'replied'],
    [['replied', null], 'replied'],
  ] as const)('%j -> %s', (outcomes, state) => {
    expect(contactStatus(P, outcomes.map(c), []).state).toBe(state);
  });
  it('no contacts is still not_contacted; an unkeyed person still unknown', () => {
    expect(contactStatus(P, [], []).state).toBe('not_contacted');
    expect(contactStatus({email: null, instagram: null, mobile: null}, [], []).state).toBe('unknown');
  });
});

describe('Private IG (RET-21)', () => {
  it('NEEDS_INSTAGRAM names both results', () => {
    expect(NEEDS_INSTAGRAM).toBe('Wrong IG and Private IG need an Instagram handle.');
  });
  it('needsInstagram is true for invalid_handle and private_account only', () => {
    expect([...CONTACT_OUTCOMES, null].filter((o) => needsInstagram(o))).toEqual(['invalid_handle', 'private_account']);
  });
  it('resultChoices: with a handle, Private IG comes right after Wrong IG', () => {
    expect(resultChoices(true)).toEqual([null, 'liked', 'replied', 'invalid_handle', 'private_account', 'customer']);
  });
  it('resultChoices: without a handle, neither Wrong IG nor Private IG is offered', () => {
    expect(resultChoices(false)).toEqual([null, 'liked', 'replied', 'customer']);
  });
  it('accepts private_account with a handle: replied false', () => {
    expect(readContactInput({...base, outcome: 'private_account'})).toMatchObject({outcome: 'private_account', replied: false});
  });
  it('refuses private_account without a handle', () => {
    expect(readContactInput({email: 'a@b.co', channel: 'email', outcome: 'private_account'})).toEqual({error: NEEDS_INSTAGRAM});
  });
  it('a check violation on the outcome check says not set up, and saves nothing', async () => {
    const d = deps(async () => ({code: '23514', message: 'new row for relation "customer_contacts" violates check constraint "customer_contacts_outcome_check"'}));
    const r = await logContactWith(d, {...base, outcome: 'private_account'});
    expect(r).toEqual({ok: false, error: expect.stringMatching(/Private IG.*customer_contacts_outcome_private\.sql.*Nothing was saved\./)});
  });
  it('other results still save when the widened check is missing', async () => {
    const rows: NewContactRow[] = [];
    const d = deps(async (r) => (r.outcome === 'private_account' ? {code: '23514', message: 'violates check constraint "customer_contacts_outcome_check"'} : (rows.push(r), null)));
    expect(await logContactWith(d, {...base, outcome: 'invalid_handle'})).toEqual({ok: true});
    expect(rows).toHaveLength(1);
  });
});

describe('supabase/customer_contacts_outcome_private.sql', () => {
  const up = readFileSync('supabase/customer_contacts_outcome_private.sql', 'utf8').replace(/--.*$/gm, '');
  const down = readFileSync('supabase/customer_contacts_outcome_private_down.sql', 'utf8').replace(/--.*$/gm, '');
  it('widens the check in one transaction', () => {
    expect(up).toMatch(/^\s*begin;/i);
    expect(up).toMatch(/commit;\s*$/i);
    expect(up).toMatch(/drop constraint if exists customer_contacts_outcome_check/i);
    expect(up).toMatch(/outcome is null or outcome in \('liked', 'replied', 'invalid_handle', 'private_account'\)/);
    expect(up).not.toMatch(/create policy|grant /i);
  });
  it('down refuses while private_account rows exist, then restores the 3-value check', () => {
    expect(down).toMatch(/raise exception/i);
    expect(down).toMatch(/outcome = 'private_account'/);
    expect(down).toMatch(/outcome is null or outcome in \('liked', 'replied', 'invalid_handle'\)/);
  });
});

describe('supabase/customer_contacts_outcome.sql', () => {
  const sql = readFileSync('supabase/customer_contacts_outcome.sql', 'utf8').replace(/--.*$/gm, '');
  it('is additive and idempotent, with the check and the backfill', () => {
    expect(sql).toMatch(/add column if not exists outcome text/i);
    expect(sql).toMatch(/drop constraint if exists customer_contacts_outcome_check/i);
    expect(sql).toMatch(/outcome is null or outcome in \('liked', 'replied', 'invalid_handle'\)/);
    expect(sql).toMatch(/update public\.customer_contacts set outcome = 'replied' where replied and outcome is null/i);
    expect(sql).not.toMatch(/create policy|grant /i);
  });
});

// RET-19 fix wave I1: Wrong IG is about an Instagram handle, so a person without one cannot be marked.
describe('Wrong IG needs an Instagram handle', () => {
  it('readContactInput refuses invalid_handle without an Instagram handle', () => {
    expect(readContactInput({email: 'a@b.co', channel: 'email', outcome: 'invalid_handle'})).toEqual({error: NEEDS_INSTAGRAM});
    expect(readContactInput({mobile: '09171234567', channel: 'sms', outcome: 'invalid_handle'})).toEqual({error: NEEDS_INSTAGRAM});
  });
  it('still accepts it with a handle (alone or with an email), and other results without one', () => {
    expect(readContactInput({...base, outcome: 'invalid_handle'})).toMatchObject({outcome: 'invalid_handle'});
    expect(readContactInput({...base, email: 'a@b.co', outcome: 'invalid_handle'})).toMatchObject({outcome: 'invalid_handle'});
    expect(readContactInput({email: 'a@b.co', channel: 'email', outcome: 'liked'})).toMatchObject({outcome: 'liked'});
  });
});

// RET-24: Customer = the lead already bought; the team tags it. Not about a handle, so it needs none.
describe('Customer (RET-24)', () => {
  const MOBILE_ONLY = {mobile: '09171234567', channel: 'other', outcome: 'customer'};
  it('is accepted with only a mobile: outcome customer, replied false', () => {
    expect(readContactInput(MOBILE_ONLY)).toMatchObject({outcome: 'customer', replied: false, mobile: '9171234567'});
  });
  it('needs no handle and is offered without one', () => {
    expect(needsInstagram('customer')).toBe(false);
    expect(resultChoices(false)).toContain('customer');
  });
  it('the old outcome check refusing it says not set up, naming Customer and its SQL file', async () => {
    const d = deps(async () => ({code: '23514', message: 'new row for relation "customer_contacts" violates check constraint "customer_contacts_outcome_check"'}));
    const r = await logContactWith(d, MOBILE_ONLY);
    expect(r).toEqual({ok: false, error: expect.stringMatching(/Customer.*supabase\/customer_contacts_outcome_customer\.sql.*Nothing was saved\./)});
  });
  it('a missing outcome column says the same, and saves nothing', async () => {
    const rows: NewContactRow[] = [];
    const d = deps(async (r) => ('outcome' in r ? MISSING_COLUMN : (rows.push(r), null)));
    const r = await logContactWith(d, MOBILE_ONLY);
    expect(r).toEqual({ok: false, error: expect.stringMatching(/Customer.*supabase\/customer_contacts_outcome_customer\.sql.*Nothing was saved\./)});
    expect(rows).toEqual([]);
  });
});

describe('supabase/customer_contacts_outcome_customer.sql', () => {
  const up = readFileSync('supabase/customer_contacts_outcome_customer.sql', 'utf8').replace(/--.*$/gm, '');
  const down = readFileSync('supabase/customer_contacts_outcome_customer_down.sql', 'utf8').replace(/--.*$/gm, '');
  it('widens the check in one transaction', () => {
    expect(up).toMatch(/^\s*begin;/i);
    expect(up).toMatch(/commit;\s*$/i);
    expect(up).toMatch(/drop constraint if exists customer_contacts_outcome_check/i);
    expect(up).toMatch(/outcome is null or outcome in \('liked', 'replied', 'invalid_handle', 'private_account', 'customer'\)/);
    expect(up).not.toMatch(/create policy|grant /i);
  });
  it('down refuses while customer rows exist, then restores the 4-value check, in one transaction', () => {
    expect(down).toMatch(/^\s*begin;/i);
    expect(down).toMatch(/commit;\s*$/i);
    expect(down).toMatch(/raise exception/i);
    expect(down).toMatch(/outcome = 'customer'/);
    expect(down).toMatch(/outcome is null or outcome in \('liked', 'replied', 'invalid_handle', 'private_account'\)/);
  });
});
