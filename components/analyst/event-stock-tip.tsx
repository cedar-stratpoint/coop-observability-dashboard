'use client';

// Hover on an Event stock figure (Inventory's Event column, the product page's
// Stock card): how many of this product are at each event. Owner, Dec 14: since
// every event has its own pool, the one Event number needs "a hover tooltip
// showing the count for each running event". Lines come from eventStockLines,
// so they always add up to the figure they explain. Put it inside a
// Tooltip.Provider (one per table, so moving down the column swaps at once).

import {Tooltip} from '@base-ui/react/tooltip';
import {cn} from '@/lib/utils';
import {unitsText, type EventStockLine} from '@/src/pos-event-stock';
import {placeDot} from './place-select';

const POPUP = 'w-max min-w-[10.5rem] max-w-[15rem] origin-[var(--transform-origin)] rounded-lg border border-border bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none';

/** The figure the hover explains: a dotted underline says "hover me" without looking like a button. */
export const TIP_CUE = 'cursor-help rounded-sm underline decoration-muted-foreground/45 decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

export function EventStockTip({lines, eventTotal, office, children, side = 'top', align = 'center'}: {
  lines: EventStockLine[];
  eventTotal: number;
  /** Shown above the events when the figure is the whole stock (product page). */
  office?: number;
  children: React.ReactElement;
  side?: 'top' | 'bottom' | 'right';
  align?: 'start' | 'center';
}) {
  if (lines.length === 0) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} align={align} sideOffset={8} className="z-50">
          <Tooltip.Popup className={POPUP}>
            {office != null && (
              <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-border pb-2">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="size-1.5 rounded-full" style={{background: placeDot({kind: 'office', state: null})}} />
                  Office
                </span>
                <Units n={office} />
              </div>
            )}
            <div className="mb-1.5 flex items-baseline justify-between gap-3 font-medium">
              <span>At events</span>
              <Units n={eventTotal} />
            </div>
            <ul className="flex flex-col gap-1.5">
              {lines.map((l) => (
                <li key={l.place?.code ?? 'other'} className="flex items-start justify-between gap-5">
                  <span className="flex min-w-0 items-start gap-1.5">
                    <span aria-hidden className="mt-[0.4rem] size-1.5 shrink-0 rounded-full" style={{background: l.place ? placeDot(l.place) : 'var(--muted-foreground)'}} />
                    <span className="min-w-0">
                      <span className="block truncate">{l.place?.label ?? 'Not tied to an event'}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{l.place?.detail ?? 'Old shared event stock'}</span>
                    </span>
                  </span>
                  <Units n={l.units} warn={l.place?.state === 'ended' && l.units > 0} quiet={l.units === 0} />
                </li>
              ))}
            </ul>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function Units({n, warn, quiet}: {n: number; warn?: boolean; quiet?: boolean}) {
  return (
    <span className={cn('shrink-0 font-medium tabular-nums',
      n < 0 ? 'text-[var(--status-crit)]' : warn ? 'text-[var(--status-warn)]' : quiet ? 'text-muted-foreground' : 'text-foreground')}>
      {unitsText(n)}
    </span>
  );
}
