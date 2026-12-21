// RET-17 Task 4 (plan knowledge/tasks/2026-11-25-ret17-implementation-plan.md): the Event leads page is status first. Counts per
// status, the Status filter, and "logging moves a lead out of Not contacted". Unknown is never counted as "Not contacted"
// (Review Focus 5): a lead with no email, Instagram or mobile, or one whose log cannot be read, is 'unknown'.
import {describe, expect, it} from 'vitest';
import type {CustomerContact} from '../src/customer-contacts';
import type {CustomerLink} from '../src/customer-links';
import type {ContactStatus} from '../src/person-identity';
import {attemptsCell, attemptsLabel, igMarkShown, igMarkTarget, attemptsSoFar, contactStatusLabel, filterByStatus, leadsCsv, leadStatusCounts, leadStatuses, type SpinLead} from '../src/spin-leads-types';
import {leadKey} from '../src/lead-order-match';

const lead = (o: Partial<SpinLead>): SpinLead => ({
  email: null, instagram: null, name: null, pet: null, picky: null, mobile: null, prize: 'Free treat', campaign: 'modern-market-nov2026',
  collectedAt: '2026-11-15T03:00:00Z', ...o,
});
let n = 0;
const contact = (o: Partial<CustomerContact>): CustomerContact => ({
  id: `c${++n}`, email: null, instagram: null, mobile: null, channel: 'instagram', note: null, replied: false, outcome: null,
  contactedAt: '2026-11-20T02:00:00Z', createdBy: 'ana@zoomy.ph', ...o,
});

const IG_ONLY = lead({instagram: 'Karla.Sy', collectedAt: '2026-11-15T03:01:00Z'});
const EMAIL_ONLY = lead({email: 'mia@example.com', collectedAt: '2026-11-15T03:02:00Z'});
const MOBILE_ONLY = lead({mobile: '0917 148 8749', collectedAt: '2026-11-15T03:03:00Z'});
const REPLIED = lead({email: 'jo@example.com', instagram: 'jo.pets', collectedAt: '2026-11-15T03:04:00Z'});
const NOT_YET = lead({instagram: 'bea.cat', collectedAt: '2026-11-15T03:05:00Z'});
const NO_KEYS = lead({name: 'Walk-in', collectedAt: '2026-11-15T03:06:00Z'});
const LEADS = [IG_ONLY, EMAIL_ONLY, MOBILE_ONLY, REPLIED, NOT_YET, NO_KEYS];

const LOG = [
  contact({instagram: 'karla.sy', channel: 'instagram'}), // IG-only lead typed "Karla.Sy", logged as "karla.sy" (Review Focus 1)
  contact({email: 'jo@example.com', channel: 'email'}),
  contact({instagram: 'jo.pets', replied: true, contactedAt: '2026-11-21T02:00:00Z'}),
];
const LINKS: CustomerLink[] = [];
const S = (o: Partial<ContactStatus>): ContactStatus => ({state: 'contacted', lastAt: null, lastChannel: null, contacts: 0, attempts: 0, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null, ...o});

describe('leadStatusCounts', () => {
  it('counts each lead once by its status; a lead with no keys is unknown, never not contacted', () => {
    expect(leadStatusCounts(LEADS, LOG, LINKS)).toEqual({not_contacted: 3, contacted: 1, customer: 0, replied: 1, liked: 0, private_account: 0, invalid_handle: 0, unknown: 1, stop: 0});
  });
  it('an unreadable log makes every lead unknown (never "not contacted")', () => {
    expect(leadStatusCounts(LEADS, null, LINKS)).toEqual({not_contacted: 0, contacted: 0, customer: 0, replied: 0, liked: 0, private_account: 0, invalid_handle: 0, unknown: 6, stop: 0});
  });
  it('on the legacy log (no Instagram / mobile columns) only leads with an email have a known status', () => {
    expect(leadStatusCounts(LEADS, LOG.filter((c) => c.email), LINKS, {legacy: true})).toEqual({not_contacted: 1, contacted: 1, customer: 0, replied: 0, liked: 0, private_account: 0, invalid_handle: 0, unknown: 4, stop: 0});
  });
});

describe('filterByStatus', () => {
  it("'not_contacted' excludes unknown and no-key leads", () => {
    expect(filterByStatus(LEADS, 'not_contacted', LOG, LINKS)).toEqual([EMAIL_ONLY, MOBILE_ONLY, NOT_YET]);
    expect(filterByStatus(LEADS, 'not_contacted', null, LINKS)).toEqual([]);
  });
  it("'all' keeps every lead; 'replied' and 'unknown' pick theirs", () => {
    expect(filterByStatus(LEADS, 'all', LOG, LINKS)).toEqual(LEADS);
    expect(filterByStatus(LEADS, 'replied', LOG, LINKS)).toEqual([REPLIED]);
    expect(filterByStatus(LEADS, 'unknown', LOG, LINKS)).toEqual([NO_KEYS]);
  });
  it('logging a contact moves the lead out of not contacted', () => {
    const after = [contact({mobile: '9171488749', channel: 'sms'}), ...LOG];
    expect(filterByStatus(LEADS, 'not_contacted', after, LINKS)).toEqual([EMAIL_ONLY, NOT_YET]);
    expect(leadStatusCounts(LEADS, after, LINKS).contacted).toBe(2);
  });
});

describe('leadStatuses', () => {
  it('keys each status by leadKey, with the last contact day', () => {
    const s = leadStatuses(LEADS, LOG, LINKS);
    expect(s[leadKey(REPLIED)]).toMatchObject({state: 'replied', lastAt: '2026-11-21T02:00:00Z', lastChannel: 'instagram', contacts: 2, attempts: 0, stop: false, lastReplyAt: '2026-11-21T02:00:00Z', customer: false});
    expect(s[leadKey(NO_KEYS)].state).toBe('unknown');
  });
});

describe('contactStatusLabel', () => {
  it('reads "Not contacted", "Contacted · <PH day>", "Replied · <PH day>", "Unknown"', () => {
    expect(contactStatusLabel(S({state: 'not_contacted', lastAt: null, lastChannel: null}))).toBe('Not contacted');
    // 2026-11-20T17:00Z is already Nov 21 in Manila.
    expect(contactStatusLabel(S({state: 'contacted', lastAt: '2026-11-20T17:00:00Z', lastChannel: 'sms'}))).toBe('Contacted · Nov 21');
    expect(contactStatusLabel(S({state: 'replied', lastAt: '2026-11-21T02:00:00Z', lastChannel: 'instagram'}))).toBe('Replied · Nov 21');
    expect(contactStatusLabel(S({state: 'contacted', lastAt: null, lastChannel: null}))).toBe('Contacted');
    expect(contactStatusLabel(S({state: 'unknown', lastAt: null, lastChannel: null}))).toBe('Unknown');
    expect(contactStatusLabel(S({state: 'liked', lastAt: '2026-11-21T02:00:00Z', lastChannel: 'instagram'}))).toBe('Liked · Nov 21');
    expect(contactStatusLabel(S({state: 'invalid_handle', lastAt: '2026-11-21T02:00:00Z', lastChannel: 'instagram'}))).toBe('Wrong IG · Nov 21');
    expect(contactStatusLabel(S({state: 'liked', lastAt: null, lastChannel: null}))).toBe('Liked');
  });
});

describe('leadsCsv', () => {
  it('has status, last contacted and replied first; unknown says Unknown, never No', () => {
    const s = leadStatuses(LEADS, LOG, LINKS);
    const rows = leadsCsv(LEADS, s, {}, '2026-11-25T03:00:00Z');
    expect(rows[1].slice(0, 3)).toEqual(['Status', 'Last contacted', 'Replied']);
    const byIg = (h: string) => rows.find((r) => r.includes(h))!;
    expect(byIg('@jo.pets').slice(0, 3)).toEqual(['Replied', 'Nov 21, 2026', 'Yes']);
    expect(byIg('@bea.cat').slice(0, 3)).toEqual(['Not contacted', 'Never', 'No']);
    expect(rows.find((r) => r.includes('Walk-in'))!.slice(0, 3)).toEqual(['Unknown', 'Unknown', 'Unknown']);
  });

  it('writes Liked and Wrong IG as their own status, not Contacted', () => {
    const l = LEADS[0];
    const st = (state: 'liked' | 'invalid_handle') => ({[leadKey(l)]: S({state, lastAt: '2026-11-21T02:00:00Z', lastChannel: 'instagram'})});
    expect(leadsCsv([l], st('liked'), {}, '2026-11-25T03:00:00Z')[2].slice(0, 3)).toEqual(['Liked', 'Nov 21, 2026', 'No']);
    expect(leadsCsv([l], st('invalid_handle'), {}, '2026-11-25T03:00:00Z')[2].slice(0, 3)).toEqual(['Wrong IG', 'Nov 21, 2026', 'No']);
  });
  it('the Attempts cell is empty for Wrong IG, Private IG and unknown, a number otherwise', () => {
    const l = LEADS[0];
    const cell = (state: ContactStatus['state']) => leadsCsv([l], {[leadKey(l)]: S({state, attempts: state === 'unknown' ? null : 3, lastAt: '2026-11-21T02:00:00Z', lastChannel: 'instagram'})}, {}, '2026-11-25T03:00:00Z')[2][3];
    expect(['invalid_handle', 'private_account', 'unknown'].map((s) => cell(s as ContactStatus['state']))).toEqual(['', '', '']);
    expect(cell('contacted')).toBe('3');
  });
});

// RET-21/RET-22 Task 2: Private IG status, attempts and Stop on the leads list.
describe('Private IG and attempts (RET-21/RET-22)', () => {
  const day = (d: number) => `2026-12-0${d}T02:00:00Z`;
  const STOPPED = lead({instagram: 'stop.me', collectedAt: '2026-11-15T03:07:00Z'});
  const PRIVATE = lead({instagram: 'locked.cat', collectedAt: '2026-11-15T03:08:00Z'});
  const TWICE = lead({instagram: 'two.days', collectedAt: '2026-11-15T03:09:00Z'});
  const ls = [STOPPED, PRIVATE, TWICE];
  const log = [
    ...[1, 2, 3].map((d) => contact({instagram: 'stop.me', contactedAt: day(d)})),
    ...[1, 2, 3].map((d) => contact({instagram: 'locked.cat', contactedAt: day(d)})),
    contact({instagram: 'locked.cat', outcome: 'private_account', contactedAt: day(4)}),
    ...[1, 2].map((d) => contact({instagram: 'two.days', contactedAt: day(d)})),
  ];
  it("filterByStatus 'stop' keeps only stopped leads", () => {
    expect(filterByStatus(ls, 'stop', log, LINKS)).toEqual([STOPPED]);
    expect(filterByStatus(ls, 'private_account', log, LINKS)).toEqual([PRIVATE]);
  });
  it('counts include private_account and stop', () => {
    expect(leadStatusCounts(ls, log, LINKS)).toMatchObject({contacted: 2, private_account: 1, stop: 1});
  });
  it('the chip reads "Private IG · Dec 9"', () => {
    expect(contactStatusLabel(S({state: 'private_account', lastAt: '2026-12-09T02:00:00Z', lastChannel: 'instagram'}))).toBe('Private IG · Dec 9');
  });
  it('attemptsLabel: "1 attempt", "3 attempts", "2 attempts since reply", null for unknown / Wrong IG / Private IG', () => {
    expect(attemptsLabel(S({attempts: 1}))).toBe('1 attempt');
    expect(attemptsLabel(S({attempts: 3, stop: true}))).toBe('3 attempts');
    expect(attemptsLabel(S({state: 'replied', attempts: 2, lastReplyAt: day(1)}))).toBe('2 attempts since reply');
    expect(attemptsLabel(S({state: 'unknown', attempts: null}))).toBeNull();
    expect(attemptsLabel(S({state: 'invalid_handle', attempts: 2}))).toBeNull();
    expect(attemptsLabel(S({state: 'private_account', attempts: 3}))).toBeNull();
  });
  it('attemptsCell: empty for Not contacted / Unknown, not counted for Wrong IG / Private IG, else attemptsLabel split', () => {
    expect(attemptsCell(S({state: 'not_contacted', attempts: 0}))).toEqual({kind: 'empty'});
    expect(attemptsCell(S({state: 'unknown', attempts: null}))).toEqual({kind: 'empty'});
    expect(attemptsCell(S({state: 'invalid_handle', attempts: 2}))).toEqual({kind: 'not_counted'});
    expect(attemptsCell(S({state: 'private_account', attempts: 3}))).toEqual({kind: 'not_counted'});
    expect(attemptsCell(S({attempts: 1}))).toEqual({kind: 'count', count: '1 attempt', sinceReply: false, stop: false});
    expect(attemptsCell(S({attempts: 3, stop: true}))).toEqual({kind: 'count', count: '3 attempts', sinceReply: false, stop: true});
    const replied = S({state: 'replied', attempts: 2, lastReplyAt: day(1)});
    const c = attemptsCell(replied);
    expect(c).toEqual({kind: 'count', count: '2 attempts', sinceReply: true, stop: false});
    expect(c.kind === 'count' && `${c.count}${c.sinceReply ? ' since reply' : ''}`).toBe(attemptsLabel(replied));
  });
  it('attemptsSoFar: "Attempts so far" or "since their reply on Dec 1", null when attempts mean nothing', () => {
    expect(attemptsSoFar(S({attempts: 3, stop: true}))).toEqual({label: 'Attempts so far', n: 3, stop: true});
    expect(attemptsSoFar(S({state: 'not_contacted', attempts: 0}))).toEqual({label: 'Attempts so far', n: 0, stop: false});
    expect(attemptsSoFar(S({state: 'replied', attempts: 2, lastReplyAt: day(1)}))).toEqual({label: 'Attempts since their reply on Dec 1', n: 2, stop: false});
    expect(attemptsSoFar(S({state: 'unknown', attempts: null}))).toBeNull();
    expect(attemptsSoFar(S({state: 'invalid_handle', attempts: 2}))).toBeNull();
    expect(attemptsSoFar(S({state: 'private_account', attempts: 3}))).toBeNull();
  });
  it('the CSV has an Attempts column: the number, empty when unknown', () => {
    const rows = leadsCsv([STOPPED, NO_KEYS], leadStatuses([STOPPED, NO_KEYS], log, LINKS), {}, '2026-12-10T03:00:00Z');
    const col = rows[1].indexOf('Attempts');
    expect(col).toBeGreaterThan(-1);
    expect(rows[2][col]).toBe('3');
    expect(rows[3][col]).toBe('');
  });
});

// RET-24: the Customer status on the leads list.
describe('Customer (RET-24)', () => {
  const BOUGHT = lead({email: 'buyer@example.com', collectedAt: '2026-11-15T03:10:00Z'});
  const log = [
    contact({email: 'buyer@example.com', outcome: 'replied', replied: true, contactedAt: '2026-12-17T02:00:00Z'}),
    contact({email: 'buyer@example.com', channel: 'other', outcome: 'customer', contactedAt: '2026-12-18T02:00:00Z'}),
  ];
  const CUSTOMER = S({state: 'replied', customer: true, customerAt: '2026-12-18T02:00:00Z', lastAt: '2026-12-17T02:00:00Z', lastChannel: 'instagram', attempts: null, lastReplyAt: '2026-12-17T02:00:00Z'});
  it('is counted as customer (the tag) and under its state', () => {
    expect(leadStatusCounts([BOUGHT], log, LINKS)).toMatchObject({customer: 1, replied: 1});
  });
  it('the chip reads the state (the Customer tag is shown by Task 3)', () => {
    expect(contactStatusLabel(CUSTOMER)).toBe('Replied · Dec 17');
  });
  it('attempts are not counted', () => {
    expect(attemptsLabel(CUSTOMER)).toBeNull();
    expect(attemptsCell(CUSTOMER)).toEqual({kind: 'not_counted'});
  });
  it('the CSV: Status is the state for now, Attempts empty, Replied Yes when they replied before', () => {
    const rows = leadsCsv([BOUGHT], leadStatuses([BOUGHT], log, LINKS), {}, '2026-12-18T03:00:00Z');
    const head = rows[1];
    expect(rows[2][head.indexOf('Status')]).toBe('Replied');
    expect(rows[2][head.indexOf('Attempts')]).toBe('');
    expect(rows[2][head.indexOf('Replied')]).toBe('Yes');
  });
  it('the CSV Replied column reads the reply time, not the state', () => {
    const noReply = leadsCsv([BOUGHT], {[leadKey(BOUGHT)]: {...CUSTOMER, state: 'contacted' as const, lastReplyAt: null}}, {}, '2026-12-18T03:00:00Z');
    expect(noReply[2][noReply[1].indexOf('Replied')]).toBe('No');
  });
});

// RET-24 review: a Wrong IG / Private IG mark changes nothing visible on a lead a better result already outranks, so it is not offered.
describe('Wrong IG / Private IG marks on Customer leads (RET-24)', () => {
  it('the row buttons: Wrong IG hidden on Wrong IG, Private IG and Customer; Private hidden on Private IG and Customer', () => {
    expect((['not_contacted', 'contacted', 'liked', 'replied'] as const).every((s) => igMarkShown(s, 'invalid_handle') && igMarkShown(s, 'private_account'))).toBe(true);
    expect(igMarkShown('replied', 'invalid_handle', true)).toBe(false);
    expect(igMarkShown('replied', 'private_account', true)).toBe(false);
    expect(igMarkShown('private_account', 'invalid_handle')).toBe(false);
    expect(igMarkShown('invalid_handle', 'invalid_handle')).toBe(false);
    expect(igMarkShown('private_account', 'private_account')).toBe(false);
    expect(igMarkShown('invalid_handle', 'private_account')).toBe(true);
  });
  it('the bulk targets: customers are left out of both marks, Private IG leads out of Wrong IG', () => {
    expect(igMarkTarget('replied', 'invalid_handle', true)).toBe(false);
    expect(igMarkTarget('replied', 'private_account', true)).toBe(false);
    expect(igMarkTarget('private_account', 'invalid_handle')).toBe(false);
    expect(igMarkTarget('private_account', 'private_account')).toBe(true);
    expect(igMarkTarget('invalid_handle', 'invalid_handle')).toBe(true);
    expect(igMarkTarget('contacted', 'private_account')).toBe(true);
  });
});
