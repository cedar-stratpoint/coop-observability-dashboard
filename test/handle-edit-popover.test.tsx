// M4 / M5: the handle popover is named by its title, and it cannot close while a save is in flight (a failed save would
// otherwise set its error on an unmounted form, unseen). Hooks are stubbed so components run as plain functions.
import {isValidElement, type ReactElement, type ReactNode} from 'react';
import {describe, expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({first: undefined as unknown}));
vi.mock('react', async (orig) => {
  const R = await orig<typeof import('react')>();
  let n = 0;
  return {
    ...R,
    useId: () => 'tid',
    useRef: (v: unknown) => ({current: v ?? null}),
    useEffect: () => {},
    useState: (v: unknown) => [n++ === 0 && state.first !== undefined ? state.first : v, () => {}],
    useTransition: () => [false, (fn: () => unknown) => fn()],
  };
});
vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('next/navigation', () => ({useRouter: () => ({refresh: () => {}})}));
vi.mock('@base-ui/react/popover', () => ({Popover: {Root: function Root(p: {children?: ReactNode}) { return p.children; }, Portal: (p: {children?: unknown}) => p.children, Positioner: (p: {children?: unknown}) => p.children, Popup: function Popup(p: {children?: ReactNode}) { return p.children; }}}));
const fx = vi.hoisted(() => ({resolve: (_r: {ok: boolean; error?: string; handle?: string | null}) => {}}));
vi.mock('@/src/spin-leads-actions', () => ({fixLeadInstagram: () => new Promise((r) => (fx.resolve = r))}));
vi.mock('@/src/spin-leads-fix', async () => await import('../src/spin-leads-fix'));
vi.mock('@/src/customer-links', async () => await import('../src/customer-links'));
vi.mock('@/src/lead-marks', async () => await import('../src/lead-marks'));
vi.mock('@/src/spin-leads-types', async () => await import('../src/spin-leads-types'));

vi.stubGlobal('Node', class {});
import {HandleEditForm, HandleEditPopover} from '../components/analyst/handle-edit';
import type {SpinLead} from '../src/spin-leads-types';

type El = ReactElement<Record<string, unknown> & {children?: ReactNode}>;
const all = (n: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(n)) n.forEach((c) => all(c, out));
  else if (isValidElement(n)) {
    out.push(n as El);
    all((n as El).props.children, out);
  }
  return out;
};
const named = (els: El[], name: string) => els.find((e) => typeof e.type === 'function' && (e.type as {name?: string}).name === name)!;

const lead = {leadId: 'l1', name: 'Ana', email: 'a@x.com', instagram: 'ana', mobile: null, collectedAt: '2026-12-14T03:00:00Z'} as SpinLead;
const anchor = {isConnected: false, contains: () => false, focus: () => {}} as unknown as HTMLElement;

describe('HandleEditPopover', () => {
  const tree = (onClose = vi.fn()) => all(HandleEditPopover({lead, anchor, onClose, onSaved: () => {}}) as ReactNode);
  it('the popup (role=dialog) is labelled by the form title', () => {
    const els = tree();
    const form = named(els, 'HandleEditForm');
    expect(named(els, 'Popup').props['aria-labelledby']).toBe(form.props.titleId);
    expect(form.props.titleId).toBeTruthy();
  });
  it('ignores Esc / outside press / Cancel while a save is pending; closes once it is not', () => {
    const onClose = vi.fn();
    const els = tree(onClose);
    const busy = named(els, 'HandleEditForm').props.busyRef as {current: boolean};
    const openChange = named(els, 'Root').props.onOpenChange as (o: boolean, d: {reason: string}) => void;
    const cancel = named(els, 'HandleEditForm').props.onCancel as () => void;
    busy.current = true;
    openChange(false, {reason: 'escape-key'});
    openChange(false, {reason: 'outside-press'});
    cancel();
    expect(onClose).not.toHaveBeenCalled();
    busy.current = false;
    openChange(false, {reason: 'escape-key'});
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('HandleEditForm save marks itself busy', () => {
  it('busyRef is true while the save is in flight and false after, even when it fails', async () => {
    state.first = '@ana_new';
    const busyRef = {current: false};
    const els = all(HandleEditForm({lead, onSaved: () => {}, onCancel: () => {}, compact: true, busyRef}) as ReactNode);
    const form = els.find((e) => e.type === 'form')!;
    (form.props.onSubmit as (e: {preventDefault: () => void}) => void)({preventDefault: () => {}});
    expect(busyRef.current).toBe(true);
    fx.resolve({ok: false, error: 'nope'});
    await new Promise((r) => setTimeout(r, 0));
    expect(busyRef.current).toBe(false);
  });
});
