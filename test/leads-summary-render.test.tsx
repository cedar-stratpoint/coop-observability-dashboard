// RET-30: the Event leads summary band renders the figures, the four Outreach rows are the filter buttons, and the event page's
// LeadCapture keeps its own tiles unless the caller turns them off (summary={false}).
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/src/leads-summary', async () => await import('../src/leads-summary'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
vi.mock('@/src/lead-order-match', async () => await import('../src/lead-order-match'));
vi.mock('@/src/pos-format', async () => await import('../src/pos-format'));
vi.mock('@/src/pos-sales-compute', async () => await import('../src/pos-sales-compute'));
vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/components/ui/native-select', () => ({NativeSelect: () => null}));
vi.mock('../components/analyst/pager-bar', () => ({PagerBar: () => null, usePageSize: () => [10, () => {}]}));
import {LeadsSummary} from '../components/analyst/leads-summary';
import {LeadCapture} from '../components/analyst/lead-capture';
import type {LeadsSummary as Summary} from '../src/leads-summary';
import type {SpinLead} from '../src/spin-leads-types';

const summary: Summary = {
  total: 136,
  toContact: 127,
  contacted: 9,
  replied: 3,
  customer: 2,
  instagram: 109,
  email: 99,
  mobile: 68,
  prizes: [{prize: 'Free treat pack', count: 28}, {prize: 'Try again', count: 27}],
};
const render = (active: Parameters<typeof LeadsSummary>[0]['active']) => renderToStaticMarkup(<LeadsSummary summary={summary} active={active} onBar={() => {}} />);

describe('LeadsSummary', () => {
  it('prints the headline, the one-line figures, the rows and the prizes', () => {
    const html = render(null);
    expect(html).toContain('127');
    expect(html).toContain('of 136 still to contact');
    expect(html).toMatch(/<b[^>]*>9<\/b> contacted/);
    expect(html).toMatch(/<b[^>]*>3<\/b> replied/);
    expect(html).toMatch(/<b[^>]*>2<\/b> bought/);
    for (const t of ['136 · 100%', '9 · 7%', '3 · 2%', '2 · 1%', '109 · 80%', '99 · 73%', '68 · 50%']) expect(html).toContain(t);
    expect(html).toContain('Outreach');
    expect(html).toContain('Can reach by');
    expect(html).toContain('Prizes given: Free treat pack 28, Try again 27');
    expect(html).toContain('data-tip="Contacted: 9 of 136 leads (7%)"');
  });

  it('has four Outreach buttons and none is pressed when nothing is filtered', () => {
    const html = render(null);
    expect(html.match(/<button/g)).toHaveLength(4);
    expect(html.match(/aria-pressed="true"/g)).toBeNull();
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(4);
  });

  it('presses only the active bar', () => {
    const html = render('replied');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>).)*Replied/);
  });

  it('Can reach by rows are images, not buttons', () => {
    const html = render(null);
    const imgs = html.match(/<div[^>]*role="img"[^>]*>/g) ?? [];
    expect(imgs).toHaveLength(3);
    expect(imgs.join('')).toContain('aria-label="Instagram: 109 of 136 leads (80%)"');
    expect(imgs.join('')).not.toContain('aria-pressed');
  });

  it('shows a dash when the log is unread', () => {
    const html = renderToStaticMarkup(<LeadsSummary summary={{...summary, toContact: null, contacted: null, replied: null, customer: null}} active={null} onBar={() => {}} />);
    expect(html).toContain('—');
    expect(html).not.toContain('127');
  });
});

describe('LeadCapture summary prop', () => {
  const leads = [{leadId: 'a', email: 'a@x.com', mobile: '0917', prize: 'Try again', collectedAt: '2026-12-14T10:00:00+08:00'}] as unknown as SpinLead[];
  it('renders the tiles by default (event page)', () => {
    const html = renderToStaticMarkup(<LeadCapture leads={leads} orders={4} />);
    expect(html).toContain('Leads per order');
    expect(html).toContain('Prizes given out');
  });
  it('omits the tiles and prize bars with summary={false}', () => {
    const html = renderToStaticMarkup(<LeadCapture leads={leads} orders={0} summary={false} list={<p>LIST</p>} />);
    expect(html).not.toContain('Leads per order');
    expect(html).not.toContain('Prizes given out');
    expect(html).toContain('LIST');
  });
});
