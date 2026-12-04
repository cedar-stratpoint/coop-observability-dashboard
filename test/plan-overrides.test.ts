// BHR-10 (owner design 2026-12-03): the three synced GMV channels can be typed over (an override); computed lines never are. The override replaces
// that month's synced value and everything below it recalculates from it; clearing it brings the synced value back. With no override every number is
// today's. Synthetic numbers only.
import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {
  GAP, LINES, OVERRIDE_IDS, derivedActuals, applySnapshots, overrideSavedText, resolveActuals, validateLine, withTotals,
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
  it('are the three synced GMV channels only; none is a line that closes a month', () => {
    expect([...OVERRIDE_IDS]).toEqual(['gmv_marketplace', 'gmv_website', 'gmv_events']);
    for (const id of OVERRIDE_IDS) expect(LINES.map((l) => l.id)).not.toContain(id);
  });
  it('validateLine: a channel override is accepted and cleared, never negative; computed lines are unknown', () => {
    for (const id of OVERRIDE_IDS) { expect(validateLine(id, 1), id).toBeNull(); expect(validateLine(id, null), id).toBeNull(); expect(validateLine(id, -5), id).toBe("This line can't be below zero."); }
    for (const id of ['gmv_total', 'cogs', 'cm1', 'cm2', 'ads', 'cm3', 'overhead', 'ebitda', 'content_other', 'cash']) expect(validateLine(id, 1), id).toBe('Unknown line.');
  });
  it('the save RPC accepts the three channels and no computed line', () => {
    const sql = readFileSync(path.resolve(__dirname, '../supabase/plan_report.sql'), 'utf8');
    const allowed = /line_ids\s+constant\s+text\[\]\s*:=\s*array\[([^\]]*)\]/.exec(sql)![1];
    for (const id of OVERRIDE_IDS) expect(allowed).toContain(`'${id}'`);
    for (const id of ['gmv_total', 'cogs', 'cm1', 'cm2', 'ads', 'cm3', 'overhead', 'ebitda']) expect(allowed, id).not.toContain(`'${id}'`);
  });
  it('the message after a save names the lines it recalculates', () => {
    expect(overrideSavedText('gmv_marketplace', "Oct'26", false)).toBe("Marketplace GMV saved for Oct'26. Total GMV, CM1, CM2, CM3 and EBITDA recalculated.");
    expect(overrideSavedText('gmv_events', "Oct'26", true)).toBe("Events GMV reset for Oct'26. Total GMV, CM1, CM2, CM3 and EBITDA recalculated.");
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
    expect(at(r, 'ebitda')).toBe(380_000);
  });
  it('the sheet rows read the same numbers as before', () => {
    const r = resolveActuals(plan, gmv, typed, {});
    const live = applySnapshots(gmv, months, {});
    const before = sheetActuals(plan, {...live, ...derivedActuals(plan, live, withTotals(typed))}, withTotals(typed));
    const s = sheetActuals(plan, r.actuals, r.lines);
    for (const row of [48, 49, 50, 51, 55, 56, 57, 62, 63, 71, 72, 73, 74, 75, 76, 86, 90]) expect(s[row], `row ${row}`).toEqual(before[row]);
  });
  it('stored computed ids (left over from an earlier build) are ignored, never applied', () => {
    const r = resolveActuals(plan, gmv, {...typed, cm1: [1, 1], cogs: [1, 1], gmv_total: [1, 1], overhead: [1, 1]}, {});
    expect(at(r, 'cm1')).toBe(600_000);
    expect(at(r, 'gmv_total')).toBe(1_000_000);
    expect(r.lines.overhead?.[0]).toBe(100_000);
  });
});

describe('a channel override flows down', () => {
  it('Marketplace GMV: Total GMV re-sums from the channels, CM1 → EBITDA and cash follow; the synced value is kept as the source', () => {
    const r = resolveActuals(plan, gmv, {...typed, gmv_marketplace: [700_000, null]}, {});
    expect(at(r, 'gmv_marketplace')).toBe(700_000);
    expect(at(r, 'gmv_total')).toBe(1_200_000);
    expect(at(r, 'cm1')).toBe(800_000);
    expect(at(r, 'cm1_pct')).toBeCloseTo(800 / 1200);
    expect(at(r, 'ebitda')).toBe(580_000);
    expect(at(r, 'cash')).toBe(1_000_000 + 580_000 + 400_000);
    expect(r.source.gmv_marketplace?.[0]).toBe(500_000);
    expect(at(r, 'gmv_total', 1)).toBe(950_000); // the other month is untouched (and stays partial)
    expect(r.actuals.gmv_total[1].state).toBe('partial');
  });
  it('a channel override fills a missing channel: the month is no longer partial', () => {
    const r = resolveActuals(plan, gmv, {...typed, gmv_events: [null, 200_000]}, {});
    expect(r.actuals.gmv_total[1]).toEqual({value: 1_100_000, state: 'ok'});
    expect(r.actuals.cm1[1].state).toBe('ok');
  });
  it('the customer roll reads the edited channel GMV', () => {
    const p = {...plan, targets: {repeat_rate: [0], aov: [1_000]}};
    const r = resolveActuals(p, gmv, {...typed, opening_customers: [10, null], gmv_website: [400_000, null]}, {});
    expect(at(r, 'new_customers')).toBe(900); // (500k + 400k) / 1k
  });
  it('clearing the override (null) restores the synced value', () => {
    expect(at(resolveActuals(plan, gmv, {...typed, gmv_marketplace: [null, null]}, {}), 'gmv_total')).toBe(1_000_000);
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
