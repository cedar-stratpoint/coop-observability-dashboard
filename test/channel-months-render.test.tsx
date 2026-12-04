// BHR-12: the See all months table renders waiting (never 0), partial marks, the current month "so far" row, and a Retry when nothing came back.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-channel-margin', async () => await import('../src/plan-channel-margin'));
vi.mock('../components/analyst/help-tip', () => ({HelpTip: ({text}: {text: string}) => <span data-tip={text} />}));
import {ChannelMonthsTable} from '../components/analyst/channel-months';
import {GAP, type ActualCell} from '../src/plan-compute';

const ok = (value: number): ActualCell => ({value, state: 'ok'});
const months = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];

describe('ChannelMonthsTable', () => {
  it('shows the six columns, newest first, with so far / partial / waiting', () => {
    const html = renderToStaticMarkup(<ChannelMonthsTable channel="gmv_events" months={months} nowKey="2026-12"
      gmv={[ok(100_000), {value: 50_000, state: 'partial'}, ok(80_000), ok(5_000)]} targets={[90_000, 60_000, 70_000, 160_000]}
      net={[ok(100_000), {value: 50_000, state: 'partial'}, ok(80_000), ok(5_000)]} cogs={[48_000, 20_000, null, null]} onRetry={() => {}} />);
    for (const h of ['Month', 'GMV (gross)', 'Target', 'Net revenue', 'Product cost', 'Gross margin']) expect(html).toContain(h);
    const order = ['Dec', 'Nov', 'Oct', 'Sep'].map((m) => html.indexOf(`${m}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain('so far');
    expect(html).toContain('(partial)');
    expect(html).toContain('52.0%');
    expect(html).toContain('waiting');
    expect(html).not.toMatch(/>₱0(\.0)?k</);
    expect(html).not.toContain('Retry');
  });
  it('Website tip says net includes shipping and tax and closed months read live', () => {
    const html = renderToStaticMarkup(<ChannelMonthsTable channel="gmv_website" months={months} nowKey="2026-12"
      gmv={[ok(1), ok(1), ok(1), ok(1)]} targets={[null, null, null, null]} net={[ok(1), ok(1), ok(1), ok(1)]} cogs={undefined} onRetry={() => {}} />);
    expect(html).toMatch(/shipping and tax/);
    expect(html).toMatch(/read live/);
  });
  it('when no month has a net figure it says so and offers Retry', () => {
    const html = renderToStaticMarkup(<ChannelMonthsTable channel="gmv_marketplace" months={months} nowKey="2026-12"
      gmv={[GAP, GAP, GAP, GAP]} targets={[1, 1, 1, 1]} net={[GAP, GAP, GAP, GAP]} cogs={[1, 1, 1, 1]} onRetry={() => {}} />);
    expect(html).toContain('Retry');
    expect(html).toMatch(/Marketplace/);
  });
});
