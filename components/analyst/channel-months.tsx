'use client';

import {cn} from '@/lib/utils';
import {HelpTip} from './help-tip';
import {fmtPlan, type ActualCell} from '@/src/plan-compute';
import {CHANNEL_NAME, channelMonthRows, fmtMarginPct, monthText, type ChannelId} from '@/src/plan-channel-margin';
import {pctOfGmv, shown, type ChannelWaterfall, type CmValue} from '@/src/plan-cm3';

// BHR-12 / BHR-13: one channel's months under the channel cards (Total GMV › Show channels › See all months). Month · GMV (target under it) · CM1 ·
// CM2 · CM3 (CM3 target under it), each CM with ₱ and % of GMV, newest first, the current month "so far". Five columns so CM3 shows on a phone.
// Net revenue and product cost left the table (owner OK 2026-12-04: net stays on the card, product cost is inside CM1). Every row opens the
// month's CM breakdown panel (components/analyst/channel-cm-panel.tsx). A month with no figure reads "waiting", never ₱0.
const CM_HELP = 'CM1 = GMV − product cost (the channel\'s COGS). CM2 = CM1 − delivery (Events: its events cost; Marketplace and Website: their share of platform fees and fulfilment, by GMV). CM3 = CM2 − the channel\'s own ad spend − its share of Content & Socials and Other (by GMV). The three channels add up to the P&L\'s CM1, CM2 and CM3. Tap a month for its breakdown.';
const Waiting = () => <span className="text-muted-foreground">waiting</span>;
const money = (c: ActualCell) => (c.value === null ? <Waiting /> : fmtPlan('php', c.value));
const CELL = 'relative whitespace-nowrap px-2.5 py-2 text-right align-top max-sm:px-1.5';
const sub = 'block text-[11.5px] font-normal text-muted-foreground';

/** One CM cell: ₱ (red below zero) and % of GMV under it; `target` adds the plan's figure after the % (CM3). */
function CmCell({v, w, target}: {v: CmValue; w: ChannelWaterfall; target?: number | null}) {
  const t = target === undefined ? null : <> · <span className="sr-only">target </span>{fmtPlan('php', shown(target))}</>;
  const value = shown(v.value);
  if (value === null) return <td className={CELL}><Waiting />{target !== undefined && <span className={sub}>target {fmtPlan('php', target)}</span>}</td>;
  const pct = pctOfGmv(value, w.gmv.value);
  return (
    <td className={CELL}>
      <span className={cn('font-semibold', value < 0 && 'text-[var(--status-crit)]')}>{fmtPlan('php', value)}</span>
      <span className={sub}>{v.partial ? 'partial' : pct === null ? '—' : fmtMarginPct(pct)}{t}</span>
    </td>
  );
}

export function ChannelMonthsTable({channel, months, nowKey, gmv, targets, cm, onOpen, onRetry}: {channel: ChannelId; months: readonly string[]; nowKey: string; gmv: readonly ActualCell[]; targets: readonly (number | null)[] | undefined; cm: readonly {actual: ChannelWaterfall; target: ChannelWaterfall}[]; onOpen: (index: number, from: HTMLElement) => void; onRetry: () => void}) {
  const rows = channelMonthRows({months, nowKey, gmv, targets, cm});
  const name = CHANNEL_NAME[channel];
  const nothing = rows.length > 0 && rows.every((r) => r.gmv.value === null);
  return (
    <section id="channel-months" className="mt-2.5 rounded-lg border border-border bg-card p-4 max-md:px-3" aria-label={`${name}: all months`} data-testid="channel-months" data-channel={channel}>
      <h3 className="font-serif text-base leading-tight">{name}: all months<HelpTip text={CM_HELP} label={`What ${name} CM1, CM2 and CM3 are`} className="ml-1" /></h3>
      {nothing && (
        <p role="status" className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground" data-testid="channel-months-empty">
          No {name} figures came back for these months.
          <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center rounded-md px-2 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">Retry</button>
        </p>
      )}
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-sm tabular-nums max-sm:text-[13px]">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="px-2.5 py-2 text-left align-bottom font-medium max-sm:px-1.5">Month</th>
              <th scope="col" className="px-2.5 py-2 text-right align-bottom font-medium max-sm:px-1.5">GMV<span className={sub}>target</span></th>
              <th scope="col" className="px-2.5 py-2 text-right align-bottom font-medium max-sm:px-1.5">CM1</th>
              <th scope="col" className="px-2.5 py-2 text-right align-bottom font-medium max-sm:px-1.5">CM2</th>
              <th scope="col" className="px-2.5 py-2 text-right align-bottom font-medium max-sm:px-1.5">CM3<span className={sub}>target</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              // The month cell's button is the row's keyboard and screen-reader control; a click anywhere on the row opens the same panel.
              <tr key={r.month} data-month={r.month} className="cursor-pointer border-t border-border transition-colors hover:bg-accent/60"
                onClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; const b = e.currentTarget.querySelector<HTMLElement>('button[data-cm-open]'); if (b) onOpen(r.index, b); }}>
                <th scope="row" className="p-0 text-left font-medium">
                  <button type="button" data-cm-open aria-haspopup="dialog" aria-label={`${name} ${monthText(r.month)}${r.current ? ' so far' : ''}: open the CM1 to CM3 breakdown`} onClick={(e) => onOpen(r.index, e.currentTarget)}
                    className="flex min-h-11 w-full flex-col items-start justify-center whitespace-nowrap px-2.5 py-2 text-left font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary max-sm:px-1.5">
                    <span className="text-primary underline decoration-dotted underline-offset-2">{monthText(r.month)}</span>
                    {r.current ? <span className={sub}>so far</span> : r.partial ? <span className={sub}>partial</span> : null}
                  </button>
                </th>
                <td className={CELL}>{money(r.gmv)}<span className={sub}>{fmtPlan('php', r.target)}</span></td>
                <CmCell v={r.actual.cm1} w={r.actual} />
                <CmCell v={r.actual.cm2} w={r.actual} />
                <CmCell v={r.actual.cm3} w={r.actual} target={r.plan.cm3.value} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2.5 text-xs text-muted-foreground">Tap a month to see how its GMV becomes CM1, CM2 and CM3. A line without its typed figures shows waiting, never 0.</p>
    </section>
  );
}
