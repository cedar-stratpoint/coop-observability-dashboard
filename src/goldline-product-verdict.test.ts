import {describe, expect, it} from 'vitest';
import type {ProductViewData} from './goldline-product';
import {ageWords, allStoresVerdict, coverWords, joinAnd, likelyOutSince, lineWords, niceAxis, singleVerdict} from './goldline-product-verdict';

type Single = NonNullable<ProductViewData['single']>;
type Row = ProductViewData['storeRows'][number];

const single = (over: Partial<Single> = {}): Single => ({
  storeName: 'DS STA ROSA 2',
  status: 'reorder',
  onHand: 2,
  coverDays: 6,
  stockOutDate: '2026-10-21',
  suggestedOrder: 8,
  deadStock: false,
  latestEnd: '2026-10-15',
  missingFromLatest: false,
  cycleDays: 15,
  source: 'counts',
  registerCheck: null,
  countLines: [],
  ...over,
});

const view = (over: Partial<ProductViewData> = {}): ProductViewData => ({
  item: {itemCode: 'TLGL4469', name: 'Glamour Lashes 84469', productLine: 'Trulashes - Glamour Lashes', price: 150, bestseller: false, skuLinked: true},
  stores: [{code: '5300', name: 'DS STA ROSA 2'}],
  store: '5300',
  asOf: '2026-12-09',
  chart: [],
  hasLastYear: false,
  lastCountedWeeksAgo: 7,
  runsOutMonthLabel: null,
  soldTable: [],
  soldLastMonth: null,
  totals: {onHand: 2, storesCounted: 1, needing: 1, out: 0, reorder: 1, suggestedOrder: 8, sources: {sales: 0, counts: 1}},
  single: single(),
  storeRows: [],
  ...over,
});

const row = (over: Partial<Row>): Row => ({
  code: '1',
  name: null,
  onHand: 10,
  soldLastMonth: 1,
  coverDays: 40,
  suggestedOrder: 0,
  status: 'healthy',
  deadStock: false,
  latestEnd: '2026-10-15',
  missingFromLatest: false,
  storeLatestEnd: '2026-10-15',
  cycleDays: 15,
  ...over,
});

describe('single store verdict', () => {
  it('reads like the approved mock: order, stale count, ran out, why 8', () => {
    const v = singleVerdict(view())!;
    expect(v.tone).toBe('warn');
    expect(v.pill).toBe('Running low');
    expect(v.heading).toBe('Order 8 for DS Sta Rosa 2');
    expect(v.body.map((r) => r.text).join('')).toBe('Last counted Oct 15, 7 weeks ago, with 2 on the shelf. At the recent pace that ran out around Oct 21.');
    expect(v.body.find((r) => r.strong)?.text).toBe('Oct 15, 7 weeks ago');
    expect(v.order).toBe(8);
    expect(v.why).toBe('Brings the shelf to 10, about a month at the recent pace.');
  });

  it('says "runs out" while the date is still ahead', () => {
    const v = singleVerdict(view({asOf: '2026-10-16'}))!;
    expect(v.body.map((r) => r.text).join('')).toContain('that runs out around Oct 21.');
  });

  it('an out store is red, with the order when there is one', () => {
    const v = singleVerdict(view({single: single({status: 'out', onHand: 0, coverDays: 0, stockOutDate: null})}))!;
    expect(v.tone).toBe('crit');
    expect(v.heading).toBe('Order 8 for DS Sta Rosa 2');
    expect(v.body.map((r) => r.text).join('')).toBe('Counted Oct 15, 7 weeks ago, with none on the shelf.');
  });

  it('a healthy store is not tinted and has no order', () => {
    const v = singleVerdict(view({single: single({status: 'healthy', suggestedOrder: 0, onHand: 30, coverDays: 60, stockOutDate: '2027-02-01'})}))!;
    expect(v.tone).toBe('good');
    expect(v.heading).toBe('Enough on the shelf at DS Sta Rosa 2');
    expect(v.order).toBe(0);
    expect(v.why).toBeNull();
  });

  it('an item left off the latest count says so instead of a stale cover', () => {
    const v = singleVerdict(view({single: single({missingFromLatest: true})}))!;
    expect(v.tone).toBe('none');
    expect(v.heading).toBe("Not on DS Sta Rosa 2's latest count");
    expect(v.order).toBe(0);
  });

  it('not moving and one count so far', () => {
    expect(singleVerdict(view({single: single({deadStock: true, status: 'healthy'})}))!.heading).toBe('Not selling at DS Sta Rosa 2');
    expect(singleVerdict(view({single: single({status: 'no_history', coverDays: null, stockOutDate: null, suggestedOrder: 0})}))!.heading).toBe(
      'One count so far at DS Sta Rosa 2',
    );
  });

  it('likely out only once the stock-out date has passed', () => {
    expect(likelyOutSince(single(), '2026-12-09')).toBe('2026-10-21');
    expect(likelyOutSince(single(), '2026-10-20')).toBeNull();
    expect(likelyOutSince(single({status: 'out'}), '2026-12-09')).toBeNull();
  });
});

describe('all stores verdict', () => {
  const rows = [
    row({code: '854', name: 'GAISANO-DAVAO 2', status: 'out', onHand: 0, coverDays: 0, suggestedOrder: 4}),
    row({code: '5300', name: 'DS STA ROSA 2', status: 'reorder', onHand: 2, suggestedOrder: 8}),
    row({code: '1', name: 'CUBAO', status: 'healthy', onHand: 19}),
    row({code: '473', name: 'SM CITY SAN PABLO 1', status: 'not_counted', onHand: null, missingFromLatest: true}),
    row({code: '2166', name: 'GMALL OF DIGOS', status: 'not_counted', onHand: null, missingFromLatest: true}),
  ];
  const all = view({
    store: null,
    single: null,
    stores: rows.map((r) => ({code: r.code, name: r.name})),
    storeRows: rows,
    totals: {onHand: 21, storesCounted: 3, needing: 2, out: 1, reorder: 1, suggestedOrder: 12, sources: {sales: 0, counts: 3}},
  });

  it('names the stores that need it, out first', () => {
    const v = allStoresVerdict(all);
    expect(v.tone).toBe('crit');
    expect(v.pill).toBe('2 of 5 stores need it');
    expect(v.heading).toBe('Gaisano-Davao 2 is out, and DS Sta Rosa 2 needs 8');
    expect(v.body.map((r) => r.text).join('')).toBe(
      "21 on the shelf across the 3 stores that counted it. SM City San Pablo 1 and Gmall of Digos left it off their last count. Each store's job is in By store.",
    );
    expect(v.order).toBe(0); // the rows carry each store's job; the card's button is a quiet Open in Restock
    // The quiet button's hover gives each store's reason, out first (owner, Dec 9).
    expect(v.why).toBe(
      'Gaisano-Davao 2: out. Order 4, brings its shelf to 4, about a month at its recent pace.\nDS Sta Rosa 2: order 8, brings its shelf to 10, about a month at its recent pace.',
    );
  });

  it('every store covered is quiet', () => {
    const ok = view({...all, storeRows: [row({code: '1', name: 'CUBAO'})], stores: [{code: '1', name: 'CUBAO'}], totals: {...all.totals, needing: 0, out: 0, reorder: 0, suggestedOrder: 0, storesCounted: 1, onHand: 19}});
    const v = allStoresVerdict(ok);
    expect(v.tone).toBe('none');
    expect(v.heading).toBe('Every store that counted it has enough');
    expect(v.order).toBe(0);
  });

  it('more than three stores fold into "N more"', () => {
    const many = Array.from({length: 5}, (_, i) => row({code: String(i + 1), name: null, status: 'out', onHand: 0}));
    const v = allStoresVerdict(view({...all, storeRows: many, stores: many.map((r) => ({code: r.code, name: null}))}));
    expect(v.heading).toBe('Store 1 is out, Store 2 is out, Store 3 is out, and 2 more');
  });
});

describe('helpers', () => {
  it('ages, cover and joins in plain words', () => {
    expect(ageWords('2026-10-15', '2026-12-09')).toBe('7 weeks ago');
    expect(ageWords('2026-12-09', '2026-12-09')).toBe('today');
    expect(ageWords('2026-12-04', '2026-12-09')).toBe('5 days ago');
    expect(coverWords(30)).toBe('about a month');
    expect(coverWords(14)).toBe('about 2 weeks');
    expect(coverWords(8)).toBe('about 8 days');
    expect(joinAnd(['A'])).toBe('A');
    expect(joinAnd(['A', 'B'])).toBe('A and B');
    expect(joinAnd(['A is out', 'B needs 8'], true)).toBe('A is out, and B needs 8');
    expect(joinAnd(['A', 'B', 'C'])).toBe('A, B, and C');
  });

  it('the subtitle drops the part of the line the name already says', () => {
    expect(lineWords('Trulashes - Glamour Lashes', 'Glamour Lashes 84469')).toBe('Trulashes');
    expect(lineWords('Trulashes', 'Glamour Lashes 84469')).toBe('Trulashes');
    expect(lineWords(null, 'X')).toBeNull();
  });

  it('the axis stops at the next round number over the data', () => {
    expect(niceAxis(10)).toEqual({top: 12, step: 4});
    expect(niceAxis(19)).toEqual({top: 20, step: 10});
    expect(niceAxis(5)).toEqual({top: 6, step: 2});
    expect(niceAxis(0).top).toBeGreaterThan(0);
  });
});

describe('all stores reasons (Dec 9)', () => {
  const r = (over: Partial<Row>): Row => ({code: '9', name: 'X', onHand: 0, soldLastMonth: 0, coverDays: 0, suggestedOrder: 0, status: 'out', deadStock: false, latestEnd: '2026-10-15', missingFromLatest: false, storeLatestEnd: '2026-10-15', cycleDays: 15, ...over});
  it('an out store with no order size says so', () => {
    const rows = [r({code: '854', name: 'GAISANO-DAVAO 2'})];
    const v = allStoresVerdict(view({store: null, single: null, stores: [{code: '854', name: 'GAISANO-DAVAO 2'}], storeRows: rows, totals: {onHand: 0, storesCounted: 1, needing: 1, out: 1, reorder: 0, suggestedOrder: 0, sources: {sales: 0, counts: 1}}}));
    expect(v.why).toBe('Gaisano-Davao 2: out, with no recent sales to size an order.');
    expect(v.order).toBe(0);
  });
});
