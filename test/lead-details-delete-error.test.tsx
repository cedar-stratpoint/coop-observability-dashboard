// I3: a failed history delete in Lead details is said in a role="status" line, as in the Log dialog (never silent). Hooks are
// stubbed with a tiny state store so the component can be called as a plain function, re-rendered, and its tree walked.
import {isValidElement, type ReactElement, type ReactNode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const store: {slots: unknown[]; i: number} = {slots: [], i: 0};
vi.mock('react', async (orig) => ({
  ...(await orig<typeof import('react')>()),
  useId: () => 'id',
  useRef: () => ({current: null}),
  useState: (v: unknown) => {
    const k = store.i++;
    if (!(k in store.slots)) store.slots[k] = v;
    return [store.slots[k], (n: unknown) => (store.slots[k] = n)];
  },
}));
vi.mock('react-dom', () => ({createPortal: (c: unknown) => c}));
vi.mock('../components/analyst/use-dialog-a11y', () => ({useDialogA11y: () => {}}));
vi.mock('../components/analyst/contact-history-list', () => ({ContactHistoryList: function HistoryStub() { return null; }}));
vi.mock('../components/analyst/handle-edit', () => ({HandleEditForm: () => null}));
vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));
vi.mock('@/src/spin-leads-add', async () => await import('../src/spin-leads-add'));
vi.mock('@/src/lead-order-match', async () => await import('../src/lead-order-match'));
vi.stubGlobal('document', {body: {}});

import {LeadDetailsDialog} from '../components/analyst/lead-details-dialog';
import type {SpinLead} from '../src/spin-leads-types';

type El = ReactElement<{role?: string; onDeleted?: (r: {ok: boolean; text: string}) => void; children?: ReactNode}>;
const all = (n: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(n)) n.forEach((c) => all(c, out));
  else if (isValidElement(n)) {
    out.push(n as El);
    all((n as El).props.children, out);
  }
  return out;
};
const text = (n: ReactNode): string => (Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' ? n : isValidElement(n) ? text((n as El).props.children) : '');

const lead = {leadId: 'l1', name: 'Ana', email: 'a@x.com', instagram: null, mobile: null, collectedAt: '2026-12-14T03:00:00Z'} as SpinLead;
const render = () => {
  store.i = 0;
  return all(LeadDetailsDialog({lead, history: [], viewer: 'me@x.com', voucher: undefined, match: undefined, onClose: () => {}, onLog: () => {}}) as ReactNode);
};

describe('Lead details: history delete feedback', () => {
  beforeEach(() => (store.slots = []));
  it('a failed delete shows its error in a role="status" line', () => {
    const history = render().find((e) => typeof e.type === 'function' && e.type.name === 'HistoryStub')!;
    expect(history.props.onDeleted).toBeTypeOf('function');
    history.props.onDeleted!({ok: false, text: 'Only the person who logged it can delete it.'});
    const status = render().filter((e) => e.props.role === 'status');
    expect(status.map((s) => text(s.props.children))).toContain('Only the person who logged it can delete it.');
  });
  it('no message before any delete', () => {
    expect(render().filter((e) => e.props.role === 'status')).toHaveLength(0);
  });
});
