// RET-34 (Task 4): any signed-in team member may delete a wrong Customer tag; every other contact stays delete-own.
import {describe, expect, it} from 'vitest';
import {
  canDeleteContact,
  deleteContactWith,
  removeCustomerTagWith,
  restoreDay,
  SIGN_IN,
  type ContactLogDeps,
  type CustomerContact,
  type RemoveTagDeps,
} from '../src/customer-contacts';
import type {Person} from '../src/person-identity';

const ME = 'ana@zoomy.ph';
const BEN = 'ben@zoomy.ph';
const ID = '0b6f6a52-2f6e-4f5e-9d33-6f1b8a3c9e01';

describe('canDeleteContact', () => {
  it('own row: yes, whatever the outcome', () => {
    expect(canDeleteContact({createdBy: ME, outcome: 'liked'}, ME)).toBe(true);
    expect(canDeleteContact({createdBy: ME, outcome: null}, ME)).toBe(true);
  });
  it("someone else's customer row: yes", () => expect(canDeleteContact({createdBy: BEN, outcome: 'customer'}, ME)).toBe(true));
  it("someone else's other rows: no", () => {
    for (const outcome of ['liked', 'replied', 'invalid_handle', 'private_account', null] as const) {
      expect(canDeleteContact({createdBy: BEN, outcome}, ME)).toBe(false);
    }
  });
  it('no viewer: no, even for a customer row', () => {
    expect(canDeleteContact({createdBy: BEN, outcome: 'customer'}, null)).toBe(false);
    expect(canDeleteContact({createdBy: ME, outcome: 'customer'}, null)).toBe(false);
  });
});

function deleteDeps(o: {ownDeleted?: number; markDeleted?: number; markError?: boolean; actor?: string | null} = {}) {
  const own: Array<{id: string; by: string}> = [];
  const marks: string[] = [];
  const deps: ContactLogDeps = {
    actor: async () => (o.actor === undefined ? ME : o.actor),
    insert: async () => null,
    deleteOwn: async (id, by) => {
      own.push({id, by});
      return {error: null, deleted: o.ownDeleted ?? 0};
    },
    deleteCustomerMark: async (id) => {
      marks.push(id);
      return o.markError ? {error: {code: 'XX', message: 'boom'}, deleted: 0} : {error: null, deleted: o.markDeleted ?? 0};
    },
  };
  return {deps, own, marks};
}

describe('deleteContactWith: delete-own first, the Customer-mark path second', () => {
  it('own row: deleteOwn only, the mark path is never called', async () => {
    const {deps, own, marks} = deleteDeps({ownDeleted: 1});
    expect(await deleteContactWith(deps, ID)).toEqual({ok: true});
    expect(own).toEqual([{id: ID, by: ME}]);
    expect(marks).toEqual([]);
  });
  it("not own, but a customer mark: removed through deleteCustomerMark", async () => {
    const {deps, marks} = deleteDeps({ownDeleted: 0, markDeleted: 1});
    expect(await deleteContactWith(deps, ID)).toEqual({ok: true});
    expect(marks).toEqual([ID]);
  });
  it("not own and not a customer mark: the existing refusal", async () => {
    const {deps, marks} = deleteDeps({ownDeleted: 0, markDeleted: 0});
    const r = await deleteContactWith(deps, ID);
    expect(marks).toEqual([ID]);
    expect(!r.ok && r.error).toMatch(/only delete a contact you logged/i);
  });
  it('a failing mark delete reports a failure', async () => {
    const {deps} = deleteDeps({markError: true});
    const r = await deleteContactWith(deps, ID);
    expect(!r.ok && r.error).toMatch(/failed/i);
  });
  it("the 'attempts' variant never takes the customer path", async () => {
    const {deps, marks} = deleteDeps({ownDeleted: 0, markDeleted: 1});
    const r = await deleteContactWith(deps, ID, 'attempts');
    expect(r.ok).toBe(false);
    expect(marks).toEqual([]);
  });
  it('no session or a bad id: nothing is deleted', async () => {
    const a = deleteDeps({actor: null, markDeleted: 1});
    expect(await deleteContactWith(a.deps, ID)).toEqual({ok: false, error: SIGN_IN});
    const b = deleteDeps({markDeleted: 1});
    expect((await deleteContactWith(b.deps, 'nope')).ok).toBe(false);
    expect([...a.own, ...a.marks, ...b.own, ...b.marks]).toEqual([]);
  });
});

const PERSON: Person = {email: 'mia@example.com', instagram: null, mobile: null} as unknown as Person;
const row = (id: string, contactedAt: string): CustomerContact => ({
  id, email: 'mia@example.com', instagram: null, mobile: null, channel: 'other', note: null, replied: false, outcome: 'customer', contactedAt, createdBy: BEN,
});

function removeDeps(o: {actor?: string | null; rows?: CustomerContact[] | null; error?: boolean} = {}) {
  const deleted: string[][] = [];
  const deps: RemoveTagDeps = {
    actor: async () => (o.actor === undefined ? ME : o.actor),
    customerRowsOf: async () => (o.rows === undefined ? [] : o.rows),
    deleteCustomerMarks: async (ids) => {
      deleted.push(ids);
      return o.error ? {error: {code: 'XX', message: 'boom'}, deleted: 0} : {error: null, deleted: ids.length};
    },
  };
  return {deps, deleted};
}

describe('removeCustomerTagWith', () => {
  it('no session: sign in, nothing read or deleted', async () => {
    const {deps, deleted} = removeDeps({actor: null, rows: [row(ID, '2026-12-01T04:00:00.000Z')]});
    expect(await removeCustomerTagWith(deps, PERSON)).toEqual({ok: false, error: SIGN_IN});
    expect(deleted).toEqual([]);
  });
  it('unreadable log: says nothing was removed', async () => {
    const {deps, deleted} = removeDeps({rows: null});
    expect(await removeCustomerTagWith(deps, PERSON)).toEqual({ok: false, error: 'The contact log could not be read; nothing was removed.'});
    expect(deleted).toEqual([]);
  });
  it('no customer rows: no tag to remove', async () => {
    const {deps, deleted} = removeDeps({rows: []});
    expect(await removeCustomerTagWith(deps, PERSON)).toEqual({ok: false, error: 'This lead has no Customer tag.'});
    expect(deleted).toEqual([]);
  });
  it('deletes every customer row in one call and returns the newest contactedAt', async () => {
    const A = '1b6f6a52-2f6e-4f5e-9d33-6f1b8a3c9e01';
    const {deps, deleted} = removeDeps({rows: [row(ID, '2026-12-01T04:00:00.000Z'), row(A, '2026-12-10T04:00:00.000Z')]});
    expect(await removeCustomerTagWith(deps, PERSON)).toEqual({ok: true, removed: 2, newestAt: '2026-12-10T04:00:00.000Z'});
    expect(deleted).toEqual([[ID, A]]);
  });
  it('ignores non-customer rows handed in by mistake', async () => {
    const liked = {...row(ID, '2026-12-01T04:00:00.000Z'), outcome: 'liked' as const};
    const {deps, deleted} = removeDeps({rows: [liked]});
    expect((await removeCustomerTagWith(deps, PERSON)).ok).toBe(false);
    expect(deleted).toEqual([]);
  });
  it('a failed delete reports an error', async () => {
    const {deps} = removeDeps({rows: [row(ID, '2026-12-01T04:00:00.000Z')], error: true});
    const r = await removeCustomerTagWith(deps, PERSON);
    expect(!r.ok && r.error).toMatch(/failed/i);
  });
});

describe('restoreDay', () => {
  const now = new Date('2026-12-21T10:00:00.000Z'); // 18:00 PH on the 21st
  it('a past PH day is returned as YYYY-MM-DD', () => expect(restoreDay('2026-12-10T04:00:00.000Z', now)).toBe('2026-12-10'));
  it('PH day, not UTC day: 17:00Z on the 20th is already the 21st in PH, so today', () => expect(restoreDay('2026-12-20T17:00:00.000Z', now)).toBeUndefined());
  it("today is undefined (logContactWith only takes a past day)", () => expect(restoreDay('2026-12-21T02:00:00.000Z', now)).toBeUndefined());
  it('a future or unparsable date is undefined', () => {
    expect(restoreDay('2026-12-25T02:00:00.000Z', now)).toBeUndefined();
    expect(restoreDay('garbage', now)).toBeUndefined();
  });
});
