/**
 * RET-23 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 2, P1, P2): the team sets a lead's attempts by
 * hand. A set is one customer_contacts row with `attempts_set` (supabase/customer_contacts_attempts_set.sql): channel other, no
 * note, no result. It is a base count from that moment on, never a contact (contactStatus in src/person-identity.ts). Pure;
 * src/customer-contacts-actions.ts wires the session, the status read and the insert. Undo = undoAttempts(id).
 */
import {loggableKeys, NOT_SET_UP as LOG_NOT_SET_UP, SIGN_IN, type ContactKeys, type NewContactRow} from './customer-contacts';
import type {ContactStatus, Person} from './person-identity';
import {notCounted, type StatusKey} from './spin-leads-types';
import {isMissingColumn, isMissingTable, type DbError} from './supabase-errors';

/** The highest count the team can set (the database check says the same). */
export const ATTEMPTS_SET_MAX = 20;

export const ATTEMPTS_NOT_SET_UP = 'Setting attempts by hand is not set up yet in this environment (supabase/customer_contacts_attempts_set.sql has not been applied). Nothing was saved.';

/** P2: no editor, and the server refuses, where attempts are not counted (Customer, Wrong IG, Private IG) or the status is unknown. */
export const canSetAttempts = (s: ContactStatus): boolean => s.state !== 'unknown' && !notCounted(s);

const NOT_COUNTED_FOR: Partial<Record<StatusKey, string>> = {customer: 'Customer leads (already bought)', invalid_handle: 'Wrong IG leads (fix the handle first)', private_account: 'Private IG leads', unknown: 'a lead whose status is unknown'};

/** A whole number from 0 to ATTEMPTS_SET_MAX; a string "2" is refused (the client sends a number). */
export function readAttemptsInput(n: unknown): number | {error: string} {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= ATTEMPTS_SET_MAX ? n : {error: `Attempts must be a whole number from 0 to ${ATTEMPTS_SET_MAX}.`};
}

/** The editor's typed text, read through readAttemptsInput; an empty box is refused (Number('') would be 0). */
export const readAttemptsText = (text: string): number | {error: string} => readAttemptsInput(text.trim() === '' ? null : Number(text));

/** The row a set writes: only the keys given (already loggableKeys), no outcome and no contacted_at (the database stamps now()). */
export function attemptsSetRow(k: ContactKeys, n: number, by: string): NewContactRow & {attempts_set: number} {
  return {
    customer_email: k.email,
    ...(k.instagram ? {contact_instagram: k.instagram} : {}),
    ...(k.mobile ? {contact_mobile: k.mobile} : {}),
    channel: 'other',
    note: null,
    created_by: by,
    attempts_set: n,
  };
}

export type AttemptsSetDeps = {
  /** The signed-in user's lower-cased email, or null with no session. */
  actor: () => Promise<string | null>;
  /** The person's status now, from the log as the page reads it. */
  statusOf: (p: Person) => Promise<ContactStatus>;
  insert: (row: NewContactRow & {attempts_set: number}) => Promise<{error: DbError | null; id: string | null}>;
};

const fail = (error: string): {ok: false; error: string} => ({ok: false, error});
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
/** The setting is refused by the check added with the column (an older check would not name it). */
const isAttemptsCheck = (e: DbError): boolean => e.code === '23514' && /customer_contacts_attempts_set_check/.test(e.message);

export async function setAttemptsWith(deps: AttemptsSetDeps, person: unknown, n: unknown): Promise<{ok: true; id: string} | {ok: false; error: string}> {
  const v = readAttemptsInput(n);
  if (typeof v !== 'number') return fail(v.error);
  const by = await deps.actor();
  if (!by) return fail(SIGN_IN);
  const o = (person !== null && typeof person === 'object' ? person : {}) as Record<string, unknown>;
  const alts = Array.isArray(o.instagramAlts) ? o.instagramAlts.filter((a): a is string => typeof a === 'string') : [];
  const p: Person = {email: str(o.email), instagram: str(o.instagram), mobile: str(o.mobile), instagramAlts: alts};
  const keys = loggableKeys(p);
  if (!keys.email && !keys.instagram && !keys.mobile) return fail('This person has no email, Instagram or mobile to set attempts against.');
  const status = await deps.statusOf(p);
  if (!canSetAttempts(status)) return fail(`Attempts are not counted for ${NOT_COUNTED_FOR[status.customer ? 'customer' : status.state] ?? 'this lead'}.`);
  const {error, id} = await deps.insert(attemptsSetRow(keys, v, by));
  if (error) {
    if (isMissingTable(error)) return fail(LOG_NOT_SET_UP);
    if (isMissingColumn(error) || isAttemptsCheck(error)) return fail(ATTEMPTS_NOT_SET_UP);
    console.warn(`customer_contacts attempts set failed: ${error.code ?? ''} ${error.message}`);
    return fail('Setting the attempts failed. Nothing was saved; try again.');
  }
  return id ? {ok: true, id} : fail('Setting the attempts failed; refresh to check.');
}
