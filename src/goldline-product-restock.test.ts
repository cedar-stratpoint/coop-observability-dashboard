import {describe, expect, it} from 'vitest';
import {productView, type ItemCount, type ProductInfo, type RestockInput, type StoreInput} from './goldline-product';
import {allStoresVerdict, sendWhy, singleVerdict} from './goldline-product-verdict';
import type {ItemStoreLine} from './goldline-restock-item';

// Dec 14 (owner): Two Way Cake #1 Light at Cubao. The product page said "Needs 2 counts, forecast none"
// and its chart stopped at the Oct 9 count, while Restock (Dec 10 run) said 3 · 11 · 10 = 24, 8 on hand,
// buffer 10, Send 26. The page now shows Restock's numbers, on a chart anchored on today.

const ITEM = 'TWC01151';
const NOW = new Date('2026-12-14T03:00:00Z'); // 11 am in Manila
const info: ProductInfo = {itemCode: ITEM, name: '#1 Light', productLine: 'Two Way Cake (21 Grams)', price: 185, bestseller: false, skuLinked: true};
const count = (end: string, onHand: number): ItemCount => ({
  item_code: ITEM,
  period_start: `${end.slice(0, 8)}01`,
  period_end: end,
  stockroom: null,
  drawer: null,
  selling_area: null,
  delivery: 0,
  ending_on_hand: onHand,
});
const sale = (month: string, units: number) => ({period_start: `${month}-01`, period_end: `${month}-28`, units});
const CUBAO: StoreInput = {
  storeCode: '1',
  storeName: 'CUBAO',
  counts: [count('2026-10-09', 8)],
  sales: [sale('2025-10', 10), sale('2025-11', 9), sale('2025-12', 13), sale('2026-07', 5), sale('2026-08', 6), sale('2026-09', 4)],
};
const LOADED = ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];

const line = (over: Partial<ItemStoreLine> = {}): ItemStoreLine => ({
  storeCode: '1',
  lyUnits: [3, 11, 10],
  need: 24,
  safety: 10,
  onHand: 8,
  onHandPeriodEnd: '2026-10-09',
  onTheWay: 0,
  rawSend: 26,
  suggested: 26,
  warehouseShort: false,
  holds: [],
  state: 'send',
  saved: true,
  decision: 'pending',
  finalQty: null,
  remark: null,
  id: 'r1',
  ...over,
});
const restock = (lines: ItemStoreLine[]): RestockInput => ({
  runDate: '2026-12-14',
  window: {runDate: '2026-12-14', months: ['2027-01', '2027-02', '2027-03'], lastYear: ['2026-01', '2026-02', '2026-03'], safety: ['2026-03']},
  saved: true,
  lines,
});

describe('product page on Restock numbers (one source)', () => {
  it('anchors the chart on today: 3 sold months, the months not in yet, then Restock\'s run', () => {
    const v = productView(info, [CUBAO], '1', NOW, LOADED, restock([line()]));
    expect(v.chart.map((m) => m.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
    expect(v.chart.filter((m) => m.pending).map((m) => m.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    const oct = v.chart[3];
    expect(oct.isCurrent).toBe(true); // the Oct 9 count
    expect(oct.stockEnd).toBe(8);
    expect(v.chart[4].stockEnd).toBeNull(); // nothing is known about the shelf after the count
    const run = v.chart.slice(6);
    expect(run.every((m) => m.isForecast)).toBe(true);
    expect(run.map((m) => m.soldForecast)).toEqual([3, 11, 10]); // last year's Jan to Mar, as Restock
    expect(run.map((m) => m.lastYearKey)).toEqual(['2026-01', '2026-02', '2026-03']);
    expect(run.map((m) => m.stockForecast)).toEqual([5, 0, 0]); // 8 on hand, no send
    expect(run[1].runsOut).toBe(true);
    expect(v.runsOutMonthLabel).toBe('Feb');
    expect(v.soldLastMonth).toMatchObject({month: '2026-09', sold: 4, source: 'sales'});
    expect(v.restock?.line).toMatchObject({code: '1', state: 'send', send: 26, need: 24});
    expect(v.restock?.runsOut).toBe('2027-02');
  });

  it('says what Restock sends, with the working on the button', () => {
    const v = productView(info, [CUBAO], '1', NOW, LOADED, restock([line()]));
    const verdict = singleVerdict(v)!;
    expect(verdict.heading).toBe('Send 26 to Cubao');
    expect(verdict.pill).toBe('Send');
    expect(verdict.tone).toBe('warn');
    expect(verdict.order).toBe(26);
    expect(verdict.why).toBe('3 + 11 + 10 sold in Jan to Mar last year, plus 10 for safety, minus 8 on the shelf.');
    const body = verdict.body.map((r) => r.text).join('');
    expect(body).toContain('Last year it sold 24 in Jan to Mar.');
    expect(body).toContain('runs out in February if nothing is sent');
    expect(body).not.toMatch(/[–—]/); // no dashes in UI copy
  });

  it('names Restock\'s hold instead of "Needs 2 counts"', () => {
    const v = productView(info, [CUBAO], '1', NOW, LOADED, restock([line({state: 'held', holds: ['open_flag'], suggested: null, rawSend: null})]));
    const verdict = singleVerdict(v)!;
    expect(verdict.pill).toBe('Open flag');
    expect(verdict.heading).toBe('No Restock number for Cubao yet');
    expect(verdict.order).toBe(0);
    expect(verdict.body[0].text).toBe('Restock holds it: open flag.');
  });

  it('covered, approved and rejected lines read as such', () => {
    const covered = singleVerdict(productView(info, [CUBAO], '1', NOW, LOADED, restock([line({state: 'covered', suggested: 0, rawSend: 0, onHand: 60})])))!;
    expect(covered.pill).toBe('Has enough');
    expect(covered.heading).toBe('Enough at Cubao through March');
    const approved = singleVerdict(productView(info, [CUBAO], '1', NOW, LOADED, restock([line({decision: 'approved', finalQty: 26})])))!;
    expect(approved).toMatchObject({pill: 'Approved', heading: '26 approved for Cubao', order: 0});
    const edited = singleVerdict(productView(info, [CUBAO], '1', NOW, LOADED, restock([line({decision: 'edited', finalQty: 20})])))!;
    expect(edited.heading).toBe('20 approved for Cubao');
    const rejected = singleVerdict(productView(info, [CUBAO], '1', NOW, LOADED, restock([line({decision: 'rejected'})])))!;
    expect(rejected.pill).toBe('Not sending');
  });

  it('an empty shelf is out, in the crit tone', () => {
    const v = singleVerdict(productView(info, [CUBAO], '1', NOW, LOADED, restock([line({onHand: 0, suggested: 34})])))!;
    expect(v).toMatchObject({tone: 'crit', pill: 'Out', heading: 'Send 34 to Cubao', order: 34});
  });

  it('all stores: names the stores Restock sends to, from the same lines', () => {
    const davao: StoreInput = {storeCode: '854', storeName: 'GAISANO-DAVAO 2', counts: [count('2026-09-30', 29)], sales: [sale('2026-09', 7)]};
    const v = productView(info, [CUBAO, davao], null, NOW, LOADED, restock([line(), line({storeCode: '854', state: 'covered', suggested: 0, rawSend: 0, onHand: 40, lyUnits: [5, 7, 10], need: 22})]));
    expect(v.store).toBeNull();
    expect(v.storeRows.find((r) => r.code === '1')?.restock?.send).toBe(26);
    const verdict = allStoresVerdict(v);
    expect(verdict.pill).toBe('1 of 2 stores needs it');
    expect(verdict.heading).toBe('Cubao needs 26');
    expect(verdict.order).toBe(0); // the all-stores card only opens Restock
    expect(verdict.why).toBe('Cubao: send 26. Sold 24 in Jan to Mar last year, 8 on the shelf.');
    // Bars add up every store's last year; the shelf runs down from both stores' counts.
    expect(v.chart.filter((m) => m.isForecast).map((m) => m.soldForecast)).toEqual([8, 18, 20]);
  });

  it('a month whose file just landed leaves the "not in yet" band', () => {
    const v = productView(info, [CUBAO], '1', NOW, [...LOADED, '2026-10'], restock([line()]));
    expect(v.chart.map((m) => m.key).slice(0, 3)).toEqual(['2026-08', '2026-09', '2026-10']);
    expect(v.chart.filter((m) => m.pending).map((m) => m.key)).toEqual(['2026-11', '2026-12']);
  });

  it('without Restock, the page keeps its count-based view', () => {
    const v = productView(info, [CUBAO], '1', NOW, LOADED, null);
    expect(v.restock).toBeNull();
    expect(v.chart.at(-1)?.key).toBe('2027-01'); // the old anchor: 3 months after the last count
    expect(singleVerdict(v)?.pill).toBe('Needs 2 counts');
  });

  it('sendWhy names what is on the way', () => {
    expect(sendWhy({...productView(info, [CUBAO], '1', NOW, LOADED, restock([line({onTheWay: 4, suggested: 22})])).restock!.line!}, ['2027-01', '2027-02', '2027-03'])).toBe(
      '3 + 11 + 10 sold in Jan to Mar last year, plus 10 for safety, minus 8 on the shelf, minus 4 on the way.',
    );
  });
});
