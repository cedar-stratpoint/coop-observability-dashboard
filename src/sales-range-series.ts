// Weekly and monthly buckets for the Sales range view's "Over time" chart. Pure, no I/O.
// The buckets come from period-rollup (the same code as the totals), so the bars add up to the page's numbers. A bucket the dates
// cut short ("clipped") is flagged so the chart can show it as partial; each channel keeps its own status for the same reason.
import {addDaysKey, mondayOf, rangeLabel} from './chat/range';
import {buckets, CHANNEL_LABEL, orderValue, revenueFor, rollupChannels, ROLLUP_CHANNELS, type ChannelPeriod, type RevenueBasis, type RollupChannel, type RollupInput} from './period-rollup';

export interface SeriesBucket {
  fromDay: string;
  toDay: string;
  label: string;
  /** Short axis label: "Oct 12" for a week, "Oct" for a month. */
  short: string;
  /** The span cuts this week or month short, so it has fewer days than a full one. */
  clipped: boolean;
  channels: ChannelPeriod[];
}
export interface Series {
  week: SeriesBucket[];
  month: SeriesBucket[];
}

/** More weekly bars than this are unreadable, so a longer span gets months only. */
export const MAX_WEEK_BUCKETS = 27;

function lastOfMonth(day: string): string {
  const [y, m] = day.split('-').map(Number);
  return addDaysKey(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, -1);
}

export function buildSeries(input: Pick<RollupInput, 'fromDay' | 'toDay' | 'digests' | 'website' | 'offline'>): Series {
  const crossesYears = input.fromDay.slice(0, 4) !== input.toDay.slice(0, 4);
  const make = (granularity: 'week' | 'month'): SeriesBucket[] =>
    rollupChannels({...input, channels: ROLLUP_CHANNELS, granularity}).map((b) => {
      const first = rangeLabel(b.fromDay, b.fromDay); // "Oct 12, 2026"
      const clipped =
        granularity === 'week'
          ? b.fromDay !== mondayOf(b.fromDay) || b.toDay !== addDaysKey(mondayOf(b.fromDay), 6)
          : b.fromDay.slice(8) !== '01' || b.toDay !== lastOfMonth(b.fromDay);
      const short = granularity === 'week' ? first.split(',')[0] : `${first.split(' ')[0]}${crossesYears ? ` '${b.fromDay.slice(2, 4)}` : ''}`;
      return {fromDay: b.fromDay, toDay: b.toDay, label: b.label, short, clipped, channels: b.channels};
    });
  return {
    week: buckets(input.fromDay, input.toDay, 'week').length > MAX_WEEK_BUCKETS ? [] : make('week'),
    month: make('month'),
  };
}

export type TimeMetric = 'revenue' | 'orders' | 'aov';

/**
 * One bar of the Over time chart: the metric over the channels switched on, and whether the bar is partial and why. Partial means:
 * the dates cut the week or month short, it reaches today (today is not finished), or a channel has no complete figures for it
 * (a quiet Website week looks the same as an unreadable CRM, so it is marked partial rather than guessed).
 * BHR-15: Revenue · Net takes Offline's event costs out of each bar (the bar's own days), the same as By channel; a bar with a month whose
 * Event costs is not in yet is partial. AOV is Σ gross (else revenue) ÷ orders (owner 2026-12-10), never after event costs.
 */
export function bucketValue(b: SeriesBucket, metric: TimeMetric, selected: readonly RollupChannel[], todayDay: string, basis: RevenueBasis = 'net'): {v: number | null; partial: boolean; why: string | null} {
  const chs = b.channels.filter((c) => selected.includes(c.channel));
  const live = chs.filter((c) => c.revenue !== null && c.orders !== null);
  const net = metric === 'revenue' && basis === 'net';
  const rev = live.reduce((s, c) => s + (orderValue(c.channel, c) as number), 0); // AOV: what the customer paid (Lazada gross, else revenue) ÷ orders, owner 2026-12-10
  const netRev = Math.round(live.reduce((s, c) => s + (revenueFor(c, 'net') as number), 0) * 100) / 100;
  const ord = live.reduce((s, c) => s + (c.orders as number), 0);
  const incomplete = chs.filter((c) => c.status !== 'ok' && c.status !== 'not_connected').map((c) => CHANNEL_LABEL[c.channel]);
  // Gross sums the channels that have one. Shopee and Lazada never do yet (the note above the chart says so); a Website or Offline
  // bucket with sales but no gross (an order without line items) makes the bar partial rather than quietly smaller.
  const gross = metric === 'revenue' && basis === 'gross';
  const withGross = live.filter((c) => revenueFor(c, 'gross') !== null);
  const noGross = gross ? live.filter((c) => c.channel !== 'shopee' && c.channel !== 'lazada' && revenueFor(c, 'gross') === null).map((c) => CHANNEL_LABEL[c.channel]) : [];
  const costsMissing = net && live.some((c) => c.eventCosts?.lines.some((l) => l.amount === null));
  const reasons = [b.clipped ? 'your dates cut it short' : '', b.toDay >= todayDay ? 'it reaches today, which is not finished' : '', incomplete.length ? `${incomplete.join(' and ')} ${incomplete.length === 1 ? 'has' : 'have'} no complete figures` : '', noGross.length ? `${noGross.join(' and ')} ${noGross.length === 1 ? 'has' : 'have'} no gross figure` : '', costsMissing ? 'Offline event costs are not in yet' : ''].filter(Boolean);
  const v = gross
    ? withGross.length === 0 ? null : withGross.reduce((s, c) => s + (revenueFor(c, 'gross') as number), 0)
    : live.length === 0 ? null : metric === 'revenue' ? netRev : metric === 'orders' ? ord : ord > 0 ? rev / ord : null;
  return {v, partial: reasons.length > 0, why: reasons.length ? `Partial: ${reasons.join('; ')}.` : null};
}
