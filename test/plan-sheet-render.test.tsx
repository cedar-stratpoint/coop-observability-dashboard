// BHR-06 owner layout (2026-11-06): the All months grid IS the Business Plan sheet. Renders the real rows component and checks: every non-structural
// sheet row has a target line; only actual-capable rows have an actual line (an entry cell on a typed row, a computed value on a formula row); the
// itemised overhead rows are typed in place; row 39 is their sum and is never typed; a blank row leaves the total waiting. Synthetic numbers only.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

// The vitest config has no '@' alias: map the ids the component imports to the real modules.
vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-help', async () => await import('../src/plan-help'));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-sheet', async () => await import('../src/plan-sheet'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
vi.mock('@/src/plan-history', async () => await import('../src/plan-history'));
vi.mock('@/src/plan-breakdown', async () => await import('../src/plan-breakdown'));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
import {SheetRows, sourceTip, type Edit} from '../components/analyst/plan-sheet-rows';
import {historyItems} from '../src/plan-history';
import {withTotals, type PlanData} from '../src/plan-compute';
import {SHEET_ROWS, actualKind} from '../src/plan-sheet';

const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
const plan: PlanData = {source: 'db', notice: null, label: 'v', months, targets: {r33: [1000, 1000, 1000], overhead: [5000, 5000, 5000]}};
// Aug: every overhead row typed; Sep: rent blank; Oct: nothing.
const lines = withTotals({salaries: [1000, 1000, null], rent: [200, null, null], accounting: [50, 50, null], tech: [30, 30, null], growth_consultant: [20, 20, null], rnd: [100, 100, null]});
const edit = (canEdit: boolean): Edit => ({canEdit, lines, closes: {}, today: '2026-11-06', save: async () => null, close: async () => null, askUnlock: () => {}, ring: null, clearRing: () => {}, next: () => false, openCell: () => {}});
const render = (inputsOpen: boolean, canEdit = true) => renderToStaticMarkup(
  <table><tbody><SheetRows plan={plan} nowKey="2026-11" actuals={{}} edit={edit(canEdit)} col={() => ''} onWhy={() => {}} inputsOpen={inputsOpen} setInputsOpen={() => {}} /></tbody></table>,
);
/** Every <tr> as its opening-tag attributes and its inner HTML. */
const trs = (html: string) => [...html.matchAll(/<tr([^>]*)>(.*?)<\/tr>/g)].map((m) => ({attrs: m[1], inner: m[2]}));
const line = (html: string, attr: string, row: number | string) => trs(html).find((t) => t.attrs.includes(`${attr}="${row}"`));
const VALUE_KINDS = ['input', 'formula', 'check', 'static'];

describe('the grid is the sheet: a target line per row, an actual line only where an actual can exist', () => {
  const html = render(true);
  it.each(SHEET_ROWS.filter((r) => VALUE_KINDS.includes(r.kind) && !r.actualOnly).map((r) => r.row))('row %i renders its target line', (row) => {
    expect(line(html, 'data-sheet-row', row)?.attrs, `row ${row}`).toContain('data-line-kind="target"');
  });
  it.each(SHEET_ROWS.filter((r) => r.kind !== 'header').map((r) => r.row))('row %i has an actual line only if it can have an actual', (row) => {
    const actual = line(html, 'data-sheet-actual', row);
    expect(!!actual, `row ${row}`).toBe(actualKind(row) !== null);
    if (actual) expect(actual.attrs).toContain(`data-actual-kind="${actualKind(row)}"`);
  });
  it('section headers, label rows and spacers have no actual line', () => {
    for (const r of SHEET_ROWS.filter((x) => ['section', 'label', 'spacer'].includes(x.kind))) expect(line(html, 'data-sheet-actual', r.row), `row ${r.row}`).toBeUndefined();
  });
  it('rows follow the sheet order', () => {
    const order = trs(html).map((t) => /data-sheet-row="(\d+)"/.exec(t.attrs)?.[1]).filter(Boolean).map(Number);
    expect(order).toEqual([...new Set(order)].sort((a, b) => a - b));
    expect(order[0]).toBe(5);
    expect(order[order.length - 1]).toBe(125);
  });
});

describe('itemised overhead: rows 33 to 38 typed in place, row 39 the computed sum', () => {
  const html = render(true);
  it.each([[33, 'salaries'], [34, 'rent'], [35, 'accounting'], [36, 'tech'], [37, 'growth_consultant'], [38, 'rnd']])('row %i has a cell per month for %s that opens its breakdown (BHR-11: typed in the modal)', (row, id) => {
    const a = line(html, 'data-sheet-actual', row)!;
    for (const m of months) expect(a.inner, `${id} ${m}`).toMatch(new RegExp(`<button[^>]*data-line="${id}"[^>]*data-month="${m}"[^>]*data-flow="breakdown"`));
  });
  it('row 39 (total overhead) has no entry cell anywhere: never typed (BHR-10 overrides the total on row 74, in the P&L)', () => {
    const a = line(html, 'data-sheet-actual', 39)!;
    expect(a.attrs).toContain('data-actual-kind="computed"');
    expect(a.inner).not.toContain('<input');
    expect(html).not.toMatch(/data-line="content_other"/);
  });
  it('row 39 shows the sum of its rows, and waits (never 0) when a row is blank', () => {
    const cells = [...line(html, 'data-sheet-actual', 39)!.inner.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1]);
    expect(cells[0]).toContain('>1.4<'); // 1,000 + 200 + 50 + 30 + 20 + 100 pesos, in the sheet's thousands with one decimal
    expect(cells[1]).toContain('waiting'); // Sep: rent blank
    expect(cells[1]).not.toContain('0.0');
    expect(cells[2]).toContain('waiting');
  });
});

describe('INPUTS — DRIVERS collapses with its toggle; read-only viewers get no inputs', () => {
  it('collapsed: rows 6 to 46 are not rendered, the toggle says it is closed', () => {
    const html = render(false);
    for (let r = 6; r <= 46; r++) expect(line(html, 'data-sheet-row', r), `row ${r}`).toBeUndefined();
    expect(html).toMatch(/data-testid="inputs-toggle"[^>]*|aria-expanded="false"/);
    expect(html).toContain('aria-expanded="false"');
  });
  it('a viewer sees the typed values but never an input', () => {
    const html = render(true, false);
    expect(html).not.toContain('<input');
    expect(line(html, 'data-sheet-actual', 33)!.inner).toContain('1');
  });
});

describe('L4: rows 47 and 80 repeat the month headings, like the sheet', () => {
  const html = render(true);
  it.each([47, 80])('row %i shows one month label per month column', (row) => {
    const tr = line(html, 'data-sheet-row', row)!;
    const cells = [...tr.inner.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1]);
    expect(cells.slice(1).map((c) => c.replace(/&#x27;/g, "'"))).toEqual(["Aug'26", "Sep'26", "Oct'26"]);
  });
});

describe('L6: long sheet labels are clamped to three lines on a phone, the full text kept', () => {
  const html = render(true);
  it.each([38, 100, 102, 110])('row %i: the label text is the sheet label, with a title and a three-line clamp', (row) => {
    const r = SHEET_ROWS.find((x) => x.row === row)!;
    const th = /<th[^>]*>(.*?)<\/th>/.exec(line(html, 'data-sheet-row', row)!.inner)!;
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    expect(th[0]).toContain(`title="${esc(r.label.trim())}"`);
    expect(th[1]).toContain(esc(r.label.trim()));
    expect(th[1]).toContain('max-md:line-clamp-3');
  });
  it.each([93, 117])('section row %i: clamped with a title too', (row) => {
    const r = SHEET_ROWS.find((x) => x.row === row)!;
    const tr = line(html, 'data-sheet-row', row)!;
    expect(tr.inner).toContain('max-md:line-clamp-3');
    expect(tr.inner).toContain('title="');
    expect(tr.inner.replace(/&amp;/g, '&').replace(/&#x27;/g, "'")).toContain(r.label);
  });
});

describe('BHR-07: every actual line shows one small icon for where it comes from (owner: chips and "fill" text were too cluttered)', () => {
  const html = render(true);
  const label = (row: number | string) => /<th[^>]*>(.*?)<\/th>/.exec(line(html, 'data-sheet-actual', row)!.inner)![1];
  const text = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
  it.each([[33, 'type'], [44, 'type'], [9, 'type'], ['opening_cash', 'type'], [48, 'auto'], [51, 'auto'], [71, 'calc'], [56, 'calc']] as const)('row %s: one %s icon button, no words', (row, kind) => {
    const th = label(row);
    expect(th.match(/<button/g)?.length, `row ${row}`).toBe(1);
    expect(th).toContain(`data-source="${kind}"`);
    expect(th).toContain('<svg');
    expect(text(th).trim().toLowerCase()).toMatch(/^(actual|opening cash)$/); // no chip words beside the label
  });
  it('the icon says what it is to a screen reader', () => {
    expect(label(71)).toMatch(/aria-label="Worked out by a formula: where this actual comes from"/);
    expect(label(48)).toMatch(/aria-label="Filled in by Coop: where this actual comes from"/);
  });
  it('the tip text: typed, auto and calc (with the rows that feed it)', () => {
    expect(sourceTip({kind: 'type', from: 'every month'} as never)).toBe('You type this every month.');
    expect(sourceTip({kind: 'type', from: 'once'} as never)).toBe('You type this once, in the first month.');
    expect(sourceTip({kind: 'auto', from: 'Shopee + Lazada'} as never)).toBe('Filled in by Coop from Shopee + Lazada.');
    expect(sourceTip({kind: 'calc', from: '= rows 66-70', feeds: [66, 67, 68, 69, 70]} as never)).toBe('Worked out: Marketplace ad spend + Website ad spend + Events ad spend + Content &amp; Socials spend + Other spend costs. It fills in once the ad spend lines are typed.'.replace('&amp;', '&'));
    expect(sourceTip({kind: 'calc', from: '= 53 ÷ 49', feeds: [53]} as never)).toBe('Worked out: Website COGS ÷ Website GMV. It fills in once Website COGS is typed.');
  });
  it('the owner example: row 71 waits with an empty-looking cell, the lines to fill only in the hover title and for screen readers', () => {
    const cells = [...line(html, 'data-sheet-actual', 71)!.inner.matchAll(/<td[^>]*>(.*?)<\/td>/g)];
    expect(cells).toHaveLength(3);
    for (const c of cells) {
      expect(c[0]).toContain('title="Waiting: fill the ad spend lines"');
      expect(c[1]).toContain('<span class="sr-only">waiting, fill the ad spend lines</span>'); // BHR-10: an editor also gets the (empty) entry cell beside it
    }
  });
});

describe('BHR-07: every empty typed cell in an open month is highlighted', () => {
  // Aug closed, Sep past and open, Oct the current month, Nov ahead.
  const m4 = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'];
  const p4: PlanData = {...plan, months: m4};
  const l4 = withTotals({salaries: [1000, 1000, null, null], rnd: [null, null, null, null]});
  const e4: Edit = {...edit(true), lines: l4, closes: {'2026-08-01': {by: 'a', at: '2026-09-02', planVersion: 1, gmv: {}}}};
  const html = renderToStaticMarkup(<table><tbody><SheetRows plan={p4} nowKey="2026-10" actuals={{}} edit={e4} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
  const tds = (row: number | string) => [...line(html, 'data-sheet-actual', row)!.inner.matchAll(/<td([^>]*)>/g)].map((m) => m[1]);
  const need = (attrs: string) => /class="[^"]*\bbhr-need\b/.test(attrs);
  it.each([38, 66, 87, 9])('row %i (empty): highlighted in Sep and Oct, not in closed Aug, not in Nov ahead', (row) => {
    expect(tds(row).map(need)).toEqual([false, true, true, false]);
  });
  it('a typed cell with a value is not highlighted (salaries, Sep)', () => {
    expect(tds(33).map(need)).toEqual([false, false, true, false]);
  });
  it('typed-once lines are highlighted in the first month only, and only while it is open', () => {
    expect(tds(44).map(need)).toEqual([false, false, false, false]); // Aug is closed
  });
  it('calc and auto lines are never highlighted', () => {
    for (const row of [39, 48, 51, 71, 90]) expect(tds(row).some(need), `row ${row}`).toBe(false);
  });
});


// Owner, 2026-11-06 ("cant fill ?"): on a phone the grid shows 3 months; the typed-once lines (opening cash, opening inventory, opening customers)
// take the FIRST month only, so a window that starts later showed an empty row. The first visible cell now offers to jump back to that month.
describe('typed-once lines on a phone window that starts after the first month', () => {
  const win = (start: number) => renderToStaticMarkup(
    <table><tbody><SheetRows plan={plan} nowKey="2026-11" actuals={{}} edit={edit(true)} col={(i) => (i >= start ? '' : 'max-md:hidden')} win={{start, toFirst: () => {}}} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>,
  );
  it('the first visible month of opening cash says where to type it, phone only', () => {
    const cash = line(win(1), 'data-sheet-actual', 'opening_cash')!;
    expect(cash.inner).toMatch(/data-once-jump[^>]*>.*Type in Aug(&#x27;|')26/);
    expect(cash.inner.match(/data-once-jump/g)?.length).toBe(1);
    expect(cash.inner).toMatch(/md:hidden/);
  });
  it('no jump when the window already shows the first month', () => {
    expect(line(win(0), 'data-sheet-actual', 'opening_cash')!.inner).not.toMatch(/data-once-jump/);
  });
  it('opening inventory and opening customers get the same jump', () => {
    const html = win(1);
    expect(line(html, 'data-sheet-actual', 44)!.inner).toMatch(/data-once-jump/);
    expect(line(html, 'data-sheet-actual', 120)!.inner).toMatch(/data-once-jump/);
  });
});

// BHR-11 (approved mockup 2026-12-04): EVERY number cell, target or actual, input or computed, opens the breakdown modal. No cell holds an input any
// more (typing happens in the modal), no popover: the ⚡ warning is a note on the synced row inside the modal. A cell never grows: padding moves into the button.
describe('BHR-11: every number cell opens the breakdown modal', () => {
  const m4 = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'];
  const p4: PlanData = {...plan, months: m4};
  const ok = (value: number) => ({value, state: 'ok' as const});
  const actuals = {gmv_marketplace: m4.map(() => ok(86_300)), gmv_total: m4.map(() => ok(100_000)), cm1: [ok(55_100), ok(70_000), ok(55_100), {value: null, state: 'gap' as const}], cm1_pct: m4.map(() => ok(0.5))};
  const e4 = (canEdit: boolean, o: Partial<Edit> = {}): Edit => ({...edit(canEdit), lines: {overhead: [100_000, 100_000, 100_000, null]}, closes: {'2026-08-01': {by: 'a', at: '2026-09-02', planVersion: 1, gmv: {}}},
    overrides: {gmv_marketplace: [null, 70_000, null, null]}, sources: {gmv_marketplace: m4.map(() => 86_300)}, ...o});
  const html = (canEdit = true, o: Partial<Edit> = {}) => renderToStaticMarkup(<table><tbody><SheetRows plan={p4} nowKey="2026-10" actuals={actuals} edit={e4(canEdit, o)} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
  const tds = (h: string, row: number, attr = 'data-sheet-actual') => [...line(h, attr, row)!.inner.matchAll(/<td([^>]*)>(.*?)<\/td>/g)].map((m) => ({attrs: m[1], inner: m[2]}));
  it('no grid cell holds an input or a popover any more', () => {
    const h = html();
    expect(h).not.toContain('<input');
    expect(h).not.toContain('data-cell-popover');
  });
  it.each([48, 49, 50])('row %i (synced): a breakdown button in every month that has an actual, closed Aug too (read-only there); none in Nov ahead', (row) => {
    const cells = tds(html(), row);
    expect(cells.map((c) => c.inner.includes('aria-haspopup="dialog"'))).toEqual([true, true, true, false]);
    expect(cells[2].attrs).toContain(`data-mcell="actual|${row}|2"`);
  });
  it.each([51, 55, 56, 62, 71, 72, 74, 75, 57, 63, 73, 76, 77, 58])('computed row %i: each month up to now opens the modal on its model cell', (row) => {
    const cells = tds(html(), row);
    expect(cells).toHaveLength(4);
    for (const [i, c] of cells.slice(0, 3).entries()) { expect(c.attrs).toContain(`data-computed="${row}"`); expect(c.attrs).toContain(`data-mcell="actual|${row}|${i}"`); expect(c.inner).toContain('aria-haspopup="dialog"'); }
    expect(cells[3].inner).not.toContain('<button'); // Nov has no actual yet
  });
  it('target cells, input or computed, open the modal; a setting is one cell with month null', () => {
    const h = html();
    expect(tds(h, 51, 'data-sheet-row')[1].attrs).toContain('data-mcell="target|51|1"');
    expect(tds(h, 8, 'data-sheet-row')[1].attrs).toContain('data-mcell="target|8|1"');
    expect(tds(h, 8, 'data-sheet-row')[1].attrs).toContain('data-cell="target:r8|2026-09-01"');
    expect(h).toMatch(/data-mcell="target\|45\|null"/);
  });
  it('an untouched synced cell: a plain value button that Fill in can start (data-line, data-month, data-flow)', () => {
    const oct = tds(html(), 48)[2];
    expect(oct.inner).toMatch(/<button[^>]*data-line="gmv_marketplace"[^>]*data-month="2026-10-01"[^>]*data-flow="breakdown"/);
    expect(oct.inner).toContain('86.3');
    expect(oct.attrs).not.toContain('data-edited');
  });
  it('a typed-over cell is amber and names the synced value it replaced', () => {
    const sep = tds(html(), 48)[1];
    expect(sep.attrs).toContain('data-edited="true"');
    expect(sep.attrs).toContain('bg-[var(--amber-bg)]');
    expect(sep.attrs).toMatch(/title="Edited · Synced value ₱86.3k"/);
  });
  describe('which typed cells count as edited', () => {
    const sepRent = (o: Record<string, unknown>) => {
      const items = historyItems([{at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: '2026-09-01', metric: 'rent', action: 'edit', oldValue: null, newValue: 6000, reason: null, ...o} as never], {});
      const h = html(true, {history: {items, open: () => {}, revert: () => {}}});
      return [...h.matchAll(/<td([^>]*data-typed="rent"[^>]*)>(.*?)<\/td>/g)].map((m) => ({attrs: m[1], inner: m[2]})).find((c) => c.attrs.includes('data-cell="rent|2026-09-01"'))!;
    };
    it('a first fill (nothing before it) is normal: no amber', () => {
      const c = sepRent({});
      expect(c.attrs).not.toContain('data-edited');
      expect(c.attrs).not.toContain('bg-[var(--amber-bg)]');
    });
    it('a changed value is amber; the cell is a button (who changed it shows in its modal)', () => {
      const c = sepRent({oldValue: 5000});
      expect(c.attrs).toContain('data-edited="true"');
      expect(c.inner).toMatch(/<button[^>]*data-line="rent"/);
    });
    it('a clear of an existing value is amber too', () => {
      expect(sepRent({action: 'clear', oldValue: 5000, newValue: null}).attrs).toContain('bg-[var(--amber-bg)]');
    });
  });
  it('a closed month says so in the tooltip, for an editor', () => {
    expect(tds(html(), 48)[0].attrs).toContain('title="Aug&#x27;26 is closed. Unlock it to change this."');
  });
  it('a viewer still opens the (read-only) modal, and still sees which cell was edited', () => {
    const h = html(false);
    expect(tds(h, 48)[1].inner).toContain('aria-haspopup="dialog"');
    expect(tds(h, 48)[1].attrs).toContain('data-edited="true"');
  });
  it('without openCell (no modal on the page) a cell is plain text', () => {
    const h = html(true, {openCell: undefined});
    for (const c of tds(h, 56)) expect(c.inner).not.toContain('<button');
  });
  it('padding is stripped at every breakpoint on a clickable cell, so it never grows on click; a typed or synced button is the old input height', () => {
    for (const row of [48, 56]) for (const c of tds(html(), row).slice(1, 3)) expect(c.attrs, `row ${row}`).toContain('p-0 md:p-0');
    expect(tds(html(), 48)[2].inner).toContain('h-11 items-center justify-end md:h-[26px]');
    expect(tds(html(), 33)[2].inner).toContain('h-11 items-center justify-end md:h-[26px]');
  });
});

describe('BHR-13: the worksheet has no CM3-by-channel rows (they moved to the channel cards)', () => {
  const ok = (v: number) => ({value: v, state: 'ok' as const});
  const gmvs = {gmv_marketplace: [ok(600000), ok(1)], gmv_website: [ok(300000), ok(1)], gmv_events: [ok(100000), ok(1)]};
  // Aug fully typed (₱): COGS 300/150/40k, fees 40k, fulfilment 20k, events cost 10k, ads 60/30/5k, content 20k, other 5k. Sep: nothing typed.
  const typed = withTotals({marketplace_cogs: [300000, null], website_cogs: [150000, null], events_cogs: [40000, null], platform_fees: [40000, null], fulfilment: [20000, null], event_costs: [10000, null],
    ad_marketplace: [60000, null], ad_website: [30000, null], event_marketing: [5000, null], content_socials: [20000, null], other_spend: [5000, null]});
  const p: PlanData = {source: 'db', notice: null, label: 'v', months: months.slice(0, 2), targets: {gmv_marketplace: [600000, 1], gmv_website: [300000, 1], gmv_events: [100000, 1],
    r52: [300000, 0], r53: [150000, 0], r54: [40000, 0], platform_fees: [40000, 0], fulfilment: [20000, 0], event_costs: [10000, 0], ad_marketplace: [60000, 0], ad_website: [30000, 0], event_marketing: [5000, 0], r69: [20000, 0], r70: [5000, 0]}};
  const html = renderToStaticMarkup(
    <table><tbody><SheetRows plan={p} nowKey="2026-11" actuals={gmvs} edit={{...edit(true), lines: typed}} col={() => ''} onWhy={() => {}} inputsOpen={false} setInputsOpen={() => {}} /></tbody></table>,
  );
  it('CM3 is followed by its actual line and CM3 Margin %: no channel rows, no By channel toggle, no caption', () => {
    const order = trs(html).map((t) => /data-(?:sheet-row|sheet-actual)="([^"]+)"/.exec(t.attrs)?.[1]);
    expect(order.indexOf('72')).toBeGreaterThan(-1);
    expect(order.indexOf('73')).toBe(order.lastIndexOf('72') + 1);
    expect(html).not.toMatch(/data-channel-row|data-channels-toggle|data-channel-caption|data-channel-cell/);
    expect(html).not.toContain('By channel');
    expect(html).not.toContain('The three add up to CM3');
  });
});

describe('BHR-15: Event costs and its 4 lines (the approved mockup)', () => {
  const ms = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
  const p: PlanData = {source: 'db', notice: null, label: 'v', months: ms, targets: {}};
  // Sep: typed as one total; Oct: split (all 4); Nov: 1 of 4 (waiting); Dec: nothing.
  const l = withTotals({event_costs: [48_000, 71_200, null, null], event_rent: [null, 30_000, 36_000, null], event_manpower: [null, 26_000, null, null], event_drivers: [null, 9_000, null, null], event_samples: [null, 6_200, null, null]});
  const html = renderToStaticMarkup(
    <table><tbody><SheetRows plan={p} nowKey="2026-12" actuals={{}} edit={{...edit(true), lines: l}} col={() => ''} onWhy={() => {}} inputsOpen={false} setInputsOpen={() => {}} /></tbody></table>,
  );
  const cells = (inner: string) => [...inner.matchAll(/<td([^>]*)>(.*?)<\/td>/g)].map((m) => ({attrs: m[1], inner: m[2]}));
  it('the 4 lines sit right under row 61 as label rows (no target) with typed actual lines', () => {
    const rows = trs(html).map((t) => /data-sheet-(?:row|actual)="([\d.]+)"/.exec(t.attrs)?.[1]);
    const k = rows.indexOf('61');
    expect(rows.slice(k, k + 10)).toEqual(['61', '61', '61.1', '61.1', '61.2', '61.2', '61.3', '61.3', '61.4', '61.4']);
    expect(line(html, 'data-sheet-row', 61.1)!.attrs).toContain('data-actual-only');
    expect(line(html, 'data-sheet-actual', 61.1)!.attrs).toContain('data-actual-kind="typed"');
    expect(line(html, 'data-sheet-row', 61.1)!.inner).toContain('Booth / venue rent');
  });
  it('row 61 ACTUAL is worked out ("= 4 lines below"): the one total says so with Split, a part-typed month says waiting', () => {
    const a = line(html, 'data-sheet-actual', 61)!;
    expect(a.attrs).toContain('data-actual-kind="computed"');
    expect(a.inner).toContain('= 4 lines below');
    const [sep, oct, nov] = cells(a.inner);
    expect(sep.inner).toContain('48.0');
    expect(sep.inner).toMatch(/one total.*Split/);
    expect(oct.inner).toContain('71.2');
    expect(oct.inner).not.toContain('one total');
    expect(nov.inner).toContain('waiting');
  });
  it('a month typed as one total shows a dash on the 4 lines and never asks for them', () => {
    const [sepLabel] = cells(line(html, 'data-sheet-row', 61.2)!.inner);
    expect(sepLabel.inner).toBe('—');
    const [sepCell, , novCell] = cells(line(html, 'data-sheet-actual', 61.2)!.inner);
    expect(sepCell.attrs).not.toContain('bhr-need');
    expect(novCell.attrs).toContain('bhr-need');
  });
  it('a viewer sees the one total without Split', () => {
    const v = renderToStaticMarkup(<table><tbody><SheetRows plan={p} nowKey="2026-12" actuals={{}} edit={{...edit(false), lines: l}} col={() => ''} onWhy={() => {}} inputsOpen={false} setInputsOpen={() => {}} /></tbody></table>);
    expect(line(v, 'data-sheet-actual', 61)!.inner).toContain('one total');
    expect(line(v, 'data-sheet-actual', 61)!.inner).not.toContain('Split');
  });
});
