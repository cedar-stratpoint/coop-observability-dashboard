'use client';

// One picker for "where is this stock": Office or one event's own pool (per-event
// stock, Dec 6). Shared by Move stock, Add stock, Edit stock and Free taste so the
// places read the same everywhere. Each row carries a status dot (running green,
// upcoming grey, ended with stock amber, Office ink), one short detail line and the
// units there, so the choice explains itself (house rule: no bare option).

import {Select} from '@base-ui/react/select';
import {Check, ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';
import {FILTER_POPUP} from '@/components/ui/filter-select';
import type {StockPlace} from '@/src/pos-event-stock';

export const PLACE_DOT: Record<'office' | 'running' | 'upcoming' | 'ended', string> = {
  office: 'var(--foreground)',
  running: 'var(--status-good)',
  upcoming: 'color-mix(in oklab, var(--muted-foreground) 70%, transparent)',
  ended: 'var(--status-warn)',
};
export const placeDot = (p: Pick<StockPlace, 'kind' | 'state'>): string => PLACE_DOT[p.kind === 'office' ? 'office' : (p.state ?? 'running')];

/** Units text for a picker row: "12 here", "short 3", or nothing when unknown. */
function unitsLabel(n: number | null | undefined): string {
  if (n == null) return '';
  return n < 0 ? `short ${Math.abs(n)}` : `${n.toLocaleString()} here`;
}

const FIELD = cn(
  'group inline-grid h-auto min-h-8 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background py-1 pr-2 pl-2.5 text-left text-sm text-foreground outline-none select-none',
  'transition-[border-color,background-color,box-shadow,transform] duration-150 ease-out',
  'pointer-fine:hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.985] motion-reduce:active:scale-100',
  'data-[popup-open]:border-foreground/30 data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
);

export function PlaceSelect({
  places,
  value,
  onChange,
  unitsAt,
  exclude,
  ariaLabel,
  className,
}: {
  places: StockPlace[];
  value: string;
  onChange: (code: string) => void;
  /** Units of the product in question at a place; omit to show each place's total. */
  unitsAt?: (code: string) => number | null;
  /** A place that can't be picked here (the other end of a move). */
  exclude?: string;
  ariaLabel: string;
  className?: string;
}) {
  const current = places.find((p) => p.code === value) ?? places[0];
  const units = (p: StockPlace) => (unitsAt ? unitsAt(p.code) : p.units);
  return (
    <Select.Root items={places.map((p) => ({value: p.code, label: p.label}))} value={current?.code ?? ''}
      onValueChange={(v) => v != null && String(v) !== value && onChange(String(v))}>
      <Select.Trigger aria-label={ariaLabel} className={cn(FIELD, className)}>
        <span className="flex min-w-0 items-center gap-2">
          {current && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: placeDot(current)}} />}
          <span className="min-w-0">
            <span className="block truncate font-medium">{current?.label ?? 'Pick a place'}</span>
            {current && <span className="block truncate text-[11px] text-muted-foreground">{current.detail}</span>}
          </span>
        </span>
        <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[popup-open]:rotate-180" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-50 outline-none select-none">
          <Select.Popup className={cn(FILTER_POPUP, 'min-w-[max(var(--anchor-width),16rem)]')}>
            <Select.List className="max-h-[min(22rem,var(--available-height))] overflow-y-auto overscroll-contain">
              {places.map((p, i) => {
                const n = units(p);
                const firstEvent = p.kind === 'event' && places[i - 1]?.kind !== 'event';
                return (
                  <div key={p.code}>
                    {firstEvent && <div className="px-2 pt-2 pb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Events</div>}
                    <Select.Item value={p.code} disabled={p.code === exclude}
                      className={cn(
                        'grid cursor-default grid-cols-[1rem_0.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg py-1.5 pr-3 pl-2 text-sm outline-none select-none',
                        'text-foreground/85 transition-colors duration-100 data-[highlighted]:bg-muted data-[highlighted]:text-foreground data-[selected]:font-medium data-[selected]:text-foreground data-[disabled]:opacity-45',
                      )}>
                      <Select.ItemIndicator className="flex"><Check aria-hidden className="size-3.5 text-primary" /></Select.ItemIndicator>
                      <span aria-hidden className="col-start-2 size-2 rounded-full" style={{background: placeDot(p)}} />
                      <span className="col-start-3 min-w-0">
                        <Select.ItemText className="block truncate">{p.label}</Select.ItemText>
                        <span className="block truncate text-[11px] font-normal text-muted-foreground">{p.code === exclude ? 'Already picked on the other side' : p.detail}</span>
                      </span>
                      <span className={cn('col-start-4 font-mono text-[11px] tabular-nums', n != null && n < 0 ? 'text-[var(--status-crit)]' : 'text-muted-foreground')}>{unitsLabel(n)}</span>
                    </Select.Item>
                  </div>
                );
              })}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

/** The default place to sell from or send stock to: the only running event, else the first running one, else Office. */
export function defaultEventPlace(places: StockPlace[]): string {
  return places.find((p) => p.state === 'running')?.code ?? places.find((p) => p.kind === 'event')?.code ?? 'office';
}
