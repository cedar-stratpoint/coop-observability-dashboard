import 'server-only';
import {getPosProducts, usingPosMock} from './pos-data';
import {getPosOrders, getPosEvents} from './pos-sales';
import {getStockForecast} from './pos-forecast-data';
import {getLocationStock} from './pos-location-data';
import {salesByProductMonth, compareByCategory, emptyMonthlySales, monthKeyOffset, monthKeyLabel, soldInMonth, yoyDeltaPct, type MonthlySales} from './pos-inventory-compute';
import {resolveOrderEvents} from './pos-sales-compute';
import type {ForecastStatus, ForecastConfig, NextEventPlan, SurgeSummary, SurgeRow, ForecastRow} from './pos-forecast-compute';
import type {PosProductRow} from './pos-types';
import type {PosEvent} from './pos-sales-types';

// SERVER-ONLY. Assembles the merged Inventory page: catalog (pos_products) +
// event-aware forecast (status, cover, reorder) + monthly sell-through, narrowed
// by an optional venue. Fail-soft throughout: a forecast/orders/events read hiccup
// degrades to a catalog-only view (zero sales, all-venues), never a 500.

export interface InventoryRow {
  product_id: string;
  name: string;
  category: string | null;
  subcategory: string | null;
  emoji: string | null;
  active: boolean;
  price: number | null;
  stock: number; // sellable on-hand = all event pools together (drives status/forecast, D11)
  office: number; // stock at Office (the back room)
  event: number; // all event pools together (same as `stock`, named for the column)
  pools: Record<string, number>; // per place: 'office' and each event's own pool
  status: ForecastStatus;
  coverEventDays: number | null;
  runsOutLabel: string;
  reorderQty: number | null;
  monthly: MonthlySales;
  yoy: {lastYearSold: number; deltaPct: number | null; monthLabel: string} | null; // this month vs same month last year (null if no baseline)
}

export interface VenueOption {
  key: string; // 'all' | 'unattributed' | the venue name
  label: string;
  eventCount: number;
}

export interface InventoryPageData {
  rows: InventoryRow[];
  venues: VenueOption[];
  activeVenue: string; // 'all' by default
  config: ForecastConfig | null;
  plan: NextEventPlan | null;
  forecastRows: ForecastRow[]; // for the Summary tab's interactive surge planner
  surge: Map<string, SurgeRow>;
  surgeSummary: SurgeSummary | null;
  summary: {healthy: number; low: number; out: number; unlisted: number; total: number};
  usingMock: boolean;
}

/** Distinct venues from past events, each with its event_ids, plus All + Unattributed. */
function buildVenues(events: PosEvent[]): {options: VenueOption[]; eventsByVenue: Map<string, Set<string>>} {
  const eventsByVenue = new Map<string, Set<string>>();
  for (const e of events) {
    const v = (e.venue ?? '').trim();
    if (!v) continue;
    const set = eventsByVenue.get(v) ?? new Set<string>();
    set.add(e.event_id);
    eventsByVenue.set(v, set);
  }
  const options: VenueOption[] = [{key: 'all', label: 'All venues', eventCount: 0}];
  for (const [venue, ids] of [...eventsByVenue.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    options.push({key: venue, label: venue, eventCount: ids.size});
  }
  options.push({key: 'unattributed', label: 'No venue (walk-in)', eventCount: 0});
  return {options, eventsByVenue};
}

export async function getInventoryPageData(
  venueKey: string = 'all',
  now: Date = new Date(),
): Promise<InventoryPageData> {
  const products: PosProductRow[] = await getPosProducts(); // throws only on a hard failure; page catches
  const [forecast, rawOrders, events, locations] = await Promise.all([
    getStockForecast(now).catch(() => null),
    getPosOrders().catch(() => [] as Awaited<ReturnType<typeof getPosOrders>>),
    getPosEvents().catch(() => [] as PosEvent[]),
    getLocationStock().catch(() => []),
  ]);
  // Per-location on-hand: Event is the sellable count (drives status/forecast),
  // Office is back-stock. Falls back to the product's global stock as Event when
  // the per-location read is empty (e.g. mock), so nothing regresses.
  const hasLocations = locations.length > 0;
  const eventById = new Map(locations.map((l) => [l.product_id, l.event]));
  const officeById = new Map(locations.map((l) => [l.product_id, l.office]));
  const poolsById = new Map(locations.map((l) => [l.product_id, l.pools]));

  // Attribute untagged past-day sales to any event now covering their date, then
  // scope by venue through the (resolved) event_id (automatic, read-time).
  const orders = resolveOrderEvents(rawOrders, events);
  const venueData = buildVenues(events);

  // Resolve the venue filter to the set of events it covers.
  const activeVenue = venueData.options.some((o) => o.key === venueKey) ? venueKey : 'all';
  let venueFilter: Set<string> | 'unattributed' | undefined;
  if (activeVenue === 'unattributed') venueFilter = 'unattributed';
  else if (activeVenue !== 'all') venueFilter = venueData.eventsByVenue.get(activeVenue);

  const monthly = salesByProductMonth(orders, now, venueFilter);
  // Same month, one year back — the year-over-year baseline. Only meaningful once
  // there are 12+ months of history; before that lastYearSold is 0 and yoy is null.
  const lastYearKey = monthKeyOffset(now, 12);
  const lastYearLabel = monthKeyLabel(lastYearKey);
  const lastYearSold = soldInMonth(orders, lastYearKey, venueFilter);
  const forecastById = new Map((forecast?.rows ?? []).map((r) => [r.product_id, r]));

  const rows: InventoryRow[] = products
    .map((p): InventoryRow => {
      const f = forecastById.get(p.product_id);
      const m = monthly.get(p.product_id) ?? emptyMonthlySales();
      const ly = lastYearSold.get(p.product_id) ?? 0;
      const event = hasLocations ? (eventById.get(p.product_id) ?? 0) : p.stock;
      const office = officeById.get(p.product_id) ?? 0;
      return {
        product_id: p.product_id,
        name: p.name,
        category: p.category,
        subcategory: p.subcategory,
        emoji: p.emoji,
        active: p.active,
        price: p.price,
        stock: event,
        office,
        event,
        pools: poolsById.get(p.product_id) ?? {office},
        status: (f?.status ?? (event <= 0 ? 'out' : 'healthy')) as ForecastStatus,
        coverEventDays: f?.coverEventDays ?? null,
        runsOutLabel: f?.runsOutLabel ?? (event <= 0 ? 'Now' : 'No recent sales'),
        reorderQty: f?.reorderQty ?? null,
        monthly: m,
        yoy: ly > 0 ? {lastYearSold: ly, deltaPct: yoyDeltaPct(m.thisMonth, ly), monthLabel: lastYearLabel} : null,
      };
    })
    .sort(compareByCategory); // default: Category order

  const summary = {
    healthy: rows.filter((r) => r.status === 'healthy').length,
    low: rows.filter((r) => r.status === 'low').length,
    out: rows.filter((r) => r.status === 'out').length,
    unlisted: rows.filter((r) => !r.active).length,
    total: rows.length,
  };

  return {
    rows,
    venues: venueData.options,
    activeVenue,
    config: forecast?.config ?? null,
    plan: forecast?.plan ?? null,
    forecastRows: forecast?.rows ?? [],
    surge: forecast?.surge ?? new Map(),
    surgeSummary: forecast?.surgeSummary ?? null,
    summary,
    usingMock: usingPosMock(),
  };
}
