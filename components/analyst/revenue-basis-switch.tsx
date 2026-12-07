'use client';

// The Gross | Net switch that sits under the Revenue pill in Compare channels (SALES-GN-01). Net is today's Revenue; Gross is the default (owner 2026-12-07);
// Gross is before discounts and vouchers. Channels with no gross show "—" in the chart; `notes` says why, in muted text.
import {SegmentedControl} from './segmented-control';
import type {RevenueBasis} from '../../src/period-rollup';

const OPTIONS: {value: RevenueBasis; label: string}[] = [
  {value: 'gross', label: 'Gross'},
  {value: 'net', label: 'Net'},
];

export const GROSS_HINT =
  'Gross revenue: full price, before discounts and vouchers; voided sales left out. Offline is the POS subtotal; Website is line price × quantity (no shipping or tax); Shopee and Lazada are their own sales totals (Shopee confirmed-order sales, Lazada order price before vouchers).';

export function RevenueBasisSwitch({value, onChange, notes}: {value: RevenueBasis; onChange: (v: RevenueBasis) => void; notes: readonly string[]}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <SegmentedControl options={OPTIONS} value={value} onChange={onChange} ariaLabel="Revenue basis" touch />
      {value === 'gross' && notes.length > 0 && <p className="text-[11px] leading-snug text-muted-foreground">{notes.join(' ')}</p>}
    </div>
  );
}
