import {describe, expect, it} from 'vitest';
import {nameFills, newSpinLeadRows, splitContact, type RemoteSpinLead} from '../src/spin-leads-sync';

const remote = (over: Partial<RemoteSpinLead> = {}): RemoteSpinLead => ({
  contact: '@andrhey16', name: null, phone: null, pet: 'Nyx / Puspin', picky: 'No', prize: 'free-item',
  campaign: 'oct-market', subscribedAt: '2026-10-12T23:43:05.120Z', consentAt: '2026-10-12T23:43:05.120Z', ...over,
});

describe('spin-lead sync', () => {
  it('splits a contact the way the CSV import does', () => {
    expect(splitContact('@KylRvr')).toEqual({email: null, instagram: 'kylrvr'});
    expect(splitContact(' A@x.com ')).toEqual({email: 'A@x.com', instagram: null});
    expect(splitContact('not-a-contact')).toBeNull();
    expect(splitContact('@')).toBeNull();
  });

  it('turns a new Shopify lead into a table row with its prize label', () => {
    expect(newSpinLeadRows([remote()], [])).toEqual([{
      email: null, instagram: 'andrhey16', name: null, pet: 'Nyx / Puspin', picky: 'No', mobile: null, prize: 'Free Zoomy! Item',
      campaign: 'oct-market', collected_at: '2026-10-12T23:43:05.120Z', consent_at: '2026-10-12T23:43:05.120Z',
    }]);
    expect(newSpinLeadRows([remote({prize: 'peso300'})], [])[0].prize).toBe('₱300 Off');
    // A prize Coop has never seen keeps its id rather than vanishing.
    expect(newSpinLeadRows([remote({prize: 'mystery-box'})], [])[0].prize).toBe('mystery-box');
  });

  // The reason contact (not contact + time) decides "new": CSV rows hold
  // minute-rounded times, Shopify holds seconds.
  it('skips contacts already in the table, whatever their stored time', () => {
    const existing = [{email: null, instagram: 'andrhey16'}, {email: 'Old@x.com', instagram: null}];
    const rows = newSpinLeadRows([remote(), remote({contact: 'old@X.com'}), remote({contact: '@NewOne'})], existing);
    expect(rows.map((r) => r.instagram ?? r.email)).toEqual(['newone']);
  });

  it('dates a returning subscriber by the spin (consent), not their first signup', () => {
    const [row] = newSpinLeadRows([remote({subscribedAt: '2026-06-03T07:30:00Z', consentAt: '2026-10-11T12:56:00Z'})], []);
    expect(row.collected_at).toBe('2026-10-11T12:56:00Z');
    // Older rows without a consent time fall back to the signup time.
    expect(newSpinLeadRows([remote({consentAt: null})], [])[0].collected_at).toBe('2026-10-12T23:43:05.120Z');
  });

  it('drops leads with no usable contact or time, and a contact listed twice', () => {
    const rows = newSpinLeadRows(
      [remote({contact: 'junk'}), remote({consentAt: null, subscribedAt: null}), remote({contact: '@dup'}), remote({contact: '@DUP'})],
      [],
    );
    expect(rows.map((r) => r.instagram)).toEqual(['dup']);
  });

  // Form since 2026-10: full name collected, picky-eater question removed.
  it('carries the full name of a new lead', () => {
    const [row] = newSpinLeadRows([remote({name: 'Zoe Taylor Go', picky: null})], []);
    expect(row.name).toBe('Zoe Taylor Go');
    expect(row.picky).toBeNull();
  });

  // Leads imported before Coop knew about names get theirs on the next Update.
  // Only an empty name is filled; nothing else about the row is touched.
  it('fills a missing name on a lead already in the table, and nothing more', () => {
    const existing = [
      {email: null, instagram: 'andrhey16', name: null}, // gets its name
      {email: 'Old@x.com', instagram: null, name: null}, // matched case-insensitively, keyed by the stored value
      {email: null, instagram: 'named', name: 'Already Set'}, // never overwritten
      {email: null, instagram: 'noname', name: null}, // Shopify has no name either: left alone
    ];
    const fills = nameFills(
      [remote({name: 'Andrei Hey'}), remote({contact: 'old@X.com', name: 'Old Lead'}),
        remote({contact: '@named', name: 'Different'}), remote({contact: '@noname'})],
      existing,
    );
    expect(fills).toEqual([
      {column: 'instagram', value: 'andrhey16', name: 'Andrei Hey'},
      {column: 'email', value: 'Old@x.com', name: 'Old Lead'},
    ]);
  });

  // RET-19: dedupe stays on the ORIGINAL handle, so a lead whose handle was fixed is not re-added by Update.
  it('does not re-add a lead whose Instagram was fixed (existing rows carry the original handle)', () => {
    const existing = [{email: null, instagram: 'andrhey16', instagramFixed: 'andrhey.16'}];
    expect(newSpinLeadRows([remote()], existing)).toEqual([]);
  });
});

// RET-19 fix wave I2: a lead added by hand must not hide that person's real booth spin from the Update button.
describe('spin-lead sync and hand-added leads', () => {
  it('imports the booth spin of a person who was also added by hand (by handle and by email)', () => {
    const existing = [{email: null, instagram: 'andrhey16', addedBy: 'ana@zoomy.ph'}, {email: 'k@x.com', instagram: null, addedBy: 'ana@zoomy.ph'}];
    const rows = newSpinLeadRows([remote(), remote({contact: 'K@x.com'})], existing);
    expect(rows.map((r) => r.email ?? r.instagram)).toEqual(['andrhey16', 'K@x.com']);
  });
  it('still skips a booth lead that is already imported', () => {
    expect(newSpinLeadRows([remote()], [{email: null, instagram: 'andrhey16', addedBy: null}])).toEqual([]);
    expect(newSpinLeadRows([remote()], [{email: null, instagram: 'andrhey16'}])).toEqual([]);
  });
  it('a hand-added row can still receive a name', () => {
    const fills = nameFills([remote({name: 'Andrhey'})], [{email: null, instagram: 'andrhey16', name: null, addedBy: 'ana@zoomy.ph'} as never]);
    expect(fills).toEqual([{column: 'instagram', value: 'andrhey16', name: 'Andrhey'}]);
  });
});
