// Sales week view filter bar (SALES-WEEK-01, W1): which archived weeks the Week menu lists, where ‹ › go, and the links for a week,
// a channel and "Custom range…". Pure, so the server page and its tests share it. Links always name the week: with no week in the link
// Sales opens on All time (app/page.tsx), the "This week" bug fixed on feat/overview-ux (Dec 9).
import type {DigestArchiveRow} from './types';
import {fmtRange, periodKind} from './week';
import {periodDays} from './custom-range';

export const SALES_CHANNELS = ['shopee', 'lazada', 'website', 'offline'] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number];
/** The one-select channel control: every channel, or one. */
export type ChannelChoice = 'all' | SalesChannel;

export interface WeekOption {
  /** `window_from`, the `?week=` value. */
  from: string;
  /** "Nov 30 to Dec 6, 2026". */
  label: string;
  /** The week's PH days, for the "Custom range…" link. */
  fromDay: string;
  toDay: string;
}

type WeekRow = Pick<DigestArchiveRow, 'window_from' | 'window_to'> & {digest: Pick<DigestArchiveRow['digest'], 'window'>};

/** "Nov 30 to Dec 6, 2026": the archive's range in words, as the mock writes it. */
export function weekLabel(row: WeekRow): string {
  return fmtRange(row.window_from, row.window_to, row.digest.window?.label ?? '').replace(' – ', ' to ');
}

/** The archived weekly digests, newest first, one per week (monthly periods are left to the range view). */
export function salesWeeks(digests: readonly WeekRow[]): WeekOption[] {
  const seen = new Set<string>();
  return digests
    .filter((d) => d.window_from && d.window_to && periodKind(d as DigestArchiveRow) === 'weekly')
    .slice()
    .sort((a, b) => Date.parse(b.window_from) - Date.parse(a.window_from))
    .filter((d) => !seen.has(d.window_from) && Boolean(seen.add(d.window_from)))
    .map((d) => {
      const days = periodDays(d.window_from, d.window_to);
      return {from: d.window_from, label: weekLabel(d), fromDay: days.min, toDay: days.max};
    });
}

/** ‹ goes to the next-older week, › to the next-newer; null at either end. Works by date, so a period not in the list still steps. */
export function weekNeighbours(weeks: readonly WeekOption[], current: string): {prev: WeekOption | null; next: WeekOption | null} {
  const t = Date.parse(current);
  // weeks are newest first: the first older one is the nearest, the last newer one is the nearest.
  const prev = weeks.find((w) => Date.parse(w.from) < t) ?? null;
  const next = [...weeks].reverse().find((w) => Date.parse(w.from) > t) ?? null;
  return {prev, next};
}

/** `?channel=` value for a choice ('all' or the channel key). Unknown values read as 'all', like app/page.tsx. */
export function readChannelChoice(param: string | null | undefined): ChannelChoice {
  return (SALES_CHANNELS as readonly string[]).includes(param ?? '') ? (param as SalesChannel) : 'all';
}

/** The channels a choice selects. */
export function channelsFor(choice: ChannelChoice): SalesChannel[] {
  return choice === 'all' ? [...SALES_CHANNELS] : [choice];
}

/** The choice a selection shows: one channel → that channel, anything else → all. */
export function choiceFor(selected: readonly SalesChannel[]): ChannelChoice {
  return selected.length === 1 ? selected[0] : 'all';
}

/** The Sales week view for a week and channel. */
export function salesWeekHref(week: string, channel: ChannelChoice): string {
  return `/?${new URLSearchParams({channel, week}).toString()}`;
}

/** "Custom range…": the date-range view, opened on this week's days so the calendar starts from what is on screen. */
export function customRangeHref(week: Pick<WeekOption, 'fromDay' | 'toDay'>, channel: ChannelChoice): string {
  return `/?${new URLSearchParams({channel, from: week.fromDay, to: week.toDay}).toString()}`;
}

/** "All time" in the Period menu: the range view over every stored day. */
export function allTimeHref(channel: ChannelChoice): string {
  return `/?${new URLSearchParams({channel, span: 'all'}).toString()}`;
}
