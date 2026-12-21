'use client';

// RET-26: the Event leads Status filter as a checklist, so Wrong IG and other statuses can be left out. Looks like the
// neighbouring FilterSelect fields; the popup is the shared FILTER_POPUP. Tab moves through the boxes, Space ticks, Esc closes.
import {Popover} from '@base-ui/react/popover';
import {ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';
import {FILTER_POPUP} from '@/components/ui/filter-select';
import {STATUS_CHOICES} from '@/src/lead-status-filter';
import type {ContactState} from '@/src/person-identity';
import {stateWord} from '@/src/spin-leads-types';

const BOX = 'size-3.5 cursor-pointer accent-[var(--primary)]';
const ROW = 'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors duration-150 hover:bg-muted';

export function StatusChecklist({
  shown,
  counts,
  onChange,
}: {
  shown: ReadonlySet<ContactState>;
  /** Per status, over every other filter, so each count says what ticking it adds. */
  counts: Readonly<Record<ContactState, number>>;
  onChange: (next: Set<ContactState>) => void;
}) {
  const all = shown.size === STATUS_CHOICES.length;
  const none = STATUS_CHOICES.every((s) => !shown.has(s));
  // A callback ref, so the mark is set again each time the popup mounts.
  const partial = !all && !none;
  const allRef = (el: HTMLInputElement | null) => {
    if (el) el.indeterminate = partial;
  };
  const total = STATUS_CHOICES.reduce((n, s) => n + counts[s], 0);
  const flip = (s: ContactState) => {
    const next = new Set(shown);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    onChange(next);
  };

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span id="status-checklist-label">Status</span>
      <Popover.Root>
        <Popover.Trigger
          aria-labelledby="status-checklist-label status-checklist-value"
          className={cn(
            'inline-flex h-8 items-center gap-2 rounded-lg border bg-background px-2 text-xs text-foreground outline-none select-none',
            'transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.985] motion-reduce:active:scale-100',
            'focus-visible:border-primary data-[popup-open]:border-foreground/30',
            all ? 'border-border' : 'border-primary text-primary',
          )}
        >
          <span id="status-checklist-value" className="tabular-nums">
            {all ? 'All' : `${shown.size} of ${STATUS_CHOICES.length}`}
          </span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50 outline-none">
            <Popover.Popup className={cn(FILTER_POPUP, 'w-56')} aria-label="Statuses to show">
              <label className={cn(ROW, 'font-medium text-foreground')}>
                <input ref={allRef} type="checkbox" checked={all} onChange={() => onChange(all ? new Set() : new Set(STATUS_CHOICES))} className={BOX} />
                <span className="flex-1">All</span>
                <span className="tabular-nums text-muted-foreground">{total.toLocaleString()}</span>
              </label>
              <div className="mx-2 my-1 h-px bg-border" />
              {STATUS_CHOICES.map((s) => (
                <label key={s} className={cn(ROW, shown.has(s) ? 'text-foreground' : 'text-muted-foreground')}>
                  <input type="checkbox" checked={shown.has(s)} onChange={() => flip(s)} className={BOX} />
                  <span className="flex-1">{stateWord(s)}</span>
                  <span className="tabular-nums text-muted-foreground">{counts[s].toLocaleString()}</span>
                </label>
              ))}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
