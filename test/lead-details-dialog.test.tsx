// RET-33: Lead details modal (version C): header, scroll history, field grid, fix form, footer, Log a contact.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-dom', async (orig) => ({...(await orig<typeof import('react-dom')>()), createPortal: (c: unknown) => c}));
vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}})}));
vi.mock('@/src/customer-contacts-actions', () => ({deleteContact: async () => ({ok: true})}));
vi.mock('@/src/spin-leads-actions', () => ({fixLeadInstagram: async () => ({ok: true, handle: null})}));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/customer-contacts', async () => await import('../src/customer-contacts'));
vi.mock('@/src/customer-links', async () => await import('../src/customer-links'));
vi.mock('@/src/instagram', async () => await import('../src/instagram'));
vi.mock('@/src/lead-marks', async () => await import('../src/lead-marks'));
vi.mock('@/src/lead-order-match', async () => await import('../src/lead-order-match'));
vi.mock('@/src/spin-leads-add', async () => await import('../src/spin-leads-add'));
vi.mock('@/src/spin-leads-fix', async () => await import('../src/spin-leads-fix'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
vi.mock('@base-ui/react/popover', () => ({Popover: {}}));
vi.stubGlobal('document', {body: {}});

import {LeadDetailsDialog} from '../components/analyst/lead-details-dialog';
import type {SpinLead} from '../src/spin-leads-types';
import type {CustomerContact} from '../src/customer-contacts';
import type {LeadMatch} from '../src/lead-order-match';

const lead = {leadId: 'l1', name: 'Ana Cruz', email: 'ana@example.com', instagram: 'ana_pets', mobile: '09171234567', pet: 'Mimi', picky: null, prize: 'Free shipping', campaign: 'BGC Market', collectedAt: '2026-12-14T03:00:00Z'} as SpinLead;
const row = {id: '1', email: null, channel: 'instagram', note: '', replied: false, outcome: null, contactedAt: '2026-12-01T04:00:00.000Z', createdAt: '2026-12-01T04:00:00.000Z', createdBy: 'me@x.com'} as unknown as CustomerContact;
const match = {confidence: 'confident', products: ['Salmon bites'], orderAt: '2026-12-14T03:10:00Z', total: 300, minutes: 10} as unknown as LeadMatch;
const noop = () => {};
const show = (extra: Partial<Parameters<typeof LeadDetailsDialog>[0]> = {}) =>
  renderToStaticMarkup(<LeadDetailsDialog lead={lead} history={[row]} viewer="me@x.com" voucher={undefined} match={undefined} onClose={noop} onLog={noop} {...extra} />);

describe('Lead details dialog', () => {
  it('header: name and @handle · mobile', () => {
    const h = show();
    expect(h).toContain('Ana Cruz');
    expect(h).toContain('@ana_pets · 09171234567');
  });
  it('history: scroll list with its aria-label; null reads unavailable', () => {
    expect(show()).toContain('aria-label="Logged by the team"');
    expect(show()).toContain('Logged by the team (1)');
    const h = show({history: null});
    expect(h).toContain('Contact history unavailable');
    expect(h).not.toContain('aria-label="Logged by the team"');
  });
  it('field grid labels, source and bought at booth', () => {
    const h = show({match});
    for (const t of ['Pet', 'Prize &amp; event', 'Website order since spin', 'Collected at', 'Fix handle']) expect(h).toContain(t);
    expect(h).toContain('Spin the wheel');
    expect(h).toContain('bought at booth: Salmon bites');
    expect(h).toContain('BGC Market');
    expect(show()).toContain('bought at booth: —');
  });
  it('Shopify sub-line only when the CRM orders were not read (I1)', () => {
    const SUB = 'Shopify could not be read through the CRM';
    expect(show({voucher: {state: null, orderAt: null}})).toContain(SUB);
    const nv = show({voucher: {state: 'not_voucher', orderAt: null}});
    expect(nv).toContain('Not a website voucher');
    expect(nv).not.toContain(SUB);
    expect(nv).not.toContain('Unknown');
    expect(show({voucher: undefined})).not.toContain(SUB);
    expect(show({voucher: {state: 'not_used', orderAt: null}})).not.toContain(SUB);
  });
  it('added by hand; "was @old" only when a fix exists', () => {
    expect(show({lead: {...lead, addedBy: 'a@x.com'} as SpinLead})).toContain('Added by hand');
    expect(show()).not.toContain('was @');
    expect(show({lead: {...lead, instagram: 'old_h', instagramFixed: 'ana_pets'} as SpinLead})).toContain('was @old_h');
  });
  it('the header X is a 44px tap target on the phone (M6)', () => {
    expect(show()).toMatch(/<button[^>]*aria-label="Close details"[^>]*class="[^"]*max-md:size-11/);
  });
  it('fix handle form and footer', () => {
    const h = show();
    expect(h).toContain('aria-label="Instagram handle"');
    expect(h).toContain('Saving clears a Wrong IG mark.');
    expect(h).toContain('Nothing is sent from Coop');
    expect(h).toContain('>Close</button>');
    expect(h).toContain('Log a contact');
  });
});

describe('Fix handle inside the dialog', () => {
  it('inline form: no inner title, no Cancel, input + Save + the hint', () => {
    const h = show();
    expect(h).not.toContain('Edit Instagram handle');
    expect(h).not.toContain('Cancel');
    expect(h).toContain('>Save</button>');
    expect(h).toContain('Saving clears a Wrong IG mark.');
    expect(h).not.toContain('The original stays on record');
  });
});
