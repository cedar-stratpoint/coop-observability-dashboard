import {describe, expect, it} from 'vitest';
import {clickIntent, rangeSelect, rowIntent, rowSelectHandlers, rowTarget, shouldBlockTextSelect} from '../src/range-select';

const keys = ['a', 'b', 'c', 'd', 'e', 'f'];
const set = (...k: string[]) => new Set(k);
const mods = (o: Partial<{shiftKey: boolean; metaKey: boolean; ctrlKey: boolean}> = {}) => ({shiftKey: false, metaKey: false, ctrlKey: false, ...o});

describe('rangeSelect', () => {
  it('selects anchor to clicked', () => expect(rangeSelect(set(), keys, 'b', 'e')).toEqual(set('b', 'c', 'd', 'e')));
  it('works in reverse', () => expect(rangeSelect(set(), keys, 'e', 'b')).toEqual(set('b', 'c', 'd', 'e')));
  it('unselects the range when the clicked row is selected', () => expect(rangeSelect(set('b', 'c', 'd', 'e'), keys, 'b', 'e')).toEqual(set()));
  it('toggles only the clicked row with no anchor', () => expect(rangeSelect(set('a'), keys, null, 'c')).toEqual(set('a', 'c')));
  it('toggles only the clicked row when the anchor left the page', () => expect(rangeSelect(set(), keys, 'zz', 'c')).toEqual(set('c')));
  it('never adds a key left out of keys', () => expect(rangeSelect(set(), ['a', 'c', 'e'], 'a', 'e')).toEqual(set('a', 'c', 'e')));
  it('keeps rows outside the range as they were', () => expect(rangeSelect(set('a', 'f'), keys, 'b', 'd')).toEqual(set('a', 'b', 'c', 'd', 'f')));
  it('does not mutate the input', () => {
    const s = set('a');
    rangeSelect(s, keys, 'b', 'd');
    expect(s).toEqual(set('a'));
  });
});

describe('clickIntent', () => {
  it('box', () => {
    expect(clickIntent(mods({shiftKey: true}), 'box')).toBe('range');
    expect(clickIntent(mods(), 'box')).toBe('toggle');
  });
  it('row', () => {
    expect(clickIntent(mods({metaKey: true}), 'row')).toBe('toggle');
    expect(clickIntent(mods({ctrlKey: true}), 'row')).toBe('toggle');
    expect(clickIntent(mods({shiftKey: true}), 'row')).toBe('range');
    expect(clickIntent(mods(), 'row')).toBe('none');
  });
  it('control', () => {
    expect(clickIntent(mods({metaKey: true}), 'control')).toBe('none');
    expect(clickIntent(mods({shiftKey: true}), 'control')).toBe('none');
  });
});

describe('rowIntent', () => {
  it('maps a click inside a control to none, else the row intent', () => {
    expect(rowIntent(mods({shiftKey: true}), true)).toBe('none');
    expect(rowIntent(mods({metaKey: true}), true)).toBe('none');
    expect(rowIntent(mods({shiftKey: true}), false)).toBe('range');
    expect(rowIntent(mods({ctrlKey: true}), false)).toBe('toggle');
    expect(rowIntent(mods(), false)).toBe('none');
  });
});

describe('shouldBlockTextSelect', () => {
  it('blocks shift+mousedown on row whitespace only', () => {
    expect(shouldBlockTextSelect(mods({shiftKey: true}), 'row')).toBe(true);
    expect(shouldBlockTextSelect(mods({shiftKey: true}), 'control')).toBe(false);
    expect(shouldBlockTextSelect(mods(), 'row')).toBe(false);
    expect(shouldBlockTextSelect(mods({metaKey: true}), 'row')).toBe(false);
  });
});

// A stand-in for a DOM element: `closest` answers the selectors a real row would (no DOM in the node test env).
const el = (matches: string[]) => ({closest: (sel: string) => (sel.split(',').some((x) => matches.includes(x.trim())) ? {} : null)});
const BOX = el(['input', 'input[type=checkbox]']);
const NUMBER = el(['input']);
const LINK = el(['a']);
const CELL = el([]);

describe('rowTarget', () => {
  it('tells the row checkbox from other controls and row whitespace', () => {
    expect(rowTarget(BOX as unknown as EventTarget)).toBe('box');
    expect(rowTarget(NUMBER as unknown as EventTarget)).toBe('control');
    expect(rowTarget(LINK as unknown as EventTarget)).toBe('control');
    expect(rowTarget(CELL as unknown as EventTarget)).toBe('row');
  });
});

describe('shouldBlockTextSelect on the row checkbox (M1)', () => {
  it('blocks shift+mousedown on the row checkbox too, keeps other controls native', () => {
    expect(shouldBlockTextSelect(mods({shiftKey: true}), 'box')).toBe(true);
    expect(shouldBlockTextSelect(mods({shiftKey: true}), 'row')).toBe(true);
    expect(shouldBlockTextSelect(mods({shiftKey: true}), 'control')).toBe(false);
    expect(shouldBlockTextSelect(mods(), 'box')).toBe(false);
  });
  it('the row mousedown handler prevents the default on a shift+mousedown on the checkbox, not on the Attempts input or a link', () => {
    const h = rowSelectHandlers(() => {}, () => {});
    const down = (target: object, shiftKey = true) => {
      let prevented = false;
      h.onMouseDown({...mods({shiftKey}), target: target as unknown as EventTarget, preventDefault: () => (prevented = true)});
      return prevented;
    };
    expect(down(BOX)).toBe(true);
    expect(down(CELL)).toBe(true);
    expect(down(NUMBER)).toBe(false);
    expect(down(LINK)).toBe(false);
    expect(down(BOX, false)).toBe(false);
  });
});
