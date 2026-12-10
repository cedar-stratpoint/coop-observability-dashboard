import {describe, expect, it} from 'vitest';
import {lazadaGrossSteps, lazadaNetSteps} from '../src/lazada-tip';

describe('Lazada tooltips', () => {
  it('Gross: order price − Zoomy vouchers = Gross', () => {
    const s = lazadaGrossSteps({gross: 720, listPrice: 800})!;
    expect(s).toEqual({price: 800, vouchers: -80, gross: 720});
    expect(s.price + s.vouchers).toBe(s.gross);
  });
  it('Gross: no voucher split (stored digests) gives null', () => {
    expect(lazadaGrossSteps({gross: 2700, listPrice: null})).toBeNull();
    expect(lazadaGrossSteps({gross: 2700})).toBeNull();
  });
  it('Net: Gross − fee groups = Net, with the pending orders', () => {
    const s = lazadaNetSteps({gross: 720, net: 576.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 1, pendingGross: 360}})!;
    expect(s).toEqual({gross: 720, sale: -49.64, shipping: -60, programs: -34, net: 576.36, pending: {orders: 1, gross: 360}});
    expect(Math.round((s.gross + s.sale + s.shipping + s.programs) * 100) / 100).toBe(s.net);
    expect(lazadaNetSteps({gross: 360, net: 216.36, fees: {sale: -49.64, shipping: -60, programs: -34, pendingOrders: 0, pendingGross: 0}})!.pending).toBeNull();
  });
  it('Net: no fee data gives null (the tip then says Net = Gross)', () => {
    expect(lazadaNetSteps({gross: 720, net: 720, fees: null})).toBeNull();
  });
});
