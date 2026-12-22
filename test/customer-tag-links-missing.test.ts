// RET-34 / I6: customer_links may not be applied yet. A missing table = no links (remove by the lead's own keys); any other
// failed read still refuses (fail closed), so a linked mark can never be left behind silently.
import {describe, expect, it} from 'vitest';
import {readLinkRows, loadLinkRows, type CustomerLink} from '../src/customer-links';
import {customerMarksOf} from '../src/person-identity';
import type {CustomerContact} from '../src/customer-contacts';
import type {MakePage} from '../src/pos-fetch-paginate';

const page = (r: {data: unknown[] | null; error: {message: string; code?: string} | null}): MakePage => async () => r;

describe('readLinkRows', () => {
  it('a missing table (PGRST205) reads "missing"', async () => {
    expect(await readLinkRows(page({data: null, error: {code: 'PGRST205', message: "Could not find the table 'public.customer_links'"}}))).toBe('missing');
  });
  it('a missing table (42P01) reads "missing"', async () => {
    expect(await readLinkRows(page({data: null, error: {code: '42P01', message: 'relation "customer_links" does not exist'}}))).toBe('missing');
  });
  it('any other error reads null', async () => {
    expect(await readLinkRows(page({data: null, error: {code: '57014', message: 'statement timeout'}}))).toBeNull();
  });
  it('rows read as links', async () => {
    const links = await readLinkRows(page({data: [{id: 1, customer_email: ' A@X.COM ', lead_email: null, lead_mobile: null, lead_instagram: 'mia', lead_campaign: null, created_by: 'ana'}], error: null}));
    expect(links).toEqual([{id: '1', customerEmail: 'a@x.com', leadEmail: null, leadMobile: null, leadInstagram: 'mia', leadCampaign: null, createdBy: 'ana'}]);
  });
  it('loadLinkRows keeps its contract: missing = null', async () => {
    expect(await loadLinkRows(page({data: null, error: {code: 'PGRST205', message: 'x'}}))).toBeNull();
  });
});

const mark = (id: string, email: string, outcome: CustomerContact['outcome'] = 'customer'): CustomerContact => ({
  id, email, instagram: null, mobile: null, channel: 'other', note: null, replied: false, outcome, contactedAt: '2026-12-01T04:00:00Z', createdBy: 'ben',
});
const MIA = {email: 'mia@example.com', instagram: null, mobile: null};
const log = {rows: [mark('1', 'mia@example.com'), mark('2', 'mia@example.com', 'liked'), mark('3', 'shop@example.com')], legacy: false, sets: []};

describe('customerMarksOf', () => {
  it('links table missing: the Customer marks on the lead\'s own keys only', () => {
    expect(customerMarksOf(MIA, log, 'missing')?.map((r) => r.id)).toEqual(['1']);
  });
  it('links read failed: null (refuse)', () => expect(customerMarksOf(MIA, log, null)).toBeNull());
  it('log read failed: null (refuse)', () => expect(customerMarksOf(MIA, null, [])).toBeNull());
  it('links read: linked Customer marks are included', () => {
    const links: CustomerLink[] = [{id: 'l', customerEmail: 'shop@example.com', leadEmail: 'mia@example.com', leadMobile: null, leadInstagram: null, leadCampaign: null, createdBy: 'ana'}];
    expect(customerMarksOf(MIA, log, links)?.map((r) => r.id).sort()).toEqual(['1', '3']);
  });
});
