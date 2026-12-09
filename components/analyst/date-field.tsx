'use client';

import {useState} from 'react';
import {Popover} from '@base-ui/react/popover';
import {ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';
import {Calendar} from '@/components/ui/calendar';

// One date, picked on the app's own calendar (Nov 30): the browser's date box opens an unstyled
// system popup (blue "Today", arrows, Clear) that clashes with Coop. Same look and calendar as the
// review's Period field; a tap on a day sets it and closes, "Today" is one tap away.

const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function DateField({
  value,
  onChange,
  labelId,
  allowFuture = true,
  min,
  className,
}: {
  /** YYYY-MM-DD */
  value: string;
  onChange: (iso: string) => void;
  /** The visible label's id, so the button is announced with it. */
  labelId?: string;
  allowFuture?: boolean;
  /** Earliest pickable day, YYYY-MM-DD (a delivery can't arrive before it was sent). */
  min?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const today = todayIso();
  const pick = (iso: string) => {
    if (iso !== value) onChange(iso);
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-labelledby={labelId}
        aria-describedby={labelId ? `${labelId}-value` : undefined}
        className={cn(
          'group inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-background pr-2 pl-2.5 text-sm text-foreground outline-none transition-[border-color,box-shadow,transform] duration-150 ease-out',
          'hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-[0.98] motion-reduce:active:scale-100',
          open && 'border-ring',
          className,
        )}
      >
        <span id={labelId ? `${labelId}-value` : undefined} className="tabular-nums">
          {value ? fmt(value) : 'Pick a date'}
        </span>
        <ChevronDown className={cn('size-3.5 text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={16}>
          <Popover.Popup className="z-50 w-[19.5rem] origin-[var(--transform-origin)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.45)] outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <Calendar
              value={{start: value || null, end: value || null}}
              allowFuture={allowFuture}
              min={min}
              onChange={(next) => {
                // The range calendar starts a new range on a pick; its first day is the date.
                const d = next.start ?? next.end;
                if (d) pick(d);
              }}
            />
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{value === today ? 'Showing today' : value ? `Showing ${fmt(value)}` : ''}</span>
              <button
                type="button"
                onClick={() => pick(today)}
                disabled={value === today || (min != null && today < min)}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium transition-[background-color,transform] duration-150 ease-out hover:bg-muted active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none motion-reduce:active:scale-100"
              >
                Today
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
