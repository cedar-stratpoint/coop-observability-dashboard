// Plain-text readings of a lead, shared by the contacts list (phone card) and the Lead details modal (RET-33).
import {fmtPhDate} from '@/src/crm-compute';
import {leadHandle, type SpinLead} from '@/src/spin-leads-types';
import {ADDED_BY_HAND} from '@/src/spin-leads-add';
import type {SpinVoucherInfo} from '@/src/spin-voucher';

export const leadName = (l: SpinLead): string => l.name ?? (leadHandle(l) ? `@${leadHandle(l)}` : (l.email ?? l.mobile ?? 'this lead'));

/** The handle the lead originally gave when the team corrected it ("was @old"); null when not fixed. Shown in Lead details. */
export const wasOf = (l: SpinLead): string | null => (l.instagramFixed && l.instagram && l.instagramFixed !== l.instagram ? l.instagram : null);

/** An event as the page names it: its key as stored, except leads added with no event, which read "Added by hand" (as in Add lead). */
export const eventLabel = (campaign: string | null): string => (campaign === ADDED_BY_HAND ? 'Added by hand' : (campaign ?? ''));

/** "Sep 20, 9:32 PM" (Manila). */
export const stamp = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila'});

/** "Website order since spin" in words. Unknown only when there is no reading or the CRM orders were not read (state null). */
export function websiteText(v: SpinVoucherInfo | undefined): {text: string; tone: 'good' | 'muted'} {
  if (v?.state === 'ordered') return {text: `Ordered ${fmtPhDate(v.orderAt)}`, tone: 'good'};
  if (v?.state === 'not_used') return {text: 'No order', tone: 'muted'};
  if (v?.state === 'no_email') return {text: 'No email to check', tone: 'muted'};
  // A booth discount or other prize: there is no website voucher to check, so this is never "Unknown".
  if (v?.state === 'not_voucher') return {text: 'Not a website voucher', tone: 'muted'};
  return {text: 'Unknown', tone: 'muted'};
}
