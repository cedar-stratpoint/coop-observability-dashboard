// RET-33 fix: Escape closes the dialog wherever focus is, and focus goes back to the given opener (the ⋯ button), not to <body>.
import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('react', async (orig) => ({...(await orig<typeof import('react')>()), useEffect: (fn: () => void | (() => void)) => void effects.push(fn)}));
const effects: Array<() => void | (() => void)> = [];

import {useDialogA11y} from '../components/analyst/use-dialog-a11y';

const setup = (activeElement: unknown) => {
  const listeners: Array<{type: string; fn: (e: unknown) => void; capture: unknown}> = [];
  vi.stubGlobal('document', {
    activeElement,
    addEventListener: (type: string, fn: (e: unknown) => void, capture: unknown) => listeners.push({type, fn, capture}),
    removeEventListener: () => {},
  });
  return listeners;
};
afterEach(() => {
  effects.length = 0;
  vi.unstubAllGlobals();
});

describe('useDialogA11y', () => {
  it('Escape closes with focus on <body>, via a capture listener', () => {
    const listeners = setup({tagName: 'BODY'});
    const onClose = vi.fn();
    useDialogA11y({current: null}, onClose);
    effects.forEach((e) => e());
    const key = listeners.find((l) => l.type === 'keydown')!;
    expect(key.capture).toBe(true);
    key.fn({key: 'Escape'});
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('on close focus returns to returnTo, not to the stale active element', () => {
    setup({tagName: 'BODY', isConnected: true, focus: vi.fn()});
    const focus = vi.fn();
    const opener = {isConnected: true, focus} as unknown as HTMLElement;
    useDialogA11y({current: null}, () => {}, opener);
    const cleanups = effects.map((e) => e()).filter((c): c is () => void => typeof c === 'function');
    cleanups.forEach((c) => c());
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
