import {describe, expect, it} from 'vitest';
import {parseWrittenTotal, reconcile} from '../src/review-workbench';

describe('parseWrittenTotal', () => {
  it('reads what a reviewer types from the TOTAL box', () => {
    expect(parseWrittenTotal('129,870')).toBe(129870);
    expect(parseWrittenTotal('₱ 129,870.50')).toBe(129870.5);
    expect(parseWrittenTotal(' 4500 ')).toBe(4500);
  });
  it('is null for empty or not a number', () => {
    expect(parseWrittenTotal('')).toBeNull();
    expect(parseWrittenTotal('   ')).toBeNull();
    expect(parseWrittenTotal('abc')).toBeNull();
    expect(parseWrittenTotal('-5')).toBeNull();
  });
  it('agrees with reconcile on page 79 (₱556 off)', () => {
    expect(reconcile(130426, '129,870')).toEqual({state: 'off', diff: 556});
  });
});
