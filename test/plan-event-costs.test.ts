// BHR-15: Event costs (row 61) broken into 4 typed lines, Booth / venue rent, Ditas & manpower, Transport, Samples. event_costs stays the stored,
// required line: plan_set_actual rolls the 4 lines up into it (supabase/plan_report.sql) and rollUpEventCosts is the same rule for the page.
// Synthetic numbers only (the repo is public, no plan figure).
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  EVENT_COST_PART_IDS, LINES, REQUIRED_COUNT, eventCostsMode, filledCount, monthComplete, nextEmptyLine, resolveActuals, rollUpEventCosts, setLine, validateLine,
  type LineSeries,
} from '../src/plan-compute';
import {EVENT_PART_ROWS, TYPED_ROW, actualKind, actualSource, computedInfo, namedFormula, rowName, sheetActuals} from '../src/plan-sheet';
import {breakdown, recompute} from '../src/plan-model';
import {partsOf} from '../src/plan-solve';
import {applyDraft, changedLines, savePayload} from '../src/plan-breakdown';
import {planPnl} from '../src/plan-pnl';
import {gmv, months, planFixture, raw} from './support/plan-fixture';

const [RENT, MANPOWER, DRIVERS, SAMPLES] = EVENT_COST_PART_IDS;
const withParts = (base: LineSeries, i: number, vals: (number | null)[]): LineSeries => vals.reduce<LineSeries>((l, v, k) => setLine(l, EVENT_COST_PART_IDS[k], i, v), base);

describe('the 4 lines', () => {
  it('are typed lines with their own sheet rows 61.1-61.4 under Event costs, named as the mockup', () => {
    expect(EVENT_COST_PART_IDS).toEqual(['event_rent', 'event_manpower', 'event_drivers', 'event_samples']);
    expect(EVENT_PART_ROWS).toEqual([61.1, 61.2, 61.3, 61.4]);
    expect(EVENT_PART_ROWS.map((r) => TYPED_ROW[r])).toEqual(EVENT_COST_PART_IDS);
    expect(EVENT_PART_ROWS.map(rowName)).toEqual(['Booth / venue rent', 'Ditas & manpower', 'Transport', 'Samples']);
    expect(EVENT_PART_ROWS.map(actualKind)).toEqual(['typed', 'typed', 'typed', 'typed']);
  });
  it('are saved like any cost line: pesos, never negative', () => {
    for (const id of EVENT_COST_PART_IDS) {
      expect(validateLine(id, 30_000), id).toBeNull();
      expect(validateLine(id, null), id).toBeNull();
      expect(validateLine(id, -1), id).toMatch(/cannot be negative/);
    }
  });
  it('Event costs (row 61) is worked out, never typed in its own cell: = the 4 lines', () => {
    expect(actualKind(61)).toBe('computed');
    expect(actualSource(61)).toMatchObject({kind: 'calc', feeds: EVENT_PART_ROWS});
    expect(namedFormula(actualSource(61)!.from)).toBe('Booth / venue rent + Ditas & manpower + Transport + Samples');
    expect(computedInfo(61, 'actual')!.feeds.map((f) => f.line)).toEqual(EVENT_COST_PART_IDS);
    expect(TYPED_ROW[61]).toBe('event_costs'); // still the stored line History, Close month and the SQL allowlist name
  });
});

describe('rollUpEventCosts: the page mirror of plan_set_actual', () => {
  const legacy: LineSeries = {event_costs: [48_000, null, null]};
  it('all 4 lines typed: Event costs = their sum (whole centavos)', () => {
    const l = withParts({}, 1, [30_000, 26_000, 9_000.1, 6_200.2]);
    expect(l.event_costs?.[1]).toBe(71_200.3);
    expect(eventCostsMode(l, 1)).toBe('split');
  });
  it('some but not all typed: Event costs is empty (waiting), also over a total typed before the split', () => {
    const l = withParts(legacy, 0, [30_000, null, null, null]);
    expect(l.event_costs?.[0]).toBeNull();
    expect(eventCostsMode(l, 0)).toBe('waiting');
  });
  it('none typed: Event costs is left alone (a total typed as one number stands), and it is "legacy"', () => {
    expect(rollUpEventCosts(legacy, 0)).toBe(legacy);
    expect(eventCostsMode(legacy, 0)).toBe('legacy');
    expect(eventCostsMode(legacy, 1)).toBe('empty');
    // the 4 lines typed then all cleared again: Event costs stays what the partial step left (empty), as the SQL does
    const back = withParts(withParts(legacy, 0, [1, null, null, null]), 0, [null]);
    expect(back.event_costs?.[0]).toBeNull();
  });
  it('setLine never mutates, and a non-part line has no side effect', () => {
    const before = JSON.stringify(legacy);
    expect(setLine(legacy, 'salaries', 0, 5).event_costs).toEqual(legacy.event_costs);
    withParts(legacy, 0, [1, 2, 3, 4]);
    expect(JSON.stringify(legacy)).toBe(before);
  });
});

describe('a month nobody splits is unchanged everywhere', () => {
  const plan = planFixture();
  it('CM2, CM3, EBITDA, cash and every sheet row read the stored Event costs exactly as before', () => {
    const before = resolveActuals(plan, gmv, raw, {});
    const parts: LineSeries = {...raw, ...Object.fromEntries(EVENT_COST_PART_IDS.map((id) => [id, months.map(() => null)]))};
    const after = resolveActuals(plan, gmv, parts, {});
    for (const id of ['cm2', 'cm2_pct', 'cm3', 'ebitda', 'cash']) expect(after.actuals[id], id).toEqual(before.actuals[id]);
    const sb = sheetActuals(plan, before.actuals, before.lines), sa = sheetActuals(plan, after.actuals, after.lines);
    for (const row of Object.keys(sb)) expect(sa[Number(row)], `row ${row}`).toEqual(sb[Number(row)]);
    expect(sa[61][0]).toEqual({value: 1_000, state: 'ok'});
  });
  it('Close month still needs the 21 lines (the 4 lines never count); a split month counts its rolled-up Event costs', () => {
    expect(REQUIRED_COUNT).toBe(21);
    const all = Object.fromEntries(LINES.map((l) => [l.id, [0]])) as LineSeries;
    expect(monthComplete(all, 0)).toBe(true);
    const noTotal: LineSeries = {...all, event_costs: [null]};
    expect(filledCount(noTotal, 0)).toBe(20);
    expect(filledCount(withParts(noTotal, 0, [1, 2, 3, null]), 0)).toBe(20); // waiting
    expect(filledCount(withParts(noTotal, 0, [1, 2, 3, 4]), 0)).toBe(21);
    expect(monthComplete(withParts(noTotal, 0, [1, 2, 3, 4]), 0)).toBe(true);
  });
  it('plan_close_month still counts the 21 lines, never the 4', () => {
    const sql = readFileSync(path.resolve(__dirname, '../supabase/plan_report.sql'), 'utf8');
    const close = sql.slice(sql.indexOf('create or replace function public.plan_close_month'), sql.indexOf('create or replace function public.plan_unlock_month'));
    expect(close).toMatch(/if n < 21 then raise exception 'month_incomplete'/);
    for (const id of EVENT_COST_PART_IDS) expect(close).not.toContain(id);
  });
});

describe('plan_set_actual rolls the 4 lines up (SQL text; the local DB suite runs it)', () => {
  const sql = readFileSync(path.resolve(__dirname, '../supabase/plan_report.sql'), 'utf8');
  const fn = sql.slice(sql.indexOf('create or replace function public.plan_set_actual'), sql.indexOf('create or replace function public.plan_close_month'));
  it('takes the 4 ids, sums them when all 4 exist, clears Event costs when some do, leaves it when none do, and logs both', () => {
    expect(fn).toMatch(/event_parts constant text\[\] := array\['event_rent','event_manpower','event_drivers','event_samples'\]/);
    expect(fn).toMatch(/if n_parts = 4 then/);
    expect(fn).toMatch(/elsif n_parts > 0 and ec_had then\s+delete from plan_actuals where month = p_month and metric = 'event_costs'/);
    expect(fn).toMatch(/'event_costs', 'edit', ec, parts_sum, 'Sum of the 4 event cost lines'/);
    expect(fn).toMatch(/'event_costs', 'clear', ec, null, 'Waiting for all 4 event cost lines'/);
  });
  it('refuses Event costs typed directly once the month has any of the 4 lines; the lock and closed-month check come first', () => {
    expect(fn).toMatch(/p_metric = 'event_costs' and exists \(select 1 from plan_actuals where month = p_month and metric = any \(event_parts\)\) then raise exception 'event_costs_split'/);
    expect(fn.indexOf('pg_advisory_xact_lock')).toBeLessThan(fn.indexOf("'event_costs_split'"));
    expect(fn.indexOf("'month_closed'")).toBeLessThan(fn.indexOf("'event_costs_split'"));
  });
});

describe('the breakdown modal on Event costs', () => {
  const plan = planFixture();
  const legacy: LineSeries = {...raw};
  const model = (r: LineSeries) => recompute({plan, gmv, raw: r, closes: {}});
  it('shows the 4 lines as its typed parts, each editable; the result is the stored total', () => {
    const b = breakdown(61, 2, 'actual', model(legacy))!;
    expect(b.operands.map((o) => [o.line, o.kind])).toEqual(EVENT_PART_ROWS.map((r) => [r, 'typed']));
    expect(b.result).toBe(1_000);
    expect(b.hint).toMatch(/Typed as one total/);
    expect(b.note).toBeUndefined(); // the 4 lines still show (a note would replace them)
    expect(partsOf(61, 2, 'actual', model(legacy)).map((p) => p.line).sort()).toEqual([...EVENT_PART_ROWS]);
  });
  it('typing the 4 lines in the modal splits the month: Event costs = their sum, CM2 follows; the save writes the 4 lines only', () => {
    const draft = EVENT_PART_ROWS.map((line, k) => ({cell: {line, side: 'actual' as const, month: 2}, value: [300, 200, 100, 50][k]}));
    const inputs = {plan, gmv, raw: legacy, closes: {}};
    const next = recompute(applyDraft(inputs, draft));
    expect(next.actual[61][2].value).toBe(650);
    const changed = changedLines(model(legacy), next, 0).map((c) => c.cell.line);
    expect(changed).toEqual(expect.arrayContaining([61, 62]));
    expect(savePayload(draft, inputs, '2026-12').actuals.map((a) => a.metric)).toEqual(EVENT_COST_PART_IDS);
  });
  it('one line typed: the total waits, and says so', () => {
    const draft = [{cell: {line: 61.1, side: 'actual' as const, month: 2}, value: 300}];
    const next = recompute(applyDraft({plan, gmv, raw: legacy, closes: {}}, draft));
    expect(next.actual[61][2].value).toBeNull();
    expect(breakdown(61, 2, 'actual', next)!.hint).toMatch(/3 of the 4 lines still to type/);
  });
  it('a line has no target side (actual only)', () => {
    expect(breakdown(61.1, 2, 'target', model(legacy))).toBeNull();
    expect(breakdown(61.1, 2, 'actual', model(legacy))!.operands[0].kind).toBe('typed');
  });
});

describe('Fill in walks the 4 lines in place of Event costs', () => {
  const full = Object.fromEntries(LINES.map((l) => [l.id, [0]])) as LineSeries;
  it('an empty Event costs sends Fill in to the first empty of its 4 lines', () => {
    const l: LineSeries = {...full, event_costs: [null]};
    expect(nextEmptyLine(l, 0)).toBe(RENT);
    expect(nextEmptyLine(setLine(l, RENT, 0, 1), 0, RENT)).toBe(MANPOWER);
    expect(nextEmptyLine(withParts(l, 0, [1, 2, null, null]), 0, MANPOWER, DRIVERS)).toBe(SAMPLES);
    expect(nextEmptyLine(withParts(l, 0, [1, 2, 3, null]), 0, DRIVERS, SAMPLES)).toBeNull();
  });
  it('a month typed as one total never asks for the 4 lines', () => {
    expect(nextEmptyLine(full, 0)).toBeNull();
  });
});

describe('Ask Coop get_plan_pnl', () => {
  const plan = {...planFixture(), source: 'db' as const, notice: null, label: 'v1'};
  const nowKey = '2027-06';
  const rows = (r: LineSeries, i: number) => planPnl({plan, nowKey, gmv, lines: r, closes: {}})[i].rows;
  it('returns the 4 lines in a split month, after Event costs', () => {
    const r = rows(withParts(raw, 3, [300, 200, 100, 50]), 3);
    const names = r.map((x) => x.line);
    const k = names.indexOf('Events cost');
    expect(names.slice(k, k + 5)).toEqual(['Events cost', 'Booth / venue rent', 'Ditas & manpower', 'Transport', 'Samples']);
    expect(r[k].actual).toBe(650);
    expect(r.slice(k + 1, k + 5).map((x) => x.actual)).toEqual([300, 200, 100, 50]);
  });
  it('a month typed as one total: Event costs says so, and the 4 empty lines are left out', () => {
    const r = rows(raw, 3);
    const ec = r.find((x) => x.line === 'Events cost')!;
    expect(ec.actual).toBe(1_000);
    expect(ec.why).toMatch(/one total/);
    expect(r.some((x) => x.line === 'Booth / venue rent')).toBe(false);
  });
});

describe('Undo of a split puts the one total back', () => {
  const ms = ['2026-09-01', '2026-10-01'];
  it('a month typed as one total gets its total back; a month already split, or another line, does not', async () => {
    const {splitUndo} = await import('../src/plan-compute');
    const before: LineSeries = {event_costs: [48_000, 71_200], event_rent: [null, 30_000], event_manpower: [null, 26_000], event_drivers: [null, 9_000], event_samples: [null, 6_200]};
    expect(splitUndo(before, [{month: '2026-09-01', metric: 'event_rent'}, {month: '2026-09-01', metric: 'event_drivers'}], ms)).toEqual([{month: '2026-09-01', amount: 48_000}]);
    expect(splitUndo(before, [{month: '2026-10-01', metric: 'event_rent'}], ms)).toEqual([]);
    expect(splitUndo(before, [{month: '2026-09-01', metric: 'salaries'}], ms)).toEqual([]);
  });
});

describe('BHR-15 review 1', () => {
  const plan = planFixture();
  const inputs = {plan, gmv, raw: {...raw}, closes: {}};
  it('Minor 7: the Event costs Result can\'t be typed until all 4 lines are in (one line alone never lands a total)', async () => {
    const {resultTypeable} = await import('../src/plan-model');
    const {options} = await import('../src/plan-solve');
    const legacy = breakdown(61, 2, 'actual', recompute(inputs))!;
    expect(resultTypeable(legacy)).toBe(false);
    // Proof the input offered nothing: every option for a typed result is disabled.
    expect(options(inputs, 61, 2, 'actual', 2_000).every((o) => o.disabled !== null)).toBe(true);
    const waiting = {...inputs, raw: withParts(raw, 2, [300, null, null, null])};
    expect(resultTypeable(breakdown(61, 2, 'actual', recompute(waiting))!)).toBe(false);
    const split = {...inputs, raw: withParts(raw, 2, [300, 200, 100, 50])};
    expect(resultTypeable(breakdown(61, 2, 'actual', recompute(split))!)).toBe(true);
    expect(options(split, 61, 2, 'actual', 2_000).some((o) => o.disabled === null)).toBe(true);
    expect(resultTypeable(breakdown(62, 2, 'actual', recompute(inputs))!)).toBe(true); // other rows unchanged
  });
  it('Minor 4: a peso line the solver worked out is saved in whole centavos; a multiple is not rounded', () => {
    const draft = [{cell: {line: 61.1, side: 'actual' as const, month: 2}, value: 1_234.56789}, {cell: {line: 9, side: 'actual' as const, month: 2}, value: 3.14159}];
    const a = savePayload(draft, inputs, '2026-12').actuals;
    expect(a.find((x) => x.metric === RENT)!.amountPhp).toBe(1_234.57);
    expect(a.find((x) => x.metric === 'roas')!.amountPhp).toBe(3.14159);
  });
});
