'use server';

import {revalidatePath, revalidateTag} from 'next/cache';
import {auth} from '@/auth';
import {devAuthEnabled} from './dev-auth';
import {fetchCrmSpinLeads} from './crm-data';
import {posClient, usingPosMock} from './pos-data';
import {fetchAllRows} from './pos-fetch-paginate';
import {SPIN_LEADS_TAG} from './spin-leads';
import {nameFills, newSpinLeadRows} from './spin-leads-sync';
import {fixLeadWith, type FixResult} from './spin-leads-fix';
import {addLeadWith, type AddLeadInput, type AddLeadResult} from './spin-leads-add';
import {reportsViewerEmail} from './reports-session';

export type UpdateLeadsResult = {ok: true; added: number; named: number; total: number} | {ok: false; error: string};

/**
 * The leads page's Update button: pull every spin-the-wheel lead from Shopify
 * (through the CRM worker) and add the ones Coop doesn't have yet.
 *
 * Rows already in spin_wheel_leads are never removed, and the only update is
 * filling an EMPTY name from Shopify (leads imported before Coop stored names).
 * Every other column of an existing row is left alone, so the button can be
 * pressed any number of times. Same guarantee as the CSV
 * import: ignoreDuplicates on the table's unique keys covers two presses that
 * race each other.
 */
export async function updateSpinLeads(): Promise<UpdateLeadsResult> {
  // The middleware already requires a sign-in for this page; this writes to the
  // prod table, so the action checks again rather than trusting its caller.
  if (!devAuthEnabled() && !(await auth().catch(() => null))?.user) return {ok: false, error: 'Sign in again to update leads.'};
  if (usingPosMock()) return {ok: false, error: 'Leads are not connected in this environment.'};

  let remote;
  try {
    remote = await fetchCrmSpinLeads();
  } catch (e) {
    console.warn(`spin-leads update: CRM read failed: ${e instanceof Error ? e.message : String(e)}`);
    return {ok: false, error: 'Could not reach the spin-wheel leads (CRM / Shopify). Nothing was changed.'};
  }

  const supabase = posClient();
  const readExisting = (cols: string) =>
    fetchAllRows('spin_wheel_leads contacts', (from, to) => supabase.from('spin_wheel_leads').select(cols).order('lead_id').range(from, to));
  let existing;
  try {
    // added_by (spin_wheel_leads_fixes.sql) marks hand-added leads; before that SQL runs there are none, so read without it.
    existing = await readExisting('email,instagram,name,added_by').catch((e) => {
      if (!/added_by/.test(e instanceof Error ? e.message : String(e))) throw e;
      return readExisting('email,instagram,name');
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.warn(`spin-leads update: reading existing leads failed: ${message}`);
    const hint = /name/.test(message) ? ' Run supabase/spin_wheel_leads_name.sql first.' : '';
    return {ok: false, error: `Could not read the current leads. Nothing was changed.${hint}`};
  }

  const stored = existing.map((r) => ({
    email: (r.email as string | null) ?? null,
    instagram: (r.instagram as string | null) ?? null,
    name: (r.name as string | null) ?? null,
    addedBy: (r.added_by as string | null | undefined) ?? null,
  }));
  const rows = newSpinLeadRows(remote, stored);
  const fills = nameFills(remote, stored);

  // Email and handle leads dedupe on their own unique key, hence two writes.
  for (const [col, batch] of [['email', rows.filter((r) => r.email)], ['instagram', rows.filter((r) => !r.email)]] as const) {
    if (!batch.length) continue;
    const {error} = await supabase
      .from('spin_wheel_leads')
      .upsert(batch, {onConflict: `${col},collected_at`, ignoreDuplicates: true});
    if (error) {
      console.warn(`spin-leads update: insert (${col}) failed: ${error.message}`);
      const hint = /picky/.test(error.message) ? ' Run supabase/spin_wheel_leads_picky.sql first.' : '';
      return {ok: false, error: `Saving new leads failed.${hint}`};
    }
  }

  // `.is('name', null)` keeps a name set in between (or by a racing press) as it is.
  // ponytail: one UPDATE per lead; a backlog this size is one event's worth, batch if it ever isn't.
  let named = 0;
  for (const f of fills) {
    const {error} = await supabase.from('spin_wheel_leads').update({name: f.name}).eq(f.column, f.value).is('name', null);
    if (error) {
      console.warn(`spin-leads update: filling a name failed: ${error.message}`);
      return {ok: false, error: `${rows.length} new leads saved, but filling names on older leads failed. Press Update again.`};
    }
    named++;
  }

  revalidateTag(SPIN_LEADS_TAG, 'max');
  revalidatePath('/customers/leads');
  revalidatePath('/offline-sales/events', 'layout'); // the list and each event's own page
  return {ok: true, added: rows.length, named, total: existing.length + rows.length};
}

/**
 * RET-19: fix a lead's Instagram handle. The corrected handle goes in `instagram_fixed` beside the original (never over it);
 * an empty handle, or the original again, clears the fix. The actor is the signed-in email read here, never client-sent.
 */
export async function fixLeadInstagram(leadId: string, handle: string): Promise<FixResult> {
  if (usingPosMock()) return {ok: false, error: 'Leads are not connected in this environment.'};
  if (typeof leadId !== 'string' || !leadId) return {ok: false, error: 'That lead was not found. Refresh the page.'};
  const supabase = posClient();
  const res = await fixLeadWith(
    {
      actor: reportsViewerEmail,
      original: async (id) => {
        const {data, error} = await supabase.from('spin_wheel_leads').select('instagram').eq('lead_id', id).maybeSingle();
        if (error) throw new Error(error.message);
        return data ? {found: true, instagram: (data.instagram as string | null) ?? null} : {found: false};
      },
      update: async (id, patch) => {
        const {error} = await supabase.from('spin_wheel_leads').update(patch).eq('lead_id', id);
        return error ? {message: error.message, code: error.code} : null;
      },
      now: () => new Date().toISOString(),
    },
    leadId,
    String(handle ?? ''),
  ).catch((e): FixResult => {
    console.warn(`spin-leads fix: read failed: ${e instanceof Error ? e.message : String(e)}`);
    return {ok: false, error: 'Could not read the lead. Nothing was saved.'};
  });
  if (res.ok) {
    revalidateTag(SPIN_LEADS_TAG, 'max');
    revalidatePath('/customers/leads');
    revalidatePath('/offline-sales/events', 'layout');
  }
  return res;
}

/**
 * RET-19: add a lead by hand (prize 'None', added_by = the signed-in email read here, never client-sent). The caller logs a contact
 * afterwards with logContact when the owner ticked "also log a contact now".
 */
export async function addLead(input: AddLeadInput): Promise<AddLeadResult> {
  if (usingPosMock()) return {ok: false, error: 'Leads are not connected in this environment.'};
  const supabase = posClient();
  const res = await addLeadWith(
    {
      actor: reportsViewerEmail,
      insert: async (row) => {
        const {error} = await supabase.from('spin_wheel_leads').insert(row);
        return error ? {message: error.message, code: error.code} : null;
      },
      now: () => new Date(),
    },
    input && typeof input === 'object' ? input : {},
  );
  if (res.ok) {
    revalidateTag(SPIN_LEADS_TAG, 'max');
    revalidatePath('/customers/leads');
    revalidatePath('/offline-sales/events', 'layout');
  }
  return res;
}
