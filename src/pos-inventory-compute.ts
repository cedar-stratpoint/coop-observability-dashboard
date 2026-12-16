// Pure helpers for the merged Inventory page: monthly sell-through rollups (the
// "This month / Last month / 3mo / trend" columns) and the default Category sort
// order (matching the Line/Type filter pills). Kept free of server/client
// concerns so it's unit-testable, mirroring pos-forecast-compute.ts.

import {POS_CATEGORIES, POS_SUBCATEGORIES, SUBCATEGORY_CATEGORY} from './pos-format';
import type {PosOrder} from './pos-sales-types';

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The Manila calendar month (YYYY-MM) an ISO instant falls on. */
export function manilaMonthKey(iso: string): string {
  return new Date(new Date(iso).getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 7);
}

/** Whole months between two YYYY-MM keys (a - b), e.g. '2026-05' - '2026-03' = 2. */
function monthsBetween(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return ay * 12 + am - (by * 12 + bm);
}

export interface MonthlySales {
  thisMonth: number;
  lastMonth: number;
  twoMonthsAgo: number;
  threeMonthTotal: number;
  trend: number[]; // [twoMonthsAgo, lastMonth, thisMonth] for the sparkline
}

const EMPTY: MonthlySales = {thisMonth: 0, lastMonth: 0, twoMonthsAgo: 0, threeMonthTotal: 0, trend: [0, 0, 0]};

/** A zeroed monthly-sales record (for products with no sales). */
export function emptyMonthlySales(): MonthlySales {
  return {...EMPTY, trend: [0, 0, 0]};
}

/**
 * Units sold per product over the trailing three Manila months. Counts item lines
 * (product_id set) of completed orders only; bundle picks ride as their own ₱0
 * component lines, so they're included by product. Pass `venueEventIds` to restrict
 * to sales tagged to a venue (a Set of event_ids); pass the special `UNATTRIBUTED`
 * set-of-null to count only sales with no event. Omit to count all sales.
 */
export function salesByProductMonth(
  orders: PosOrder[],
  now: Date = new Date(),
  venueEventIds?: Set<string> | 'unattributed' | null,
): Map<string, MonthlySales> {
  const cur = manilaMonthKey(now.toISOString());
  const out = new Map<string, MonthlySales>();

  for (const o of orders) {
    if (o.status === 'voided') continue;
    if (venueEventIds === 'unattributed') {
      if (o.event_id) continue;
    } else if (venueEventIds) {
      if (!o.event_id || !venueEventIds.has(o.event_id)) continue;
    }
    const ago = monthsBetween(cur, manilaMonthKey(o.created_at));
    if (ago < 0 || ago > 2) continue; // outside the 3-month window

    for (const line of o.items) {
      if (!line.product_id) continue; // skip bundle header lines
      const qty = Number(line.qty ?? 0);
      if (!(qty > 0)) continue;
      const rec = out.get(line.product_id) ?? emptyMonthlySales();
      if (ago === 0) rec.thisMonth += qty;
      else if (ago === 1) rec.lastMonth += qty;
      else rec.twoMonthsAgo += qty;
      rec.threeMonthTotal += qty;
      rec.trend = [rec.twoMonthsAgo, rec.lastMonth, rec.thisMonth];
      out.set(line.product_id, rec);
    }
  }
  return out;
}

// ── Year-over-year (same Manila month, one year back) ─────────────────────────

/** The Manila YYYY-MM key `monthsBack` whole months before `now`. */
export function monthKeyOffset(now: Date, monthsBack: number): string {
  const cur = manilaMonthKey(now.toISOString());
  const [y, m] = cur.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - monthsBack, 1));
  return d.toISOString().slice(0, 7);
}

/** Short label for a YYYY-MM key, e.g. '2025-09' -> "Sep '25". */
export function monthKeyLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const mon = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'});
  return `${mon} '${String(y).slice(2)}`;
}

/**
 * Units sold per product in one specific Manila month. Same counting rules as
 * salesByProductMonth (completed orders, item lines, venue-filterable) but for a
 * single arbitrary month — used for the same-month-last-year comparison.
 */
export function soldInMonth(
  orders: PosOrder[],
  monthKey: string,
  venueEventIds?: Set<string> | 'unattributed' | null,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of orders) {
    if (o.status === 'voided') continue;
    if (venueEventIds === 'unattributed') {
      if (o.event_id) continue;
    } else if (venueEventIds) {
      if (!o.event_id || !venueEventIds.has(o.event_id)) continue;
    }
    if (manilaMonthKey(o.created_at) !== monthKey) continue;
    for (const line of o.items) {
      if (!line.product_id) continue; // skip bundle header lines
      const qty = Number(line.qty ?? 0);
      if (!(qty > 0)) continue;
      out.set(line.product_id, (out.get(line.product_id) ?? 0) + qty);
    }
  }
  return out;
}

/**
 * Percent change of this month vs the same month last year. Null when there is no
 * baseline (last year sold zero) — a "% up from nothing" is meaningless, so callers
 * show nothing rather than a fake +100%/∞.
 */
export function yoyDeltaPct(thisMonth: number, lastYear: number): number | null {
  if (!(lastYear > 0)) return null;
  return Math.round(((thisMonth - lastYear) / lastYear) * 100);
}

// ── Default Category sort (matches the Line/Type filter pills) ────────────────
const UNCATEGORIZED_RANK = POS_CATEGORIES.length; // sorts after all known lines

/** Sort rank for a product line; unknown/null lands in the Uncategorized bucket (last). */
export function categoryRank(category: string | null): number {
  const i = POS_CATEGORIES.indexOf(category as (typeof POS_CATEGORIES)[number]);
  return i === -1 ? UNCATEGORIZED_RANK : i;
}

/** Sort rank for a subcategory; unknown/null sorts after the known subcategories. */
export function subcategoryRank(subcategory: string | null): number {
  const i = POS_SUBCATEGORIES.indexOf(subcategory as (typeof POS_SUBCATEGORIES)[number]);
  return i === -1 ? POS_SUBCATEGORIES.length : i;
}

/**
 * Default comparator: group by category order (Freeze Dried first), then by
 * subcategory order within a line, then by name. Uncategorized products sort last
 * (never dropped). Stable and total.
 */
export function compareByCategory(
  a: {category: string | null; subcategory: string | null; name: string},
  b: {category: string | null; subcategory: string | null; name: string},
): number {
  const c = categoryRank(a.category) - categoryRank(b.category);
  if (c !== 0) return c;
  const s = subcategoryRank(a.subcategory) - subcategoryRank(b.subcategory);
  if (s !== 0) return s;
  return a.name.localeCompare(b.name);
}

// ── Inventory table filtering ─────────────────────────────────────────────────

export interface InventoryFilter {
  line: string; // '' = all lines
  sub: string; // '' = all; only applied when line === SUBCATEGORY_CATEGORY
  status: '' | 'out' | 'low' | 'healthy' | 'unlisted';
  loc: string; // '' | 'office' | 'event' (all event pools) | an event pool code
  showOut: boolean; // false hides products tagged Out
  search: string;
}

export interface FilterableInventoryRow {
  product_id: string;
  name: string;
  category: string | null;
  subcategory: string | null;
  active: boolean;
  status: 'out' | 'low' | 'healthy';
  office: number;
  event: number;
  pools?: Record<string, number>;
}

/** In-memory filter for the merged Inventory table (the whole catalog is loaded). */
export function filterInventoryRows<T extends FilterableInventoryRow>(rows: T[], f: InventoryFilter): T[] {
  const q = f.search.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.line && (r.category ?? '') !== f.line) return false;
    if (f.line === SUBCATEGORY_CATEGORY && f.sub && (r.subcategory ?? '') !== f.sub) return false;
    if (!f.showOut && r.status === 'out') return false;
    if (f.status === 'unlisted' && r.active) return false;
    if (f.status && f.status !== 'unlisted' && r.status !== f.status) return false;
    if (f.loc === 'office' && r.office <= 0) return false;
    if (f.loc === 'event' && r.event <= 0) return false;
    // One event's pool: shown when it holds any count, short ones included, so they can be fixed.
    if (f.loc && f.loc !== 'office' && f.loc !== 'event' && !(r.pools?.[f.loc])) return false;
    if (q && !(r.name.toLowerCase().includes(q) || r.product_id.toLowerCase().includes(q))) return false;
    return true;
  });
}

/**
 * RPC args for set_product_stock. The place (Office or an event pool) is always
 * sent: since per-event stock the database treats a missing place as Office.
 */
export function setStockRpcArgs(productId: string, newQty: number, by: string, location: string) {
  return {p_product_id: productId, p_new_qty: newQty, p_by: by, p_location: location};
}
