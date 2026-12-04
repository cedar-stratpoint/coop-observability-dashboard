// BHR-12: each channel's net revenue and gross margin per month. Synthetic numbers only.
import {describe, expect, it} from 'vitest';
import {CHANNEL_COGS, channelMarginCells, channelMonthRows, channelNetCells, fmtMarginPct} from '../src/plan-channel-margin';
import {GAP, PLAN_MONTHS, resolveActuals, type ActualCell} from '../src/plan-compute';

const ok = (value: number): ActualCell => ({value, state: 'ok'});
const partial = (value: number): ActualCell => ({value, state: 'partial', note: 'Some Shopee or Lazada days are missing.'});

describe('channelNetCells', () => {
  const gmv = [ok(100_000), partial(50_000), GAP];
  it('Events and Marketplace net = their effective GMV cell (already net), state and all', () => {
    expect(channelNetCells('gmv_events', gmv, null)).toEqual(gmv);
    expect(channelNetCells('gmv_marketplace', gmv, [ok(1), ok(2), ok(3)])).toEqual(gmv);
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
    const net = channelNetCells('gmv_events', before.actuals.gmv_events, null);
    expect(net).toEqual(before.actuals.gmv_events);
    expect(channelMarginCells(net, before.lines.events_cogs)).toEqual([GAP, GAP, GAP]);
    // Computing net and margin is read-only: the resolved actuals are unchanged afterwards.
    expect(resolveActuals(plan, gmv, {}, {})).toEqual(before);
  });
});

describe('channelMonthRows: the See all months table, newest first', () => {
  const months = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
  const rows = channelMonthRows({
    months, nowKey: '2026-10',
    gmv: [ok(100), partial(50), ok(20), GAP, GAP],
    targets: [90, 60, 80, 100, null],
    net: [ok(100), partial(50), ok(20), GAP, GAP],
    cogs: [40, 30, null, null, null],
  });
  it('runs from the current month back to the first, never into the future', () => {
    expect(rows.map((r) => r.month)).toEqual(['2026-10-01', '2026-09-01', '2026-08-01']);
    expect(rows.map((r) => r.current)).toEqual([true, false, false]);
  });
  it('carries cost and margin per month; missing COGS leaves both waiting (null)', () => {
    expect(rows[2]).toMatchObject({cost: 40, target: 90, margin: {value: 60, state: 'ok'}});
    expect(rows[0]).toMatchObject({cost: null, margin: GAP});
  });
  it('a partial month is flagged, and so is its margin', () => {
    expect(rows[1].partial).toBe(true);
    expect(rows[1].margin).toMatchObject({value: 40, state: 'partial'});
    expect(rows[2].partial).toBe(false);
  });
});
