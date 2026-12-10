'use client';

import {useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition} from 'react';
import {Tooltip} from '@base-ui/react/tooltip';
import {cn} from '@/lib/utils';

// A small segmented filter. Options may carry (owner QA, Nov 30) a colour `dot` (the status it
// filters to), a separate `count` (tabular, so the row doesn't jitter as numbers change), and a
// `hint` shown on hover or focus that says what the option shows. With `tint`, the chosen option
// also wears its dot's colour, for rows where each option is a thing to recognise rather than a
// filter (sheet tabs).
//
// Dec 9 (owner ask: "more modern and aesthetic, a smooth animation, optimistic UI instead of
// snapping"): a soft pill track with one raised pill that slides to the chosen option (house
// switcher motion: transform + width, 300ms, the house ease, interruptible). The pill moves the
// moment you click; the page's own update runs as a transition behind it, so a long list never
// holds the pill back. Same look as the product page's This year | vs last year toggle.

export type SegmentOption<T extends string> = {value: T; label: string; dot?: string; count?: number; hint?: string};

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Props<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  tint?: boolean;
  /** 44px tall buttons, for a control people tap on a phone. */
  touch?: boolean;
  /** The Dec 9 sliding-pill look (Nichido pages). Off: the original boxed look (Zoomy pages, v1.45.0 Nichido-only release). */
  pill?: boolean;
};

export function SegmentedControl<T extends string>({pill = false, ...rest}: Props<T>) {
  return pill ? <PillSegments {...rest} /> : <ClassicSegments {...rest} />;
}

function PillSegments<T extends string>({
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
  // Optimistic: what the control shows can run ahead of `value` until the page catches up.
  const [shown, setShown] = useState<T>(value);
  const [, startTransition] = useTransition();
  useEffect(() => setShown(value), [value]);

  const track = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{x: number; w: number; ready: boolean; animate: boolean}>({x: 0, w: 0, ready: false, animate: false});
  const measure = useCallback(
    (animate: boolean) => {
      const el = track.current?.querySelector<HTMLElement>(`[data-seg="${CSS.escape(shown)}"]`);
      if (!el) return;
      setPill({x: el.offsetLeft, w: el.offsetWidth, ready: true, animate});
    },
    [shown],
  );
  // First placement without motion; every later change slides.
  const placed = useRef(false);
  useIsoLayoutEffect(() => {
    measure(placed.current);
    placed.current = true;
  }, [measure, options]);
  // Counts change and fonts load: keep the pill on its option without animating the correction.
  useEffect(() => {
    const t = track.current;
    if (!t || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(t);
    return () => ro.disconnect();
  }, [measure]);

  const pick = (v: T) => {
    if (v === shown) return;
    setShown(v); // the pill moves now
    startTransition(() => onChange(v)); // the page follows without blocking it
  };

  const active = options.find((o) => o.value === shown);
  const tinted = tint && active?.dot ? active.dot : null;
  const hasHints = options.some((o) => o.hint);

  const group = (
    <div
      ref={track}
      role="group"
      aria-label={ariaLabel}
      className="relative inline-flex isolate rounded-full border border-border/70 bg-muted/55 p-[3px] text-[12.5px]"
    >
      <span
        aria-hidden
        className={cn(
          'absolute top-[3px] bottom-[3px] left-0 -z-10 rounded-full bg-card shadow-[0_1px_2px_rgb(30_25_15/0.08),0_2px_8px_-2px_rgb(30_25_15/0.12)]',
          pill.animate && 'transition-[transform,width,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
          !pill.ready && 'opacity-0',
        )}
        style={{
          transform: `translateX(${pill.x}px)`,
          width: pill.w,
          ...(tinted ? {background: `color-mix(in oklab, ${tinted} 16%, var(--card))`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${tinted} 45%, transparent)`} : null),
        }}
      />
      {options.map((opt) => {
        const on = shown === opt.value;
        const button = (
          <button
            key={opt.value}
            type="button"
            data-seg={opt.value}
            onClick={() => pick(opt.value)}
            aria-pressed={on}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-[5px] font-medium whitespace-nowrap outline-none transition-[color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:active:scale-100',
              touch && 'min-h-11 px-4',
              // Before the pill is placed (first paint), the chosen option carries its own fill.
              !pill.ready && on && 'bg-card shadow-xs',
              on ? 'text-foreground' : 'text-muted-foreground pointer-fine:hover:text-foreground',
            )}
          >
            {opt.dot && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: opt.dot}} />}
            {opt.label}
            {opt.count != null && (
              <span className={cn('tabular-nums transition-colors duration-200', on ? 'text-foreground/60' : 'text-muted-foreground/75')}>{opt.count.toLocaleString('en-US')}</span>
            )}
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

function ClassicSegments<T extends string>({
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
