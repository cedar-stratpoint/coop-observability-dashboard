// BHR-11: a small synthetic plan version and actuals for the plan model and solver tests. Synthetic numbers only (the repo is public, no plan figure).
import {INPUT_TARGET_IDS, LINES, type ActualCell, type LineSeries} from '../../src/plan-compute';

// Aug'26 to May'27: covers the restock plug's buffer month (Jan'27) and coverage months (Mar'27 on).
export const N = 10;
export const months = Array.from({length: N}, (_, i) => new Date(Date.UTC(2026, 7 + i, 1)).toISOString().slice(0, 10));
export const rep = (v: number) => months.map(() => v);
export const each = (f: (i: number) => number | null) => months.map((_, i) => f(i));
/** A small synthetic plan version: input targets only. */
export function inputs(): Record<string, (number | null)[]> {
  const t: Record<string, (number | null)[]> = {};
  for (const id of INPUT_TARGET_IDS) t[id] = rep(0);
  Object.assign(t, {
    gmv_marketplace: each((i) => (i ? null : 100_000)), gmv_website: each((i) => (i ? null : 20_000)),
    r8: rep(0.1), r12: rep(0.2), roas: rep(4), r13: rep(5), r10: rep(0.5), r14: rep(0.4), r16: rep(2), r17: rep(10_000), r18: rep(500), r19: each((i) => (i ? 3_000 : null)), r20: rep(2_000),
    r24: rep(0.3), r25: rep(0.35), r26: rep(0.4), r28: rep(0.2), r29: rep(0.05), r30: rep(0.07), r31: rep(4_000),
    r33: rep(50_000), r34: rep(10_000), r35: rep(5_000), r36: rep(2_000), r37: rep(1_000), r38: rep(3_000), inv_purchases: rep(40_000),
    r44: rep(80_000), coverage: rep(2), r46: rep(0.1), bridge_funding: each((i) => (i ? 0 : 100_000)), liability_settlement: rep(0), freight_onetime: each((i) => (i === 1 ? 5_000 : 0)),
    r98: rep(1_000_000), r99: rep(0.5), r100: rep(0.2), r101: rep(0.5), r102: rep(0.4), r105: rep(10), r106: rep(30), r109: rep(0.1),
    repeat_rate: rep(0.2), aov: rep(1_000), r120: rep(10),
  });
  return t;
}
export const planFixture = () => ({months, targets: inputs()});
export const cell = (v: number): ActualCell => ({value: v, state: 'ok'});
export const gmv = {gmv_marketplace: rep(90_000).map(cell), gmv_website: rep(25_000).map(cell), gmv_events: rep(15_000).map(cell), gmv_total: rep(130_000).map(cell)};
export const raw: LineSeries = {...Object.fromEntries(LINES.map((l) => [l.id, rep(1_000)])), opening_cash: [500_000], opening_inventory: [70_000], opening_customers: [5], gmv_website: [null, 30_000, null, null]};
