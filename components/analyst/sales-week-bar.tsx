'use client';

// Sales week filter bar (SALES-WEEK-01, W1; owner's v9 mock `.fbar`): a sticky card with ‹ [Week ▾] › and a one-select channel control.
// The Week menu lists the archived weeks newest first plus "Custom range…" (the date-range view). Links come from src/sales-week-nav.ts,
// so every week link names its week (no week in the link means All time). Replaces the shell's period switcher and the channel chips
// on this view.
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Select} from '@base-ui/react/select';
import {RadioGroup} from '@base-ui/react/radio-group';
import {Radio} from '@base-ui/react/radio';
import {AlertTriangle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight} from 'lucide-react';
import {cn} from '@/lib/utils';
import {customRangeHref, salesWeekHref, weekNeighbours, type ChannelChoice, type WeekOption} from '../../src/sales-week-nav';

const CHOICES: {value: ChannelChoice; label: string}[] = [
  {value: 'all', label: 'All channels'},
  {value: 'shopee', label: 'Shopee'},
  {value: 'lazada', label: 'Lazada'},
  {value: 'website', label: 'Website'},
  {value: 'offline', label: 'Offline'},
];
const CUSTOM = '__custom';

// Shared press feel (Emil: scale on :active, transform-only transition, custom ease-out).
const PRESS = 'transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:not-disabled:scale-[0.97] outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
const ARROW = cn(PRESS, 'grid h-13 w-11 shrink-0 place-items-center rounded-[10px] border border-border bg-card text-foreground hover:not-disabled:bg-accent disabled:cursor-default disabled:opacity-30');

export function SalesWeekBar({weeks, current, currentLabel, channel, onChannel, shopeeBehind}: {
  weeks: WeekOption[];
  /** The week on screen (`window_from`). */
  current: string;
  /** Its label, used when the period is not in `weeks` (e.g. a month). */
  currentLabel: string;
  channel: ChannelChoice;
  onChannel: (c: ChannelChoice) => void;
  /** Shopee is missing finished days (the "Behind" tag; the W2 sync strip under the bar says how many days). */
  shopeeBehind?: boolean;
}) {
  const router = useRouter();
  const {prev, next} = weekNeighbours(weeks, current);
  const here = weeks.find((w) => w.from === current);
  const label = here?.label ?? currentLabel;
  const newest = weeks[0]?.from;
  // "Custom range…" opens the date-range view on the days on screen.
  const rangeDays = here ?? weeks[0];

  const go = (href: string) => router.push(href, {scroll: false});

  return (
    <div className="sticky top-[calc(3.5rem+0.75rem)] z-20 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border bg-card p-2.5 shadow-[0_8px_20px_-14px_rgb(27_26_22_/_0.25)]">
      <div className="flex min-w-0 items-center gap-1 max-md:w-full">
        <StepLink week={prev} channel={channel} dir="prev" />

        <Select.Root
          value={current}
          modal={false}
          onValueChange={(v) => {
            if (v === CUSTOM) {
              if (rangeDays) go(customRangeHref(rangeDays, channel));
            } else if (typeof v === 'string' && v !== current) go(salesWeekHref(v, channel));
          }}
        >
          <Select.Trigger
            aria-label={`Week: ${label}. Choose a week`}
            className={cn(
              PRESS,
              'flex h-13 min-w-0 items-center gap-3 rounded-[10px] border-[1.5px] border-primary bg-accent px-4 text-left text-accent-foreground hover:bg-[color-mix(in_oklab,var(--accent)_80%,var(--primary))] max-md:flex-1 max-md:gap-2 max-md:px-2.5',
            )}
          >
            <CalendarDays className="size-[18px] shrink-0" aria-hidden />
            <span className="flex min-w-0 flex-col">
              <span className="text-[11px] font-semibold leading-tight text-primary">Week</span>
              <span className="truncate text-lg font-semibold leading-tight tabular-nums text-foreground max-md:text-[15px]">{label}</span>
            </span>
            <Select.Icon className="ml-1 shrink-0 max-md:ml-auto">
              <ChevronDown className="size-4 transition-transform duration-150 in-data-popup-open:rotate-180" aria-hidden />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner side="bottom" align="start" sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none">
              <Select.Popup className="min-w-[var(--anchor-width)] origin-[var(--transform-origin)] rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_12px_32px_-12px_rgb(27_26_22_/_0.25)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0">
                <Select.List className="max-h-[min(22rem,var(--available-height))] overflow-y-auto">
                  {weeks.map((w) => (
                    <Select.Item
                      key={w.from}
                      value={w.from}
                      className="flex min-h-11 cursor-default items-center justify-between gap-4 whitespace-nowrap rounded-md px-2.5 text-sm tabular-nums outline-none select-none data-highlighted:bg-accent data-selected:bg-accent data-selected:font-semibold"
                    >
                      <Select.ItemText>{w.label}</Select.ItemText>
                      {w.from === newest && <span className="text-xs font-normal text-muted-foreground">Latest</span>}
                    </Select.Item>
                  ))}
                <Select.Separator className="mx-1 my-1 h-px bg-border" />
                <Select.Item
                  value={CUSTOM}
                  disabled={!rangeDays}
                  className="flex min-h-11 cursor-default items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <Select.ItemText>Custom range…</Select.ItemText>
                </Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>

        <StepLink week={next} channel={channel} dir="next" />
      </div>

      {/* One select-one control (owner: "show me one channel"). Scrolls sideways on a phone rather than wrapping. */}
      <RadioGroup
        aria-label="Channel"
        value={channel}
        onValueChange={(v) => onChannel(v as ChannelChoice)}
        className="flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-border bg-card p-[3px] [scrollbar-width:none] max-md:w-full [&::-webkit-scrollbar]:hidden"
      >
        {CHOICES.map((c) => (
          <Radio.Root
            key={c.value}
            value={c.value}
            nativeButton
            render={<button type="button" />}
            className={cn(
              PRESS,
              'inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground data-checked:bg-foreground data-checked:text-background',
            )}
          >
            {c.label}
            {c.value === 'shopee' && shopeeBehind && (
              <span title="Shopee is missing finished days. Sync them from the card below." className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-bg)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[color-mix(in_oklab,var(--amber-fg)_55%,var(--foreground))]">
                <AlertTriangle className="size-2.5" aria-hidden />
                Behind
              </span>
            )}
          </Radio.Root>
        ))}
      </RadioGroup>
    </div>
  );
}

/** ‹ / › : a link to the neighbouring week, or a disabled button at the end of the archive. */
function StepLink({week, channel, dir}: {week: WeekOption | null; channel: ChannelChoice; dir: 'prev' | 'next'}) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  const name = dir === 'prev' ? 'Previous week' : 'Next week';
  if (!week) {
    return (
      <button type="button" disabled aria-label={name} className={ARROW}>
        <Icon className="size-5" aria-hidden />
      </button>
    );
  }
  return (
    <Link href={salesWeekHref(week.from, channel)} scroll={false} aria-label={`${name}: ${week.label}`} className={ARROW}>
      <Icon className="size-5" aria-hidden />
    </Link>
  );
}
