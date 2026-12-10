'use client';

// The Gross | Net switch that sits under the Revenue pill in Compare channels (SALES-GN-01). Net is today's Revenue; Gross is the default (owner 2026-12-07);
// Gross is before discounts and vouchers; Net is after them (NET_HINT). Channels with no gross show "—" in the chart; `notes` says why, in muted text.
import {SegmentedControl} from './segmented-control';
import type {RevenueView} from '../../src/sales-week-compare';

// Both (SALES-WEEK-01 W4, the week view's default): gross and net bars side by side. The date-range view keeps Gross | Net.
const OPTIONS: {value: RevenueView; label: string}[] = [
  {value: 'both', label: 'Both'},
  {value: 'gross', label: 'Gross'},
  {value: 'net', label: 'Net'},
];

export const GROSS_HINT =
  'Gross revenue: full price, before discounts and vouchers; voided sales left out. Offline is the POS subtotal; Website is line price × quantity (no shipping or tax); Shopee and Lazada are the order price before vouchers (Shopee from its My Orders files, else its Business Insights sales; Lazada the figure its business report uses; each ⓘ shows the amount after Zoomy’s vouchers).';

// The Net ⓘ (owner 2026-12-09, Lazada 2026-12-10): each channel's Net in plain words. Lazada read live: Gross = order price, Net = payout
// (after Zoomy's vouchers and Lazada's fees); stored digests have no fee split, so there Lazada Net is the stored revenue.
const NET_LEAD =
  'Net revenue: after discounts; voided sales left out. Offline is POS sales after discounts, minus event costs; Website is what customers paid (after discounts, shipping and tax in; cancelled orders are not taken out yet); ';
/** Plan 2026-12-10: Shopee's Net is its payout where a My Orders file covers the day (every Sync brings one); other days Net = Gross. */
export const SHOPEE_NET_NOTE = 'Shopee: the payout where a My Orders file covers the day; other days its sales figure (Net equals Gross).';

export const NET_HINT = `${NET_LEAD}Lazada is the payout: Gross minus Zoomy’s vouchers, Lazada’s sale fees, the shipping Zoomy pays and programs (orders whose fees are not posted yet count at their price after Zoomy’s vouchers); Shopee is the payout too: Gross minus Zoomy’s vouchers, Shopee’s Service Fee and the shipping Zoomy pays. ${SHOPEE_NET_NOTE}`;
export const NET_HINT_WEEK = `${NET_LEAD}Lazada is the payout, Gross minus Zoomy’s vouchers and Lazada’s fees, where read live from Lazada (weeks with no fee data show the stored revenue); Shopee is the payout after Zoomy’s vouchers, its Service Fee and shipping. ${SHOPEE_NET_NOTE}`;

export function RevenueBasisSwitch<T extends RevenueView>({value, onChange, notes, withBoth = false}: {value: T; onChange: (v: T) => void; notes: readonly string[]; /** Offer Both (gross and net side by side). */ withBoth?: boolean}) {
  const options = (withBoth ? OPTIONS : OPTIONS.filter((o) => o.value !== 'both')) as {value: T; label: string}[];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <SegmentedControl options={options} value={value} onChange={onChange} ariaLabel="Revenue basis" touch />
      {value === 'gross' && notes.length > 0 && <p className="text-[11px] leading-snug text-muted-foreground">{notes.join(' ')}</p>}
    </div>
  );
}
