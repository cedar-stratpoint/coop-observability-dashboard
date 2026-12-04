'use client';

import {cn} from '@/lib/utils';
import {HelpTip} from './help-tip';
import {fmtPlan, monthTag, type ActualCell} from '@/src/plan-compute';
import {CHANNEL_COGS, NET_HELP, channelMonthRows, fmtMarginPct, type ChannelId} from '@/src/plan-channel-margin';

// BHR-12: one channel's months under the channel cards (Total GMV › Show channels › See all months). Month · GMV (gross) · Target · Net revenue ·
// Product cost · Gross margin, newest first, the current month "so far". A month with no figure reads "waiting", never ₱0.
const NAME: Record<ChannelId, string> = {gmv_events: 'Events', gmv_website: 'Website', gmv_marketplace: 'Marketplace'};
const COGS_NAME: Record<ChannelId, string> = {gmv_events: 'Events COGS', gmv_website: 'Website COGS', gmv_marketplace: 'Marketplace COGS'};
const label = (m: string) => monthTag(m).replace("'", ' ’');
const Waiting = () => <span className="text-muted-foreground">waiting</span>;
const money = (c: ActualCell) => (c.value === null ? <Waiting /> : fmtPlan('php', c.value));

export function ChannelMonthsTable({channel, months, nowKey, gmv, targets, net, cogs, onRetry}: {channel: ChannelId; months: readonly string[]; nowKey: string; gmv: readonly ActualCell[]; targets: readonly (number | null)[] | undefined; net: readonly ActualCell[]; cogs: readonly (number | null)[] | undefined; onRetry: () => void}) {
  const rows = channelMonthRows({months, nowKey, gmv, targets, net, cogs});
  const name = NAME[channel];
  const nothing = rows.length > 0 && rows.every((r) => r.gmv.value === null && r.net.value === null);
  return (
    <section id="channel-months" className="mt-2.5 rounded-lg border border-border bg-card p-4 max-md:px-3" aria-label={`${name}: all months`} data-testid="channel-months" data-channel={channel}>
      <h3 className="font-serif text-base leading-tight">{name} GMV: all months<HelpTip text={NET_HELP[channel]} label={`What ${name} net revenue is`} className="ml-1" /></h3>
      {nothing && (
        <p role="status" className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground" data-testid="channel-months-empty">
          No {name} figures came back for these months.
          <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center rounded-md px-2 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">Retry</button>
        </p>
      )}
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="px-2.5 py-2 text-left font-medium">Month</th>
              <th scope="col" className="px-2.5 py-2 text-right font-medium">GMV (gross)</th>
              <th scope="col" className="px-2.5 py-2 text-right font-medium">Target</th>
              <th scope="col" className="px-2.5 py-2 text-right font-medium">Net revenue</th>
              <th scope="col" className="px-2.5 py-2 text-right font-medium">Product cost</th>
              <th scope="col" className="px-2.5 py-2 text-right font-medium">Gross margin</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} data-month={r.month} className="border-t border-border">
                <th scope="row" className="whitespace-nowrap px-2.5 py-2 text-left font-medium">{label(r.month)}{r.current ? <span className="font-normal text-muted-foreground"> so far</span> : r.partial ? <span className="font-normal text-muted-foreground"> (partial)</span> : null}</th>
                <td className="whitespace-nowrap px-2.5 py-2 text-right">{money(r.gmv)}</td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right text-muted-foreground">{fmtPlan('php', r.target)}</td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right">{money(r.net)}</td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right">{r.cost === null ? <Waiting /> : fmtPlan('php', r.cost)}</td>
                <td className={cn('whitespace-nowrap px-2.5 py-2 text-right', r.margin.value !== null && 'font-semibold')} title={r.margin.note}>{r.margin.value === null ? <Waiting /> : <>{fmtMarginPct(r.margin.value)}{r.margin.state === 'partial' && <span className="font-normal text-muted-foreground"> (partial)</span>}</>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2.5 text-xs text-muted-foreground">Gross margin = (net revenue − product cost) ÷ net revenue. Product cost is the {COGS_NAME[channel]} typed in the P&amp;L; a month without it shows waiting, never 0.</p>
    </section>
  );
}
