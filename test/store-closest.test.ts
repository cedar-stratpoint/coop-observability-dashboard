import {describe, expect, it} from 'vitest';
import {closestStoreCodes} from '../src/store-suggest';

const stores = ['852', '850', '861', '815', '85', '8510', '1', '854'].map((code) => ({code}));

describe('closestStoreCodes', () => {
  it('offers the known codes one digit off, nearest first', () => {
    expect(closestStoreCodes('851', stores)).toEqual(['850', '852', '854']);
  });
  it('catches two swapped digits, never another length', () => {
    expect(closestStoreCodes('518', [{code: '158'}, {code: '815'}, {code: '5180'}])).toEqual(['158']);
  });
  it('is empty for a known code, letters or too short', () => {
    expect(closestStoreCodes('852', [{code: '852'}])).toEqual([]);
    expect(closestStoreCodes('abc', stores)).toEqual([]);
    expect(closestStoreCodes('8', stores)).toEqual([]);
  });
});
