// The My Orders pieces a Sync job carries (plan knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md, "Worker <-> dashboard contract (orders)").
// Computed ONCE, when the job is first claimed, from the job's createdAt (so a sync that crosses midnight keeps the same pieces) and stored on
// the job (shopee_sync_jobs.orders_periods). The worker exports one Order.all.<from>_<to>.xlsx per piece; the import routes accept an orders
// file only for exactly one stored piece. Pure.
import {phDay} from './missing-days';

export interface OrdersPeriod {
  from: string;
  to: string;
}
/** One piece = one week (owner 2026-12-11): the 30-day 11.11 month timed out on the first PROD Sync, and a week is a small retry unit. */
export const MAX_PIECE_DAYS = 7;
/** How far back the first Sync with orders support reaches (owner 2026-12-10, "finish it all"), and the cap on any look-back. */
export const BACKFILL_DAYS = 180;
/** The normal look-back: the last 14 days are re-exported every Sync, so fees on in-flight orders restate. */
export const LOOKBACK_DAYS = 14;

const DAY = 86_400_000;
const shift = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** [from, to] in pieces of at most `max` days, oldest first. */
export function splitPeriods(from: string, to: string, max = MAX_PIECE_DAYS): OrdersPeriod[] {
  const out: OrdersPeriod[] = [];
  for (let start = from; start <= to; start = shift(start, max)) {
    const end = shift(start, max - 1);
    out.push({from: start, to: end < to ? end : to});
  }
  return out;
}

/** Every day in [from, to], inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) out.push(d);
  return out;
}

/**
 * - to = the day before the job's createdAt (PH).
 * - floor = max(earliest Shopee day loaded, to − 179).
 * - look = min(to − 13, the job's earliest day), never before floor.
 * - floor..to is split into week pieces; a piece is kept if it overlaps look..to (fees on recent orders restate) or if any of its days is
 *   not yet covered by an accepted My Orders import (a failed piece is retried on the next Sync). Oldest first.
 * So the first Sync gets every week; later Syncs get the last two weeks plus any week with a gap.
 */
export function ordersPeriodsFor(job: {days: readonly string[]; createdAt: string}, state: {coveredDays: ReadonlySet<string>; earliestShopeeDay: string | null}): OrdersPeriod[] {
  const to = shift(phDay(new Date(job.createdAt)), -1);
  const cap = shift(to, -(BACKFILL_DAYS - 1));
  const floor = state.earliestShopeeDay && state.earliestShopeeDay > cap ? state.earliestShopeeDay : cap;
  if (floor > to) return [];
  const earliestJob = [...job.days].sort()[0];
  let look = shift(to, -(LOOKBACK_DAYS - 1));
  if (earliestJob && earliestJob < look) look = earliestJob;
  if (look < floor) look = floor;
  return splitPeriods(floor, to).filter((p) => p.to >= look || daysBetween(p.from, p.to).some((d) => !state.coveredDays.has(d)));
}

/** Whether `from..to` is exactly one of the job's stored pieces. */
export const isOrdersPiece = (from: string | null | undefined, to: string | null | undefined, pieces: readonly OrdersPeriod[] | null | undefined): boolean =>
  Boolean(from && to && pieces?.some((p) => p.from === from && p.to === to));
