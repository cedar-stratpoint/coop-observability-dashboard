// RET-17 Task 2 (plan knowledge/tasks/2026-11-25-ret17-implementation-plan.md, D3 + Review Focus 1, 2, 5): one person across
// email, Instagram, mobile and saved Same person links, and their contact status from the manual log.
import {describe, expect, it} from 'vitest';
import type {AttemptSet, CustomerContact} from '../src/customer-contacts';
import type {CustomerLink} from '../src/customer-links';
import {ATTEMPT_LIMIT, ordinal, contactStatus, contactsOf, isStaleContact, samePerson, type Person} from '../src/person-identity';

const P = (o: Partial<Person>): Person => ({email: null, instagram: null, mobile: null, ...o});
let n = 0;
const C = (o: Partial<CustomerContact>): CustomerContact => ({
  id: `c${++n}`, email: null, instagram: null, mobile: null, channel: 'instagram', note: null, replied: false, outcome: null,
  contactedAt: '2026-11-20T02:00:00Z', createdBy: 'ana@zoomy.ph', ...o,
});
const L = (o: Partial<CustomerLink>): CustomerLink => ({
  id: 'l1', customerEmail: 'mia@example.com', leadEmail: null, leadMobile: null, leadInstagram: null, leadCampaign: null, createdBy: 'ana@zoomy.ph', ...o,
});

const TRISHIA = P({email: 'miyaamgo@gmail.com', mobile: '09171488749'});
const TRIXIE = P({email: 'agustintrixie@gmail.com', mobile: '09171488749'});

describe('samePerson', () => {
  it('an IG-only lead typed "@Karla.Sy" and a contact logged as "karla.sy" are the same person (Review Focus 1)', () => {
    expect(samePerson(P({instagram: '@Karla.Sy'}), P({instagram: 'karla.sy'}), [])).toBe(true);
  });
  it('same email, any case', () => {
    expect(samePerson(P({email: 'Mia@Example.com'}), P({email: 'mia@example.com '}), [])).toBe(true);
  });
  it('two people sharing a household mobile with different emails are NOT merged (Review Focus 2)', () => {
    expect(samePerson(TRISHIA, TRIXIE, [])).toBe(false);
  });
  it('the same mobile joins when one side carries no email', () => {
    expect(samePerson(TRISHIA, P({mobile: '+63 917 148 8749'}), [])).toBe(true);
  });
  it('different keys: not the same person; no keys never match', () => {
    expect(samePerson(P({email: 'a@x.com'}), P({email: 'b@x.com'}), [])).toBe(false);
    expect(samePerson(P({}), P({}), [])).toBe(false);
  });
  it('a link {customer_email, lead_instagram} joins the customer and that Instagram handle, both ways', () => {
    const links = [L({customerEmail: 'mia@example.com', leadInstagram: 'karla.sy'})];
    expect(samePerson(P({email: 'mia@example.com'}), P({instagram: '@Karla.Sy'}), links)).toBe(true);
    expect(samePerson(P({instagram: 'karla.sy'}), P({email: 'MIA@example.com'}), links)).toBe(true);
    expect(samePerson(P({email: 'mia@example.com'}), P({instagram: 'other'}), links)).toBe(false);
    expect(samePerson(P({email: 'mia@example.com'}), P({instagram: 'karla.sy'}), [])).toBe(false); // unlinked: apart
  });
  it('a link by lead mobile does not pull in someone with that mobile and another email', () => {
    const links = [L({customerEmail: 'miyaamgo@gmail.com', leadMobile: '9171488749'})];
    expect(samePerson(P({email: 'miyaamgo@gmail.com'}), P({mobile: '09171488749'}), links)).toBe(true);
    expect(samePerson(P({email: 'other@x.com'}), TRIXIE, links)).toBe(false);
  });
});

describe('contactsOf', () => {
  it('null when the log is unreadable; otherwise the contacts of that person only', () => {
    const karla = C({instagram: 'karla.sy'});
    const mia = C({email: 'mia@example.com', channel: 'sms'});
    expect(contactsOf(P({instagram: '@Karla.Sy'}), null, [])).toBeNull();
    expect(contactsOf(P({instagram: '@Karla.Sy'}), [karla, mia], [])).toEqual([karla]);
    expect(contactsOf(P({email: 'mia@example.com'}), [karla, mia], [L({leadInstagram: 'karla.sy'})])).toEqual([karla, mia]);
  });
  it('a person with no keys has no contacts', () => {
    expect(contactsOf(P({}), [C({instagram: 'karla.sy'})], [])).toEqual([]);
  });
});

describe('contactStatus', () => {
  it('the IG lead "@Karla.Sy" logged as karla.sy is contacted (Review Focus 1)', () => {
    const s = contactStatus(P({instagram: '@Karla.Sy'}), [C({instagram: 'karla.sy', contactedAt: '2026-11-21T03:00:00Z'})], []);
    expect(s).toEqual({state: 'contacted', lastAt: '2026-11-21T03:00:00Z', lastChannel: 'instagram', contacts: 1, attempts: 1, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: ['2026-11-21T03:00:00Z'], streakSetAt: null});
  });
  it('no logged contact: not contacted', () => {
    expect(contactStatus(P({email: 'mia@example.com'}), [C({instagram: 'karla.sy'})], [])).toEqual({state: 'not_contacted', lastAt: null, lastChannel: null, contacts: 0, attempts: 0, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null});
  });
  it('any contact with replied: true gives replied; lastAt is the newest contact', () => {
    const s = contactStatus(P({email: 'mia@example.com'}), [
      C({email: 'mia@example.com', replied: true, contactedAt: '2026-11-18T02:00:00Z', channel: 'call'}),
      C({email: 'mia@example.com', contactedAt: '2026-11-22T02:00:00Z', channel: 'sms'}),
    ], []);
    expect(s).toEqual({state: 'replied', lastAt: '2026-11-22T02:00:00Z', lastChannel: 'sms', contacts: 2, attempts: 1, stop: false, lastReplyAt: '2026-11-18T02:00:00Z', customer: false, customerAt: null, streakAt: ['2026-11-22T02:00:00Z'], streakSetAt: null});
  });
  it('the household mobile: Trishia logged, Trixie stays not contacted (Review Focus 2)', () => {
    const log = [C({email: 'miyaamgo@gmail.com', mobile: '9171488749', channel: 'sms'})];
    expect(contactStatus(TRISHIA, log, []).state).toBe('contacted');
    expect(contactStatus(TRIXIE, log, []).state).toBe('not_contacted');
  });
  it('an unreadable log is unknown, never not contacted', () => {
    expect(contactStatus(P({email: 'mia@example.com'}), null, [])).toEqual({state: 'unknown', lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null});
  });
  it('a person with no email, Instagram or mobile is unknown (Review Focus 5)', () => {
    expect(contactStatus(P({}), [C({instagram: 'karla.sy'})], [])).toEqual({state: 'unknown', lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null});
  });
});

describe('review fixes', () => {
  it('a contact keyed only by mobile does not join a person with an email (Trishia), but joins a mobile-only lead', () => {
    const mobileOnly = C({mobile: '9171488749', channel: 'sms'});
    expect(contactsOf(TRISHIA, [mobileOnly], [])).toEqual([]);
    expect(contactsOf(TRIXIE, [mobileOnly], [])).toEqual([]);
    expect(contactStatus(TRISHIA, [mobileOnly], []).state).toBe('not_contacted');
    expect(contactsOf(P({mobile: '0917 148 8749'}), [mobileOnly], [])).toEqual([mobileOnly]);
    expect(contactStatus(P({mobile: '09171488749'}), [mobileOnly], []).state).toBe('contacted');
  });
  it('person-vs-person matching is unchanged: Trishia and a mobile-only lead are the same person', () => {
    expect(samePerson(TRISHIA, P({mobile: '9171488749'}), [])).toBe(true);
  });
  it('a mobile-only contact still joins the customer a Same person link ties that mobile to', () => {
    const mobileOnly = C({mobile: '9171488749', channel: 'sms'});
    const links = [L({customerEmail: 'miyaamgo@gmail.com', leadMobile: '9171488749'})];
    expect(contactsOf(TRISHIA, [mobileOnly], links)).toEqual([mobileOnly]);
    expect(contactsOf(TRIXIE, [mobileOnly], links)).toEqual([]);
  });
  it('the legacy log (no Instagram / mobile / replied columns): a person without an email is unknown', () => {
    const log = [C({email: 'mia@example.com'})];
    expect(contactStatus(P({instagram: '@Karla.Sy'}), log, [], {legacy: true})).toEqual({state: 'unknown', lastAt: null, lastChannel: null, contacts: null, attempts: null, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null});
    expect(contactStatus(P({mobile: '09171488749'}), log, [], {legacy: true}).state).toBe('unknown');
    expect(contactsOf(P({instagram: 'karla.sy'}), log, [], {legacy: true})).toBeNull();
  });
  it('the legacy log: a person with an email keeps contacted / not contacted', () => {
    const log = [C({email: 'mia@example.com', channel: 'sms', contactedAt: '2026-11-10T02:00:00Z'})];
    expect(contactStatus(P({email: 'mia@example.com', instagram: 'karla.sy'}), log, [], {legacy: true})).toEqual({state: 'contacted', lastAt: '2026-11-10T02:00:00Z', lastChannel: 'sms', contacts: 1, attempts: 1, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: ['2026-11-10T02:00:00Z'], streakSetAt: null});
    expect(contactStatus(P({email: 'leo@example.com'}), log, [], {legacy: true}).state).toBe('not_contacted');
  });
  it('a contact whose contactedAt does not parse is ignored when picking the last contact', () => {
    const s = contactStatus(P({email: 'mia@example.com'}), [
      C({email: 'mia@example.com', contactedAt: 'not a date', channel: 'call'}),
      C({email: 'mia@example.com', contactedAt: '2026-11-12T02:00:00Z', channel: 'sms'}),
    ], []);
    expect(s).toEqual({state: 'contacted', lastAt: '2026-11-12T02:00:00Z', lastChannel: 'sms', contacts: 1, attempts: 1, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: ['2026-11-12T02:00:00Z'], streakSetAt: null});
    expect(contactStatus(P({email: 'mia@example.com'}), [C({email: 'mia@example.com', contactedAt: 'x'})], [])).toEqual({state: 'contacted', lastAt: null, lastChannel: null, contacts: 0, attempts: 0, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null});
  });
});

// Review fix (whole-branch review, RET-17): one household phone, two different Instagram handles = two people, like two emails.
describe('samePerson: household mobile with different Instagram handles', () => {
  it('two leads with different IG handles and the same mobile are NOT the same person', () => {
    expect(samePerson(P({instagram: 'karla.sy', mobile: '09171488749'}), P({instagram: 'bea.cat', mobile: '0917 148 8749'}), [])).toBe(false);
  });
  it('same mobile, one side without IG, still joins', () => {
    expect(samePerson(P({instagram: 'karla.sy', mobile: '09171488749'}), P({mobile: '09171488749'}), [])).toBe(true);
  });
  it('a contact logged by IG + mobile does not land on another IG handle sharing that mobile', () => {
    const log = [C({instagram: 'bea.cat', mobile: '9171488749'})];
    expect(contactStatus(P({instagram: 'karla.sy', mobile: '09171488749'}), log, []).state).toBe('not_contacted');
  });
});

describe('keys that cannot be logged are not keys (status Unknown, no Log)', () => {
  it('a lead with only an invalid IG handle and a junk mobile is unknown', () => {
    expect(contactStatus(P({instagram: '@karla sy', mobile: 'N/A'}), [], []).state).toBe('unknown');
  });
});

// RET-19 Task 2: a lead with a fixed Instagram handle. Person.instagram = handle in use (the fix), Person.instagramAlts = the original(s).
describe('a lead with a fixed handle (RET-19 D7)', () => {
  const FIXED = P({instagram: 'karla.sy', instagramAlts: ['karlasy']});
  it('matches contacts logged under either handle', () => {
    expect(samePerson(FIXED, P({instagram: 'karlasy'}), [])).toBe(true);
    expect(samePerson(P({instagram: 'karla.sy'}), FIXED, [])).toBe(true);
    expect(contactStatus(FIXED, [C({instagram: 'karlasy'})], []).state).toBe('contacted');
    expect(contactStatus(FIXED, [C({instagram: 'karla.sy'})], []).state).toBe('contacted');
  });
  it('ignores an invalid_handle contact on the OLD handle once fixed', () => {
    const log = [C({instagram: 'karlasy', outcome: 'invalid_handle'})];
    expect(contactStatus(FIXED, log, []).state).toBe('not_contacted');
    expect(contactStatus(P({instagram: 'karlasy'}), log, []).state).toBe('invalid_handle');
  });
  it('still counts invalid_handle on the new handle, and other outcomes on the old one', () => {
    expect(contactStatus(FIXED, [C({instagram: 'karla.sy', outcome: 'invalid_handle'})], []).state).toBe('invalid_handle');
    expect(contactStatus(FIXED, [C({instagram: 'karlasy', outcome: 'replied'})], []).state).toBe('replied');
    expect(contactStatus(FIXED, [C({instagram: 'karlasy', outcome: 'invalid_handle'}), C({instagram: 'karla.sy', outcome: 'liked'})], []).state).toBe('liked');
  });
  it('a different mobile-sharing handle still blocks the mobile join', () => {
    expect(samePerson(P({instagram: 'a', instagramAlts: ['b'], mobile: '09171488749'}), P({instagram: 'c', mobile: '09171488749'}), [])).toBe(false);
    expect(samePerson(P({instagram: 'a', instagramAlts: ['b'], mobile: '09171488749'}), P({instagram: 'b', mobile: '09171488749'}), [])).toBe(true);
  });
});

// RET-19 fix wave M3: the old Wrong IG log stays in the lead's history (marked), but no longer counts toward the status.
describe('a fixed handle keeps the old Wrong IG log in the history', () => {
  const FIXED = P({instagram: 'karla.sy', instagramAlts: ['karlasy']});
  const stale = C({instagram: 'karlasy', outcome: 'invalid_handle', id: 'old'});
  it('contactsOf still lists it, isStaleContact marks it, the status ignores it', () => {
    expect(contactsOf(FIXED, [stale], [])?.map((c) => c.id)).toEqual(['old']);
    expect(isStaleContact(FIXED, stale)).toBe(true);
    expect(contactStatus(FIXED, [stale], []).state).toBe('not_contacted');
    expect(contactStatus(FIXED, [stale, C({instagram: 'karla.sy', outcome: 'liked'})], []).state).toBe('liked');
  });
  it('is not stale before the fix, on the new handle, or for other results', () => {
    expect(isStaleContact(P({instagram: 'karlasy'}), stale)).toBe(false);
    expect(isStaleContact(FIXED, C({instagram: 'karla.sy', outcome: 'invalid_handle'}))).toBe(false);
    expect(isStaleContact(FIXED, C({instagram: 'karlasy', outcome: 'replied'}))).toBe(false);
  });
});

// RET-21/RET-22 Task 2: Private IG is a status. Attempts = no-reply / liked logs after the last reply (every log counts, owner
// 2026-12-18: no per-day rule; timestamps, not days).
describe('attempts (RET-22)', () => {
  const M = P({email: 'mia@example.com'});
  const at = (contactedAt: string, o: Partial<CustomerContact> = {}) => C({email: 'mia@example.com', contactedAt, ...o});
  it('the limit is 3', () => {
    expect(ATTEMPT_LIMIT).toBe(3);
  });
  it('3 logs: 3 attempts, stop', () => {
    const s = contactStatus(M, [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-03T02:00:00Z')], []);
    expect(s).toMatchObject({state: 'contacted', attempts: 3, stop: true, lastReplyAt: null});
  });
  it('two no-reply logs on one day are 2 attempts (every log counts)', () => {
    expect(contactStatus(M, [at('2026-12-08T01:00:00Z'), at('2026-12-08T09:00:00Z', {channel: 'sms'})], []).attempts).toBe(2);
    expect(contactStatus(M, [at('2026-12-08T01:00:00Z'), at('2026-12-08T01:00:00Z')], []).attempts).toBe(2);
  });
  it('a reply restarts the count; Stop comes back only after 3 new logs (Review Focus 2)', () => {
    const reply = at('2026-12-10T02:00:00Z', {outcome: 'replied', replied: true});
    const log = [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-03T02:00:00Z'), reply, at('2026-12-11T02:00:00Z'), at('2026-12-12T02:00:00Z')];
    expect(contactStatus(M, log, [])).toMatchObject({state: 'replied', attempts: 2, stop: false, lastReplyAt: '2026-12-10T02:00:00Z'});
    expect(contactStatus(M, [...log, at('2026-12-13T02:00:00Z')], [])).toMatchObject({state: 'replied', attempts: 3, stop: true});
  });
  it('a log later the same day as the reply counts; one before it, or at the same instant, does not', () => {
    const reply = at('2026-12-10T02:00:00Z', {outcome: 'replied', replied: true});
    expect(contactStatus(M, [reply, at('2026-12-10T05:00:00Z')], [])).toMatchObject({state: 'replied', attempts: 1});
    expect(contactStatus(M, [reply, at('2026-12-10T01:00:00Z')], [])).toMatchObject({state: 'replied', attempts: 0});
    expect(contactStatus(M, [reply, at('2026-12-10T02:00:00Z')], [])).toMatchObject({state: 'replied', attempts: 0});
  });
  it('Private IG after 3 logs: state private_account, 3 attempts, never stop', () => {
    const log = [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-03T02:00:00Z'), at('2026-12-04T02:00:00Z', {outcome: 'private_account'})];
    expect(contactStatus(M, log, [])).toMatchObject({state: 'private_account', attempts: 3, stop: false});
  });
  it('Wrong IG contacts are not attempts, and a Wrong IG state never stops', () => {
    const log = [at('2026-12-01T02:00:00Z', {outcome: 'invalid_handle'}), at('2026-12-02T02:00:00Z', {outcome: 'invalid_handle'}), at('2026-12-03T02:00:00Z', {outcome: 'invalid_handle'})];
    expect(contactStatus(M, log, [])).toMatchObject({state: 'invalid_handle', attempts: 0, stop: false});
    const mixed = [...log, at('2026-12-04T02:00:00Z'), at('2026-12-05T02:00:00Z'), at('2026-12-06T02:00:00Z')];
    expect(contactStatus(M, mixed, [])).toMatchObject({state: 'invalid_handle', attempts: 3, stop: false});
  });
  it('a liked contact counts as an attempt, same day too', () => {
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z', {outcome: 'liked'}), at('2026-12-02T02:00:00Z')], [])).toMatchObject({state: 'liked', attempts: 2});
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z', {outcome: 'liked'}), at('2026-12-01T06:00:00Z')], [])).toMatchObject({state: 'liked', attempts: 2});
  });
  it('Wrong IG, Private IG and Customer logs are not attempts', () => {
    for (const outcome of ['invalid_handle', 'private_account'] as const) {
      expect(contactStatus(M, [at('2026-12-01T02:00:00Z'), at('2026-12-01T03:00:00Z', {outcome})], [])).toMatchObject({attempts: 1});
    }
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z'), at('2026-12-01T03:00:00Z', {outcome: 'customer'})], [])).toMatchObject({attempts: 1, contacts: 1, customer: true});
  });
  it('an unparseable contactedAt is not an attempt and does not throw (Review Focus 3)', () => {
    expect(contactStatus(M, [at('not a date'), at('2026-12-02T02:00:00Z')], [])).toMatchObject({state: 'contacted', attempts: 1, stop: false});
    expect(contactStatus(M, [at('nope', {outcome: 'replied'}), at('2026-12-02T02:00:00Z')], [])).toMatchObject({state: 'replied', attempts: 1, lastReplyAt: null});
  });
  it('an unread log stays unknown: attempts null, no stop', () => {
    expect(contactStatus(M, null, [])).toMatchObject({state: 'unknown', attempts: null, stop: false});
  });
  it('precedence: liked beats private, private beats wrong IG', () => {
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z', {outcome: 'private_account'}), at('2026-12-02T02:00:00Z', {outcome: 'liked'})], []).state).toBe('liked');
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z', {outcome: 'invalid_handle'}), at('2026-12-02T02:00:00Z', {outcome: 'private_account'})], []).state).toBe('private_account');
  });
  it('a handle fix never makes a Private IG log stale (only Wrong IG goes stale)', () => {
    const FIXED = P({instagram: 'karla.sy', instagramAlts: ['karlasy']});
    const priv = C({instagram: 'karlasy', outcome: 'private_account'});
    expect(isStaleContact(FIXED, priv)).toBe(false);
    expect(contactStatus(FIXED, [priv], []).state).toBe('private_account');
  });
});

// RET-24: Customer (already bought) is the best result; attempts mean nothing for it and it never stops.
describe('Customer (RET-24)', () => {
  const M = P({email: 'mia@example.com'});
  const at = (contactedAt: string, o: Partial<CustomerContact> = {}) => C({email: 'mia@example.com', contactedAt, ...o});
  it('replied then customer: replied state, Customer tag, no stop, the reply time kept', () => {
    const s = contactStatus(M, [at('2026-12-09T02:00:00Z', {outcome: 'replied', replied: true}), at('2026-12-10T02:00:00Z', {outcome: 'customer'})], []);
    expect(s).toMatchObject({state: 'replied', customer: true, customerAt: '2026-12-10T02:00:00Z', attempts: 0, stop: false, lastReplyAt: '2026-12-09T02:00:00Z'});
  });
  it('customer then a later reply: replied, still tagged', () => {
    expect(contactStatus(M, [at('2026-12-08T02:00:00Z', {outcome: 'customer'}), at('2026-12-09T02:00:00Z', {outcome: 'replied', replied: true})], [])).toMatchObject({state: 'replied', customer: true});
  });
  it('3 no-reply days then customer: the streak stays 3 but no stop', () => {
    const log = [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-03T02:00:00Z'), at('2026-12-04T02:00:00Z', {outcome: 'customer'})];
    expect(contactStatus(M, log, [])).toMatchObject({state: 'contacted', customer: true, attempts: 3, stop: false});
  });
  it('a Customer tag does not outrank Wrong IG: the state stays', () => {
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z', {outcome: 'invalid_handle'}), at('2026-12-02T02:00:00Z', {outcome: 'customer'})], [])).toMatchObject({state: 'invalid_handle', customer: true});
  });
  it('a mobile-only person with a mobile-only customer log is tagged, not contacted', () => {
    expect(contactStatus(P({mobile: '0917 148 8749'}), [C({mobile: '9171488749', channel: 'other', outcome: 'customer'})], [])).toMatchObject({state: 'not_contacted', customer: true, contacts: 0});
  });
});

describe('ordinal', () => {
  it('reads 1st 2nd 3rd 4th 11th 12th 13th 21st', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st']);
  });
});

// RET-23: attempts set by hand. A set-row is a base count (not a contact): the newest set after the last reply, plus every
// no-reply / liked log after the set (timestamps; owner 2026-12-18: every log counts). P1: a set above 0 with no logged contact reads Contacted, no date.
describe('attempts set by hand (RET-23)', () => {
  const M = P({email: 'mia@example.com'});
  const at = (contactedAt: string, o: Partial<CustomerContact> = {}) => C({email: 'mia@example.com', contactedAt, ...o});
  let k = 0;
  const S = (attempts: number, when: string, o: Partial<AttemptSet> = {}): AttemptSet => ({id: `s${++k}`, email: 'mia@example.com', instagram: null, mobile: null, attempts, at: when, createdBy: 'ana@zoomy.ph', ...o});
  const DEC10 = '2026-12-10T03:00:00Z';
  it('set 2, no contacts: contacted, no date, 2 attempts, no stop (P1)', () => {
    expect(contactStatus(M, [], [], {sets: [S(2, DEC10)]})).toMatchObject({state: 'contacted', lastAt: null, lastChannel: null, contacts: 2, attempts: 2, stop: false, lastReplyAt: null, streakAt: [], streakSetAt: DEC10});
  });
  it('set 0, no contacts: not contacted, 0 attempts', () => {
    expect(contactStatus(M, [], [], {sets: [S(0, DEC10)]})).toMatchObject({state: 'not_contacted', attempts: 0, stop: false});
  });
  it('a log 1 minute after the set, same day, adds 1; two logs add 2', () => {
    expect(contactStatus(M, [at('2026-12-10T03:01:00Z')], [], {sets: [S(2, DEC10)]})).toMatchObject({state: 'contacted', attempts: 3, stop: true});
    expect(contactStatus(M, [at('2026-12-11T02:00:00Z'), at('2026-12-10T05:00:00Z')], [], {sets: [S(2, DEC10)]})).toMatchObject({attempts: 4, stop: true});
  });
  it('a backdated log before the set (same day) is not added', () => {
    expect(contactStatus(M, [at('2026-12-10T01:00:00Z')], [], {sets: [S(2, DEC10)]})).toMatchObject({state: 'contacted', attempts: 2, stop: false});
  });
  it('set 3: stop at once', () => {
    expect(contactStatus(M, [], [], {sets: [S(3, DEC10)]})).toMatchObject({attempts: 3, stop: true});
  });
  it('the newest set wins', () => {
    expect(contactStatus(M, [], [], {sets: [S(2, '2026-12-06T03:00:00Z'), S(1, '2026-12-05T03:00:00Z')]}).attempts).toBe(2);
    expect(contactStatus(M, [], [], {sets: [S(1, '2026-12-05T03:00:00Z'), S(2, '2026-12-06T03:00:00Z')]}).attempts).toBe(2);
  });
  it('a Customer-tagged lead with a hand-set of 3 and no other logs never shows Stop', () => {
    expect(contactStatus(M, [at('2026-12-11T02:00:00Z', {outcome: 'customer'})], [], {sets: [S(3, DEC10)]})).toMatchObject({customer: true, attempts: 3, stop: false});
    expect(contactStatus(M, [], [], {sets: [S(3, DEC10)]})).toMatchObject({customer: false, stop: true});
  });
  it('a reply after the set resets the count: the set no longer applies', () => {
    const log = [at('2026-12-13T02:00:00Z'), at('2026-12-12T02:00:00Z', {outcome: 'replied', replied: true})];
    expect(contactStatus(M, log, [], {sets: [S(2, DEC10)]})).toMatchObject({state: 'replied', attempts: 1});
  });
  it('a set after a reply is not the streak; the reply time is kept', () => {
    const log = [at('2026-12-13T02:00:00Z'), at('2026-12-10T02:00:00Z', {outcome: 'replied', replied: true})];
    const s = contactStatus(M, log, [], {sets: [S(2, '2026-12-12T03:00:00Z')]});
    // RET-28: with a logged reply the set no longer seeds the streak (only the logs after the reply count).
    expect(s).toMatchObject({state: 'replied', attempts: 1, stop: false, lastReplyAt: '2026-12-10T02:00:00Z', streakSetAt: null});
  });
  it('a set on a customer lead: the set is the count, no stop', () => {
    expect(contactStatus(M, [at('2026-12-11T02:00:00Z', {outcome: 'customer'})], [], {sets: [S(2, DEC10)]})).toMatchObject({state: 'contacted', customer: true, attempts: 2, contacts: 2, stop: false});
  });
  it('a mobile-only set matches a mobile-only lead, not a person with an email on that mobile', () => {
    const set = S(2, DEC10, {email: null, mobile: '9171488749'});
    expect(contactStatus(P({mobile: '0917 148 8749'}), [], [], {sets: [set]})).toMatchObject({state: 'contacted', attempts: 2});
    expect(contactStatus(P({email: 'a@x.com', mobile: '09171488749'}), [], [], {sets: [set]})).toMatchObject({state: 'not_contacted', attempts: 0});
  });
  it('contactsOf and lastAt never include a set', () => {
    const log = [at('2026-12-08T02:00:00Z')];
    const read = {sets: [S(2, DEC10)]};
    expect(contactsOf(M, log, [], read)).toEqual(log);
    expect(contactStatus(M, log, [], read)).toMatchObject({lastAt: '2026-12-08T02:00:00Z', attempts: 2});
  });
});

// RET-28 / RET-29: Times contacted (running total), the Stop streak, and the Customer tag.
describe('Times contacted, streak and Customer tag (RET-28, RET-29)', () => {
  const M = P({email: 'mia@example.com'});
  const at = (contactedAt: string, o: Partial<CustomerContact> = {}) => C({email: 'mia@example.com', contactedAt, ...o});
  const REPLY = {outcome: 'replied', replied: true} as const;
  const SET = (attempts: number, when: string): AttemptSet => ({id: 's', email: 'mia@example.com', instagram: null, mobile: null, attempts, at: when, createdBy: 'ana@zoomy.ph'});

  it('a reply does not reset contacts, but resets the streak', () => {
    const log = [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-03T02:00:00Z', REPLY), at('2026-12-04T02:00:00Z')];
    expect(contactStatus(M, log, [])).toMatchObject({contacts: 4, attempts: 1, streakAt: ['2026-12-04T02:00:00Z']});
  });
  it('a Customer mark is not a contact and does not set the state', () => {
    const s = contactStatus(M, [at('2026-12-01T02:00:00Z'), at('2026-12-05T02:00:00Z', {outcome: 'customer'})], []);
    expect(s).toMatchObject({state: 'contacted', contacts: 1, customer: true, customerAt: '2026-12-05T02:00:00Z', lastAt: '2026-12-01T02:00:00Z'});
  });
  it('customerAt is the newest Customer log', () => {
    const log = [at('2026-12-05T02:00:00Z', {outcome: 'customer'}), at('2026-12-09T02:00:00Z', {outcome: 'customer'})];
    expect(contactStatus(M, log, []).customerAt).toBe('2026-12-09T02:00:00Z');
  });
  it('a lead with only a Customer mark is not contacted, with 0 contacts', () => {
    expect(contactStatus(M, [at('2026-12-05T02:00:00Z', {outcome: 'customer'})], [])).toMatchObject({state: 'not_contacted', contacts: 0, attempts: 0, customer: true, lastAt: null});
  });
  it('no logs and no set: not contacted, 0 contacts, no Customer tag', () => {
    expect(contactStatus(M, [], [])).toMatchObject({state: 'not_contacted', contacts: 0, customer: false, customerAt: null, streakAt: [], streakSetAt: null});
  });
  it('unknown has contacts null', () => {
    expect(contactStatus(M, null, [])).toMatchObject({state: 'unknown', contacts: null});
  });
  it('a hand-set is the total at its time, plus the logs after it (earlier logs are not added)', () => {
    const log = [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-12T02:00:00Z')];
    const s = contactStatus(M, log, [], {sets: [SET(5, '2026-12-10T00:00:00Z')]});
    expect(s).toMatchObject({contacts: 6, attempts: 6, streakAt: ['2026-12-12T02:00:00Z'], streakSetAt: '2026-12-10T00:00:00Z'});
  });
  it('a reply after the set: the streak starts at the reply, the total keeps the set', () => {
    const log = [at('2026-12-11T02:00:00Z', REPLY), at('2026-12-12T02:00:00Z')];
    const s = contactStatus(M, log, [], {sets: [SET(5, '2026-12-10T00:00:00Z')]});
    expect(s).toMatchObject({contacts: 7, attempts: 1, streakSetAt: null});
  });
  it('Wrong IG and Private IG keep their count', () => {
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z', {outcome: 'invalid_handle'})], [])).toMatchObject({state: 'invalid_handle', contacts: 2});
    expect(contactStatus(M, [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z', {outcome: 'private_account'})], [])).toMatchObject({state: 'private_account', contacts: 2});
  });
  it('stop is false for a Customer even at 3+ in a row; true without the tag', () => {
    const three = [at('2026-12-01T02:00:00Z'), at('2026-12-02T02:00:00Z'), at('2026-12-03T02:00:00Z')];
    expect(contactStatus(M, three, [])).toMatchObject({attempts: 3, stop: true});
    expect(contactStatus(M, [...three, at('2026-12-04T02:00:00Z', {outcome: 'customer'})], [])).toMatchObject({attempts: 3, stop: false});
  });
  it('streakAt lists the streak contacts oldest first, ignoring replies and unparseable times', () => {
    const log = [at('2026-12-15T02:00:00Z'), at('nope'), at('2026-12-11T02:00:00Z'), at('2026-12-09T02:00:00Z', REPLY), at('2026-12-13T02:00:00Z', {outcome: 'liked'})];
    const s = contactStatus(M, log, []);
    expect(s.streakAt).toEqual(['2026-12-11T02:00:00Z', '2026-12-13T02:00:00Z', '2026-12-15T02:00:00Z']);
    expect(s.contacts).toBe(5 - 1);
  });
  it('a hand-set of 0 with no logs stays not contacted, contacts 0; a set above 0 reads contacted with that total', () => {
    expect(contactStatus(M, [], [], {sets: [SET(0, '2026-12-10T00:00:00Z')]})).toMatchObject({state: 'not_contacted', contacts: 0});
    expect(contactStatus(M, [], [], {sets: [SET(4, '2026-12-10T00:00:00Z')]})).toMatchObject({state: 'contacted', contacts: 4, streakSetAt: '2026-12-10T00:00:00Z'});
  });

  it('a set after a logged reply is the total only: the streak counts the logs after the reply, no Stop from the set', () => {
    const s = contactStatus(M, [at('2026-12-01T02:00:00Z', REPLY), at('2026-12-02T02:00:00Z')], [], {sets: [SET(7, '2026-12-05T00:00:00Z')]});
    expect(s).toMatchObject({contacts: 7, attempts: 1, stop: false, streakAt: ['2026-12-02T02:00:00Z'], streakSetAt: null});
  });
  it('a set with no reply ever seeds the streak (and Stop)', () => {
    const s = contactStatus(M, [at('2026-12-06T02:00:00Z')], [], {sets: [SET(2, '2026-12-05T00:00:00Z')]});
    expect(s).toMatchObject({contacts: 3, attempts: 3, stop: true, streakAt: ['2026-12-06T02:00:00Z'], streakSetAt: '2026-12-05T00:00:00Z'});
  });
  it('a reply after the set resets the streak and drops the set from it', () => {
    const s = contactStatus(M, [at('2026-12-06T02:00:00Z', REPLY)], [], {sets: [SET(5, '2026-12-05T00:00:00Z')]});
    expect(s).toMatchObject({contacts: 6, attempts: 0, stop: false, streakAt: [], streakSetAt: null});
  });
});
