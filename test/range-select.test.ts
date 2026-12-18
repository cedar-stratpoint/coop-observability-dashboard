import {describe, expect, it} from 'vitest';
import {clickIntent, rangeSelect, rowIntent, shouldBlockTextSelect} from '../src/range-select';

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
    expect(shouldBlockTextSelect(mods({shiftKey: true}), false)).toBe(true);
    expect(shouldBlockTextSelect(mods({shiftKey: true}), true)).toBe(false);
    expect(shouldBlockTextSelect(mods(), false)).toBe(false);
    expect(shouldBlockTextSelect(mods({metaKey: true}), false)).toBe(false);
  });
});
