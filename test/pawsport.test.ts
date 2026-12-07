// RET-18 P1: PawSport holders from the Shopify customer metafield + tags, matched to CRM customers and event leads.
import {describe, expect, it} from 'vitest';
import {PAWSPORT_QUERY, birthdayText, joinedText, petSubline, countPawsportStates, loadPawsportHolders, matchesPawsportFilter, parsePawsportNode, pawsportLine, pawsportMatchable, pawsportMatcher, pawsportState, type PawsportHolder} from '../src/pawsport';
import {leadPerson} from '../src/spin-leads-types';

const passport = (o: object) => ({value: JSON.stringify(o)});
const node = (o: Record<string, unknown>) => ({id: 'gid://shopify/Customer/1', email: 'Mia@Example.com ', phone: '+63 917 123 4567', tags: ['pet-passport-2026', 'pawsport-qr'], passport: passport({number: 'ZMY26-AB12-CD34', issuedAt: '2026-11-12T03:00:00Z', pet: {name: 'Mimi', type: 'cat', furparent: 'Mia'}}), ...o});

const NO_CARD = {breed: null, oneWord: null, birthday: null, furparent: null, instagram: null, photoUrl: null};

describe('parsePawsportNode', () => {
  it('reads the metafield, normalizes email and mobile, and takes the route from tags', () => {
    expect(parsePawsportNode(node({})).holder).toEqual({
      shopifyCustomerId: 'gid://shopify/Customer/1',
      email: 'mia@example.com',
      phone: '9171234567',
      number: 'ZMY26-AB12-CD34',
      issuedAt: '2026-11-12T03:00:00Z',
      pet: {name: 'Mimi', type: 'cat', breed: null, oneWord: null, birthday: null, furparent: 'Mia', instagram: null, photoUrl: null},
      route: 'qr',
    });
  });
  it('join-now = form, neither tag = account', () => {
    expect(parsePawsportNode(node({tags: ['pet-passport-2026', 'join-now']})).holder?.route).toBe('form');
    expect(parsePawsportNode(node({tags: ['pet-passport-2026']})).holder?.route).toBe('account');
  });
  it('bad JSON with the tag: a holder with nulls and a warning, never a throw', () => {
    const r = parsePawsportNode(node({passport: {value: '{not json'}}));
    expect(r.holder).toMatchObject({number: null, issuedAt: null, pet: {name: null, type: null, photoUrl: null, birthday: null}, route: 'qr'});
    expect(r.warning).toMatch(/not valid JSON/);
  });
  it('no metafield but tagged: a holder without a number (D2 fallback)', () => {
    expect(parsePawsportNode(node({passport: null})).holder).toMatchObject({number: null});
  });
  it('a number without the tag is still a holder; neither = not a holder', () => {
    expect(parsePawsportNode(node({tags: []})).holder?.number).toBe('ZMY26-AB12-CD34');
    expect(parsePawsportNode(node({tags: [], passport: passport({pet: {name: 'x'}})})).holder).toBeNull();
  });
  it('junk rows never throw', () => {
    expect(parsePawsportNode(null).holder).toBeNull();
    expect(parsePawsportNode({tags: 'x'}).holder).toBeNull();
    expect(parsePawsportNode(node({passport: {value: '[1]'}, issuedAt: 'x'})).warning).toMatch(/not a JSON object/);
    expect(parsePawsportNode(node({passport: passport({number: 'N', issuedAt: 'yesterday', pet: 'cat'})})).holder).toMatchObject({number: 'N', issuedAt: null, pet: {name: null, type: null, photoUrl: null}});
  });
});

describe('parsePawsportNode: pet card fields (RET-20)', () => {
  const pet = (p: Record<string, unknown>) => parsePawsportNode(node({passport: passport({number: 'N', pet: p})})).holder!.pet;
  it('reads breed, one word, birthday, fur parent, Instagram and a Shopify CDN photo, trimmed', () => {
    expect(pet({name: ' Mimi ', type: 'cat', breed: ' Persian ', oneWord: 'Sassy', birthday: '2021-03-04', furparent: 'Ana Cruz', socialMedia: ' @mimi.thecat ', photoUrl: ' https://cdn.shopify.com/s/files/1/0001/mimi.jpg '})).toEqual({
      name: 'Mimi',
      type: 'cat',
      breed: 'Persian',
      oneWord: 'Sassy',
      birthday: '2021-03-04',
      furparent: 'Ana Cruz',
      instagram: 'mimi.thecat',
      photoUrl: 'https://cdn.shopify.com/s/files/1/0001/mimi.jpg',
    });
  });
  it("empty strings and junk are null, and a bare '@' is no Instagram", () => {
    expect(pet({name: '', breed: '  ', oneWord: 3, birthday: null, furparent: {}, socialMedia: '@', photoUrl: ''})).toEqual({name: null, type: null, breed: null, oneWord: null, birthday: null, furparent: null, instagram: null, photoUrl: null});
  });
  it('AC 4: a photo not on https://cdn.shopify.com/ is no photo (the browser never gets that URL)', () => {
    for (const url of ['http://cdn.shopify.com/x.jpg', 'https://cdn.shopify.com.evil.com/x.jpg', 'https://evil.com/https://cdn.shopify.com/x.jpg', 'https://cdn.shopify.com', 'javascript:alert(1)', 'data:image/png;base64,AAAA', '//cdn.shopify.com/x.jpg']) {
      expect(pet({photoUrl: url}).photoUrl).toBeNull();
    }
  });
  it('AC 6: a tag-only holder (no metafield) has every pet field null', () => {
    expect(parsePawsportNode(node({passport: null})).holder!.pet).toEqual({name: null, type: null, breed: null, oneWord: null, birthday: null, furparent: null, instagram: null, photoUrl: null});
  });
  it('the badge carries the pet card fields (shown on signed-in pages only)', () => {
    const h = parsePawsportNode(node({passport: passport({number: 'N', pet: {name: 'Mimi', photoUrl: 'https://cdn.shopify.com/a.jpg', socialMedia: 'mimi'}})})).holder!;
    expect(pawsportMatcher([h])({email: 'mia@example.com', instagram: null, mobile: null})?.pet).toMatchObject({photoUrl: 'https://cdn.shopify.com/a.jpg', instagram: 'mimi'});
  });
});

describe('pet card lines (RET-20)', () => {
  const p = {name: 'Mimi', type: 'cat', breed: 'Persian', oneWord: 'Sassy', birthday: null, furparent: null, instagram: null, photoUrl: null};
  it('sub line: Type · breed · "one word", skipping what is missing', () => {
    expect(petSubline(p)).toBe('Cat · Persian · "Sassy"');
    expect(petSubline({...p, breed: null})).toBe('Cat · "Sassy"');
    expect(petSubline({...p, type: null, breed: null, oneWord: null})).toBeNull();
  });
  it('joined: route · short date, route alone without a date', () => {
    expect(joinedText({route: 'qr', issuedAt: '2026-11-12T03:00:00Z'})).toBe('QR · Nov 12');
    expect(joinedText({route: 'account', issuedAt: null})).toBe('Account');
  });
});

describe('birthdayText', () => {
  it('formats an ISO day, keeps anything else as typed, null stays null', () => {
    expect(birthdayText('2021-03-04')).toBe('Mar 4, 2021');
    expect(birthdayText('March 4')).toBe('March 4');
    expect(birthdayText('2021-02-31')).toBe('2021-02-31');
    expect(birthdayText(null)).toBeNull();
  });
});

describe('loadPawsportHolders', () => {
  const page = (nodes: unknown[], next: string | null) => ({data: {customers: {pageInfo: {hasNextPage: next !== null, endCursor: next}, nodes}}});
  it('walks ALL customers (no tag search) with the cursor, and keeps only holders (D2)', async () => {
    const calls: unknown[] = [];
    const pages = [
      page([node({}), node({id: 'gid://shopify/Customer/3', tags: [], passport: null})], 'c1'),
      // a holder by metafield whose tag is missing must still be found
      page([node({id: 'gid://shopify/Customer/2', email: 'leo@example.com', phone: null, tags: []})], null),
    ];
    const r = await loadPawsportHolders(async (b) => (calls.push(b), pages.shift()));
    expect(r).toMatchObject({status: 'ok', warnings: []});
    expect(r.incomplete).toBeUndefined();
    expect(r.holders.map((h) => h.shopifyCustomerId)).toEqual(['gid://shopify/Customer/1', 'gid://shopify/Customer/2']);
    expect(calls).toEqual([
      {query: PAWSPORT_QUERY, variables: {after: null}},
      {query: PAWSPORT_QUERY, variables: {after: 'c1'}},
    ]);
    expect(PAWSPORT_QUERY).not.toMatch(/query:|tag:/);
    expect(PAWSPORT_QUERY).toContain('customers(first: 100, after: $after)');
  });
  it('more pages but no cursor = incomplete, not a clean complete walk', async () => {
    const r = await loadPawsportHolders(async () => ({data: {customers: {pageInfo: {hasNextPage: true, endCursor: null}, nodes: [node({})]}}}));
    expect(r).toMatchObject({status: 'ok', incomplete: true});
    expect(r.holders).toHaveLength(1);
    expect(r.warnings.at(-1)).toMatch(/no cursor/);
  });
  it('GraphQL errors or a missing list throw (the seam reports unavailable, never an empty ok)', async () => {
    await expect(loadPawsportHolders(async () => ({errors: [{message: 'denied'}], data: null}))).rejects.toThrow();
    await expect(loadPawsportHolders(async () => ({data: {}}))).rejects.toThrow();
  });
  it('the page cap marks the result incomplete', async () => {
    const r = await loadPawsportHolders(async () => page([node({})], 'more'), 2);
    expect(r.incomplete).toBe(true);
    expect(r.holders).toHaveLength(2);
  });
});

describe('pawsportMatcher', () => {
  const h = (o: Partial<PawsportHolder>): PawsportHolder => ({shopifyCustomerId: 'gid://shopify/Customer/1', email: 'mia@example.com', phone: '9171234567', number: 'N1', issuedAt: null, pet: {name: null, type: null, ...NO_CARD}, route: 'qr', ...o});
  const match = pawsportMatcher([h({}), h({shopifyCustomerId: 'gid://shopify/Customer/2', email: 'leo@example.com', phone: '9181112222', number: 'N2'})]);
  it('by Shopify id (numeric or gid), then email, then mobile', () => {
    expect(match({shopifyCustomerId: '2', email: null, instagram: null, mobile: null})?.number).toBe('N2');
    expect(match({email: 'MIA@example.com', instagram: null, mobile: null})?.number).toBe('N1');
    expect(match({email: null, instagram: null, mobile: '0918 111 2222'})?.number).toBe('N2');
  });
  it('one phone, two different emails = two people (RET-17 samePerson)', () => {
    expect(match({email: 'someone@else.com', instagram: null, mobile: '09171234567'})).toBeNull();
  });
  it('the badge never carries the holder email or phone', () => {
    expect(Object.keys(match({email: 'mia@example.com', instagram: null, mobile: null})!).sort()).toEqual(['issuedAt', 'number', 'pet', 'route']);
  });
});

describe('pawsportState / filter / line', () => {
  const b = {number: 'ZMY26-AB12-CD34', issuedAt: '2026-11-12T03:00:00Z', pet: {name: 'Mimi', type: 'cat', ...NO_CARD}, route: 'qr' as const};
  it('unavailable or incomplete is unknown, never none', () => {
    expect(pawsportState(null, {status: 'unavailable'})).toBe('unknown');
    expect(pawsportState(null, {status: 'ok', incomplete: true})).toBe('unknown');
    expect(pawsportState(b, {status: 'ok', incomplete: true})).toBe('has');
    expect(pawsportState(undefined, {status: 'ok'})).toBe('none');
    expect(matchesPawsportFilter('none', 'unknown')).toBe(false);
    expect(matchesPawsportFilter('all', 'unknown')).toBe(true);
    expect(matchesPawsportFilter('unknown', 'unknown')).toBe(true);
    expect(matchesPawsportFilter('unknown', 'none')).toBe(false);
  });
  it('profile line', () => {
    expect(pawsportLine(b)).toBe('PawSport ZMY26-AB12-CD34 · Mimi (cat) · joined via QR, Nov 12');
    expect(pawsportLine({...b, number: null, issuedAt: null, pet: {name: null, type: null, ...NO_CARD}, route: 'account'})).toBe('PawSport (no number) · joined via Account');
  });
});

describe('Event leads PawSport state (RET-18 P1b)', () => {
  const b = {number: 'ZMY26-AB12-CD34', issuedAt: null, pet: {name: null, type: null, ...NO_CARD}, route: 'form' as const};
  const lead = (k: {email?: string | null; mobile?: string | null; instagram?: string | null}) => leadPerson({email: null, mobile: null, instagram: null, ...k} as Parameters<typeof leadPerson>[0]);
  const ok = {status: 'ok' as const};
  const stateOf = (badge: typeof b | null, p: ReturnType<typeof lead>, read: {status: 'ok' | 'unavailable'; incomplete?: boolean} = ok) => pawsportState(badge, read, pawsportMatchable(p));
  it('Has: a matched lead', () => {
    expect(stateOf(b, lead({email: 'mia@example.com'}))).toBe('has');
  });
  it('None: email or mobile, read ok and complete, no match', () => {
    expect(stateOf(null, lead({email: 'x@example.com'}))).toBe('none');
    expect(stateOf(null, lead({mobile: '0917 123 4567', instagram: 'mia'}))).toBe('none');
  });
  it("Can't tell: Instagram-only (or junk keys) can't be matched, so never None", () => {
    expect(pawsportMatchable(lead({instagram: 'mia'}))).toBe(false);
    expect(pawsportMatchable(lead({email: 'not-an-email', mobile: '123'}))).toBe(false);
    expect(stateOf(null, lead({instagram: 'mia'}))).toBe('unknown');
  });
  it("Can't tell: unavailable or incomplete read, for every lead without a match", () => {
    expect(stateOf(null, lead({email: 'x@example.com'}), {status: 'unavailable'})).toBe('unknown');
    expect(stateOf(b, lead({email: 'mia@example.com'}), {status: 'unavailable'})).toBe('unknown');
    expect(stateOf(null, lead({email: 'x@example.com'}), {status: 'ok', incomplete: true})).toBe('unknown');
  });
  it('counts each state', () => {
    expect(countPawsportStates(['has', 'none', 'unknown', 'unknown'] as const, (s) => s)).toEqual({has: 1, none: 1, unknown: 2});
  });
});
