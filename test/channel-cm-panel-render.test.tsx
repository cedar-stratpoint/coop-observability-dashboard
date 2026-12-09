// BHR-13: the CM panel: GMV → product cost → CM1 → delivery → CM2 → own ads → shared → CM3, each ₱'000 and % of GMV, the CM3 target, waiting lines
// that say what to fill (never 0), and the way into the P&L. Synthetic numbers only.
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/lib/utils', () => ({cn: (...a: unknown[]) => a.filter((x) => typeof x === 'string').join(' ')}));
vi.mock('@/src/plan-compute', async () => await import('../src/plan-compute'));
vi.mock('@/src/plan-channel-margin', async () => await import('../src/plan-channel-margin'));
vi.mock('@/src/plan-cm3', async () => await import('../src/plan-cm3'));
// The overlay portals after mount (nothing on the server): render its children in place for the markup.
vi.mock('../components/analyst/breakdown-modal', () => ({DialogShell: ({children, testId}: {children: React.ReactNode; testId: string}) => <div role="dialog" data-testid={testId}>{children}</div>}));
import {ChannelCmPanel} from '../components/analyst/channel-cm-panel';
import {cmWaterfall} from '../src/plan-cm3';

// Marketplace 600k, Website 300k, Events 100k. COGS 300/150/40k, fees 40k + fulfilment 20k, events cost 10k, ads 60/30/5k, content 20k, other 5k.
const BASE: Record<number, number> = {48: 600e3, 49: 300e3, 50: 100e3, 52: 300e3, 53: 150e3, 54: 40e3, 59: 40e3, 60: 20e3, 61: 10e3, 66: 60e3, 67: 30e3, 68: 5e3, 69: 20e3, 70: 5e3};
const w = (rows: Record<number, number | null>, partial: number[] = []) => cmWaterfall((r) => ({value: rows[r] ?? null, partial: partial.includes(r)}));
const lines = (html: string) => [...html.matchAll(/<tr data-cm-line="(\w+)"[^>]*>(.*?)<\/tr>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()]);
const panel = (actual = w(BASE), target = w({...BASE, 66: 40e3}), current = false) => renderToStaticMarkup(<ChannelCmPanel channel="gmv_marketplace" month="2026-11-01" current={current} actual={actual.mp} target={target.mp} onClose={() => {}} onOpenPnl={() => {}} />);

describe('ChannelCmPanel', () => {
  it('title, subtitle, the eight lines in order with ₱\'000 and % of GMV, the CM3 target and Open in the P&L', () => {
    const html = panel();
    expect(html).toContain('Marketplace · Nov ’26');
    expect(html).toContain('Shopee + Lazada');
    expect(lines(html)).toEqual([
      ['gmv', 'GMV 600.0 100.0%'],
      ['productCost', '− product cost (Marketplace COGS) 300.0 50.0%'],
      ['cm1', 'CM1 · gross profit 300.0 50.0%'],
      ['delivery', '− platform fees + fulfilment (share by GMV) 40.0 6.7%'],
      ['cm2', 'CM2 · after delivery 260.0 43.3%'],
      ['ownAds', '− Marketplace ad spend 60.0 10.0%'],
      ['shared', '− Content &amp; Socials + Other (share by GMV) 15.0 2.5%'],
      ['cm3', 'CM3 · after marketing 185.0 30.8%'],
    ]);
    expect(html).toMatch(/CM3 target <b[^>]*>₱205k<\/b>/);
    expect(html).toContain('Open in the P&amp;L ›');
  });
  it('the lines add down: GMV − cost = CM1, − delivery = CM2, − ads − shared = CM3', () => {
    const m = w(BASE).mp;
    expect(m.gmv.value! - m.productCost.value!).toBe(m.cm1.value);
    expect(m.cm1.value! - m.delivery.value!).toBe(m.cm2.value);
    expect(m.cm2.value! - m.ownAds.value! - m.shared.value!).toBe(m.cm3.value);
  });
  it('Events: delivery is its events cost', () => {
    const html = renderToStaticMarkup(<ChannelCmPanel channel="gmv_events" month="2026-11-01" current={false} actual={w(BASE).ev} target={w(BASE).ev} onClose={() => {}} onOpenPnl={() => {}} />);
    expect(lines(html)[3]).toEqual(['delivery', '− events cost 10.0 10.0%']);
    expect(lines(html)[5][1]).toMatch(/^− Events ad spend/);
  });
  it('a missing line says what to fill, the subtotals under it just wait, never 0; CM3 below zero is red', () => {
    const html = panel(w({...BASE, 66: null}));
    const l = Object.fromEntries(lines(html));
    expect(l.cm2).toBe('CM2 · after delivery 260.0 43.3%');
    expect(l.ownAds).toBe('− Marketplace ad spend waiting, fill Marketplace ad spend');
    expect(l.cm3).toBe('CM3 · after marketing waiting');
    expect(html).not.toMatch(/>0\.0</);
    const red = panel(w({...BASE, 66: 400e3}));
    expect(/<tr data-cm-line="cm3".*?<\/tr>/.exec(red)![0]).toContain('text-[var(--status-crit)]');
    expect(red).toContain('−155.0');
  });
  it('partial and so far say so in the subtitle', () => {
    expect(panel(w(BASE, [48]), w(BASE), true)).toMatch(/data-testid="cm-panel-sub"[^>]*>Shopee \+ Lazada · Nov so far · partial: some Nov figures are not complete yet</);
  });
  it('Website: GMV says it is Shopify gross, and one line says CM starts from GMV while the card\'s net and margin start from net revenue', () => {
    const html = renderToStaticMarkup(<ChannelCmPanel channel="gmv_website" month="2026-11-01" current={false} actual={w(BASE).web} target={w(BASE).web} onClose={() => {}} onOpenPnl={() => {}} />);
    expect(lines(html)[0][1]).toBe('GMV (Shopify gross, before discounts) 300.0 100.0%');
    expect(html).toContain('CM lines start from GMV, like the P&amp;L. The card&#x27;s net and margin start from net revenue.');
    expect(panel()).not.toContain('data-testid="cm-basis"');
  });
  it('Events: fees with no online GMV to split them by show as "(+ unsplit fees)" on its delivery line', () => {
    const rows = {...BASE, 48: 0, 49: 0, 52: 0, 53: 0, 66: 0, 67: 0, 56: 60e3, 62: -10e3};
    const html = renderToStaticMarkup(<ChannelCmPanel channel="gmv_events" month="2026-11-01" current={false} actual={w(rows).ev} target={w(rows).ev} onClose={() => {}} onOpenPnl={() => {}} />);
    expect(lines(html)[3]).toEqual(['delivery', '− events cost (+ unsplit fees) 70.0 70.0%']);
  });
  it('Marketplace: Shopee and Lazada under GMV (₱\'000, % of GMV) only when they add up to the GMV shown', () => {
    const at = (split: {shopee: number | null; lazada: number | null} | null, channel: 'gmv_marketplace' | 'gmv_website' = 'gmv_marketplace') => renderToStaticMarkup(<ChannelCmPanel channel={channel} month="2026-11-01" current={false} actual={channel === 'gmv_marketplace' ? w(BASE).mp : w(BASE).web} target={w(BASE).mp} split={split} onClose={() => {}} onOpenPnl={() => {}} />);
    const splits = (html: string) => [...html.matchAll(/<tr data-cm-split="(\w+)"[^>]*>(.*?)<\/tr>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()]);
    const html = at({shopee: 450e3, lazada: 150e3});
    expect(splits(html)).toEqual([['shopee', 'Shopee 450.0 75.0%'], ['lazada', 'Lazada 150.0 25.0%']]);
    expect(html.indexOf('data-cm-split="shopee"')).toBeGreaterThan(html.indexOf('data-cm-line="gmv"'));
    expect(html.indexOf('data-cm-split="lazada"')).toBeLessThan(html.indexOf('data-cm-line="productCost"'));
    expect(lines(html)).toHaveLength(8); // the waterfall lines are unchanged
    expect(splits(at({shopee: 450e3, lazada: 150e3 + 0.6}))).toHaveLength(2); // within ₱1
    expect(splits(at({shopee: 600e3, lazada: null}))).toEqual([['shopee', 'Shopee 600.0 100.0%'], ['lazada', 'Lazada —']]);
    // a frozen snapshot or an override that differs from the live split: no split rather than one that does not add up
    expect(at({shopee: 450e3, lazada: 140e3})).not.toContain('data-cm-split');
    expect(at(null)).not.toContain('data-cm-split');
    expect(at({shopee: 200e3, lazada: 100e3}, 'gmv_website')).not.toContain('data-cm-split'); // Marketplace only
  });
  it('float noise never reads −0.0 or turns red', () => {
    const e = w(BASE).ev;
    const noisy = {...e, cm3: {...e.cm3, value: -1.5e-11}, productCost: {...e.productCost, value: -1.5e-11}};
    const html = renderToStaticMarkup(<ChannelCmPanel channel="gmv_events" month="2026-11-01" current={false} actual={noisy} target={noisy} onClose={() => {}} onOpenPnl={() => {}} />);
    expect(html).not.toContain('−0.0');
    expect(/<tr data-cm-line="cm3".*?<\/tr>/.exec(html)![0]).not.toContain('status-crit');
    expect(html).not.toContain('−₱0k');
  });
});
