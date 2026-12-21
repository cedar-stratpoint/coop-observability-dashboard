// RET-26 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 4, P4/P5): the Event leads Status filter is a
// checklist. The browser saves the HIDDEN statuses, so a status added later shows by default. Stop (3+ attempts, no reply) is a
// flag across statuses, not a status, so it stays a separate `stopOnly` filter ANDed with the ticks.
import type {ContactStatus} from './person-identity';
import {leadKey} from './lead-order-match';
import {stateWord, type SpinLead, type StatusKey} from './spin-leads-types';

/** The checklist rows, in menu order. */
export const STATUS_CHOICES: readonly StatusKey[] = ['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'customer', 'unknown'];

/** localStorage key: a JSON array of the hidden statuses. */
export const STATUS_HIDDEN_KEY = 'coop:leads-status-hidden';

/** The leads whose status is ticked (no status = unknown); with `stopOnly`, only those at Stop. */
export function byStatuses<T extends SpinLead>(
  leads: readonly T[],
  shown: ReadonlySet<StatusKey>,
  stopOnly: boolean,
  statuses: Readonly<Record<string, ContactStatus>>,
): T[] {
  return leads.filter((l) => {
    const s = statuses[leadKey(l)];
    // RET-29: Customer is a tag, so a Customer-tagged lead shows when its state or the Customer row is ticked.
    return (shown.has(s?.state ?? 'unknown') || (s?.customer === true && shown.has('customer'))) && (!stopOnly || s?.stop === true);
  });
}

/** The saved hidden statuses. Unknown values are dropped; bad JSON, or a value that hides every status, reads as nothing hidden. */
export function readHidden(raw: string | null): Set<StatusKey> {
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

export const writeHidden = (hidden: ReadonlySet<StatusKey>): string => JSON.stringify(STATUS_CHOICES.filter((s) => hidden.has(s)));

/** Every status not hidden. */
export const shownFrom = (hidden: ReadonlySet<StatusKey>): Set<StatusKey> => new Set(STATUS_CHOICES.filter((s) => !hidden.has(s)));

/** Exactly that one status ticked: its shortcut reads as on. */
export const isOnly = (shown: ReadonlySet<StatusKey>, s: StatusKey): boolean => shown.size === 1 && shown.has(s);

/**
 * The line under the list: "Private IG, Wrong IG hidden" (up to 3 named), "5 statuses hidden", "Only Wrong IG shown" (one
 * ticked, e.g. a shortcut), "All statuses hidden", or null when every status shows.
 */
export function hiddenText(shown: ReadonlySet<StatusKey>): string | null {
  const hidden = STATUS_CHOICES.filter((s) => !shown.has(s));
  const visible = STATUS_CHOICES.filter((s) => shown.has(s));
  if (hidden.length === 0) return null;
  if (visible.length === 0) return 'All statuses hidden';
  if (visible.length === 1) return `Only ${stateWord(visible[0])} shown`;
  if (hidden.length > 3) return `${hidden.length} statuses hidden`;
  return `${hidden.map(stateWord).join(', ')} hidden`;
}

/** The Status view: the ticked statuses and the Stop flag. */
export type StatusView = {shown: Set<StatusKey>; stopOnly: boolean};

/**
 * A status shortcut pressed. On: only that status, Stop off. Off: back to the saved ticks, or to every status when the saved
 * ticks are exactly that status (else the shortcut would stay pressed).
 */
export function shortcutView(s: StatusKey, shown: ReadonlySet<StatusKey>, saved: ReadonlySet<StatusKey>, stopOnly: boolean): StatusView {
  if (!isOnly(shown, s) || stopOnly) return {shown: new Set([s]), stopOnly: false};
  return {shown: new Set(isOnly(saved, s) ? STATUS_CHOICES : saved), stopOnly: false};
}

/**
 * Stop turned on (the toggle or the banner's "Show them") or off. On shows every status, like a shortcut, so the list holds every
 * lead the Stop count names; off returns to the saved ticks.
 */
export const stopView = (on: boolean, saved: ReadonlySet<StatusKey>): StatusView =>
  on ? {shown: new Set(STATUS_CHOICES), stopOnly: true} : {shown: new Set(saved), stopOnly: false};
