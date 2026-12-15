// The Zoomy product page's one-glance answer (owner, Dec 14: "design it as if users are in a hurry, and they can
// understand on first glance"). One state pill, one sentence that says what to do, and one short line of why,
// from the same forecast row Inventory's table uses, so the two never disagree. Pure, unit-tested.

import type {ForecastRow} from './pos-forecast-compute';

export type VerdictTone = 'crit' | 'warn' | 'good';

export interface ProductVerdict {
  tone: VerdictTone;
  /** Tint the card: only when there is a job (out, or running low with an order to place). */
  act: boolean;
  pill: string; // "Out of stock", "Running low", "Not selling", "Healthy"
  heading: string; // the takeaway, one sentence
  body: string; // one short line of why
  /** The next job, the card's one main button: move Office stock to an event, or add stock. */
  action: 'move' | 'add' | null;
}

const days = (n: number) => {
  const r = Math.round(n * 10) / 10;
  return `${r.toLocaleString('en-US')} selling ${r === 1 ? 'day' : 'days'}`;
};
const pcs = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'piece' : 'pieces'}`;

// `stock` is the whole on-hand; status and the forecast count only stock at events (D11, as on Inventory), so
// `office` and `runningEvents` let the sentence say "none at events, 30 in the Office" instead of a bare "Out".
export function productVerdict(input: {
  stock: number;
  office?: number;
  runningEvents?: number;
  forecast: Pick<ForecastRow, 'status' | 'coverEventDays' | 'runsOutLabel' | 'reorderQty' | 'reorderByLabel'> | null;
  soldLastMonth: number;
  soldThreeMonths: number;
}): ProductVerdict {
  const {stock, forecast: f, soldLastMonth, soldThreeMonths} = input;
  const office = Math.max(0, input.office ?? 0);
  const canMove = office > 0 && (input.runningEvents ?? 0) > 0;
  const order = f?.reorderQty ?? null;
  const by = f?.reorderByLabel ? (f.reorderByLabel === 'Order now' ? 'now' : `by ${f.reorderByLabel}`) : null;

  if (f?.status === 'out' && office > 0) {
    return {
      tone: 'crit', act: true, pill: 'Out at events',
      heading: `None at events. ${pcs(office)} ${office === 1 ? 'is' : 'are'} in the Office.`,
      body: canMove
        ? `Move some to an event${order ? `, or order ${pcs(order)}` : ''}.`
        : `Move some when an event starts${order ? `, or order ${pcs(order)}` : ''}.`,
      action: canMove ? 'move' : null,
    };
  }
  if (stock <= 0 || f?.status === 'out') {
    return {
      tone: 'crit', act: true, pill: 'Out of stock', action: 'add',
      heading: order ? `Out of stock. Order ${pcs(order)}.` : 'Out of stock.',
      body: soldThreeMonths > 0 ? `${pcs(soldThreeMonths)} sold in the last 3 months.` : 'Nothing sold in the last 3 months either.',
    };
  }
  if (soldThreeMonths === 0) {
    return {
      tone: 'warn', act: false, pill: 'Not selling', action: null,
      heading: 'No sales in 3 months. Nothing to order.',
      body: `${pcs(stock)} on hand.`,
    };
  }
  if (f?.status === 'low') {
    const lasts = f.coverEventDays != null ? `Lasts about ${days(f.coverEventDays)}` : 'Running low';
    return {
      tone: 'warn', act: order != null, pill: 'Running low', action: canMove ? 'move' : order ? 'add' : null,
      heading: order ? `${lasts}. Order ${pcs(order)}${by ? ` ${by}` : ''}.` : `${lasts}.`,
      body: `Runs out ${f.runsOutLabel}.${office > 0 ? ` ${pcs(office)} more in the Office.` : ` ${pcs(soldLastMonth)} sold last month.`}`,
    };
  }
  return {
    tone: 'good', act: false, pill: 'Healthy', action: null,
    heading: f?.coverEventDays != null ? `Enough for about ${days(f.coverEventDays)}. Nothing to order.` : 'Enough stock. Nothing to order.',
    body: `${pcs(soldLastMonth)} sold last month.`,
  };
}
