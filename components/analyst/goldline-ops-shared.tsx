'use client';

import {usePathname, useRouter} from 'next/navigation';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {cn} from '@/lib/utils';
import type {ItemMovement} from '@/src/goldline-movement';

// Small shared pieces for the Goldline stock pages (Inventory counts / forecast,
// Action Feed, Health): the store picker and the Counts | Forecast tabs.

export const fmtDay = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}) : '—';
export const fmtRange = (start: string, end: string) => `${fmtDay(start)} to ${fmtDay(end)}, ${end.slice(0, 4)}`;
export const peso = (n: number) => `₱${Math.round(n).toLocaleString('en-US')}`;
/** Movement status (Stock forecast, product page): label, tone, sort rank. */
export const MOVEMENT_STATUS: Record<ItemMovement['status'], {label: string; tone: string | null; rank: number}> = {
  out: {label: 'Out', tone: 'var(--status-crit)', rank: 0},
  reorder: {label: 'Reorder', tone: 'var(--status-warn)', rank: 1},
  watch: {label: 'Within a cycle', tone: 'var(--status-warn)', rank: 2},
  healthy: {label: 'Healthy', tone: 'var(--status-good)', rank: 3},
  no_history: {label: 'Needs 2 counts', tone: null, rank: 4},
  not_counted: {label: 'Not counted', tone: null, rank: 5},
};
export const compactPeso = (n: number) => `₱${new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1}).format(n)}`;

export function StorePicker({
  stores,
  value,
  allLabel,
  param = 'store',
}: {
  stores: Array<{code: string; name: string | null}>;
  value: string | null; // null = all stores (when allLabel is given)
  allLabel?: string;
  param?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // The styled, searchable combobox (Nov 30, owner): 325 stores in a native list was a long
  // scroll; typing a code or a name narrows it.
  const options = [
    ...(allLabel ? [{value: '', label: allLabel}] : []),
    ...stores.map((s) => ({value: s.code, label: s.name ? `${s.code} · ${s.name}` : `Store ${s.code}`})),
  ];
  return (
    <SearchableSelect
      ariaLabel="Store"
      value={value ?? ''}
      options={options}
      placeholder={allLabel ?? 'Pick a store'}
      searchPlaceholder="Store code or name"
      className="h-8 w-64 py-0 max-sm:w-full"
      // A store is a filter on this page, not a step: replace, so Back leaves the page instead of
      // walking back through every store you looked at.
      onChange={(v) => {
        // Keep the page's other params (its filters) and change only the store.
        const q = new URLSearchParams(window.location.search);
        if (v) q.set(param, v);
        else q.delete(param);
        q.delete('page');
        router.replace(q.size ? `${pathname}?${q}` : pathname, {scroll: false});
      }}
    />
  );
}

export function ToneChip({tone, children}: {tone: string | null; children: React.ReactNode}) {
  return (
    <span
      className={cn('inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap', !tone && 'bg-muted text-muted-foreground')}
      style={
        tone
          ? {color: `color-mix(in oklab, ${tone} 72%, var(--foreground))`, background: `color-mix(in oklab, ${tone} 14%, transparent)`}
          : undefined
      }
    >
      {children}
    </span>
  );
}
