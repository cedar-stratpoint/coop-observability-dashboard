// BHR-11 Task 4: the breakdown modal, one render per kind of cell (approved mockup knowledge/tasks/2026-12-04-bhr-11-mockup.html), plus the pure
// draft / lines-that-change / save helpers (src/plan-breakdown.ts). Server render of the panel (no DOM): the options are solved here with option()
// and handed in through the state, as the modal keeps them. Synthetic numbers only (test/support/plan-fixture.ts).
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-sheet', async () => await import('../src/plan-sheet'));
vi.mock('@/src/plan-model', async () => await import('../src/plan-model'));
vi.mock('@/src/plan-solve', async () => await import('../src/plan-solve'));
vi.mock('@/src/plan-breakdown', async () => await import('../src/plan-breakdown'));
vi.mock('@/src/plan-history', async () => await import('../src/plan-history'));
import {BreakdownPanel, SAVE_THREW, closeAllowed, closeIfSaved, freshState, runSave, solveSig, type BreakdownProps, type ModalState} from '../components/analyst/breakdown-modal';
import {recompute, recomputeTargets, type ModelInputs} from '../src/plan-model';
import {option, optionParts} from '../src/plan-solve';
import {applyDraft, cellKey, changedLines, displayLines, storedStale, fmtValue, groupChanges, inputText, nowIndex, parseInput, savePayload, undoDraft, valueAt, type Cell} from '../src/plan-breakdown';
import {historyItems} from '../src/plan-history';
import {gmv, months, planFixture, raw} from './support/plan-fixture';

const NOW = '2026-12'; // month 4 of the fixture (Aug'26 .. May'27)
const inputs: ModelInputs = {plan: planFixture(), gmv, raw};
const t = (line: number, month: number | null): Cell => ({line, side: 'target', month});
const a = (line: number | 'opening_cash', month: number): Cell => ({line, side: 'actual', month});
const props = (cell: Cell, o: Partial<BreakdownProps> = {}, s: Partial<ModalState> = {}): BreakdownProps => ({
  inputs, nowKey: NOW, canEdit: true, canEditTargets: true, state: {...freshState(cell), ...s}, setState: () => {}, onClose: () => {}, onSave: async () => null, onLocate: () => {}, history: null, ...o,
});
const html = (p: BreakdownProps) => renderToStaticMarkup(<BreakdownPanel {...p} />).replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** The state after typing a result into a computed cell, with its first options solved (as the modal's pause would). */
function typedResult(cell: Cell, typed: number, n = 6): Partial<ModalState> {
  const goal = (parseInput(cell.line, inputText(cell.line, typed)) as {value: number}).value; // what the input reads back
  const L = recompute(inputs), m = cell.month ?? nowIndex(months, NOW);
  const by = Object.fromEntries(optionParts(inputs, cell.line, m, cell.side, L).slice(0, n).map((p) => [cellKey(p), option(inputs, cell.line, m, cell.side, goal, p, L)]));
  return {rt: {key: cellKey(cell), text: inputText(cell.line, goal)}, solved: {sig: solveSig(cell, goal, []), by}};
}
const L0 = recompute(inputs);

describe('input target (Marketplace COGS %, Aug)', () => {
  const c = t(24, 0);
  it('is its own one editable part: the input note, an input, no Result row, Save as a new plan version', () => {
    const h = html(props(c));
    expect(h).toContain('An input: every line built from it is worked out again.');
    expect(h).toMatch(/<input[^>]*data-modal-input/);
    expect(h).not.toContain('bm-result');
    expect(h).toContain('Aug\'26 · target');
    expect(h).toMatch(/<button[^>]*data-modal-save[^>]*disabled=""/); // nothing changed yet
  });
  it('a drafted value lists the lines that change (this month first) and the later months, and can be saved', () => {
    const h = html(props(c, {}, {draft: {[cellKey(c)]: {cell: c, value: 0.25}}, texts: {[cellKey(c)]: '25'}}));
    expect(h).toContain('Lines that change · Aug\'26');
    expect(text(h)).toMatch(/CM1 .*→/);
    expect(h).toMatch(/later months? change too/);
    expect(h).toContain('1 input change · closed months keep their plan version');
    expect(h).toMatch(/<button[^>]*data-modal-save[^>]*>Save as new plan version</);
    expect(h).not.toMatch(/<button[^>]*data-modal-save[^>]*disabled=""/);
  });
  it('an impossible value is refused with the reason', () => {
    const h = html(props(c, {}, {draft: {[cellKey(c)]: {cell: c, value: 1.5}}, texts: {[cellKey(c)]: '150'}}));
    expect(h).toContain('Marketplace COGS %, Aug\'26 needs over 100%.');
    expect(h).toMatch(/<button[^>]*data-modal-save[^>]*disabled=""/);
  });
});

describe('single-driver target (Marketplace GMV, Oct)', () => {
  const c = t(48, 2);
  it('shows its formula, last month as a computed part with "breakdown ›", its growth as an input, and a Result row', () => {
    const h = html(props(c));
    expect(h).toContain('Marketplace GMV = <b class="font-semibold text-foreground">last month × (1 + growth)</b>');
    expect(text(h)).toContain('Sep\'26');
    expect(h).toContain('data-drill');
    expect(h).toContain('ƒ computed');
    expect(h).toContain('✎ input');
    expect(h).toContain('id="bm-result"');
  });
  it('a typed result: "Coop changes" names the one driver, before → after, with show in grid', () => {
    const goal = (valueAt(L0, c, 4) as number) * 1.1;
    const h = html(props(c, {}, typedResult(c, goal, 1)));
    expect(h).toContain('data-coop-changes');
    expect(text(h)).toMatch(/Coop changes .*GMV growth.* → /);
    expect(h).toContain('data-locate');
    expect(h).toContain('Lines that change');
    expect(h).not.toContain('<fieldset');
  });
});

describe('multi-driver target (CM1, Oct)', () => {
  const c = t(56, 2);
  it('a typed result lists the parts as radio options, the first that works picked, then "Show more"', () => {
    const goal = (valueAt(L0, c, 4) as number) - 2_000;
    const h = html(props(c, {}, typedResult(c, goal)));
    expect(h).toMatch(/Which line should change to reach ₱[\d.,]+k\?/);
    expect((h.match(/type="radio"/g) ?? []).length).toBe(6);
    expect(h).toMatch(/type="radio"[^>]*checked/);
    expect(h).toMatch(/data-more[^>]*>Show \d+ more</);
    expect(h).toContain('Lines that change · Oct\'26');
    expect(h).not.toMatch(/<button[^>]*data-modal-save[^>]*disabled=""/);
  });
  it('before the options are solved it says so, and Save waits', () => {
    const goal = (valueAt(L0, c, 4) as number) - 2_000;
    const h = html(props(c, {}, {rt: {key: cellKey(c), text: inputText(56, goal)}}));
    expect(h).toContain('working it out…');
    expect(h).toMatch(/<button[^>]*data-modal-save[^>]*disabled=""/);
  });
});

describe('computed actual (CM1 actual, Oct)', () => {
  const c = a(56, 2);
  it('explains it from the actual lines (computed parts drill down) and takes a typed result', () => {
    const h = html(props(c));
    expect(h).toContain('Oct\'26 · actual');
    expect(h).toContain('Total GMV − Total COGS');
    expect((h.match(/data-drill/g) ?? []).length).toBe(2);
    expect(h).toContain('id="bm-result"');
    expect(h).toContain('>Save<');
  });
  it('a typed result offers the typed actual lines that can absorb it (never a plan driver)', () => {
    const goal = (valueAt(L0, c, 4) as number) + 1_000;
    const h = html(props(c, {}, typedResult(c, goal)));
    expect(h).toContain('<fieldset');
    expect(text(h)).toMatch(/COGS actual/);
    expect(text(h)).not.toMatch(/COGS %, Oct/);
  });
});

describe('cash actual (Oct)', () => {
  const c = a(90, 2);
  it('says the cash formula and lists last month\'s cash, EBITDA, COGS, stock bought and the typed cash lines', () => {
    const h = html(props(c));
    expect(h).toContain("last month's cash (Aug: opening cash) + EBITDA + COGS − stock bought + bridge funding − settlement − freight");
    expect(text(h)).toContain('Sep\'26');
    expect(text(h)).toMatch(/Bridge funding in .*✎ typed/);
    expect((h.match(/data-modal-input/g) ?? []).length).toBeGreaterThanOrEqual(4); // stock bought, bridge, settlement, freight + Result
  });
});

describe('synced GMV actual', () => {
  it('is its own part, with the synced note on its row', () => {
    const h = html(props(a(48, 1)));
    expect(h).toContain('A synced number. You can type over it.');
    expect(h).toContain('⚡ synced from Shopee + Lazada: typing over it stops Refresh changing it');
    expect(h).toContain('⚡ synced');
  });
  it('a typed-over one says how to go back; emptying it is a change (back to synced)', () => {
    const c = a(49, 1);
    expect(html(props(c))).toContain('Typed over the synced number. Empty it to go back to the synced value.');
    const h = html(props(c, {}, {draft: {[cellKey(c)]: {cell: c, value: null}}, texts: {[cellKey(c)]: ''}}));
    expect(h).toContain('1 actual line change · logged, revertible');
  });
});

describe('closed month', () => {
  const closed = {...inputs, closes: {[months[2]]: {by: 'a', at: 'x', planVersion: 1, gmv: {}}}};
  it('read-only: Month closed, every input disabled, Close instead of Cancel, no Save', () => {
    const h = html(props(t(56, 2), {inputs: closed}));
    expect(h).toContain('data-month-closed');
    expect(h).toContain('Oct\'26 is closed, so this breakdown is read-only.');
    expect(h).not.toMatch(/<input(?![^>]*disabled="")[^>]*data-modal-input/);
    expect(h).toMatch(/data-modal-cancel[^>]*>Close</);
    expect(h).not.toContain('data-modal-save');
  });
  it('a viewer gets the same read-only breakdown', () => {
    const h = html(props(t(56, 3), {canEdit: false, canEditTargets: false}));
    expect(h).toContain('View only.');
    expect(h).not.toContain('data-modal-save');
  });
});

describe('who changed it: the last change, Revert and History', () => {
  it('shows the latest entry of an input cell with Revert and History (n)', () => {
    const items = historyItems([{at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: months[1], metric: 'bridge_funding', action: 'edit', oldValue: 5000, newValue: 6000, reason: 'bank'}], {});
    const c = a(87, 1);
    const h = html(props(c, {history: {of: () => items, cellRef: () => ({month: months[1], metric: 'bridge_funding'}), revert: () => {}, open: () => {}}}));
    expect(h).toContain('syl.owner changed this');
    expect(h).toContain('“bank”');
    expect(h).toContain('data-modal-revert');
    expect(h).toContain('History (1)');
  });
});

describe('plan-breakdown helpers', () => {
  it('reads and writes input text in the grid units', () => {
    expect(parseInput(48, '104.5')).toEqual({value: 104_500});
    expect(parseInput(24, '32.5%')).toEqual({value: 0.325});
    expect(parseInput(24, '')).toEqual({empty: true});
    expect(parseInput(24, 'abc')).toEqual({bad: true});
    expect(inputText(48, 104_500)).toBe('104.5');
    expect(inputText(24, 0.325)).toBe('32.5');
  });
  it('lines that change: only cells whose shown value moves; the focus first; drafted parts left out; other months counted', () => {
    const c = t(24, 0), draft = [{cell: c, value: 0.25}];
    const ch = changedLines(L0, recompute(applyDraft(inputs, draft)), 4);
    expect(changedLines(L0, L0, 4)).toEqual([]);
    const g = groupChanges(ch, t(56, 0), new Set([cellKey(c)]));
    expect(g.month).toBe(0);
    expect(g.here[0].cell).toEqual(t(56, 0));
    expect(g.here.some((x) => cellKey(x.cell) === cellKey(c))).toBe(false);
    expect(g.others.length).toBeGreaterThan(0);
  });
  it('save payload: targets as input changes (a setting with the current month), actuals expecting the stored value; undo puts them back', () => {
    const s = savePayload([{cell: t(24, 0), value: 0.3}, {cell: t(119, null), value: 500}, {cell: a(87, 1), value: 7_000}, {cell: a(49, 1), value: null}], inputs, NOW);
    expect(s.targets).toEqual([{month: months[0], metric: 'r24', value: 0.3}, {month: '2026-12-01', metric: expect.any(String), value: 500}]);
    expect(s.actuals).toEqual([{month: months[1], metric: 'bridge_funding', amountPhp: 7_000, expected: 1_000}, {month: months[1], metric: 'gmv_website', amountPhp: null, expected: 30_000}]);
    expect(undoDraft([{cell: t(24, 0), value: 0.3}, {cell: a(87, 1), value: 7_000}], L0, inputs, 4)).toEqual([{cell: t(24, 0), value: valueAt(L0, t(24, 0), 4)}, {cell: a(87, 1), value: 1_000}]);
  });
  it('the modal shows the page\'s numbers: a stale stored formula target stays as stored, and a draft moves it by its change only', () => {
    const base = recomputeTargets(inputs.plan);
    const stale: ModelInputs = {...inputs, plan: {...inputs.plan, targets: {...inputs.plan.targets, cm1: base.cm1.map((v) => (v === null ? null : v + 50_000))}}};
    const shown = displayLines(stale, base);
    expect(shown.target[56][2]).toBeCloseTo((base.cm1[2] as number) + 50_000, 6);
    expect(storedStale(stale, base)).toBe(true);
    expect(storedStale({...inputs, plan: {...inputs.plan, targets: {...inputs.plan.targets, ...base}}}, base)).toBe(false);
    const c = t(24, 2), moved = displayLines(stale, base, applyDraft(stale, [{cell: c, value: 0.2}]));
    const raw0 = recompute(inputs), raw1 = recompute(applyDraft(inputs, [{cell: c, value: 0.2}]));
    expect((moved.target[56][2] as number) - (shown.target[56][2] as number)).toBeCloseTo((raw1.target[56][2] as number) - (raw0.target[56][2] as number), 6);
  });
  it('a closed month keeps its stored targets in the preview whatever the draft (recompute reads forward: coverage, the plug)', () => {
    const base = recomputeTargets(inputs.plan);
    const closed: ModelInputs = {...inputs, closes: {[months[2]]: {by: 'a', at: 'x', planVersion: 1, gmv: {}}}, plan: {...inputs.plan, targets: {...inputs.plan.targets, ...base}}};
    const shown = displayLines(closed, base), moved = displayLines(closed, base, applyDraft(closed, [{cell: t(24, 0), value: 0.1}]));
    expect(moved.target[84][2]).toBe(shown.target[84][2]); // Oct closed: its forward coverage would read Nov's COGS
    expect(moved.target[84][3]).not.toBe(shown.target[84][3]);
    const stale: ModelInputs = {...closed, plan: {...closed.plan, targets: {...closed.plan.targets, cm1: base.cm1.map((v, i) => (i === 2 && v !== null ? v + 50_000 : v))}}};
    expect(storedStale(stale, base)).toBe(false); // only the closed month is off: a save never writes it
  });
});

describe('a stale version: the preview is what the save writes', () => {
  const base = recomputeTargets(inputs.plan);
  const stale: ModelInputs = {...inputs, plan: {...inputs.plan, targets: {...inputs.plan.targets, ...base, cm1: base.cm1.map((v) => (v === null ? null : v + 50_000))}}};
  it('untouched: the modal equals the grid (stored)', () => {
    expect(text(html(props(t(56, 2), {inputs: stale})))).toContain(fmtValue(56, (base.cm1[2] as number) + 50_000, 2));
  });
  it('a drafted driver: CM1 is listed at its recompute (what planTargetSave writes), with the stale note', () => {
    const c = t(24, 0);
    const h = html(props(t(56, 0), {inputs: stale}, {draft: {[cellKey(c)]: {cell: c, value: 0.25}}, texts: {[cellKey(c)]: '25'}}));
    const raw = recompute(applyDraft(inputs, [{cell: c, value: 0.25}])).target[56][0] as number;
    expect(h).toContain('data-stale-note');
    expect(h).toMatch(new RegExp(`data-modal-now[^>]*>${fmtValue(56, raw, 0).replace(/[.₱]/g, '\\$&')}<`));
  });
});

describe('single-driver target that its driver cannot reach', () => {
  it('falls back to the pick list of the other parts, saying why the driver cannot', () => {
    const c = t(48, 2);
    const h = html(props(c, {}, typedResult(c, -1_000)));
    expect(h).not.toContain('data-coop-changes');
    expect(h).toContain('<fieldset');
    expect(text(h)).toMatch(/GMV growth, Oct'26 can't reach .*Pick another line/);
  });
});

describe('a save in flight keeps the modal open (BHR-11 final review)', () => {
  const c = t(24, 0);
  const drafted = {draft: {[cellKey(c)]: {cell: c, value: 0.25}}, texts: {[cellKey(c)]: '25'}};
  it('while saving: Saving… shows, Save, Cancel and ✕ are disabled', () => {
    const h = html(props(c, {}, {...drafted, saving: true}));
    expect(h).toMatch(/<button[^>]*data-modal-save[^>]*disabled=""[^>]*>Saving…</);
    expect(h).toMatch(/<button[^>]*data-modal-cancel[^>]*disabled=""/);
    expect(h).toMatch(/<button[^>]*aria-label="Close"[^>]*disabled=""/);
  });
  it('not saving: Cancel and ✕ are enabled', () => {
    const h = html(props(c, {}, drafted));
    expect(h).not.toMatch(/<button[^>]*data-modal-cancel[^>]*disabled=""/);
    expect(h).not.toMatch(/<button[^>]*aria-label="Close"[^>]*disabled=""/);
  });
  it('Escape and the scrim ask closeAllowed: no while saving', () => {
    expect(closeAllowed({...freshState(c), saving: true})).toBe(false);
    expect(closeAllowed(freshState(c))).toBe(true);
  });
  it('a save that answers closes only the modal that started it', () => {
    const first = {id: 1, key: 'a'}, other = {id: 2, key: 'b'};
    expect(closeIfSaved(first, 1)).toBeNull();
    expect(closeIfSaved(other, 1)).toBe(other); // another cell's modal opened meanwhile: it stays open
    expect(closeIfSaved(null, 1)).toBeNull();
  });
});

describe('a save that throws never leaves the modal stuck (BHR-11 final review follow-up)', () => {
  const c = t(24, 0);
  const harness = () => {
    let st: ModalState = freshState(c);
    const seen: boolean[] = [];
    const errs: (string | null)[] = [];
    return {get st() { return st; }, seen, errs, setState: (f: (s: ModalState) => ModalState) => { st = f(st); seen.push(!!st.saving); }, setErr: (e: string | null) => { errs.push(e); }};
  };
  it('a rejecting save: saving goes on, then off; the modal shows "Could not reach Coop"', async () => {
    const h = harness();
    await runSave(async () => { throw new Error('network'); }, h.setState, h.setErr);
    expect(h.seen).toEqual([true, false]);
    expect(closeAllowed(h.st)).toBe(true);
    expect(h.errs.at(-1)).toBe(SAVE_THREW);
  });
  it('a refused save: its error shown, saving off', async () => {
    const h = harness();
    await runSave(async () => 'Someone else saved first.', h.setState, h.setErr);
    expect(h.seen).toEqual([true, false]);
    expect(h.errs).toEqual([null, 'Someone else saved first.']);
  });
  it('a save that succeeds: no error, saving off', async () => {
    const h = harness();
    await runSave(async () => null, h.setState, h.setErr);
    expect(h.seen).toEqual([true, false]);
    expect(h.errs).toEqual([null]);
  });
});
