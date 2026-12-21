// RET-33/34: the shared "Logged by the team" list: Delete follows canDeleteContact, `scroll` makes the list a named, focusable region.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}})}));
vi.mock('@/src/customer-contacts-actions', () => ({deleteContact: async () => ({ok: true})}));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/customer-contacts', async () => await import('../src/customer-contacts'));
import {ContactHistoryList} from '../components/analyst/contact-history-list';
import type {CustomerContact} from '../src/customer-contacts';

const row = (id: string, createdBy: string, outcome: CustomerContact['outcome'] = null): CustomerContact =>
  ({id, email: null, channel: 'instagram', note: '', replied: false, outcome, contactedAt: '2026-12-01T04:00:00.000Z', createdAt: '2026-12-01T04:00:00.000Z', createdBy}) as unknown as CustomerContact;

const html = (history: CustomerContact[], scroll = false) => renderToStaticMarkup(<ContactHistoryList history={history} viewer="me@x.com" scroll={scroll} />);
const deletes = (h: string) => (h.match(/Delete this contact/g) ?? []).length;

describe('ContactHistoryList', () => {
  it('renders one row per contact with the count', () => {
    const h = html([row('1', 'me@x.com'), row('2', 'me@x.com'), row('3', 'me@x.com')]);
    expect((h.match(/<li /g) ?? []).length).toBe(3);
    expect(h).toContain('Logged by the team (3)');
  });
  it('shows Delete for own rows and a teammate Customer row, not a teammate non-customer row', () => {
    expect(deletes(html([row('1', 'me@x.com')]))).toBe(1);
    expect(deletes(html([row('2', 'other@x.com', 'customer')]))).toBe(1);
    expect(deletes(html([row('3', 'other@x.com', 'liked')]))).toBe(0);
  });
  it('scroll adds the aria-label and tabIndex; default does not', () => {
    const on = html([row('1', 'me@x.com')], true);
    expect(on).toContain('aria-label="Logged by the team"');
    expect(on).toContain('tabindex="0"');
    expect(on).toContain('overflow-y-auto');
    const off = html([row('1', 'me@x.com')]);
    expect(off).not.toContain('tabindex');
    expect(off).not.toContain('overflow-y-auto');
  });
});
