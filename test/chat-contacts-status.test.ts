import {describe, expect, it, vi} from 'vitest';
import {draftLeads} from '../src/chat/contacts/draft';
import {listEventLeads, readContactsInput, type LeadsSource} from '../src/chat/contacts/leads';
import {listPeople, findPeople, type PeopleSource} from '../src/chat/contacts/people';
import {factColumns, factCounts, factNotes, factRow, keepFacts, NO_FACT_FILTER, PAWSPORT_SLOW, pawsportWithin, personFacts, STATUS_RULE, type PeopleFacts} from '../src/chat/contacts/status';
import {crmCustomersResult, readCustomersInput, type CrmGet} from '../src/chat/crm/tools';
import type {CustomerContact} from '../src/customer-contacts';
import type {EnrichedCustomer} from '../src/crm-compute';
import type {PawsportHolder} from '../src/pawsport';
import type {SpinLead} from '../src/spin-leads-types';
import {fakeCrmClient} from './support/crm-fixtures';

// RET-18 P2: Ask Coop reads the team's contact status and PawSport. Synthetic people only.
const NOW = new Date('2026-10-07T04:00:00Z');
const web = (o: Partial<EnrichedCustomer>): EnrichedCustomer => ({shopifyCustomerId: 'w', email: null, firstName: null, lastName: null, phone: null, ordersCount: null, totalSpent: null, membershipTier: null, petName: null, petBirthday: null, emailMarketingState: null, createdAt: '2026-07-01T00:00:00Z', updatedAt: null, orderCount: 0, spent: 0, spendYtd: 0, firstOrderAt: null, lastOrderAt: null, firstOrderCode: null, codesUsed: null, ...o});
const lead = (o: Partial<SpinLead>): SpinLead => ({email: null, instagram: null, name: null, pet: null, picky: null, mobile: null, prize: 'Free treat', campaign: null, collectedAt: '2026-09-26T02:00:00Z', ...o});
const contact = (o: Partial<CustomerContact>): CustomerContact => ({id: Math.random().toString(36), email: null, instagram: null, mobile: null, channel: 'instagram', note: null, replied: false, outcome: null, contactedAt: '2026-10-01T02:00:00Z', createdBy: '', ...o});
const pet = (name: string, type: string): PawsportHolder['pet'] => ({name, type, breed: null, oneWord: null, birthday: null, furparent: null, instagram: null, photoUrl: null});
const holder = (o: Partial<PawsportHolder>): PawsportHolder => ({shopifyCustomerId: 'gid://shopify/Customer/1', email: null, phone: null, number: 'ZMY26-AAAA-0001', issuedAt: '2026-09-12T03:00:00Z', pet: pet('Mimi', 'cat'), route: 'qr', ...o});

const FACTS: PeopleFacts = {
  log: {rows: [contact({email: 'ana@example.com', replied: true, contactedAt: '2026-10-05T02:00:00Z'}), contact({instagram: 'bruno.dog', contactedAt: '2026-09-20T02:00:00Z'})], legacy: false},
  links: [],
  pawsport: {status: 'ok', holders: [holder({email: 'ana@example.com'}), holder({shopifyCustomerId: 'gid://shopify/Customer/2', phone: '9171112222', number: 'ZMY26-AAAA-0002', pet: pet('Bruno', 'dog')})], warnings: []},
};
const SRC: PeopleSource = {
  website: [web({shopifyCustomerId: 'a', email: 'ana@example.com', firstName: 'Ana', lastName: 'Cruz'}), web({shopifyCustomerId: 'c', email: 'cy@example.com', firstName: 'Cy', lastName: 'Lim'})],
  leads: [lead({instagram: 'bruno.dog', mobile: '09171112222'}), lead({email: 'dee@example.com'})],
  lazada: [],
  facts: FACTS,
};
const people = (input: Record<string, unknown>, src: PeopleSource = SRC) => {
  const req = readContactsInput({mode: 'people', ...input});
  if ('error' in req || req.mode !== 'people') throw new Error(JSON.stringify(req));
  const r = listPeople(req, src);
  if (!('table' in r)) throw new Error(r.error);
  return r;
};

describe('contacts mode people: status and PawSport filters', () => {
  it('reads each person\'s team status and PawSport, and filters on them', () => {
    const all = people({});
    expect(all.model.counts).toMatchObject({in_source: 4, status_replied: 1, status_contacted: 1, status_not_contacted: 2, pawsport_yes: 2, pawsport_no: 2});
    expect(people({contact_status: 'not_contacted'}).table.rows.map((r) => r.email ?? r.instagram).sort()).toEqual(['cy@example.com', 'dee@example.com']);
    // "Which booth leads also have a PawSport?": the lead matches the holder by mobile
    expect(people({source: 'booth', has_pawsport: 'yes'}).table.rows).toMatchObject([{instagram: '@bruno.dog', pawsport: 'yes', contact_status: 'contacted', pawsport_detail: expect.stringContaining('ZMY26-AAAA-0002')}]);
    // "PawSport holders not contacted yet": none here (both were contacted)
    expect(people({has_pawsport: 'yes', contact_status: 'not_contacted'}).table.rows).toEqual([]);
  });
  it('"who replied this week": a replied contact logged on or after the day', () => {
    expect(people({contact_status: 'replied', contacted_since: '2026-10-05'}).table.rows.map((r) => r.email)).toEqual(['ana@example.com']);
    expect(people({contact_status: 'replied', contacted_since: '2026-10-06'}).table.rows).toEqual([]);
    expect(people({contacted_since: '2026-09-20'}).table.rows).toHaveLength(2);
  });
  it('refuses a bad filter value', () => {
    expect(readContactsInput({mode: 'people', contact_status: 'never'})).toEqual({error: expect.stringMatching(/contact_status must be one of/)});
    expect(readContactsInput({mode: 'people', contacted_since: 'last week'})).toEqual({error: expect.stringMatching(/YYYY-MM-DD/)});
  });
  it('find rows carry the same columns', () => {
    const r = findPeople({mode: 'find', query: 'ana@example.com'}, SRC);
    expect('table' in r && r.table.rows[0]).toMatchObject({contact_status: 'replied', replied: 'yes', team_last_contacted: '2026-10-05', pawsport: 'yes'});
  });
});

describe('unknown is never "never"', () => {
  it('an unreadable log reads unknown for everyone, matches no "not contacted" filter, and says so', () => {
    const src = {...SRC, facts: {...FACTS, log: null}};
    const r = people({}, src);
    expect(r.model.counts).toMatchObject({status_unknown: 4, status_not_contacted: 0});
    expect(r.table.rows.every((x) => x.contact_status === 'unknown' && x.replied === null)).toBe(true);
    expect(people({contact_status: 'not_contacted'}, src).table.rows).toEqual([]);
    expect(r.model.notes.join(' ')).toMatch(/could not be read[^.]*unknown/);
  });
  it('the legacy log: a person without an email is unknown, one with an email is still read', () => {
    const src = {...SRC, facts: {...FACTS, log: {rows: [], legacy: true}}};
    const rows = people({source: 'booth'}, src).table.rows;
    expect(rows.find((x) => x.instagram === '@bruno.dog')?.contact_status).toBe('unknown');
    expect(rows.find((x) => x.email === 'dee@example.com')?.contact_status).toBe('not_contacted');
  });
  it('no seam at all: everything unknown, never not_contacted or no', () => {
    const f = personFacts(null)({emails: ['ana@example.com'], mobiles: [], instagram: null});
    expect(f).toMatchObject({state: 'unknown', pawsport: 'unknown'});
    expect(factNotes(null).join(' ')).toMatch(/unknown for everyone/);
  });
});

describe('PawSport unknown when Shopify is not read', () => {
  it('unavailable: pawsport unknown for all, "has none" matches nobody, and the note says so', () => {
    const src = {...SRC, facts: {...FACTS, pawsport: {status: 'unavailable' as const, holders: [], warnings: []}}};
    const r = people({}, src);
    expect(r.model.counts).toMatchObject({pawsport_unknown: 4, pawsport_no: 0});
    expect(people({has_pawsport: 'no'}, src).table.rows).toEqual([]);
    expect(r.model.notes.join(' ')).toMatch(/Shopify could not be read for PawSport/);
  });
  it('a cut-off list: matched holders are yes, everyone else unknown (never no)', () => {
    const src = {...SRC, facts: {...FACTS, pawsport: {...FACTS.pawsport, incomplete: true}}};
    expect(people({}, src).model.counts).toMatchObject({pawsport_yes: 2, pawsport_unknown: 2, pawsport_no: 0});
  });
});

describe('list_crm_customers: status, PawSport and the identity rule (D3)', () => {
  const get = (): CrmGet => (e) => fakeCrmClient().client.get(e);
  const crmFacts: PeopleFacts = {log: {rows: [contact({email: 'ana@example.com'})], legacy: false}, links: [], pawsport: {status: 'ok', holders: [holder({shopifyCustomerId: 'gid://shopify/Customer/c1', email: 'ana@example.com'})], warnings: []}};
  const run = (input: Record<string, unknown>, identity: boolean) => {
    const req = readCustomersInput({group_by: 'none', ...input});
    if ('error' in req) throw new Error(req.error);
    return crmCustomersResult(req, get(), NOW, undefined, undefined, {facts: async () => crmFacts, identity});
  };
  it('a non-allowlisted viewer gets the yes/no and the counts, never the passport number or pet', async () => {
    const r = await run({}, false);
    expect(r.columns.map((c) => c.key)).not.toContain('pawsport_detail');
    expect(JSON.stringify(r.rows)).not.toMatch(/ZMY26|Mimi/);
    expect(r.rows.find((x) => x.email === 'ana@example.com')).toMatchObject({pawsport: 'yes', contact_status: 'contacted'});
    expect(r.meta.checks.map((c) => c.text).join(' ')).toMatch(/Shopify has 1 PawSport holders in all/);
  });
  it('its status note explains the list\'s own times_contacted (emails + manual), not the team-log total', async () => {
    const text = (await run({}, false)).meta.checks.map((c) => c.text).join(' ');
    expect(text).toMatch(/times_contacted in this list = emails sent \+ manual contacts/);
    expect(text).not.toMatch(/never resets on a reply/);
  });
  it('an allowlisted viewer also gets the passport details', async () => {
    const r = await run({}, true);
    expect(r.rows.find((x) => x.email === 'ana@example.com')?.pawsport_detail).toMatch(/ZMY26-AAAA-0001 · Mimi \(cat\)/);
  });
  it('RET-20 AC 11: the pet card fields (photo, breed, one word, birthday, fur parent, Instagram) never reach the model', async () => {
    const card = {...pet('Mimi', 'cat'), breed: 'Persianbreedx', oneWord: 'Sassywordx', birthday: '2021-03-04', furparent: 'Furparentx', instagram: 'mimi.igx', photoUrl: 'https://cdn.shopify.com/s/files/mimi-photox.jpg'};
    const facts: PeopleFacts = {...crmFacts, pawsport: {status: 'ok', holders: [holder({shopifyCustomerId: 'gid://shopify/Customer/c1', email: 'ana@example.com', pet: card})], warnings: []}};
    const leak = /cdn\.shopify|photox|Persianbreedx|Sassywordx|2021-03-04|Furparentx|mimi\.igx/;
    for (const identity of [false, true]) {
      const req = readCustomersInput({group_by: 'none'});
      if ('error' in req) throw new Error(req.error);
      const r = await crmCustomersResult(req, get(), NOW, undefined, undefined, {facts: async () => facts, identity});
      expect(JSON.stringify(r)).not.toMatch(leak);
      if (identity) expect(r.rows.find((x) => x.email === 'ana@example.com')?.pawsport_detail).toMatch(/Mimi \(cat\)/);
    }
    // the same holder through the people mode (booth leads + website)
    const src = {...SRC, facts: {...FACTS, pawsport: {status: 'ok' as const, holders: [holder({email: 'ana@example.com', pet: card})], warnings: []}}};
    expect(JSON.stringify(people({}, src))).not.toMatch(leak);
  });
  it('filters: PawSport holders not contacted yet, and holders', async () => {
    expect((await run({has_pawsport: 'yes', contact_status: 'not_contacted'}, false)).rows).toEqual([]);
    expect((await run({has_pawsport: 'no', contact_status: 'not_contacted'}, false)).rows.map((x) => x.email).sort()).toEqual(['ben@example.com', 'cy@example.com']);
  });
  it('the facts read failing reads unknown, never not_contacted', async () => {
    const req = readCustomersInput({group_by: 'none', contact_status: 'not_contacted'});
    if ('error' in req) throw new Error(req.error);
    const r = await crmCustomersResult(req, get(), NOW, undefined, undefined, {facts: async () => { throw new Error('down'); }});
    expect(r.rows).toEqual([]);
  });
});

// ---------- review fixes (2026-11-26) ----------

const EVENT_SRC: LeadsSource = {
  events: [{event_id: 'e1', name: 'Circuit Makati', starts_on: '2026-09-26', ends_on: '2026-09-26'}],
  leads: [lead({email: 'ana@example.com', pet: 'Ana pet'}), lead({email: 'dee@example.com', pet: 'Dee pet'}), lead({email: 'eve@example.com', pet: 'Eve pet'})],
  facts: {...FACTS, log: {rows: [contact({email: 'ana@example.com'})], legacy: false}},
};
const contactsReq = (input: Record<string, unknown>) => {
  const r = readContactsInput({event: 'Circuit Makati', ...input});
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('review 1: a draft follows the filtered list it comes after', () => {
  it('list_leads not_contacted numbers Dee 1 and Eve 2; per_lead row 1 goes to Dee, not Ana', () => {
    const list = listEventLeads(contactsReq({mode: 'list_leads', contact_status: 'not_contacted'}) as never, EVENT_SRC);
    if (!('table' in list)) throw new Error('no table');
    expect(list.table.rows.map((r) => [r.n, r.email])).toEqual([[1, 'dee@example.com'], [2, 'eve@example.com']]);
    const d = draftLeads(contactsReq({mode: 'draft', channel: 'email', contact_status: 'not_contacted', per_lead: [{n: 1, text: 'Hi Dee'}]}) as never, EVENT_SRC);
    expect('table' in d && d.table.rows).toEqual([{n: 1, to: 'dee@example.com', message: 'Hi Dee'}]);
    expect(draftLeads(contactsReq({mode: 'draft', channel: 'email', contact_status: 'not_contacted', per_lead: [{n: 3, text: 'x'}]}) as never, EVENT_SRC)).toEqual({error: expect.stringMatching(/Row 3 is not in the list: it has 2 rows/)});
  });
  it('a template draft goes only to the filtered leads', () => {
    const d = draftLeads(contactsReq({mode: 'draft', channel: 'email', contact_status: 'not_contacted', template: 'Hi {{pet}}'}) as never, EVENT_SRC);
    expect('table' in d && d.table.rows.map((r) => r.to)).toEqual(['dee@example.com', 'eve@example.com']);
    expect('model' in d && d.model.notes.join(' ')).toMatch(/Only the 2 of 3 leads that match the filter \(not contacted\)/);
  });
});

describe('review 2: unread Same person links never make "not contacted"', () => {
  it('not_contacted becomes unknown, contacted and replied stay, and a note says why', () => {
    const r = people({}, {...SRC, facts: {...FACTS, links: null}});
    expect(r.model.counts).toMatchObject({status_not_contacted: 0, status_unknown: 2, status_contacted: 1, status_replied: 1});
    expect(r.model.notes.join(' ')).toMatch(/Same person links could not be read/);
  });
});

describe('review 3: PawSport has its own time budget, and starts beside the CRM reads', () => {
  it('a read past the budget is unavailable with the slow note; a fast one passes through', async () => {
    vi.useFakeTimers();
    try {
      const slow = pawsportWithin(new Promise(() => {}), 12_000);
      await vi.advanceTimersByTimeAsync(12_000);
      await expect(slow).resolves.toEqual({status: 'unavailable', holders: [], warnings: [PAWSPORT_SLOW]});
    } finally {
      vi.useRealTimers();
    }
    await expect(pawsportWithin(Promise.resolve(FACTS.pawsport))).resolves.toBe(FACTS.pawsport);
    expect(factNotes({...FACTS, pawsport: {status: 'unavailable', holders: [], warnings: [PAWSPORT_SLOW]}}).join(' ')).toContain(PAWSPORT_SLOW);
  });
  it('list_crm_customers asks for the facts before the CRM answers', async () => {
    let factsAsked = false;
    let crmDoneFirst = false;
    const slowGet: CrmGet = async (e) => {
      await new Promise((r) => setTimeout(r, 20));
      if (!factsAsked) crmDoneFirst = true;
      return fakeCrmClient().client.get(e);
    };
    const req = readCustomersInput({group_by: 'none'});
    if ('error' in req) throw new Error(req.error);
    await crmCustomersResult(req, slowGet, NOW, undefined, undefined, {facts: async () => { factsAsked = true; return FACTS; }});
    expect(factsAsked).toBe(true);
    expect(crmDoneFirst).toBe(false);
  });
});

describe('review 4-6: contacted includes replied with a day; caveats on no match; date checks', () => {
  it('contacted + contacted_since includes those who replied, and the title says so', () => {
    const r = people({contact_status: 'contacted', contacted_since: '2026-09-01'});
    expect(r.table.rows.map((x) => x.contact_status).sort()).toEqual(['contacted', 'replied']);
    expect(r.table.title).toMatch(/contacted \(replied included\)/);
    expect(people({contact_status: 'contacted'}).table.rows.map((x) => x.contact_status)).toEqual(['contacted']);
  });
  it('a zero-match list names every unread source', () => {
    const src: LeadsSource = {...EVENT_SRC, facts: {log: null, links: [], pawsport: {status: 'unavailable', holders: [], warnings: []}}};
    const r = listEventLeads(contactsReq({mode: 'list_leads', has_pawsport: 'yes'}) as never, src);
    expect('error' in r && r.error).toMatch(/contact log could not be read[\s\S]*Shopify could not be read/);
  });
  it('refuses an impossible day and not_contacted / unknown with contacted_since', () => {
    expect(readContactsInput({mode: 'people', contacted_since: '2026-02-30'})).toEqual({error: expect.stringMatching(/real PH day/)});
    expect(readContactsInput({mode: 'people', contact_status: 'not_contacted', contacted_since: '2026-11-01'})).toEqual({error: expect.stringMatching(/cannot go with contact_status not_contacted/)});
    expect(readCustomersInput({contact_status: 'unknown', contacted_since: '2026-11-01'})).toEqual({error: expect.stringMatching(/cannot go with contact_status unknown/)});
  });
});

describe('RET-19: liked, wrong IG, fixed handles, hand-added leads', () => {
  const R19: LeadsSource = {
    events: EVENT_SRC.events,
    leads: [
      lead({email: 'li@example.com', instagram: 'li.cat'}),
      lead({instagram: 'oldhandle', instagramFixed: 'newhandle', leadId: 'l2'}),
      lead({instagram: 'wrongone', leadId: 'l3'}),
      lead({email: 'hand@example.com', prize: 'None', campaign: 'circuit-makati', addedBy: 'syl@example.com'}),
    ],
    facts: {
      ...FACTS,
      log: {
        rows: [
          contact({email: 'li@example.com', outcome: 'liked'}),
          contact({instagram: 'oldhandle', outcome: 'invalid_handle'}), // old handle, fixed since: ignored
          contact({instagram: 'newhandle', outcome: 'liked', contactedAt: '2026-10-02T02:00:00Z'}),
          contact({instagram: 'wrongone', outcome: 'invalid_handle'}),
        ],
        legacy: false,
      },
    },
  };
  const list = (input: Record<string, unknown>) => {
    const r = listEventLeads(contactsReq({mode: 'list_leads', ...input}) as never, R19);
    if (!('table' in r)) throw new Error(JSON.stringify(r));
    return r;
  };
  it('accepts liked and invalid_handle filters and counts them', () => {
    expect(readContactsInput({mode: 'people', contact_status: 'liked'})).toMatchObject({filter: {contact_status: 'liked'}});
    expect(readContactsInput({mode: 'people', contact_status: 'invalid_handle'})).toMatchObject({filter: {contact_status: 'invalid_handle'}});
    expect(list({}).model.counts).toMatchObject({status_liked: 2, status_invalid_handle: 1, status_not_contacted: 1});
  });
  it('filters by liked / invalid_handle and adds a result column', () => {
    const liked = list({contact_status: 'liked'});
    expect(liked.table.rows.map((r) => r.result)).toEqual(['Liked, no reply', 'Liked, no reply']);
    expect(liked.table.columns.map((c) => c.key)).toContain('result');
    expect(list({contact_status: 'invalid_handle'}).table.rows.map((r) => r.instagram)).toEqual(['wrongone']);
  });
  it('a fixed handle matches like the Event leads page: shows the handle in use, was, and source', () => {
    const rows = list({}).table.rows;
    const fixed = rows.find((r) => r.instagram === 'newhandle');
    expect(fixed).toMatchObject({was: 'oldhandle', contact_status: 'liked', source: 'booth'});
    expect(rows.find((r) => r.email === 'hand@example.com')).toMatchObject({source: 'added by hand', was: null});
  });
  it('the status rule names all six states', () => {
    const rule = factNotes(null).join(' ');
    expect(rule).toMatch(/liked/);
    expect(rule).toMatch(/invalid_handle/);
  });
});

describe('RET-19 fix round: people and matches modes honour a fixed handle like the page', () => {
  const FIXED_SRC: PeopleSource = {
    website: [],
    lazada: [],
    leads: [lead({instagram: 'oldhandle', instagramFixed: 'newhandle'})],
    facts: {
      ...FACTS,
      log: {rows: [contact({instagram: 'oldhandle', outcome: 'invalid_handle'}), contact({instagram: 'newhandle', outcome: 'liked'})], legacy: false},
    },
  };
  it('people: the row shows the handle in use and reads the liked log (the old wrong-IG log is ignored)', () => {
    const rows = people({source: 'booth'}, FIXED_SRC).table.rows;
    expect(rows).toMatchObject([{instagram: '@newhandle', contact_status: 'liked'}]);
  });
  it('people: an old-handle log still counts as a contact for a fixed lead', () => {
    const src: PeopleSource = {...FIXED_SRC, facts: {...FACTS, log: {rows: [contact({instagram: 'oldhandle', outcome: null})], legacy: false}}};
    expect(people({source: 'booth'}, src).table.rows).toMatchObject([{contact_status: 'contacted'}]);
  });
  it('matches: a booth lead is keyed on the handle in use', async () => {
    const {matchPeople: matchContacts} = await import('../src/chat/contacts/match');
    const req = readContactsInput({mode: 'matches', scope: 'sources', a: 'booth', b: 'booth', min_tier: 'weak'});
    if ('error' in req || req.mode !== 'matches') throw new Error('bad');
    const two: PeopleSource = {website: [], lazada: [], leads: [lead({instagram: 'oldhandle', instagramFixed: 'same.person'}), lead({email: 'x@example.com', instagram: 'same.person'})], facts: FACTS};
    const r = matchContacts(req, two as never);
    expect('table' in r && r.table.rows.length).toBeGreaterThan(0);
  });
});

describe('RET-19 fix round 2: a person with two fixed leads honours every original handle', () => {
  const src = (rows: CustomerContact[]): PeopleSource => ({
    website: [],
    lazada: [],
    leads: [
      lead({email: 'two@example.com', instagram: 'old.one', instagramFixed: 'new.one'}),
      lead({email: 'two@example.com', instagram: 'old.two', instagramFixed: 'new.two', collectedAt: '2026-09-26T03:00:00Z'}),
    ],
    facts: {...FACTS, log: {rows, legacy: false}},
  });
  it('a log under either old handle counts', () => {
    for (const h of ['old.one', 'old.two']) {
      expect(people({source: 'booth'}, src([contact({instagram: h, outcome: 'liked'})])).table.rows[0]).toMatchObject({contact_status: 'liked'});
    }
  });
  it('a Wrong IG log on either old handle is ignored', () => {
    for (const h of ['old.one', 'old.two']) {
      expect(people({source: 'booth'}, src([contact({instagram: h, outcome: 'invalid_handle'})])).table.rows[0]).toMatchObject({contact_status: 'not_contacted'});
    }
  });
});

describe('RET-19 fix wave M1: hand-added leads without an event are not booth leads', () => {
  it('Ask Coop leaves a lead added by hand (campaign added-by-hand) out of an event running that day', () => {
    const src: LeadsSource = {...EVENT_SRC, leads: [...EVENT_SRC.leads, lead({email: 'hand@example.com', prize: 'None', campaign: 'added-by-hand', addedBy: 'syl@example.com'})]};
    const before = listEventLeads(contactsReq({mode: 'list_leads'}) as never, EVENT_SRC);
    const after = listEventLeads(contactsReq({mode: 'list_leads'}) as never, src);
    if (!('model' in before) || !('model' in after)) throw new Error('expected lists');
    expect(after.model.counts.in_event).toBe(before.model.counts.in_event);
  });
});

describe('RET-28 / RET-29: times_contacted and is_customer in Ask Coop', () => {
  const at = (day: string) => `${day}T02:00:00Z`;
  const keys = (email: string) => ({emails: [email], mobiles: [], instagram: null});
  const rows = [
    contact({email: 'r@example.com', contactedAt: at('2026-10-01')}),
    contact({email: 'r@example.com', outcome: 'replied', replied: true, contactedAt: at('2026-10-02')}),
    contact({email: 'r@example.com', contactedAt: at('2026-10-03')}),
    contact({email: 'only@example.com', channel: 'other', outcome: 'customer', contactedAt: at('2026-10-04')}),
  ];
  const read = personFacts({...FACTS, log: {rows, legacy: false}});
  it('times_contacted never resets on a reply; the streak (attempts) does; a Customer mark is not a contact', () => {
    expect(factRow(read(keys('r@example.com')), false)).toMatchObject({times_contacted: 3, attempts: 1, is_customer: 'no'});
    expect(factRow(read(keys('only@example.com')), false)).toMatchObject({times_contacted: 0, is_customer: 'yes', contact_status: 'customer', attempts: null});
  });
  it('an unknown person reads times_contacted null and is_customer null', () => {
    expect(factRow(personFacts(null)(keys('r@example.com')), false)).toMatchObject({times_contacted: null, is_customer: null});
  });
  it('columns: times_contacted (count), is_customer, and the streak label', () => {
    const cols = factColumns(false);
    expect(cols.find((c) => c.key === 'times_contacted')).toMatchObject({label: 'Times contacted', unit: 'count'});
    expect(cols.find((c) => c.key === 'is_customer')).toBeDefined();
    expect(cols.find((c) => c.key === 'attempts')?.label).toBe('No-reply streak (Stop)');
  });
  it('a customer-only key plus an unread Same person list stays a customer, not unknown', () => {
    const f = personFacts({...FACTS, links: null, log: {rows, legacy: false}})(keys('only@example.com'));
    expect(f).toMatchObject({customer: true, state: 'not_contacted'});
    expect(factRow(f, false)).toMatchObject({contact_status: 'customer', is_customer: 'yes', times_contacted: null});
  });
  it('the CRM list note describes its own times_contacted (emails + manual), not the team-log total', () => {
    const crm = factNotes(null, false).join(' ');
    expect(crm).toMatch(/times_contacted in this list = emails sent \+ manual contacts/);
    expect(crm).not.toMatch(/never resets/);
    expect(crm).toMatch(/customer \(Customer: already bought/);
    expect(crm).toMatch(/attempts = the no-reply streak/);
  });
  it('the rule says times_contacted never resets, Customer is a tag, and lastAt skips the mark', () => {
    const rule = factNotes(null).join(' ');
    expect(rule).toMatch(/times_contacted/);
    expect(rule).toMatch(/never resets/);
    expect(rule).toMatch(/no-reply streak/);
    expect(rule).not.toMatch(/since reply|not counted/);
  });
});

describe('RET-21 / RET-22: Private IG and attempts in Ask Coop', () => {
  const at = (day: string) => `${day}T02:00:00Z`;
  const R21: LeadsSource = {
    events: EVENT_SRC.events,
    leads: [
      lead({instagram: 'priv.cat', leadId: 'p1'}),
      lead({email: 'three@example.com', leadId: 'p2'}),
      lead({email: 'one@example.com', leadId: 'p3'}),
      lead({email: 'fresh@example.com', leadId: 'p4'}),
    ],
    facts: {
      ...FACTS,
      log: {
        rows: [
          contact({instagram: 'priv.cat', outcome: 'private_account'}),
          contact({email: 'three@example.com', contactedAt: at('2026-10-01')}),
          contact({email: 'three@example.com', contactedAt: at('2026-10-02'), outcome: 'liked'}),
          contact({email: 'three@example.com', contactedAt: at('2026-10-03')}),
          contact({email: 'one@example.com', contactedAt: at('2026-10-02')}),
        ],
        legacy: false,
      },
    },
  };
  const list = (input: Record<string, unknown>, src: LeadsSource = R21) => {
    const r = listEventLeads(contactsReq({mode: 'list_leads', ...input}) as never, src);
    if (!('table' in r)) throw new Error(JSON.stringify(r));
    return r;
  };
  it('a private log reads private_account, result "Private IG", counted in status_private_account', () => {
    const r = list({});
    expect(r.table.rows.find((x) => x.instagram === 'priv.cat')).toMatchObject({contact_status: 'private_account', result: 'Private IG', attempts: null, stop: 'no'});
    expect(r.model.counts).toMatchObject({status_private_account: 1, status_contacted: 1, status_liked: 1, status_not_contacted: 1});
    expect(list({contact_status: 'private_account'}).table.rows.map((x) => x.instagram)).toEqual(['priv.cat']);
    expect(readContactsInput({mode: 'people', contact_status: 'private_account'})).toMatchObject({filter: {contact_status: 'private_account'}});
  });
  it('rows carry attempts and stop; min_attempts 3 keeps only people at 3+', () => {
    const rows = list({}).table.rows;
    expect(rows.find((x) => x.email === 'three@example.com')).toMatchObject({attempts: 3, stop: 'yes'});
    expect(rows.find((x) => x.email === 'one@example.com')).toMatchObject({attempts: 1, stop: 'no'});
    expect(list({}).table.columns.map((c) => c.key)).toEqual(expect.arrayContaining(['attempts', 'stop']));
    expect(list({min_attempts: 3}).table.rows.map((x) => x.email)).toEqual(['three@example.com']);
    expect(list({min_attempts: 0}).table.rows).toHaveLength(4);
  });
  it('Private IG and Wrong IG leads with 3 no-reply days read attempts null and never pass min_attempts', () => {
    const days = ['2026-10-01', '2026-10-02', '2026-10-03'];
    const src: LeadsSource = {
      ...R21,
      leads: [lead({instagram: 'priv.three', leadId: 'q1'}), lead({instagram: 'wrong.three', leadId: 'q2'}), lead({email: 'three@example.com', leadId: 'q3'})],
      facts: {...FACTS, log: {legacy: false, rows: [
        ...days.map((d) => contact({instagram: 'priv.three', contactedAt: at(d)})), contact({instagram: 'priv.three', outcome: 'private_account', contactedAt: at('2026-10-04')}),
        ...days.map((d) => contact({instagram: 'wrong.three', contactedAt: at(d)})), contact({instagram: 'wrong.three', outcome: 'invalid_handle', contactedAt: at('2026-10-04')}),
        ...days.map((d) => contact({email: 'three@example.com', contactedAt: at(d)})),
      ]}},
    };
    const rows = list({}, src).table.rows;
    expect(rows.find((x) => x.instagram === 'priv.three')).toMatchObject({contact_status: 'private_account', attempts: null, stop: 'no'});
    expect(rows.find((x) => x.instagram === 'wrong.three')).toMatchObject({contact_status: 'invalid_handle', attempts: null, stop: 'no'});
    expect(list({min_attempts: 3}, src).table.rows.map((x) => x.email)).toEqual(['three@example.com']);
  });
  it('an unread log gives attempts null, stop null (unknown), and never passes min_attempts', () => {
    const unread = {...R21, facts: {...R21.facts!, log: null}};
    expect(list({}, unread).table.rows.every((x) => x.attempts === null && x.stop === null)).toBe(true);
    expect(listEventLeads(contactsReq({mode: 'list_leads', min_attempts: 1}) as never, unread)).toEqual({error: expect.stringMatching(/match that status, attempts or PawSport filter.*could not be read/)});
  });
  it('refuses a negative or non-integer min_attempts on both tools, accepts it on list_crm_customers', () => {
    expect(readContactsInput({mode: 'people', min_attempts: -1})).toEqual({error: expect.stringMatching(/min_attempts/)});
    expect(readContactsInput({mode: 'people', min_attempts: 1.5})).toEqual({error: expect.stringMatching(/min_attempts/)});
    expect(readCustomersInput({min_attempts: 'x'})).toEqual({error: expect.stringMatching(/min_attempts/)});
    expect(readCustomersInput({min_attempts: 3})).toMatchObject({facts: {min_attempts: 3}});
  });
  it('the status rule names private_account, the precedence, attempts and stop', () => {
    const rule = factNotes(null).join(' ');
    expect(rule).toMatch(/private_account/);
    expect(rule).toMatch(/replied > liked > private_account > invalid_handle > contacted/);
    expect(rule).toMatch(/attempts/);
    expect(rule).toMatch(/stop/);
  });
});

describe('RET-24: customer', () => {
  const at = (day: string) => `${day}T02:00:00Z`;
  const facts = (rows: CustomerContact[]): PeopleFacts => ({...FACTS, log: {rows, legacy: false}});
  const LOG = [
    contact({email: 'buyer@example.com', outcome: 'replied', replied: true, contactedAt: at('2026-10-01')}),
    contact({email: 'buyer@example.com', channel: 'other', outcome: 'customer', contactedAt: at('2026-10-06')}),
    contact({email: 'other@example.com', contactedAt: at('2026-10-02')}),
  ];
  const read = personFacts(facts(LOG));
  const keys = (email: string) => ({emails: [email], mobiles: [], instagram: null});
  it('a tagged person reads customer: result Customer, attempts null, stop no, replied yes when they replied before', () => {
    const f = read(keys('buyer@example.com'));
    expect(f).toMatchObject({state: 'replied', customer: true, attempts: null, stop: false, lastReplyAt: at('2026-10-01')});
    expect(factRow(f, false)).toMatchObject({contact_status: 'customer', result: 'Customer', attempts: null, stop: 'no', replied: 'yes'});
  });
  it('contact_status customer keeps only tagged people', () => {
    const filter = {...NO_FACT_FILTER, contact_status: 'customer' as const};
    expect(keepFacts(read(keys('buyer@example.com')), filter)).toBe(true);
    expect(keepFacts(read(keys('other@example.com')), filter)).toBe(false);
    expect(readContactsInput({mode: 'people', contact_status: 'customer'})).toMatchObject({filter: {contact_status: 'customer'}});
  });
  it('two keys, one replied one customer: tagged, reads customer', () => {
    const two = personFacts(facts([
      contact({email: 'a@example.com', outcome: 'replied', replied: true, contactedAt: at('2026-10-01')}),
      contact({email: 'b@example.com', channel: 'other', outcome: 'customer', contactedAt: at('2026-10-02')}),
    ]))({emails: ['a@example.com', 'b@example.com'], mobiles: [], instagram: null});
    expect(two).toMatchObject({state: 'replied', customer: true});
    expect(factRow(two, false)).toMatchObject({contact_status: 'customer'});
  });
  it('factCounts counts status_customer', () => {
    expect(factCounts([read(keys('buyer@example.com')), read(keys('other@example.com'))])).toMatchObject({status_customer: 1, status_contacted: 1});
  });
  it('contacted_since with contact_status contacted includes a customer tagged that week', () => {
    const f = read(keys('buyer@example.com'));
    expect(keepFacts(f, {...NO_FACT_FILTER, contact_status: 'contacted', contacted_since: '2026-10-05'})).toBe(true);
  });
  it('the status rule names customer and the new precedence', () => {
    const rule = factNotes(null).join(' ');
    expect(rule).toMatch(/customer \(Customer: already bought/);
    expect(rule).toMatch(/customer > replied > liked > private_account > invalid_handle > contacted/);
  });
});

// RET-23: a hand-set attempts count reaches Ask Coop through the seam's log.sets.
describe('RET-23: attempts set by hand', () => {
  it('a set of 3 reads attempts 3, stop yes, and min_attempts 3 keeps them', () => {
    const facts: PeopleFacts = {...FACTS, log: {rows: [], legacy: false, sets: [{id: 's1', email: 'set@example.com', instagram: null, mobile: null, attempts: 3, at: '2026-10-05T02:00:00Z', createdBy: ''}]}};
    const f = personFacts(facts)({emails: ['set@example.com'], mobiles: [], instagram: null});
    expect(f).toMatchObject({state: 'contacted', attempts: 3, stop: true});
    expect(factRow(f, false)).toMatchObject({attempts: 3, stop: 'yes'});
    expect(keepFacts(f, {...NO_FACT_FILTER, min_attempts: 3})).toBe(true);
  });
});

describe('STATUS_RULE: attempts_set not applied yet (RET-23, fix wave T2-m2)', () => {
  it('tells the model to query without attempts_set where the column does not exist', () => {
    expect(STATUS_RULE).toMatch(/attempts_set does not exist \(E_COLUMN, 42703\)/);
    expect(STATUS_RULE).toMatch(/query without it/);
  });
});
