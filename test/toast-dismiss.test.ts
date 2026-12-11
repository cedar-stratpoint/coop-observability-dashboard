// RET-19 fix wave M6: a toast with an action (Undo) never auto-dismisses; the others still do, oldest first.
import {describe, expect, it} from 'vitest';
import {dropAutoDismissed, type ToastItem} from '../components/analyst/toast-stack';

const t = (id: number, action = false): ToastItem => ({id, kind: 'ok', text: `t${id}`, ...(action ? {action: {label: 'Undo', onClick: () => {}}} : {})});

describe('dropAutoDismissed', () => {
  it('drops the oldest toast that has no action', () => {
    expect(dropAutoDismissed([t(1), t(2)]).map((x) => x.id)).toEqual([2]);
    expect(dropAutoDismissed([t(1, true), t(2), t(3)]).map((x) => x.id)).toEqual([1, 3]);
  });
  it('keeps every toast when all have an action', () => {
    expect(dropAutoDismissed([t(1, true), t(2, true)]).map((x) => x.id)).toEqual([1, 2]);
  });
  it('has nothing to drop in an empty list', () => {
    expect(dropAutoDismissed([])).toEqual([]);
  });
});
