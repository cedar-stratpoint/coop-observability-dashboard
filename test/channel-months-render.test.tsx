// BHR-12 / BHR-13: the See all months table: Month · GMV (target under) · CM1 · CM2 · CM3 (target under), waiting (never 0), partial marks, the
// current month "so far" row, rows that open the CM panel, and a Retry when nothing came back. Synthetic numbers only.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-channel-margin', async () => await import('../src/plan-channel-margin'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
vi.mock('../components/analyst/help-tip', () => ({HelpTip: ({text}: {text: string}) => <span data-tip={text} />}));
import {ChannelMonthsTable} from '../components/analyst/channel-months';
import {GAP, type ActualCell} from '../src/plan-compute';
import {cmWaterfall} from '../src/plan-cm3';

const ok = (value: number): ActualCell => ({value, state: 'ok'});
const months = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
// Events only (the other channels 0): GMV 50, COGS 54, events cost 61, Events ads 68.
const zero = {48: 0, 49: 0, 52: 0, 53: 0, 59: 0, 60: 0, 66: 0, 67: 0, 69: 0, 70: 0};
const ev = (rows: Record<number, number | null>, partial = false) => cmWaterfall((r) => ({value: ({...zero, ...rows} as Record<number, number | null>)[r] ?? null, partial: partial && r === 50})).ev;
const cm = [
  {actual: ev({50: 100_000, 54: 30_000, 61: 20_000, 68: 10_000}), target: ev({50: 90_000, 54: 27_000, 61: 20_000, 68: 5_000})},
  {actual: ev({50: 50_000, 54: 15_000, 61: 60_000, 68: 5_000}, true), target: ev({50: 60_000, 54: 18_000, 61: 20_000, 68: 5_000})},
  {actual: ev({50: 80_000, 54: null, 61: 10_000, 68: 5_000}), target: ev({50: 70_000, 54: 21_000, 61: 20_000, 68: 5_000})},
  {actual: ev({50: 5_000, 54: null, 61: null, 68: null}), target: ev({50: 160_000, 54: 48_000, 61: 20_000, 68: 5_000})},
];
const render = (over: Partial<Parameters<typeof ChannelMonthsTable>[0]> = {}) => renderToStaticMarkup(<ChannelMonthsTable channel="gmv_events" months={months} nowKey="2026-12"
  gmv={[ok(100_000), {value: 50_000, state: 'partial'}, ok(80_000), ok(5_000)]} targets={[90_000, 60_000, 70_000, 160_000]} cm={cm} onOpen={() => {}} onRetry={() => {}} {...over} />);
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('ChannelMonthsTable', () => {
  it('five columns: Month · GMV · CM1 · CM2 · CM3; net revenue and product cost are gone', () => {
    const html = render();
    const head = text(/<thead>(.*?)<\/thead>/.exec(html)![1]);
    expect(head.trim()).toBe('Month GMV target CM1 CM2 CM3 target');
    expect(html).not.toContain('Net revenue');
    expect(html).not.toContain('Product cost');
    expect(html).not.toContain('min-w-[600px]');
  });
  it('newest first, with so far / partial / waiting, and each CM as ₱ and % of GMV', () => {
    const html = render();
    const order = ['Dec', 'Nov', 'Oct', 'Sep'].map((m) => html.indexOf(`${m} ’26`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const sep = text(/<tr[^>]*data-month="2026-09-01".*?<\/tr>/.exec(html)![0]);
    // CM1 70k (70%), CM2 50k (50%), CM3 40k (40%) against a CM3 target of 90 − 27 − 20 − 5 = 38k.
    expect(sep).toContain('₱70k 70.0%');
    expect(sep).toContain('₱50k 50.0%');
    expect(sep).toContain('₱40k 40.0% · target ₱38k');
    const oct = text(/<tr[^>]*data-month="2026-10-01".*?<\/tr>/.exec(html)![0]);
    expect(oct).toContain('partial');
    expect(/<tr[^>]*data-month="2026-10-01".*?<\/tr>/.exec(html)![0]).toContain('text-[var(--status-crit)]'); // CM2 below zero is red
    expect(text(/<tr[^>]*data-month="2026-11-01".*?<\/tr>/.exec(html)![0])).toContain('waiting');
    expect(html).toContain('so far');
    expect(html).not.toMatch(/>₱0(\.0)?k</);
    expect(html).not.toContain('Retry');
  });
  it('every row is a button (44px) that opens the CM panel', () => {
    const html = render();
    expect(html.match(/data-cm-open/g)).toHaveLength(4);
    expect(html).toMatch(/<button[^>]*data-cm-open[^>]*aria-haspopup="dialog"[^>]*aria-label="Events Sep ’26: open the CM1 to CM3 breakdown"/);
    expect(html).toMatch(/data-cm-open[^>]*class="[^"]*min-h-11/);
  });
  it('when no month has a GMV figure it says so and offers Retry', () => {
    const html = render({channel: 'gmv_marketplace', gmv: [GAP, GAP, GAP, GAP]});
    expect(html).toContain('Retry');
    expect(html).toMatch(/Marketplace/);
  });
});
