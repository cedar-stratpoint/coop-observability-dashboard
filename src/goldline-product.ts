// Goldline product page: one item's sales and stock, month by month (pure, unit-tested).
//
// Input is the item's committed counts per store (the semi-monthly form) and — once the
// item's POS SKU is linked in products — its sales-report units. Output feeds the
// shared StockSalesChart (3 real + 3 forecast months) plus the page's numbers.
//
// Rules (also stated on the page):
// • Sold per month: from the sales report when the item is linked AND that store has
//   sales rows for it; otherwise estimated from consecutive counts:
//       last on hand + this count's delivery − this on hand
//   attributed to the month the later count ends in. A negative figure (count rose with
//   no delivery) is skipped, never counted as zero sales.
// • Stock at month end = on hand at the last count ending in that month, carried
//   forward from an earlier count when a month had none.
// • Status, cover, stock-out date and suggested order come from storeMovement — the
//   same engine as the Stock forecast and Action Feed, so all pages agree.
// • Forecast months: the item's recent pace (storeMovement velocity → per day → per
//   month), shaped by the same months last year once a year of history exists.
// • All stores: each month adds up every store's figures; stock is the sum of each
//   store's carried-forward on hand; the suggested order is each store's own order
//   added up (an overstocked store can't hide one that's out).
//
// Dec 14 (owner: the product page said "Needs 2 counts, no forecast" while Restock said "Send 26"
// for the same store): when Restock's lines for today's run are passed in (`RestockInput`), the
// forward numbers come from Restock only (one source): the chart's forecast months are Restock's
// run months, each selling what the same month sold last year; the shelf runs down from Restock's
// on hand; Send, holds and "runs out" are Restock's. The chart is anchored on today, not the
// last count: the latest 3 Watsons months, then the months whose sales aren't in yet, then the run.

import {onHandOf, type InventoryRowIn} from './goldline-inventory';
import {storeMovement, type ItemMovement} from './goldline-movement';
import {manilaDate} from './goldline-supply';
import type {ForecastWindow, HoldReason} from './goldline-forecast';
import type {Decision} from './goldline-restock';
import {itemProjection, itemTotals, sendOf, type ItemStoreLine} from './goldline-restock-item';
import type {ChartMonth} from './pos-product-detail';

export type ItemCount = InventoryRowIn & {period_start: string; period_end: string};
export type SalesRow = {period_start: string; period_end: string; units: number};
export type SoldSource = 'sales' | 'counts';

export type StoreInput = {
  storeCode: string;
  storeName: string | null;
  counts: ItemCount[]; // this item, this store (any order)
  sales: SalesRow[] | null; // null = item not linked to a POS SKU
  storeLatestEnd?: string | null; // the store's latest count of ANY item (to spot an item missing from it)
};

export type CountLine = {
  label: string; // 'Oct A'
  periodEnd: string;
  stockroom: number | null;
  drawer: number | null;
  sellingArea: number | null;
  delivery: number | null;
  onHand: number | null;
};

export type StoreProduct = {
  storeCode: string;
  storeName: string | null;
  source: SoldSource;
  movement: ItemMovement | null; // null when the store's counts don't include the item
  cycleDays: number | null;
  latestEnd: string | null; // this item's latest count's period end
  missingFromLatest: boolean; // the store counted since, but this item wasn't on it
  soldByMonth: Map<string, number>; // YYYY-MM → units (from `source`)
  stockByMonth: Map<string, number>; // on hand at the month's last count (not carried)
  deliveryByMonth: Map<string, {qty: number; latest: string}>;
  countLines: CountLine[]; // newest first
  registerCheck: boolean | null; // last 3 months: counts matched the register? null = can't tell
  linked: boolean; // the item has a Watsons SKU
  countedByMonth: Map<string, number>; // "Inventory says": worked out from the counts
  watsonsByMonth: Map<string, number>; // "Watsons says": whole-month sales rows that exist
  cycles: CountCycle[]; // the stretches between counts, for the hover math
};

/** Where a month's "sold" (chart bar, Sold last month) came from. */
export type MonthSource = 'sales' | 'counts' | 'mixed';
/** What Watsons says for a month: a sale count, none in a file that's in, file not in yet, or no SKU. */
export type WatsonsState = 'recorded' | 'none' | 'not_loaded' | 'not_linked';

/** One store's line in the all-stores hover: the biggest gaps first. */
export type StoreGap = {code: string; name: string | null; counted: number | null; watsons: number | null; math: CycleMath[]};

export type SoldRow = {
  month: string;
  label: string;
  sold: number | null; // what the chart and Sold last month use (Watsons where it has a row, else counts)
  partial: boolean;
  source: MonthSource | null;
  counted: number | null; // Inventory says
  watsons: number | null; // Watsons says (null when not linked or the month's file isn't in)
  watsonsState: WatsonsState;
  differ: boolean; // both known and not equal (any difference)
  deliveryLag: boolean;
  math: CycleMath[]; // one store: the stretches behind `counted`
  gaps: {top: StoreGap[]; more: number} | null; // all stores: biggest gaps first
};

export type ProductPage = {
  chart: ChartMonth[];
  currentMonth: string | null; // the latest real month (YYYY-MM)
  hasLastYear: boolean;
  runsOutMonthLabel: string | null; // first forecast month the projection hits 0
  lastCountedWeeksAgo: number | null;
  soldTable: SoldRow[]; // newest first
  lastSoldMonth: string | null; // the month "Sold in …" shows (YYYY-MM)
};

/** Restock's lines for this product in today's run (getRestockItem with no store), passed in by the route. */
export type RestockInput = {runDate: string; window: ForecastWindow; saved: boolean; lines: ItemStoreLine[]};

/** One store's Restock line, as the product page shows it (plain data). */
export type ProductRestockLine = {
  code: string;
  state: 'send' | 'covered' | 'held';
  send: number | null; // what Restock sends: the decided qty once decided, else the suggestion
  decision: Decision | null;
  holds: HoldReason[];
  lyUnits: Array<number | null>; // the run's months, a year back
  need: number | null; // last year's run months added up
  safety: number | null;
  onHand: number | null;
  onHandPeriodEnd: string | null;
  onTheWay: number;
};

/** Restock's answer for the stores in view: the page's forward numbers come only from here. */
export type ProductRestock = {
  runDate: string;
  months: string[]; // the run's months (YYYY-MM)
  lastYear: string[]; // the same months a year back
  saved: boolean; // the half month's run is saved (else a live preview)
  line: ProductRestockLine | null; // one store: its line (null when Restock has none for it)
  lines: ProductRestockLine[]; // every store in view
  runsOut: string | null; // first run month the shelf hits 0 if nothing is sent (YYYY-MM)
};

/** The chart's forecast half, from Restock: per run month, what last year sold and the shelf with no send. */
type RestockPlan = {months: string[]; lastYear: string[]; bars: Array<number | null>; stockWithout: Array<number | null>; runsOutIdx: number};

const toLine = (l: ItemStoreLine): ProductRestockLine => ({
  code: l.storeCode,
  state: l.state,
  send: sendOf(l),
  decision: l.decision,
  holds: l.holds,
  lyUnits: l.lyUnits,
  need: l.need,
  safety: l.safety,
  onHand: l.onHand,
  onHandPeriodEnd: l.onHandPeriodEnd,
  onTheWay: l.onTheWay,
});

/** Restock's plan for one store's line, or every line in `lines` added up (all stores). */
export function restockPlan(input: RestockInput, lines: ItemStoreLine[], one: boolean): RestockPlan {
  const {window} = input;
  const n = window.months.length;
  // Bars: what every store shown sold in that month last year (held lines too, as on Restock's page).
  const bars = Array.from({length: n}, (_, i) => sumOrNull(lines.map((l) => l.lyUnits[i] ?? null)));
  let have: number | null;
  let lastYearUnits: Array<number | null>;
  let send: number | null;
  if (one) {
    const l = lines[0];
    have = !l || l.state === 'held' ? null : Math.max(0, l.onHand ?? 0) + l.onTheWay;
    lastYearUnits = l ? l.lyUnits : bars.map(() => null);
    send = l ? sendOf(l) : null;
  } else {
    const t = itemTotals(lines, n);
    have = t.ready ? t.onHand + t.onTheWay : null;
    lastYearUnits = t.lyUnits;
    send = t.ready ? t.send : null;
  }
  const proj = itemProjection({window, lastYearUnits, have, send});
  const stockWithout = proj.map((p) => p.stockWithout);
  const runsOutIdx = have != null && have > 0 ? stockWithout.findIndex((s) => s === 0) : -1;
  return {months: window.months, lastYear: window.lastYear, bars, stockWithout, runsOutIdx};
}

const DAY = 86_400_000;
const monthOf = (iso: string) => iso.slice(0, 7);
export function addMonths(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
const daysInMonth = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
export const monthShort = (key: string) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'});
const monthLong = (key: string) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});

/** 'Oct A' (first half of the month) / 'Oct B' (second half), from the period end. */
export function countLabel(periodEnd: string): string {
  const day = Number(periodEnd.slice(8, 10));
  return `${monthShort(monthOf(periodEnd))} ${day <= 16 ? 'A' : 'B'}`;
}

/**
 * Units sold per month, estimated from one item's counts at one store (sorted by period
 * end): last on hand + delivered − this on hand, spread over the days between counts
 * by month (a missed count doesn't pile two cycles into one month). A count with no
 * on-hand figure is skipped, but its delivery carries to the next count; a cycle where
 * the count rose with no delivery is skipped, never read as zero sales.
 */
export function countedSoldByMonth(counts: ItemCount[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const cy of countCycles(counts)) if (!cy.skipped) spreadByMonth(out, cy.from.end, cy.to.end, cy.change);
  roundMonths(out);
  return out;
}

/** One stretch between two counts with an on-hand figure: the math behind "sold". */
export type CountCycle = {
  from: {label: string; end: string; onHand: number};
  to: {label: string; end: string; onHand: number};
  delivered: number; // this count's delivery plus any carried from a count with no on hand
  change: number; // from + delivered − to (pieces gone; negative = the count rose)
  skipped: boolean; // change < 0: left out, never read as zero sales
  months: Array<{month: string; units: number}>; // the change spread by days (unrounded)
};

/** The stretches between consecutive counts (sorted by period end), each with its math.
 *  Same rules as countedSoldByMonth, which adds up the ones not skipped. */
export function countCycles(counts: ItemCount[]): CountCycle[] {
  const sorted = [...counts].sort((a, b) => a.period_end.localeCompare(b.period_end));
  const out: CountCycle[] = [];
  let prev: {onHand: number; end: string} | null = null;
  let carried = 0;
  for (const c of sorted) {
    const oh = onHandOf(c).onHand;
    if (oh == null) {
      carried += c.delivery ?? 0;
      continue;
    }
    if (prev) {
      const delivered = carried + (c.delivery ?? 0);
      const change = prev.onHand + delivered - oh;
      const shares = new Map<string, number>();
      if (change >= 0) spreadByMonth(shares, prev.end, c.period_end, change);
      out.push({
        from: {label: countLabel(prev.end), end: prev.end, onHand: prev.onHand},
        to: {label: countLabel(c.period_end), end: c.period_end, onHand: oh},
        delivered,
        change,
        skipped: change < 0,
        months: change >= 0 ? [...shares.entries()].map(([month, units]) => ({month, units})) : [{month: monthOf(c.period_end), units: 0}],
      });
    }
    carried = 0;
    prev = {onHand: oh, end: c.period_end};
  }
  return out;
}

/** A stretch that counted pieces as gone right after a delivery, then the very next count
 *  rose with nothing delivered: the delivery was likely not on the shelf yet when counted
 *  (Malibu at 473, Sep 2026: 5 delivered, on hand stayed 5, then back to 10 on Oct 15). */
export const deliveryLagAfter = (cycles: CountCycle[], i: number): CountCycle | null => {
  const cy = cycles[i];
  const next = cycles[i + 1];
  return cy && next && !cy.skipped && cy.delivered > 0 && cy.change > 0 && next.skipped && next.delivered === 0 ? next : null;
};

/** One readable line set per stretch, for the hover math (shared by the product page and
 *  Reconcile). `month` picks the share that falls in that month when a stretch spans two. */
export type CycleMath = {
  fromDay: string; // 'Sep 15'
  fromOnHand: number;
  toDay: string;
  toOnHand: number;
  delivered: number;
  change: number;
  skipped: boolean;
  share: {units: number; month: string; split: boolean} | null; // whole units in `month`
  lag: {day: string; onHand: number} | null; // the next count rose with nothing delivered
};

/** The stretches behind one month's "Inventory says", plus a skipped one in that month. */
export function monthCycleMath(cycles: CountCycle[], month: string): CycleMath[] {
  const out: CycleMath[] = [];
  cycles.forEach((cy, i) => {
    const inMonth = cy.months.find((m) => m.month === month);
    if (!inMonth) return;
    const lag = deliveryLagAfter(cycles, i);
    out.push({
      fromDay: dayLabel(cy.from.end),
      fromOnHand: cy.from.onHand,
      toDay: dayLabel(cy.to.end),
      toOnHand: cy.to.onHand,
      delivered: cy.delivered,
      change: cy.change,
      skipped: cy.skipped,
      share: cy.skipped ? null : {units: Math.round(inMonth.units), month: monthShort(month), split: cy.months.length > 1},
      lag: lag ? {day: dayLabel(lag.to.end), onHand: lag.to.onHand} : null,
    });
  });
  return out;
}

/** True when some stretch in the month likely counted a delivery that wasn't shelved yet. */
export const monthHasDeliveryLag = (cycles: CountCycle[], month: string) =>
  cycles.some((cy, i) => cy.months.some((m) => m.month === month) && deliveryLagAfter(cycles, i) != null);

/** Add `units` sold between two count dates (exclusive → inclusive) to months, by days. */
function spreadByMonth(into: Map<string, number>, fromEnd: string, toEnd: string, units: number) {
  const days = Math.round((Date.parse(`${toEnd}T00:00:00Z`) - Date.parse(`${fromEnd}T00:00:00Z`)) / DAY);
  if (days <= 0) {
    const m = monthOf(toEnd);
    into.set(m, (into.get(m) ?? 0) + units);
    return;
  }
  const perDay = units / days;
  let cursor = Date.parse(`${fromEnd}T00:00:00Z`) + DAY;
  const end = Date.parse(`${toEnd}T00:00:00Z`);
  while (cursor <= end) {
    const m = new Date(cursor).toISOString().slice(0, 7);
    const [y, mo] = m.split('-').map(Number);
    const monthEnd = Date.UTC(y, mo, 0);
    const until = Math.min(end, monthEnd);
    const n = Math.round((until - cursor) / DAY) + 1;
    into.set(m, (into.get(m) ?? 0) + perDay * n);
    cursor = until + DAY;
  }
}
/** Whole units per month, keeping the total (largest remainders get the leftovers). */
function roundMonths(m: Map<string, number>) {
  const entries = [...m.entries()];
  const total = Math.round(entries.reduce((a, [, v]) => a + v, 0));
  const floored = entries.map(([k, v]) => [k, Math.floor(v + 1e-9), v - Math.floor(v + 1e-9)] as const);
  let left = total - floored.reduce((a, [, f]) => a + f, 0);
  const order = [...floored].sort((a, b) => b[2] - a[2]);
  const bump = new Set<string>();
  for (const [k] of order) {
    if (left <= 0) break;
    bump.add(k);
    left--;
  }
  for (const [k, f] of floored) m.set(k, f + (bump.has(k) ? 1 : 0));
}

/** Counted sold vs register sold agree: within ±2 units or 10%. */
export const registerMatches = (counted: number, register: number) => Math.abs(counted - register) <= Math.max(2, Math.round(register * 0.1));

export function buildStoreProduct(input: StoreInput, itemCode: string): StoreProduct {
  const counts = [...input.counts].sort((a, b) => a.period_end.localeCompare(b.period_end));
  const mv = counts.length
    ? storeMovement(counts.map((c) => ({period_start: c.period_start, period_end: c.period_end, rows: [{...c, item_code: itemCode}]})))
    : null;
  const itemLatest = counts.length ? counts[counts.length - 1].period_end : null;
  // The store counted after this item's last row, without it: what we know is stale, so
  // say "not counted" (as the Stock forecast does) instead of showing old figures.
  const missingFromLatest = Boolean(itemLatest && input.storeLatestEnd && input.storeLatestEnd > itemLatest);
  const found = mv?.items.find((i) => i.item_code === itemCode) ?? null;
  const movement: ItemMovement | null =
    found && missingFromLatest
      ? {...found, onHand: null, coverDays: null, stockOutDate: null, suggestedOrder: 0, status: 'not_counted', deadStock: false, anomaly: null}
      : found;

  const countedSold = countedSoldByMonth(counts);

  const salesSold = new Map<string, number>();
  for (const s of input.sales ?? []) {
    const m = monthOf(s.period_end);
    salesSold.set(m, (salesSold.get(m) ?? 0) + (Number(s.units) || 0));
  }
  const source: SoldSource = input.sales && input.sales.length ? 'sales' : 'counts';
  // Sales report where it has the month; the counts fill any month it doesn't.
  const sold = source === 'sales' ? new Map([...countedSold, ...salesSold]) : countedSold;

  const stockByMonth = new Map<string, number>();
  const deliveryByMonth = new Map<string, {qty: number; latest: string}>();
  for (const c of counts) {
    const m = monthOf(c.period_end);
    const oh = onHandOf(c).onHand;
    if (oh != null) stockByMonth.set(m, oh); // sorted → the month's last count wins
    if ((c.delivery ?? 0) > 0) {
      const d = deliveryByMonth.get(m) ?? {qty: 0, latest: c.period_end};
      d.qty += c.delivery as number;
      if (c.period_end > d.latest) d.latest = c.period_end;
      deliveryByMonth.set(m, d);
    }
  }

  // Register check: compare the last 3 months both sources cover.
  let registerCheck: boolean | null = null;
  if (source === 'sales' && counts.length) {
    const cur = monthOf(counts[counts.length - 1].period_end);
    const months = [addMonths(cur, -2), addMonths(cur, -1), cur].filter((m) => countedSold.has(m) && salesSold.has(m));
    if (months.length) registerCheck = months.every((m) => registerMatches(countedSold.get(m)!, salesSold.get(m)!));
  }

  return {
    storeCode: input.storeCode,
    storeName: input.storeName,
    source,
    movement,
    cycleDays: mv?.cycleDays ?? null,
    latestEnd: itemLatest,
    missingFromLatest,
    soldByMonth: sold,
    stockByMonth,
    deliveryByMonth,
    countLines: [...counts].reverse().map((c) => ({
      label: countLabel(c.period_end),
      periodEnd: c.period_end,
      stockroom: c.stockroom,
      drawer: c.drawer,
      sellingArea: c.selling_area,
      delivery: c.delivery,
      onHand: onHandOf(c).onHand,
    })),
    registerCheck,
    linked: input.sales !== null,
    countedByMonth: countedSold,
    watsonsByMonth: salesSold,
    cycles: countCycles(counts),
  };
}

/** What Watsons says for one store and month. `loaded` = months whose whole Watsons file is in. */
function watsonsFor(s: StoreProduct, m: string, loaded: Set<string> | null): {state: WatsonsState; units: number | null} {
  if (!s.linked) return {state: 'not_linked', units: null};
  const units = s.watsonsByMonth.get(m);
  if (units != null) return {state: units > 0 ? 'recorded' : 'none', units};
  // No row: a file that's in means Watsons sold none here. With no month index, assume not in.
  if (loaded?.has(m)) return {state: 'none', units: 0};
  return {state: 'not_loaded', units: null};
}

const GAPS_SHOWN = 5;

/** One "How many sold" row: both sides, where the chart's figure came from, and the math. */
function soldRow(stores: StoreProduct[], m: string, sold: number | null, partial: boolean, label: string, loaded: Set<string> | null): SoldRow {
  const per = stores.map((s) => {
    const w = watsonsFor(s, m, loaded);
    const counted = s.countedByMonth.has(m) ? (s.countedByMonth.get(m) as number) : null;
    const src: SoldSource | null = s.watsonsByMonth.has(m) ? 'sales' : counted != null ? 'counts' : null;
    return {s, w, counted, src};
  });
  const srcs = new Set(per.map((p) => p.src).filter((x): x is SoldSource => x != null));
  const source: MonthSource | null = srcs.size === 0 ? null : srcs.size === 2 ? 'mixed' : [...srcs][0];
  const counted = sumOrNull(per.map((p) => p.counted));
  const states = new Set(per.map((p) => p.w.state));
  // All stores share the SKU and the month index, so the states only differ by row presence.
  const watsonsState: WatsonsState = states.has('not_linked')
    ? 'not_linked'
    : states.has('not_loaded') && !states.has('recorded') && !states.has('none')
      ? 'not_loaded'
      : states.has('recorded')
        ? 'recorded'
        : states.has('none')
          ? 'none'
          : 'not_loaded';
  const watsons = watsonsState === 'not_linked' || watsonsState === 'not_loaded' ? null : per.reduce((a, p) => a + (p.w.units ?? 0), 0);
  const single = stores.length === 1;
  let gaps: SoldRow['gaps'] = null;
  if (!single) {
    const ranked = per
      .filter((p) => p.counted != null || (p.w.units ?? 0) > 0)
      .map((p) => ({p, gap: Math.abs((p.counted ?? 0) - (p.w.units ?? 0))}))
      .filter((x) => x.gap > 0)
      .sort((a, b) => b.gap - a.gap || a.p.s.storeCode.localeCompare(b.p.s.storeCode, undefined, {numeric: true}));
    gaps = {
      top: ranked.slice(0, GAPS_SHOWN).map(({p}) => ({code: p.s.storeCode, name: p.s.storeName, counted: p.counted, watsons: p.w.units, math: monthCycleMath(p.s.cycles, m)})),
      more: Math.max(0, ranked.length - GAPS_SHOWN),
    };
  }
  return {
    month: m,
    label,
    sold,
    partial,
    source,
    counted,
    watsons,
    watsonsState,
    differ: counted != null && watsons != null && counted !== watsons,
    deliveryLag: stores.some((s) => monthHasDeliveryLag(s.cycles, m)),
    math: single ? monthCycleMath(stores[0].cycles, m) : [],
    gaps,
  };
}

/** On hand at the end of `month`: the last count up to then (carried forward). */
function stockAt(s: StoreProduct, month: string): number | null {
  let best: string | null = null;
  for (const m of s.stockByMonth.keys()) if (m <= month && (best == null || m > best)) best = m;
  return best == null ? null : (s.stockByMonth.get(best) as number);
}

/** This store's forecast for each future month (null = no pace yet). */
function storeForecast(s: StoreProduct, future: string[]): Array<number | null> {
  const v = s.movement?.velocity;
  if (v == null || !s.cycleDays) return future.map(() => null);
  const perDay = v / s.cycleDays;
  const ly = future.map((m) => s.soldByMonth.get(addMonths(m, -12)) ?? 0);
  const pos = ly.filter((x) => x > 0);
  const lyAvg = pos.length ? pos.reduce((a, b) => a + b, 0) / pos.length : 0;
  return future.map((m, i) => {
    const pace = perDay * daysInMonth(m);
    return Math.max(0, Math.round(lyAvg > 0 ? pace * (ly[i] / lyAvg) : pace));
  });
}

const sumOrNull = (xs: Array<number | null>) => (xs.some((x) => x != null) ? xs.reduce<number>((a, b) => a + (b ?? 0), 0) : null);

/** The 6-month chart and page numbers for one store, or several added up. */
/** `loaded`: months whose whole Watsons file is in (YYYY-MM), so a missing row reads as 0. */
export function buildProductPage(stores: StoreProduct[], now: Date = new Date(), loaded: Set<string> | null = null, plan: RestockPlan | null = null): ProductPage {
  const latestEnd = stores.map((s) => s.latestEnd).filter((x): x is string => !!x).sort().pop() ?? null;
  if (!latestEnd) return {chart: [], currentMonth: null, hasLastYear: false, runsOutMonthLabel: null, lastCountedWeeksAgo: null, soldTable: [], lastSoldMonth: null};
  const today = monthOf(manilaDate(now));
  const latestLoaded = loaded ? ([...loaded].filter((m) => m <= today).sort().pop() ?? null) : null;
  if (plan && plan.months.length && latestLoaded) return restockAnchoredPage(stores, now, loaded as Set<string>, plan, latestEnd, latestLoaded);
  const cur = monthOf(latestEnd);
  const real = [addMonths(cur, -2), addMonths(cur, -1), cur];
  const future = [1, 2, 3].map((k) => addMonths(cur, k));

  const soldIn = (m: string) => sumOrNull(stores.map((s) => (s.soldByMonth.has(m) ? (s.soldByMonth.get(m) as number) : null)));
  const lyIn = (m: string) => {
    const v = soldIn(addMonths(m, -12));
    return v != null && v > 0 ? v : null;
  };
  const deliveryIn = (m: string) => {
    const ds = stores.map((s) => s.deliveryByMonth.get(m)).filter((d): d is {qty: number; latest: string} => !!d);
    if (!ds.length) return null;
    return {qty: ds.reduce((a, d) => a + d.qty, 0), dateLabel: dayLabel(ds.map((d) => d.latest).sort().pop() as string)};
  };

  // The latest month is still open when its last count is the first-half (A) count.
  const partial = (m: string) => m === cur && Number(latestEnd.slice(8, 10)) <= 16;
  const rows = new Map(real.map((m) => [m, soldRow(stores, m, soldIn(m), partial(m), monthLong(m), loaded)]));

  const chart: ChartMonth[] = real.map((m, i) => ({
    key: m,
    label: monthShort(m).toUpperCase(),
    isForecast: false,
    isCurrent: i === real.length - 1,
    sold: soldIn(m),
    soldSource: rows.get(m)?.source ?? undefined,
    soldForecast: null,
    soldLastYear: lyIn(m),
    stockEnd: sumOrNull(stores.map((s) => stockAt(s, m))),
    stockForecast: null,
    delivery: deliveryIn(m),
    runsOut: false,
  }));
  const lastReal = chart[chart.length - 1];
  lastReal.stockForecast = lastReal.stockEnd; // seeds the dotted line

  // Per-store projections from each store's current on hand, then added up.
  // Each store runs down from its own last count: first the rest of the current month
  // (a count on the 15th still has half a month of selling ahead), then the forecast.
  const curEnd = Date.UTC(Number(cur.slice(0, 4)), Number(cur.slice(5, 7)), 0);
  const perStore = stores.map((s) => {
    const fc = storeForecast(s, future);
    let stock = s.movement?.onHand ?? null;
    const v = s.movement?.velocity;
    if (stock != null && v != null && s.cycleDays && s.latestEnd) {
      const rest = Math.max(0, Math.round((curEnd - Date.parse(`${s.latestEnd}T00:00:00Z`)) / DAY));
      stock = Math.max(0, Math.round(stock - (v / s.cycleDays) * rest));
    }
    const monthEnd = stock;
    const proj = fc.map((f) => {
      if (stock == null || f == null) return stock;
      stock = Math.max(0, stock - f);
      return stock;
    });
    return {fc, proj, monthEnd};
  });
  let runsOutMonthLabel: string | null = null;
  let before = lastReal.stockEnd;
  // Runs out before the current month is over.
  const curMonthEnd = sumOrNull(perStore.map((p) => p.monthEnd));
  if (before != null && before > 0 && curMonthEnd === 0) {
    lastReal.runsOut = true;
    runsOutMonthLabel = monthShort(cur);
  }
  future.forEach((m, k) => {
    const soldForecast = sumOrNull(perStore.map((p) => p.fc[k]));
    const stockForecast = soldForecast == null ? null : sumOrNull(perStore.map((p) => p.proj[k]));
    const runsOut = !runsOutMonthLabel && before != null && before > 0 && stockForecast === 0;
    if (runsOut) runsOutMonthLabel = monthShort(m);
    if (stockForecast != null) before = stockForecast;
    chart.push({
      key: m,
      label: monthShort(m).toUpperCase(),
      isForecast: true,
      isCurrent: false,
      sold: null,
      soldForecast,
      soldLastYear: lyIn(m),
      stockEnd: null,
      stockForecast,
      delivery: null,
      runsOut,
    });
  });

  return {
    chart,
    currentMonth: cur,
    hasLastYear: chart.some((c) => (c.soldLastYear ?? 0) > 0),
    runsOutMonthLabel,
    lastCountedWeeksAgo: Math.max(0, Math.floor((now.getTime() - Date.parse(`${latestEnd}T00:00:00Z`)) / (7 * DAY))),
    soldTable: [...real].reverse().map((m) => rows.get(m) as SoldRow),
    lastSoldMonth: real[1] ?? null,
  };
}

const MAX_GAP_MONTHS = 6;

/**
 * Today's view (Dec 14): the latest 3 months whose Watsons file is in (sold), then every month after
 * them up to the run (sales not in yet; counts still fill a month that has them, and the shelf shows
 * up to the latest count), then Restock's run months. The shelf runs down from Restock's on hand,
 * selling what each month sold last year; nothing is guessed for the months in between, as in Restock.
 */
function restockAnchoredPage(stores: StoreProduct[], now: Date, loaded: Set<string>, plan: RestockPlan, latestEnd: string, latestLoaded: string): ProductPage {
  const countMonth = monthOf(latestEnd);
  const real = [addMonths(latestLoaded, -2), addMonths(latestLoaded, -1), latestLoaded];
  const gap: string[] = [];
  for (let m = addMonths(latestLoaded, 1); m < plan.months[0] && gap.length < MAX_GAP_MONTHS; m = addMonths(m, 1)) gap.push(m);
  const past = [...real, ...gap];

  const soldIn = (m: string) => sumOrNull(stores.map((s) => (s.soldByMonth.has(m) ? (s.soldByMonth.get(m) as number) : null)));
  const lyIn = (m: string) => {
    const v = soldIn(addMonths(m, -12));
    return v != null && v > 0 ? v : null;
  };
  const deliveryIn = (m: string) => {
    const ds = stores.map((s) => s.deliveryByMonth.get(m)).filter((d): d is {qty: number; latest: string} => !!d);
    if (!ds.length) return null;
    return {qty: ds.reduce((a, d) => a + d.qty, 0), dateLabel: dayLabel(ds.map((d) => d.latest).sort().pop() as string)};
  };
  const partial = (m: string) => m === countMonth && Number(latestEnd.slice(8, 10)) <= 16;
  // "How many sold" keeps the months that have something to compare: the loaded ones, and any up to the last count.
  const tableMonths = past.filter((m) => m <= latestLoaded || m <= countMonth);
  const rows = new Map(tableMonths.map((m) => [m, soldRow(stores, m, soldIn(m), partial(m), monthLong(m), loaded)]));

  const chart: ChartMonth[] = past.map((m) => {
    const sold = soldIn(m);
    return {
      key: m,
      label: monthShort(m).toUpperCase(),
      isForecast: false,
      isCurrent: m === countMonth,
      sold,
      soldSource: rows.get(m)?.source ?? undefined,
      soldForecast: null,
      soldLastYear: lyIn(m),
      // The shelf is known up to the latest count; after it, Restock's run says what happens.
      stockEnd: m <= countMonth ? sumOrNull(stores.map((s) => stockAt(s, m))) : null,
      stockForecast: null,
      delivery: deliveryIn(m),
      runsOut: false,
      pending: m > latestLoaded && sold == null,
    };
  });
  plan.months.forEach((m, i) => {
    chart.push({
      key: m,
      label: monthShort(m).toUpperCase(),
      isForecast: true,
      isCurrent: false,
      sold: null,
      soldForecast: plan.bars[i] ?? null,
      soldLastYear: null, // the forecast is last year's month itself (named in its hover)
      stockEnd: null,
      stockForecast: plan.stockWithout[i] ?? null,
      delivery: null,
      runsOut: i === plan.runsOutIdx,
      lastYearKey: plan.lastYear[i],
    });
  });

  const lastSold = [...real].reverse().find((m) => soldIn(m) != null) ?? latestLoaded;
  return {
    chart,
    currentMonth: countMonth,
    hasLastYear: chart.some((c) => (c.soldLastYear ?? 0) > 0),
    runsOutMonthLabel: plan.runsOutIdx >= 0 ? monthShort(plan.months[plan.runsOutIdx]) : null,
    lastCountedWeeksAgo: Math.max(0, Math.floor((now.getTime() - Date.parse(`${latestEnd}T00:00:00Z`)) / (7 * DAY))),
    soldTable: [...tableMonths].reverse().map((m) => rows.get(m) as SoldRow),
    lastSoldMonth: lastSold,
  };
}

export type ProductTotals = {
  onHand: number | null;
  storesCounted: number; // stores with an on-hand figure
  needing: number; // stores out or to reorder
  out: number;
  reorder: number;
  suggestedOrder: number;
  sources: {sales: number; counts: number};
};

export function productTotals(stores: StoreProduct[]): ProductTotals {
  const counted = stores.filter((s) => s.movement?.onHand != null);
  const out = stores.filter((s) => s.movement?.status === 'out').length;
  const reorder = stores.filter((s) => s.movement?.status === 'reorder').length;
  return {
    onHand: counted.length ? counted.reduce((a, s) => a + (s.movement?.onHand as number), 0) : null,
    storesCounted: counted.length,
    needing: out + reorder,
    out,
    reorder,
    suggestedOrder: stores.reduce((a, s) => a + (s.movement?.suggestedOrder ?? 0), 0),
    sources: {sales: stores.filter((s) => s.source === 'sales').length, counts: stores.filter((s) => s.source === 'counts').length},
  };
}

export type ProductInfo = {
  itemCode: string;
  name: string; // variant / shade
  productLine: string | null;
  price: number | null;
  bestseller: boolean;
  skuLinked: boolean;
  skuCode?: string | null; // the Watsons SKU, for the hover
};

type Status = ItemMovement['status'];

/** Everything the product page renders — plain data (no Maps), safe to pass to the client. */
export type ProductViewData = {
  item: ProductInfo;
  stores: Array<{code: string; name: string | null}>;
  store: string | null; // null = all stores
  asOf: string; // today (YYYY-MM-DD): "likely out" when a store's stock-out date has passed
  chart: ChartMonth[];
  hasLastYear: boolean;
  lastCountedWeeksAgo: number | null;
  runsOutMonthLabel: string | null;
  soldTable: ProductPage['soldTable'];
  soldLastMonth: {month: string; label: string; sold: number | null; source: MonthSource | null} | null;
  totals: ProductTotals;
  restock?: ProductRestock | null; // Restock's answer for today's run (null: Restock couldn't be read)
  single: {
    storeName: string | null;
    status: Status;
    onHand: number | null;
    coverDays: number | null;
    stockOutDate: string | null;
    suggestedOrder: number;
    deadStock: boolean;
    latestEnd: string | null;
    missingFromLatest: boolean;
    cycleDays: number | null; // the store's count cycle (the order tops up 2 of them)
    source: SoldSource;
    registerCheck: boolean | null;
    countLines: CountLine[];
  } | null;
  storeRows: Array<{
    code: string;
    name: string | null;
    onHand: number | null;
    soldLastMonth: number | null;
    coverDays: number | null;
    suggestedOrder: number;
    status: Status;
    deadStock: boolean; // on hand, nothing sold in the last 2 cycles
    latestEnd: string | null;
    missingFromLatest: boolean; // the store counted since, without this item
    cycleDays: number | null; // the store's count cycle (its order tops up 2 of them)
    storeLatestEnd: string | null; // the store's latest count of any item
    restock?: ProductRestockLine | null; // the store's line in today's Restock run
  }>;
};

/**
 * The page for `requested` store (when it's one of the caller's), else the only store,
 * else all stores added up.
 */
/** `loadedMonths`: months (YYYY-MM) whose whole Watsons file is in. */
export function productView(
  item: ProductInfo,
  inputs: StoreInput[],
  requested: string | null | undefined,
  now: Date = new Date(),
  loadedMonths: string[] | null = null,
  restockIn: RestockInput | null = null,
): ProductViewData {
  const all = inputs.map((s) => buildStoreProduct(s, item.itemCode));
  const single = all.find((s) => s.storeCode === requested) ?? (all.length === 1 ? all[0] : null);
  const scoped = single ? [single] : all;
  // Restock's lines for the stores in view (the page's stores are the ones that counted it).
  const codes = new Set(scoped.map((s) => s.storeCode));
  const lineBy = new Map((restockIn?.lines ?? []).map((l) => [l.storeCode, l]));
  const scopedLines = (restockIn?.lines ?? []).filter((l) => codes.has(l.storeCode));
  const plan = restockIn ? restockPlan(restockIn, scopedLines, Boolean(single)) : null;
  const page = buildProductPage(scoped, now, loadedMonths ? new Set(loadedMonths) : null, plan);
  const totals = productTotals(scoped);
  const lastMonth = page.soldTable.find((r) => r.month === page.lastSoldMonth) ?? null;
  const restock: ProductRestock | null =
    restockIn && plan
      ? {
          runDate: restockIn.runDate,
          months: plan.months,
          lastYear: plan.lastYear,
          saved: restockIn.saved,
          line: single && lineBy.has(single.storeCode) ? toLine(lineBy.get(single.storeCode)!) : null,
          lines: scopedLines.map(toLine),
          runsOut: plan.runsOutIdx >= 0 ? plan.months[plan.runsOutIdx] : null,
        }
      : null;
  return {
    item,
    stores: all.map((s) => ({code: s.storeCode, name: s.storeName})),
    store: single?.storeCode ?? null,
    asOf: manilaDate(now), // today in Manila, not UTC (before 8 am the UTC date is yesterday)
    chart: page.chart,
    hasLastYear: page.hasLastYear,
    lastCountedWeeksAgo: page.lastCountedWeeksAgo,
    runsOutMonthLabel: page.runsOutMonthLabel,
    soldTable: page.soldTable,
    soldLastMonth: lastMonth ? {month: lastMonth.month, label: lastMonth.label, sold: lastMonth.sold, source: lastMonth.source} : null,
    totals,
    restock,
    single: single
      ? {
          storeName: single.storeName,
          status: single.movement?.status ?? 'not_counted',
          onHand: single.movement?.onHand ?? null,
          coverDays: single.movement?.coverDays ?? null,
          stockOutDate: single.movement?.stockOutDate ?? null,
          suggestedOrder: single.movement?.suggestedOrder ?? 0,
          deadStock: single.movement?.deadStock ?? false,
          latestEnd: single.latestEnd,
          missingFromLatest: single.missingFromLatest,
          cycleDays: single.cycleDays,
          source: single.source,
          registerCheck: single.registerCheck,
          countLines: single.countLines,
        }
      : null,
    storeRows: single
      ? []
      : all.map((s) => ({
          code: s.storeCode,
          name: s.storeName,
          onHand: s.movement?.onHand ?? null,
          soldLastMonth: lastMonth ? (s.soldByMonth.get(lastMonth.month) ?? null) : null,
          coverDays: s.movement?.coverDays ?? null,
          suggestedOrder: s.movement?.suggestedOrder ?? 0,
          status: s.movement?.status ?? 'not_counted',
          deadStock: s.movement?.deadStock ?? false,
          latestEnd: s.latestEnd,
          missingFromLatest: s.missingFromLatest,
          cycleDays: s.cycleDays,
          storeLatestEnd: inputs.find((i) => i.storeCode === s.storeCode)?.storeLatestEnd ?? null,
          restock: lineBy.has(s.storeCode) ? toLine(lineBy.get(s.storeCode)!) : null,
        })),
  };
}
