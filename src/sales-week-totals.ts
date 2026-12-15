// Sales week view (SALES-WEEK-01 W3): the client-safe half of src/sales-week.ts. Types and the totals the KPI tiles show, with no
// heavy imports beyond what the page already ships (the builder in sales-week.ts pulls the plan sheet for event costs). Pure.
import {orderValue, revenueFor} from './period-rollup';
import type {OfflineEventCosts} from './offline-event-costs';
import type {LazadaFees} from './custom-range';

export const WEEK_CHANNELS = ['shopee', 'lazada', 'website', 'offline'] as const;
export type WeekChannel = (typeof WEEK_CHANNELS)[number];

/** One channel for one week. `revenue` is the channel's own net sales; Offline's Net in the chart and tiles also takes out `eventCosts`. */
export interface ChannelWeek {
  revenue: number | null;
  /** Before discounts and vouchers; null when it cannot be worked out for the week. */
  gross?: number | null;
  orders: number | null;
  aov: number | null;
  units: number | null;
  adSpend: number | null;
  roas: number | null;
  /** BHR-15: Offline only, the event costs of the week that its Net takes out. */
  eventCosts?: OfflineEventCosts | null;
  /** Lazada (read live) and Shopee (My Orders days): the fee steps from gross to Net (payout); null/absent = no fee data. */
  fees?: LazadaFees | null;
  /** Lazada and Shopee: order price − Zoomy vouchers; null/absent = no voucher split. */
  scRevenue?: number | null;
  /** Shopee only: how many of the period's days have Gross/Net from My Orders files (absent = none). */
  orderFiles?: {days: number; of: number};
}

/** One archived week: its window and every channel built the same way (src/sales-week.ts weekMetrics). */
export interface WeekMetrics {
  from: string;
  to: string;
  /** "Nov 30 to Dec 6, 2026". */
  label: string;
  channels: Record<WeekChannel, ChannelWeek | null>;
}

/** A slot of the 5-week trend: the expected week, and its metrics or null when that week is not in the archive. */
export interface WeekSlot {
  from: string;
  to: string;
  label: string;
  metrics: WeekMetrics | null;
  /** The range view's last bar when the dates or today cut the week short (drawn hatched). */
  partial?: boolean;
}

/** The tiles' figures for the selected channels. Null when none of them has a figure that week. */
export interface WeekTotals {
  /** Σ channel Net, the same Net the Compare channels chart shows (Offline after event costs). */
  net: number | null;
  /** Σ channel gross; null when a channel with sales has no gross (then `grossMissing` names it). */
  gross: number | null;
  grossMissing: WeekChannel[];
  orders: number | null;
  /** Σ order value (each channel's gross, else its revenue; owner 2026-12-10) ÷ Σ orders: what a customer paid per order. */
  aov: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function weekTotals(m: WeekMetrics | null, channels: readonly WeekChannel[]): WeekTotals {
  const empty: WeekTotals = {net: null, gross: null, grossMissing: [], orders: null, aov: null};
  if (!m) return empty;
  const have = channels.map((c) => [c, m.channels[c]] as const).filter((x): x is readonly [WeekChannel, ChannelWeek] => x[1] != null && x[1].revenue != null);
  if (!have.length) return empty;
  let net = 0;
  let gross = 0;
  let sales = 0;
  let orders = 0;
  let ordersKnown = false;
  const grossMissing: WeekChannel[] = [];
  for (const [c, x] of have) {
    net += revenueFor(x, 'net') ?? 0;
    if (x.gross == null) grossMissing.push(c);
    else gross += x.gross;
    if (x.orders != null) {
      ordersKnown = true;
      orders += x.orders;
      sales += orderValue(c, x) ?? 0;
    }
  }
  return {
    net: round2(net),
    gross: grossMissing.length ? null : round2(gross),
    grossMissing,
    orders: ordersKnown ? orders : null,
    aov: ordersKnown && orders > 0 ? round2(sales / orders) : null,
  };
}

/** Change from `prior` to `cur` in percent; null when either is missing or the base is 0. */
export function pctChange(cur: number | null, prior: number | null): number | null {
  if (cur == null || prior == null || prior === 0) return null;
  return ((cur - prior) / Math.abs(prior)) * 100;
}
