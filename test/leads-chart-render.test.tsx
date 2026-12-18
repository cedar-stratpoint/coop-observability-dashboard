// BHR-17: the Lead count chart draws every month alike (no highlighted current month), shows a total, and marks the partial month with "◔".
// Target stock orders keeps its highlight. Synthetic numbers only.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/crm-compute', async () => await import('../src/crm-compute'));
vi.mock('@/src/plan-axis', async () => await import('../src/plan-axis'));
vi.mock('@/src/plan-breakdown', async () => await import('../src/plan-breakdown'));
vi.mock('@/src/plan-channel-margin', async () => await import('../src/plan-channel-margin'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-help', async () => await import('../src/plan-help'));
vi.mock('@/src/plan-history', async () => await import('../src/plan-history'));
vi.mock('@/src/plan-leads', async () => await import('../src/plan-leads'));
vi.mock('@/src/plan-model', async () => await import('../src/plan-model'));
vi.mock('@/src/plan-sheet', async () => await import('../src/plan-sheet'));
vi.mock('@/src/plan-write', async () => await import('../src/plan-write'));
vi.mock('@/src/plan-gmv', async () => await import('../src/plan-gmv'));
vi.mock('@/src/plan-save', async () => await import('../src/plan-save'));
vi.mock('@/src/plan-data', async () => await import('../src/plan-data'));
vi.mock('@/src/plan-actions', () => ({}));
vi.mock('@/components/ui/native-select', () => ({NativeSelect: () => null}));
// The page's other panels are not under test; stub them so the heavy plan modules they pull in are not loaded.
vi.mock('../components/analyst/breakdown-modal', () => ({}));
vi.mock('../components/analyst/channel-cm-panel', () => ({}));
vi.mock('../components/analyst/channel-months', () => ({}));
vi.mock('../components/analyst/plan-history', () => ({}));
vi.mock('../components/analyst/plan-sheet-rows', () => ({monthLabel: (m: string) => `${new Date(`${m}T00:00:00Z`).toLocaleString('en', {month: 'short', timeZone: 'UTC'})}'${m.slice(2, 4)}`}));
vi.mock('../components/analyst/refresh-control', () => ({}));
vi.mock('../components/analyst/help-tip', () => ({HelpTip: ({text}: {text: string}) => <span data-tip={text} />}));
import {LeadsChart, MonthBarsChart} from '../components/analyst/health-report-view';
import type {PlanData} from '../src/plan-compute';

const months = ['2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01'];
const plan = {source: 'db', notice: null, label: 'v1', versionId: 1, months, targets: {}} as unknown as PlanData;
const leads = {booth: [5, 4, 3, 0], pawsport: [2, 1, 6, 0], boothOwn: [5, 4, 3, 0], pawsportOwn: [2, 1, 6, 0]};
const html = renderToStaticMarkup(<LeadsChart plan={plan} nowKey="2026-12" leads={leads} />);

describe('LeadsChart (BHR-17)', () => {
  it('every bar group shares one opacity', () => {
    const ops = [...html.matchAll(/<g opacity="([\d.]+)"/g)].map((m) => m[1]);
    expect(ops.length).toBe(3);
    expect(new Set(ops).size).toBe(1);
  });
  it('shows the total of the months so far', () => expect(html).toContain('21 total'));
  it('the aria label carries the total', () => expect(html).toContain(', 21 in all'));
  it('marks the current month with ◔', () => expect(html).toMatch(/>Dec ◔</));
});

describe('MonthBarsChart without flat (Target stock orders)', () => {
  it('still highlights the highlighted month', () => {
    const h = renderToStaticMarkup(<MonthBarsChart heading="x" label="l" testid="t" months={months} series={[1, 2, 3, 4]} hl={2} fmt={() => ''} />);
    expect(h).toContain('opacity="1"');
    expect(h).toContain('opacity="0.55"');
  });
});
