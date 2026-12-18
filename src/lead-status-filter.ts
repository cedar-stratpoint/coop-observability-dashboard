// RET-26 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 4, P4/P5): the Event leads Status filter is a
// checklist. The browser saves the HIDDEN statuses, so a status added later shows by default. Stop (3+ attempts, no reply) is a
// flag across statuses, not a status, so it stays a separate `stopOnly` filter ANDed with the ticks.
import type {ContactState, ContactStatus} from './person-identity';
import {leadKey} from './lead-order-match';
import {stateWord, type SpinLead} from './spin-leads-types';

/** The checklist rows, in menu order. */
export const STATUS_CHOICES: readonly ContactState[] = ['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'customer', 'unknown'];

/** localStorage key: a JSON array of the hidden statuses. */
export const STATUS_HIDDEN_KEY = 'coop:leads-status-hidden';

/** The leads whose status is ticked (no status = unknown); with `stopOnly`, only those at Stop. */
export function byStatuses<T extends SpinLead>(
  leads: readonly T[],
  shown: ReadonlySet<ContactState>,
  stopOnly: boolean,
  statuses: Readonly<Record<string, ContactStatus>>,
): T[] {
  return leads.filter((l) => {
    const s = statuses[leadKey(l)];
    return shown.has(s?.state ?? 'unknown') && (!stopOnly || s?.stop === true);
  });
}

/** The saved hidden statuses. Unknown values are dropped; bad JSON, or a value that hides every status, reads as nothing hidden. */
export function readHidden(raw: string | null): Set<ContactState> {
  let parsed: unknown;
  try {
    parsed = raw === null ? null : JSON.parse(raw);
  } catch {
    return new Set();
  }
  if (!Array.isArray(parsed)) return new Set();
  const hidden = new Set(STATUS_CHOICES.filter((s) => parsed.includes(s)));
  return hidden.size === STATUS_CHOICES.length ? new Set() : hidden;
}

export const writeHidden = (hidden: ReadonlySet<ContactState>): string => JSON.stringify(STATUS_CHOICES.filter((s) => hidden.has(s)));

/** Every status not hidden. */
export const shownFrom = (hidden: ReadonlySet<ContactState>): Set<ContactState> => new Set(STATUS_CHOICES.filter((s) => !hidden.has(s)));

/** Exactly that one status ticked: its shortcut reads as on. */
export const isOnly = (shown: ReadonlySet<ContactState>, s: ContactState): boolean => shown.size === 1 && shown.has(s);

/** "Wrong IG, Private IG hidden", "All statuses hidden", or null when every status shows. */
export function hiddenText(shown: ReadonlySet<ContactState>): string | null {
  const hidden = STATUS_CHOICES.filter((s) => !shown.has(s));
  if (hidden.length === 0) return null;
  if (hidden.length === STATUS_CHOICES.length) return 'All statuses hidden';
  return `${hidden.map(stateWord).join(', ')} hidden`;
}
