import {describe, expect, it} from 'vitest';
import {productVerdict} from '../src/pos-product-verdict';

const f = (over: Partial<Parameters<typeof productVerdict>[0]['forecast'] & object> = {}) => ({
  status: 'healthy' as const, coverEventDays: 12.4, runsOutLabel: 'Sat, Jan 9', reorderQty: null, reorderByLabel: null, ...over,
});

describe('productVerdict', () => {
  it('says out of stock and how much to order', () => {
    const v = productVerdict({stock: 0, forecast: f({status: 'out', reorderQty: 40}), soldLastMonth: 8, soldThreeMonths: 21});
    expect(v).toMatchObject({tone: 'crit', act: true, pill: 'Out of stock', heading: 'Out of stock. Order 40 pieces.', body: '21 pieces sold in the last 3 months.'});
  });
  it('says none at events and points at the Office stock', () => {
    const v = productVerdict({stock: 30, office: 30, runningEvents: 2, forecast: f({status: 'out', reorderQty: 200}), soldLastMonth: 0, soldThreeMonths: 4});
    expect(v).toMatchObject({tone: 'crit', pill: 'Out at events', heading: 'None at events. 30 pieces are in the Office.', body: 'Move some to an event, or order 200 pieces.', action: 'move'});
    const idle = productVerdict({stock: 30, office: 30, runningEvents: 0, forecast: f({status: 'out'}), soldLastMonth: 0, soldThreeMonths: 4});
    expect(idle).toMatchObject({body: 'Move some when an event starts.', action: null});
  });
  it('calls a product with no sales in 3 months not selling, with no job', () => {
    const v = productVerdict({stock: 65, forecast: f(), soldLastMonth: 0, soldThreeMonths: 0});
    expect(v).toMatchObject({tone: 'warn', act: false, pill: 'Not selling', heading: 'No sales in 3 months. Nothing to order.', body: '65 pieces on hand.'});
  });
  it('gives running low the cover, the order and when', () => {
    const v = productVerdict({stock: 6, forecast: f({status: 'low', coverEventDays: 2, reorderQty: 120, reorderByLabel: 'Order now'}), soldLastMonth: 14, soldThreeMonths: 30});
    expect(v.heading).toBe('Lasts about 2 selling days. Order 120 pieces now.');
    expect(v.body).toBe('Runs out Sat, Jan 9. 14 pieces sold last month.');
    expect(v.act).toBe(true);
    expect(v.action).toBe('add');
    expect(productVerdict({stock: 9, office: 3, runningEvents: 1, forecast: f({status: 'low', coverEventDays: 2, reorderQty: 10}), soldLastMonth: 14, soldThreeMonths: 30}))
      .toMatchObject({body: 'Runs out Sat, Jan 9. 3 pieces more in the Office.', action: 'move'});
    expect(productVerdict({stock: 6, forecast: f({status: 'low', coverEventDays: 1, reorderQty: 1, reorderByLabel: 'Dec 18'}), soldLastMonth: 1, soldThreeMonths: 3}).heading)
      .toBe('Lasts about 1 selling day. Order 1 piece by Dec 18.');
  });
  it('says healthy stock needs nothing', () => {
    const v = productVerdict({stock: 40, forecast: f(), soldLastMonth: 9, soldThreeMonths: 20});
    expect(v).toMatchObject({tone: 'good', act: false, pill: 'Healthy', heading: 'Enough for about 12.4 selling days. Nothing to order.'});
  });
});
