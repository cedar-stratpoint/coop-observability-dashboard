// What the marketplace Gross and Net ⓘ in Compare channels say, as plain data (owner 2026-12-10), so the words and figures are tested
// without rendering a popover. components/analyst/lazada-revenue-breakdown.tsx draws them. Pure and client-safe.
import {lazadaGrossSteps, lazadaNetSteps} from './lazada-tip';
import type {LazadaFees} from './custom-range';

/** Centavos, so every step adds up to the cent (owner 2026-12-10). */
export const tipPeso = (n: number) => `${n < 0 ? '−' : ''}₱${Math.abs(n).toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

export interface TipRow {
  label: string;
  value: number;
  /** head: the first line in bold; step: a muted line; total: the bold line under a rule. */
  kind: 'head' | 'step' | 'total';
}
export interface TipNote {
  text: string;
  testId?: string;
}
export interface TipContent {
  /** The button's accessible name. */
  label: string;
  title: string;
  testId: string;
  rows: TipRow[];
  notes: TipNote[];
}

/** Where each figure comes from (owner 2026-12-11: "tooltip please, where you took the deductions from, same with Lazada"). */
export const LAZADA_SOURCE: TipNote = {
  text: 'From Lazada Seller Center (Open Platform), read live: order price and Zoomy’s vouchers & LazCoins from Orders (price, voucher_seller); the fees from Finance → Transaction details, per order.',
  testId: 'lazada-source',
};
export const SHOPEE_SOURCE: TipNote = {
  text: 'From Shopee Seller Centre → My Orders export, pulled on every Sync: Gross = Product Subtotal; Zoomy’s vouchers = Seller Voucher + Coin Cashback Voucher Amount Sponsored by Seller + Seller Bundle Discount; Shopee fees = Service Fee; shipping = Estimated Shipping Fee − Shipping Rebate Estimate − Buyer Paid Shipping Fee (when above 0).',
  testId: 'shopee-source',
};

/** Lazada Gross = the order price (the business report figure); Zoomy's vouchers & LazCoins taken out = Seller Center's Revenue. */
export function lazadaGrossTip({gross, scRevenue}: {gross: number; scRevenue?: number | null}): TipContent {
  const s = lazadaGrossSteps({gross, scRevenue});
  return {
    label: 'Lazada gross: how it is worked out',
    title: 'Lazada gross',
    testId: 'lazada-gross-breakdown',
    rows: [
      {label: 'Gross · Order price (before vouchers)', value: gross, kind: 'head'},
      ...(s ? [{label: '− Zoomy’s vouchers & LazCoins', value: s.vouchers, kind: 'step' as const}, {label: '= Lazada Seller Center Revenue', value: s.scRevenue, kind: 'total' as const}] : []),
    ],
    notes: [{text: `Gross is the order price, the figure Lazada’s business report uses. ${s ? '' : 'No voucher split for these dates (weekly digests). '}Lazada-paid vouchers stay in; canceled and returned orders are left out.`}, LAZADA_SOURCE],
  };
}

/** Lazada Net (payout): Gross, Zoomy's vouchers, Lazada's fees in three groups, = Net; the orders whose fees are not posted yet. */
export function lazadaNetTip({gross, net, scRevenue, fees}: {gross: number; net: number; scRevenue?: number | null; fees?: LazadaFees | null}): TipContent {
  const s = lazadaNetSteps({gross, net, scRevenue, fees});
  const rows: TipRow[] = [{label: 'Gross · Order price (before vouchers)', value: gross, kind: 'step'}];
  if (s && s.vouchers !== 0) rows.push({label: '− Zoomy’s vouchers & LazCoins', value: s.vouchers, kind: 'step'});
  if (s) rows.push({label: '− Sale fees', value: s.sale, kind: 'step'}, {label: '− Shipping Zoomy pays', value: s.shipping, kind: 'step'}, {label: '− Programs (360 Boost, Free Shipping Max, LazCoins)', value: s.programs, kind: 'step'});
  rows.push({label: '= Net (payout)', value: net, kind: 'total'});
  const notes: TipNote[] = [];
  if (!s) notes.push({text: 'No Lazada fee data for these dates (weekly digests), so Net is the stored revenue, before Lazada’s fees.'});
  if (s?.pending) notes.push({text: `${s.pending.orders} ${s.pending.orders === 1 ? 'order' : 'orders'} (${tipPeso(s.pending.gross)}) — Lazada fees not posted yet, Net will drop.`, testId: 'lazada-net-pending'});
  if (s) notes.push({text: 'Sale fees: commission, payment, SPA, order processing, and the affiliate and review-incentive fees Lazada links to an order. Withholding tax (not tied to an order) is left out.'});
  notes.push(LAZADA_SOURCE);
  return {label: 'Lazada net: how it is worked out', title: 'Lazada net (payout)', testId: 'lazada-net-breakdown', rows, notes};
}

// ── Shopee (plan 2026-12-10): the same two ⓘ, from the My Orders files ─────────────────────────────────────────────────────────────
export type OrderFiles = {days: number; of: number};
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** The Gross line: the order price when some day has an order file, else the Business Insights figure it really is. */
const shopeeGrossLabel = (files: OrderFiles | null | undefined) => (files?.days ? 'Gross · Order price (product subtotal)' : 'Gross · Business Insights sales');

/** The coverage line both Shopee ⓘ carry: none (D4), part of the dates (review #4 item 4) or nothing when every day has an order file. */
export function shopeeCoverageNote(files: OrderFiles | null | undefined): TipNote | null {
  if (!files || files.days === 0) return {text: 'No Shopee order file for these dates, so Gross is the Business Insights sales figure and Net equals Gross.', testId: 'shopee-orders-coverage'};
  if (files.days < files.of) return {text: `Gross/Net from order files for ${files.days} of ${plural(files.of, 'day')}; the other days use the Business Insights sales figure, with Net equal to Gross.`, testId: 'shopee-orders-coverage'};
  return null;
}

/** Shopee Gross = Σ Product Subtotal (order price); − Zoomy's vouchers = what is left after them. */
export function shopeeGrossTip({gross, scRevenue, orderFiles}: {gross: number; scRevenue?: number | null; orderFiles?: OrderFiles | null}): TipContent {
  const s = orderFiles?.days ? lazadaGrossSteps({gross, scRevenue}) : null;
  const cover = shopeeCoverageNote(orderFiles);
  return {
    label: 'Shopee gross: how it is worked out',
    title: 'Shopee gross',
    testId: 'shopee-gross-breakdown',
    rows: [
      {label: shopeeGrossLabel(orderFiles), value: gross, kind: 'head'},
      ...(s ? [{label: '− Zoomy’s vouchers (seller voucher, coin cashback, bundle)', value: s.vouchers, kind: 'step' as const}, {label: '= After Zoomy’s vouchers', value: s.scRevenue, kind: 'total' as const}] : []),
    ],
    notes: [
      ...(orderFiles?.days ? [{text: 'Gross is the order price from Shopee’s My Orders files. Shopee-paid vouchers stay in; cancelled, unpaid and returned orders are left out.'}] : []),
      ...(cover ? [cover] : []),
      ...(orderFiles?.days ? [SHOPEE_SOURCE] : []),
    ],
  };
}

/** Shopee Net (payout): Gross − Zoomy's vouchers − Shopee's Service Fee − the shipping Zoomy pays; the orders whose Service Fee is not in yet. */
export function shopeeNetTip({gross, net, scRevenue, fees, orderFiles}: {gross: number; net: number; scRevenue?: number | null; fees?: LazadaFees | null; orderFiles?: OrderFiles | null}): TipContent {
  const s = orderFiles?.days ? lazadaNetSteps({gross, net, scRevenue, fees}) : null;
  const rows: TipRow[] = [{label: shopeeGrossLabel(orderFiles), value: gross, kind: 'step'}];
  if (s && s.vouchers !== 0) rows.push({label: '− Zoomy’s vouchers (seller voucher, coin cashback, bundle)', value: s.vouchers, kind: 'step'});
  if (s) rows.push({label: '− Shopee fees (Service Fee)', value: s.sale, kind: 'step'}, {label: '− Shipping Zoomy pays', value: s.shipping, kind: 'step'});
  rows.push({label: '= Net (payout)', value: net, kind: 'total'});
  const cover = shopeeCoverageNote(orderFiles);
  const notes: TipNote[] = [];
  if (cover) notes.push(cover);
  if (s?.pending) notes.push({text: `${plural(s.pending.orders, 'order')} with no Shopee Service Fee yet, counted at 0, so Net will drop.`, testId: 'shopee-net-pending'});
  if (s) notes.push(SHOPEE_SOURCE);
  return {label: 'Shopee net: how it is worked out', title: 'Shopee net (payout)', testId: 'shopee-net-breakdown', rows, notes};
}
