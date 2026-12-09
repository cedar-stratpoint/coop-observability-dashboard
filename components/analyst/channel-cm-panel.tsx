'use client';

import {X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {DialogShell} from './breakdown-modal';
import {fmtPlan} from '@/src/plan-compute';
import {CHANNEL_NAME, fmtMarginPct, monthText, type ChannelId} from '@/src/plan-channel-margin';
import {pctOfGmv, shown, splitThatAddsUp, waitingFor, type ChannelWaterfall, type CmLine, type CmValue} from '@/src/plan-cm3';
import type {MarketplaceSplit} from '@/src/plan-gmv';

// BHR-13: one channel's month from GMV down to CM3 (Syl, 2026-12-04: "click a month" to see which line makes CM3 negative). Opened from a channel
// card's month box or a row of its "See all months" table; read-only for everyone (viewers too). The lines are src/plan-cm3.ts's waterfall, the
// same computation as the worksheet's CM3 row, so they add up to it. A line without its inputs says what to fill, never 0.

const CHANNEL_SUB: Record<ChannelId, string> = {gmv_events: 'POS events', gmv_website: 'Shopify', gmv_marketplace: 'Shopee + Lazada'};

type Row = {line: CmLine; label: React.ReactNode; total?: boolean};
const rows = (ch: ChannelId, w: ChannelWaterfall): Row[] => {
  const name = CHANNEL_NAME[ch];
  return [
    {line: 'gmv', label: ch === 'gmv_website' ? <>GMV <span className="text-muted-foreground">(Shopify gross, before discounts)</span></> : 'GMV'},
    {line: 'productCost', label: <>− product cost <span className="text-muted-foreground">({name} COGS)</span></>},
    {line: 'cm1', label: 'CM1 · gross profit', total: true},
    {line: 'delivery', label: ch === 'gmv_events' ? (w.delivery.absorbed ? <>− events cost <span className="text-muted-foreground">(+ unsplit fees)</span></> : '− events cost') : <>− platform fees + fulfilment <span className="text-muted-foreground">(share by GMV)</span></>},
    {line: 'cm2', label: 'CM2 · after delivery', total: true},
    {line: 'ownAds', label: `− ${name} ad spend`},
    {line: 'shared', label: <>− Content &amp; Socials + Other <span className="text-muted-foreground">(share by GMV)</span></>},
    {line: 'cm3', label: 'CM3 · after marketing', total: true},
  ];
};
/** ₱'000 like the worksheet, minus sign not brackets: 143.0, −29.3. */
export const fmtK = (raw: number) => { const v = shown(raw) as number; return `${v < 0 ? '−' : ''}${Math.abs(v / 1000).toLocaleString('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1})}`; };
const neg = (v: number | null) => (shown(v) ?? 0) < 0;

/** The waterfall lines as a table (also used by tests): label, ₱'000, % of GMV; a waiting line says what to fill in one cell. */
export function CmWaterfallTable({channel, w, split = null}: {channel: ChannelId; w: ChannelWaterfall; /** Marketplace only: GMV by Shopee / Lazada. */ split?: MarketplaceSplit | null}) {
  const gmv = w.gmv.value;
  // v1.42.0: Shopee and Lazada under Marketplace GMV (the GMV only, not the cost lines), only when they add up to the GMV shown.
  const parts = channel === 'gmv_marketplace' ? splitThatAddsUp(gmv, split) : null;
  // GMV and each cost line name what they wait for; a subtotal (CM1, CM2, CM3) waits for the lines above it, so it just says waiting.
  const waitText = (v: CmValue, total?: boolean) => (total || !v.missing.length ? 'waiting' : `waiting, ${waitingFor(v.missing)}`);
  return (
    <table className="mt-3 w-full border-collapse text-[13.5px] tabular-nums" data-testid="cm-waterfall">
      <thead>
        <tr className="text-[11px] text-muted-foreground">
          <th scope="col" className="py-1 text-left font-medium">₱&apos;000</th>
          <th scope="col" className="py-1 pl-2 text-right font-medium">actual</th>
          <th scope="col" className="py-1 pl-2 text-right font-medium">% of GMV</th>
        </tr>
      </thead>
      <tbody>
        {rows(channel, w).map((r) => {
          const v = w[r.line];
          const pct = r.line === 'gmv' ? (v.value !== null && v.value > 0 ? 100 : null) : pctOfGmv(shown(v.value), gmv);
          const row = (
            <tr key={r.line} data-cm-line={r.line} className={cn('border-t border-border', r.total && 'font-semibold')}>
              <th scope="row" className={cn('py-1.5 pr-2 text-left', r.total ? 'font-semibold' : 'pl-2.5 font-normal')}>{r.label}</th>
              {v.value === null
                ? <td colSpan={2} className="py-1.5 pl-2 text-right text-[12.5px] font-normal text-muted-foreground">{waitText(v, r.total)}</td>
                : <>
                    <td className={cn('whitespace-nowrap py-1.5 pl-2 text-right', r.total && neg(v.value) && 'text-[var(--status-crit)]')}>{fmtK(v.value)}</td>
                    <td className={cn('whitespace-nowrap py-1.5 pl-2 text-right font-normal text-muted-foreground', r.total && neg(v.value) && 'text-[var(--status-crit)]')}>{pct === null ? '—' : fmtMarginPct(pct)}</td>
                  </>}
            </tr>
          );
          if (r.line !== 'gmv' || !parts) return row;
          return [row, ...(['shopee', 'lazada'] as const).map((ch) => {
            const v = parts[ch];
            return (
              <tr key={ch} data-cm-split={ch} className="text-[12.5px] text-muted-foreground">
                <th scope="row" className="py-1 pl-5 pr-2 text-left font-normal">{ch === 'shopee' ? 'Shopee' : 'Lazada'}</th>
                {v === null
                  ? <td colSpan={2} className="py-1 pl-2 text-right">—</td>
                  : <>
                      <td className="whitespace-nowrap py-1 pl-2 text-right">{fmtK(v)}</td>
                      <td className="whitespace-nowrap py-1 pl-2 text-right">{(() => { const p = pctOfGmv(v, gmv); return p === null ? '—' : fmtMarginPct(p); })()}</td>
                    </>}
              </tr>
            );
          })];
        })}
      </tbody>
    </table>
  );
}

/** The panel: title, what the month is (so far / partial), the waterfall, the CM3 target, and the way into the worksheet's CM3 row. */
export function ChannelCmPanel({channel, month, current, actual, target, split = null, onClose, onOpenPnl}: {channel: ChannelId; month: string; current: boolean; actual: ChannelWaterfall; target: ChannelWaterfall; /** Marketplace only: this month's GMV by Shopee / Lazada (shown when it adds up). */ split?: MarketplaceSplit | null; onClose: (refocus: boolean) => void; onOpenPnl: () => void}) {
  const partial = actual.gmv.partial || actual.cm3.partial;
  const tag = monthText(month);
  const sub = [CHANNEL_SUB[channel], current ? `${tag.split(' ')[0]} so far` : '', partial ? `partial: some ${tag.split(' ')[0]} figures are not complete yet` : ''].filter(Boolean).join(' · ');
  const t = shown(target.cm3.value);
  return (
    <DialogShell onClose={onClose} labelledBy="cm-title" testId="cm-panel">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="cm-title" className="font-serif text-[22px] font-normal leading-tight">{CHANNEL_NAME[channel]} · {tag}</h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground" data-testid="cm-panel-sub">{sub}</p>
        </div>
        <button type="button" aria-label="Close" onClick={() => onClose(true)} className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary max-md:size-11"><X className="size-4" aria-hidden /></button>
      </div>
      <CmWaterfallTable channel={channel} w={actual} split={split} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-2.5 text-[13px]">
        <span className="tabular-nums text-muted-foreground" data-testid="cm-target">CM3 target <b className={cn('font-semibold text-foreground', neg(t) && 'text-[var(--status-crit)]')}>{t === null ? 'not set' : fmtPlan('php', t)}</b></span>
        <button type="button" onClick={onOpenPnl} data-testid="cm-open-pnl" className="inline-flex min-h-11 items-center rounded-md px-1 font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary">Open in the P&amp;L ›</button>
      </div>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">Platform fees, fulfilment, Content &amp; Socials and Other are one typed number each, so each channel takes a share by its GMV (Events carries its own events cost). The three channels add up to the P&amp;L&apos;s CM1, CM2 and CM3.</p>
      {channel === 'gmv_website' && <p className="mt-1 text-xs leading-snug text-muted-foreground" data-testid="cm-basis">CM lines start from GMV, like the P&amp;L. The card&apos;s net and margin start from net revenue.</p>}
    </DialogShell>
  );
}
