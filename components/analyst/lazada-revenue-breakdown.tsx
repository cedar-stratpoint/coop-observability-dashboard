'use client';

// Sales → Compare channels → Revenue: the ⓘ beside Lazada's value shows how its figure is worked out (owner 2026-12-09: "dito dapat may
// tooltip"). Gross = order price before vouchers; Net = Gross − Zoomy's own vouchers and LazCoins (Lazada Seller Center's Revenue).
import {InfoPop} from './info-tip';
import type {RevenueBasis} from '../../src/period-rollup';

const peso = (n: number) => `${n < 0 ? '−' : ''}₱${Math.abs(n).toLocaleString('en-PH', {maximumFractionDigits: 0})}`;

/** Gross, Zoomy's vouchers taken out, Net; the row on screen (basis) in bold. */
export function LazadaRevenueTip({gross, net, basis}: {gross: number; net: number; basis: RevenueBasis}) {
  const vouchers = Math.round((gross - net) * 100) / 100;
  const row = (on: boolean) => (on ? 'font-semibold text-foreground' : 'text-muted-foreground');
  return (
    <InfoPop label="Lazada revenue: how it is worked out" className="ml-1">
      <p className="font-semibold text-foreground">Lazada revenue</p>
      <table className="w-full tabular-nums" data-testid="lazada-revenue-breakdown">
        <tbody>
          <tr className={row(basis === 'gross')}><td className="py-0.5 pr-2">Gross (order price, before vouchers)</td><td className="whitespace-nowrap py-0.5 text-right">{peso(gross)}</td></tr>
          <tr className="text-muted-foreground"><td className="py-0.5 pr-2">− Zoomy’s vouchers &amp; LazCoins</td><td className="whitespace-nowrap py-0.5 text-right">{peso(-vouchers)}</td></tr>
          <tr className={`border-t border-border ${row(basis === 'net')}`}><td className="pt-1 pr-2">Net (Lazada Seller Center’s Revenue)</td><td className="whitespace-nowrap pt-1 text-right">{peso(net)}</td></tr>
        </tbody>
      </table>
      <p className="text-muted-foreground">
        {vouchers === 0 ? 'No voucher split for these dates (weekly digests before Dec 2026), so Gross and Net are the same. ' : ''}
        Lazada-paid vouchers stay in; Lazada fees are not taken out. Canceled and returned orders are left out.
      </p>
    </InfoPop>
  );
}
