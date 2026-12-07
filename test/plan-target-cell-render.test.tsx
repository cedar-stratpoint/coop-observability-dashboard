// BHR-10 Slice D / BHR-11: input target and setting cells on the grid. Every target cell is a button that opens the breakdown modal (closed months
// and viewers too: the modal is read-only there), so the old warning popover and inline edit are gone. A changed input target is amber.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-help', async () => await import('../src/plan-help'));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-sheet', async () => await import('../src/plan-sheet'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
vi.mock('@/src/plan-history', async () => await import('../src/plan-history'));
vi.mock('@/src/plan-breakdown', async () => await import('../src/plan-breakdown'));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
import {SheetRows, type Edit} from '../components/analyst/plan-sheet-rows';
import {targetHistoryItems} from '../src/plan-history';
import type {ClosedMonth, PlanData} from '../src/plan-compute';

const months = ['2026-08-01', '2026-09-01', '2026-10-01'];
const plan: PlanData = {source: 'db', notice: null, label: 'v3 2026-12-03', versionId: 3, months,
  targets: {r8: [0.05, 0.05, 0.08], coverage: [1.5, 2, 2], gmv_marketplace: [1000, 1100, 1200]}};
const closes: Record<string, ClosedMonth> = {'2026-10-01': {by: 'a', at: 'x', planVersion: 1, gmv: {}}};
const edit = (canEdit: boolean, items = targetHistoryItems([], {}, '2026-09')): Edit => ({canEdit, lines: {}, closes, today: '2026-09-10', save: async () => null, close: async () => null, askUnlock: () => {}, ring: null, clearRing: () => {}, next: () => false,
  openCell: () => {}, history: {items, open: () => {}, revert: () => {}}});
const render = (e: Edit) => renderToStaticMarkup(<table><tbody><SheetRows plan={plan} nowKey="2026-09" actuals={{}} edit={e} col={() => ''} onWhy={() => {}} inputsOpen setInputsOpen={() => {}} /></tbody></table>);
const td = (html: string, cell: string) => new RegExp(`<td[^>]*data-cell="${cell.replace(/[|]/g, '\\|')}"[^>]*>(.*?)</td>`).exec(html);

describe('target cells open the breakdown modal', () => {
  const html = render(edit(true));
  const opens = (c: RegExpExecArray | null) => !!c && c[1].includes('aria-haspopup="dialog"');
  it('a monthly input target: every month, closed ones too (read-only in the modal), on its model cell', () => {
    for (const m of months) expect(opens(td(html, `target:r8|${m}`)), m).toBe(true);
    expect(td(html, 'target:r8|2026-09-01')?.[0]).toContain('data-mcell="target|8|1"');
  });
  it('a setting is one cell across the months, month null, and shows the current month\'s value', () => {
    const c = td(html, 'target:coverage|setting');
    expect(c?.[0]).toContain('colSpan');
    expect(c?.[0]).toContain('data-mcell="target|45|null"');
    expect(c?.[1]).toMatch(/aria-label="Inventory coverage target plan setting: 2/);
  });
  it('a computed target row opens the same modal (data-computed kept)', () => {
    expect(html).toMatch(/<td[^>]*data-computed="48"[^>]*data-mcell="target\|48\|0"/);
  });
  it('a viewer opens it too (read-only)', () => {
    expect(opens(td(render(edit(false)), 'target:r8|2026-09-01'))).toBe(true);
  });
  it('an edited target is amber and says edited in its name; the old warning copy is gone', () => {
    const items = targetHistoryItems([{planVersion: 3, label: 'v3 x', reason: 'r', by: 'a@x.com', at: '2026-09-10T02:00:00Z', month: '2026-10-01', metric: 'r8', oldValue: 0.05, newValue: 0.08},
      {planVersion: 4, label: 'v4 x', reason: 'r', by: 'a@x.com', at: '2026-09-10T03:00:00Z', month: '2026-09-01', metric: 'coverage', oldValue: 1.5, newValue: 2}], closes, '2026-09');
    const h = render(edit(true, items));
    expect(td(h, 'target:coverage|setting')?.[0]).toContain('data-edited="true"');
    expect(td(h, 'target:r8|2026-10-01')?.[0]).toContain('bg-[var(--amber-bg)]');
    expect(td(h, 'target:r8|2026-10-01')?.[1]).toContain(', edited. Open breakdown');
    expect(h).not.toContain('follow yet');
  });
});
