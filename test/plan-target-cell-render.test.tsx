// BHR-10 Slice D: input target and setting cells on the grid. An editor gets a button (the warning flow) on a monthly input target from the current
// month on and on every setting; a past or closed month, a viewer and every computed target row do not. The warning says what the owner approved.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-help', async () => await import('../src/plan-help'));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-sheet', async () => await import('../src/plan-sheet'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
vi.mock('@/src/plan-history', async () => await import('../src/plan-history'));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
import {SheetRows, TargetWarnBody, type Edit} from '../components/analyst/plan-sheet-rows';
import {targetHistoryItems} from '../src/plan-history';
import type {ClosedMonth, PlanData} from '../src/plan-compute';

const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
const plan: PlanData = {source: 'db', notice: null, label: 'v3 2026-12-03', versionId: 3, months,
  targets: {r8: [0.05, 0.05, 0.08], coverage: [1.5, 2, 2], gmv_marketplace: [1000, 1100, 1200]}};
const closes: Record<string, ClosedMonth> = {'2026-10-01': {by: 'a', at: 'x', planVersion: 1, gmv: {}}};
const edit = (canEdit: boolean, items = targetHistoryItems([], {}, '2026-09')): Edit => ({canEdit, lines: {}, closes, today: '2026-09-10', save: async () => null, close: async () => null, askUnlock: () => {}, ring: null, clearRing: () => {}, next: () => false,
  saveTarget: canEdit ? async () => null : undefined, history: {items, open: () => {}, revert: () => {}}});
const render = (e: Edit) => renderToStaticMarkup(<table><tbody><SheetRows plan={plan} nowKey="2026-09" actuals={{}} edit={e} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
const td = (html: string, cell: string) => new RegExp(`<td[^>]*data-cell="${cell.replace(/[|]/g, '\\|')}"[^>]*>(.*?)</td>`).exec(html);

describe('which target cells open the warning', () => {
  const html = render(edit(true));
  it('a monthly input target: every open month, past ones too (BHR-11), never a closed one', () => {
    expect(td(html, 'target:r8|2026-09-01')?.[1]).toContain('data-flow="warn"');
    expect(td(html, 'target:r8|2026-08-01')?.[1]).toContain('data-flow="warn"'); // the month is over but open
    expect(td(html, 'target:r8|2026-10-01')?.[1]).not.toContain('<button'); // closed
  });
  it('a setting is one cell, editable whatever the month, and shows the current month\'s value', () => {
    const c = td(html, 'target:coverage|setting');
    expect(c?.[0]).toContain('colSpan');
    expect(c?.[1]).toContain('data-flow="warn"');
    expect(c?.[1]).toMatch(/aria-label="Inventory coverage target, plan setting: 2/);
  });
  it('a computed target row keeps the Computed popover, never the warning', () => {
    expect(html).not.toContain('data-cell="target:gmv_marketplace');
    expect(html).toMatch(/data-computed="48"/);
  });
  it('a viewer gets no button on any target', () => {
    const v = render(edit(false));
    expect(td(v, 'target:r8|2026-09-01')?.[1]).not.toContain('<button');
    expect(td(v, 'target:coverage|setting')?.[1]).not.toContain('<button');
  });
  it('an edited target is amber and opens its edited popover (not the warning)', () => {
    const items = targetHistoryItems([{planVersion: 3, label: 'v3 x', reason: 'r', by: 'a@x.com', at: '2026-09-10T02:00:00Z', month: '2026-10-01', metric: 'r8', oldValue: 0.05, newValue: 0.08},
      {planVersion: 4, label: 'v4 x', reason: 'r', by: 'a@x.com', at: '2026-09-10T03:00:00Z', month: '2026-09-01', metric: 'coverage', oldValue: 1.5, newValue: 2}], closes, '2026-09');
    const h = render(edit(true, items));
    expect(td(h, 'target:coverage|setting')?.[0]).toContain('data-edited="true"');
    expect(td(h, 'target:coverage|setting')?.[1]).toContain('data-flow="edited"');
    expect(td(h, 'target:r8|2026-10-01')?.[1]).toContain('data-flow="edited"'); // closed, but still shows who changed it
  });
});

describe('the warning (approved copy)', () => {
  const t = renderToStaticMarkup(<TargetWarnBody setting={false} name="Marketplace ROAS" tag="Sep'26" now="3.00x" reason="" onReason={() => {}} onGo={() => {}} onCancel={() => {}} />).replace(/&#x27;|&apos;/g, "'");
  const s = renderToStaticMarkup(<TargetWarnBody setting name="Inventory coverage target" tag="" now="2.0" reason="" onReason={() => {}} onGo={() => {}} onCancel={() => {}} />).replace(/&#x27;|&apos;/g, "'");
  it('a target', () => {
    for (const txt of ['You are editing a target', 'Marketplace ROAS · Sep\'26 · now', 'This changes the plan, not what happened. It saves as a new plan version.', "Green and red for Sep'26 are judged against the new number.",
      "Targets built from it don't follow yet.", 'Closed months keep the plan version they closed under. You can revert it from History.', 'Edit target', 'Cancel', 'Why (optional)']) expect(t).toContain(txt);
    expect(t).toMatch(/maxLength="200"/);
  });
  it('a setting', () => {
    for (const txt of ['You are editing a plan setting', 'It is one value for every month.', "Targets built from it don't follow yet.", 'Edit setting']) expect(s).toContain(txt);
    expect(s).not.toContain('Green and red');
  });
});
