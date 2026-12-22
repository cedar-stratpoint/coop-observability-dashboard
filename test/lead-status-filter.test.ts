// RET-26 (plan knowledge/tasks/2026-12-18-ret23-27-implementation-plan.md, Task 4, P4/P5): the Event leads Status filter is a
// checklist, so Wrong IG and other statuses can be left out. The browser remembers the HIDDEN statuses (a status added later shows).
// Stop (3+ attempts, no reply) is a flag across statuses, so it stays a separate `stopOnly` filter ANDed with the ticks.
import {describe, expect, it} from 'vitest';
import type {ContactState, ContactStatus} from '../src/person-identity';
import type {SpinLead} from '../src/spin-leads-types';
import {leadKey} from '../src/lead-order-match';
import {CONTACTED_STATES, activeBand, bandView, litBand, customerView, STATUS_CHOICES, STATUS_HIDDEN_KEY, byStatuses, hiddenText, isOnly, readHidden, shortcutView, shownFrom, stopView, writeHidden} from '../src/lead-status-filter';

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
const ALL = new Set<ContactState>(STATUS_CHOICES);
const without = (...h: ContactState[]) => new Set(STATUS_CHOICES.filter((s) => !h.includes(s)));

describe('STATUS_CHOICES', () => {
  it('lists the 7 statuses in the menu order; Stop and Customer are filters, not statuses', () => {
    expect(STATUS_CHOICES).toEqual(['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'unknown']);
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
    expect(byStatuses(LEADS, new Set<ContactState>(['unknown']), false, STATUSES)).toEqual([MISSING]);
    expect(byStatuses(LEADS, without('unknown'), false, STATUSES)).not.toContain(MISSING);
  });
});

describe('the Customer tag filter (RET-29)', () => {
  it('the status ticks look at the state only: a tagged lead follows its state, not Customer', () => {
    // CUSTOMER is a tagged, contacted lead
    expect(byStatuses(LEADS, without('contacted'), false, STATUSES)).not.toContain(CUSTOMER);
    expect(byStatuses(LEADS, without('contacted'), false, STATUSES)).toContain(NOT_YET);
    expect(byStatuses(LEADS, new Set<ContactState>(['contacted']), false, STATUSES)).toEqual([CUSTOMER, STOP]);
  });
  it('customerOnly keeps the tagged leads inside the ticked statuses', () => {
    expect(byStatuses(LEADS, ALL, false, STATUSES, true)).toEqual([CUSTOMER]);
    expect(byStatuses(LEADS, without('contacted'), false, STATUSES, true)).toEqual([]);
  });
  it('customerView(on) shows every status with only the tagged leads; off returns to the saved ticks', () => {
    const saved = without('contacted');
    expect(customerView(true, saved)).toEqual({shown: ALL, stopOnly: false, customerOnly: true});
    const off = customerView(false, saved);
    expect(off).toEqual({shown: saved, stopOnly: false, customerOnly: false});
    expect(off.shown).not.toBe(saved);
  });
  it('a saved hidden list that names customer still parses; customer is ignored', () => {
    expect(readHidden('["customer","invalid_handle"]')).toEqual(new Set(['invalid_handle']));
    expect(readHidden('["customer"]')).toEqual(new Set());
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
    const raw = writeHidden(new Set<ContactState>(['invalid_handle', 'private_account']));
    expect(JSON.parse(raw)).toEqual(['private_account', 'invalid_handle']);
    expect(readHidden(raw)).toEqual(new Set(['private_account', 'invalid_handle']));
  });
});

describe('shownFrom / isOnly', () => {
  it('a status not in the saved hidden list shows (one added later included)', () => {
    const shown = shownFrom(readHidden('["invalid_handle"]'));
    expect(shown.has('private_account')).toBe(true);
    expect(shown.has('invalid_handle')).toBe(false);
    expect(shown.size).toBe(6);
  });
  it('isOnly = exactly that one status ticked', () => {
    expect(isOnly(new Set<ContactState>(['invalid_handle']), 'invalid_handle')).toBe(true);
    expect(isOnly(new Set<ContactState>(['invalid_handle', 'private_account']), 'invalid_handle')).toBe(false);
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
    expect(hiddenText(new Set<ContactState>(['not_contacted', 'contacted', 'liked']))).toBe('4 statuses hidden');
    expect(hiddenText(new Set<ContactState>(['not_contacted', 'contacted']))).toBe('5 statuses hidden');
  });
  it('says which one status shows when exactly one is ticked', () => {
    expect(hiddenText(new Set<ContactState>(['invalid_handle']))).toBe('Only Wrong IG shown');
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
    expect(shortcutView('invalid_handle', ALL, ALL, false)).toEqual({shown: new Set(['invalid_handle']), stopOnly: false, customerOnly: false});
    expect(shortcutView('invalid_handle', ALL, ALL, true)).toEqual({shown: new Set(['invalid_handle']), stopOnly: false, customerOnly: false});
  });
  it('turning it off returns to the saved ticks', () => {
    const saved = without('invalid_handle');
    expect(shortcutView('private_account', new Set<ContactState>(['private_account']), saved, false)).toEqual({shown: saved, stopOnly: false, customerOnly: false});
  });
  it('turning it off when the saved ticks are exactly that status returns to every status (I1: never stuck on)', () => {
    const only = new Set<ContactState>(['private_account']);
    const v = shortcutView('private_account', only, only, false);
    expect(v).toEqual({shown: ALL, stopOnly: false, customerOnly: false});
    expect(isOnly(v.shown, 'private_account')).toBe(false);
  });
  it('returns a copy, never the saved set itself', () => {
    const saved = without('invalid_handle');
    expect(shortcutView('private_account', new Set<ContactState>(['private_account']), saved, false).shown).not.toBe(saved);
  });
});

describe('stopView (the Stop toggle and the banner "Show them")', () => {
  it('turning Stop on shows every status, so the list matches the Stop count (I2)', () => {
    const v = stopView(true, without('contacted'));
    expect(v).toEqual({shown: ALL, stopOnly: true, customerOnly: false});
    expect(byStatuses(LEADS, v.shown, v.stopOnly, STATUSES)).toEqual([STOP]);
  });
  it('turning Stop on after a shortcut still shows the Stop leads', () => {
    const v = stopView(true, new Set<ContactState>(['not_contacted']));
    expect(byStatuses(LEADS, v.shown, v.stopOnly, STATUSES)).toEqual([STOP]);
  });
  it('turning Stop off returns to the saved ticks', () => {
    const saved = without('contacted');
    const v = stopView(false, saved);
    expect(v).toEqual({shown: saved, stopOnly: false, customerOnly: false});
    expect(v.shown).not.toBe(saved);
  });
});

// RET-30: the summary bars as filters.
describe('bandView / activeBand (RET-30)', () => {
  const saved = new Set<ContactState>(['not_contacted', 'unknown']);
  it('contacted shows the five contacted states', () => {
    const v = bandView('contacted', null, saved);
    expect([...v.shown].sort()).toEqual([...CONTACTED_STATES].sort());
    expect(v).toMatchObject({stopOnly: false, customerOnly: false, clearFilters: false});
  });
  it('replied shows only replied', () => {
    expect([...bandView('replied', null, saved).shown]).toEqual(['replied']);
  });
  it('customer matches customerView(true)', () => {
    expect(bandView('customer', null, saved)).toMatchObject({...customerView(true, saved), clearFilters: false});
  });
  it('collected shows everything and asks to clear the other filters', () => {
    const v = bandView('collected', null, saved);
    expect([...v.shown]).toEqual([...STATUS_CHOICES]);
    expect(v).toMatchObject({stopOnly: false, customerOnly: false, clearFilters: true});
  });
  it.each(['collected', 'contacted', 'replied', 'customer'] as const)('pressing the active %s bar returns to the saved ticks', (bar) => {
    const v = bandView(bar, bar, saved);
    expect([...v.shown]).toEqual([...saved]);
    expect(v).toMatchObject({stopOnly: false, customerOnly: false, clearFilters: false});
  });
  it('activeBand is the inverse (never collected)', () => {
    expect(activeBand(bandView('contacted', null, saved))).toBe('contacted');
    expect(activeBand(bandView('replied', null, saved))).toBe('replied');
    expect(activeBand(bandView('customer', null, saved))).toBe('customer');
    expect(activeBand(bandView('collected', null, saved))).toBeNull();
    expect(activeBand({shown: new Set(CONTACTED_STATES), stopOnly: false, customerOnly: false})).toBe('contacted');
    expect(activeBand(stopView(true, saved))).toBeNull();
    expect(activeBand({shown: new Set<ContactState>(['contacted']), stopOnly: false, customerOnly: false})).toBeNull();
    // Customer flag wins over the ticks; every status shown with no flag lights nothing.
    expect(activeBand({shown: new Set(CONTACTED_STATES), stopOnly: false, customerOnly: true})).toBe('customer');
    expect(activeBand({shown: new Set(STATUS_CHOICES), stopOnly: false, customerOnly: false})).toBeNull();
    expect(activeBand({shown: new Set(CONTACTED_STATES), stopOnly: true, customerOnly: false})).toBeNull();
  });
});

describe('litBand (RET-30)', () => {
  const all = {shown: new Set(STATUS_CHOICES), stopOnly: false, customerOnly: false};
  it('lights nothing when idle, even if Collected was pressed earlier then reset', () => {
    expect(litBand(all, false, false)).toBeNull();
  });
  it('lights Collected only right after it was pressed and while nothing narrows', () => {
    expect(litBand(all, true, false)).toBe('collected');
    expect(litBand(all, true, true)).toBeNull();
    expect(litBand({...all, stopOnly: true}, true, false)).toBeNull();
    expect(litBand({...all, customerOnly: true}, true, false)).toBe('customer');
    expect(litBand({...all, shown: new Set(['replied'])}, true, false)).toBe('replied');
  });
  it('a hidden status ends the everything view', () => {
    expect(litBand({...all, shown: new Set(STATUS_CHOICES.slice(1))}, true, false)).toBeNull();
  });
});
