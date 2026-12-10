'use client';

// Sales → Compare channels → Revenue: Lazada's Gross and Net each have their own ⓘ, on their own value (owner 2026-12-10).
// Gross = the order price (Lazada's business report figure); − Zoomy's vouchers & LazCoins = Seller Center's "Revenue" (in the Gross ⓘ only).
// Net = the payout: Gross − Zoomy's vouchers − Lazada's fees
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

/** Gross = the order price (the business report figure); Zoomy's vouchers & LazCoins taken out = Seller Center's Revenue. */
export function LazadaGrossTip({gross, scRevenue}: {gross: number; scRevenue?: number | null}) {
  const s = lazadaGrossSteps({gross, scRevenue});
  return (
    <InfoPop label="Lazada gross: how it is worked out" className="ml-1">
      <p className="font-semibold text-foreground">Lazada gross</p>
      <table className="w-full tabular-nums" data-testid="lazada-gross-breakdown">
        <tbody>
          <tr className="font-semibold text-foreground"><td className="py-0.5 pr-2">Gross · Order price (before vouchers)</td><td className="whitespace-nowrap py-0.5 text-right">{peso(gross)}</td></tr>
          {s && <Step label="− Zoomy’s vouchers & LazCoins" value={s.vouchers} />}
          {s && <Total label="= Lazada Seller Center Revenue" value={s.scRevenue} />}
        </tbody>
      </table>
      <p className="text-muted-foreground">
        Gross is the order price, the figure Lazada’s business report uses. {s ? '' : 'No voucher split for these dates (weekly digests). '}
        Lazada-paid vouchers stay in; canceled and returned orders are left out.
      </p>
    </InfoPop>
  );
}

/** Net (payout): Gross, Zoomy's vouchers, Lazada's fees in three groups, = Net; the orders whose fees are not posted yet. */
export function LazadaNetTip({gross, net, scRevenue, fees}: {gross: number; net: number; scRevenue?: number | null; fees?: LazadaFees | null}) {
  const s = lazadaNetSteps({gross, net, scRevenue, fees});
  return (
    <InfoPop label="Lazada net: how it is worked out" className="ml-1">
      <p className="font-semibold text-foreground">Lazada net (payout)</p>
      <table className="w-full tabular-nums" data-testid="lazada-net-breakdown">
        <tbody>
          <Step label="Gross · Order price (before vouchers)" value={gross} />
          {s && s.vouchers !== 0 && <Step label="− Zoomy’s vouchers & LazCoins" value={s.vouchers} />}
          {s && <Step label="− Sale fees" value={s.sale} />}
          {s && <Step label="− Shipping Zoomy pays" value={s.shipping} />}
          {s && <Step label="− Programs (360 Boost, Free Shipping Max, LazCoins)" value={s.programs} />}
          <Total label="= Net (payout)" value={net} />
        </tbody>
      </table>
      {!s && <p className="text-muted-foreground">No Lazada fee data for these dates (weekly digests), so Net is the stored revenue, before Lazada’s fees.</p>}
      {s?.pending && (
        <p className="text-muted-foreground" data-testid="lazada-net-pending">
          {s.pending.orders} {s.pending.orders === 1 ? 'order' : 'orders'} ({peso(s.pending.gross)}) — Lazada fees not posted yet, Net will drop.
        </p>
      )}
      {s && <p className="text-muted-foreground">Sale fees: commission, payment, SPA, order processing, and the affiliate and review-incentive fees Lazada links to an order. Withholding tax (not tied to an order) is left out.</p>}
    </InfoPop>
  );
}
