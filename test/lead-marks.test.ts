// RET-31/32: row rules for the Event leads list (pure).
import {describe, expect, it} from 'vitest';
import type {ContactState, ContactStatus} from '../src/person-identity';
import type {SpinLead} from '../src/spin-leads-types';
import {igMarkShown} from '../src/spin-leads-types';
import {copiedText, handleUndoValue, markOptions, primaryReach} from '../src/lead-marks';

const st = (state: ContactState, customer = false): ContactStatus => ({state, lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer, customerAt: null, streakAt: [], streakSetAt: null});
const lead = (over: Partial<SpinLead> = {}): SpinLead => ({
  email: null, instagram: null, name: null, pet: null, picky: null, mobile: null, prize: 'p', campaign: 'm', collectedAt: '2026-11-15T03:00:00Z', ...over,
});
const STATES: ContactState[] = ['not_contacted', 'contacted', 'liked', 'replied', 'private_account', 'invalid_handle', 'unknown'];

describe('markOptions', () => {
  const base = {handle: 'mimi', hasKey: true, status: st('not_contacted'), logReady: true};
  it('lists Wrong IG, Private IG, Customer in order, all enabled when nothing blocks', () => {
    expect(markOptions(base)).toEqual([
      {kind: 'invalid_handle', label: 'Wrong IG', reason: null},
      {kind: 'private_account', label: 'Private IG', reason: null},
      {kind: 'customer', label: 'Mark as customer', reason: null},
    ]);
  });
  it('log not ready disables all three', () => {
    expect(markOptions({...base, logReady: false}).map((o) => o.reason)).toEqual(Array(3).fill('Contact log not connected'));
  });
  it('no handle disables the IG marks only', () => {
    const o = markOptions({...base, handle: null});
    expect(o[0].reason).toBe('No Instagram handle');
    expect(o[1].reason).toBe('No Instagram handle');
    expect(o[2].reason).toBeNull();
  });
  it('a customer: IG marks say Already a customer, Customer becomes Remove customer tag', () => {
    const o = markOptions({...base, status: st('contacted', true)});
    expect(o[0].reason).toBe('Already a customer');
    expect(o[1].reason).toBe('Already a customer');
    expect(o[2]).toEqual({kind: 'remove_customer', label: 'Remove customer tag', reason: null});
  });
  it('same state and Private outranking Wrong IG read Already marked', () => {
    expect(markOptions({...base, status: st('invalid_handle')})[0].reason).toBe('Already marked');
    expect(markOptions({...base, status: st('private_account')})[0].reason).toBe('Already marked');
    expect(markOptions({...base, status: st('private_account')})[1].reason).toBe('Already marked');
  });
  it('no key blocks Customer', () => {
    expect(markOptions({...base, hasKey: false})[2].reason).toBe('No email, Instagram or mobile');
  });
  it('log-not-ready wins over a customer tag on the Customer item', () => {
    expect(markOptions({...base, status: st('contacted', true), logReady: false})[2]).toMatchObject({reason: 'Contact log not connected'});
  });
  it.each(STATES.flatMap((s) => [false, true].flatMap((c) => [true, false].map((h) => [s, c, h] as const))))(
    'agrees with the old canMark rules: state %s customer %s handle %s', (state, customer, hasHandle) => {
      const o = markOptions({handle: hasHandle ? 'mimi' : null, hasKey: true, status: st(state, customer), logReady: true});
      expect(o[0].reason === null).toBe(hasHandle && igMarkShown(state, 'invalid_handle', customer));
      expect(o[1].reason === null).toBe(hasHandle && igMarkShown(state, 'private_account', customer));
      expect(o[2].kind === 'customer').toBe(!customer);
      expect(o[2].reason === null).toBe(true);
    });
});

describe('primaryReach', () => {
  it('prefers the Instagram handle in use (a fix wins)', () => {
    expect(primaryReach(lead({instagram: 'old', instagramFixed: 'New.One', email: 'a@x.com'}))).toEqual({kind: 'ig', href: 'https://www.instagram.com/new.one/'});
  });
  it('falls back to email', () => {
    expect(primaryReach(lead({email: 'a@x.com'}))).toEqual({kind: 'email', href: 'mailto:a@x.com'});
  });
  it('is null with neither (an invalid handle does not count)', () => {
    expect(primaryReach(lead({mobile: '0917'}))).toBeNull();
    expect(primaryReach(lead({instagram: 'bad handle!'}))).toBeNull();
  });
});

describe('copiedText', () => {
  it('names the copied value', () => {
    expect(copiedText('email', 'sample@x.com')).toBe('Copied sample@x.com');
    expect(copiedText('mobile', '09171002924')).toBe('Copied 09171002924');
  });
});

describe('handleUndoValue', () => {
  it('restores the previous fix, or clears it', () => {
    expect(handleUndoValue(lead({instagramFixed: 'fixed'}))).toBe('@fixed');
    expect(handleUndoValue(lead({instagram: 'orig'}))).toBe('');
    expect(handleUndoValue(lead({instagramFixed: ''}))).toBe('');
  });
});
