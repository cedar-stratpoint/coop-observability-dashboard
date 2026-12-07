// BHR-14: get_plan_pnl answers P&L questions with the numbers /health-report shows. Synthetic plan only (the repo is public: no workbook figure).
import {describe, expect, it, vi} from 'vitest';
vi.mock('server-only', () => ({}));
import {GAP, LINES, monthPhase, resolveActuals, type ActualCell, type ClosedMonth, type LineSeries, type PlanData} from '../src/plan-compute';
import {SHEET_ROWS, actualKind, isSingle, sheetActuals, sheetCtx, sheetStatus, targetId} from '../src/plan-sheet';
import {cmMonths, pctOfGmv} from '../src/plan-cm3';
import {PNL_LINE_NAMES, planPnl, pnlValue, type PlanPnlSource} from '../src/plan-pnl';
import {readPlanPnlInput, shapePlanPnl} from '../src/chat/plan-pnl-tool';
import {chatTools} from '../src/chat/tool-defs';
import {bindBlock, totalRow} from '../src/chat/bind';
import {assertRequestShape} from '../src/chat/request-shape';
import {createExecutors, statusFor} from '../src/chat/tool-executors';
import {TOOL_ALLOWLIST} from '../src/chat/tools';
import {buildLiveContextBlock, buildStaticSystem} from '../src/chat/context';
import {buildDegradedPreamble, buildPreamble} from '../src/chat/preamble';
import type {MetricData} from '../src/chat/result-types';

const MONTHS = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01'];
const NOW_KEY = '2026-12';
const n = MONTHS.length;
// Synthetic targets for every sheet row with a unit: money in pesos, shares as fractions. Not the workbook.
const targets: Record<string, (number | null)[]> = {};
for (const r of SHEET_ROWS) {
  if (!r.unit) continue;
  const base = r.unit === 'pct' ? 0.1 + (r.row % 7) / 100 : r.unit === 'check' ? 1 : r.unit === 'x' || r.unit === 'months' ? 2 + (r.row % 3) : 1000 * r.row;
  targets[targetId(r)] = MONTHS.map((_, i) => base * (1 + i / 10));
}
const PLAN: PlanData = {source: 'db', notice: null, label: 'Synthetic plan', versionId: 7, months: MONTHS, targets} as PlanData;
const cell = (v: number | null, state: ActualCell['state'] = 'ok'): ActualCell => (v === null ? GAP : {value: v, state});
// Aug to Nov: all three channels; Dec (current) so far; Jan (future) nothing. Website in October is partial.
const GMV: Record<string, ActualCell[]> = {
  gmv_marketplace: [cell(600_000), cell(650_000), cell(700_000), cell(720_000), cell(100_000), GAP],
  gmv_website: [cell(300_000), cell(310_000), cell(320_000, 'partial'), cell(330_000), cell(50_000), GAP],
  gmv_events: [cell(100_000), cell(0), cell(120_000), cell(90_000), cell(10_000), GAP],
  gmv_total: [cell(1_000_000), cell(960_000), cell(1_140_000, 'partial'), cell(1_140_000), cell(160_000), GAP],
};
// Every typed line filled Aug to Oct; November is missing marketplace COGS (the waiting case).
const LINES_IN: LineSeries = Object.fromEntries(LINES.map((l, k) => [l.id, MONTHS.map((_, i) => (i < 4 ? 10_000 + k * 1_000 + i : null))]));
LINES_IN.marketplace_cogs = [300_000, 310_000, 320_000, null, null, null];
LINES_IN.opening_cash = [500_000, null, null, null, null, null];
const CLOSES: Record<string, ClosedMonth> = {'2026-08-01': {by: 'admin@example.com', at: '2026-09-05T00:00:00Z', planVersion: 7, gmv: {gmv_marketplace: cell(600_000), gmv_website: cell(300_000), gmv_events: cell(100_000), gmv_total: cell(1_000_000)}}};
const SRC: PlanPnlSource = {plan: PLAN, nowKey: NOW_KEY, gmv: GMV, lines: LINES_IN, closes: CLOSES, notes: []};

const row = (months: ReturnType<typeof planPnl>, month: string, line: string) => months.find((m) => m.month === month)?.rows.find((r) => r.line === line);

describe('readPlanPnlInput', () => {
  it('takes nothing, or optional months and lines', () => {
    expect(readPlanPnlInput(undefined)).toEqual({months: null, lines: null});
    expect(readPlanPnlInput({})).toEqual({months: null, lines: null});
    expect(readPlanPnlInput({months: ['2026-11', '2026-11']})).toEqual({months: ['2026-11'], lines: null});
    expect(readPlanPnlInput({lines: ['marketplace cm3']})).toEqual({months: null, lines: ['Marketplace CM3']});
  });
  it('refuses unknown keys, bad months and unknown lines with the allowed values', () => {
    const e = (x: unknown) => (readPlanPnlInput(x) as {error: string}).error;
    expect(e({channel: 'mp'})).toMatch(/Unknown key channel\. Allowed keys: months/);
    expect(e({months: '2026-11'})).toMatch(/YYYY-MM/);
    expect(e({months: ['2026-13']})).toMatch(/YYYY-MM/);
    expect(e({months: ['Nov']})).toMatch(/YYYY-MM/);
    expect(e({months: Array.from({length: 13}, (_, i) => `2026-${String((i % 12) + 1).padStart(2, '0')}`)})).toMatch(/1 to 12/);
    expect(e({lines: ['Net profit after tax']})).toMatch(/Unknown line .*Allowed values: .*EBITDA/);
    expect(e([])).toMatch(/object/);
  });
  it('a month outside the plan is refused with the plan range', () => {
    expect(shapePlanPnl({months: ['2025-01'], lines: null}, SRC)).toEqual({error: '2025-01 is not in the plan. Allowed values: 2026-08 to 2027-01 (YYYY-MM).'});
  });
});

describe('planPnl: the page\'s numbers, row by row', () => {
  const months = planPnl(SRC);
  it('flags phase and closed months', () => {
    expect(months.map((m) => [m.month, m.phase, m.closed])).toEqual([['2026-08', 'past', true], ['2026-09', 'past', false], ['2026-10', 'past', false], ['2026-11', 'past', false], ['2026-12', 'current', false], ['2027-01', 'future', false]]);
  });
  it('equals the page compute (resolveActuals → sheetActuals → sheetStatus, cmMonths) for every row and month', () => {
    const resolved = resolveActuals(PLAN, GMV, LINES_IN, CLOSES);
    const sheet = sheetActuals(PLAN, resolved.actuals, resolved.lines);
    const cm = cmMonths(PLAN, sheet);
    const word: Record<string, string> = {ok: 'met', bad: 'missed', waiting: 'waiting', partial: 'partial', live: 'in progress', future: 'not started', modelled: 'modelled', info: 'not judged'};
    let checked = 0;
    for (const r of SHEET_ROWS.filter((x) => x.unit && !isSingle(x) && actualKind(x.row) !== null)) {
      for (let i = 0; i < n; i++) {
        const out = months[i].rows.find((x) => x.sheetRow === r.row);
        const phase = monthPhase(MONTHS[i], NOW_KEY);
        const c = sheet[r.row]?.[i] ?? GAP;
        const t = PLAN.targets[targetId(r)]?.[i] ?? null;
        if (!out) continue; // left out: no value at all, a future month, or an opening balance after the first month
        const s = sheetStatus({row: r, actual: c, target: t, phase, ctx: sheetCtx(r, PLAN, resolved.actuals, i)});
        expect(out.status, `row ${r.row} ${MONTHS[i]}`).toBe(s === 'waiting' && c.value !== null ? 'not judged' : word[s]); // a value whose judgement waits for its GMV base
        expect(out.actual, `row ${r.row} ${MONTHS[i]}`).toEqual(phase === 'future' ? null : pnlValue(r, c.value));
        expect(out.target).toEqual(pnlValue(r, t));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
    for (let i = 0; i < 5; i++) {
      const mp = cm[i].actual.mp;
      expect(row(months, MONTHS[i].slice(0, 7), 'Marketplace CM3')?.actual).toEqual(mp.cm3.value === null ? null : Math.round(mp.cm3.value));
      expect(row(months, MONTHS[i].slice(0, 7), 'Marketplace CM3')?.target).toEqual(Math.round(cm[i].target.mp.cm3.value as number));
      const p = pctOfGmv(mp.cm1.value, mp.gmv.value);
      expect(row(months, MONTHS[i].slice(0, 7), 'Marketplace CM1 % of GMV')?.actual).toEqual(p === null ? null : Math.round(p * 10) / 10);
    }
  });
  it('a missing typed line waits (actual null, never 0) and so does everything built on it, with what it waits for', () => {
    expect(row(months, '2026-11', 'Marketplace COGS')).toMatchObject({actual: null, status: 'waiting'});
    expect(row(months, '2026-11', 'Gross Profit (CM1)')).toMatchObject({actual: null, status: 'waiting'});
    expect(row(months, '2026-11', 'Marketplace CM1')).toMatchObject({actual: null, status: 'waiting', why: expect.stringMatching(/fill .*Marketplace COGS/i)});
    for (const m of months) for (const r of m.rows) if (r.status === 'waiting') expect(r.actual, `${m.month} ${r.line}`).toBeNull();
  });
  it('pesos are whole, percents one decimal, a partial source is partial, the current month is in progress', () => {
    expect(row(months, '2026-09', 'Marketplace GMV')).toEqual({line: 'Marketplace GMV', sheetRow: 48, unit: '₱', actual: 650_000, target: expect.any(Number), status: expect.stringMatching(/met|missed/)});
    expect(row(months, '2026-10', 'Website GMV')?.status).toBe('partial');
    expect(row(months, '2026-12', 'Marketplace GMV')?.status).toBe('in progress');
    const pct = row(months, '2026-09', 'Marketplace CM1 % of GMV')!;
    expect(pct.unit).toBe('%');
    expect(Number.isInteger((pct.actual as number) * 10)).toBe(true);
  });
  it('every line name is unique', () => {
    expect(new Set(PNL_LINE_NAMES).size).toBe(PNL_LINE_NAMES.length);
  });
});

describe('shapePlanPnl: the result the model reads and render_* binds', () => {
  it('defaults to every month up to the current one, stores rows with an id-able shape, and stays compact', () => {
    const out = shapePlanPnl({months: null, lines: null}, SRC);
    if ('error' in out) throw new Error(out.error);
    const ms = out.model.months as {month: string; closed: boolean; rows: unknown[][]}[];
    expect(ms.map((m) => m.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(ms[0].closed).toBe(true);
    expect(out.result.metric).toBe('plan_pnl');
    expect(out.result.rows.length).toBe(ms.reduce((t, m) => t + m.rows.length, 0));
    expect(JSON.stringify(out.model).length).toBeLessThan(30_000); // five months of the whole worksheet
  });
  it('a narrowed line by month carries its unit, so a chart can draw it', () => {
    const out = shapePlanPnl({months: null, lines: ['Marketplace CM3']}, SRC);
    if ('error' in out) throw new Error(out.error);
    expect(out.result.rows.map((r) => r.line)).toEqual(Array(5).fill('Marketplace CM3'));
    expect(out.result.columns.find((c) => c.key === 'actual')?.unit).toBe('PHP');
  });
  it('several lines keep text value columns, so a chart refuses instead of zig-zagging them into one series', () => {
    const out = shapePlanPnl({months: null, lines: ['Marketplace CM1', 'Marketplace CM3']}, SRC);
    if ('error' in out) throw new Error(out.error);
    expect(out.result.columns.filter((c) => c.key === 'actual' || c.key === 'target').map((c) => c.unit)).toEqual(['text', 'text']);
    let k = 0;
    const bound = bindBlock('render_chart', {block: 'new', source: 'r1', kind: 'auto', title: 'CM'}, new Map([['r1', {...out.result, id: 'r1'}]]), () => `b${++k}`);
    expect('error' in bound ? [] : bound.blocks.filter((b) => b.kind === 'chart')).toEqual([]); // no chart of two lines interleaved in one series
    const single = shapePlanPnl({months: null, lines: ['Marketplace GMV']}, SRC);
    if ('error' in single) throw new Error(single.error);
    const ok = bindBlock('render_chart', {block: 'new', source: 'r2', kind: 'line', title: 'GMV'}, new Map([['r2', {...single.result, id: 'r2'}]]), () => `b${++k}`);
    expect('error' in ok ? [] : ok.blocks.filter((b) => b.kind === 'chart')).toHaveLength(1); // one line by month still draws
  });
  it('never adds P&L lines into a Total row (CM3 across months, month-end balances), and keeps each row\'s why', () => {
    const one = shapePlanPnl({months: null, lines: ['Cash balance, month-end']}, SRC);
    if ('error' in one) throw new Error(one.error);
    expect(one.result.meta.measures.map((m) => [m.key, m.kind])).toEqual([['actual', 'derived'], ['target', 'derived']]);
    expect(totalRow(one.result, one.result.columns, one.result.rows)).toBeNull();
    const cm = shapePlanPnl({months: ['2026-11'], lines: ['Marketplace CM1']}, SRC);
    if ('error' in cm) throw new Error(cm.error);
    expect(cm.result.rows[0]).toMatchObject({status: 'waiting', actual: null, why: expect.stringMatching(/fill/)});
  });
  it('twelve months of the whole worksheet stay under 64 KB (the Explore and CRM result caps)', () => {
    const months12 = Array.from({length: 12}, (_, i) => new Date(Date.UTC(2026, 7 + i, 1)).toISOString().slice(0, 10));
    const t12: Record<string, (number | null)[]> = Object.fromEntries(Object.entries(targets).map(([k, v]) => [k, months12.map((_, i) => v[i % n])]));
    const g12 = Object.fromEntries(Object.entries(GMV).map(([k, v]) => [k, months12.map((_, i) => v[i % 4])]));
    const l12: LineSeries = Object.fromEntries(Object.entries(LINES_IN).map(([k, v]) => [k, months12.map((_, i) => v?.[i % 4] ?? null)]));
    const out = shapePlanPnl({months: months12.map((m) => m.slice(0, 7)), lines: null}, {plan: {...PLAN, months: months12, targets: t12}, nowKey: '2027-08', gmv: g12, lines: l12, closes: {}, notes: []});
    if ('error' in out) throw new Error(out.error);
    expect((out.model.months as unknown[]).length).toBe(12);
    expect(JSON.stringify(out.model).length).toBeLessThan(64 * 1024);
  });
  it('one waiting line with no target, kept by lines, is "waiting", not the empty-plan message (review 2, N1)', () => {
    const t = {...targets, ad_website: MONTHS.map(() => null)};
    const l: LineSeries = {...LINES_IN, ad_website: [1, 2, 3, null, null, null]};
    const out = shapePlanPnl({months: ['2026-11'], lines: ['Website ad spend']}, {...SRC, plan: {...PLAN, targets: t}, lines: l});
    if ('error' in out) throw new Error(out.error);
    expect(out.result.rows).toEqual([expect.objectContaining({month: '2026-11', line: 'Website ad spend', actual: null, target: null, status: 'waiting'})]);
  });
  it('a demo or empty plan is one short message, not a page of empty waiting rows', () => {
    const empty: PlanData = {...PLAN, source: 'seed', targets: {}} as PlanData;
    const gaps = Object.fromEntries(Object.keys(GMV).map((k) => [k, MONTHS.map(() => GAP)]));
    const out = shapePlanPnl({months: null, lines: null}, {plan: empty, nowKey: NOW_KEY, gmv: gaps, lines: {}, closes: {}, notes: ['Demo mode: no database is connected.']});
    expect(out).toEqual({error: expect.stringMatching(/^The plan has no targets or results for 2026-08 to 2026-12 \(Demo mode/)});
    expect(JSON.stringify(out).length).toBeLessThan(300);
  });
});

describe('get_plan_pnl wiring', () => {
  const NOW = new Date('2026-12-07T04:00:00Z');
  const data = async () => ({source: 'mock', orders: [], events: [], prices: [], priceChanges: [], bulkReads: []}) as unknown as MetricData;
  it('is registered only with the plan seam, stores its result with an id, and a failed read is a plain error', async () => {
    expect(TOOL_ALLOWLIST).toContain('get_plan_pnl');
    expect(createExecutors({data, now: NOW, user: null}).get_plan_pnl).toBeUndefined();
    const ex = createExecutors({data, now: NOW, user: null, plan: async () => SRC});
    const r = (await ex.get_plan_pnl!({months: ['2026-11'], lines: ['EBITDA']})) as {id: string; months: unknown[]};
    expect(r.id).toMatch(/^r\d+$/);
    expect(r.months).toHaveLength(1);
    const bad = createExecutors({data, now: NOW, user: null, plan: async () => { throw new Error('db down'); }});
    expect(await bad.get_plan_pnl!({})).toEqual({error: expect.stringMatching(/could not be read/)});
    expect(await ex.get_plan_pnl!({foo: 1})).toEqual({error: expect.stringMatching(/Unknown key foo/)});
    expect(statusFor('get_plan_pnl', {})).toBe('Reading the P&L');
  });
  it('is not strict, passes the request-shape guard, and adds no strict byte (8,099 with everything on)', () => {
    const all = chatTools({explore: true, crm: true, contacts: true, sku: true, plan: true});
    const t = all.find((x) => x.name === 'get_plan_pnl')!;
    expect(t.strict).toBe(false);
    expect(JSON.stringify(all.filter((x) => x.strict).map((x) => x.input_schema)).length).toBe(8099);
    expect(() => assertRequestShape({model: 'm', max_tokens: 1, messages: [], tools: all} as never, {info: () => undefined, error: () => undefined})).not.toThrow();
    expect(chatTools({explore: false, crm: false}).some((x) => x.name === 'get_plan_pnl')).toBe(false);
  });
});

describe('prompt variants (knowledge/lessons/prompt-must-not-contradict-the-tools.md)', () => {
  // A sentence that names P&L data (or Website figures, ad spend, Meta ads: the P&L has Website GMV and ad spend lines) and denies it, without naming
  // get_plan_pnl as the exception. Catches the pre-fix lines "Website ad spend / ROAS is unavailable", "Website figures come only from the digest" and
  // "Meta ads … not available".
  const TOPIC = /p&l|profit|margin|plan|target|net income|ebitda|cash|ad spend|website|meta ads/i;
  const DENIAL = /not available|unavailable|cannot be answered|only from the (stored )?digests?|from the (stored )?digests? only|\bdigest only|not connected/i;
  const denials = (text: string) => text.split(/(?<=[.!?])\s+|\n/).filter((x) => TOPIC.test(x) && DENIAL.test(x) && !/get_plan_pnl/.test(x));
  const data = {source: 'live', orders: [], events: [], prices: [], priceChanges: [], bulkReads: []} as unknown as MetricData;
  const NOW = new Date('2026-12-07T04:00:00Z');
  it('every variant that sends the tool names get_plan_pnl in its per-turn preamble (the cached prompt is at its budget), and no prompt text denies P&L data', () => {
    for (const explore of [false, true]) for (const crm of [false, true]) for (const website of [false, true]) {
      const tag = `explore=${explore} crm=${crm} website=${website}`;
      const sys = buildStaticSystem({tools: true, explore, crm, website});
      const live = buildLiveContextBlock({explore, crm, website});
      const pre = buildPreamble(data, NOW, '', null, {explore, flags: {website, crm}});
      expect(pre, tag).toMatch(/get_plan_pnl/);
      for (const text of [sys, live, pre]) expect(denials(text), tag).toEqual([]);
      expect(chatTools({explore, crm, contacts: explore, sku: true, plan: true}).find((t) => t.name === 'get_plan_pnl')?.description).toMatch(/P&L/);
    }
  });
  it('the check catches the lines it was written for (review 1, Important 1)', () => {
    for (const old of ['- **Website** — Meta (Facebook/Instagram) ads. **Not yet connected**, so Website ad spend / ROAS is unavailable; say so rather than guessing.', 'Website figures come only from the digest.', 'Traffic, Meta ads and customer-level data are not available: say so plainly.', 'Not available: Traffic (sample data only), Meta ads (not connected).']) {
      expect(denials(old), old).not.toEqual([]);
    }
  });
  it('digest-only mode (no tools sent) never names the tool', () => {
    expect(buildStaticSystem({tools: false})).not.toMatch(/get_plan_pnl/);
    expect(buildDegradedPreamble(NOW)).not.toMatch(/get_plan_pnl/);
  });
});
