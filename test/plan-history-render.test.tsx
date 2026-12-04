// BHR-10 Slice B: the drawer's list. Newest first by day, the sheet's line name (never a raw id), old struck -> new, the over synced badge, Revert for an
// editor in an open month, "Month closed" in a closed one, nothing to change for a viewer. Synthetic names only.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-sheet', async () => await import('../src/plan-sheet'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
vi.mock('@/src/plan-help', async () => await import('../src/plan-help'));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/plan-history', async () => await import('../src/plan-history'));
import {HistoryList, SaveToast, type HistoryActions} from '../components/analyst/plan-history';
import {historyItems} from '../src/plan-history';
import type {PlanLogEntry} from '../src/plan-compute';

const e = (o: Partial<PlanLogEntry>): PlanLogEntry => ({at: '2026-12-03T06:14:00Z', actor: 'syl.owner@example.com', month: '2026-10-01', metric: 'gmv_marketplace', action: 'edit', oldValue: 100000, newValue: 120000, reason: null, ...o});
const NOW = Date.parse('2026-12-03T10:00:00Z');
const actions = (o: Partial<HistoryActions> = {}): HistoryActions => ({canEdit: true, currentOf: () => 120000, show: () => {}, revert: () => {}, busy: null, ...o});
const html = (log: PlanLogEntry[], closes = {}, a = actions()) => renderToStaticMarkup(<HistoryList items={historyItems(log, closes)} now={NOW} actions={a} />);

describe('HistoryList', () => {
  it('shows the sheet name, month, who, time, struck old -> new, the badge, Show in grid and Revert', () => {
    const h = html([e({reason: 'Shopee export was short'})]);
    expect(h).toContain('Today');
    expect(h).toContain("Marketplace GMV · Oct&#x27;26");
    expect(h).toContain('over synced');
    expect(h).toContain('syl.owner · 2:14 pm');
    expect(h).toContain('<s class="text-muted-foreground">₱100,000</s>');
    expect(h).toContain('₱120,000');
    expect(h).toContain('Shopee export was short');
    expect(h).toContain('data-history-show');
    expect(h).toContain('data-history-revert');
    expect(h).not.toContain('gmv_marketplace</');
  });
  it('a closed month says Month closed instead of Revert', () => {
    const h = html([e({})], {'2026-10-01': {}});
    expect(h).toContain('Month closed');
    expect(h).not.toContain('data-history-revert');
  });
  it('a viewer gets no Revert and no Month closed, but still Show in grid', () => {
    const h = html([e({})], {'2026-10-01': {}}, actions({canEdit: false}));
    expect(h).not.toContain('data-history-revert');
    expect(h).not.toContain('Month closed');
    expect(h).toContain('data-history-show');
  });
  it('no Revert when the cell already holds the old value', () => {
    expect(html([e({})], {}, actions({currentOf: () => 100000}))).not.toContain('data-history-revert');
  });
  it('an empty old value reads "empty"; empty list says so', () => {
    expect(html([e({oldValue: null})])).toContain('empty</span> → ');
    expect(html([])).toContain('No changes yet.');
  });
  it('groups by day', () => {
    const h = html([e({}), e({at: '2026-12-02T03:00:00Z'})]);
    expect(h.indexOf('Today')).toBeLessThan(h.indexOf('Yesterday'));
  });
});

describe('SaveToast', () => {
  it('one polite status region; Undo only when the save can be undone', () => {
    const on = renderToStaticMarkup(<SaveToast text="Rent saved for Oct'26." onUndo={() => {}} onDone={() => {}} />);
    expect(on).toContain('role="status"');
    expect(on).toContain('aria-live="polite"');
    expect(on).toContain('data-toast-undo');
    expect(renderToStaticMarkup(<SaveToast text="Reverted." onDone={() => {}} />)).not.toContain('data-toast-undo');
    expect(renderToStaticMarkup(<SaveToast text="" onDone={() => {}} />)).not.toContain('Undo');
  });
});

describe('superseded entries', () => {
  it('only the newest entry of a cell offers Revert; the older one says Superseded', () => {
    const h = html([e({at: '2026-12-03T06:00:00Z', oldValue: 120000, newValue: 130000}), e({at: '2026-12-02T06:00:00Z'})], {}, actions({currentOf: () => 130000}));
    expect(h.match(/data-history-revert/g)).toHaveLength(1);
    expect(h).toContain('data-history-superseded');
  });
});
