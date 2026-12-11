'use client';

import {useState} from 'react';
import {Popover} from '@base-ui/react/popover';
import {PreviewCard} from '@base-ui/react/preview-card';
import {Tooltip} from '@base-ui/react/tooltip';
import {cn} from '@/lib/utils';
import {titleName} from '@/src/goldline-ui';
import type {CycleMath, MonthSource, SoldRow, WatsonsState} from '@/src/goldline-product';
import {countMathAction} from '@/app/stock/(reconcile)/audit/count-math-action';

// "Inventory says" vs "Watsons says" (Dec 9, owner ask): the counts number is worked out from
// the inventory forms, never a sale Watsons rang up. Hovering either number shows where it comes
// from, in plain words, so Justin and his dad can match it against Watsons themselves. Shared by
// the product page's "How many sold" and Reconcile's "0 sold".

const GOOD = 'var(--status-good)';
const WARN = 'var(--status-warn)';
const GREY = 'var(--muted-foreground)';

const POPUP =
  'origin-[var(--transform-origin)] rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_16px_40px_-16px_rgb(0_0_0/0.5)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none';

/** A number that opens its explainer: a dotted underline says "hover me". */
const TRIGGER =
  'rounded-sm font-mono tabular-nums underline decoration-dotted decoration-muted-foreground/50 underline-offset-4 outline-none transition-colors duration-150 pointer-fine:hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring/40 data-[popup-open]:decoration-foreground';

const monthFull = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'});
const pcs = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

// ── Pills ─────────────────────────────────────────────────────────────────────────────────

export type SoldPillKind = 'counts' | 'counts_some' | 'watsons' | 'none' | 'not_loaded' | 'not_linked' | 'lag';

const PILL: Record<SoldPillKind, {label: string; dot: string; hint: string}> = {
  counts: {label: 'From counts', dot: GREY, hint: 'This month’s figure is worked out from the inventory forms, not a sales report.'},
  counts_some: {label: 'From counts', dot: GREY, hint: 'Some stores’ figures are worked out from the inventory forms, the rest come from the Watsons sales file.'},
  watsons: {label: 'Watsons', dot: GOOD, hint: 'This month’s figure comes from the Watsons sales file.'},
  none: {label: 'Watsons: none recorded', dot: WARN, hint: 'Watsons’ file for this month is in, but it has no sale here while the counts show pieces gone.'},
  not_loaded: {label: 'Watsons not in yet', dot: GREY, hint: 'Watsons’ sales file for this month isn’t loaded yet.'},
  not_linked: {label: 'Not linked', dot: GREY, hint: 'This product has no Watsons SKU yet, so there’s nothing to compare. Link it on SKU linking.'},
  lag: {label: 'Delivery may not be counted yet', dot: WARN, hint: 'Stock went up at the next count with nothing delivered, so a delivery was likely not on the shelf yet. The pieces “gone” may still be in the store.'},
};

/** The pills one "How many sold" row wears, in reading order. */
export function soldPills(r: SoldRow): SoldPillKind[] {
  const out: SoldPillKind[] = [];
  if (r.source === 'counts') out.push('counts');
  else if (r.source === 'mixed') out.push('counts_some');
  else if (r.source === 'sales') out.push('watsons');
  if (r.watsonsState === 'none' && (r.counted ?? 0) > 0) out.push('none');
  if (r.watsonsState === 'not_loaded') out.push('not_loaded');
  if (r.watsonsState === 'not_linked') out.push('not_linked');
  if (r.deliveryLag) out.push('lag');
  return out;
}

/** A status pill with a dot and a one-line hint on hover or focus (house rule). Wrap a row's
 *  pills in one <Tooltip.Provider> so moving along them swaps hints at once. */
export function SoldPill({kind}: {kind: SoldPillKind}) {
  const p = PILL[kind];
  const tone = p.dot === GREY ? null : p.dot;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={<span tabIndex={0} />}
        className="inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        style={
          tone
            ? {color: `color-mix(in oklab, ${tone} 72%, var(--foreground))`, background: `color-mix(in oklab, ${tone} 12%, transparent)`, borderColor: `color-mix(in oklab, ${tone} 28%, transparent)`}
            : {color: 'var(--muted-foreground)', borderColor: 'var(--border)'}
        }
      >
        <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{background: p.dot}} />
        {p.label}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={6} className="z-50">
          <Tooltip.Popup className={cn(POPUP, 'max-w-[16rem] rounded-lg px-3 py-2 text-xs leading-relaxed text-pretty data-[instant]:transition-none')}>{p.hint}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function SoldPills({kinds, className}: {kinds: SoldPillKind[]; className?: string}) {
  if (!kinds.length) return null;
  return (
    <Tooltip.Provider delay={250} closeDelay={60}>
      <span className={cn('flex flex-wrap items-center gap-1', className)}>
        {kinds.map((k) => (
          <SoldPill key={k} kind={k} />
        ))}
      </span>
    </Tooltip.Provider>
  );
}

/** Where a month's chart figure came from, in a few words. */
export const sourceWords = (s: MonthSource | null) => (s === 'sales' ? 'Watsons' : s === 'counts' ? 'from counts' : s === 'mixed' ? 'Watsons + counts' : null);

// ── The math ──────────────────────────────────────────────────────────────────────────────

/** One stretch between two counts, as a short worked sum. */
function Stretch({m}: {m: CycleMath}) {
  const rose = m.toOnHand > m.fromOnHand;
  const result = m.skipped ? null : m.change === 0 ? 'nothing gone' : rose ? `${m.change} fewer than expected` : `${pcs(m.change)} gone`;
  return (
    <div className="flex flex-col gap-1.5">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        <dt className="text-muted-foreground">{m.fromDay} count</dt>
        <dd className="text-right font-mono whitespace-nowrap tabular-nums">{m.fromOnHand} on hand</dd>
        <dt className="text-muted-foreground">Delivered</dt>
        <dd className="text-right font-mono whitespace-nowrap tabular-nums">{m.delivered ? `+${m.delivered}` : 'nothing'}</dd>
        <dt className="text-muted-foreground">{m.toDay} count</dt>
        <dd className="text-right font-mono whitespace-nowrap tabular-nums">{m.toOnHand} on hand</dd>
      </dl>
      {m.skipped ? (
        <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
          Stock went up from {m.fromOnHand} to {m.toOnHand} {m.delivered ? 'by more than was delivered' : 'with nothing delivered'}, so this stretch is left out.
        </p>
      ) : (
        <p className="rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-xs tabular-nums">
          {m.fromOnHand} + {m.delivered} − {m.toOnHand} = <span className="font-semibold">{m.change}</span>
          <span className="font-sans text-muted-foreground"> · {result}</span>
        </p>
      )}
      {m.share?.split && (
        <p className="text-[11px] text-muted-foreground">
          This stretch runs into another month, so about {m.share.units} of it counts in {m.share.month} (split by days).
        </p>
      )}
      {m.lag && (
        <p
          className="rounded-md px-2.5 py-1.5 text-xs leading-snug"
          style={{color: `color-mix(in oklab, ${WARN} 75%, var(--foreground))`, background: `color-mix(in oklab, ${WARN} 11%, transparent)`}}
        >
          {m.lag.day} count: back to {m.lag.onHand} with nothing delivered. The {m.delivered} delivered may not have been on the shelf on {m.toDay}.
        </p>
      )}
    </div>
  );
}

/** What Watsons says for the month, as the closing line of the counts explainer. */
function WatsonsLine({state, watsons, month, here = 'here'}: {state: WatsonsState; watsons: number | null; month: string; here?: string}) {
  const name = monthFull(month);
  const text =
    state === 'recorded'
      ? `Watsons recorded ${watsons} sold ${here} in ${name}.`
      : state === 'none'
        ? `Watsons recorded none ${here} in ${name}. Pieces can also leave through a pull-out, transfer, tester, damage or a miscount.`
        : state === 'not_loaded'
          ? `Watsons’ ${name} file isn’t in yet, so there’s nothing to compare.`
          : 'No Watsons SKU yet, so there’s nothing to compare.';
  return <p className="border-t border-border pt-2.5 text-xs leading-snug text-muted-foreground">{text}</p>;
}

function CountsHead() {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-[13px] font-semibold">Worked out from the inventory forms</p>
      <p className="text-[11px] text-muted-foreground">Not a sales report. Last on hand + delivered − this on hand.</p>
    </div>
  );
}

/** The counts explainer for one store: each stretch's sum, then what Watsons says. */
export function CountsMath({math, month, watsonsState, watsons}: {math: CycleMath[]; month: string; watsonsState: WatsonsState; watsons: number | null}) {
  return (
    <div className="flex flex-col gap-3">
      <CountsHead />
      {math.length ? math.map((m, i) => <Stretch key={i} m={m} />) : <p className="text-xs text-muted-foreground">No counts this month to work it out from.</p>}
      <WatsonsLine state={watsonsState} watsons={watsons} month={month} />
    </div>
  );
}

/** The counts explainer for all stores: the stores with the biggest gaps, each with its sum. */
function StoresMath({r}: {r: SoldRow}) {
  const gaps = r.gaps ?? {top: [], more: 0};
  return (
    <div className="flex flex-col gap-3">
      <CountsHead />
      {gaps.top.length ? (
        <ul className="flex flex-col divide-y divide-border/70">
          {gaps.top.map((g) => {
            const sums = g.math.filter((m) => !m.skipped);
            return (
              <li key={g.code} className="flex flex-col gap-0.5 py-1.5 first:pt-0 last:pb-0">
                <span className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate font-medium">{g.name ? titleName(g.name) : `Store ${g.code}`}</span>
                  <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                    Inventory <span className="text-foreground">{g.counted ?? '—'}</span> · Watsons <span className="text-foreground">{g.watsons ?? '—'}</span>
                  </span>
                </span>
                {sums.length > 0 && (
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {sums.map((m) => `${m.fromOnHand} + ${m.delivered} − ${m.toOnHand} = ${m.change}`).join(' · ')}
                    {sums.some((m) => m.lag) && <span style={{color: `color-mix(in oklab, ${WARN} 75%, var(--foreground))`}}> · delivery may not be counted yet</span>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">Every store’s counts match what Watsons recorded.</p>
      )}
      {gaps.more > 0 && <p className="text-[11px] text-muted-foreground">and {gaps.more} more {gaps.more === 1 ? 'store' : 'stores'}. Pick a store to see its counts.</p>}
      <WatsonsLine state={r.watsonsState} watsons={r.watsons} month={r.month} here="across these stores" />
    </div>
  );
}

/** The Watsons explainer: what the month's sales file says for this product. */
function WatsonsMath({r, product, sku, store}: {r: SoldRow; product: string; sku: string | null; store: string | null}) {
  const name = monthFull(r.month);
  const skuText = sku ? ` (SKU ${sku})` : '';
  const where = store ? `at ${store}` : 'at any of these stores';
  const body =
    r.watsonsState === 'recorded'
      ? store
        ? `${pcs(r.watsons ?? 0)} of ${product}${skuText} sold ${where}.`
        : `${pcs(r.watsons ?? 0)} of ${product}${skuText}, added up across the stores in the file.`
      : r.watsonsState === 'none'
        ? `The file is in. It has no sale of ${product}${skuText} ${where}.`
        : r.watsonsState === 'not_loaded'
          ? 'That month’s file isn’t loaded yet. Once it is, its number shows here.'
          : 'This product has no Watsons SKU yet. Link it on SKU linking to compare.';
  const head = r.watsonsState === 'not_linked' ? 'No Watsons SKU' : `From Watsons’ ${name} sales file`;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-[13px] font-semibold">{head}</p>
      <p className="text-xs leading-snug text-muted-foreground">{body}</p>
      {r.differ && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-snug" style={{color: `color-mix(in oklab, ${WARN} 75%, var(--foreground))`}}>
          <span aria-hidden className="mt-1 size-1.5 shrink-0 rounded-full" style={{background: WARN}} />
          The inventory counts say {r.counted}, Watsons says {r.watsons}.
        </p>
      )}
    </div>
  );
}

/** A number that opens an explainer on hover (about 350ms) or on a tap, so a phone reads it too. */
function HoverNumber({label, children, card, className, width = 'w-80'}: {label: string; children: React.ReactNode; card: React.ReactNode; className?: string; width?: string}) {
  return (
    <Popover.Root>
      <Popover.Trigger openOnHover delay={350} closeDelay={100} aria-label={label} className={cn(TRIGGER, className)}>
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="left" align="start" sideOffset={10} collisionPadding={12} className="z-[200]">
          <Popover.Popup className={cn(POPUP, width, 'max-w-[calc(100vw-24px)] p-4 text-left')}>{card}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** "Inventory says" for one row: the number, opening the math. */
export function InventorySays({r, className}: {r: SoldRow; className?: string}) {
  if (r.counted == null) return <span className="font-normal text-muted-foreground">no count</span>;
  const card = r.gaps ? <StoresMath r={r} /> : <CountsMath math={r.math} month={r.month} watsonsState={r.watsonsState} watsons={r.watsons} />;
  return (
    <HoverNumber label={`Inventory says ${r.counted} for ${r.label}: how it's worked out`} card={card} className={cn('text-xs font-semibold', className)}>
      {r.counted.toLocaleString('en-US')}
    </HoverNumber>
  );
}

/** "Watsons says" for one row: the number (or why there's none), opening what the file says.
 *  An amber dot marks any difference from the counts. */
export function WatsonsSays({r, product, sku, store, className}: {r: SoldRow; product: string; sku: string | null; store: string | null; className?: string}) {
  const shown = r.watsonsState === 'not_linked' ? 'not linked' : r.watsonsState === 'not_loaded' ? 'not in yet' : (r.watsons ?? 0).toLocaleString('en-US');
  const isNumber = r.watsons != null;
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {r.differ && <span aria-label="Differs from the counts" className="size-1.5 shrink-0 rounded-full" style={{background: WARN}} />}
      <HoverNumber
        label={`Watsons says ${shown} for ${r.label}: where it comes from`}
        card={<WatsonsMath r={r} product={product} sku={sku} store={store} />}
        width="w-72"
        className={cn(isNumber ? 'text-xs font-semibold' : 'font-sans text-xs font-normal text-muted-foreground', className)}
      >
        {shown}
      </HoverNumber>
    </span>
  );
}

// ── Reconcile ─────────────────────────────────────────────────────────────────────────────

type MathState = {status: 'idle' | 'loading'} | {status: 'done'; counted: number | null; math: CycleMath[]} | {status: 'error'; error: string};

/** Reconcile's "0 sold" (Dec 9): hovering reads the store's counts for that month and shows
 *  what they say, so "Watsons to audit" explains itself. Asked once, on first hover. */
export function ReconSoldHover({company, month, store, item, children}: {company: string | null; month: string; store: string; item: string; children: React.ReactNode}) {
  const [state, setState] = useState<MathState>({status: 'idle'});
  const load = () => {
    if (state.status !== 'idle') return;
    setState({status: 'loading'});
    countMathAction({company, month, store, item})
      .then((res) => setState(res.ok ? {status: 'done', counted: res.result.counted, math: res.result.math} : {status: 'error', error: res.error}))
      .catch(() => setState({status: 'error', error: 'Couldn’t work that out. Please try again.'}));
  };
  return (
    <PreviewCard.Root onOpenChange={(open) => open && load()}>
      <PreviewCard.Trigger
        delay={350}
        closeDelay={100}
        render={<span tabIndex={0} />}
        onFocus={load}
        className="cursor-help rounded-sm underline decoration-dotted decoration-muted-foreground/50 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {children}
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner side="left" align="start" sideOffset={10} collisionPadding={12} className="z-50">
          <PreviewCard.Popup className={cn(POPUP, 'w-80 max-w-[calc(100vw-24px)] p-4 text-left')}>
            {state.status === 'done' ? (
              <div className="flex flex-col gap-3">
                <p className="text-[13px] font-semibold">
                  {state.counted ? `Inventory says ${pcs(state.counted)} left the shelf` : 'What the inventory counts say'}
                </p>
                {state.math.length ? (
                  state.math.map((m, i) => <Stretch key={i} m={m} />)
                ) : (
                  <p className="text-xs text-muted-foreground">No two counts this month to work it out from.</p>
                )}
                <p className="border-t border-border pt-2.5 text-xs leading-snug text-muted-foreground">
                  Worked out from the inventory forms (last on hand + delivered − this on hand). Watsons recorded none here in {monthFull(month)}.
                </p>
              </div>
            ) : state.status === 'error' ? (
              <p className="text-xs text-muted-foreground">{state.error}</p>
            ) : (
              <div className="flex flex-col gap-2" aria-label="Working it out">
                <span className="skel-bone h-3.5 w-48 rounded" />
                <span className="skel-bone h-3 w-full rounded" />
                <span className="skel-bone h-3 w-5/6 rounded" />
              </div>
            )}
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}
