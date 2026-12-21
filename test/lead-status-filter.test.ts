// RET-26 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 4, P4/P5): the Event leads Status filter is a
// checklist, so Wrong IG and other statuses can be left out. The browser remembers the HIDDEN statuses (a status added later shows).
// Stop (3+ attempts, no reply) is a flag across statuses, so it stays a separate `stopOnly` filter ANDed with the ticks.
import {describe, expect, it} from 'vitest';
import type {ContactState, ContactStatus} from '../src/person-identity';
import type {SpinLead, StatusKey} from '../src/spin-leads-types';
import {leadKey} from '../src/lead-order-match';
import {STATUS_CHOICES, STATUS_HIDDEN_KEY, byStatuses, hiddenText, isOnly, readHidden, shortcutView, shownFrom, stopView, writeHidden} from '../src/lead-status-filter';

const lead = (n: number): SpinLead => ({
  email: `l${n}@example.com`, instagram: null, name: null, pet: null, picky: null, mobile: null, prize: 'Free treat', campaign: 'm',
  collectedAt: `2026-11-15T03:0${n}:00Z`,
});
// RET-29: Customer is a tag; st('customer') = a contacted lead tagged Customer.
const st = (k: ContactState | 'customer', stop = false): ContactStatus => ({state: k === 'customer' ? 'contacted' : k, lastAt: null, lastChannel: null, contacts: null, attempts: null, stop, lastReplyAt: null, customer: k === 'customer', customerAt: null, streakAt: [], streakSetAt: null});

const NOT_YET = lead(1);
const WRONG = lead(2);
const PRIVATE = lead(3);
const CUSTOMER = lead(4);
const STOP = lead(5);
const MISSING = lead(6); // no status at all: counts as unknown
const LEADS = [NOT_YET, WRONG, PRIVATE, CUSTOMER, STOP, MISSING];
const STATUSES: Record<string, ContactStatus> = {
  [leadKey(NOT_YET)]: st('not_contacted'),
  [leadKey(WRONG)]: st('invalid_handle'),
  [leadKey(PRIVATE)]: st('private_account'),
  [leadKey(CUSTOMER)]: st('customer'),
  [leadKey(STOP)]: st('contacted', true),
};
const ALL = new Set<StatusKey>(STATUS_CHOICES);
const without = (...h: StatusKey[]) => new Set(STATUS_CHOICES.filter((s) => !h.includes(s)));

describe('STATUS_CHOICES', () => {
  it('lists the 8 statuses in the menu order, Stop is not one of them', () => {
    expect(STATUS_CHOICES).toEqual(['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'customer', 'unknown']);
    expect(STATUS_HIDDEN_KEY).toBe('coop:leads-status-hidden');
  });
});

describe('byStatuses', () => {
  it('every status shown and stopOnly off keeps every lead', () => {
    expect(byStatuses(LEADS, ALL, false, STATUSES)).toEqual(LEADS);
  });
  it('hiding Wrong IG drops only the Wrong IG leads', () => {
    expect(byStatuses(LEADS, without('invalid_handle'), false, STATUSES)).toEqual([NOT_YET, PRIVATE, CUSTOMER, STOP, MISSING]);
  });
  it('none shown gives an empty list', () => {
    expect(byStatuses(LEADS, new Set(), false, STATUSES)).toEqual([]);
  });
  it('stopOnly keeps only Stop leads inside the shown statuses', () => {
    expect(byStatuses(LEADS, ALL, true, STATUSES)).toEqual([STOP]);
    expect(byStatuses(LEADS, without('contacted'), true, STATUSES)).toEqual([]);
  });
  it('a lead missing from statuses counts as unknown', () => {
    expect(byStatuses(LEADS, new Set<StatusKey>(['unknown']), false, STATUSES)).toEqual([MISSING]);
    expect(byStatuses(LEADS, without('unknown'), false, STATUSES)).not.toContain(MISSING);
  });
});

describe('readHidden / writeHidden', () => {
  it('keeps known statuses and drops unknown values (stop is not a status)', () => {
    expect(readHidden('["invalid_handle","stop","gone"]')).toEqual(new Set(['invalid_handle']));
  });
  it('bad JSON, a non-array and null read as nothing hidden', () => {
    expect(readHidden('nope')).toEqual(new Set());
    expect(readHidden('{"a":1}')).toEqual(new Set());
    expect(readHidden(null)).toEqual(new Set());
  });
  it('hiding every status reads back as show all', () => {
    expect(readHidden(JSON.stringify(STATUS_CHOICES))).toEqual(new Set());
  });
  it('round-trips in menu order', () => {
    const raw = writeHidden(new Set<StatusKey>(['invalid_handle', 'private_account']));
    expect(JSON.parse(raw)).toEqual(['private_account', 'invalid_handle']);
    expect(readHidden(raw)).toEqual(new Set(['private_account', 'invalid_handle']));
  });
});

describe('shownFrom / isOnly', () => {
  it('a status not in the saved hidden list shows (one added later included)', () => {
    const shown = shownFrom(readHidden('["invalid_handle"]'));
    expect(shown.has('customer')).toBe(true);
    expect(shown.has('invalid_handle')).toBe(false);
    expect(shown.size).toBe(7);
  });
  it('isOnly = exactly that one status ticked', () => {
    expect(isOnly(new Set<StatusKey>(['invalid_handle']), 'invalid_handle')).toBe(true);
    expect(isOnly(new Set<StatusKey>(['invalid_handle', 'customer']), 'invalid_handle')).toBe(false);
    expect(isOnly(ALL, 'invalid_handle')).toBe(false);
    expect(isOnly(new Set(), 'invalid_handle')).toBe(false);
  });
});

describe('hiddenText', () => {
  it('names the hidden statuses in menu order (Private IG comes before Wrong IG in STATUS_CHOICES)', () => {
    expect(hiddenText(without('invalid_handle', 'private_account'))).toBe('Private IG, Wrong IG hidden');
    expect(hiddenText(without('invalid_handle'))).toBe('Wrong IG hidden');
  });
  it('names up to 3 hidden statuses', () => {
    expect(hiddenText(without('invalid_handle', 'private_account', 'unknown'))).toBe('Private IG, Wrong IG, Unknown hidden');
  });
  it('counts them when more than 3 are hidden and more than one shows', () => {
    expect(hiddenText(new Set<StatusKey>(['not_contacted', 'contacted', 'liked', 'replied']))).toBe('4 statuses hidden');
    expect(hiddenText(new Set<StatusKey>(['not_contacted', 'contacted']))).toBe('6 statuses hidden');
  });
  it('says which one status shows when exactly one is ticked', () => {
    expect(hiddenText(new Set<StatusKey>(['invalid_handle']))).toBe('Only Wrong IG shown');
  });
  it('says when every status is hidden', () => {
    expect(hiddenText(new Set())).toBe('All statuses hidden');
  });
  it('is null when every status shows', () => {
    expect(hiddenText(ALL)).toBeNull();
  });
});

describe('shortcutView (a status shortcut beside the heading)', () => {
  it('turning one on shows only that status and turns Stop off', () => {
    expect(shortcutView('invalid_handle', ALL, ALL, false)).toEqual({shown: new Set(['invalid_handle']), stopOnly: false});
    expect(shortcutView('invalid_handle', ALL, ALL, true)).toEqual({shown: new Set(['invalid_handle']), stopOnly: false});
  });
  it('turning it off returns to the saved ticks', () => {
    const saved = without('invalid_handle');
    expect(shortcutView('customer', new Set<StatusKey>(['customer']), saved, false)).toEqual({shown: saved, stopOnly: false});
  });
  it('turning it off when the saved ticks are exactly that status returns to every status (I1: never stuck on)', () => {
    const only = new Set<StatusKey>(['customer']);
    const v = shortcutView('customer', only, only, false);
    expect(v).toEqual({shown: ALL, stopOnly: false});
    expect(isOnly(v.shown, 'customer')).toBe(false);
  });
  it('returns a copy, never the saved set itself', () => {
    const saved = without('invalid_handle');
    expect(shortcutView('customer', new Set<StatusKey>(['customer']), saved, false).shown).not.toBe(saved);
  });
});

describe('stopView (the Stop toggle and the banner "Show them")', () => {
  it('turning Stop on shows every status, so the list matches the Stop count (I2)', () => {
    const v = stopView(true, without('contacted'));
    expect(v).toEqual({shown: ALL, stopOnly: true});
    expect(byStatuses(LEADS, v.shown, v.stopOnly, STATUSES)).toEqual([STOP]);
  });
  it('turning Stop on after a shortcut still shows the Stop leads', () => {
    const v = stopView(true, new Set<StatusKey>(['not_contacted']));
    expect(byStatuses(LEADS, v.shown, v.stopOnly, STATUSES)).toEqual([STOP]);
  });
  it('turning Stop off returns to the saved ticks', () => {
    const saved = without('contacted');
    const v = stopView(false, saved);
    expect(v).toEqual({shown: saved, stopOnly: false});
    expect(v.shown).not.toBe(saved);
  });
});
