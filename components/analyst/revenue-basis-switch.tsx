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
  'Gross revenue: full price, before discounts and vouchers; voided sales left out. Offline is the POS subtotal; Website is line price × quantity (no shipping or tax); Shopee and Lazada are their own sales totals (Shopee confirmed-order sales, Lazada order price before vouchers).';

// The Net ⓘ (owner 2026-12-09): each channel's Net in plain words. The date-range view reads Lazada live (Net = Seller Center's Revenue);
// the weekly view reads the digest, which has no voucher split, so there Shopee and Lazada Net equal Gross.
const NET_LEAD =
  'Net revenue: after discounts; voided sales left out. Offline is POS sales after discounts, minus event costs; Website is what customers paid (after discounts, shipping and tax in; cancelled orders are not taken out yet); ';
export const NET_HINT = `${NET_LEAD}Lazada is order price after Zoomy’s own vouchers and LazCoins, the same as Lazada Seller Center’s Revenue (Lazada-paid vouchers stay in, fees not taken out); Shopee has no voucher split, so its Net equals Gross.`;
export const NET_HINT_WEEK = `${NET_LEAD}Lazada is order price after Zoomy’s own vouchers and LazCoins (weeks built from Dec 2026; older weeks have no voucher split, so Net equals Gross); Shopee has no voucher split, so its Net equals Gross.`;

export function RevenueBasisSwitch<T extends RevenueView>({value, onChange, notes, withBoth = false}: {value: T; onChange: (v: T) => void; notes: readonly string[]; /** Offer Both (gross and net side by side). */ withBoth?: boolean}) {
  const options = (withBoth ? OPTIONS : OPTIONS.filter((o) => o.value !== 'both')) as {value: T; label: string}[];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <SegmentedControl options={options} value={value} onChange={onChange} ariaLabel="Revenue basis" touch />
      {value === 'gross' && notes.length > 0 && <p className="text-[11px] leading-snug text-muted-foreground">{notes.join(' ')}</p>}
    </div>
  );
}
