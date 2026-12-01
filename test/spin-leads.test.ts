import {describe, expect, it} from 'vitest';
import {leadsInDays, prizeTally, type SpinLead} from '../src/spin-leads-types';
import {parsePhTimestamp, parseSpinLeadsCsv} from '../scripts/import-spin-leads.mjs';
import {manilaDayKey} from '../src/pos-sales-compute';

const CSV = `Email,Mobile number,Prize,Event,Collected at (PH time),Consent given at (PH time)
a@x.com,,Zoomy! Bandana,modern-market-sept2026,"Sep 20, 2026, 9:32 PM","Sep 20, 2026, 9:32 PM"
b@x.com,'+639392298037,35% Off,modern-market-sept2026,"Sep 18, 2026, 8:57 AM","Sep 18, 2026, 8:57 AM"
c@x.com,09260385539,35% Off,,"Sep 19, 2026, 1:05 PM",
,09260385539,Poop Bag,modern-market-sept2026,"Sep 19, 2026, 1:05 PM",
d@x.com,09260385539,Poop Bag,modern-market-sept2026,,
`;

/** The import script's rows, shaped the way the app reads them back out of the table. */
function asLeads(): SpinLead[] {
  return parseSpinLeadsCsv(CSV).map((r) => ({
    email: r.email,
    instagram: r.instagram,
    pet: r.pet,
    name: r.name,
    picky: r.picky,
    mobile: r.mobile,
    prize: r.prize,
    campaign: r.campaign,
    collectedAt: r.collected_at,
  }));
}

describe('spin-the-wheel CSV import', () => {
  it('reads PH stamps as +08:00, not server-local', () => {
    expect(parsePhTimestamp('Sep 20, 2026, 9:32 PM')).toBe('2026-09-20T21:32:00+08:00');
    expect(parsePhTimestamp('Sep 20, 2026, 12:05 AM')).toBe('2026-09-20T00:05:00+08:00');
    // A late-evening lead still belongs to its Manila day, not the UTC one.
    expect(manilaDayKey(parsePhTimestamp('Sep 20, 2026, 11:40 PM') as string)).toBe('2026-09-20');
    expect(parsePhTimestamp('nope')).toBeNull();
  });

  it('builds table rows, strips the sheet apostrophe, drops unusable ones', () => {
    const rows = parseSpinLeadsCsv(CSV);
    // The row with no email and the one with no collection stamp are dropped.
    expect(rows.map((r) => r.email)).toEqual(['a@x.com', 'b@x.com', 'c@x.com']);
    expect(rows[1].mobile).toBe('+639392298037');
    expect(rows[0].mobile).toBeNull();
    expect(rows[2].campaign).toBeNull();
    expect(rows[2].consent_at).toBeNull();
    expect(rows[0].consent_at).toBe('2026-09-20T21:32:00+08:00');
  });
});

// Sep 27 onwards: Contact is an email or an @handle, plus a Pet column, and the
// columns are matched by header so the new order can't shift data around.
const CSV_V2 = `Contact,Pet,Mobile number,Prize,Event,Collected at (PH time),Consent given at (PH time)
'@KylRvr,Mimi / Puspin,,Poop Bag,modern-market-sept2026,"Sep 27, 2026, 9:58 PM","Sep 27, 2026, 9:58 PM"
e@x.com,"Natto / Shih Tzu, Pomeranian",'+639179947218,35% Off,modern-market-sept2026,"Sep 27, 2026, 2:28 PM",
not-a-contact,Rex / Aspin,,Poop Bag,modern-market-sept2026,"Sep 27, 2026, 1:00 PM",
`;

describe('spin-the-wheel CSV import, v2 layout', () => {
  it('splits handles from emails and keeps the pet', () => {
    const rows = parseSpinLeadsCsv(CSV_V2);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({email: null, instagram: 'kylrvr', pet: 'Mimi / Puspin', mobile: null, prize: 'Poop Bag'});
    expect(rows[1]).toMatchObject({email: 'e@x.com', instagram: null, pet: 'Natto / Shih Tzu, Pomeranian', mobile: '+639179947218', consent_at: null});
  });

  it('still reads the old layout with no pet or handle', () => {
    expect(parseSpinLeadsCsv(CSV).every((r) => r.instagram === null && r.pet === null)).toBe(true);
  });
});

describe('event card lead helpers', () => {
  it('scopes to event days and tallies prizes', () => {
    const leads = asLeads();
    expect(leadsInDays(leads, ['2026-09-18', '2026-09-19'], manilaDayKey).map((l) => l.email)).toEqual(['b@x.com', 'c@x.com']);
    expect(leadsInDays(leads, [], manilaDayKey)).toEqual([]);
    expect(prizeTally(leads)).toEqual([{prize: '35% Off', count: 2}, {prize: 'Zoomy! Bandana', count: 1}]);
  });
  // RET-19 fix wave M1: a lead added by hand (campaign 'added-by-hand') is not a booth lead of an event running that day.
  it('leaves hand-added leads out of an event, unless an event was picked for them', () => {
    const [a, b] = asLeads();
    const day = manilaDayKey(a.collectedAt);
    const byHand = {...b, collectedAt: a.collectedAt, campaign: 'added-by-hand', addedBy: 'me@x.com'};
    const picked = {...b, collectedAt: a.collectedAt, campaign: 'some-event', addedBy: 'me@x.com'};
    expect(leadsInDays([a, byHand, picked], [day], manilaDayKey)).toEqual([a, picked]);
  });
});

// Oct 2026 onwards: a Name column, and no Picky eater column.
describe('spin-the-wheel CSV import, name layout', () => {
  it('reads the full name', () => {
    const rows = parseSpinLeadsCsv(`Contact,Pet,Name,Mobile number,Prize,Event,Collected at (PH time),Consent given at (PH time)
'@zo3_.png,"Akira, Zelda, Mochi / Cats",Zoe Taylor Go,,₱300 Off,oct-market,"Oct 22, 2026, 8:12 PM","Oct 22, 2026, 8:12 PM"
`);
    expect(rows[0]).toMatchObject({instagram: 'zo3_.png', name: 'Zoe Taylor Go', picky: null, pet: 'Akira, Zelda, Mochi / Cats'});
  });
});

// RET-19 Task 2
import {leadHandle, leadPerson} from '../src/spin-leads-types';
describe('lead fixed handle', () => {
  const base: SpinLead = {email: null, instagram: 'karlasy', name: null, pet: null, picky: null, mobile: null, prize: 'None', campaign: null, collectedAt: '2026-11-01T00:00:00Z'};
  const fixed = {...base, instagramFixed: 'karla.sy', fixedBy: 'a@z.ph', fixedAt: '2026-11-02T00:00:00Z', addedBy: null};
  it('handle in use is the fix, else the original', () => {
    expect(leadHandle(fixed)).toBe('karla.sy');
    expect(leadHandle(base)).toBe('karlasy');
    expect(leadHandle({...base, instagram: null})).toBeNull();
  });
  it('person carries the fix as instagram and the original as instagramAlts', () => {
    expect(leadPerson(fixed)).toMatchObject({instagram: 'karla.sy', instagramAlts: ['karlasy']});
  });
  it('legacy rows (no new keys) and a fix equal to the original behave as before', () => {
    expect(leadPerson(base)).toEqual({email: null, instagram: 'karlasy', mobile: null, instagramAlts: []});
    expect(leadPerson({...fixed, instagramFixed: 'karlasy'})).toMatchObject({instagram: 'karlasy', instagramAlts: []});
  });
});
