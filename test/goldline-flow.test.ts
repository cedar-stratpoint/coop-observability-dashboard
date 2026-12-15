import {describe, expect, it} from 'vitest';
import {nextStep} from '../src/goldline-flow';

const counts = (c: Partial<{uploads: number; skus: number; writtenIn: number; flags: number}>) => ({uploads: 0, skus: 0, writtenIn: 0, flags: 0, ...c});

describe('nextStep (Upload › SKU linking › Reconcile › Flags › Inventory)', () => {
  it('stays quiet while the page still has its own work', () => {
    expect(nextStep('uploads', counts({uploads: 3, skus: 5}))).toBeNull();
    expect(nextStep('skus', counts({skus: 1}))).toBeNull();
    expect(nextStep('skus', counts({writtenIn: 2}))).toBeNull();
    expect(nextStep('flags', counts({flags: 4}))).toBeNull();
  });

  it('sends a finished review to SKU linking with its count', () => {
    const next = nextStep('uploads', counts({skus: 9, writtenIn: 3, flags: 20}));
    expect(next?.step).toBe('skus');
    expect(next?.href).toBe('/stock/skus');
    expect(next?.label).toBe('Next: SKU linking · 12 to link');
    expect(next?.hint).toBe('9 Watsons SKUs and 3 written-in products to link, so their sales count. Opens SKU linking.');
  });

  it('skips steps with nothing to do, but never skips Reconcile', () => {
    expect(nextStep('uploads', counts({flags: 5}))?.step).toBe('reconcile');
    expect(nextStep('skus', counts({}))?.step).toBe('reconcile');
  });

  it('Reconcile always points on: to Flags with work, else Inventory', () => {
    expect(nextStep('reconcile', counts({flags: 23}))?.label).toBe('Next: Flags · 23 to do');
    expect(nextStep('reconcile', counts({flags: 23, uploads: 2}))?.step).toBe('flags');
    expect(nextStep('reconcile', counts({}))?.step).toBe('inventory');
  });

  it('cleared Flags lead to Inventory, and Inventory is the end', () => {
    expect(nextStep('flags', counts({}))?.href).toBe('/stock');
    expect(nextStep('inventory', counts({flags: 3}))).toBeNull();
  });

  it('says one page, not one pages', () => {
    expect(nextStep('reconcile', counts({flags: 1}))?.hint).toBe('1 flag to look at. Opens Flags.');
  });
});
