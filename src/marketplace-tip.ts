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
    notes: [{text: `Gross is the order price, the figure Lazada’s business report uses. ${s ? '' : 'No voucher split for these dates (weekly digests). '}Lazada-paid vouchers stay in; canceled and returned orders are left out.`}],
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
  return {label: 'Lazada net: how it is worked out', title: 'Lazada net (payout)', testId: 'lazada-net-breakdown', rows, notes};
}
