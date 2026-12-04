// BHR-13 review: a dialog that opens takes focus into itself unless its content already focused something inside (BHR-11 focuses its first field).
import {describe, expect, it, vi} from 'vitest';

import {focusInto} from '../components/analyst/dialog-focus';

const fakePanel = (inside: unknown[]) => { const focus = vi.fn(); return {focus, contains: (el: unknown) => inside.includes(el)} as unknown as HTMLElement & {focus: ReturnType<typeof vi.fn>}; };

describe('focusInto', () => {
  it('focus left on the opener behind the dialog moves to the panel', () => {
    const opener = {}, panel = fakePanel([]);
    focusInto(panel, opener as Element);
    expect(panel.focus).toHaveBeenCalledWith({preventScroll: true});
  });
  it('focus already inside (the BHR-11 field) is kept', () => {
    const field = {}, panel = fakePanel([field]);
    focusInto(panel, field as Element);
    expect(panel.focus).not.toHaveBeenCalled();
  });
  it('no panel: nothing happens', () => expect(() => focusInto(null, null)).not.toThrow());
});
