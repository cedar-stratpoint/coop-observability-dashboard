'use client';

import {Tooltip} from '@base-ui/react/tooltip';
import {cn} from '@/lib/utils';

// A small segmented filter. Options may carry (owner QA, Nov 30) a colour `dot` (the status it
// filters to), a separate `count` (tabular, so the row doesn't jitter as numbers change), and a
// `hint` shown on hover or focus that says what the option shows. Without them it renders as
// before. With `tint`, the chosen option also wears its dot's colour (a soft fill and a matching
// ring), for rows where each option is a thing to recognise rather than a filter (sheet tabs).

export type SegmentOption<T extends string> = {value: T; label: string; dot?: string; count?: number; hint?: string};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  tint = false,
  touch = false,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  tint?: boolean;
  /** 44px tall buttons, for a control people tap on a phone. */
  touch?: boolean;
}) {
  const hasHints = options.some((o) => o.hint);
  const group = (
    <div role="group" aria-label={ariaLabel} className="inline-flex rounded-md border p-0.5 text-xs">
      {options.map((opt) => {
        const on = value === opt.value;
        const tinted = tint && on && opt.dot;
        const button = (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={on}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 font-medium whitespace-nowrap transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100',
              touch && 'min-h-11 px-4',
              on ? 'bg-muted text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
            )}
            style={tinted ? {background: `color-mix(in oklab, ${opt.dot} 16%, var(--card))`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${opt.dot} 45%, transparent)`} : undefined}
          >
            {opt.dot && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: opt.dot}} />}
            {opt.label}
            {opt.count != null && <span className={cn('tabular-nums', on ? 'text-foreground/70' : 'text-muted-foreground/80')}>{opt.count.toLocaleString('en-US')}</span>}
          </button>
        );
        if (!opt.hint) return button;
        return (
          <Tooltip.Root key={opt.value}>
            <Tooltip.Trigger render={button} />
            <Tooltip.Portal>
              <Tooltip.Positioner side="bottom" sideOffset={8} className="z-50">
                <Tooltip.Popup className="max-w-[17rem] origin-[var(--transform-origin)] rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-pretty text-popover-foreground shadow-[0_12px_32px_-12px_rgb(0_0_0/0.4)] transition-[opacity,transform] duration-150 ease-out data-[ending-style]:scale-[0.97] data-[ending-style]:opacity-0 data-[instant]:transition-none data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    {opt.dot && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: opt.dot}} />}
                    {opt.label}
                  </span>
                  <span className="mt-0.5 block text-muted-foreground">{opt.hint}</span>
                </Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        );
      })}
    </div>
  );
  // One provider per control: after the first tooltip opens, moving along the row swaps them at
  // once (no second delay, no re-animation).
  return hasHints ? (
    <Tooltip.Provider delay={350} closeDelay={60}>
      {group}
    </Tooltip.Provider>
  ) : (
    group
  );
}
