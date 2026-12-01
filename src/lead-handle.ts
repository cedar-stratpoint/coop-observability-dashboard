// Leaf module (type imports only): contacts-merge must read the handle in use without importing spin-leads-types, whose value imports
// reach crm-compute and would make a load-order cycle with customer-contacts.
import type {SpinLead} from './spin-leads-types';

/** The handle in use: the fix when the team corrected it, else the one captured. */
export const leadHandle = (l: Pick<SpinLead, 'instagram' | 'instagramFixed'>): string | null => l.instagramFixed ?? l.instagram;

/** The `campaign` of a lead added by hand with no event picked (RET-19). */
export const ADDED_BY_HAND = 'added-by-hand';
