// RET-31: the Event leads table is seven data columns, and the Lead and Contact cells are always two lines.
import {isValidElement, type ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/customer-contacts-actions', () => ({logContacts: async () => ({ok: true}), deleteContact: async () => ({ok: true}), setAttempts: async () => ({ok: true}), undoAttempts: async () => ({ok: true})}));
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
vi.mock('@/src/pawsport', async () => await import('../src/pawsport'));
vi.mock('@/components/analyst/leads-summary', () => ({LeadsSummary: () => null}));
vi.mock('@/components/analyst/info-tip', async () => await import('../components/analyst/info-tip'));
vi.mock('../components/analyst/status-checklist', () => ({StatusChecklist: () => null}));
vi.mock('../components/analyst/customer-profile', () => ({CopyButton: () => null}));
vi.mock('../components/analyst/filter-select', () => ({FilterSelect: () => null}));
vi.mock('../components/analyst/bulk-log-bar', () => ({BulkLogBar: () => null, BULK_BAR_BTN: ''}));
vi.mock('../components/analyst/use-bulk-selection', () => ({
  bulkLoggedToast: () => {},
  useBulkSelection: () => ({selected: new Set(), clear: () => {}, toggle: () => {}, toggleRange: () => {}, togglePage: () => {}, allOnPage: false, pageBox: undefined}),
}));
vi.mock('../components/analyst/contact-log-dialog', () => ({ContactLogDialog: () => null}));
vi.mock('@/src/spin-leads-actions', () => ({fixLeadInstagram: async () => ({ok: true, handle: null})}));
vi.mock('@/src/spin-leads-fix', async () => await import('../src/spin-leads-fix'));
vi.mock('@/src/customer-links', async () => await import('../src/customer-links'));
vi.mock('../components/analyst/add-lead-dialog', () => ({AddLeadDialog: () => null}));
vi.mock('../components/analyst/pager-bar', () => ({PagerBar: () => null, usePageSize: () => [25, () => {}]}));
vi.mock('../components/analyst/pawsport-dialog', () => ({PawsportCardButton: () => null}));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}, push: () => {}})}));

import {CopyValue, LeadsContacts} from '../components/analyst/leads-contacts';
import {copiedText} from '../src/lead-marks';
import {leadKey} from '../src/lead-order-match';
import type {ContactStatus} from '../src/person-identity';
import type {SpinLead} from '../src/spin-leads-types';

const base = {pet: 'Mimi', picky: null, prize: 'Free shipping', campaign: 'bgc-weekend', collectedAt: '2026-12-14T03:00:00Z'};
const full = {...base, leadId: 'l1', name: 'Ana Cruz', email: 'ana@example.com', instagram: 'ana_pets', mobile: '09171234567'} as SpinLead;
const bare = {...base, leadId: 'l2', name: null, email: 'solo@example.com', instagram: null, mobile: null} as SpinLead;
const wrong = {...base, leadId: 'l3', name: 'Ben', email: null, instagram: 'ben_wrong', mobile: '09170000000'} as SpinLead;
const st = (state: ContactStatus['state']): ContactStatus => ({state, lastAt: null, lastChannel: null, contacts: 1, attempts: 1, stop: false, lastReplyAt: null, customer: false, customerAt: null, streakAt: [], streakSetAt: null});

function render(leads: SpinLead[], statuses: Record<string, ContactStatus> = {}) {
  return renderToStaticMarkup(
    <LeadsContacts leads={leads} logRead data={{vouchers: {}, statuses, passports: {}, pawsportRead: {status: 'ok', incomplete: false}}} onLog={() => {}} />,
  );
}
/** The desktop table only (the phone cards repeat the cells). */
const table = (html: string) => html.slice(html.indexOf('<table'), html.indexOf('</table>'));
const cell = (html: string, kind: 'lead' | 'contact', i = 0) => [...table(html).matchAll(new RegExp(`<td[^>]*data-cell="${kind}"[^>]*>([\\s\\S]*?)</td>`, 'g'))][i][1];

describe('RET-31 columns', () => {
  it('the header has exactly the seven data columns, in order', () => {
    const ths = [...table(render([full])).matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    expect(ths).toEqual(['Status', 'Times contacted', 'Lead', 'Contact', 'Actions', 'Prize', 'Collected']);
  });
  it('a fixed layout with one col per column (checkbox + 7)', () => {
    const t = table(render([full]));
    expect(t).toMatch(/<table class="[^"]*table-fixed/);
    expect(t).not.toContain('w-max');
    expect(t.match(/<col\b/g)).toHaveLength(8);
  });
  it('fits a 1280px window: the fixed columns leave Lead at least 190px of the ~1135px table, Prize 150px', () => {
    const cols = [...table(render([full])).matchAll(/<col(?: class="([^"]*)")?\/>/g)].map((m) => m[1] ?? '');
    const px = cols.map((c) => (c === 'w-10' ? 40 : c === 'w-20' ? 80 : Number(/w-\[(\d+)px\]/.exec(c)?.[1] ?? NaN)));
    expect(cols[3]).toBe(''); // Lead takes the slack
    expect(px[6]).toBeGreaterThanOrEqual(150); // Prize
    const fixed = px.filter((n) => !Number.isNaN(n)).reduce((a, b) => a + b, 0);
    expect(1135 - fixed).toBeGreaterThanOrEqual(190);
  });
  it('Pet, Website and Bought at booth are not in the row', () => {
    const t = table(render([full]));
    expect(t).not.toContain('Mimi');
    expect(t).not.toMatch(/Website|Bought at booth|No email to check/);
  });
});

describe('RET-31 Lead cell', () => {
  it('two lines: the name links to Instagram, the @handle under it with the pencil', () => {
    const c = cell(render([full]), 'lead');
    expect(c).toContain('grid-rows-[22px_22px]');
    expect(c).toMatch(/<a href="https:\/\/www\.instagram\.com\/ana_pets\/?" target="_blank"[^>]*>Ana Cruz<\/a>/);
    expect(c).toMatch(/>@ana_pets<\/a>/);
    expect(c).toContain('aria-label="Edit Instagram handle for Ana Cruz"');
  });
  it('no name = a muted dash; no handle = "No handle" and an Add pencil, still two lines', () => {
    const c = cell(render([bare]), 'lead');
    expect(c).toContain('grid-rows-[22px_22px]');
    expect(c).toContain('>—</span>');
    expect(c).toContain('No handle');
    expect(c).toContain('aria-label="Add Instagram handle for solo@example.com"');
  });
  it('a handle logged as wrong is struck through, with why on hover', () => {
    const c = cell(render([wrong], {[leadKey(wrong)]: st('invalid_handle')}), 'lead');
    expect(c).toMatch(/<a [^>]*title="Logged as wrong handle"[^>]*line-through[^>]*>@ben_wrong<\/a>|<a [^>]*line-through[^>]*title="Logged as wrong handle"[^>]*>@ben_wrong<\/a>/);
  });
  it('a handle not logged as wrong is not struck', () => {
    expect(cell(render([full]), 'lead')).not.toContain('line-through');
  });
});

describe('RET-31 Contact cell', () => {
  it('line 1 the email, line 2 the mobile, each a copy button', () => {
    const c = cell(render([full]), 'contact');
    expect(c).toContain('grid-rows-[22px_22px]');
    expect(c).toMatch(/<button type="button" title="ana@example.com" aria-label="Copy email ana@example.com"[^>]*>ana@example.com<\/button>/);
    expect(c).toMatch(/aria-label="Copy mobile 09171234567"[^>]*tabular-nums[^>]*>09171234567<\/button>/);
    expect(c.indexOf('Copy email')).toBeLessThan(c.indexOf('Copy mobile'));
  });
  it('a missing value is a muted dash, not a button', () => {
    const c = cell(render([bare]), 'contact');
    expect(c).toContain('Copy email solo@example.com');
    expect(c).not.toContain('Copy mobile');
    expect(c).toContain('<span class="text-muted-foreground">—</span>');
    expect(c.match(/<button/g)).toHaveLength(1);
  });
});

describe('RET-31 CopyValue', () => {
  afterEach(() => vi.unstubAllGlobals());
  const click = (el: unknown) => {
    expect(isValidElement(el)).toBe(true);
    return (el as ReactElement<{onClick: () => Promise<void> | void}>).props.onClick();
  };

  it('writes the value to the clipboard and toasts copiedText', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', {clipboard: {writeText}});
    const push = vi.fn();
    await click(CopyValue({kind: 'mobile', value: '09171234567', push}));
    expect(writeText).toHaveBeenCalledWith('09171234567');
    expect(push).toHaveBeenCalledWith({kind: 'ok', text: copiedText('09171234567')});
  });
  it('a refused clipboard says so', async () => {
    vi.stubGlobal('navigator', {clipboard: {writeText: vi.fn(async () => { throw new Error('denied'); })}});
    const push = vi.fn();
    await click(CopyValue({kind: 'email', value: 'a@b.co', push}));
    expect(push).toHaveBeenCalledWith({kind: 'error', text: 'Copy blocked; select the text instead'});
  });
  it('no clipboard at all (not a secure page) says so too', async () => {
    vi.stubGlobal('navigator', {});
    const push = vi.fn();
    await click(CopyValue({kind: 'email', value: 'a@b.co', push}));
    expect(push).toHaveBeenCalledWith({kind: 'error', text: 'Copy blocked; select the text instead'});
  });
});

describe('RET-31 Prize cell', () => {
  it('names the event under the prize; a lead added with no event reads "Added by hand", not its key', () => {
    const hand = {...full, leadId: 'l9', email: 'h@example.com', instagram: null, campaign: 'added-by-hand', addedBy: 'a@b.co'} as SpinLead;
    const t = table(render([full, hand]));
    expect(t).toMatch(/>Free shipping<\/span><span[^>]*>bgc-weekend<\/span>/);
    expect(t).toMatch(/>Added by hand<\/span><\/div><\/td>/);
    expect(t).not.toContain('>added-by-hand<');
  });
});

describe('RET-31 Customer tag on the name line', () => {
  it('the table shows just "Customer" (date in the tooltip) so the name keeps its room; the phone card keeps the date', () => {
    const cust = {...st('contacted'), customer: true, customerAt: '2026-12-18T04:00:00Z'};
    const html = render([full], {[leadKey(full)]: cust});
    const c = cell(html, 'lead');
    expect(c).toMatch(/<span class="[^"]*flex-none[^"]*"><button[^>]*aria-label="Customer since Dec 18"[^>]*>.*?Customer<\/button>/);
    expect(c).not.toContain('Customer · Dec 18');
    expect(c).toMatch(/<a [^>]*class="[^"]*min-w-0 truncate[^"]*"[^>]*>Ana Cruz<\/a>/);
    expect(html.slice(html.indexOf('</table>'))).toContain('Customer · Dec 18');
  });
});

describe('RET-31 phone card tap targets', () => {
  /** The phone cards only (after the desktop table). */
  const cards = (html: string) => html.slice(html.indexOf('</table>'));
  it('on the card every link and button in the Lead and Contact lines is 44px tall; the table keeps 22px lines', () => {
    const html = render([full]);
    const c = cards(html);
    expect(c).toMatch(/<a [^>]*class="[^"]*leading-\[44px\][^"]*"[^>]*>Ana Cruz<\/a>/);
    expect(c).toMatch(/<a [^>]*class="[^"]*leading-\[44px\][^"]*"[^>]*>@ana_pets<\/a>/);
    expect(c).toMatch(/aria-label="Copy email ana@example.com" class="[^"]*leading-\[44px\]/);
    expect(c).toMatch(/aria-label="Copy mobile 09171234567" class="[^"]*leading-\[44px\]/);
    expect(c).toMatch(/aria-label="Edit Instagram handle for Ana Cruz"[^>]*class="[^"]*size-11/);
    expect(c).not.toContain('grid-rows-[22px_22px]');
    const t = table(html);
    expect(t).not.toContain('leading-[44px]');
    expect(t).not.toContain('size-11');
    expect(t.match(/grid-rows-\[22px_22px\]/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('I2 phone card contact lines', () => {
  const cards = (html: string) => html.slice(html.indexOf('</table>'));
  it('only the contact lines with a value; no "—" taking a 44px line', () => {
    const noMobile = {...full, mobile: null} as SpinLead;
    const c = cards(render([noMobile]));
    expect(c).toContain('aria-label="Copy email ana@example.com"');
    expect(c).not.toContain('Copy mobile');
    expect(c).not.toContain('>—<');
    expect(c).not.toContain('No email or mobile');
  });
  it('neither email nor mobile: one muted 22px "No email or mobile" line', () => {
    const none = {...full, email: null, mobile: null} as SpinLead;
    const html = render([none]);
    const c = cards(html);
    expect(c).toMatch(/<span class="[^"]*h-\[22px\][^"]*text-muted-foreground[^"]*">No email or mobile<\/span>/);
    expect(c.match(/No email or mobile/g)?.length).toBe(1);
    expect(c).not.toContain('>—<');
    // The table keeps its fixed two lines with "—".
    expect(cell(html, 'contact').match(/>—</g)?.length).toBe(2);
  });
  it('the card no longer carries a Website line (Lead details only)', () => {
    expect(cards(render([full]))).not.toContain('Website:');
  });
});

