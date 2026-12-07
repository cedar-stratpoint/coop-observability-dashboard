// BHR-12: each channel's net revenue and gross margin per month. Synthetic numbers only.
import {describe, expect, it} from 'vitest';
import {CHANNEL_COGS, NET_HELP, NET_LABEL, channelMarginCells, channelMonthRows, channelNetCells, cm3Line, fmtMarginPct} from '../src/plan-channel-margin';
import {GAP, PLAN_MONTHS, resolveActuals, type ActualCell} from '../src/plan-compute';
import {cmWaterfall} from '../src/plan-cm3';

const ok = (value: number): ActualCell => ({value, state: 'ok'});
const partial = (value: number): ActualCell => ({value, state: 'partial', note: 'Some Shopee or Lazada days are missing.'});

describe('channelNetCells', () => {
  const gmv = [ok(100_000), partial(50_000), GAP];
  it('Marketplace net = its effective GMV cell (already net), state and all', () => {
    expect(channelNetCells('gmv_marketplace', gmv, [ok(1), ok(2), ok(3)])).toEqual(gmv);
  });
  it('BHR-15: Events net = Events GMV − Event costs; a partial GMV stays partial; no Event costs or no GMV waits, never GMV', () => {
    expect(channelNetCells('gmv_events', gmv, null, [48_000, 10_000, 5_000])).toEqual([ok(52_000), {...partial(40_000)}, GAP]);
    expect(channelNetCells('gmv_events', gmv, null, [null, 10_000, null])).toEqual([GAP, partial(40_000), GAP]);
    expect(channelNetCells('gmv_events', gmv, null)).toEqual([GAP, GAP, GAP]);
    expect(channelNetCells('gmv_events', [ok(214_000)], null, [48_000.4])).toEqual([ok(165_999.6)]);
  });
  it('BHR-15: the Events margin uses the net after event costs: (net − Events COGS) ÷ net', () => {
    const net = channelNetCells('gmv_events', [ok(214_000)], null, [48_000]);
    expect(channelMarginCells(net, [64_200])).toEqual([{value: 61.33, state: 'ok'}]);
    expect(channelMarginCells(channelNetCells('gmv_events', [ok(214_000)], null, [null]), [64_200])).toEqual([GAP]);
  });
  it('BHR-15: the Events card says "net after event costs" and its tip lists the 4 lines', () => {
    expect(NET_LABEL.gmv_events).toEqual({label: 'net after event costs', waiting: 'net waiting, fill Event costs'});
    expect(NET_LABEL.gmv_marketplace).toEqual({label: 'net', waiting: 'net waiting'});
    expect(NET_HELP.gmv_events).toMatch(/Events GMV .* − Event costs \(booth \/ venue rent \+ Ditas & manpower \+ transport \+ samples\)/);
  });
  it('Website net = the website net cells, never its gross GMV', () => {
    const net = [ok(90_000), GAP, partial(10_000)];
    expect(channelNetCells('gmv_website', gmv, net)).toEqual(net);
  });
  it('Website with no net read is waiting for every month, never 0', () => {
    expect(channelNetCells('gmv_website', gmv, null)).toEqual([GAP, GAP, GAP]);
  });
});

describe('channelMarginCells: (net − product cost) ÷ net × 100', () => {
  it('a ₱100 sale with a ₱48 product cost is 52%', () => {
    expect(channelMarginCells([ok(100)], [48])).toEqual([{value: 52, state: 'ok'}]);
  });
  it('no COGS typed, or no net, is waiting (a gap), never 0', () => {
    expect(channelMarginCells([ok(100_000), GAP], [null, 10_000])).toEqual([GAP, GAP]);
    expect(channelMarginCells([ok(100_000), ok(5)], undefined)).toEqual([GAP, GAP]);
  });
  it('net of 0 or less has no margin', () => {
    expect(channelMarginCells([ok(0), ok(-10)], [0, 5])).toEqual([GAP, GAP]);
  });
  it('a partial net gives a partial margin with a note', () => {
    const [c] = channelMarginCells([partial(1000)], [600]);
    expect(c.value).toBe(40);
    expect(c.state).toBe('partial');
    expect(c.note).toMatch(/partial/i);
  });
  it('a cost above net is a negative margin, not hidden', () => {
    expect(channelMarginCells([ok(100)], [150])[0].value).toBe(-50);
  });
  it('rounds to two decimals', () => {
    expect(channelMarginCells([ok(3)], [1])[0].value).toBe(66.67);
  });
});

describe('fmtMarginPct', () => {
  it('one decimal, a real minus sign, and an em dash for waiting', () => {
    expect(fmtMarginPct(52)).toBe('52.0%');
    expect(fmtMarginPct(-4.25)).toBe('−4.3%');
    expect(fmtMarginPct(null)).toBe('—');
  });
});

describe('CHANNEL_COGS', () => {
  it('maps each channel to its typed P&L COGS line', () => {
    expect(CHANNEL_COGS).toEqual({gmv_events: 'events_cogs', gmv_website: 'website_cogs', gmv_marketplace: 'marketplace_cogs'});
  });
});

describe('A5 negative: with no COGS typed nothing that exists moves', () => {
  const months = PLAN_MONTHS.slice(0, 3);
  const plan = {months, targets: {gmv_events: [100, 100, 100]}};
  const gmv = {gmv_events: [ok(120), ok(80), GAP], gmv_website: [ok(10), GAP, GAP], gmv_marketplace: [partial(5), ok(7), GAP], gmv_total: [partial(135), partial(87), GAP]};
  it('the card cells (the resolved GMV) are the same input the net reads, and every margin is waiting', () => {
    const before = resolveActuals(plan, gmv, {}, {});
    const net = channelNetCells('gmv_events', before.actuals.gmv_events, null, before.lines.event_costs);
    expect(net).toEqual([GAP, GAP, GAP]); // no Event costs typed: the net after event costs waits (BHR-15)
    expect(channelMarginCells(net, before.lines.events_cogs)).toEqual([GAP, GAP, GAP]);
    // Computing net and margin is read-only: the resolved actuals are unchanged afterwards.
    expect(resolveActuals(plan, gmv, {}, {})).toEqual(before);
  });
});

describe('channelMonthRows: the See all months table, newest first (BHR-13: with the CM waterfall)', () => {
  const months = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
  // Per month: a Marketplace-only fixture with GMV = row 48, COGS row 52 (Oct: COGS not typed); the other channels zero.
  const base = {49: 0, 50: 0, 53: 0, 54: 0, 59: 0, 60: 0, 61: 0, 66: 0, 67: 0, 68: 0, 69: 0, 70: 0};
  const at = (gmv: number | null, cogs: number | null, part = false) => cmWaterfall((r) => ({value: ({...base, 48: gmv, 52: cogs} as Record<number, number | null>)[r] ?? null, partial: part && r === 48}));
  const cm = [at(100, 40), at(50, 20, true), at(20, null), at(null, null), at(null, null)].map((w) => ({actual: w.mp, target: w.mp}));
  const rows = channelMonthRows({months, nowKey: '2026-10', gmv: [ok(100), partial(50), ok(20), GAP, GAP], targets: [90, 60, 80, 100, null], cm});
  it('runs from the current month back to the first, never into the future, each with its plan index', () => {
    expect(rows.map((r) => r.month)).toEqual(['2026-10-01', '2026-09-01', '2026-08-01']);
    expect(rows.map((r) => r.current)).toEqual([true, false, false]);
    expect(rows.map((r) => r.index)).toEqual([2, 1, 0]);
  });
  it('carries the channel\'s CM1 and CM3 per month; missing COGS leaves them waiting (null), never 0', () => {
    expect(rows[2]).toMatchObject({target: 90});
    expect(rows[2].actual.cm1.value).toBe(60);
    expect(rows[2].actual.cm3.value).toBe(60);
    expect(rows[0].actual.cm1.value).toBeNull();
    expect(rows[0].actual.cm1.missing).toEqual([52]);
  });
  it('a partial month is flagged', () => {
    expect(rows[1].partial).toBe(true);
    expect(rows[1].actual.cm1.partial).toBe(true);
    expect(rows[2].partial).toBe(false);
  });
});

describe('cm3Line: the CM3 line in a channel card month box (BHR-13)', () => {
  const base = {49: 0, 50: 0, 53: 0, 54: 0, 59: 0, 60: 0, 61: 0, 67: 0, 68: 0, 69: 0, 70: 0};
  const mp = (rows: Record<number, number | null>, part = false) => cmWaterfall((r) => ({value: ({...base, ...rows} as Record<number, number | null>)[r] ?? null, partial: part && r === 48})).mp;
  const plan = mp({48: 100_000, 52: 40_000, 66: 50_000});
  it('₱, % of GMV and the target; red below zero', () => {
    expect(cm3Line(mp({48: 100_000, 52: 40_000, 66: 20_000}), plan)).toEqual({value: '₱40k', neg: false, note: '40.0% of GMV', negNote: false, target: '₱10k'});
    expect(cm3Line(mp({48: 100_000, 52: 40_000, 66: 90_000}), plan)).toEqual({value: '−₱30k', neg: true, note: '−30.0% of GMV', negNote: true, target: '₱10k'});
  });
  it('partial says partial; a missing line waits (never ₱0)', () => {
    expect(cm3Line(mp({48: 100_000, 52: 40_000, 66: 20_000}, true), plan).note).toBe('partial');
    expect(cm3Line(mp({48: 100_000, 52: 40_000, 66: null}), plan)).toMatchObject({value: '—', note: ''});
  });
});
