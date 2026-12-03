// BHR-10 Slice C: CM3 split by channel. Targets and actuals add up to CM3; a missing input waits; nothing is invented.
import {describe, expect, it} from 'vitest';
import {cm3ByChannel, type Cm3Get} from '../src/plan-cm3';

const get = (rows: Record<number, number | null>, partial: number[] = []): Cm3Get => (row) => ({value: rows[row] ?? null, partial: partial.includes(row)});
// Marketplace 600, Website 300, Events 100 (G = 1000). COGS 300/150/40, delivery: fees 40 + fulfilment 20 (mp+web), events cost 10, ads 60/30/5, content 20, other 5.
const BASE: Record<number, number> = {48: 600, 49: 300, 50: 100, 52: 300, 53: 150, 54: 40, 59: 40, 60: 20, 61: 10, 66: 60, 67: 30, 68: 5, 69: 20, 70: 5};
const sum = (o: {mp: number; ev: number; web: number}) => o.mp + o.ev + o.web;
const cm3Of = (r: Record<number, number>) => r[48] + r[49] + r[50] - r[52] - r[53] - r[54] - r[59] - r[60] - r[61] - r[66] - r[67] - r[68] - r[69] - r[70];

describe('cm3ByChannel, typed cost lines', () => {
  it('splits each cost by its own channel and adds up to CM3', () => {
    const r = cm3ByChannel(get(BASE))!;
    // mp: 600 - 300 - 60*600/900 - 60 - 25*0.6 = 185; web: 300 - 150 - 20 - 30 - 7.5 = 92.5; ev: 100 - 40 - 10 - 5 - 2.5 = 42.5
    expect(r.mp).toBeCloseTo(185, 9);
    expect(r.web).toBeCloseTo(92.5, 9);
    expect(r.ev).toBeCloseTo(42.5, 9);
    expect(sum(r)).toBeCloseTo(cm3Of(BASE), 9);
    expect(r.partial).toBe(false);
  });
  it('a zero-GMV channel carries only its own costs and still adds up', () => {
    const rows = {...BASE, 50: 0, 54: 0, 61: 0, 68: 0};
    const r = cm3ByChannel(get(rows))!;
    expect(r.ev).toBeCloseTo(0, 9);
    expect(sum(r)).toBeCloseTo(cm3Of(rows), 9);
  });
  it('no marketplace or website GMV: their delivery cost cannot be split, the rounding goes to Events so it still adds up', () => {
    const rows = {...BASE, 48: 0, 49: 0, 52: 0, 53: 0, 66: 0, 67: 0};
    const r = cm3ByChannel(get({...rows, 72: cm3Of(rows)}))!;
    expect(r.mp).toBe(0);
    expect(r.web).toBe(0);
    expect(sum(r)).toBeCloseTo(cm3Of(rows), 9);
  });
  it('any missing input waits, never a made-up number', () => {
    for (const row of Object.keys(BASE)) expect(cm3ByChannel(get({...BASE, [row]: null})), `row ${row}`).toBeNull();
  });
  it('a partial input marks the split partial', () => {
    expect(cm3ByChannel(get(BASE, [52]))!.partial).toBe(true);
  });
});

describe('cm3ByChannel, fallback when the cost lines are not typed', () => {
  // Only the totals: CM1 (= G - COGS), CM2, total ad spend (incl. content and other), CM3 and the channel COGS %.
  const FB: Record<number, number> = {48: 600, 49: 300, 50: 100, 24: 0.5, 25: 0.5, 26: 0.4, 56: 510, 62: 450, 71: 140, 72: 310};
  it('COGS from the channel COGS %, delivery = CM1 − CM2 and ads split by GMV share; the three add up to CM3', () => {
    const r = cm3ByChannel(get(FB))!;
    expect(sum(r)).toBeCloseTo(310, 9);
    // mp = 600 - 300 - 60*0.6 - 140*0.6 = 180
    expect(r.mp).toBeCloseTo(180, 9);
  });
  it('rounding residual (CM3 not exactly the sum of the pieces) goes to Events', () => {
    const r = cm3ByChannel(get({...FB, 72: 310.5}))!;
    expect(sum(r)).toBeCloseTo(310.5, 9);
    expect(r.mp).toBeCloseTo(180, 9);
  });
  it('waits when CM3 or the totals are missing, or there is no GMV at all', () => {
    expect(cm3ByChannel(get({...FB, 72: null}))).toBeNull();
    expect(cm3ByChannel(get({...FB, 62: null}))).toBeNull();
    expect(cm3ByChannel(get({...FB, 24: null}))).toBeNull();
    expect(cm3ByChannel(get({...FB, 48: 0, 49: 0, 50: 0}))).toBeNull();
  });
});
