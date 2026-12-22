/**
 * One person across the Event leads page, the Website CRM and Ask Coop (RET-17, plan
 * knowledge/tasks/2026-11-25-ret17-implementation-plan.md, D3), and their contact status from the manual log (D1, D2). Pure.
 *
 * Two records are the same person when they share an email, an Instagram handle, a saved Same person link (src/customer-links.ts),
 * or a mobile; a mobile only when the two records do not carry DIFFERENT emails (one household phone, two people). Keys are
 * compared the way they are stored: emailKey, igHandle (no "@", lower case), phoneKey (last 10 digits).
 */
import {emailKey} from './contacts-merge';
import {loggableKeys, type AttemptSet, type ContactChannel, type CustomerContact} from './customer-contacts';
import {igHandle, type CustomerLink} from './customer-links';

/**
 * `instagram` is the handle in use. A lead whose handle was fixed (RET-19 D7) also carries `instagramAlts`, the original handle(s) it
 * was captured with (several when a merged person has several fixed leads): contacts under any handle are theirs, but an invalid_handle
 * log on an old one stops counting.
 */
export type Person = {email: string | null; instagram: string | null; mobile: string | null; instagramAlts?: readonly string[]};

type Keys = {email: string | null; handles: string[]; mobile: string | null};
/** A key a contact could not be logged against (an invalid email or handle, a short mobile) is not a key here either. */
const oldHandles = (p: Person): string[] => (p.instagramAlts ?? []).map((a) => loggableKeys({email: null, instagram: a, mobile: null}).instagram).filter((h): h is string => h !== null);
const keysOf = (p: Person): Keys => {
  const k = loggableKeys(p);
  return {email: k.email, handles: [k.instagram, ...oldHandles(p)].filter((h): h is string => h !== null), mobile: k.mobile};
};

/** Direct match on the records' own keys. */
function sameKeys(a: Keys, b: Keys): boolean {
  if (a.email && a.email === b.email) return true;
  const shareHandle = a.handles.some((h) => b.handles.includes(h));
  if (shareHandle) return true;
  // One mobile, two different emails or two different Instagram handles = two people sharing a phone (Review Focus 2): not joined.
  return (
    a.mobile !== null &&
    a.mobile === b.mobile &&
    !(a.email && b.email && a.email !== b.email) &&
    !(a.handles.length && b.handles.length)
  );
}

/** `customer` is the link's customer, and `lead` carries one of the link's lead keys. */
function linkedBy(link: CustomerLink, customer: Keys, lead: Keys): boolean {
  if (!customer.email || customer.email !== emailKey(link.customerEmail)) return false;
  return sameKeys(lead, keysOf({email: link.leadEmail, instagram: link.leadInstagram, mobile: link.leadMobile}));
}

export function samePerson(a: Person, b: Person, links: readonly CustomerLink[]): boolean {
  const ka = keysOf(a);
  const kb = keysOf(b);
  return sameKeys(ka, kb) || links.some((l) => linkedBy(l, ka, kb) || linkedBy(l, kb, ka));
}

/**
 * A logged contact belongs to this person: {@link samePerson}, except that a contact keyed ONLY by a mobile never joins a
 * person who has an email by that mobile alone (one household phone: it would attach to every emailed person on it). It
 * still joins a person without an email, or a customer a saved Same person link ties that mobile to.
 */
function isTheirs(p: Person, c: Pick<CustomerContact, 'email' | 'instagram' | 'mobile'>, links: readonly CustomerLink[]): boolean {
  const kp = keysOf(p);
  const kc = keysOf(c);
  if (kc.mobile && !kc.email && !kc.handles.length && kp.email) return links.some((l) => linkedBy(l, kp, kc));
  return samePerson(p, c, links);
}

/**
 * How the log was read: `legacy` = before supabase/customer_contacts_lead_keys.sql (no Instagram / mobile / replied columns).
 * `sets` (RET-23) = the attempts set by hand: counts, never contacts (contactsOf leaves them out; contactStatus starts from them).
 */
export type LogRead = {legacy?: boolean; sets?: readonly AttemptSet[]};

/**
 * The logged contacts of this person, in the log's order (newest first). Null when the log could not be read, or when it was
 * read without the Instagram / mobile columns (legacy) and the person has no email: their contacts cannot be seen.
 */
export function contactsOf(p: Person, contacts: readonly CustomerContact[] | null, links: readonly CustomerLink[], read: LogRead = {}): CustomerContact[] | null {
  if (contacts === null) return null;
  if (read.legacy && !keysOf(p).email) return null;
  // The history keeps every log, stale ones too (the Fix dialog promises it); contactStatus leaves the stale ones out.
  return contacts.filter((c) => isTheirs(p, c, links));
}

/**
 * A lead whose handle was fixed: "wrong / can't find IG" logged on the old handle was about the old handle, so it stays in the
 * history (marked) but no longer counts toward the status.
 */
export function isStaleContact(p: Person, c: CustomerContact): boolean {
  const old = oldHandles(p).filter((h) => h !== igHandle(p.instagram));
  return c.outcome === 'invalid_handle' && old.includes(igHandle(c.instagram) ?? '');
}

export type ContactState = 'not_contacted' | 'contacted' | 'replied' | 'liked' | 'private_account' | 'invalid_handle' | 'unknown';
/**
 * RET-28: `contacts` = Times contacted, the running total (every logged contact with a readable time except Customer marks;
 * never reset by a reply; a hand-set count is the total at its time, plus the logs after it). Null only when unknown.
 * `attempts` (RET-22) = the Stop streak: no-reply or liked logs after the latest reply (every log counts, owner 2026-12-18: no
 * per-day rule); null when unknown. RET-23: a count set by hand after the latest reply is the base instead, plus the logs after
 * the set. `streakAt` = contactedAt of the logged contacts in the streak (oldest first); `streakSetAt` = the hand-set base's time.
 * `stop` = streak reached ATTEMPT_LIMIT and the lead is not Wrong IG / Private IG / Customer. Nothing is ever blocked by it.
 * RET-29: Customer is a tag (`customer`, `customerAt` = newest Customer log), not a state.
 */
export type ContactStatus = {
  state: ContactState; lastAt: string | null; lastChannel: ContactChannel | null; contacts: number | null; attempts: number | null;
  stop: boolean; lastReplyAt: string | null; customer: boolean; customerAt: string | null; streakAt: string[]; streakSetAt: string | null;
};

/** RET-22: attempts without a reply before the lead shows Stop. A constant, not a setting. */
export const ATTEMPT_LIMIT = 3;
/** 1st, 2nd, 3rd, 4th ... (small numbers only; copy such as "a 4th time"). */
export const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

const UNKNOWN: ContactStatus = {state: 'unknown', lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null};

/**
 * RET-34: the Customer marks behind a lead's Customer tag, for removal. Null (refuse) when the log or the links could not be
 * read. 'missing' links = customer_links is not applied in this environment, so there are no links: the lead's own keys only.
 */
export function customerMarksOf(
  p: Person,
  log: {rows: CustomerContact[]; legacy: boolean; sets: readonly AttemptSet[]} | null,
  links: readonly CustomerLink[] | 'missing' | null,
): CustomerContact[] | null {
  if (!log || links === null) return null;
  const rows = contactsOf(p, log.rows, links === 'missing' ? [] : links, {legacy: log.legacy, sets: log.sets});
  return rows ? rows.filter((r) => r.outcome === 'customer') : null;
}

/**
 * Contacted = a contact the team logged (D1; automated CRM emails never count here). Replied = any of them has replied (D2).
 * Unknown is never "never": an unreadable log, or a person with no email, Instagram or mobile, is 'unknown', not 'not_contacted'.
 */
export function contactStatus(p: Person, contacts: readonly CustomerContact[] | null, links: readonly CustomerLink[], read: LogRead = {}): ContactStatus {
  const k = keysOf(p);
  if (!k.email && !k.handles.length && !k.mobile) return UNKNOWN;
  const all = contactsOf(p, contacts, links, read);
  if (all === null) return UNKNOWN;
  const outcomeOf = (c: CustomerContact) => c.outcome ?? (c.replied ? 'replied' : null);
  const parses = (c: CustomerContact) => Number.isFinite(Date.parse(c.contactedAt));
  const live = all.filter((c) => !isStaleContact(p, c));
  // RET-29: a Customer mark is a tag, never a contact: it is not counted and does not set the state.
  const mine = live.filter((c) => outcomeOf(c) !== 'customer');
  const customerAt = live.filter((c) => outcomeOf(c) === 'customer' && parses(c)).reduce<string | null>((a, c) => (a === null || Date.parse(c.contactedAt) > Date.parse(a) ? c.contactedAt : a), null);
  const tag = {customer: live.length > mine.length, customerAt};
  const mySets = (read.sets ?? []).filter((s) => Number.isFinite(Date.parse(s.at)) && isTheirs(p, s, links));
  // RET-23: the newest set after `after` (any, with no reply) is the base count.
  const baseAfter = (after: string | null): AttemptSet | null =>
    mySets.filter((s) => after === null || Date.parse(s.at) > Date.parse(after)).reduce<AttemptSet | null>((a, s) => (!a || Date.parse(s.at) > Date.parse(a.at) ? s : a), null);
  const stopAt = (n: number) => n >= ATTEMPT_LIMIT;
  // RET-28: the running total = the newest set's value plus the logs strictly after it (no set: every log). Replies never reset it.
  const newestSet = baseAfter(null);
  const total = (newestSet?.attempts ?? 0) + mine.filter((c) => parses(c) && (!newestSet || Date.parse(c.contactedAt) > Date.parse(newestSet.at))).length;
  if (mine.length === 0) {
    // P1: a set above 0 with no logged contact reads Contacted, no date; a set of 0 leaves Not contacted.
    const n = newestSet?.attempts ?? 0;
    return {state: n > 0 ? 'contacted' : 'not_contacted', lastAt: null, lastChannel: null, contacts: n, attempts: n, stop: !tag.customer && stopAt(n), lastReplyAt: null, ...tag, streakAt: [], streakSetAt: newestSet ? newestSet.at : null};
  }
  // The newest contact with a readable time; an unparseable contactedAt still counts as a contact but never as "last".
  let last: CustomerContact | null = null;
  let reply: CustomerContact | null = null;
  for (const c of mine) {
    if (!parses(c)) continue;
    if (!last || Date.parse(c.contactedAt) > Date.parse(last.contactedAt)) last = c;
    if (outcomeOf(c) === 'replied' && (!reply || Date.parse(c.contactedAt) > Date.parse(reply.contactedAt))) reply = c;
  }
  // Precedence over several logs (RET-19 D2, RET-21, RET-29): replied > liked > private_account > invalid_handle > contacted.
  const has = (o: string) => mine.some((c) => outcomeOf(c) === o);
  const state: ContactState = has('replied') ? 'replied' : has('liked') ? 'liked' : has('private_account') ? 'private_account' : has('invalid_handle') ? 'invalid_handle' : 'contacted';
  // Streak (RET-22, owner 2026-12-18: every log counts): each no-reply / liked log strictly after the reply (timestamps, not
  // days). RET-23 / RET-28: the newest hand-set count seeds the streak (counted from the set's time) only when no reply was ever
  // logged; with a logged reply the set is the shown total only. An unparseable contactedAt is never counted (and never a reply).
  const base = reply ? null : newestSet;
  const from = base ? Date.parse(base.at) : reply ? Date.parse(reply.contactedAt) : -Infinity;
  const inStreak = mine.filter((c) => { const o = outcomeOf(c); return parses(c) && (o === null || o === 'liked') && Date.parse(c.contactedAt) > from; })
    .sort((a, b) => Date.parse(a.contactedAt) - Date.parse(b.contactedAt));
  const attempts = (base?.attempts ?? 0) + inStreak.length;
  const stop = stopAt(attempts) && !tag.customer && state !== 'invalid_handle' && state !== 'private_account';
  return {state, lastAt: last?.contactedAt ?? null, lastChannel: last?.channel ?? null, contacts: total, attempts, stop, lastReplyAt: reply?.contactedAt ?? null, ...tag, streakAt: inStreak.map((c) => c.contactedAt), streakSetAt: base ? base.at : null};
}
