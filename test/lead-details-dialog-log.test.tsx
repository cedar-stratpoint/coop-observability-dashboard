// RET-33: "Log a contact" in Lead details calls the handler that closes the details and opens the Log dialog. Hooks are stubbed so
// the component can be called as a plain function and its element tree walked (no DOM library in this repo).
import {isValidElement, type ReactElement, type ReactNode} from 'react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react', async (orig) => ({...(await orig<typeof import('react')>()), useId: () => 'id', useRef: () => ({current: null}), useState: (v: unknown) => [v, () => {}]}));
vi.mock('react-dom', () => ({createPortal: (c: unknown) => c}));
vi.mock('../components/analyst/use-dialog-a11y', () => ({useDialogA11y: () => {}}));
vi.mock('../components/analyst/contact-history-list', () => ({ContactHistoryList: () => null}));
vi.mock('../components/analyst/handle-edit', () => ({HandleEditForm: () => null}));
vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
vi.mock('@/src/spin-leads-add', async () => await import('../src/spin-leads-add'));
vi.mock('@/src/lead-order-match', async () => await import('../src/lead-order-match'));
vi.stubGlobal('document', {body: {}});

import {LeadDetailsDialog} from '../components/analyst/lead-details-dialog';
import type {SpinLead} from '../src/spin-leads-types';

type El = ReactElement<{onClick?: () => void; children?: ReactNode}>;
const buttons = (n: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(n)) n.forEach((c) => buttons(c, out));
  else if (isValidElement(n)) {
    const el = n as El;
    if (el.type === 'button') out.push(el);
    buttons(el.props.children, out);
  }
  return out;
};
const text = (n: ReactNode): string => (Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' ? n : isValidElement(n) ? text((n as El).props.children) : '');

describe('Lead details: Log a contact', () => {
  it('Log a contact calls onLog, Close calls onClose', () => {
    const onLog = vi.fn();
    const onClose = vi.fn();
    const lead = {leadId: 'l1', name: 'Ana', email: 'a@x.com', instagram: null, mobile: null, collectedAt: '2026-12-14T03:00:00Z'} as SpinLead;
    const tree = LeadDetailsDialog({lead, history: [], viewer: null, voucher: undefined, match: undefined, onClose, onLog}) as ReactNode;
    const btns = buttons(tree);
    btns.find((b) => text(b.props.children) === 'Log a contact')!.props.onClick!();
    btns.find((b) => text(b.props.children) === 'Close')!.props.onClick!();
    expect(onLog).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
