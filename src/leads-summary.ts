// RET-30: the summary figures above the Event leads list (pure). Ruling 1 (revised): "still to contact" is exactly the live
// "Not contacted yet" toggle count (countStates().not_contacted, Customer-tagged never-contacted leads included), so the two match.
import type {ContactStatus} from './person-identity';
import {CONTACTED_STATES} from './lead-status-filter';
import {countStates, leadHandle, prizeTally, type SpinLead} from './spin-leads-types';

export type LeadsSummary = {
  total: number;
  toContact: number | null; // = the "Not contacted yet" toggle count (customer-only leads included); null when the log is unread
  contacted: number | null; // state in CONTACTED_STATES
  replied: number | null; // state === 'replied' (ever replied)
  customer: number | null; // the Customer tag
  instagram: number; // a handle in use
  email: number;
  mobile: number;
  prizes: {prize: string; count: number}[];
};

export function leadsSummary(leads: readonly SpinLead[], statuses: Readonly<Record<string, ContactStatus>>, logRead: boolean): LeadsSummary {
  const c = countStates(leads, statuses);
  const n = (v: number) => (logRead ? v : null);
  return {
    total: leads.length,
    toContact: n(c.not_contacted),
    contacted: n(CONTACTED_STATES.reduce((sum, st) => sum + c[st], 0)),
    replied: n(c.replied),
    customer: n(c.customer),
    instagram: leads.filter((l) => leadHandle(l) !== null).length,
    email: leads.filter((l) => l.email).length,
    mobile: leads.filter((l) => l.mobile).length,
    prizes: prizeTally([...leads]),
  };
}

/** A whole-number percent ("33%"); "0%" when there is nothing to divide by. */
export const pct = (n: number, total: number): string => (total === 0 ? '0%' : `${Math.round((n / total) * 100)}%`);
