'use client';

import {useState} from 'react';
import {ChevronDown, ChevronLeft, ChevronRight} from 'lucide-react';
import {cn} from '@/lib/utils';
import {openingMonth} from '@/src/calendar-month';

export interface DateRange {
  start: string | null; // YYYY-MM-DD
  end: string | null; // YYYY-MM-DD
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export type WeekStart = 0 | 1; // 0 = Sunday first (default), 1 = Monday first
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
/** Years on one page of the year grid (4 rows of 3). */
const YEAR_PAGE = 12;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** The user's local "today" as a calendar date (matches what the list shows). */
function todayYmd(): string {
  const t = new Date();
  return ymd(t.getFullYear(), t.getMonth(), t.getDate());
}

/** Days in a month and the weekday its 1st falls on (0=Sun), computed in UTC. */
function monthGrid(year: number, month: number, weekStartsOn: WeekStart): {leading: number; days: number} {
  const leading = (new Date(Date.UTC(year, month, 1)).getUTCDay() - weekStartsOn + 7) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return {leading, days};
}

/**
 * A single-month range calendar. Two picks define an inclusive [start, end]
 * range; a third pick starts over. Future days are disabled by default (a sale
 * can't be dated ahead; `allowFuture` lifts that for scheduling), as are days
 * outside the optional `min`/`max` (YYYY-MM-DD, inclusive). Fully themed from
 * the design tokens and keyboard-operable.
 *
 * The month and the year in the header open a month grid and a year grid (Nov 29), so a far
 * month is two taps away instead of a run of chevron clicks. Months or years wholly outside
 * the allowed range are disabled.
 */
export function Calendar({value, onChange, min, max, allowFuture = false, weekStartsOn = 0, onMonthChange}: {value: DateRange; onChange: (next: DateRange) => void; min?: string; max?: string; allowFuture?: boolean; weekStartsOn?: WeekStart; /** The month on screen (0-based month), when it changes. */ onMonthChange?: (year: number, month: number) => void}) {
  const today = todayYmd();
  // Opens on the picked range's end, else today's month (inside min..max), never on the first month with data (src/calendar-month.ts).
  const [ay, am] = openingMonth(value, {today, min, max}).split('-').map(Number);
  const [view, setViewState] = useState<{y: number; m: number}>({y: ay, m: am - 1});
  const [mode, setMode] = useState<'days' | 'months' | 'years'>('days');
  const [ty] = today.split('-').map(Number);
  const lastYear = max ? Number(max.slice(0, 4)) : allowFuture ? Math.max(view.y, ty) + YEAR_PAGE - 4 : ty;
  const firstYear = min ? Number(min.slice(0, 4)) : -Infinity;
  // The view's year sits in the last row, and the page never runs past the latest year allowed.
  const pageFor = (y: number) => Math.min(y + 2, lastYear) - (YEAR_PAGE - 1);
  const [yearFrom, setYearFrom] = useState(() => pageFor(view.y));
  const setView = (v: {y: number; m: number}) => {
    setViewState(v);
    onMonthChange?.(v.y, v.m);
  };
  /** Whether any day of a month is pickable (it has a day inside min/max, and not all in the future). */
  const monthOpen = (y: number, m: number) => {
    const first = ymd(y, m, 1);
    const last = ymd(y, m, new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
    return (allowFuture || first <= today) && (min == null || last >= min) && (max == null || first <= max);
  };
  const yearOpen = (y: number) => MONTHS.some((_, m) => monthOpen(y, m));

  const {leading, days} = monthGrid(view.y, view.m, weekStartsOn);
  const weekdays = [...WEEKDAYS.slice(weekStartsOn), ...WEEKDAYS.slice(0, weekStartsOn)];
  const cells: (string | null)[] = [
    ...Array.from({length: leading}, () => null),
    ...Array.from({length: days}, (_, i) => ymd(view.y, view.m, i + 1)),
  ];

  function step(delta: number) {
    if (mode === 'years') return setYearFrom((f) => f + delta * YEAR_PAGE);
    if (mode === 'months') return setView({y: view.y + delta, m: view.m});
    const next = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({y: next.getUTCFullYear(), m: next.getUTCMonth()});
  }
  function pickYear(y: number) {
    // Land on the same month, or the nearest open one in that year.
    const m = monthOpen(y, view.m) ? view.m : (MONTHS.map((_, k) => k).find((k) => monthOpen(y, k)) ?? view.m);
    setView({y, m});
    setMode('days');
  }
  function toggle(next: 'months' | 'years') {
    if (next === 'years') setYearFrom(pageFor(view.y));
    setMode((cur) => (cur === next ? 'days' : next));
  }

  function pick(day: string) {
    if (!value.start || (value.start && value.end)) {
      onChange({start: day, end: null});
    } else if (day < value.start) {
      onChange({start: day, end: value.start});
    } else {
      onChange({start: value.start, end: day});
    }
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label={mode === 'years' ? 'Earlier years' : mode === 'months' ? 'Previous year' : 'Previous month'}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="flex items-center gap-0.5 text-sm font-medium tabular-nums">
          {mode === 'years' ? (
            <button type="button" onClick={() => toggle('years')} aria-expanded className={cn(HEAD_BTN, 'bg-muted')}>
              {Math.max(yearFrom, firstYear === -Infinity ? yearFrom : firstYear)} to {Math.min(yearFrom + YEAR_PAGE - 1, lastYear)}
              <ChevronDown aria-hidden className="size-3.5 rotate-180 text-muted-foreground" />
            </button>
          ) : (
            <>
              {mode === 'days' && (
                <button type="button" onClick={() => toggle('months')} aria-label={`Choose month, ${MONTHS[view.m]}`} aria-expanded={false} className={HEAD_BTN}>
                  {MONTHS[view.m]}
                </button>
              )}
              <button type="button" onClick={() => toggle('years')} aria-label={`Choose year, ${view.y}`} aria-expanded={false} className={HEAD_BTN}>
                {view.y}
                <ChevronDown aria-hidden className="size-3.5 text-muted-foreground transition-transform duration-150 ease-out group-hover/head:translate-y-px motion-reduce:transition-none" />
              </button>
            </>
          )}
        </span>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label={mode === 'years' ? 'Later years' : mode === 'months' ? 'Next year' : 'Next month'}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      {mode === 'months' && (
        <div key="months" role="group" aria-label={`Months of ${view.y}`} className={cn(GRID_SWAP, 'grid h-[13rem] grid-cols-3 content-center gap-2')}>
          {MONTHS_SHORT.map((label, m) => {
            const on = m === view.m;
            const open = monthOpen(view.y, m);
            return (
              <button
                key={label}
                type="button"
                disabled={!open}
                aria-pressed={on}
                aria-label={`${MONTHS[m]} ${view.y}`}
                onClick={() => {
                  setView({y: view.y, m});
                  setMode('days');
                }}
                className={cn(PICK_BTN, on ? 'bg-primary font-medium text-primary-foreground' : 'text-foreground hover:bg-muted', !open && 'cursor-not-allowed text-muted-foreground/30 hover:bg-transparent')}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {mode === 'years' && (
        <div key="years" role="group" aria-label="Years" className={cn(GRID_SWAP, 'grid h-[13rem] grid-cols-3 content-center gap-2')}>
          {Array.from({length: YEAR_PAGE}, (_, k) => yearFrom + k).map((y) => {
            const on = y === view.y;
            const open = y <= lastYear && y >= firstYear && yearOpen(y);
            return (
              <button
                key={y}
                type="button"
                disabled={!open}
                aria-pressed={on}
                onClick={() => pickYear(y)}
                className={cn(PICK_BTN, 'tabular-nums', on ? 'bg-primary font-medium text-primary-foreground' : 'text-foreground hover:bg-muted', y === ty && !on && 'ring-1 ring-inset ring-border', !open && 'cursor-not-allowed text-muted-foreground/30 ring-0 hover:bg-transparent')}
              >
                {y}
              </button>
            );
          })}
        </div>
      )}

      {mode === 'days' && (
      <div key="days" className={cn(GRID_SWAP, 'grid grid-cols-7 gap-y-1')}>
        {weekdays.map((w) => (
          <div key={w} className="grid h-7 place-items-center text-[11px] font-medium text-muted-foreground">
            {w}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const dayNum = Number(day.slice(8));
          const isStart = day === value.start;
          const isEnd = day === value.end;
          const inRange = value.start && value.end && day > value.start && day < value.end;
          const isToday = day === today;
          const disabled = (!allowFuture && day > today) || (min != null && day < min) || (max != null && day > max);
          const endpoint = isStart || isEnd;
          return (
            <div
              key={day}
              className={cn(
                'grid place-items-center',
                inRange && 'bg-primary/15',
                isStart && value.end && 'rounded-l-md bg-primary/15',
                isEnd && value.start && 'rounded-r-md bg-primary/15',
              )}
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => pick(day)}
                aria-label={`${MONTHS[view.m]} ${dayNum}, ${view.y}`}
                aria-pressed={endpoint || Boolean(inRange)}
                className={cn(
                  'grid size-8 place-items-center rounded-md text-sm tabular-nums outline-none transition-colors',
                  'focus-visible:ring-2 focus-visible:ring-ring/50',
                  disabled && 'cursor-not-allowed text-muted-foreground/30',
                  !disabled && !endpoint && 'hover:bg-muted',
                  !endpoint && !inRange && !disabled && 'text-foreground',
                  inRange && 'text-foreground',
                  endpoint && 'bg-primary font-medium text-primary-foreground hover:bg-primary',
                  isToday && !endpoint && 'ring-1 ring-inset ring-border',
                )}
              >
                {dayNum}
              </button>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

/** Month / year in the header: a quiet button that reads as part of the title. */
const HEAD_BTN =
  'group/head inline-flex h-7 items-center gap-1 rounded-md px-1.5 outline-none transition-[background-color,transform] duration-150 ease-out hover:bg-muted active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none';
/** A cell of the month or year grid. */
const PICK_BTN =
  'h-10 rounded-lg text-sm outline-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none';
/** Swapping days / months / years: the new grid settles in instead of popping. */
const GRID_SWAP = 'transition-[opacity,transform] duration-150 ease-out starting:scale-[0.98] starting:opacity-0 motion-reduce:transition-none';
