'use client';

// Sales → Compare channels → Revenue: the marketplace Gross and Net each have their own ⓘ, on their own value (owner 2026-12-10).
// What each says (rows, words) is built in src/marketplace-tip.ts and tested there; this file only draws it. The row on screen is the last
// one, in bold.
import {InfoPop} from './info-tip';
import {lazadaGrossTip, lazadaNetTip, shopeeGrossTip, shopeeNetTip, tipPeso, type OrderFiles, type TipContent} from '../../src/marketplace-tip';
import type {LazadaFees} from '../../src/custom-range';

const ROW: Record<TipContent['rows'][number]['kind'], {tr: string; td: string}> = {
  head: {tr: 'font-semibold text-foreground', td: 'py-0.5'},
  step: {tr: 'text-muted-foreground', td: 'py-0.5'},
  total: {tr: 'border-t border-border font-semibold text-foreground', td: 'pt-1'},
};

/** One marketplace ⓘ from its content (src/marketplace-tip.ts). */
export function MarketplaceTip({tip}: {tip: TipContent}) {
  return (
    <InfoPop label={tip.label} className="ml-1">
      <p className="font-semibold text-foreground">{tip.title}</p>
      <table className="w-full tabular-nums" data-testid={tip.testId}>
        <tbody>
          {tip.rows.map((r) => (
            <tr key={r.label} className={ROW[r.kind].tr}>
              <td className={`${ROW[r.kind].td} pr-2`}>{r.label}</td>
              <td className={`whitespace-nowrap ${ROW[r.kind].td} text-right`}>{tipPeso(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {tip.notes.map((n) => (
        <p key={n.text} className="text-muted-foreground" data-testid={n.testId}>
          {n.text}
        </p>
      ))}
    </InfoPop>
  );
}

/** Gross = the order price (the business report figure); Zoomy's vouchers & LazCoins taken out = Seller Center's Revenue. */
export function LazadaGrossTip({gross, scRevenue}: {gross: number; scRevenue?: number | null}) {
  return <MarketplaceTip tip={lazadaGrossTip({gross, scRevenue})} />;
}

/** Net (payout): Gross, Zoomy's vouchers, Lazada's fees in three groups, = Net; the orders whose fees are not posted yet. */
export function LazadaNetTip({gross, net, scRevenue, fees}: {gross: number; net: number; scRevenue?: number | null; fees?: LazadaFees | null}) {
  return <MarketplaceTip tip={lazadaNetTip({gross, net, scRevenue, fees})} />;
}

/** Shopee Gross (plan 2026-12-10): the order price from the My Orders files; − Zoomy's vouchers. Says when some or all dates have no order file. */
export function ShopeeGrossTip({gross, scRevenue, orderFiles}: {gross: number; scRevenue?: number | null; orderFiles?: OrderFiles | null}) {
  return <MarketplaceTip tip={shopeeGrossTip({gross, scRevenue, orderFiles})} />;
}

/** Shopee Net (payout): Gross − Zoomy's vouchers − the Service Fee − the shipping Zoomy pays; orders whose fee is not in yet. */
export function ShopeeNetTip({gross, net, scRevenue, fees, orderFiles}: {gross: number; net: number; scRevenue?: number | null; fees?: LazadaFees | null; orderFiles?: OrderFiles | null}) {
  return <MarketplaceTip tip={shopeeNetTip({gross, net, scRevenue, fees, orderFiles})} />;
}
