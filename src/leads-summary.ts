// RET-30: the summary figures above the Event leads list (pure). Ruling 1: "still to contact" is the Not contacted set without
// Customer-tagged leads, the same set the "Not contacted yet" quick toggle filters, so the number matches the list it opens.
import type {ContactState, ContactStatus} from './person-identity';
import {leadKey} from './lead-order-match';
import {CONTACTED_STATES} from './lead-status-filter';
import {leadHandle, prizeTally, type SpinLead} from './spin-leads-types';

export type LeadsSummary = {
  total: number;
  toContact: number | null; // Not contacted and not Customer-tagged; null when the log is unread
  contacted: number | null; // state in CONTACTED_STATES
  replied: number | null; // state === 'replied' (ever replied)
  customer: number | null; // the Customer tag
  instagram: number; // a handle in use
  email: number;
  mobile: number;
  prizes: {prize: string; count: number}[];
};

export function leadsSummary(leads: readonly SpinLead[], statuses: Readonly<Record<string, ContactStatus>>, logRead: boolean): LeadsSummary {
  let toContact = 0, contacted = 0, replied = 0, customer = 0, instagram = 0, email = 0, mobile = 0;
  for (const l of leads) {
    const s = statuses[leadKey(l)];
    const state: ContactState = s?.state ?? 'unknown';
    if (state === 'not_contacted' && !s?.customer) toContact++;
    if (CONTACTED_STATES.includes(state)) contacted++;
    if (state === 'replied') replied++;
    if (s?.customer) customer++;
    if (leadHandle(l) !== null) instagram++;
    if (l.email) email++;
    if (l.mobile) mobile++;
  }
  const n = (v: number) => (logRead ? v : null);
  return {total: leads.length, toContact: n(toContact), contacted: n(contacted), replied: n(replied), customer: n(customer), instagram, email, mobile, prizes: prizeTally([...leads])};
}

/** A whole-number percent ("33%"); "0%" when there is nothing to divide by. */
export const pct = (n: number, total: number): string => (total === 0 ? '0%' : `${Math.round((n / total) * 100)}%`);
