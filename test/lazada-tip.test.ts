import {describe, expect, it} from 'vitest';
import {lazadaGrossSteps, lazadaNetSteps} from '../src/lazada-tip';

describe('Lazada tooltips', () => {
  it('Gross (order price) − Zoomy vouchers = Seller Center Revenue', () => {
    const s = lazadaGrossSteps({gross: 800, scRevenue: 720})!;
    expect(s).toEqual({gross: 800, vouchers: -80, scRevenue: 720});
    expect(s.gross + s.vouchers).toBe(s.scRevenue);
  });
  it('Gross: no voucher split (stored digests) gives null', () => {
    expect(lazadaGrossSteps({gross: 2700, scRevenue: null})).toBeNull();
    expect(lazadaGrossSteps({gross: 2700})).toBeNull();
  });
  it('Net: Gross − vouchers − fee groups = Net, with the pending orders', () => {
    const s = lazadaNetSteps({gross: 800, scRevenue: 720, net: 576.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 1, pendingGross: 360}})!;
    expect(s).toEqual({gross: 800, vouchers: -80, sale: -49.64, shipping: -60, programs: -34, net: 576.36, pending: {orders: 1, gross: 360}});
    expect(Math.round((s.gross + s.vouchers + s.sale + s.shipping + s.programs) * 100) / 100).toBe(s.net);
    expect(lazadaNetSteps({gross: 360, scRevenue: 360, net: 216.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 0, pendingGross: 0}})!.pending).toBeNull();
  });
  it('Net: no fee data gives null', () => {
    expect(lazadaNetSteps({gross: 720, net: 720, fees: null})).toBeNull();
  });
});
