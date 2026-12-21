import type {CustomerContact} from './customer-contacts';
import type {CustomerLink} from './customer-links';
import {fmtPh, fmtPhDate} from './crm-compute';
import {leadKey} from './lead-order-match';
import {ADDED_BY_HAND, leadHandle} from './lead-handle';
import type {SpinVoucherInfo} from './spin-voucher';
import {ATTEMPT_LIMIT, contactStatus, type ContactState, type ContactStatus, type LogRead, type Person} from './person-identity';

/** One spin-the-wheel booth lead, as the event card consumes it. */
export interface SpinLead {
  leadId?: string; // spin_wheel_leads.lead_id (uuid); what a fix is written against
  email: string | null; // null when the lead gave an Instagram handle instead
  instagram: string | null; // handle without the "@" (Sep 27 event onwards)
  name: string | null; // full name (late Oct 2026 events onwards)
  pet: string | null; // e.g. "Mimi / Puspin" (Sep 27 event onwards)
  picky: string | null; // "Yes" / "No": is the pet a picky eater (Oct 2026 events, until the full name replaced it)
  mobile: string | null;
  prize: string;
  campaign: string | null; // the storefront admin's event slug, e.g. "modern-market-sept2026"
  collectedAt: string; // ISO instant
  instagramFixed?: string | null; // RET-19: the corrected handle, beside (never over) `instagram`; null until supabase/spin_wheel_leads_fixes.sql has run
  fixedBy?: string | null;
  fixedAt?: string | null;
  addedBy?: string | null; // RET-19: the signed-in email of whoever added this lead by hand; null for booth leads
  consentAt?: string | null; // when the FIRST sign-up of this contact gave consent (Shopify); never updated, so it says nothing about a later unsubscribe
}

/** Booth leads collected on any of an event's days (Manila). A lead added by hand with no event picked is not one of them. */
export function leadsInDays(leads: SpinLead[], days: string[], dayKey: (iso: string) => string): SpinLead[] {
  if (days.length === 0) return [];
  const set = new Set(days);
  return leads.filter((l) => l.campaign !== ADDED_BY_HAND && set.has(dayKey(l.collectedAt)));
}

/** Prize tally, biggest first. */
export function prizeTally(leads: SpinLead[]): {prize: string; count: number}[] {
  const m = new Map<string, number>();
  for (const l of leads) m.set(l.prize, (m.get(l.prize) ?? 0) + 1);
  return [...m].map(([prize, count]) => ({prize, count})).sort((a, b) => b.count - a.count || a.prize.localeCompare(b.prize));
}

/**
 * Free-text lead search: name, email, Instagram handle, pet or mobile contain
 * the query (case-insensitive). A leading "@" is ignored so "@mimi" finds the
 * handle, and a number matches the mobile with spaces/dashes ignored.
 */
export function matchesLeadSearch(l: SpinLead, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  if (!q) return true;
  if ([l.name, l.email, l.instagram, l.pet, l.mobile].some((v) => v?.toLowerCase().includes(q))) return true;
  const digits = q.replace(/\D/g, '');
  return digits.length >= 3 && digits.length === q.replace(/[\s()+-]/g, '').length && (l.mobile ?? '').replace(/\D/g, '').includes(digits);
}

/** A PH day key (YYYY-MM-DD) inside an inclusive From–To range; 'all' on either end leaves that side open. Keys compare as text. */
export function inDayRange(day: string, from: string, to: string): boolean {
  return (from === 'all' || day >= from) && (to === 'all' || day <= to);
}

/**
 * RET-17 Task 4: each lead's contact status from the manual log (src/person-identity.ts), keyed by leadKey. Pass the `legacy` flag
 * from getCustomerContactLog(): on the legacy log a lead without an email is 'unknown', never 'not_contacted'.
 */
export function leadStatuses(leads: readonly SpinLead[], contacts: readonly CustomerContact[] | null, links: readonly CustomerLink[], read: LogRead = {}): Record<string, ContactStatus> {
  const out: Record<string, ContactStatus> = {};
  for (const l of leads) out[leadKey(l)] = contactStatus(leadPerson(l), contacts, links, read);
  return out;
}

export {leadHandle};

/** A lead as a person: the keys it gave at the booth; a fixed handle is `instagram`, the original rides along as `instagramAlts`. */
export const leadPerson = (l: SpinLead): Person => ({
  email: l.email,
  instagram: leadHandle(l),
  mobile: l.mobile,
  instagramAlts: l.instagramFixed && l.instagramFixed !== l.instagram && l.instagram ? [l.instagram] : [],
});

/** Leads per status, plus `stop` (RET-22): leads at ATTEMPT_LIMIT attempts with no reply, across statuses. */
/** RET-29: Customer is a tag, not a state; the filters and counts still offer it as a key (`StatusKey`), matched by `ContactStatus.customer`. */
export type StatusKey = ContactState | 'customer';
export type StatusCounts = Record<StatusKey | 'stop', number>;
/** How many leads are in each status, from statuses already computed (a lead missing from `statuses` counts as unknown). */
export function countStates(leads: readonly SpinLead[], statuses: Readonly<Record<string, ContactStatus>>): StatusCounts {
  const c: StatusCounts = {not_contacted: 0, contacted: 0, customer: 0, replied: 0, liked: 0, private_account: 0, invalid_handle: 0, unknown: 0, stop: 0};
  for (const l of leads) {
    const s = statuses[leadKey(l)];
    c[s?.state ?? 'unknown']++; // per-state counts sum to the lead count; the Customer tag is counted apart
    if (s?.customer) c.customer++;
    if (s?.stop) c.stop++;
  }
  return c;
}

/** A status, 'all', or 'stop' (RET-22: 3+ attempts, no reply). */
export type StatusFilter = StatusKey | 'all' | 'stop';
/** The leads in one status, from statuses already computed; 'all' keeps every lead, 'stop' the leads whose status has `stop`. */
export function withState<T extends SpinLead>(leads: readonly T[], status: StatusFilter, statuses: Readonly<Record<string, ContactStatus>>): T[] {
  if (status === 'all') return [...leads];
  if (status === 'stop') return leads.filter((l) => statuses[leadKey(l)]?.stop === true);
  if (status === 'customer') return leads.filter((l) => statuses[leadKey(l)]?.customer === true);
  return leads.filter((l) => (statuses[leadKey(l)]?.state ?? 'unknown') === status);
}

/** Counts per status straight from the log. */
export const leadStatusCounts = (leads: readonly SpinLead[], contacts: readonly CustomerContact[] | null, links: readonly CustomerLink[], read: LogRead = {}): StatusCounts =>
  countStates(leads, leadStatuses(leads, contacts, links, read));

/** The leads in one status straight from the log ('not_contacted' never includes an unknown lead). */
export const filterByStatus = (leads: readonly SpinLead[], status: StatusFilter, contacts: readonly CustomerContact[] | null, links: readonly CustomerLink[], read: LogRead = {}): SpinLead[] =>
  withState(leads, status, leadStatuses(leads, contacts, links, read));

/** "Nov 21": a PH day without the year, for the status chip. */
export const phDayShort = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', {timeZone: 'Asia/Manila', month: 'short', day: 'numeric'});

/** The status word alone: "Not contacted", "Contacted", "Customer", "Liked", "Replied", "Private IG", "Wrong IG" or "Unknown". */
const STATE_WORD: Record<StatusKey, string> = {
  not_contacted: 'Not contacted',
  contacted: 'Contacted',
  customer: 'Customer',
  liked: 'Liked',
  replied: 'Replied',
  private_account: 'Private IG',
  invalid_handle: 'Wrong IG',
  unknown: 'Unknown',
};

/** The status word for one state ("Wrong IG"), for menus and the RET-26 hidden line. */
export const stateWord = (s: StatusKey): string => STATE_WORD[s];

/** The chip text: "Not contacted", "Contacted · Nov 20", "Liked · Nov 20", "Replied · Nov 21", "Wrong IG · Nov 20" or "Unknown". */
export function contactStatusLabel(s: ContactStatus): string {
  if (s.state === 'unknown') return 'Unknown';
  if (s.state === 'not_contacted') return 'Not contacted';
  const word = STATE_WORD[s.state];
  return s.lastAt && Number.isFinite(Date.parse(s.lastAt)) ? `${word} · ${phDayShort(s.lastAt)}` : word;
}

/**
 * RET-21 / RET-24: a Wrong IG or Private IG mark is left out where a better result already shows, since it would change nothing
 * visible: Customer outranks both, Private IG outranks Wrong IG. `igMarkTarget` = the bulk bar's targets.
 */
export const igMarkTarget = (state: ContactState, mark: 'invalid_handle' | 'private_account', customer = false): boolean =>
  !customer && !(mark === 'invalid_handle' && state === 'private_account');
/** The row's one-click button: also hidden on a lead that already has that result. */
export const igMarkShown = (state: ContactState, mark: 'invalid_handle' | 'private_account', customer = false): boolean => state !== mark && igMarkTarget(state, mark, customer);

/** RET-28: what the Times contacted cell shows. `empty` (a muted dash) for unknown and for Not contacted with nothing logged; else the running total, whether it is Stop, and the Stop reason (null unless Stop). */
export type CountCell = {kind: 'empty'} | {kind: 'count'; n: number; stop: boolean; reason: string | null};
export function countCell(s: ContactStatus): CountCell {
  if (s.state === 'unknown' || s.contacts === null) return {kind: 'empty'};
  if (s.state === 'not_contacted' && s.contacts === 0) return {kind: 'empty'};
  return {kind: 'count', n: s.contacts, stop: s.stop, reason: stopReason(s)};
}

/**
 * RET-28: why a lead is at Stop, for hover, focus and tap: "3 contacts in a row with no reply (Dec 11, Dec 13, Dec 15). Never
 * replied." or "Replied Dec 9, then 3 contacts in a row with no reply (Dec 11, Dec 13, Dec 15)." The number is the streak, the dates its
 * logged contacts (PH days, oldest first). A hand-set base adds " Count set by hand on Dec 10." before the final sentence. Null when not Stop.
 */
export function stopReason(s: ContactStatus): string | null {
  if (!s.stop || s.attempts === null) return null;
  const replied = s.lastReplyAt && Number.isFinite(Date.parse(s.lastReplyAt)) ? s.lastReplyAt : null;
  const dates = s.streakAt.length > 0 ? ` (${s.streakAt.map(phDayShort).join(', ')})` : '';
  const run = `${s.attempts} contacts in a row with no reply${dates}.`;
  const byHand = s.streakSetAt && Number.isFinite(Date.parse(s.streakSetAt)) ? ` Count set by hand on ${phDayShort(s.streakSetAt)}.` : '';
  return replied ? `Replied ${phDayShort(replied)}, then ${run}${byHand}` : `${run}${byHand} Never replied.`;
}

/** RET-28: the Log dialog's line for one person: "Times contacted so far", the total, whether it is Stop and why. Null when unknown. */
export function timesContactedSoFar(s: ContactStatus): {label: string; n: number; stop: boolean; reason: string | null} | null {
  if (s.state === 'unknown' || s.contacts === null) return null;
  return {label: 'Times contacted so far', n: s.contacts, stop: s.stop, reason: stopReason(s)};
}

/** The Event leads CSV: status first (status, last contacted, replied, times contacted, customer), then the lead, then the website order since the spin. */
export function leadsCsv(
  leads: readonly SpinLead[],
  statuses: Readonly<Record<string, ContactStatus>>,
  vouchers: Readonly<Record<string, SpinVoucherInfo>>,
  asOf: string,
): string[][] {
  const head = ['Status', 'Last contacted', 'Replied', 'Times contacted', 'Customer', 'Name', 'Instagram', 'Email', 'Mobile', 'Pet', 'Prize', 'Event', 'Collected (PH)', 'Website order since spin'];
  const body = leads.map((l) => {
    const s = statuses[leadKey(l)] ?? {state: 'unknown' as const, lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null};
    const known = s.state !== 'unknown';
    const v = vouchers[leadKey(l)]?.state ?? null;
    return [
      STATE_WORD[s.state],
      !known ? 'Unknown' : s.lastAt ? fmtPhDate(s.lastAt) : 'Never',
      // RET-24: "replied" is a fact about a reply, not the status: a Customer who replied first still reads Yes.
      !known ? 'Unknown' : s.state === 'replied' || s.lastReplyAt ? 'Yes' : 'No',
      !known || s.contacts === null ? '' : String(s.contacts),
      !known ? '' : s.customer ? 'Yes' : 'No',
      l.name ?? '',
      leadHandle(l) ? `@${leadHandle(l)}` : '',
      l.email ?? '',
      l.mobile ?? '',
      l.pet ?? '',
      l.prize,
      l.campaign ?? '',
      fmtPh(l.collectedAt),
      v === 'ordered' ? fmtPhDate(vouchers[leadKey(l)]?.orderAt) : v === 'not_used' ? 'No' : v === 'no_email' ? 'No email' : v === 'not_voucher' ? 'Not a website voucher' : 'Unknown',
    ];
  });
  return [[`Event leads, as of ${fmtPh(asOf)}`], head, ...body];
}
