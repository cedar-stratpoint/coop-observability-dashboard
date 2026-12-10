'use client';

// Sales filter bar (SALES-WEEK-01, W1; owner's v9 mock `.fbar`): a sticky card with ‹ [Week ▾] › and a one-select channel control.
// The menu lists All time, the archived weeks newest first and "Custom range…" (a calendar under the trigger). W6: the range view (All
// time, custom dates) uses the same bar as a Period control; ‹ › step a custom span by its length and are hidden on All time. Links come
// from src/sales-week-nav.ts, so every week link names its week. Replaces the shell's period switcher and the channel chips on Sales.
import {useRef, useState} from 'react';
import Link from 'next/link';
import {Select} from '@base-ui/react/select';
import {Popover} from '@base-ui/react/popover';
import {RadioGroup} from '@base-ui/react/radio-group';
import {Radio} from '@base-ui/react/radio';
import {CalendarDays, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle} from 'lucide-react';
import {cn} from '@/lib/utils';
import {allTimeHref, customRangeHref, salesWeekHref, weekNeighbours, type ChannelChoice, type WeekOption} from '../../src/sales-week-nav';
import {CustomRangePanel, type RangePick} from './custom-range-picker';
import {useSalesNav} from './sales-nav-pending';

const CHOICES: {value: ChannelChoice; label: string}[] = [
  {value: 'all', label: 'All channels'},
  {value: 'shopee', label: 'Shopee'},
  {value: 'lazada', label: 'Lazada'},
  {value: 'website', label: 'Website'},
  {value: 'offline', label: 'Offline'},
];
const CUSTOM = '__custom';
const ALL = '__all';
const SPAN = '__span';

/** A neighbouring period for ‹ ›: where it goes and what it is called. */
export type Step = {href: string; label: string};
/** The range view's period (All time, or picked dates) instead of a week. */
export interface RangePeriod {
  all: boolean;
  /** "All time" or "Nov 1 to Nov 30, 2026". */
  label: string;
  /** The dates on screen (the calendar starts from them); null on All time. */
  days: {fromDay: string; toDay: string} | null;
  prev: Step | null;
  next: Step | null;
}

// Shared press feel (Emil: scale on :active, transform-only transition, custom ease-out).
const PRESS = 'transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:not-disabled:scale-[0.97] outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
const ITEM = 'flex min-h-11 cursor-default items-center justify-between gap-4 whitespace-nowrap rounded-md px-2.5 text-sm tabular-nums outline-none select-none data-highlighted:bg-accent data-selected:bg-accent data-selected:font-semibold';
const ARROW = cn(PRESS, 'grid h-13 w-11 shrink-0 place-items-center rounded-[10px] border border-border bg-card text-foreground hover:not-disabled:bg-accent disabled:cursor-default disabled:opacity-30');

export function SalesWeekBar({weeks, current, currentLabel, channel, onChannel, shopeeBehind, range, bounds}: {
  weeks: WeekOption[];
  /** The week on screen (`window_from`); ignored when `range` is given. */
  current: string;
  /** Its label, used when the period is not in `weeks` (e.g. a month). */
  currentLabel: string;
  channel: ChannelChoice;
  onChannel: (c: ChannelChoice) => void;
  /** Shopee is missing finished days (the "Behind" tag; the W2 sync strip under the bar says how many days). */
  shopeeBehind?: boolean;
  /** The range view: the Period on screen instead of a week. */
  range?: RangePeriod;
  /** First day with data and today: "Custom range…" opens a calendar. Without it, it opens the range view on the week's days. */
  bounds?: {min: string; max: string};
}) {
  const {pending, go} = useSalesNav();
  const neighbours = weekNeighbours(weeks, current);
  const here = range ? undefined : weeks.find((w) => w.from === current);
  const prev: Step | null = range ? range.prev : neighbours.prev && {href: salesWeekHref(neighbours.prev.from, channel), label: neighbours.prev.label};
  const next: Step | null = range ? range.next : neighbours.next && {href: salesWeekHref(neighbours.next.from, channel), label: neighbours.next.label};
  const label = range ? range.label : (here?.label ?? currentLabel);
  const caption = range ? 'Period' : 'Week';
  const unit = range ? 'period' : 'week';
  const value = range ? (range.all ? ALL : SPAN) : current;
  const newest = weeks[0]?.from;
  // "Custom range…" starts from the days on screen.
  const days = range ? range.days : (here ?? weeks[0] ?? null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [calendar, setCalendar] = useState(false);

  const pick = (p: RangePick) => {
    setCalendar(false);
    go(p === 'all' ? allTimeHref(channel) : customRangeHref({fromDay: p.from, toDay: p.to}, channel));
  };

  return (
    <div className="sticky top-[calc(3.5rem+0.75rem)] z-20 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border bg-card p-2.5 shadow-[0_8px_20px_-14px_rgb(27_26_22_/_0.25)]">
      <div className="flex min-w-0 items-center gap-1 max-md:w-full">
        {!range?.all && <StepLink step={prev} dir="prev" unit={unit} go={go} />}

        <Select.Root
          value={value}
          modal={false}
          onValueChange={(v) => {
            if (v === CUSTOM) {
              if (bounds) setCalendar(true);
              else if (days) go(customRangeHref(days, channel));
            } else if (v === ALL) {
              if (!range?.all) go(allTimeHref(channel));
            } else if (typeof v === 'string' && v !== value && v !== SPAN) go(salesWeekHref(v, channel));
          }}
        >
          <Select.Trigger
            ref={trigger}
            aria-label={`${caption}: ${label}. Choose a ${unit}`}
            className={cn(
              PRESS,
              'flex h-13 min-w-0 items-center gap-3 rounded-[10px] border-[1.5px] border-primary bg-accent px-4 text-left text-accent-foreground hover:bg-[color-mix(in_oklab,var(--accent)_80%,var(--primary))] max-md:flex-1 max-md:gap-2 max-md:px-2.5',
            )}
          >
            {pending ? <LoaderCircle className="size-[18px] shrink-0 animate-spin motion-reduce:animate-none" aria-hidden /> : <CalendarDays className="size-[18px] shrink-0" aria-hidden />}
            <span className="flex min-w-0 flex-col">
              <span className="text-[11px] font-semibold leading-tight text-primary">{caption}</span>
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
                  {/* Pinned while the weeks scroll under them: All time, Custom range…, the dates on screen (owner 2026-12-10). */}
                  <div className="sticky top-0 z-10 bg-popover">
                    <Select.Item value={ALL} className={ITEM}>
                      <Select.ItemText>All time</Select.ItemText>
                    </Select.Item>
                    {/* Custom range… right under All time, not after every week (owner 2026-12-10). */}
                    <Select.Item
                      value={CUSTOM}
                      disabled={!bounds && !days}
                      className={cn(ITEM, 'justify-start gap-2 data-disabled:text-muted-foreground')}
                    >
                      <Select.ItemText>Custom range…</Select.ItemText>
                    </Select.Item>
                    {/* The dates on screen, so the list shows what is selected; picking it again does nothing. */}
                    {range && !range.all && (
                      <Select.Item value={SPAN} className={ITEM}>
                        <Select.ItemText>{range.label}</Select.ItemText>
                      </Select.Item>
                    )}
                    <Select.Separator className="mx-1 my-1 h-px bg-border" />
                  </div>
                  {weeks.length === 0 && <div className="flex min-h-11 items-center px-2.5 text-sm text-muted-foreground">No weekly reports yet</div>}
                  {weeks.map((w) => (
                    <Select.Item
                      key={w.from}
                      value={w.from}
                      className={ITEM}
                    >
                      <Select.ItemText>{w.label}</Select.ItemText>
                      {w.from === newest && <span className="text-xs font-normal text-muted-foreground">Latest</span>}
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>

        {!range?.all && <StepLink step={next} dir="next" unit={unit} go={go} />}

        {/* "Custom range…": the calendar opens under the Period / Week trigger. */}
        {bounds && (
          <Popover.Root open={calendar} onOpenChange={setCalendar}>
            <Popover.Portal>
              <Popover.Positioner anchor={trigger} side="bottom" align="start" sideOffset={6} collisionPadding={16} className="z-50">
                <Popover.Popup className="origin-[var(--transform-origin)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-[0_12px_32px_-12px_rgb(27_26_22_/_0.25)] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0">
                  <Popover.Title className="sr-only">Custom range</Popover.Title>
                  <CustomRangePanel min={bounds.min} max={bounds.max} current={range ? range.days : null} onPick={pick} />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        )}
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
              'inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground data-checked:bg-accent data-checked:font-semibold data-checked:text-accent-foreground data-checked:ring-[1.5px] data-checked:ring-inset data-checked:ring-primary data-checked:hover:text-accent-foreground',
            )}
          >
            {c.label}
            {c.value === 'shopee' && shopeeBehind && (
              <span title="Shopee is missing finished days; the sync strip below says how many." className="inline-flex items-center">
                <span aria-hidden className="size-2 rounded-full bg-[var(--status-warn)]" />
                <span className="sr-only">(behind: missing days)</span>
              </span>
            )}
          </Radio.Root>
        ))}
      </RadioGroup>
    </div>
  );
}

/** ‹ / › : a link to the neighbouring week or span, or a disabled button at the end of the data. */
function StepLink({step, dir, unit, go}: {step: Step | null; dir: 'prev' | 'next'; unit: 'week' | 'period'; go: (href: string) => void}) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  const name = `${dir === 'prev' ? 'Previous' : 'Next'} ${unit}`;
  if (!step) {
    return (
      <button type="button" disabled aria-label={name} className={ARROW}>
        <Icon className="size-5" aria-hidden />
      </button>
    );
  }
  return (
    <Link
      href={step.href}
      scroll={false}
      aria-label={`${name}: ${step.label}`}
      className={ARROW}
      // A plain click goes through the pending transition (spinner + fade); cmd/ctrl/middle clicks keep the normal link behaviour.
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(step.href);
      }}
    >
      <Icon className="size-5" aria-hidden />
    </Link>
  );
}
