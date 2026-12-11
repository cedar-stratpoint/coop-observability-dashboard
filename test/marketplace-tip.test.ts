// Pins the Lazada Gross and Net ⓘ content exactly as v1.45.0 shows it (words, rows, order), before the tip is shared with Shopee
// (plan 2026-12-10 P3, Acceptance 13). A change here is a change to what the owner sees on Lazada.
import {describe, expect, it} from 'vitest';
import {LAZADA_SOURCE, SHOPEE_SOURCE, lazadaGrossTip, lazadaNetTip, shopeeCoverageNote, shopeeGrossTip, shopeeNetTip, tipPeso} from '../src/marketplace-tip';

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
      notes: [{text: `Gross is the order price, the figure Lazada’s business report uses. ${LZ_TAIL}`}, LAZADA_SOURCE],
    });
  });
  it('Gross with no voucher split (stored digests)', () => {
    expect(lazadaGrossTip({gross: 2700, scRevenue: null})).toEqual({
      label: 'Lazada gross: how it is worked out',
      title: 'Lazada gross',
      testId: 'lazada-gross-breakdown',
      rows: [{label: 'Gross · Order price (before vouchers)', value: 2700, kind: 'head'}],
      notes: [{text: `Gross is the order price, the figure Lazada’s business report uses. No voucher split for these dates (weekly digests). ${LZ_TAIL}`}, LAZADA_SOURCE],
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
      notes: [{text: '1 order (₱360.00) — Lazada fees not posted yet, Net will drop.', testId: 'lazada-net-pending'}, {text: SALE_FEES}, LAZADA_SOURCE],
    });
  });
  it('Net with fees, no vouchers and nothing pending', () => {
    const t = lazadaNetTip({gross: 360, scRevenue: 360, net: 216.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 0, pendingGross: 0}});
    expect(t.rows.map((r) => r.label)).toEqual(['Gross · Order price (before vouchers)', '− Sale fees', '− Shipping Zoomy pays', '− Programs (360 Boost, Free Shipping Max, LazCoins)', '= Net (payout)']);
    expect(t.notes).toEqual([{text: SALE_FEES}, LAZADA_SOURCE]);
  });
  it('Net with no fee data', () => {
    expect(lazadaNetTip({gross: 720, net: 720, fees: null})).toEqual({
      label: 'Lazada net: how it is worked out',
      title: 'Lazada net (payout)',
      testId: 'lazada-net-breakdown',
      rows: [{label: 'Gross · Order price (before vouchers)', value: 720, kind: 'step'}, {label: '= Net (payout)', value: 720, kind: 'total'}],
      notes: [{text: 'No Lazada fee data for these dates (weekly digests), so Net is the stored revenue, before Lazada’s fees.'}, LAZADA_SOURCE],
    });
  });
  it('pesos in centavos, minus sign in front', () => {
    expect(tipPeso(-1234.5)).toBe('−₱1,234.50');
    expect(tipPeso(94624)).toBe('₱94,624.00');
  });
});

describe('Shopee ⓘ content (plan 2026-12-10)', () => {
  const fees = {sale: -12917, shipping: 0, programs: 0, pendingOrders: 0, pendingGross: 0};
  it('Gross: order price − Zoomy vouchers, every day from order files', () => {
    const t = shopeeGrossTip({gross: 111391, scRevenue: 107541, orderFiles: {days: 30, of: 30}});
    expect(t.rows).toEqual([
      {label: 'Gross · Order price (product subtotal)', value: 111391, kind: 'head'},
      {label: '− Zoomy’s vouchers (seller voucher, coin cashback, bundle)', value: -3850, kind: 'step'},
      {label: '= After Zoomy’s vouchers', value: 107541, kind: 'total'},
    ]);
    expect(t.notes.map((n) => n.testId)).toEqual([undefined, 'shopee-source']);
  });
  it('Net: the steps add up to the cent (Nov sample totals)', () => {
    const t = shopeeNetTip({gross: 111391, net: 94624, scRevenue: 107541, fees, orderFiles: {days: 30, of: 30}});
    expect(t.rows.map((r) => [r.label, r.value])).toEqual([
      ['Gross · Order price (product subtotal)', 111391],
      ['− Zoomy’s vouchers (seller voucher, coin cashback, bundle)', -3850],
      ['− Shopee fees (Service Fee)', -12917],
      ['− Shipping Zoomy pays', 0],
      ['= Net (payout)', 94624],
    ]);
    expect(t.rows.slice(0, -1).reduce((s, r) => s + r.value, 0)).toBe(94624);
    expect(t.notes).toEqual([SHOPEE_SOURCE]);
  });
  it('mixed coverage says "Gross/Net from order files for N of M days"; pending fees are named', () => {
    const t = shopeeNetTip({gross: 1000, net: 800, scRevenue: 950, fees: {...fees, sale: -150, pendingOrders: 2}, orderFiles: {days: 3, of: 7}});
    expect(t.notes).toEqual([
      {text: 'Gross/Net from order files for 3 of 7 days; the other days use the Business Insights sales figure, with Net equal to Gross.', testId: 'shopee-orders-coverage'},
      {text: '2 orders with no Shopee Service Fee yet, counted at 0, so Net will drop.', testId: 'shopee-net-pending'},
      SHOPEE_SOURCE,
    ]);
  });
  it('no order file for these dates (D4): Gross = Business Insights figure, Net = Gross, and the tip says so', () => {
    const g = shopeeGrossTip({gross: 500, orderFiles: undefined});
    expect(g.rows).toEqual([{label: 'Gross · Business Insights sales', value: 500, kind: 'head'}]);
    expect(g.notes).toEqual([{text: 'No Shopee order file for these dates, so Gross is the Business Insights sales figure and Net equals Gross.', testId: 'shopee-orders-coverage'}]);
    const n = shopeeNetTip({gross: 500, net: 500, fees: null});
    expect(n.rows.map((r) => [r.label, r.value])).toEqual([['Gross · Business Insights sales', 500], ['= Net (payout)', 500]]);
    expect(shopeeCoverageNote({days: 0, of: 7})?.testId).toBe('shopee-orders-coverage');
  });
});
