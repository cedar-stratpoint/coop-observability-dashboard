// RET-19 Task 7: adding a lead by hand. Pure: the server action (spin-leads-actions.ts) injects the session, the database and the clock.
// Nothing is sent: it records a person the team met or heard from. Imports only leaf modules (no value import of spin-leads-types:
// that reaches crm-compute and would bring back the load-order cycle test/load-order.test.ts guards).
import {emailKey, phoneKey} from './contacts-merge';
import type {ContactOutcome} from './customer-contacts';
import {igHandle} from './customer-links';
import {ADDED_BY_HAND, leadHandle} from './lead-handle';
import {manilaDayKey} from './pos-sales-compute';
import {isMissingColumn, spinLeadsNotSetUp, type DbError} from './supabase-errors';
import type {SpinLead} from './spin-leads-types';
export {ADDED_BY_HAND};

const HANDLE = /^[a-z0-9._]{1,30}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export const ALREADY_SIGNED_UP = 'This person already signed up at that time.';
export const ADD_NOT_SET_UP = 'Adding a lead is not set up yet in this environment (supabase/spin_wheel_leads_fixes.sql has not been applied). Nothing was saved.';
const fail = (error: string): {ok: false; error: string} => ({ok: false, error});

/** What the dialog sends. Every field is text; blank = not given. */
export type AddLeadInput = {name?: string; instagram?: string; email?: string; mobile?: string; pet?: string; campaign?: string; date?: string};
export type LeadKeys = {email: string | null; instagram: string | null; mobile: string | null};

export type NewLeadRow = {
  name: string | null; instagram: string | null; email: string | null; mobile: string | null; pet: string | null;
  prize: 'None'; campaign: string; collected_at: string; consent_at: null; added_by: string;
};

/** True for a lead the team added by hand (not collected at a booth). */
export const addedByHand = (l: Pick<SpinLead, 'addedBy'>): boolean => Boolean(l.addedBy);

/**
 * The row to insert, checked in code. At least an Instagram handle or an email (the table's contact check refuses a mobile-only
 * row); a mobile is an optional extra. collected_at = noon PH of the chosen day (not after today in Manila); prize 'None' (no voucher).
 */
export function validateAddLead(input: AddLeadInput, actor: string, now: Date = new Date()): {ok: true; row: NewLeadRow} | {ok: false; error: string} {
  const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  const igRaw = str(input.instagram);
  const instagram = igRaw ? igHandle(igRaw) : null;
  if (igRaw && (!instagram || !HANDLE.test(instagram))) return fail('That is not a valid Instagram handle (letters, numbers, dots and underscores, up to 30).');
  const emailRaw = str(input.email);
  const email = emailRaw ? emailKey(emailRaw) : null;
  if (emailRaw && (!email || !EMAIL.test(email) || email.length > 254)) return fail('The email address is not valid.');
  const mobileRaw = str(input.mobile);
  if (mobileRaw && (!phoneKey(mobileRaw) || mobileRaw.length > 40)) return fail('The mobile number is not valid.');
  if (!instagram && !email) return fail('Add an Instagram handle or an email. A mobile alone cannot be saved.');
  const name = str(input.name);
  const pet = str(input.pet);
  if (name.length > 120 || pet.length > 120) return fail('Keep the name and pet to 120 characters.');
  const campaign = str(input.campaign) || ADDED_BY_HAND;
  if (campaign.length > 120) return fail('The event is not valid.');
  const m = DAY.exec(str(input.date));
  const day = m ? `${m[1]}-${m[2]}-${m[3]}` : '';
  const t = Date.parse(`${day}T00:00:00Z`);
  // Round-trip through UTC to refuse days that do not exist (2026-02-30 would roll over to Mar 2).
  if (!m || !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day) return fail('The date is not valid (use a day like 2026-11-20).');
  if (day > manilaDayKey(now.toISOString())) return fail('The date cannot be in the future.');
  return {ok: true, row: {name: name || null, instagram, email, mobile: mobileRaw || null, pet: pet || null, prize: 'None', campaign, collected_at: `${day}T12:00:00+08:00`, consent_at: null, added_by: actor}};
}

/** The existing lead with the same Instagram (original or fixed handle), email or mobile, or null. Client-side, over the loaded leads. */
export function findDuplicateLead(leads: readonly SpinLead[], keys: LeadKeys): SpinLead | null {
  const ig = igHandle(keys.instagram);
  const email = emailKey(keys.email);
  const mobile = phoneKey(keys.mobile);
  if (!ig && !email && !mobile) return null;
  return (
    leads.find(
      (l) =>
        (ig && (igHandle(l.instagram) === ig || igHandle(leadHandle(l)) === ig)) ||
        (email && emailKey(l.email) === email) ||
        (mobile && phoneKey(l.mobile) === mobile),
    ) ?? null
  );
}

/** The "Also log a contact now" call: logged NOW (no contactedAt), channel from the best key, Result only on a log that has the column. */
export function logNowInput(keys: LeadKeys, outcome: ContactOutcome | null, legacy: boolean) {
  const channel = keys.instagram ? 'instagram' : keys.email ? 'email' : 'sms';
  return {...keys, channel, note: '', outcome: legacy ? null : outcome};
}

export type AddLeadResult = {ok: true; keys: LeadKeys} | {ok: false; error: string};

export interface AddLeadDeps {
  /** The signed-in email, or null with no session. */
  actor: () => Promise<string | null>;
  /** Returns the database error, or null. */
  insert: (row: NewLeadRow) => Promise<DbError | null>;
  now: () => Date;
}

export async function addLeadWith(deps: AddLeadDeps, input: AddLeadInput): Promise<AddLeadResult> {
  const by = await deps.actor();
  if (!by) return fail('Sign in again to add a lead.');
  const check = validateAddLead(input, by, deps.now());
  if (!check.ok) return check;
  const {row} = check;
  const error = await deps.insert(row);
  if (error) {
    console.warn(`spin-leads add: insert failed: ${error.message}`);
    if (error.code === '23505') return fail(ALREADY_SIGNED_UP);
    return fail(isMissingColumn(error) ? spinLeadsNotSetUp('Adding a lead', error) : 'Adding the lead failed. Nothing was saved.');
  }
  return {ok: true, keys: {email: row.email, instagram: row.instagram, mobile: row.mobile}};
}
