// RET-32/33: the popover form keeps its title and Cancel; the inline variant (Lead details) drops both.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}})}));
vi.mock('@base-ui/react/popover', () => ({Popover: {}}));
vi.mock('@/src/spin-leads-actions', () => ({fixLeadInstagram: async () => ({ok: true, handle: null})}));
vi.mock('@/src/spin-leads-fix', async () => await import('../src/spin-leads-fix'));
vi.mock('@/src/customer-links', async () => await import('../src/customer-links'));
vi.mock('@/src/instagram', async () => await import('../src/instagram'));
vi.mock('@/src/lead-marks', async () => await import('../src/lead-marks'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
import {HandleEditForm} from '../components/analyst/handle-edit';
import type {SpinLead} from '../src/spin-leads-types';

const lead = {leadId: 'l1', name: 'Ana', email: 'a@x.com', instagram: 'ana', mobile: null, collectedAt: '2026-12-14T03:00:00Z'} as SpinLead;
describe('HandleEditForm variants', () => {
  it('default keeps title and Cancel', () => {
    const h = renderToStaticMarkup(<HandleEditForm lead={lead} onSaved={() => {}} onCancel={() => {}} compact />);
    expect(h).toContain('Edit Instagram handle');
    expect(h).toContain('Cancel');
  });
  it('inline has neither', () => {
    const h = renderToStaticMarkup(<HandleEditForm lead={lead} onSaved={() => {}} inline />);
    expect(h).not.toContain('Edit Instagram handle');
    expect(h).not.toContain('Cancel');
    expect(h).toContain('aria-label="Fix handle"');
  });
});
