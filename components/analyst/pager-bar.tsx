'use client';

import {useCallback, useEffect, useState} from 'react';
import {cn} from '@/lib/utils';
import {Pagination} from '@/components/analyst/pagination';

// The one pagination footer (owner QA, Nov 30: pagers sat left, centre or right depending on the
// page, and only two tables let you pick a page size). Every paged list ends with this bar: on the
// left what you're seeing ("1 to 20 of 148") and how many per page; on the right the page
// numbers, always in the same place. All numbers are tabular so nothing shifts as they change.
// The Uploads tiles keep their fixed 12 a page (no size picker); every other list offers 10, 20,
// 50 or 100, remembered per list in this browser.

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** A list's page size, remembered per list (`key`) in this browser. */
export function usePageSize(key: string, initial: number = DEFAULT_PAGE_SIZE): [number, (n: number) => void] {
  const storeKey = `coop:page-size:${key}`;
  const [size, setSize] = useState(initial);
  useEffect(() => {
    try {
      const v = Number(window.localStorage.getItem(storeKey));
      if ((PAGE_SIZES as readonly number[]).includes(v)) setSize(v);
    } catch {
      /* blocked storage: the default */
    }
  }, [storeKey]);
  const change = useCallback(
    (n: number) => {
      setSize(n);
      try {
        window.localStorage.setItem(storeKey, String(n));
      } catch {
        /* ignore */
      }
    },
    [storeKey],
  );
  return [size, change];
}

export function PagerBar({
  page,
  pageCount,
  total,
  size,
  onPage,
  hrefFor,
  onSize,
  noun,
  label = 'Pages',
  inset = false,
  className,
}: {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  total: number;
  size: number;
  onPage?: (p: number) => void;
  /** For server-paged lists: a link per page instead of onPage. */
  hrefFor?: (p: number) => string;
  /** Omit to hide the size picker (the Uploads tiles). */
  onSize?: (n: number) => void;
  /** What a row is ("flags", "stores"), after the range. */
  noun?: string;
  label?: string;
  /** As a card's footer: a top rule, a faint fill and the card's padding. */
  inset?: boolean;
  className?: string;
}) {
  // Nothing to page and nothing to pick: no bar at all.
  if (total <= (onSize ? PAGE_SIZES[0] : size) && pageCount <= 1) return null;
  const from = total ? (page - 1) * size + 1 : 0;
  const to = Math.min(total, page * size);
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-5 gap-y-3',
        inset ? 'border-t border-border bg-muted/25 px-4 py-2.5 sm:px-5' : 'pt-1',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <p className="text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">
            {from.toLocaleString('en-US')} to {to.toLocaleString('en-US')}
          </span>{' '}
          of {total.toLocaleString('en-US')}
          {noun ? ` ${noun}` : ''}
        </p>
        {onSize && <PerPage value={size} onChange={onSize} />}
      </div>
      <Pagination variant="segmented" page={page} pageCount={pageCount} onPage={onPage} hrefFor={hrefFor} label={label} className="ml-auto" />
    </div>
  );
}

function PerPage({value, onChange}: {value: number; onChange: (n: number) => void}) {
  return (
    <div role="group" aria-label="Rows per page" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>Per page</span>
      <div className="inline-flex gap-0.5 rounded-xl bg-muted/70 p-1 ring-1 ring-border/70 ring-inset">
        {PAGE_SIZES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={value === s}
            onClick={() => onChange(s)}
            className={cn(
              'h-7 min-w-8 rounded-lg px-2 font-medium tabular-nums transition-[color,background-color,box-shadow,transform] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.97] motion-reduce:transition-none',
              value === s ? 'bg-background text-foreground shadow-sm ring-1 ring-border/60' : 'hover:bg-background/60 hover:text-foreground',
            )}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
