/**
 * The manual contact log (RET-05, table customer_contacts, DDL supabase/customer_contacts.sql): a DM, SMS, call,
 * hand-sent email or other contact a team member logs against a website customer, or (RET-17,
 * supabase/customer_contacts_lead_keys.sql) against an event lead by Instagram handle or mobile, with "they replied". Pure: the session, the insert and
 * the delete are injected, so the rules below are unit-tested (test/customer-contacts.test.ts) and the server action
 * (src/customer-contacts-actions.ts) and the read seam (src/customer-contacts-data.ts) only wire them.
 *
 * Nothing here sends anything: this records that a person reached out by hand, it never reaches out.
 */
import {emailKey, phoneKey} from './contacts-merge';
import {igHandle} from './customer-links';
import {fetchAllRows, type MakePage} from './pos-fetch-paginate';
import {ATTEMPT_LIMIT, type Person} from './person-identity';
import {manilaDayKey} from './pos-sales-compute';
import {isMissingColumn, isMissingTable, type DbError} from './supabase-errors';

/**
 * In the order the Log contact dialog lists them: the most used first. Stage 7B added instagram / facebook / viber (the DB
 * check widens with supabase/customer_contacts_channels_7b.sql); 'dm' stays, as "DM (other app)", so older rows stay valid.
 */
export const CONTACT_CHANNELS = ['instagram', 'facebook', 'viber', 'dm', 'sms', 'call', 'email', 'other'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];
export const CHANNEL_LABEL: Readonly<Record<ContactChannel, string>> = Object.freeze({
  instagram: 'Instagram',
  facebook: 'Facebook',
  viber: 'Viber',
  dm: 'DM (other app)',
  sms: 'SMS',
  call: 'Call',
  email: 'Email (by hand)',
  other: 'Other',
});
/**
 * The Contact Result (RET-19, supabase/customer_contacts_outcome.sql): what came back from a contact. null = no reply yet.
 * `replied` on a contact stays as the derived boolean `outcome === 'replied'` for older callers.
 */
export const CONTACT_OUTCOMES = ['liked', 'replied', 'invalid_handle', 'private_account', 'customer'] as const;
export type ContactOutcome = (typeof CONTACT_OUTCOMES)[number];
export const OUTCOME_LABEL: Readonly<Record<ContactOutcome, string>> = Object.freeze({
  liked: 'Liked, no reply',
  replied: 'Replied',
  invalid_handle: "Wrong / can't find IG",
  private_account: 'Private IG (DM in requests)',
  customer: 'Customer (already bought)',
});
const NO_REPLY_LABEL = 'No reply yet';
/** The label of a result; null = "No reply yet". */
export const outcomeLabel = (o: ContactOutcome | null): string => (o ? OUTCOME_LABEL[o] : NO_REPLY_LABEL);
/** The outcome of a stored row: the column when valid, else (column missing / older row) replied -> 'replied'. */
const outcomeOfRow = (outcome: unknown, replied: unknown): ContactOutcome | null =>
  (CONTACT_OUTCOMES as readonly unknown[]).includes(outcome) ? (outcome as ContactOutcome) : replied === true ? 'replied' : null;

/** Characters; the table checks the same limit. */
export const CONTACT_NOTE_MAX = 500;

/**
 * One logged contact as the page reads it. At least one of email / instagram / mobile is set (RET-17): instagram as igHandle
 * (no "@", lower case), mobile as phoneKey (last 10 digits). `replied` = the person answered (D2).
 */
export type CustomerContact = {
  id: string;
  email: string | null;
  instagram: string | null;
  mobile: string | null;
  channel: ContactChannel;
  note: string | null;
  /** Derived: outcome === 'replied'. */
  replied: boolean;
  outcome: ContactOutcome | null;
  contactedAt: string;
  createdBy: string;
  /** Display only, set by the leads page: an invalid_handle log on a handle since fixed (kept in the history, not counted). */
  oldHandle?: boolean;
};

export type ContactResult = {ok: true} | {ok: false; error: string};
/**
 * The row written. The RET-17 columns are present only when used, so an email-only contact is exactly the pre-RET-17 row
 * and keeps working on a database where supabase/customer_contacts_lead_keys.sql has not been applied yet.
 */
export type NewContactRow = {
  customer_email: string | null;
  contact_instagram?: string;
  contact_mobile?: string;
  replied?: true;
  outcome?: ContactOutcome;
  /** Only for a past day ("When"); otherwise the database's now(). */
  contacted_at?: string;
  channel: ContactChannel;
  note: string | null;
  created_by: string;
};
export type ContactInput = {
  email: string | null;
  instagram: string | null;
  mobile: string | null;
  channel: ContactChannel;
  note: string | null;
  /** Derived: outcome === 'replied'. */
  replied: boolean;
  outcome: ContactOutcome | null;
  /** Set only when the "When" day is before today (PH): noon PH that day. Absent = now. */
  contactedAt?: string;
};

export interface ContactLogDeps {
  /** The signed-in user's lower-cased email, or null with no session. Never taken from the input. */
  actor: () => Promise<string | null>;
  insert: (row: NewContactRow) => Promise<DbError | null>;
  /** Deletes the row with this id ONLY when created_by is `by`; returns how many rows went. */
  deleteOwn: (id: string, by: string) => Promise<{error: DbError | null; deleted: number}>;
  /** RET-34: deletes the row with this id ONLY when its outcome is 'customer' (any author); returns how many rows went. */
  deleteCustomerMark: (id: string) => Promise<{error: DbError | null; deleted: number}>;
}

export const NOT_SET_UP = 'The contact log is not set up yet in this environment (supabase/customer_contacts.sql has not been applied). Nothing was saved.';
export const SIGN_IN = 'Sign in again to log contacts.';
const LEAD_KEYS_NOT_SET_UP = 'Logging by Instagram or mobile, and "they replied", is not set up yet in this environment (supabase/customer_contacts_lead_keys.sql has not been applied). Nothing was saved.';
const OUTCOME_NOT_SET_UP = 'Logging "Liked", "Wrong IG", "Private IG" or "Customer" is not set up yet in this environment (supabase/customer_contacts_outcome.sql, supabase/customer_contacts_outcome_private.sql and supabase/customer_contacts_outcome_customer.sql have not all been applied). Nothing was saved.';
const CHANNEL_NOT_ENABLED = "This channel isn't enabled in the database yet — run the Stage 7B SQL (supabase/customer_contacts_channels_7b.sql). Nothing was saved.";
/** The pre-7B channel check refused the row (Postgres check_violation 23514 on customer_contacts_channel_check). */
const isOldChannelCheck = (e: DbError): boolean => e.code === '23514' && /customer_contacts_channel_check/.test(e.message);
/** The pre-RET-17 NOT NULL on customer_email refused a row without an email (Postgres not_null_violation 23502). */
const isOldEmailNotNull = (e: DbError): boolean => e.code === '23502' && /customer_email/.test(e.message);
/** Wrong IG and Private IG are about a handle: they cannot be logged on someone who has none (it would sit on their email and mark nobody's handle). */
export const NEEDS_INSTAGRAM = 'Wrong IG and Private IG need an Instagram handle.';
export const needsInstagram = (o: ContactOutcome | null): boolean => o === 'invalid_handle' || o === 'private_account';
/** The Result choices a Log offers, in order (null = No reply yet). Wrong IG and Private IG only when there is a handle to mark. */
export const resultChoices = (hasInstagram: boolean): (ContactOutcome | null)[] => [null, ...CONTACT_OUTCOMES.filter((o) => hasInstagram || !needsInstagram(o))];
/** A widened outcome check (customer_contacts_outcome_private.sql, customer_contacts_outcome_customer.sql) is not applied: Postgres check_violation 23514. */
const isOldOutcomeCheck = (e: DbError): boolean => e.code === '23514' && /customer_contacts_outcome_check/.test(e.message);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE = /^[a-z0-9._]{1,30}$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string): {ok: false; error: string} => ({ok: false, error});

/** The keys of a person a contact can be logged against. */
export type ContactKeys = {email: string | null; instagram: string | null; mobile: string | null};

/**
 * The keys as readContactInput stores them (emailKey / igHandle / phoneKey), with every key it would refuse dropped (null): a
 * booth mobile "N/A" or an Instagram "@karla sy" must not block logging by a good email. `legacy` (supabase/
 * customer_contacts_lead_keys.sql not applied) keeps the email only, the one key the old table takes. What comes back always
 * passes readContactInput; the server still checks.
 */
export function loggableKeys(p: ContactKeys, legacy = false): ContactKeys {
  const email = emailKey(p.email);
  const instagram = igHandle(p.instagram);
  return {
    email: email && EMAIL.test(email) && email.length <= 254 ? email : null,
    instagram: !legacy && instagram && HANDLE.test(instagram) ? instagram : null,
    mobile: legacy ? null : phoneKey(p.mobile),
  };
}

/** At least one key a contact can be logged against (no key = no Log button, status Unknown). */
export function hasLoggableKey(p: ContactKeys, legacy = false): boolean {
  const k = loggableKeys(p, legacy);
  return Boolean(k.email || k.instagram || k.mobile);
}

/**
 * "When" (owner 2026-11-25: editable last contacted): a PH day 'YYYY-MM-DD', not after today in Manila. Today = undefined (the
 * database stamps now(), so the order of today's contacts holds); a past day = noon PH that day, which reads back as that PH day.
 */
function readContactedAt(raw: unknown, now: Date): {at?: string} | {error: string} {
  if (raw === undefined || raw === null || raw === '') return {};
  const m = typeof raw === 'string' ? DAY.exec(raw.trim()) : null;
  const day = m ? `${m[1]}-${m[2]}-${m[3]}` : '';
  // Round-trip through UTC to refuse days that do not exist (2026-02-30 would roll over to Mar 2).
  const t = Date.parse(`${day}T00:00:00Z`);
  if (!m || !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day) return {error: 'The date is not valid (use a day like 2026-11-20).'};
  const today = manilaDayKey(now.toISOString());
  if (day > today) return {error: 'The date cannot be in the future.'};
  return day === today ? {} : {at: `${day}T12:00:00+08:00`};
}

/**
 * The input of "Log contact", checked in code: at least one of a real email, an Instagram handle or a mobile (each given one
 * must be valid), a closed channel, a note of at most 500 characters, an optional boolean `replied` and an optional "When" day.
 */
export function readContactInput(input: unknown, now: Date = new Date()): ContactInput | {error: string} {
  const o = (input !== null && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  const emailRaw = str(o.email);
  const email = emailRaw ? emailKey(emailRaw) : null;
  if (emailRaw && (!email || !EMAIL.test(email) || email.length > 254)) return {error: 'The email address is not valid.'};
  const igRaw = str(o.instagram);
  const instagram = igRaw ? igHandle(igRaw) : null;
  if (igRaw && (!instagram || !HANDLE.test(instagram))) return {error: 'The Instagram handle is not valid.'};
  const mobileRaw = str(o.mobile);
  const mobile = mobileRaw ? phoneKey(mobileRaw) : null;
  if (mobileRaw && !mobile) return {error: 'The mobile number is not valid.'};
  if (!email && !instagram && !mobile) return {error: 'This person has no email, Instagram or mobile to log a contact against.'};
  if (!(CONTACT_CHANNELS as readonly unknown[]).includes(o.channel)) return {error: `Pick a channel: ${CONTACT_CHANNELS.join(', ')}.`};
  if (o.note !== undefined && o.note !== null && typeof o.note !== 'string') return {error: 'The note must be text.'};
  const note = typeof o.note === 'string' ? o.note.trim() : '';
  if (note.length > CONTACT_NOTE_MAX) return {error: `Keep the note to ${CONTACT_NOTE_MAX} characters.`};
  if (o.replied !== undefined && o.replied !== null && typeof o.replied !== 'boolean') return {error: '"They replied" must be yes or no.'};
  if (o.outcome !== undefined && o.outcome !== null && !(CONTACT_OUTCOMES as readonly unknown[]).includes(o.outcome)) return {error: `Pick a result: ${CONTACT_OUTCOMES.join(', ')}.`};
  // The legacy `replied: true` means 'replied'; when both are given, `outcome` wins.
  const outcome: ContactOutcome | null = (o.outcome as ContactOutcome | undefined | null) ?? (o.replied === true ? 'replied' : null);
  if (needsInstagram(outcome) && !instagram) return {error: NEEDS_INSTAGRAM};
  const when = readContactedAt(o.contactedAt, now);
  if ('error' in when) return when;
  return {email, instagram, mobile, channel: o.channel as ContactChannel, note: note || null, replied: outcome === 'replied', outcome, ...(when.at ? {contactedAt: when.at} : {})};
}

/** The row a validated input writes; one place so a single log and a bulk log write the same shape. */
function rowOf(v: ContactInput, by: string): NewContactRow {
  return {
    customer_email: v.email,
    ...(v.instagram ? {contact_instagram: v.instagram} : {}),
    ...(v.mobile ? {contact_mobile: v.mobile} : {}),
    ...(v.outcome === 'replied' ? {replied: true as const} : {}),
    ...(v.outcome ? {outcome: v.outcome} : {}),
    ...(v.contactedAt ? {contacted_at: v.contactedAt} : {}),
    channel: v.channel,
    note: v.note,
    created_by: by,
  };
}

/** The same row without `outcome`: 'replied' still saves through the old `replied` column before customer_contacts_outcome.sql. */
const withoutOutcome = (row: NewContactRow): NewContactRow => {
  const {outcome: _omit, ...rest} = row;
  return rest;
};

/** The message for a failed insert (single or bulk); nothing was saved in either case. */
function insertFailure(error: DbError, outcome: ContactOutcome | null): {ok: false; error: string} {
  if (isMissingTable(error)) return fail(NOT_SET_UP);
  // Every result but 'replied' (which falls back to the old `replied` column) needs the outcome column.
  if (isMissingColumn(error) && outcome !== null && outcome !== 'replied') return fail(OUTCOME_NOT_SET_UP);
  if (isOldOutcomeCheck(error)) return fail(OUTCOME_NOT_SET_UP);
  if (isMissingColumn(error) || isOldEmailNotNull(error)) return fail(LEAD_KEYS_NOT_SET_UP);
  if (isOldChannelCheck(error)) return fail(CHANNEL_NOT_ENABLED);
  console.warn(`customer_contacts insert failed: ${error.code ?? ''} ${error.message}`);
  return fail('Saving the contact failed. Nothing was saved; try again.');
}

export async function logContactWith(deps: ContactLogDeps, input: unknown, now: Date = new Date()): Promise<ContactResult> {
  const v = readContactInput(input, now);
  if ('error' in v) return fail(v.error);
  const by = await deps.actor();
  if (!by) return fail(SIGN_IN);
  const row = rowOf(v, by);
  let error = await deps.insert(row);
  if (error && isMissingColumn(error) && v.outcome === 'replied') error = await deps.insert(withoutOutcome(row));
  return error ? insertFailure(error, v.outcome) : {ok: true};
}

/** The most people one bulk log (and one undo) takes. */
export const BULK_MAX = 500;

/**
 * The rows of a bulk log (RET-19 D4): each person goes through the same checks as a single log (loggableKeys, then
 * readContactInput), so a junk handle or "N/A" mobile never blocks a good email and legacy behaves the same. A person with no
 * loggable key is skipped and counted. The shared fields (channel, note, day, result) are checked once: a bad one is an error.
 */
export function buildBulkRows(
  people: unknown,
  input: {channel?: unknown; note?: unknown; outcome?: unknown; contactedAt?: unknown},
  legacy: boolean,
  by: string,
  now: Date = new Date(),
): {rows: NewContactRow[]; skipped: number; noInstagram: number} | {error: string} {
  // Client-sent: anything can arrive, so a malformed list is an error result, never a throw.
  if (!Array.isArray(people) || !people.every((p) => typeof p === 'object' && p !== null && !Array.isArray(p))) return {error: 'Select at least one person.'};
  if (people.length === 0) return {error: 'Select at least one person.'};
  if (people.length > BULK_MAX) return {error: `Select up to ${BULK_MAX} at a time.`};
  const rows: NewContactRow[] = [];
  let skipped = 0;
  let noInstagram = 0;
  const wrongIg = needsInstagram((input.outcome as ContactOutcome | undefined) ?? null);
  // One person, one row. People are the same person when linked, directly or through others, by an email or an Instagram handle
  // (connected components, so input order never matters). A mobile does not link: a household phone can belong to two customers.
  // The row uses the first member, in input order, that has a loggable key.
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = parent.get(x) ?? x;
    while (r !== (parent.get(r) ?? r)) r = parent.get(r) ?? r;
    parent.set(x, r);
    return r;
  };
  let all = (people as ContactKeys[]).map((p) => loggableKeys(p, legacy));
  // Wrong IG (I1): a person with no loggable handle is left out and counted, not a failure for everyone else.
  if (wrongIg) {
    const withIg = all.filter((k) => k.instagram);
    noInstagram = all.length - withIg.length;
    skipped += noInstagram;
    all = withIg;
  }
  for (const k of all) {
    const ids = [k.email && `e:${k.email}`, k.instagram && `i:${k.instagram}`].filter((x): x is string => !!x);
    for (const id of ids) parent.set(find(id), find(ids[0]));
  }
  const done = new Set<string>();
  for (const k of all) {
    if (!k.email && !k.instagram && !k.mobile) {
      skipped++;
      continue;
    }
    const first = k.email ? `e:${k.email}` : k.instagram ? `i:${k.instagram}` : null;
    if (first) {
      const root = find(first);
      if (done.has(root)) continue;
      done.add(root);
    }
    const v = readContactInput({...input, ...k}, now);
    if ('error' in v) return {error: v.error};
    rows.push(rowOf(v, by));
  }
  if (rows.length === 0) return {error: wrongIg ? 'None of the selected have an Instagram handle to mark as wrong.' : 'None of the selected have an email, Instagram or mobile to log a contact against.'};
  return {rows, skipped, noInstagram};
}

export type BulkLogResult = {ok: true; logged: number; skipped: number; /** Of `skipped`, the ones with no Instagram handle (Wrong IG only). */ noInstagram: number; ids: string[]} | {ok: false; error: string};
export type UndoResult = {ok: true; undone: number} | {ok: false; error: string};

export interface BulkContactDeps {
  actor: ContactLogDeps['actor'];
  /** ONE insert for every row (all or nothing); returns the new ids so the log can be undone. */
  insertMany: (rows: NewContactRow[]) => Promise<{error: DbError | null; ids: string[]}>;
  /** Deletes those ids ONLY where created_by is `by`; returns how many rows went. */
  deleteOwnMany: (ids: string[], by: string) => Promise<{error: DbError | null; deleted: number}>;
}

export async function logContactsWith(
  deps: BulkContactDeps,
  people: unknown,
  input: Parameters<typeof buildBulkRows>[1],
  legacy: boolean,
  now: Date = new Date(),
): Promise<BulkLogResult> {
  const by = await deps.actor();
  if (!by) return fail(SIGN_IN);
  const built = buildBulkRows(people, input, legacy, by, now);
  if ('error' in built) return fail(built.error);
  let r = await deps.insertMany(built.rows);
  const outcome = built.rows[0].outcome ?? (built.rows[0].replied ? 'replied' : null);
  if (r.error && isMissingColumn(r.error) && outcome === 'replied') r = await deps.insertMany(built.rows.map(withoutOutcome));
  if (r.error) return insertFailure(r.error, outcome);
  return {ok: true, logged: built.rows.length, skipped: built.skipped, noInstagram: built.noInstagram, ids: r.ids};
}

/** Undo a bulk log: delete-own, so only rows the caller logged go; returns how many. */
export async function undoContactsWith(deps: BulkContactDeps, ids: unknown): Promise<UndoResult> {
  if (!Array.isArray(ids) || ids.length > BULK_MAX || !ids.every((i) => typeof i === 'string' && UUID.test(i))) return fail('Those contacts could not be found.');
  const by = await deps.actor();
  if (!by) return fail(SIGN_IN);
  if (ids.length === 0) return {ok: true, undone: 0};
  const {error, deleted} = await deps.deleteOwnMany(ids as string[], by);
  if (error) {
    console.warn(`customer_contacts undo failed: ${error.code ?? ''} ${error.message}`);
    return fail('Undoing the log failed; delete the contacts one by one from each person.');
  }
  return {ok: true, undone: deleted};
}

/** What a delete-own removes: a logged contact, or (RET-23 Undo) an attempts edit; only the wording differs. */
const DELETE_TEXT = {
  contact: {missing: 'That contact could not be found.', failed: 'Deleting the contact failed; try again.', notMine: 'You can only delete a contact you logged (or it is already gone).'},
  attempts: {missing: 'That times-contacted edit could not be found.', failed: 'Undoing the times-contacted edit failed; try again.', notMine: 'You can only undo a times-contacted edit you made (or it is already undone).'},
} as const;

/**
 * Whether the viewer may delete this row (the UI mirror of the server rule below): their own row, or a Customer mark by anyone.
 * Every other contact stays delete-own. No viewer = no.
 */
export function canDeleteContact(row: Pick<CustomerContact, 'createdBy' | 'outcome'>, viewer: string | null): boolean {
  if (!viewer) return false;
  return row.createdBy === viewer || row.outcome === 'customer';
}

/**
 * Delete-own, plus (RET-34) the Customer mark of anyone. The first delete is filtered by id AND the caller's email, so another
 * person's row matches nothing and stays; only then, and never for the 'attempts' variant, a second delete filtered by id AND
 * outcome = 'customer' removes a wrong Customer tag whoever logged it. The server enforces it, not the UI.
 */
export async function deleteContactWith(deps: ContactLogDeps, id: unknown, what: keyof typeof DELETE_TEXT = 'contact'): Promise<ContactResult> {
  const t = DELETE_TEXT[what];
  if (typeof id !== 'string' || !UUID.test(id)) return fail(t.missing);
  const by = await deps.actor();
  if (!by) return fail(SIGN_IN);
  let {error, deleted} = await deps.deleteOwn(id, by);
  if (!error && deleted === 0 && what === 'contact') ({error, deleted} = await deps.deleteCustomerMark(id));
  if (error) {
    if (isMissingTable(error)) return fail(NOT_SET_UP.replace('Nothing was saved.', 'Nothing was deleted.'));
    console.warn(`customer_contacts delete failed: ${error.code ?? ''} ${error.message}`);
    return fail(t.failed);
  }
  return deleted > 0 ? {ok: true} : fail(t.notMine);
}

export type RemoveTagResult = {ok: true; removed: number; /** The newest removed mark's contactedAt, for Undo. */ newestAt: string} | {ok: false; error: string};

export interface RemoveTagDeps {
  actor: ContactLogDeps['actor'];
  /** The Customer-outcome rows that make this lead's tag (linked rows included); null when the log cannot be read. */
  customerRowsOf: (person: Person) => Promise<CustomerContact[] | null>;
  /** Deletes these ids ONLY where outcome = 'customer'; returns how many rows went. */
  deleteCustomerMarks: (ids: string[]) => Promise<{error: DbError | null; deleted: number}>;
}

/** RET-34: removes a lead's Customer tag = every Customer mark behind it, whoever logged them. Undo re-logs a mark (restoreDay). */
export async function removeCustomerTagWith(deps: RemoveTagDeps, person: Person): Promise<RemoveTagResult> {
  const by = await deps.actor();
  if (!by) return fail(SIGN_IN);
  const rows = await deps.customerRowsOf(person);
  if (!rows) return fail('The contact log could not be read; nothing was removed.');
  const marks = rows.filter((r) => r.outcome === 'customer');
  if (marks.length === 0) return fail('This lead has no Customer tag.');
  const {error} = await deps.deleteCustomerMarks(marks.map((r) => r.id));
  if (error) {
    if (isMissingTable(error)) return fail(NOT_SET_UP.replace('Nothing was saved.', 'Nothing was removed.'));
    console.warn(`customer_contacts tag removal failed: ${error.code ?? ''} ${error.message}`);
    return fail('Removing the Customer tag failed; try again.');
  }
  const newestAt = marks.reduce((a, r) => (Date.parse(r.contactedAt) > Date.parse(a) ? r.contactedAt : a), marks[0].contactedAt);
  return {ok: true, removed: marks.length, newestAt};
}

/** The PH day (YYYY-MM-DD) to log an Undone Customer mark on: only a day before today (PH) is accepted as "When", else undefined (= today). */
export function restoreDay(newestAt: string, now: Date = new Date()): string | undefined {
  const t = Date.parse(newestAt);
  if (!Number.isFinite(t)) return undefined;
  const day = manilaDayKey(newestAt);
  return day < manilaDayKey(now.toISOString()) ? day : undefined;
}

/**
 * RET-23: a lead's attempts set by hand. Stored as a customer_contacts row with `attempts_set` (supabase/
 * customer_contacts_attempts_set.sql): a base count from `at` on, never a contact (contactStatus in src/person-identity.ts).
 */
export type AttemptSet = {id: string; email: string | null; instagram: string | null; mobile: string | null; attempts: number; at: string; createdBy: string};

/**
 * Every logged contact, newest first, paged (PostgREST caps a response at 1000 rows), and apart from them the attempts set by
 * hand (RET-23: a row with `attempts_set` goes to `sets`, never `rows`). Null when the table is not applied or the read
 * failed: the page and Ask Coop then say "unavailable", never 0.
 */
export async function loadContactRows(makePage: MakePage): Promise<{rows: CustomerContact[]; sets: AttemptSet[]} | null> {
  let lastError: DbError | null = null;
  try {
    const all = await fetchAllRows('customer_contacts', async (from, to) => {
      const r = await makePage(from, to);
      if (r.error) lastError = r.error;
      return r;
    });
    const keys = (r: Record<string, unknown>) => ({
      id: String(r.id),
      email: emailKey(r.customer_email as string | null),
      instagram: igHandle(r.contact_instagram as string | null),
      mobile: phoneKey(r.contact_mobile as string | null),
    });
    const rows: CustomerContact[] = [];
    const sets: AttemptSet[] = [];
    for (const r of all) {
      if (r.attempts_set !== null && r.attempts_set !== undefined) {
        sets.push({...keys(r), attempts: Number(r.attempts_set), at: String(r.contacted_at), createdBy: String(r.created_by)});
        continue;
      }
      rows.push({
        ...keys(r),
        channel: r.channel as ContactChannel,
        note: (r.note as string | null) ?? null,
        replied: outcomeOfRow(r.outcome, r.replied) === 'replied',
        outcome: outcomeOfRow(r.outcome, r.replied),
        contactedAt: String(r.contacted_at),
        createdBy: String(r.created_by),
      });
    }
    return {rows, sets};
  } catch (e) {
    if (!isMissingTable(lastError)) console.warn(`customer_contacts read failed: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/**
 * The read before and after supabase/customer_contacts_lead_keys.sql: page with `primary` (the RET-17 select); when the
 * database answers "column does not exist" (42703 / PGRST204), switch to `legacy` (the old select) for this and every later
 * page, so the page still loads and the new fields read null / false. Any other error passes through (the read is unknown).
 */
export function withColumnFallback(primary: MakePage, legacy: MakePage, onFallback: () => void = () => {}): MakePage {
  let useLegacy = false;
  return async (from, to) => {
    if (useLegacy) return legacy(from, to);
    const r = await primary(from, to);
    if (r.error && isMissingColumn(r.error)) {
      useLegacy = true;
      onFallback();
      return legacy(from, to);
    }
    return r;
  };
}

/**
 * The log and how it was read. `legacy` = the RET-17 columns are not there yet (read with the old select): contacts keyed by
 * Instagram or mobile cannot exist or be seen, so a person without an email has an UNKNOWN status, never "not contacted"
 * (see contactStatus in src/person-identity.ts).
 */
export type ContactLog = {rows: CustomerContact[]; legacy: boolean; /** RET-23: attempts set by hand; [] when the column is not there yet. */ sets: AttemptSet[]};

/**
 * {@link loadContactRows} through {@link withColumnFallback}: `primary` first, then each `between` in order, then `legacy`, each
 * tried when the one before answers "column does not exist". `legacy: true` only when the `legacy` select was used, so a
 * database missing only the newest column (RET-23 attempts_set) still reads its outcomes. Null = unreadable.
 */
export async function loadContactLog(primary: MakePage, legacy: MakePage, ...between: MakePage[]): Promise<ContactLog | null> {
  let usedLegacy = false;
  const last: MakePage = (from, to) => {
    usedLegacy = true;
    return legacy(from, to);
  };
  const make = [primary, ...between].reduceRight<MakePage>((rest, page) => withColumnFallback(page, rest), last);
  const read = await loadContactRows(make);
  return read === null ? null : {rows: read.rows, legacy: usedLegacy, sets: read.sets};
}

/**
 * The toast line after a bulk log: how many were logged and what was skipped (no Instagram for Wrong IG, else no contact info).
 * `atLimit` (RET-22): how many of them were already at Stop before this log; 0 adds nothing.
 */
export function bulkLoggedText(res: {logged: number; skipped: number; noInstagram?: number}, atLimit = 0): string {
  const noIg = res.noInstagram ?? 0;
  const other = res.skipped - noIg;
  return [
    `${res.logged.toLocaleString()} logged`,
    noIg > 0 ? `${noIg.toLocaleString()} skipped: no Instagram` : '',
    other > 0 ? `${other.toLocaleString()} skipped: no contact info` : '',
    atLimit > 0 ? `${atLimit.toLocaleString()} already had ${ATTEMPT_LIMIT}+ contacts, no reply` : '',
  ].filter(Boolean).join(' · ');
}
