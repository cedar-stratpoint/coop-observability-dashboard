// BHR-10 Slice C / BHR-13: CM1-CM3 split by channel. Targets and actuals add up to the sheet totals; a missing input waits; nothing is invented.
import {describe, expect, it} from 'vitest';
import {CM_LINES, cm3ByChannel, cmMonths, cmWaterfall, pctOfGmv, shown, waitingFor, type Cm3Get} from '../src/plan-cm3';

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

describe('cm3ByChannel, CM3 row', () => {
  it('a CM3 that differs from the sum of its parts: the residual goes to Events and the three sum exactly', () => {
    const r = cm3ByChannel(get({...BASE, 72: cm3Of(BASE) + 0.5}))!;
    expect(r.mp).toBeCloseTo(185, 9);
    expect(r.web).toBeCloseTo(92.5, 9);
    expect(r.ev).toBeCloseTo(43, 9);
    expect(sum(r)).toBeCloseTo(cm3Of(BASE) + 0.5, 9);
  });
  it('without typed cost lines the channels wait, like CM3 itself (no estimate)', () => {
    expect(cm3ByChannel(get({48: 600, 49: 300, 50: 100, 56: 510, 62: 450, 71: 140, 72: 310}))).toBeNull();
  });
});

describe('cmWaterfall (BHR-13): GMV → CM1 → CM2 → CM3 per channel', () => {
  const TOTALS = {56: 510, 62: 440, 72: 320};
  const v = (w: ReturnType<typeof cmWaterfall>, c: 'mp' | 'ev' | 'web') => Object.fromEntries(CM_LINES.map((l) => [l, w[c][l].value]));
  it('each line per channel, and each channel adds down: CM1 = GMV − cost, CM2 = CM1 − delivery, CM3 = CM2 − ads − shared', () => {
    const w = cmWaterfall(get({...BASE, ...TOTALS}));
    expect(v(w, 'mp')).toEqual({gmv: 600, productCost: 300, cm1: 300, delivery: 40, cm2: 260, ownAds: 60, shared: 15, cm3: 185});
    expect(v(w, 'web')).toEqual({gmv: 300, productCost: 150, cm1: 150, delivery: 20, cm2: 130, ownAds: 30, shared: 7.5, cm3: 92.5});
    expect(v(w, 'ev')).toEqual({gmv: 100, productCost: 40, cm1: 60, delivery: 10, cm2: 50, ownAds: 5, shared: 2.5, cm3: 42.5});
  });
  it('per-channel CM1, CM2 and CM3 add up to the sheet totals; a residual goes to Events and its waterfall still adds down', () => {
    const totals = {56: 511, 62: 439, 72: 320.5};
    const w = cmWaterfall(get({...BASE, ...totals}));
    for (const [line, row] of [['cm1', 56], ['cm2', 62], ['cm3', 72]] as const) expect(w.mp[line].value! + w.ev[line].value! + w.web[line].value!, line).toBeCloseTo(totals[row], 9);
    const e = w.ev;
    expect(e.gmv.value! - e.productCost.value!).toBeCloseTo(e.cm1.value!, 9);
    expect(e.cm1.value! - e.delivery.value!).toBeCloseTo(e.cm2.value!, 9);
    expect(e.cm2.value! - e.ownAds.value! - e.shared.value!).toBeCloseTo(e.cm3.value!, 9);
    expect(cm3ByChannel(get({...BASE, ...totals}))!.ev).toBeCloseTo(e.cm3.value!, 9);
  });
  it('a missing line waits (null, never 0) and names the rows it waits for; lines above it still show', () => {
    const w = cmWaterfall(get({...BASE, 66: null}));
    expect(w.mp.cm2.value).toBe(260);
    expect(w.mp.ownAds).toMatchObject({value: null, missing: [66]});
    expect(w.mp.cm3).toMatchObject({value: null, missing: [66]});
    expect(w.web.cm3.value).toBe(92.5);
    const noFees = cmWaterfall(get({...BASE, 59: null, 60: null}));
    expect(noFees.mp.delivery.missing).toEqual([59, 60]);
    expect(noFees.ev.cm2.value).toBe(50); // Events' delivery is its own events cost
  });
  it('a partial input marks every line built from it partial', () => {
    const w = cmWaterfall(get(BASE, [52]));
    expect(w.mp.cm1.partial).toBe(true);
    expect(w.mp.cm3.partial).toBe(true);
    expect(w.web.cm1.partial).toBe(false);
  });
  it('cmMonths reads actuals from the sheet lines and targets from the plan target lines', () => {
    const ok = (x: number) => ({value: x, state: 'ok' as const});
    const sheet = Object.fromEntries(Object.entries(BASE).map(([r, x]) => [r, [ok(x)]]));
    const targets = {gmv_marketplace: [600], gmv_website: [300], gmv_events: [100], r52: [300], r53: [150], r54: [40], platform_fees: [40], fulfilment: [20], event_costs: [10], ad_marketplace: [60], ad_website: [30], event_marketing: [5], r69: [20], r70: [5]};
    const [m] = cmMonths({months: ['2026-08-01'], targets}, sheet);
    expect(m.actual.mp.cm3.value).toBeCloseTo(185, 9);
    expect(m.target.mp.cm3.value).toBeCloseTo(185, 9);
    expect(m.target.ev.cm2.value).toBe(50);
  });
  it('waitingFor names the lines to fill, by name, never a row number', () => {
    expect(waitingFor([52])).toBe('fill Marketplace COGS');
    expect(waitingFor([59, 60])).toBe('fill Platform fees and Fulfilment + payment');
    expect(waitingFor([50, 54])).toBe('fill Events COGS; Events GMV not in yet, or type it');
  });
  it('a month with no events: float noise is not a residual, every Events line is exactly 0 (never −0)', () => {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; k < 500; k++) {
      const m = 50_000 + rnd() * 150_000, w = 10_000 + rnd() * 60_000;
      const rows: Record<number, number> = {48: m, 49: w, 50: 0, 52: m * 0.31, 53: w * 0.29, 54: 0, 59: (m + w) * 0.13, 60: (m + w) * 0.047, 61: 0, 66: m * 0.21, 67: w * 0.17, 68: 0, 69: 6_123.45, 70: 1_234.56};
      const cogs = rows[52] + rows[53], cm1 = m + w - cogs, cm2 = cm1 - rows[59] - rows[60] - rows[61], cm3 = cm2 - rows[66] - rows[67] - rows[68] - rows[69] - rows[70];
      const e = cmWaterfall(get({...rows, 56: cm1, 62: cm2, 72: cm3})).ev;
      for (const l of CM_LINES) expect(Object.is(e[l].value, 0) || e[l].value === 0, `${k} ${l} ${e[l].value}`).toBe(true);
      expect(e.delivery.absorbed).toBeFalsy();
    }
  });
  it('fees with no online GMV land in Events delivery, flagged absorbed', () => {
    const rows = {...BASE, 48: 0, 49: 0, 52: 0, 53: 0, 66: 0, 67: 0};
    const cm1 = 100 - 40, cm2 = cm1 - 40 - 20 - 10;
    const w = cmWaterfall(get({...rows, 56: cm1, 62: cm2}));
    expect(w.ev.delivery).toMatchObject({value: 70, absorbed: true});
    expect(w.ev.cm2.value).toBe(cm2);
  });
  it('shown: under half a peso is 0', () => {
    expect(shown(-1.5e-11)).toBe(0);
    expect(shown(-3)).toBe(-3);
    expect(shown(null)).toBeNull();
  });
  it('pctOfGmv: no GMV, no share', () => {
    expect(pctOfGmv(30, 100)).toBe(30);
    expect(pctOfGmv(30, 0)).toBeNull();
    expect(pctOfGmv(null, 100)).toBeNull();
  });
});
