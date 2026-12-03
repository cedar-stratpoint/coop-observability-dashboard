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
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
import {ComputedBody, OverrideWarnBody, SheetRows, sourceTip, type Edit} from '../components/analyst/plan-sheet-rows';
import {historyItems} from '../src/plan-history';
import {withTotals, type PlanData} from '../src/plan-compute';
import {SHEET_ROWS, actualKind, computedInfo} from '../src/plan-sheet';

const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
const plan: PlanData = {source: 'db', notice: null, label: 'v', months, targets: {r33: [1000, 1000, 1000], overhead: [5000, 5000, 5000]}};
// Aug: every overhead row typed; Sep: rent blank; Oct: nothing.
const lines = withTotals({salaries: [1000, 1000, null], rent: [200, null, null], accounting: [50, 50, null], tech: [30, 30, null], growth_consultant: [20, 20, null], rnd: [100, 100, null]});
const edit = (canEdit: boolean): Edit => ({canEdit, lines, closes: {}, today: '2026-11-06', save: async () => null, close: async () => null, askUnlock: () => {}, ring: null, clearRing: () => {}, next: () => false});
const render = (inputsOpen: boolean, canEdit = true) => renderToStaticMarkup(
  <table><tbody><SheetRows plan={plan} nowKey="2026-11" actuals={{}} edit={edit(canEdit)} col={() => ''} onWhy={() => {}} inputsOpen={inputsOpen} setInputsOpen={() => {}} /></tbody></table>,
);
/** Every <tr> as its opening-tag attributes and its inner HTML. */
const trs = (html: string) => [...html.matchAll(/<tr([^>]*)>(.*?)<\/tr>/g)].map((m) => ({attrs: m[1], inner: m[2]}));
const line = (html: string, attr: string, row: number | string) => trs(html).find((t) => t.attrs.includes(`${attr}="${row}"`));
const VALUE_KINDS = ['input', 'formula', 'check', 'static'];

describe('the grid is the sheet: a target line per row, an actual line only where an actual can exist', () => {
  const html = render(true);
  it.each(SHEET_ROWS.filter((r) => VALUE_KINDS.includes(r.kind)).map((r) => r.row))('row %i renders its target line', (row) => {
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
  it.each([[33, 'salaries'], [34, 'rent'], [35, 'accounting'], [36, 'tech'], [37, 'growth_consultant'], [38, 'rnd']])('row %i has an entry cell per month for %s', (row, id) => {
    const a = line(html, 'data-sheet-actual', row)!;
    for (const m of months) expect(a.inner, `${id} ${m}`).toMatch(new RegExp(`<input[^>]*data-line="${id}"[^>]*data-month="${m}"`));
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

describe('INPUTS — DRIVERS is collapsed by default; read-only viewers get no inputs', () => {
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

// BHR-10 (owner design 2026-12-03): the three synced GMV rows (48-50) are clicked, warned, then typed over (amber, with Reset); every computed line
// (Total GMV, COGS, CM1-CM3, ad spend, overhead, EBITDA, the percent rows) has no input and explains itself on click.
describe('BHR-10: click rules', () => {
  const m4 = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'];
  const p4: PlanData = {...plan, months: m4};
  const ok = (value: number) => ({value, state: 'ok' as const});
  const actuals = {gmv_marketplace: m4.map(() => ok(86_300)), gmv_total: m4.map(() => ok(100_000)), cm1: [ok(55_100), ok(70_000), ok(55_100), {value: null, state: 'gap' as const}], cm1_pct: m4.map(() => ok(0.5))};
  const e4 = (canEdit: boolean): Edit => ({...edit(canEdit), lines: {overhead: [100_000, 100_000, 100_000, null]}, closes: {'2026-08-01': {by: 'a', at: '2026-09-02', planVersion: 1, gmv: {}}},
    overrides: {gmv_marketplace: [null, 70_000, null, null]}, sources: {gmv_marketplace: m4.map(() => 86_300)}, goTo: () => {}});
  const html = (canEdit = true) => renderToStaticMarkup(<table><tbody><SheetRows plan={p4} nowKey="2026-10" actuals={actuals} edit={e4(canEdit)} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
  const tds = (h: string, row: number) => [...line(h, 'data-sheet-actual', row)!.inner.matchAll(/<td([^>]*)>(.*?)<\/td>/g)].map((m) => ({attrs: m[1], inner: m[2]}));
  it.each([48, 49, 50])('row %i (synced): a click-to-warn button in Sep and Oct (open), plain in closed Aug and Nov ahead; never an input until warned', (row) => {
    const cells = tds(html(), row);
    expect(cells.map((c) => c.inner.includes('data-flow="warn"') || c.inner.includes('data-flow="edited"'))).toEqual([false, true, true, false]);
    for (const c of cells) expect(c.inner).not.toContain('<input');
  });
  it.each([51, 55, 56, 62, 71, 72, 74, 75, 57, 63, 73, 76, 77, 58])('computed row %i: no input in any month; every cell opens the computed popover', (row) => {
    const cells = tds(html(), row);
    expect(cells).toHaveLength(4);
    for (const c of cells) { expect(c.inner).not.toContain('<input'); expect(c.attrs).toContain(`data-computed="${row}"`); expect(c.inner).toContain('aria-haspopup="dialog"'); }
  });
  it('an untouched synced cell is a plain value button with the warn flow', () => {
    const oct = tds(html(), 48)[2];
    expect(oct.inner).toMatch(/<button[^>]*data-month="2026-10-01"[^>]*data-line="gmv_marketplace"[^>]*data-flow="warn"/);
    expect(oct.inner).toContain('86.3');
    expect(oct.attrs).not.toContain('data-edited');
  });
  it('a typed-over cell is amber, flows to its own popover and names the synced value it replaced', () => {
    const sep = tds(html(), 48)[1];
    expect(sep.attrs).toContain('data-edited="true"');
    expect(sep.attrs).toContain('bg-[var(--amber-bg)]');
    expect(sep.inner).toContain('data-flow="edited"');
    expect(sep.attrs).toMatch(/title="Edited · Synced value ₱86.3k"/);
  });
  it('a typed cell with a logged change stays an input, turns amber and carries a marker button that opens the edited popover', () => {
    const items = historyItems([{at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: '2026-09-01', metric: 'rent', action: 'edit', oldValue: 5000, newValue: 6000, reason: null}], {});
    const h = renderToStaticMarkup(<table><tbody><SheetRows plan={p4} nowKey="2026-10" actuals={actuals} edit={{...e4(true), history: {items, open: () => {}, revert: () => {}}}} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
    const cells = [...h.matchAll(/<td([^>]*data-typed="rent"[^>]*)>(.*?)<\/td>/g)].map((m) => ({attrs: m[1], inner: m[2]}));
    const sep = cells.find((c) => c.attrs.includes('data-cell="rent|2026-09-01"'))!;
    expect(sep.attrs).toContain('data-edited="true"');
    expect(sep.attrs).toContain('bg-[var(--amber-bg)]');
    expect(sep.inner).toContain('<input');
    expect(sep.inner).toContain('data-edited-marker');
    expect(sep.inner).toContain('aria-label="Changed by syl.owner: see history.');
    const oct = cells.find((c) => c.attrs.includes('data-cell="rent|2026-10-01"'))!;
    expect(oct.attrs).not.toContain('data-edited');
    expect(oct.inner).not.toContain('data-edited-marker');
  });
  describe('which typed cells count as edited', () => {
    const sepRent = (o: Record<string, unknown>) => {
      const items = historyItems([{at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: '2026-09-01', metric: 'rent', action: 'edit', oldValue: null, newValue: 6000, reason: null, ...o} as never], {});
      const h = renderToStaticMarkup(<table><tbody><SheetRows plan={p4} nowKey="2026-10" actuals={actuals} edit={{...e4(true), history: {items, open: () => {}, revert: () => {}}}} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
      return [...h.matchAll(/<td([^>]*data-typed="rent"[^>]*)>(.*?)<\/td>/g)].map((m) => ({attrs: m[1], inner: m[2]})).find((c) => c.attrs.includes('data-cell="rent|2026-09-01"'))!;
    };
    it('a first fill (nothing before it) is normal: no amber, no marker', () => {
      const c = sepRent({});
      expect(c.attrs).not.toContain('data-edited');
      expect(c.attrs).not.toContain('bg-[var(--amber-bg)]');
      expect(c.inner).not.toContain('data-edited-marker');
    });
    it('a changed value is amber with the marker', () => {
      const c = sepRent({oldValue: 5000});
      expect(c.attrs).toContain('data-edited="true"');
      expect(c.inner).toContain('data-edited-marker');
    });
    it('a clear of an existing value is amber too', () => {
      const c = sepRent({action: 'clear', oldValue: 5000, newValue: null});
      expect(c.attrs).toContain('bg-[var(--amber-bg)]');
      expect(c.inner).toContain('data-edited-marker');
    });
  });
  it('a closed month says so in the tooltip, for an editor', () => {
    expect(tds(html(), 48)[0].attrs).toContain('title="Aug&#x27;26 is closed. Unlock it to change this."');
  });
  it('a viewer gets no button on a synced cell, but still sees which cell was edited', () => {
    const h = html(false);
    expect(line(h, 'data-sheet-actual', 48)!.inner).not.toContain('data-flow');
    expect(tds(h, 48)[1].attrs).toContain('data-edited="true"');
    expect(tds(h, 48)[1].attrs).toMatch(/title="Edited · Synced value ₱86.3k"/);
  });
  it('computed TARGET cells (row 51) open the computed popover too; input targets (row 8) do not', () => {
    const h = html();
    expect(line(h, 'data-sheet-row', 51)!.inner).toContain('data-computed="51"');
    expect(line(h, 'data-sheet-row', 8)!.inner).not.toContain('data-computed');
    expect(line(h, 'data-sheet-row', 48)!.inner).toContain('data-computed="48"'); // the target of a GMV channel is a formula in the workbook
  });
  it('padding is stripped at every breakpoint on a clickable cell, so it never grows on click (computed and override)', () => {
    for (const row of [48, 56]) for (const c of tds(html(), row).slice(1, 3)) expect(c.attrs, `row ${row}`).toContain('p-0 md:p-0');
    expect(tds(html(), 48)[2].inner).toContain('h-11 items-center justify-end md:h-[26px]'); // the button is the input's height
  });
  it('a missed Total GMV or cash cell is a computed cell too, and its popover offers See why', () => {
    const info = computedInfo(51, 'actual')!;
    expect(renderToStaticMarkup(<ComputedBody info={info} onFeed={() => {}} onWhy={() => {}} />)).toContain('data-why');
    expect(renderToStaticMarkup(<ComputedBody info={info} onFeed={() => {}} />)).not.toContain('data-why');
    const bad = renderToStaticMarkup(<table><tbody><SheetRows plan={{...p4, targets: {...p4.targets, gmv_total: [200_000, 200_000, 200_000, 200_000]}}} nowKey="2026-10" actuals={actuals} edit={e4(true)} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
    const cells = [...line(bad, 'data-sheet-actual', 51)!.inner.matchAll(/<td([^>]*)>/g)].map((m) => m[1]);
    expect(cells.some((a) => a.includes('data-status="bad"'))).toBe(true);
    expect(cells.every((a) => a.includes('data-computed="51"'))).toBe(true);
  });
  it('a feed whose month is closed shows no button', () => {
    const info = computedInfo(56, 'actual')!;
    const w = renderToStaticMarkup(<ComputedBody info={info} onFeed={() => {}} canFeed={(f) => f.line !== 'gmv_website'} />);
    expect(w).toContain('data-feed="gmv_marketplace"');
    expect(w).not.toContain('data-feed="gmv_website"');
  });
  it('the warning says what typing over a synced number does, and where the number comes from', () => {
    const w = renderToStaticMarkup(<OverrideWarnBody metric="gmv_website" onGo={() => {}} onCancel={() => {}} />);
    expect(w).toContain('You are typing over a synced number');
    expect(w).toContain('Shopify gross sales (CRM)');
    expect(w).toContain('Refresh will no longer change it until you reset it.');
    expect(w).toContain('The Sales pages and Ask Coop still show the synced number.');
    expect(w).toContain('The lines below it use your number.');
    expect(w).toContain('Type over it');
    expect(w).toContain('Cancel');
    expect(renderToStaticMarkup(<OverrideWarnBody metric="gmv_marketplace" onGo={() => {}} onCancel={() => {}} />)).toContain('Shopee + Lazada');
    expect(renderToStaticMarkup(<OverrideWarnBody metric="gmv_events" onGo={() => {}} onCancel={() => {}} />)).toContain('POS events');
  });
  it('the computed popover: title, formula in words, the closing line, and one button per feeding line (none for a viewer)', () => {
    const info = computedInfo(56, 'actual')!;
    const w = renderToStaticMarkup(<ComputedBody info={info} onFeed={() => {}} />);
    expect(w).toContain('Computed · can&#x27;t be typed over');
    expect(w).toContain(info.formula);
    expect(w).toContain('It changes when they change, so the report always adds up.');
    for (const f of info.feeds) expect(w).toContain(`data-feed="${f.line}"`);
    const v = renderToStaticMarkup(<ComputedBody info={info} onFeed={null} />);
    expect(v).not.toContain('<button');
    expect(v).toContain(info.formula);
  });
});

describe('BHR-10 Slice C: CM3 by channel under the CM3 row', () => {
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
  const cells = (id: string, kind: string) => { const t = trs(html).find((x) => x.attrs.includes(`data-channel-row="${id}"`) && x.attrs.includes(`data-line-kind="${kind}"`))!; return [...t.inner.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()); };
  it('three channels, each a target line and an actual line, after CM3 and before CM3 Margin %', () => {
    const order = trs(html).map((t) => /data-(?:sheet-row|sheet-actual|channel-row)="([^"]+)"/.exec(t.attrs)?.[1]);
    const at = (x: string) => order.indexOf(x);
    expect(order.filter((x) => x?.startsWith('cm3_'))).toEqual(['cm3_marketplace', 'cm3_marketplace', 'cm3_events', 'cm3_events', 'cm3_website', 'cm3_website']);
    expect(at('cm3_marketplace')).toBeGreaterThan(at('72'));
    expect(order.lastIndexOf('cm3_website')).toBeLessThan(at('73'));
  });
  it('shows value and "x% of GMV"; Aug adds up to CM3 (185 + 92.5 + 42.5 = 320), a month with nothing typed waits', () => {
    expect(cells('cm3_marketplace', 'actual')[0]).toBe('185.0 30.8% of GMV');
    expect(cells('cm3_website', 'actual')[0]).toBe('92.5 30.8% of GMV');
    expect(cells('cm3_events', 'actual')[0]).toBe('42.5 42.5% of GMV');
    expect(cells('cm3_marketplace', 'target')[0]).toBe('185.0 30.8% of GMV');
    expect(cells('cm3_marketplace', 'actual')[1]).toMatch(/^waiting, fill /);
    expect(trs(html).find((x) => x.attrs.includes('data-channel-row="cm3_marketplace"') && x.attrs.includes('data-line-kind="actual"'))!.inner).toMatch(/title="Waiting: fill /);
  });
  it('is open by default, has a toggle on the CM3 label, one caption, and each cell is a computed button with no input', () => {
    expect(html).toMatch(/data-channels-toggle[^>]*aria-expanded="true"|aria-expanded="true"[^>]*data-channels-toggle/);
    expect(html.match(/data-channel-caption/g)).toHaveLength(1);
    expect(html).toContain('The three add up to CM3');
    const t = trs(html).find((x) => x.attrs.includes('data-channel-row="cm3_events"') && x.attrs.includes('data-line-kind="actual"'))!;
    expect(t.inner).not.toContain('<input');
    expect(t.inner).toContain('aria-haspopup="dialog"');
  });
});
