// RET-26 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 4, P4/P5): the Event leads Status filter is a
// checklist. The browser saves the HIDDEN statuses, so a status added later shows by default. Stop (3+ attempts, no reply) is a
// flag across statuses, not a status, so it stays a separate `stopOnly` filter ANDed with the ticks. RET-29: Customer is a tag, the
// same kind of thing: the ticks look at `state` only and `customerOnly` filters on the tag.
import type {ContactState, ContactStatus} from './person-identity';
import {leadKey} from './lead-order-match';
import {stateWord, type SpinLead} from './spin-leads-types';

/** The checklist rows, in menu order. */
export const STATUS_CHOICES: readonly ContactState[] = ['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'unknown'];

/** localStorage key: a JSON array of the hidden statuses. */
export const STATUS_HIDDEN_KEY = 'coop:leads-status-hidden';

/** The leads whose status is ticked (no status = unknown); with `stopOnly`, only those at Stop; with `customerOnly`, only those tagged Customer. */
export function byStatuses<T extends SpinLead>(
  leads: readonly T[],
  shown: ReadonlySet<ContactState>,
  stopOnly: boolean,
  statuses: Readonly<Record<string, ContactStatus>>,
  customerOnly = false,
): T[] {
  return leads.filter((l) => {
    const s = statuses[leadKey(l)];
    return shown.has(s?.state ?? 'unknown') && (!stopOnly || s?.stop === true) && (!customerOnly || s?.customer === true);
  });
}

/** The saved hidden statuses. Unknown values (an old saved "customer" included) are dropped; bad JSON, or a value that hides every status, reads as nothing hidden. */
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

/**
 * The line under the list: "Private IG, Wrong IG hidden" (up to 3 named), "5 statuses hidden", "Only Wrong IG shown" (one
 * ticked, e.g. a shortcut), "All statuses hidden", or null when every status shows.
 */
export function hiddenText(shown: ReadonlySet<ContactState>): string | null {
  const hidden = STATUS_CHOICES.filter((s) => !shown.has(s));
  const visible = STATUS_CHOICES.filter((s) => shown.has(s));
  if (hidden.length === 0) return null;
  if (visible.length === 0) return 'All statuses hidden';
  if (visible.length === 1) return `Only ${stateWord(visible[0])} shown`;
  if (hidden.length > 3) return `${hidden.length} statuses hidden`;
  return `${hidden.map(stateWord).join(', ')} hidden`;
}

/** The Status view: the ticked statuses, the Stop flag and the Customer tag flag (at most one flag on). */
export type StatusView = {shown: Set<ContactState>; stopOnly: boolean; customerOnly: boolean};

/**
 * A status shortcut pressed. On: only that status, flags off. Off: back to the saved ticks, or to every status when the saved
 * ticks are exactly that status (else the shortcut would stay pressed).
 */
export function shortcutView(s: ContactState, shown: ReadonlySet<ContactState>, saved: ReadonlySet<ContactState>, flagOn: boolean /* Stop or Customer filter on */): StatusView {
  if (!isOnly(shown, s) || flagOn) return {shown: new Set([s]), stopOnly: false, customerOnly: false};
  return {shown: new Set(isOnly(saved, s) ? STATUS_CHOICES : saved), stopOnly: false, customerOnly: false};
}

/**
 * Stop turned on (the toggle or the banner's "Show them") or off. On shows every status, like a shortcut, so the list holds every
 * lead the Stop count names; off returns to the saved ticks.
 */
export const stopView = (on: boolean, saved: ReadonlySet<ContactState>): StatusView =>
  on ? {shown: new Set(STATUS_CHOICES), stopOnly: true, customerOnly: false} : {shown: new Set(saved), stopOnly: false, customerOnly: false};

/** The Customer quick filter on or off: like Stop, on shows every status (so the list matches the Customer count), off returns to the saved ticks. */
export const customerView = (on: boolean, saved: ReadonlySet<ContactState>): StatusView =>
  on ? {shown: new Set(STATUS_CHOICES), stopOnly: false, customerOnly: true} : {shown: new Set(saved), stopOnly: false, customerOnly: false};

/** RET-30: the states that count as "contacted" (the Contacted bar and the summary figure). */
export const CONTACTED_STATES: readonly ContactState[] = ['contacted', 'liked', 'replied', 'private_account', 'invalid_handle'];

/** The summary bars that act as filters. */
export type Band = 'collected' | 'contacted' | 'replied' | 'customer';

/**
 * A summary bar pressed. Pressing the active bar returns to the saved ticks. Collected shows every status with the flags off and
 * asks the caller to clear the other filters too (`clearFilters`).
 */
export function bandView(bar: Band, active: Band | null, saved: ReadonlySet<ContactState>): StatusView & {clearFilters: boolean} {
  if (active === bar) return {...stopView(false, saved), clearFilters: false};
  switch (bar) {
    case 'contacted': return {shown: new Set(CONTACTED_STATES), stopOnly: false, customerOnly: false, clearFilters: false};
    case 'replied': return {shown: new Set<ContactState>(['replied']), stopOnly: false, customerOnly: false, clearFilters: false};
    case 'customer': return {...customerView(true, saved), clearFilters: false};
    case 'collected': return {shown: new Set(STATUS_CHOICES), stopOnly: false, customerOnly: false, clearFilters: true};
  }
}

/** The bar a view lights (aria-pressed), derived from the view so the quick toggles and checklist agree. Never `collected` (that one is tracked on click). */
export function activeBand(view: StatusView): Band | null {
  if (view.stopOnly) return null;
  if (view.customerOnly) return 'customer';
  const {shown} = view;
  if (isOnly(shown, 'replied')) return 'replied';
  if (shown.size === CONTACTED_STATES.length && CONTACTED_STATES.every((s) => shown.has(s))) return 'contacted';
  return null;
}

/**
 * The bar to light. Collected is the "everything" view, so it is lit only while it was just pressed (`collectedOn`) and nothing
 * narrows the list (`narrowed`: search, event, prize, range, source, PawSport, voucher). No bar reads as selected when unfiltered.
 */
export function litBand(view: StatusView, collectedOn: boolean, narrowed: boolean): Band | null {
  const band = activeBand(view);
  if (band) return band;
  const everything = view.shown.size === STATUS_CHOICES.length && !view.stopOnly && !view.customerOnly && !narrowed;
  return collectedOn && everything ? 'collected' : null;
}
