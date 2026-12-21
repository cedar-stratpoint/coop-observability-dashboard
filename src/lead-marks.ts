// RET-31/32: row rules for the Event leads list (pure): which marks a row offers and why one is off, the primary reach link, the
// copy toast text and the value that undoes a handle fix. Mirrors the old canMarkWrong / canMarkPrivate / canMarkCustomer rules.
import type {ContactStatus} from './person-identity';
import {igMarkShown, leadHandle, type SpinLead} from './spin-leads-types';
import {instagramUrl} from './instagram';

export type MarkKind = 'invalid_handle' | 'private_account' | 'customer' | 'remove_customer';
export type MarkOption = {kind: MarkKind; label: string; reason: string | null /* null = enabled */};

export function markOptions(input: {handle: string | null; hasKey: boolean; status: ContactStatus; logReady: boolean}): MarkOption[] {
  const {handle, hasKey, status, logReady} = input;
  const ig = (kind: 'invalid_handle' | 'private_account', label: string): MarkOption => ({
    kind, label,
    reason: !logReady ? 'Contact log not connected'
      : handle === null ? 'No Instagram handle'
      : status.customer ? 'Already a customer'
      : !igMarkShown(status.state, kind, status.customer) ? 'Already marked'
      : null,
  });
  const customer: MarkOption = !logReady
    ? {kind: status.customer ? 'remove_customer' : 'customer', label: status.customer ? 'Remove customer tag' : 'Mark as customer', reason: 'Contact log not connected'}
    : status.customer ? {kind: 'remove_customer', label: 'Remove customer tag', reason: null}
    : {kind: 'customer', label: 'Mark as customer', reason: hasKey ? null : 'No email, Instagram or mobile'};
  return [ig('invalid_handle', 'Wrong IG'), ig('private_account', 'Private IG'), customer];
}

/** The one link a row leads with: its Instagram profile, else a mailto, else nothing (the cell renders a disabled placeholder). */
export function primaryReach(l: SpinLead): {kind: 'ig' | 'email'; href: string} | null {
  const ig = instagramUrl(leadHandle(l));
  if (ig) return {kind: 'ig', href: ig};
  return l.email ? {kind: 'email', href: `mailto:${l.email}`} : null;
}

export const copiedText = (_kind: 'email' | 'mobile', value: string): string => `Copied ${value}`;

/** The handle to pass to fixLeadInstagram to undo a fix: the fix that was there, or '' (clears it, back to the original). */
export const handleUndoValue = (l: Pick<SpinLead, 'instagramFixed'>): string => (l.instagramFixed ? `@${l.instagramFixed}` : '');
