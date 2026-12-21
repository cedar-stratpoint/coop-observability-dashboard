// RET-25: the Log button is gone from Event leads; the status chip is the way into the Log dialog.
import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/customer-contacts-actions', () => ({logContacts: async () => ({ok: true}), deleteContact: async () => ({ok: true}), setAttempts: async () => ({ok: true})}));
vi.mock('@/src/person-identity', async () => await import('../src/person-identity'));
vi.mock('@/src/attempts-set', async () => await import('../src/attempts-set'));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/csv', async () => await import('../src/csv'));
vi.mock('@/src/customer-contacts', async () => await import('../src/customer-contacts'));
vi.mock('@/src/instagram', async () => await import('../src/instagram'));
vi.mock('@/src/lead-order-match', async () => await import('../src/lead-order-match'));
vi.mock('@/src/pos-sales-compute', async () => await import('../src/pos-sales-compute'));
vi.mock('@/src/spin-leads-add', async () => await import('../src/spin-leads-add'));
vi.mock('@/src/spin-leads-sync', async () => await import('../src/spin-leads-sync'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
vi.mock('@/src/spin-voucher', async () => await import('../src/spin-voucher'));
vi.mock('@/src/lead-status-filter', async () => await import('../src/lead-status-filter'));
vi.mock('@/src/leads-summary', async () => await import('../src/leads-summary'));
vi.mock('@/src/lead-marks', async () => await import('../src/lead-marks'));
vi.mock('@/components/analyst/leads-summary', () => ({LeadsSummary: () => null}));
vi.mock('../components/analyst/status-checklist', () => ({StatusChecklist: () => null}));
vi.mock('../components/analyst/customer-profile', () => ({CopyButton: () => null}));
vi.mock('@/components/analyst/info-tip', () => ({InfoTip: () => null}));
vi.mock('@/auth', async () => await import('../auth'));
vi.mock('../components/analyst/filter-select', () => ({FilterSelect: () => null}));
vi.mock('../components/analyst/bulk-log-bar', () => ({BulkLogBar: () => null, BULK_BAR_BTN: ''}));
vi.mock('../components/analyst/use-bulk-selection', () => ({bulkLoggedToast: () => {}, useBulkSelection: () => ({})}));
vi.mock('../components/analyst/contact-log-dialog', () => ({ContactLogDialog: () => null}));
vi.mock('@/src/spin-leads-actions', () => ({fixLeadInstagram: async () => ({ok: true, handle: null})}));
vi.mock('@/src/spin-leads-fix', async () => await import('../src/spin-leads-fix'));
vi.mock('@/src/customer-links', async () => await import('../src/customer-links'));
vi.mock('../components/analyst/add-lead-dialog', () => ({AddLeadDialog: () => null}));
vi.mock('@/components/analyst/pagination', async () => await import('../components/analyst/pagination'));
vi.mock('@/components/ui/native-select', async () => await import('../components/ui/native-select'));
vi.mock('@/components/ui/filter-select', async () => await import('../components/ui/filter-select'));
vi.mock('@/src/pos-format', async () => await import('../src/pos-format'));
vi.mock('@/src/pawsport', async () => await import('../src/pawsport'));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}, push: () => {}})}));
import {LeadRowActions, StatusChip} from '../components/analyst/leads-contacts';
import type {ContactStatus} from '../src/person-identity';
import type {SpinLead} from '../src/spin-leads-types';

const status = {state: 'not_contacted'} as unknown as ContactStatus;
const lead = {leadId: 'l1', name: 'Ana', email: 'ana@x.com', instagram: 'ana', mobile: '0917'} as unknown as SpinLead;

describe('status chip opens Log', () => {
  it('with onLog it is a button with a chevron', () => {
    const html = renderToStaticMarkup(<StatusChip status={status} onLog={() => {}} name="Ana" />);
    expect(html).toMatch(/^<button/);
    expect(html).toMatch(/aria-label="[^"]*Log a contact with Ana"/);
    expect(html).toContain('data-chip-chevron');
  });
  it('without onLog it is a plain span, no chevron', () => {
    const html = renderToStaticMarkup(<StatusChip status={status} name="Ana" />);
    expect(html).toMatch(/^<span/);
    expect(html).not.toContain('data-chip-chevron');
  });
});

describe('the Log button is gone', () => {
  it('row actions have no Log button', () => {
    const html = renderToStaticMarkup(<LeadRowActions lead={lead} status={status} marks={[]} push={() => {}} onMark={() => {}} onRemoveCustomer={() => {}} />);
    expect(html).not.toContain('Log a contact');
    expect(html).not.toContain('>Log<');
  });
  it('leads-view no longer uses LogButton', () => {
    expect(readFileSync('components/analyst/leads-view.tsx', 'utf8')).not.toContain('LogButton');
  });
});
