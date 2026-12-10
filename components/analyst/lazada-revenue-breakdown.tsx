'use client';

// Sales → Compare channels → Revenue: Lazada's Gross and Net each have their own ⓘ, on their own value (owner 2026-12-10).
// Gross = order price − Zoomy's vouchers & LazCoins (Lazada Seller Center's "Revenue"). Net = the payout: Gross − Lazada's fees
// (src/lazada-tip.ts). The row on screen is the last one, in bold.
import {InfoPop} from './info-tip';
import {lazadaGrossSteps, lazadaNetSteps} from '../../src/lazada-tip';
import type {LazadaFees} from '../../src/custom-range';

const peso = (n: number) => `${n < 0 ? '−' : ''}₱${Math.abs(n).toLocaleString('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`; // centavos, so every step adds up to the cent (owner 2026-12-10)

const Step = ({label, value}: {label: string; value: number}) => (
  <tr className="text-muted-foreground"><td className="py-0.5 pr-2">{label}</td><td className="whitespace-nowrap py-0.5 text-right">{peso(value)}</td></tr>
);
const Total = ({label, value}: {label: string; value: number}) => (
  <tr className="border-t border-border font-semibold text-foreground"><td className="pt-1 pr-2">{label}</td><td className="whitespace-nowrap pt-1 text-right">{peso(value)}</td></tr>
);

/** Gross: order price, Zoomy's vouchers & LazCoins taken out, = Gross. */
export function LazadaGrossTip({gross, listPrice}: {gross: number; listPrice?: number | null}) {
  const s = lazadaGrossSteps({gross, listPrice});
  return (
    <InfoPop label="Lazada gross: how it is worked out" className="ml-1">
      <p className="font-semibold text-foreground">Lazada gross</p>
      <table className="w-full tabular-nums" data-testid="lazada-gross-breakdown">
        <tbody>
          {s && <Step label="Order price (before vouchers)" value={s.price} />}
          {s && <Step label="− Zoomy’s vouchers & LazCoins" value={s.vouchers} />}
          <Total label="= Gross · Lazada Revenue data" value={gross} />
        </tbody>
      </table>
      <p className="text-muted-foreground">
        {s ? '' : 'No voucher split for these dates (weekly digests), so this is the order price. '}
        Matches Lazada Seller Center’s Revenue. Lazada-paid vouchers stay in; canceled and returned orders are left out.
      </p>
    </InfoPop>
  );
}

/** Net (payout): Gross, Lazada's fees in three groups, = Net; the orders whose fees are not posted yet. */
export function LazadaNetTip({gross, net, fees}: {gross: number; net: number; fees?: LazadaFees | null}) {
  const s = lazadaNetSteps({gross, net, fees});
  return (
    <InfoPop label="Lazada net: how it is worked out" className="ml-1">
      <p className="font-semibold text-foreground">Lazada net (payout)</p>
      <table className="w-full tabular-nums" data-testid="lazada-net-breakdown">
        <tbody>
          <Step label="Gross · Lazada Revenue data (order price − Zoomy vouchers & LazCoins)" value={gross} />
          {s && <Step label="− Sale fees" value={s.sale} />}
          {s && <Step label="− Shipping Zoomy pays" value={s.shipping} />}
          {s && <Step label="− Programs (360 Boost, Free Shipping Max, LazCoins)" value={s.programs} />}
          <Total label="= Net (payout)" value={net} />
        </tbody>
      </table>
      {!s && <p className="text-muted-foreground">No Lazada fee data for these dates, so Net = Gross.</p>}
      {s?.pending && (
        <p className="text-muted-foreground" data-testid="lazada-net-pending">
          {s.pending.orders} {s.pending.orders === 1 ? 'order' : 'orders'} ({peso(s.pending.gross)}) — Lazada fees not posted yet, Net will drop.
        </p>
      )}
      {s && <p className="text-muted-foreground">Sale fees: commission, payment, SPA, order processing, and the affiliate and review-incentive fees Lazada links to an order. Withholding tax (not tied to an order) is left out.</p>}
    </InfoPop>
  );
}
