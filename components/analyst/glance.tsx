'use client';

// Glanceable pieces for Restock's Inputs and Hit or miss tabs (owner, Dec 9: "too wordy… the user
// won't read this… make it understood by just looking at it", and "hover animations that provide
// tooltips and guides"). One proportion bar instead of a row of cards, small facts that explain
// themselves on hover, and a text-labelled guide popover for the longer "why".
//
// Motion: the bar grows in once from the left when it first renders (450ms, house ease); on hover
// the other segments dim so the one under the pointer reads alone (150ms opacity), pointer devices
// only. Reduced motion: no growth, the dimming stays (it is a fade, not movement).

import {Popover} from '@base-ui/react/popover';
import {Tooltip} from '@base-ui/react/tooltip';
import {Info} from 'lucide-react';
import {Hint} from '@/components/analyst/goldline-combo-chart';
import {cn} from '@/lib/utils';

export type Segment = {
  key: string;
  value: number;
  color: string;
  label: string;
  hint: React.ReactNode;
  /** The key's figure, when it isn't the raw value (₱2.4M for a peso amount). */
  display?: string;
  /** Hatched, for a second shade of the same meaning (rejected next to edited). */
  hatch?: boolean;
  onClick?: () => void;
};

const fill = (s: Segment) => (s.hatch ? `repeating-linear-gradient(45deg, ${s.color} 0 2px, var(--miss-soft) 2px 5px)` : s.color);

/** One bar split into its parts, to scale. Each part is a button: hover or focus says what it is. */
export function SplitBar({segments, label, className}: {segments: Segment[]; label: string; className?: string}) {
  const shown = segments.filter((s) => s.value > 0);
  return (
    <Tooltip.Provider delay={250} closeDelay={60}>
      <div
        role="group"
        aria-label={label}
        className={cn(
          'group/bar flex w-full origin-left gap-[3px] transition-transform duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-x-0 motion-reduce:transition-none',
          className,
        )}
      >
        {shown.map((s) => (
          <Hint key={s.key} hint={s.hint}>
            <button
              type="button"
              aria-label={`${s.label}: ${s.value.toLocaleString('en-US')}`}
              onClick={s.onClick}
              style={{flexGrow: s.value, flexBasis: 0, background: fill(s), backgroundClip: 'content-box'}}
              className={cn(
                // 20px hit area around a 12px bar (content-box background).
                'h-5 min-w-2 py-1 outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] first:rounded-l-full last:rounded-r-full [&]:rounded-[4px]',
                'focus-visible:ring-2 focus-visible:ring-ring',
                'pointer-fine:group-hover/bar:opacity-40 pointer-fine:hover:!opacity-100 pointer-fine:hover:scale-y-[1.3]',
                s.onClick ? 'cursor-pointer active:scale-y-110' : 'cursor-default',
              )}
            />
          </Hint>
        ))}
        {shown.length === 0 && <span className="h-3 my-1 w-full rounded-full bg-muted" />}
      </div>
    </Tooltip.Provider>
  );
}

/** The key under a SplitBar: a dot, a figure and a word per part. */
export function BarKey({segments, className}: {segments: Segment[]; className?: string}) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {segments.map((s) => {
        const body = (
          <>
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: fill(s)}} />
            <span className="font-medium text-foreground tabular-nums">{s.display ?? s.value.toLocaleString('en-US')}</span> {s.label}
          </>
        );
        return (
          <li key={s.key}>
            {s.onClick ? (
              <button
                type="button"
                onClick={s.onClick}
                className="inline-flex items-center gap-1.5 rounded-sm underline-offset-4 outline-none transition-transform duration-150 hover:underline focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100"
              >
                {body}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A small figure with its label, explained on hover or focus. */
export function Fact({label, value, sub, hint, tone, className}: {label: string; value: React.ReactNode; sub?: React.ReactNode; hint: React.ReactNode; tone?: string; className?: string}) {
  return (
    <Hint hint={hint}>
      <button
        type="button"
        className={cn(
          'flex min-w-0 cursor-help flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring pointer-fine:hover:bg-muted/50',
          className,
        )}
      >
        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
        <span className="font-heading text-2xl font-semibold tabular-nums" style={tone ? {color: tone} : undefined}>
          {value}
        </span>
        {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
      </button>
    </Hint>
  );
}

/** A worded "ⓘ How it works" that opens a guide on hover or tap (phones too) and stays open while read. */
export function GuidePop({label, children, className, align = 'start'}: {label: string; children: React.ReactNode; className?: string; align?: 'start' | 'end'}) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={200}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:text-foreground',
          className,
        )}
      >
        <Info className="size-3.5" aria-hidden />
        <span className="underline decoration-dotted underline-offset-4">{label}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align={align} sideOffset={6} collisionPadding={8} className="z-[200]">
          <Popover.Popup className="w-80 max-w-[calc(100vw-16px)] origin-[var(--transform-origin)] rounded-xl border bg-popover p-4 text-left text-xs leading-relaxed text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A to-scale list for a guide: label, figure and a thin bar per row. */
export function ScaleList({rows, of}: {rows: {key: string; label: string; value: number; hint?: string; color?: string}[]; of: number}) {
  const max = Math.max(1, of);
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-medium text-foreground">{r.label}</span>
            <span className="tabular-nums text-foreground">{r.value.toLocaleString('en-US')}</span>
          </span>
          <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full" style={{width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color ?? 'var(--status-warn)'}} />
          </span>
          {r.hint && <span className="text-muted-foreground">{r.hint}</span>}
        </li>
      ))}
    </ul>
  );
}
