// RET-32: the row actions Open IG / Email · Mark ▾ · ⋯ and the handle edit (save + Undo).
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/customer-contacts-actions', () => ({logContacts: async () => ({ok: true}), setAttempts: async () => ({ok: true}), undoAttempts: async () => ({ok: true}), removeCustomerTag: async () => ({ok: true})}));
vi.mock('@/src/spin-leads-actions', () => ({fixLeadInstagram: vi.fn(async () => ({ok: true, handle: null}))}));
vi.mock('@/src/person-identity', async () => await import('../src/person-identity'));
vi.mock('@/src/attempts-set', async () => await import('../src/attempts-set'));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/csv', async () => await import('../src/csv'));
vi.mock('@/src/customer-contacts', async () => await import('../src/customer-contacts'));
vi.mock('@/src/customer-links', async () => await import('../src/customer-links'));
vi.mock('@/src/instagram', async () => await import('../src/instagram'));
vi.mock('@/src/lead-order-match', async () => await import('../src/lead-order-match'));
vi.mock('@/src/pos-sales-compute', async () => await import('../src/pos-sales-compute'));
vi.mock('@/src/spin-leads-add', async () => await import('../src/spin-leads-add'));
vi.mock('@/src/spin-leads-fix', async () => await import('../src/spin-leads-fix'));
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
vi.mock('../components/analyst/use-bulk-selection', () => ({bulkLoggedToast: () => {}, useBulkSelection: () => ({selected: new Set()})}));
vi.mock('../components/analyst/contact-log-dialog', () => ({ContactLogDialog: () => null}));
vi.mock('../components/analyst/add-lead-dialog', () => ({AddLeadDialog: () => null}));
vi.mock('../components/analyst/pager-bar', () => ({PagerBar: () => null, usePageSize: () => [25, () => {}]}));
vi.mock('../components/analyst/pawsport-dialog', () => ({PawsportCardButton: () => null}));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}, push: () => {}})}));

import {LeadRowActions, markMenuItems, moreMenuItems} from '../components/analyst/leads-contacts';
import {handleSavedToast, submitHandle} from '../components/analyst/handle-edit';
import {copiedText, markOptions} from '../src/lead-marks';
import type {ContactStatus} from '../src/person-identity';
import type {SpinLead} from '../src/spin-leads-types';

const base = {pet: null, picky: null, prize: 'Free shipping', campaign: 'bgc', collectedAt: '2026-12-14T03:00:00Z'};
const ig = {...base, leadId: 'l1', name: 'Ana Cruz', email: 'ana@example.com', instagram: 'ana_pets', mobile: '09171234567'} as SpinLead;
const mailOnly = {...base, leadId: 'l2', name: 'Ben', email: 'ben@example.com', instagram: null, mobile: null} as SpinLead;
const none = {...base, leadId: 'l3', name: 'Cy', email: null, instagram: null, mobile: '09170000000'} as SpinLead;
const st = (state: ContactStatus['state'], customer = false): ContactStatus => ({state, lastAt: null, lastChannel: null, contacts: 1, attempts: 1, stop: false, lastReplyAt: null, customer, customerAt: null, streakAt: [], streakSetAt: null});
const noop = () => {};
const actions = (lead: SpinLead, status = st('not_contacted'), extra: Partial<Parameters<typeof LeadRowActions>[0]> = {}) =>
  renderToStaticMarkup(
    <LeadRowActions lead={lead} status={status} marks={markOptions({handle: lead.instagram, hasKey: true, status, logReady: true})} push={noop} onMark={noop} onRemoveCustomer={noop} {...extra} />,
  );

describe('RET-32 primary reach', () => {
  it('a lead with a handle: "Open IG" opens the profile in a new tab', () => {
    const html = actions(ig);
    expect(html).toMatch(/<a href="https:\/\/www\.instagram\.com\/ana_pets\/?" target="_blank" rel="noopener noreferrer"[^>]*aria-label="Open @ana_pets on Instagram"[^>]*>Open IG/);
    expect(html).not.toContain('mailto:');
  });
  it('no handle but an email: "Email" is a mailto link', () => {
    const html = actions(mailOnly);
    expect(html).toMatch(/<a href="mailto:ben@example.com"[^>]*aria-label="Email ben@example.com"[^>]*>Email/);
    expect(html).not.toContain('instagram.com');
  });
  it('neither: a disabled slot of the same width, not a link', () => {
    const html = actions(none);
    expect(html).not.toMatch(/<a /);
    expect(html).toMatch(/data-reach-slot[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-reach-slot/);
    const width = (h: string) => /class="([^"]*w-\[80px\][^"]*)"/.exec(h)?.[1];
    expect(width(html)).toBeTruthy();
    expect(width(actions(ig))).toBeTruthy();
  });
  it('a handle logged as wrong reads muted, with why on hover', () => {
    expect(actions(ig, st('invalid_handle'))).toMatch(/title="Logged as wrong handle"[^>]*text-muted-foreground|text-muted-foreground[^>]*title="Logged as wrong handle"/);
  });
  it('fits the 200px Actions column on one line: 80 + 70 + 28 with 4px gaps', () => {
    expect(actions(ig)).toContain('grid-cols-[80px_70px_28px]');
  });
  it('Mark ▾ and ⋯ are menu buttons named for the lead', () => {
    const html = actions(ig);
    expect(html).toMatch(/aria-label="Mark Ana Cruz"[^>]*aria-haspopup="menu"|aria-haspopup="menu"[^>]*aria-label="Mark Ana Cruz"/);
    expect(html).toContain('aria-label="More actions for Ana Cruz"');
  });
  it('phone card: every action is a 44px tap target', () => {
    const html = actions(ig, st('not_contacted'), {card: true});
    expect(html.match(/h-11|size-11/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain('grid-cols-[80px_70px_28px]');
  });
});

describe('RET-32 Mark menu', () => {
  it('lists Wrong IG, Private IG and Mark as customer, each with its colour icon', () => {
    const items = markMenuItems(markOptions({handle: 'ana', hasKey: true, status: st('not_contacted'), logReady: true}), {onMark: noop, onRemoveCustomer: noop});
    expect(items.map((i) => i.label)).toEqual(['Wrong IG', 'Private IG', 'Mark as customer']);
    expect(items.every((i) => !i.disabled && i.icon && i.iconClassName)).toBe(true);
  });
  it('an off mark is disabled with its reason as the hint', () => {
    const items = markMenuItems(markOptions({handle: null, hasKey: true, status: st('not_contacted'), logReady: true}), {onMark: noop, onRemoveCustomer: noop});
    expect(items[0]).toMatchObject({label: 'Wrong IG', disabled: true, hint: 'No Instagram handle'});
    expect(items[1]).toMatchObject({label: 'Private IG', disabled: true, hint: 'No Instagram handle'});
    const marked = markMenuItems(markOptions({handle: 'ana', hasKey: true, status: st('invalid_handle'), logReady: true}), {onMark: noop, onRemoveCustomer: noop});
    expect(marked[0]).toMatchObject({disabled: true, hint: 'Already marked'});
  });
  it('a tagged lead gets "Remove customer tag", which calls onRemoveCustomer', () => {
    const onMark = vi.fn();
    const onRemoveCustomer = vi.fn();
    const items = markMenuItems(markOptions({handle: 'ana', hasKey: true, status: st('contacted', true), logReady: true}), {onMark, onRemoveCustomer});
    expect(items[0]).toMatchObject({disabled: true, hint: 'Already a customer'});
    expect(items[2].label).toBe('Remove customer tag');
    items[2].onClick?.();
    expect(onRemoveCustomer).toHaveBeenCalledOnce();
    expect(onMark).not.toHaveBeenCalled();
  });
  it('picking a mark calls onMark with its kind', () => {
    const onMark = vi.fn();
    const items = markMenuItems(markOptions({handle: 'ana', hasKey: true, status: st('not_contacted'), logReady: true}), {onMark, onRemoveCustomer: noop});
    items.forEach((i) => i.onClick?.());
    expect(onMark.mock.calls).toEqual([['invalid_handle'], ['private_account'], ['customer']]);
  });
});

describe('RET-32 ⋯ menu', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('Copy email, Copy mobile, Edit handle, Details', () => {
    const items = moreMenuItems(ig, {push: noop, onEditHandle: noop, onDetails: noop});
    expect(items.map((i) => i.label)).toEqual(['Copy email', 'Copy mobile', 'Edit handle', 'Details']);
    expect(items.some((i) => i.disabled)).toBe(false);
  });
  it('a missing email or mobile is disabled; no handle reads "Add Instagram handle"', () => {
    const items = moreMenuItems(mailOnly, {push: noop, onEditHandle: noop, onDetails: noop});
    expect(items.find((i) => i.label === 'Copy mobile')?.disabled).toBe(true);
    expect(items.find((i) => i.label === 'Copy email')?.disabled).toBeFalsy();
    expect(items.map((i) => i.label)).toContain('Add Instagram handle');
  });
  it('no Details handler = no Details item; no edit handler (no lead id) = no handle item', () => {
    const labels = moreMenuItems(ig, {push: noop}).map((i) => i.label);
    expect(labels).toEqual(['Copy email', 'Copy mobile']);
  });
  it('Copy mobile copies and toasts the same text as the Contact cell', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', {clipboard: {writeText}});
    const push = vi.fn();
    await moreMenuItems(ig, {push}).find((i) => i.label === 'Copy mobile')?.onClick?.();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('09171234567');
    expect(push).toHaveBeenCalledWith({kind: 'ok', text: copiedText('mobile', '09171234567')});
  });
  it('Edit handle and Details call their handlers', () => {
    const onEditHandle = vi.fn();
    const onDetails = vi.fn();
    const items = moreMenuItems(ig, {push: noop, onEditHandle, onDetails});
    items.find((i) => i.label === 'Edit handle')?.onClick?.();
    items.find((i) => i.label === 'Details')?.onClick?.();
    expect(onEditHandle).toHaveBeenCalledOnce();
    expect(onDetails).toHaveBeenCalledOnce();
  });
});

describe('RET-32 handle edit', () => {
  it('an invalid handle is refused before anything is saved', async () => {
    const fix = vi.fn();
    const res = await submitHandle(ig, '@no spaces allowed!', fix);
    expect(res.ok).toBe(false);
    expect(fix).not.toHaveBeenCalled();
  });
  it('a lead without an id cannot be saved', async () => {
    const fix = vi.fn();
    const res = await submitHandle({...ig, leadId: undefined} as SpinLead, '@ana_new', fix);
    expect(res.ok).toBe(false);
    expect(fix).not.toHaveBeenCalled();
  });
  it('a valid handle saves via fixLeadInstagram', async () => {
    const fix = vi.fn(async () => ({ok: true as const, handle: 'ana_new'}));
    expect(await submitHandle(ig, '@ana_new', fix)).toEqual({ok: true, handle: 'ana_new'});
    expect(fix).toHaveBeenCalledWith('l1', '@ana_new');
  });
  it('the toast names the new handle; Undo restores the handle as it was (no fix → clears it)', async () => {
    const push = vi.fn();
    const refresh = vi.fn();
    const fix = vi.fn(async () => ({ok: true as const, handle: null}));
    handleSavedToast({before: ig, name: 'Ana Cruz', handle: 'ana_new', push, refresh, fix});
    const toast = push.mock.calls[0][0];
    expect(toast).toMatchObject({kind: 'ok', text: 'Handle for Ana Cruz saved as @ana_new', action: {label: 'Undo'}});
    toast.action.onClick();
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fix).toHaveBeenCalledWith('l1', '');
    expect(push).toHaveBeenLastCalledWith({kind: 'ok', text: 'Handle for Ana Cruz restored'});
  });
  it('Undo of an edit over an earlier fix puts that fix back', async () => {
    const push = vi.fn();
    const fix = vi.fn(async () => ({ok: true as const, handle: 'ana_old_fix'}));
    handleSavedToast({before: {...ig, instagramFixed: 'ana_old_fix'} as SpinLead, name: 'Ana', handle: 'ana_new', push, refresh: noop, fix});
    push.mock.calls[0][0].action.onClick();
    await vi.waitFor(() => expect(fix).toHaveBeenCalledWith('l1', '@ana_old_fix'));
  });
});
