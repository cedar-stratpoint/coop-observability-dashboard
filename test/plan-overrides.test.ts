// BHR-10: every peso line of the Monthly P&L can be typed over (an override). The override replaces that month's synced or formula value and
// everything below it recalculates from it; clearing it brings the source back. With no override every number is today's. Synthetic numbers only.
import {describe, expect, it} from 'vitest';
import {
  GAP, LINES, OVERRIDE_IDS, OVERRIDE_FEEDS, derivedActuals, applySnapshots, resolveActuals, validateLine, withTotals,
  type ActualCell, type ClosedMonth, type LineSeries, type PlanData,
} from '../src/plan-compute';
import {sheetActuals} from '../src/plan-sheet';

const ok = (value: number): ActualCell => ({value, state: 'ok'});
const months = ['2026-08-01', '2026-09-01'];
const plan: PlanData = {source: 'db', notice: null, label: 'v', months, targets: {}};
const gmv = {
  gmv_marketplace: [ok(500_000), ok(600_000)], gmv_website: [ok(300_000), ok(300_000)], gmv_events: [ok(200_000), {value: 50_000, state: 'partial' as const}],
  gmv_total: [ok(1_000_000), {value: 950_000, state: 'partial' as const}],
};
// Every typed line in both months (a real 0 where a line is unused).
const both = (a: number, b = a) => [a, b];
const typed: LineSeries = {
  salaries: both(50_000), rent: both(10_000), accounting: both(5_000), tech: both(3_000), growth_consultant: both(2_000), rnd: both(30_000), // overhead 100k
  marketplace_cogs: both(200_000), website_cogs: both(100_000), events_cogs: both(100_000), // cogs 400k
  platform_fees: both(50_000), fulfilment: both(30_000), event_costs: both(20_000),
  ad_marketplace: both(10_000), ad_website: both(5_000), event_marketing: both(3_000), content_socials: both(1_000), other_spend: both(1_000), // ads 20k
  inv_purchases_paid: both(0), bridge_funding: both(0), liability_settlement: both(0), freight_onetime: both(0),
  opening_cash: [1_000_000, null],
};
const at = (r: {actuals: Record<string, ActualCell[]>}, id: string, i = 0) => r.actuals[id]?.[i]?.value ?? null;

describe('the override ids', () => {
  it('are the P&L peso lines: GMV x4, COGS, CM1, CM2, total ad spend, CM3, overhead, EBITDA; none is a line that closes a month', () => {
    expect([...OVERRIDE_IDS].sort()).toEqual(['ads', 'cm1', 'cm2', 'cm3', 'cogs', 'ebitda', 'gmv_events', 'gmv_marketplace', 'gmv_total', 'gmv_website', 'overhead']);
    for (const id of OVERRIDE_IDS) expect(LINES.map((l) => l.id)).not.toContain(id);
  });
  it('validateLine: every override id is accepted and may be cleared; only CM1, CM2, CM3 and EBITDA may be negative', () => {
    for (const id of OVERRIDE_IDS) { expect(validateLine(id, 1), id).toBeNull(); expect(validateLine(id, null), id).toBeNull(); }
    for (const id of ['cm1', 'cm2', 'cm3', 'ebitda']) expect(validateLine(id, -5), id).toBeNull();
    for (const id of ['gmv_marketplace', 'gmv_website', 'gmv_events', 'gmv_total', 'cogs', 'ads', 'overhead']) expect(validateLine(id, -5), id).toBe("This line can't be below zero.");
    expect(validateLine('content_other', 1)).toBe('Unknown line.'); // content and other stays a computed total only
    expect(validateLine('cash', 1)).toBe('Unknown line.');
  });
  it('each override names the P&L rows it recalculates', () => {
    expect(OVERRIDE_FEEDS.cm1).toEqual(['CM2', 'CM3', 'EBITDA']);
    expect(OVERRIDE_FEEDS.gmv_marketplace).toEqual(['Total GMV', 'CM1', 'CM2', 'CM3', 'EBITDA']);
    expect(OVERRIDE_FEEDS.ebitda).toEqual([]);
  });
});

describe('resolveActuals with no override is exactly today', () => {
  it('same cells as applySnapshots + withTotals + derivedActuals', () => {
    const r = resolveActuals(plan, gmv, typed, {});
    const summed = withTotals(typed);
    const live = applySnapshots(gmv, months, {});
    const today = derivedActuals(plan, live, summed);
    for (const id of ['cm1', 'cm1_pct', 'cm2', 'cm2_pct', 'cm3', 'cm3_pct', 'ebitda', 'ebitda_pct', 'cash', 'on_hand', 'customers', 'cac']) expect(r.actuals[id], id).toEqual(today[id]);
    for (const id of ['gmv_marketplace', 'gmv_website', 'gmv_events', 'gmv_total']) expect(r.actuals[id], id).toEqual(live[id]);
    expect(r.lines.overhead).toEqual(summed.overhead);
    expect(r.lines.cogs).toEqual(summed.cogs);
    expect(at(r, 'cm1')).toBe(600_000);
    expect(at(r, 'ebitda')).toBe(600_000 - 100_000 - 20_000 - 100_000);
  });
  it('the sheet rows read the same numbers as before (row 71 = the four ad lines, row 74 = − overhead)', () => {
    const r = resolveActuals(plan, gmv, typed, {});
    const s = sheetActuals(plan, r.actuals, r.lines);
    const before = sheetActuals(plan, {...applySnapshots(gmv, months, {}), ...derivedActuals(plan, applySnapshots(gmv, months, {}), withTotals(typed))}, withTotals(typed));
    for (const row of [48, 49, 50, 51, 55, 56, 57, 62, 63, 71, 72, 73, 74, 75, 76, 86, 90]) expect(s[row], `row ${row}`).toEqual(before[row]);
    expect(s[71][0].value).toBe(20_000);
  });
});

describe('an override flows down the ladder', () => {
  it('Marketplace GMV: Total GMV re-sums from the channels, CM1 → EBITDA and cash follow; the synced value is kept as the source', () => {
    const r = resolveActuals(plan, gmv, {...typed, gmv_marketplace: [700_000, null]}, {});
    expect(at(r, 'gmv_marketplace')).toBe(700_000);
    expect(at(r, 'gmv_total')).toBe(1_200_000);
    expect(at(r, 'cm1')).toBe(800_000);
    expect(at(r, 'ebitda')).toBe(580_000);
    expect(at(r, 'cash')).toBe(1_000_000 + 580_000 + 400_000);
    expect(r.source.gmv_marketplace?.[0]).toBe(500_000);
    expect(r.source.gmv_total?.[0]).toBe(1_200_000); // what the formula gives now (from the edited channel)
    expect(at(r, 'gmv_total', 1)).toBe(950_000); // the other month is untouched (and stays partial)
    expect(r.actuals.gmv_total[1].state).toBe('partial');
  });
  it('a channel override fills a missing channel: the month is no longer partial', () => {
    const r = resolveActuals(plan, gmv, {...typed, gmv_events: [null, 200_000]}, {});
    expect(r.actuals.gmv_total[1]).toEqual({value: 1_100_000, state: 'ok'});
    expect(r.actuals.cm1[1].state).toBe('ok');
  });
  it('Total GMV override wins over the channel sum', () => {
    const r = resolveActuals(plan, gmv, {...typed, gmv_total: [900_000, null]}, {});
    expect(at(r, 'gmv_total')).toBe(900_000);
    expect(r.source.gmv_total?.[0]).toBe(1_000_000);
    expect(at(r, 'cm1')).toBe(500_000);
  });
  it('COGS: CM1 and below follow, cash adds back the edited COGS (so cash moves only by the stock line)', () => {
    const r = resolveActuals(plan, gmv, {...typed, cogs: [450_000, null]}, {});
    expect(r.lines.cogs?.[0]).toBe(450_000);
    expect(r.source.cogs?.[0]).toBe(400_000);
    expect(at(r, 'cm1')).toBe(550_000);
    expect(at(r, 'ebitda')).toBe(330_000);
    expect(at(r, 'cash')).toBe(1_000_000 + 330_000 + 450_000);
    expect(sheetActuals(plan, r.actuals, r.lines)[55][0].value).toBe(450_000);
  });
  it('CM1: CM2, CM3, EBITDA and cash follow; the formula value is the source; the % row follows the peso row', () => {
    const r = resolveActuals(plan, gmv, {...typed, cm1: [-50_000, null]}, {});
    expect(at(r, 'cm1')).toBe(-50_000);
    expect(r.source.cm1?.[0]).toBe(600_000);
    expect(at(r, 'cm1_pct')).toBeCloseTo(-0.05);
    expect(at(r, 'cm2')).toBe(-150_000);
    expect(at(r, 'cm3')).toBe(-170_000);
    expect(at(r, 'ebitda')).toBe(-270_000);
    expect(at(r, 'cash')).toBe(1_000_000 - 270_000 + 400_000);
    expect(r.source.cm2?.[0]).toBe(-150_000); // the formula of a level below reads the edited level
  });
  it('CM1 override stands even when its formula inputs are missing', () => {
    const r = resolveActuals(plan, gmv, {...typed, marketplace_cogs: [null, 200_000], cm1: [600_000, null]}, {});
    expect(r.source.cm1?.[0]).toBeNull();
    expect(at(r, 'cm1')).toBe(600_000);
    expect(at(r, 'cm2')).toBe(500_000);
  });
  it('CM2, total ad spend, CM3, overhead and EBITDA each take an override', () => {
    expect(at(resolveActuals(plan, gmv, {...typed, cm2: [100_000, null]}, {}), 'ebitda')).toBe(100_000 - 20_000 - 100_000);
    const ads = resolveActuals(plan, gmv, {...typed, ads: [70_000, null]}, {});
    expect(at(ads, 'cm3')).toBe(500_000 - 70_000);
    expect(ads.source.ads?.[0]).toBe(20_000);
    expect(sheetActuals(plan, ads.actuals, ads.lines)[71][0].value).toBe(70_000);
    expect(at(resolveActuals(plan, gmv, {...typed, cm3: [10_000, null]}, {}), 'ebitda')).toBe(10_000 - 100_000);
    const oh = resolveActuals(plan, gmv, {...typed, overhead: [150_000, null]}, {});
    expect(at(oh, 'ebitda')).toBe(480_000 - 150_000);
    const s = sheetActuals(plan, oh.actuals, oh.lines);
    expect(s[39][0].value).toBe(150_000);
    expect(s[74][0].value).toBe(-150_000);
    const e = resolveActuals(plan, gmv, {...typed, ebitda: [-1_000, null]}, {});
    expect(at(e, 'ebitda')).toBe(-1_000);
    expect(e.source.ebitda?.[0]).toBe(380_000);
    expect(at(e, 'cash')).toBe(1_000_000 - 1_000 + 400_000);
  });
  it('the customer roll and CAC read the edited GMV and the edited total ad spend', () => {
    const p = {...plan, targets: {repeat_rate: [0], aov: [1_000]}};
    const r = resolveActuals(p, gmv, {...typed, opening_customers: [10, null], gmv_website: [400_000, null], ads: [90_000, null]}, {});
    expect(at(r, 'new_customers')).toBe(900); // (500k + 400k) / 1k
    expect(at(r, 'cac')).toBe(100); // 90k / 900
  });
  it('clearing the override (null) restores the formula', () => {
    const r = resolveActuals(plan, gmv, {...typed, cm1: [null, null]}, {});
    expect(at(r, 'cm1')).toBe(600_000);
  });
});

describe('a closed month', () => {
  const closes: Record<string, ClosedMonth> = {'2026-08-01': {by: 'a', at: '2026-09-02', planVersion: 1, gmv: {gmv_marketplace: ok(400_000), gmv_website: ok(300_000), gmv_events: ok(200_000), gmv_total: ok(900_000)}}};
  it('reads its GMV from the snapshot, and a GMV override applies on top of it', () => {
    expect(at(resolveActuals(plan, gmv, typed, closes), 'gmv_total')).toBe(900_000);
    const r = resolveActuals(plan, gmv, {...typed, gmv_marketplace: [450_000, null]}, closes);
    expect(r.source.gmv_marketplace?.[0]).toBe(400_000);
    expect(at(r, 'gmv_total')).toBe(950_000);
  });
  it('close gating reads the synced GMV, never an override', () => {
    const r = resolveActuals(plan, gmv, {...typed, gmv_events: [null, 200_000]}, {});
    expect(r.synced.gmv_events[1]).toEqual(gmv.gmv_events[1]);
  });
});

it('no GMV and no lines: everything waits, nothing is 0', () => {
  const r = resolveActuals(plan, {}, {}, {});
  expect(r.actuals.cm1).toEqual([GAP, GAP]);
  expect(r.actuals.gmv_total).toEqual([GAP, GAP]);
});
