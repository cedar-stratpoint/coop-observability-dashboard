import {describe, it, expect} from 'vitest';
import {logNowInput, addLeadWith, addedByHand, findDuplicateLead, validateAddLead, ADD_NOT_SET_UP, ADDED_BY_HAND, ALREADY_SIGNED_UP, type AddLeadDeps} from '../src/spin-leads-add';
import {isVoucherPrize} from '../src/spin-leads-sync';
import {spinVoucherState} from '../src/spin-voucher';
import type {SpinLead} from '../src/spin-leads-types';

const NOW = new Date('2026-12-01T03:00:00Z'); // 11:00 in Manila, Dec 1
const base = {name: 'Rico Dela Cruz', instagram: '@KitKat.Corgi', email: '', mobile: '', pet: 'Kitkat / Corgi', campaign: ADDED_BY_HAND, date: '2026-11-30'};

describe('validateAddLead', () => {
  it('normalises keys and sets noon PH of the chosen day, prize None, no consent', () => {
    const r = validateAddLead({...base, email: ' Rico@X.com ', mobile: '0917 123 4567'}, 'me@x.com', NOW);
    expect(r).toEqual({
      ok: true,
      row: {name: 'Rico Dela Cruz', instagram: 'kitkat.corgi', email: 'rico@x.com', mobile: '0917 123 4567', pet: 'Kitkat / Corgi', prize: 'None', campaign: 'added-by-hand', collected_at: '2026-11-30T12:00:00+08:00', consent_at: null, added_by: 'me@x.com'},
    });
  });
  it('needs an Instagram handle or an email (a mobile alone cannot be stored)', () => {
    const r = validateAddLead({...base, instagram: '', mobile: '09171234567'}, 'me@x.com', NOW);
    expect(r.ok).toBe(false);
  });
  it('refuses a bad handle, email, mobile, date, and a future day', () => {
    expect(validateAddLead({...base, instagram: 'has space'}, 'a@b.c', NOW).ok).toBe(false);
    expect(validateAddLead({...base, instagram: '', email: 'nope@'}, 'a@b.c', NOW).ok).toBe(false);
    expect(validateAddLead({...base, mobile: '123'}, 'a@b.c', NOW).ok).toBe(false);
    expect(validateAddLead({...base, date: '2026-02-30'}, 'a@b.c', NOW).ok).toBe(false);
    expect(validateAddLead({...base, date: '2026-12-02'}, 'a@b.c', NOW)).toEqual({ok: false, error: 'The date cannot be in the future.'});
  });
  it('allows today (PH) and defaults an empty event to added-by-hand; blank optional fields become null', () => {
    const r = validateAddLead({instagram: 'bea', date: '2026-12-01', campaign: ''}, 'a@b.c', NOW);
    expect(r).toMatchObject({ok: true, row: {name: null, pet: null, mobile: null, email: null, campaign: 'added-by-hand'}});
  });
});

const lead = (o: Partial<SpinLead>): SpinLead => ({email: null, instagram: null, name: null, pet: null, picky: null, mobile: null, prize: '30% Off', campaign: 'pet-expo-nov', collectedAt: '2026-11-02T04:00:00Z', ...o});

describe('findDuplicateLead', () => {
  const leads = [lead({instagram: 'old.handle', instagramFixed: 'new.handle', leadId: '1'}), lead({email: 'a@x.com', leadId: '2'}), lead({mobile: '+63 917 123 4567', instagram: 'zed', leadId: '3'})];
  it('matches the original or the fixed handle, email, and mobile', () => {
    expect(findDuplicateLead(leads, {instagram: '@Old.Handle', email: null, mobile: null})?.leadId).toBe('1');
    expect(findDuplicateLead(leads, {instagram: 'new.handle', email: null, mobile: null})?.leadId).toBe('1');
    expect(findDuplicateLead(leads, {instagram: null, email: 'A@X.com', mobile: null})?.leadId).toBe('2');
    expect(findDuplicateLead(leads, {instagram: null, email: null, mobile: '09171234567'})?.leadId).toBe('3');
  });
  it('returns null with no match or no keys', () => {
    expect(findDuplicateLead(leads, {instagram: 'nobody', email: 'q@x.com', mobile: '09999999999'})).toBeNull();
    expect(findDuplicateLead(leads, {instagram: null, email: null, mobile: null})).toBeNull();
  });
});

describe('addedByHand / voucher', () => {
  it('flags leads with addedBy', () => {
    expect(addedByHand(lead({addedBy: 'me@x.com'}))).toBe(true);
    expect(addedByHand(lead({addedBy: null}))).toBe(false);
  });
  it('prize None is not a voucher, so a hand-added lead is never a "won a voucher" lead', () => {
    expect(isVoucherPrize('None')).toBe(false);
    // Even with an email and no orders (which would read "not_used" for a real voucher), a hand-added lead is not a voucher winner.
    expect(spinVoucherState(lead({prize: 'None', email: 'a@x.com', addedBy: 'me@x.com'}), [])).toBe('not_voucher');
  });
});

describe('addLeadWith', () => {
  const mk = (over: Partial<AddLeadDeps> = {}) => {
    const rows: unknown[] = [];
    const deps: AddLeadDeps = {actor: async () => 'me@x.com', insert: async (r) => { rows.push(r); return null; }, now: () => NOW, ...over};
    return {deps, rows};
  };
  it('inserts the row and returns the keys to log against', async () => {
    const {deps, rows} = mk();
    const r = await addLeadWith(deps, {...base, email: 'r@x.com', mobile: '09171234567'});
    expect(r).toEqual({ok: true, keys: {email: 'r@x.com', instagram: 'kitkat.corgi', mobile: '09171234567'}});
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({added_by: 'me@x.com', prize: 'None', consent_at: null});
  });
  it('needs a session and never inserts without one', async () => {
    const {deps, rows} = mk({actor: async () => null});
    expect(await addLeadWith(deps, base)).toEqual({ok: false, error: 'Sign in again to add a lead.'});
    expect(rows).toHaveLength(0);
  });
  it('does not insert invalid input', async () => {
    const {deps, rows} = mk();
    expect((await addLeadWith(deps, {...base, instagram: ''})).ok).toBe(false);
    expect(rows).toHaveLength(0);
  });
  it('a unique conflict says the person already signed up at that time', async () => {
    const {deps} = mk({insert: async () => ({message: 'duplicate key', code: '23505'})});
    expect(await addLeadWith(deps, base)).toEqual({ok: false, error: ALREADY_SIGNED_UP});
    expect(ALREADY_SIGNED_UP).toBe('This person already signed up at that time.');
  });
  it('a missing column says not set up and names the SQL file', async () => {
    const {deps} = mk({insert: async () => ({message: 'column "added_by" does not exist', code: '42703'})});
    expect(await addLeadWith(deps, base)).toEqual({ok: false, error: ADD_NOT_SET_UP});
    expect(ADD_NOT_SET_UP).toContain('supabase/spin_wheel_leads_fixes.sql');
    expect(ADD_NOT_SET_UP).toContain('Nothing was saved');
  });
  it('any other database error is a generic failure', async () => {
    const {deps} = mk({insert: async () => ({message: 'boom'})});
    expect(await addLeadWith(deps, base)).toEqual({ok: false, error: 'Adding the lead failed. Nothing was saved.'});
  });
});

describe('logNowInput (also log a contact now)', () => {
  it('logs now: no contactedAt, whatever the lead date', () => {
    const input = logNowInput({email: null, instagram: 'bea', mobile: null}, 'liked', false);
    expect(input).toEqual({email: null, instagram: 'bea', mobile: null, channel: 'instagram', note: '', outcome: 'liked'});
    expect('contactedAt' in input).toBe(false);
  });
  it('channel falls back to email, then sms; legacy drops the result', () => {
    expect(logNowInput({email: 'a@x.com', instagram: null, mobile: null}, null, false).channel).toBe('email');
    expect(logNowInput({email: null, instagram: null, mobile: '0917'}, null, false).channel).toBe('sms');
    expect(logNowInput({email: null, instagram: 'b', mobile: null}, 'replied', true).outcome).toBeNull();
  });
});

describe('mobile length cap', () => {
  it('refuses a mobile over 40 characters', () => {
    expect(validateAddLead({...base, mobile: '0917123456' + '7'.repeat(40)}, 'a@b.c', NOW).ok).toBe(false);
  });
});
