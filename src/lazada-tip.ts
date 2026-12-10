// The two Lazada ⓘ in Compare channels (owner 2026-12-10), each on its own value. Pure and client-safe; the popovers are
// components/analyst/lazada-revenue-breakdown.tsx.
// - Gross: the order price (the business report figure); − Zoomy's vouchers & LazCoins = Lazada Seller Center's "Revenue".
// - Net:   Gross − Zoomy's vouchers − sale fees − shipping Zoomy pays − programs = Net (the payout), with the orders whose fees are not posted yet.
import type {LazadaFees} from './custom-range';

const round2 = (n: number) => Math.round(n * 100) / 100;

export type LazadaGrossSteps = {gross: number; vouchers: number; scRevenue: number};

/** Gross (order price), Zoomy's vouchers (≤ 0) and Seller Center's Revenue; null when there is no voucher split for these dates. */
export function lazadaGrossSteps(c: {gross: number; scRevenue?: number | null}): LazadaGrossSteps | null {
  if (c.scRevenue == null) return null;
  return {gross: c.gross, vouchers: round2(c.scRevenue - c.gross), scRevenue: c.scRevenue};
}

export type LazadaNetSteps = {gross: number; vouchers: number; sale: number; shipping: number; programs: number; net: number; pending: {orders: number; gross: number} | null};

/** Gross, Zoomy's vouchers and each fee group (≤ 0), and Net; null when there is no Lazada fee data for these dates. */
export function lazadaNetSteps(c: {gross: number; net: number; scRevenue?: number | null; fees?: LazadaFees | null}): LazadaNetSteps | null {
  const f = c.fees;
  if (!f) return null;
  const vouchers = c.scRevenue == null ? 0 : round2(c.scRevenue - c.gross);
  return {gross: c.gross, vouchers, sale: f.sale, shipping: f.shipping, programs: f.programs, net: c.net, pending: f.pendingOrders > 0 ? {orders: f.pendingOrders, gross: f.pendingGross} : null};
}
