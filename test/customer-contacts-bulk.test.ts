// RET-19 Task 4: bulk log. One insert for many people, all or nothing; people with no loggable key are skipped and counted;
// undo removes only the actor's own rows. Fakes are injected, no network.
import {describe, expect, it} from 'vitest';
import {buildBulkRows, bulkLoggedText, logContactsWith, undoContactsWith, type BulkContactDeps, type NewContactRow} from '../src/customer-contacts';

const ME = 'ana@zoomy.ph';
const NOW = new Date('2026-12-01T04:00:00Z');
const input = {channel: 'instagram', outcome: 'liked', note: 'Dec promo'};
const person = (instagram: string | null, email: string | null = null, mobile: string | null = null) => ({email, instagram, mobile});
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('buildBulkRows hardening', () => {
  it('normalised keys win over anything the input carries', () => {
    const r = buildBulkRows([person('@Luna')], {...input, instagram: 'evil', email: 'x@y.z'} as never, false, ME, NOW);
    expect('rows' in r && r.rows[0]).toMatchObject({contact_instagram: 'luna'});
    expect('rows' in r && r.rows[0]).not.toHaveProperty('customer_email', 'x@y.z');
  });
  it('malformed people are an error, not a throw', () => {
    for (const bad of [null, 'a', 5, {}, [null], ['x'], [5], [[]]]) {
      expect(() => buildBulkRows(bad as never, input, false, ME, NOW)).not.toThrow();
      expect(buildBulkRows(bad as never, input, false, ME, NOW)).toHaveProperty('error');
    }
  });
  it('dedupes people sharing an email or a handle: one row each', () => {
    const r = buildBulkRows([person('luna', 'a@b.co'), person('@Luna'), person(null, 'A@B.co'), person('zed')], input, false, ME, NOW);
    expect('rows' in r && r.rows).toHaveLength(2);
  });
  it('dedupe is transitive: A(email x), B(email x + ig b), C(ig b) is one person', () => {
    const r = buildBulkRows([person(null, 'x@y.co'), person('b', 'x@y.co'), person('b')], input, false, ME, NOW);
    expect('rows' in r && r.rows).toHaveLength(1);
  });
  it('dedupe links a bridge that arrives after both ends already have rows: D(y), A(x), B(x + ig b), C(ig b + y) is one person', () => {
    const r = buildBulkRows([person(null, 'y@y.co'), person(null, 'x@y.co'), person('b', 'x@y.co'), person('b', 'y@y.co')], input, false, ME, NOW);
    expect('rows' in r && r.rows).toHaveLength(1);
    expect('rows' in r && r.rows[0]).toMatchObject({customer_email: 'y@y.co'});
  });
  it('a shared mobile alone does not merge people with different emails', () => {
    const r = buildBulkRows([person(null, 'a@y.co', '09171234567'), person(null, 'b@y.co', '09171234567')], input, false, ME, NOW);
    expect('rows' in r && r.rows).toHaveLength(2);
  });
});

describe('buildBulkRows', () => {
  it('builds one row per person, with the same shape a single log writes', () => {
    const r = buildBulkRows([person('@Mochi.and.bean'), person(null, 'A@B.co')], input, false, ME, NOW);
    expect(r).toEqual({
      rows: [
        {customer_email: null, contact_instagram: 'mochi.and.bean', outcome: 'liked', channel: 'instagram', note: 'Dec promo', created_by: ME},
        {customer_email: 'a@b.co', outcome: 'liked', channel: 'instagram', note: 'Dec promo', created_by: ME},
      ],
      skipped: 0,
      noInstagram: 0,
    });
  });
  it('skips people with no loggable key (junk handle / mobile) and counts them', () => {
    const r = buildBulkRows([person('@karla sy', null, 'N/A'), person('luna'), person(null)], input, false, ME, NOW);
    expect(r).toMatchObject({skipped: 2});
    expect('rows' in r && r.rows).toHaveLength(1);
  });
  it('legacy keeps the email only', () => {
    const r = buildBulkRows([person('luna'), person('kit', 'k@x.io')], {...input, outcome: null}, true, ME, NOW);
    expect(r).toMatchObject({skipped: 1, rows: [{customer_email: 'k@x.io'}]});
  });
  it('replied writes the legacy replied flag too', () => {
    const r = buildBulkRows([person('luna')], {...input, outcome: 'replied'}, false, ME, NOW);
    expect('rows' in r && r.rows[0]).toMatchObject({outcome: 'replied', replied: true});
  });
  it('caps at 500', () => {
    const many = Array.from({length: 501}, (_, i) => person(`h${i}`));
    expect(buildBulkRows(many, input, false, ME, NOW)).toEqual({error: 'Select up to 500 at a time.'});
    expect('rows' in buildBulkRows(many.slice(0, 500), input, false, ME, NOW)).toBe(true);
  });
  it('refuses a bad channel, a long note and a future day once, for everyone', () => {
    expect(buildBulkRows([person('luna')], {...input, channel: 'pigeon'}, false, ME, NOW)).toEqual({error: expect.stringMatching(/channel/i)});
    expect(buildBulkRows([person('luna')], {...input, note: 'x'.repeat(501)}, false, ME, NOW)).toEqual({error: expect.stringMatching(/500/)});
    expect(buildBulkRows([person('luna')], {...input, contactedAt: '2026-12-09'}, false, ME, NOW)).toEqual({error: expect.stringMatching(/future/)});
  });
  it('a past day becomes noon PH on every row', () => {
    const r = buildBulkRows([person('luna')], {...input, contactedAt: '2026-11-20'}, false, ME, NOW);
    expect('rows' in r && r.rows[0].contacted_at).toBe('2026-11-20T12:00:00+08:00');
  });
  it('nobody loggable is an error, not an empty save', () => {
    expect(buildBulkRows([person(null), person('@a b')], input, false, ME, NOW)).toEqual({error: expect.stringMatching(/email, Instagram or mobile/i)});
    expect(buildBulkRows([], input, false, ME, NOW)).toEqual({error: expect.stringMatching(/select/i)});
  });
});

function deps(over: Partial<BulkContactDeps> = {}): BulkContactDeps & {calls: NewContactRow[][]} {
  const calls: NewContactRow[][] = [];
  return {
    calls,
    actor: async () => ME,
    insertMany: async (rows) => (calls.push(rows), {error: null, ids: rows.map((_, i) => ID(i + 1))}),
    deleteOwnMany: async () => ({error: null, deleted: 0}),
    ...over,
  };
}

describe('logContactsWith', () => {
  it('inserts once and returns logged, skipped and the new ids', async () => {
    const d = deps();
    const r = await logContactsWith(d, [person('a'), person('b'), person(null)], input, false, NOW);
    expect(r).toEqual({ok: true, logged: 2, skipped: 1, noInstagram: 0, ids: [ID(1), ID(2)]});
    expect(d.calls).toHaveLength(1);
    expect(d.calls[0]).toHaveLength(2);
  });
  it('malformed people come back as an error result, never a throw', async () => {
    const d = deps();
    expect(await logContactsWith(d, 'nope' as never, input, false, NOW)).toMatchObject({ok: false});
    expect(await logContactsWith(d, [null] as never, input, false, NOW)).toMatchObject({ok: false});
    expect(d.calls).toHaveLength(0);
  });
  it('the count is unique people', async () => {
    const d = deps();
    expect(await logContactsWith(d, [person('a'), person('@A'), person('b')], input, false, NOW)).toMatchObject({ok: true, logged: 2, skipped: 0});
  });
  it('needs a session and never inserts without one', async () => {
    const d = deps({actor: async () => null});
    expect(await logContactsWith(d, [person('a')], input, false, NOW)).toEqual({ok: false, error: 'Sign in again to log contacts.'});
    expect(d.calls).toHaveLength(0);
  });
  it('is all or nothing: a failed insert saves nothing and says so', async () => {
    const d = deps({insertMany: async () => ({error: {code: 'XX000', message: 'boom'}, ids: []})});
    expect(await logContactsWith(d, [person('a')], input, false, NOW)).toEqual({ok: false, error: expect.stringMatching(/Nothing was saved/)});
  });
  it('liked / wrong IG before the outcome SQL: the clear not-set-up message', async () => {
    const d = deps({insertMany: async () => ({error: {code: '42703', message: 'column customer_contacts.outcome does not exist'}, ids: []})});
    expect(await logContactsWith(d, [person('a')], input, false, NOW)).toEqual({ok: false, error: expect.stringMatching(/customer_contacts_outcome\.sql.*Nothing was saved/)});
  });
  it('replied before the outcome SQL still saves through the old replied column', async () => {
    const seen: NewContactRow[][] = [];
    const d = deps({
      insertMany: async (rows) => {
        seen.push(rows);
        return 'outcome' in rows[0] ? {error: {code: '42703', message: 'column outcome does not exist'}, ids: []} : {error: null, ids: [ID(1)]};
      },
    });
    expect(await logContactsWith(d, [person('a')], {...input, outcome: 'replied'}, false, NOW)).toMatchObject({ok: true, logged: 1});
    expect(seen[1][0]).toMatchObject({replied: true});
    expect(seen[1][0]).not.toHaveProperty('outcome');
  });
  it('passes validation errors through without inserting', async () => {
    const d = deps();
    expect(await logContactsWith(d, [person('a')], {...input, channel: 'x'}, false, NOW)).toEqual({ok: false, error: expect.stringMatching(/channel/i)});
    expect(d.calls).toHaveLength(0);
  });
});

describe('undoContactsWith', () => {
  it('deletes only as the actor and returns how many went', async () => {
    let seen: [string[], string] | null = null;
    const d = deps({deleteOwnMany: async (ids, by) => ((seen = [ids, by]), {error: null, deleted: 2})});
    expect(await undoContactsWith(d, [ID(1), ID(2)])).toEqual({ok: true, undone: 2});
    expect(seen).toEqual([[ID(1), ID(2)], ME]);
  });
  it('refuses bad ids, no session and a failed delete', async () => {
    expect(await undoContactsWith(deps(), ['nope'])).toMatchObject({ok: false});
    expect(await undoContactsWith(deps({actor: async () => null}), [ID(1)])).toEqual({ok: false, error: 'Sign in again to log contacts.'});
    expect(await undoContactsWith(deps({deleteOwnMany: async () => ({error: {message: 'x'}, deleted: 0})}), [ID(1)])).toMatchObject({ok: false});
  });
  it('partial undo reports how many actually went', async () => {
    const d = deps({deleteOwnMany: async () => ({error: null, deleted: 1})});
    expect(await undoContactsWith(d, [ID(1), ID(2), ID(3)])).toEqual({ok: true, undone: 1});
  });
  it('refuses more than 500 ids without deleting', async () => {
    let called = false;
    const d = deps({deleteOwnMany: async () => ((called = true), {error: null, deleted: 0})});
    const many = Array.from({length: 501}, (_, i) => ID(i + 1));
    expect(await undoContactsWith(d, many)).toMatchObject({ok: false});
    expect(called).toBe(false);
  });
  it('nothing to undo is ok with 0', async () => {
    expect(await undoContactsWith(deps(), [])).toEqual({ok: true, undone: 0});
  });
});

// RET-19 fix wave I1: bulk Wrong IG skips (and counts) people with no loggable Instagram instead of failing the save.
describe('buildBulkRows with Wrong IG', () => {
  const wrong = {...input, outcome: 'invalid_handle'};
  it('skips people with no Instagram handle and reports how many', () => {
    const r = buildBulkRows([person('luna'), person(null, 'a@b.co'), person('@bad handle', 'c@d.co'), person(null, null, '09171234567')], wrong, false, ME, NOW);
    expect(r).toMatchObject({skipped: 3, noInstagram: 3});
    expect('rows' in r && r.rows).toEqual([expect.objectContaining({contact_instagram: 'luna', outcome: 'invalid_handle'})]);
  });
  it('a person with email and handle keeps both keys', () => {
    const r = buildBulkRows([person('luna', 'a@b.co')], wrong, false, ME, NOW);
    expect('rows' in r && r.rows[0]).toMatchObject({customer_email: 'a@b.co', contact_instagram: 'luna'});
    expect(r).toMatchObject({skipped: 0, noInstagram: 0});
  });
  it('nobody with a handle is an error', () => {
    expect(buildBulkRows([person(null, 'a@b.co')], wrong, false, ME, NOW)).toEqual({error: expect.stringMatching(/Instagram/)});
  });
  it('other results do not count noInstagram', () => {
    expect(buildBulkRows([person(null, 'a@b.co')], input, false, ME, NOW)).toMatchObject({skipped: 0, noInstagram: 0});
  });
  it('logContactsWith passes noInstagram through', async () => {
    const r = await logContactsWith(deps(), [person('luna'), person(null, 'a@b.co')], wrong, false, NOW);
    expect(r).toMatchObject({ok: true, logged: 1, skipped: 1, noInstagram: 1});
  });
});

describe('buildBulkRows with Private IG (RET-21)', () => {
  it('skips people with no handle and counts them, like Wrong IG', () => {
    const r = buildBulkRows([person('luna'), person(null, 'a@b.co'), person('mia')], {...input, outcome: 'private_account'}, false, ME, NOW);
    expect(r).toMatchObject({skipped: 1, noInstagram: 1});
    expect('rows' in r && r.rows).toHaveLength(2);
    expect('rows' in r && r.rows.every((x) => x.outcome === 'private_account')).toBe(true);
  });
});

describe('bulkLoggedText', () => {
  it('says logged, and what was skipped and why', () => {
    expect(bulkLoggedText({logged: 3, skipped: 0})).toBe('3 logged');
    expect(bulkLoggedText({logged: 3, skipped: 2})).toBe('3 logged · 2 skipped: no contact info');
    expect(bulkLoggedText({logged: 3, skipped: 2, noInstagram: 2})).toBe('3 logged · 2 skipped: no Instagram');
    expect(bulkLoggedText({logged: 3, skipped: 5, noInstagram: 2})).toBe('3 logged · 2 skipped: no Instagram · 3 skipped: no contact info');
  });
  it('RET-22: adds "· k already had 3+ contacts, no reply" only when k > 0', () => {
    expect(bulkLoggedText({logged: 3, skipped: 0}, 2)).toBe('3 logged · 2 already had 3+ contacts, no reply');
    expect(bulkLoggedText({logged: 3, skipped: 2}, 1)).toBe('3 logged · 2 skipped: no contact info · 1 already had 3+ contacts, no reply');
    expect(bulkLoggedText({logged: 3, skipped: 0}, 0)).toBe('3 logged');
  });
});

// RET-19 Task 9: "Mark wrong IG" is one logContacts call; without the outcome column it says so and saves nothing.
describe('Mark wrong IG (one-click)', () => {
  const marks = {channel: 'instagram', outcome: 'invalid_handle'};
  it('logs one invalid_handle row on Instagram for a person with a handle', async () => {
    const d = deps();
    const r = await logContactsWith(d, [person('luna', 'l@x.co')], marks, false, NOW);
    expect(r).toMatchObject({ok: true, logged: 1, skipped: 0});
    expect(d.calls[0]).toEqual([expect.objectContaining({channel: 'instagram', outcome: 'invalid_handle', contact_instagram: 'luna', customer_email: 'l@x.co', note: null})]);
  });
  it('says "not set up yet ... Nothing was saved." when the outcome column is missing', async () => {
    const d = deps({insertMany: async () => ({error: {code: '42703', message: 'column customer_contacts.outcome does not exist'}, ids: []})});
    const r = await logContactsWith(d, [person('luna')], marks, false, NOW);
    expect(r).toEqual({ok: false, error: expect.stringMatching(/not set up yet.*customer_contacts_outcome\.sql.*Nothing was saved\./)});
  });
});

// RET-24: bulk "Mark customer" needs no handle: a mobile-only or email-only person is logged, nobody is skipped.
describe('Mark customer (bulk)', () => {
  it('logs every person with any key on channel other, none skipped for a missing handle', async () => {
    const d = deps();
    const r = await logContactsWith(d, [person('luna', 'l@x.co'), person(null, null, '09171234567'), person(null, 'm@x.co')], {channel: 'other', outcome: 'customer'}, false, NOW);
    expect(r).toMatchObject({ok: true, logged: 3, skipped: 0, noInstagram: 0});
    expect(d.calls[0]).toHaveLength(3);
    expect(d.calls[0].every((row: NewContactRow) => row.channel === 'other' && row.outcome === 'customer' && !('replied' in row))).toBe(true);
  });
});
