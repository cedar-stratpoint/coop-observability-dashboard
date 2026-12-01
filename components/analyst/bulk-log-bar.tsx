'use client';

// RET-19: the sticky bar that appears when rows are selected, shared by the Event leads table and (Task 5) the Website CRM
// Customers table. It only knows a count and the buttons; what "Log contact for all" does is the caller's.
import {useEffect, type ReactNode} from 'react';
import {MessageSquarePlus} from 'lucide-react';
import {cn} from '@/lib/utils';
import {BULK_MAX} from '@/src/customer-contacts';

/** The look of a button on the bar (inverted: the bar is foreground on background). Pass to CopyButton's className too. */
export const BULK_BAR_BTN =
  'inline-flex h-8 items-center gap-1.5 rounded-md border border-background/35 bg-transparent px-2.5 text-xs font-medium text-background transition-[background-color,transform] duration-150 hover:bg-background/15 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/60 disabled:opacity-50 motion-reduce:transition-none';

export type BulkLogBarProps = {
  /** How many rows are selected; 0 renders nothing. */
  count: number;
  /** Where the selection comes from, e.g. "from the current filter". */
  scope?: string;
  /** What is being selected, for the region's name ("leads", "customers"). */
  noun?: string;
  onClear: () => void;
  onLog: () => void;
  /** Extra buttons between Clear and the primary one (e.g. Copy IG handles); style them with BULK_BAR_BTN. */
  children?: ReactNode;
  /** The primary button's text. */
  logLabel?: string;
};

export function BulkLogBar({count, scope, noun = 'rows', onClear, onLog, children, logLabel = 'Log contact for all'}: BulkLogBarProps) {
  const visible = count > 0;
  // Tells the toast stack a bar is showing, so on a phone it lifts above the bar instead of covering it (toast-stack.tsx).
  useEffect(() => {
    if (!visible) return;
    document.documentElement.setAttribute('data-bulk-bar', '');
    return () => document.documentElement.removeAttribute('data-bulk-bar');
  }, [visible]);
  if (!visible) return null;
  const tooMany = count > BULK_MAX;
  return (
    <div
      role="region"
      aria-label={`Bulk actions for selected ${noun}`}
      className="sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-foreground px-4 py-3 text-background shadow-lg animate-in fade-in-0 slide-in-from-bottom-2 duration-200 motion-reduce:animate-none max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]"
    >
      <span role="status" aria-live="polite" className="text-xs">
        <strong className="tabular-nums">{count.toLocaleString()}</strong> selected{scope ? ` · ${scope}` : ''}
        {tooMany && <span className="ml-2 font-semibold"> Select up to {BULK_MAX} at a time</span>}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onClear} className={BULK_BAR_BTN}>
          Clear
        </button>
        {children}
        <button
          type="button"
          onClick={onLog}
          disabled={tooMany}
          className={cn(BULK_BAR_BTN, 'border-background bg-background font-semibold text-foreground hover:bg-background/90')}
        >
          <MessageSquarePlus className="size-3.5" aria-hidden />
          {logLabel}
        </button>
      </span>
    </div>
  );
}
