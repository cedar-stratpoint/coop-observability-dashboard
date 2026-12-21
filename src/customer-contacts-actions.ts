'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {setAttemptsWith} from './attempts-set';
import {CUSTOMER_CONTACTS_TAG, getCustomerContactLog} from './customer-contacts-data';
import {getCustomerLinks} from './customer-links-data';
import {contactsOf, contactStatus, type Person} from './person-identity';
import {deleteContactWith, removeCustomerTagWith, type RemoveTagResult, logContactsWith, logContactWith, undoContactsWith, type BulkContactDeps, type BulkLogResult, type ContactChannel, type ContactKeys, type ContactLogDeps, type ContactOutcome, type ContactResult, type UndoResult} from './customer-contacts';
import {posClient, usingPosMock} from './pos-data';
import {reportsViewerEmail} from './reports-session';
import {writeError} from './supabase-errors';

// "Log contact" on the Website CRM page's Customers tab (RET-05). The rules (validation, delete-own) live in the pure
// src/customer-contacts.ts; this file only wires the session and the service-role client. It records a contact that a
// person already made by hand: nothing here, or anywhere in the log, sends a message.

const PAGE = '/customers/website-crm';

function deps(): ContactLogDeps {
  const supabase = posClient();
  return {
    // The signed-in email, lower-cased (dev bypass: dev@localhost). No session = null: never a shared "coop" author.
    actor: reportsViewerEmail,
    insert: async (row) => writeError(await supabase.from('customer_contacts').insert(row)),
    // Filtered by id AND created_by in one statement: another person's row matches nothing and is left alone.
    deleteOwn: async (id, by) => {
      const r = await supabase.from('customer_contacts').delete().eq('id', id).eq('created_by', by).select('id'); // pagination-ok: a delete by primary key returns at most one row
      return {error: writeError(r), deleted: r.data?.length ?? 0};
    },
    // RET-34: the only widening of delete-own. Filtered by id AND outcome = 'customer': any other row matches nothing.
    deleteCustomerMark: async (id) => {
      const r = await supabase.from('customer_contacts').delete().eq('id', id).eq('outcome', 'customer').select('id'); // pagination-ok: a delete by primary key returns at most one row
      return {error: writeError(r), deleted: r.data?.length ?? 0};
    },
  };
}

function done<T extends {ok: boolean}>(r: T): T {
  if (r.ok) {
    updateTag(CUSTOMER_CONTACTS_TAG); // read-your-own-write: the next render waits for the fresh log
    revalidatePath(PAGE);
    revalidatePath('/customers/leads'); // RET-17: the Event leads page logs too
  }
  return r;
}

/** Logs a contact against an email, an Instagram handle or a mobile (at least one; RET-17), optionally a result (`outcome`; legacy `replied` = 'replied') and a past PH day ("When"). */
export async function logContact(input: {email?: string | null; instagram?: string | null; mobile?: string | null; channel: string; note: string; replied?: boolean; outcome?: ContactOutcome | null; contactedAt?: string}): Promise<ContactResult> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  return done(await logContactWith(deps(), input));
}

export async function deleteContact(id: string): Promise<ContactResult> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  return done(await deleteContactWith(deps(), id));
}

/** RET-23: Undo of an attempts edit (the row setAttempts returned); delete-own, worded as an attempts edit. */
export async function undoAttempts(id: string): Promise<ContactResult> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  return done(await deleteContactWith(deps(), id, 'attempts'));
}

function bulkDeps(): BulkContactDeps {
  const supabase = posClient();
  return {
    actor: reportsViewerEmail,
    // One statement = all or nothing; the new ids come back so the toast can undo.
    insertMany: async (rows) => {
      const r = await supabase.from('customer_contacts').insert(rows).select('id'); // pagination-ok: returns only the rows just inserted (at most 500)
      return {error: writeError(r), ids: (r.data ?? []).map((x: {id: string}) => String(x.id))};
    },
    deleteOwnMany: async (ids, by) => {
      const r = await supabase.from('customer_contacts').delete().in('id', ids).eq('created_by', by).select('id'); // pagination-ok: at most 500 ids
      return {error: writeError(r), deleted: r.data?.length ?? 0};
    },
  };
}

/**
 * Bulk "Log contact" (RET-19): one result, channel, note and day for many people, in one insert (all or nothing). People with
 * no loggable key are skipped and counted. `legacy` mirrors the single log: the lead-key columns are not applied yet.
 */
export async function logContacts(
  people: ContactKeys[],
  input: {channel: ContactChannel; outcome?: ContactOutcome | null; note?: string; contactedAt?: string},
  legacy = false,
): Promise<BulkLogResult> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  return done(await logContactsWith(bulkDeps(), people, input, legacy));
}

/** Undoes a bulk log: deletes the given contacts, only those the signed-in person logged. */
export async function undoContacts(ids: string[]): Promise<UndoResult> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  return done(await undoContactsWith(bulkDeps(), ids));
}

/**
 * RET-23: sets a lead's attempts by hand (0 to ATTEMPTS_SET_MAX). The server reads the lead's status first and refuses Customer,
 * Wrong IG, Private IG and Unknown (P2). Returns the new row's id: Undo = undoAttempts(id).
 */
export async function setAttempts(person: Person, attempts: number): Promise<{ok: true; id: string} | {ok: false; error: string}> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  const supabase = posClient();
  return done(await setAttemptsWith({
    actor: reportsViewerEmail,
    statusOf: async (p) => {
      const [log, links] = await Promise.all([getCustomerContactLog().catch(() => null), getCustomerLinks().catch(() => null)]);
      return contactStatus(p, log?.rows ?? null, links ?? [], {legacy: log?.legacy ?? false, sets: log?.sets ?? []});
    },
    insert: async (row) => {
      const r = await supabase.from('customer_contacts').insert(row).select('id'); // pagination-ok: returns the one row just inserted
      return {error: writeError(r), id: r.data?.[0]?.id ? String(r.data[0].id) : null};
    },
  }, person, attempts));
}

/**
 * RET-34: removes a lead's Customer tag (every Customer mark behind it, linked rows included, by whoever logged it). Any signed-in
 * team member may; other contacts stay delete-own. Undo = logContacts([keys], {channel: 'other', outcome: 'customer', contactedAt: restoreDay(newestAt)}).
 */
export async function removeCustomerTag(person: Person): Promise<RemoveTagResult> {
  if (usingPosMock()) return {ok: false, error: 'The contact log is not connected in this environment.'};
  const supabase = posClient();
  return done(await removeCustomerTagWith({
    actor: reportsViewerEmail,
    customerRowsOf: async (p) => {
      const [log, links] = await Promise.all([getCustomerContactLog().catch(() => null), getCustomerLinks().catch(() => null)]);
      if (!log || !links) return null;
      const rows = contactsOf(p, log.rows, links, {legacy: log.legacy, sets: log.sets});
      return rows ? rows.filter((r) => r.outcome === 'customer') : null;
    },
    // One statement; still filtered on outcome so it can never remove any other kind of contact.
    deleteCustomerMarks: async (ids) => {
      const r = await supabase.from('customer_contacts').delete().in('id', ids).eq('outcome', 'customer').select('id'); // pagination-ok: ids come from one lead's marks
      return {error: writeError(r), deleted: r.data?.length ?? 0};
    },
  }, person));
}
