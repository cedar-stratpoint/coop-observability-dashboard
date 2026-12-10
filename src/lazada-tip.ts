// The two Lazada ⓘ in Compare channels (owner 2026-12-10), each on its own value. Pure and client-safe; the popovers are
// components/analyst/lazada-revenue-breakdown.tsx.
// - Gross: order price − Zoomy's vouchers & LazCoins = Gross (Lazada Seller Center's "Revenue").
// - Net:   Gross − sale fees − shipping Zoomy pays − programs = Net (the payout), with the orders whose fees are not posted yet.
import type {LazadaFees} from './custom-range';

const round2 = (n: number) => Math.round(n * 100) / 100;

export type LazadaGrossSteps = {price: number; vouchers: number; gross: number};

/** Order price, Zoomy's vouchers (≤ 0) and Gross; null when there is no voucher split for these dates (stored digests). */
export function lazadaGrossSteps(c: {gross: number; listPrice?: number | null}): LazadaGrossSteps | null {
  if (c.listPrice == null) return null;
  return {price: c.listPrice, vouchers: round2(c.gross - c.listPrice), gross: c.gross};
}

export type LazadaNetSteps = {gross: number; sale: number; shipping: number; programs: number; net: number; pending: {orders: number; gross: number} | null};

/** Gross, each fee group (≤ 0) and Net; null when there is no Lazada fee data for these dates (then Net = Gross). */
export function lazadaNetSteps(c: {gross: number; net: number; fees?: LazadaFees | null}): LazadaNetSteps | null {
  const f = c.fees;
  if (!f) return null;
  return {gross: c.gross, sale: f.sale, shipping: f.shipping, programs: f.programs, net: c.net, pending: f.pendingOrders > 0 ? {orders: f.pendingOrders, gross: f.pendingGross} : null};
}
