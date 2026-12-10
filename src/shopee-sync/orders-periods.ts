// The My Orders pieces a Sync job carries (plan knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md, "Worker <-> dashboard contract (orders)").
// Computed ONCE, when the job is first claimed, from the job's createdAt (so a sync that crosses midnight keeps the same pieces) and stored on
// the job (shopee_sync_jobs.orders_periods). The worker exports one Order.all.<from>_<to>.xlsx per piece; the import routes accept an orders
// file only for exactly one stored piece. Pure.
import {phDay} from './missing-days';

export interface OrdersPeriod {
  from: string;
  to: string;
}
/** Shopee's My Orders range cap was not found (≥ 39 days worked, P0): pieces of at most 30 days never meet it. */
export const MAX_PIECE_DAYS = 30;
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

/**
 * - to = the day before the job's createdAt (PH).
 * - No orders data in Coop yet: backfill from max(earliest Shopee day loaded, to − 179).
 * - Otherwise: min(to − 13, the job's earliest day), never before to − 179.
 */
export function ordersPeriodsFor(job: {days: readonly string[]; createdAt: string}, state: {hasOrdersData: boolean; earliestShopeeDay: string | null}): OrdersPeriod[] {
  const to = shift(phDay(new Date(job.createdAt)), -1);
  const floor = shift(to, -(BACKFILL_DAYS - 1));
  let from: string;
  if (!state.hasOrdersData) from = state.earliestShopeeDay && state.earliestShopeeDay > floor ? state.earliestShopeeDay : floor;
  else {
    const earliestJob = [...job.days].sort()[0];
    const look = shift(to, -(LOOKBACK_DAYS - 1));
    from = earliestJob && earliestJob < look ? earliestJob : look;
    if (from < floor) from = floor;
  }
  return from <= to ? splitPeriods(from, to) : [];
}

/** Whether `from..to` is exactly one of the job's stored pieces. */
export const isOrdersPiece = (from: string | null | undefined, to: string | null | undefined, pieces: readonly OrdersPeriod[] | null | undefined): boolean =>
  Boolean(from && to && pieces?.some((p) => p.from === from && p.to === to));
