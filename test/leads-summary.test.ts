// RET-30: the figures above the Event leads list. Ruling 1 (revised): toContact = the "Not contacted yet" toggle count (countStates().not_contacted).
import {describe, expect, it} from 'vitest';
import type {ContactState, ContactStatus} from '../src/person-identity';
import {countStates, type SpinLead} from '../src/spin-leads-types';
import {leadKey} from '../src/lead-order-match';
import {leadsSummary, pct} from '../src/leads-summary';

const lead = (n: number, over: Partial<SpinLead> = {}): SpinLead => ({
  email: `l${n}@example.com`, instagram: null, name: null, pet: null, picky: null, mobile: null, prize: 'Free treat', campaign: 'm',
  collectedAt: `2026-11-15T03:0${n}:00Z`, ...over,
});
const st = (state: ContactState, customer = false): ContactStatus => ({state, lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer, customerAt: null, streakAt: [], streakSetAt: null});
const map = (pairs: [SpinLead, ContactStatus][]) => Object.fromEntries(pairs.map(([l, s]) => [leadKey(l), s]));

describe('leadsSummary', () => {
  it('handles an empty list', () => {
    expect(leadsSummary([], {}, true)).toEqual({total: 0, toContact: 0, contacted: 0, replied: 0, customer: 0, instagram: 0, email: 0, mobile: 0, prizes: []});
  });

  it('counts outreach by state', () => {
    const ls = [1, 2, 3, 4, 5, 6, 7].map((n) => lead(n));
    const states: ContactState[] = ['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'unknown'];
    const s = leadsSummary(ls, map(ls.map((l, i) => [l, st(states[i])])), true);
    expect(s).toMatchObject({total: 7, toContact: 1, contacted: 5, replied: 1, customer: 0});
  });

  it('leaves outreach null (never 0) when the log is unread', () => {
    const s = leadsSummary([lead(1)], {}, false);
    expect(s).toMatchObject({total: 1, toContact: null, contacted: null, replied: null, customer: null, email: 1});
  });

  it('counts unknown (no status) leads in neither toContact nor contacted', () => {
    const s = leadsSummary([lead(1)], {}, true);
    expect(s.toContact).toBe(0);
    expect(s.contacted).toBe(0);
  });

  it('a Customer-tagged, never-contacted lead counts in toContact AND customer, and toContact equals the toggle count', () => {
    const a = lead(1), b = lead(2);
    const sts = map([[a, st('not_contacted', true)], [b, st('not_contacted')]]);
    const s = leadsSummary([a, b], sts, true);
    expect(s.customer).toBe(1);
    expect(s.toContact).toBe(2);
    expect(s.toContact).toBe(countStates([a, b], sts).not_contacted);
  });

  it('counts handle (fixed one wins), email, mobile and prizes', () => {
    const a = lead(1, {instagram: 'old', instagramFixed: 'new', mobile: '0917'});
    const b = lead(2, {email: null, instagram: null, prize: 'Big'});
    const c = lead(3, {instagram: 'x', prize: 'Big'});
    const s = leadsSummary([a, b, c], {}, true);
    expect(s).toMatchObject({instagram: 2, email: 2, mobile: 1});
    expect(s.prizes).toEqual([{prize: 'Big', count: 2}, {prize: 'Free treat', count: 1}]);
  });
});

describe('pct', () => {
  it('rounds to a whole percent and guards total 0', () => {
    expect(pct(1, 3)).toBe('33%');
    expect(pct(2, 3)).toBe('67%');
    expect(pct(5, 0)).toBe('0%');
  });
});
