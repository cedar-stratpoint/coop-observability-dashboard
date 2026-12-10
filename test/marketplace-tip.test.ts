// Pins the Lazada Gross and Net ⓘ content exactly as v1.45.0 shows it (words, rows, order), before the tip is shared with Shopee
// (plan 2026-12-10 P3, Acceptance 13). A change here is a change to what the owner sees on Lazada.
import {describe, expect, it} from 'vitest';
import {lazadaGrossTip, lazadaNetTip, tipPeso} from '../src/marketplace-tip';

const LZ_TAIL = 'Lazada-paid vouchers stay in; canceled and returned orders are left out.';
const SALE_FEES = 'Sale fees: commission, payment, SPA, order processing, and the affiliate and review-incentive fees Lazada links to an order. Withholding tax (not tied to an order) is left out.';

describe('Lazada ⓘ content (pinned)', () => {
  it('Gross with a voucher split', () => {
    expect(lazadaGrossTip({gross: 800, scRevenue: 720})).toEqual({
      label: 'Lazada gross: how it is worked out',
      title: 'Lazada gross',
      testId: 'lazada-gross-breakdown',
      rows: [
        {label: 'Gross · Order price (before vouchers)', value: 800, kind: 'head'},
        {label: '− Zoomy’s vouchers & LazCoins', value: -80, kind: 'step'},
        {label: '= Lazada Seller Center Revenue', value: 720, kind: 'total'},
      ],
      notes: [{text: `Gross is the order price, the figure Lazada’s business report uses. ${LZ_TAIL}`}],
    });
  });
  it('Gross with no voucher split (stored digests)', () => {
    expect(lazadaGrossTip({gross: 2700, scRevenue: null})).toEqual({
      label: 'Lazada gross: how it is worked out',
      title: 'Lazada gross',
      testId: 'lazada-gross-breakdown',
      rows: [{label: 'Gross · Order price (before vouchers)', value: 2700, kind: 'head'}],
      notes: [{text: `Gross is the order price, the figure Lazada’s business report uses. No voucher split for these dates (weekly digests). ${LZ_TAIL}`}],
    });
  });
  it('Net with fees and a pending order', () => {
    expect(lazadaNetTip({gross: 800, scRevenue: 720, net: 576.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 1, pendingGross: 360}})).toEqual({
      label: 'Lazada net: how it is worked out',
      title: 'Lazada net (payout)',
      testId: 'lazada-net-breakdown',
      rows: [
        {label: 'Gross · Order price (before vouchers)', value: 800, kind: 'step'},
        {label: '− Zoomy’s vouchers & LazCoins', value: -80, kind: 'step'},
        {label: '− Sale fees', value: -49.64, kind: 'step'},
        {label: '− Shipping Zoomy pays', value: -60, kind: 'step'},
        {label: '− Programs (360 Boost, Free Shipping Max, LazCoins)', value: -34, kind: 'step'},
        {label: '= Net (payout)', value: 576.36, kind: 'total'},
      ],
      notes: [{text: '1 order (₱360.00) — Lazada fees not posted yet, Net will drop.', testId: 'lazada-net-pending'}, {text: SALE_FEES}],
    });
  });
  it('Net with fees, no vouchers and nothing pending', () => {
    const t = lazadaNetTip({gross: 360, scRevenue: 360, net: 216.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 0, pendingGross: 0}});
    expect(t.rows.map((r) => r.label)).toEqual(['Gross · Order price (before vouchers)', '− Sale fees', '− Shipping Zoomy pays', '− Programs (360 Boost, Free Shipping Max, LazCoins)', '= Net (payout)']);
    expect(t.notes).toEqual([{text: SALE_FEES}]);
  });
  it('Net with no fee data', () => {
    expect(lazadaNetTip({gross: 720, net: 720, fees: null})).toEqual({
      label: 'Lazada net: how it is worked out',
      title: 'Lazada net (payout)',
      testId: 'lazada-net-breakdown',
      rows: [{label: 'Gross · Order price (before vouchers)', value: 720, kind: 'step'}, {label: '= Net (payout)', value: 720, kind: 'total'}],
      notes: [{text: 'No Lazada fee data for these dates (weekly digests), so Net is the stored revenue, before Lazada’s fees.'}],
    });
  });
  it('pesos in centavos, minus sign in front', () => {
    expect(tipPeso(-1234.5)).toBe('−₱1,234.50');
    expect(tipPeso(94624)).toBe('₱94,624.00');
  });
});
