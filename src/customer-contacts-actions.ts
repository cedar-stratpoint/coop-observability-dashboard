'use server';

import {revalidatePath, updateTag} from 'next/cache';
import {CUSTOMER_CONTACTS_TAG} from './customer-contacts-data';
import {deleteContactWith, logContactWith, type ContactLogDeps, type ContactOutcome, type ContactResult} from './customer-contacts';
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
  };
}

function done(r: ContactResult): ContactResult {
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
