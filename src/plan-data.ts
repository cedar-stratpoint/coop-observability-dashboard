import 'server-only';
import {cache} from 'react';
import {unstable_cache} from 'next/cache';
import {createClient} from '@supabase/supabase-js';
import {assemblePlan, overlayClosedTargets, PLAN_MONTHS, GAP, ALL_LINE_IDS, EVENT_COST_PART_IDS, OVERRIDE_IDS, mapPlanLog, type ActualCell, type PlanLogEntry, type ClosedMonth, type ClosedTargetRow, type LineSeries, type PlanData, type PlanTargetRow} from './plan-compute';
import {eventsCells, marketplaceCells, marketplaceSplit, totalCells, websiteCells, websiteNetCells, type MarketplaceSplit} from './plan-gmv';
import {readPins} from './plan-model';
import {getDigests} from './data';
import {getPosEvents, getPosOrders} from './pos-sales';
import {getCrmOrdersForPlan} from './crm-data';
import {getMarketplaceDaily} from './marketplace-daily-data';
import {dailyRowsToDigests, ordersRowsToDigests} from './daily-sales-digests';
import {getShopeeOrdersDaily} from './shopee-orders-data';
import {rollupChannels} from './period-rollup';
import {phDay} from './custom-range';
import {fetchAllRows} from './pos-fetch-paginate';
import {mapTargetChanges, type PlanTargetChange} from './plan-history';
import type {EventCostRow} from './offline-event-costs';

// SERVER-ONLY read seam for the Business Health Report's PLAN (targets only; actuals arrive in BHR-02/03). Service-role, archive project,
// no dependence on the caller's company context: the page guard (requireHealthReportAccess) decides who may see it, so a Coop Admin works.
// Mock mode (env unset) and a not-yet-applied or empty database render the page with EMPTY targets and a banner. The repo holds no plan figure:
// the targets are loaded privately from the workbook by scripts/seed-plan-from-workbook.mjs.
const url = process.env.SUPABASE_URL_ARCHIVE;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY_ARCHIVE;

export const PLAN_TAG = 'plan-report';

export const usingPlanMock = (): boolean => !url || !serviceKey;

/** The page with no targets (every target a gap): the plan months only. */
export function emptyPlan(notice: string): PlanData {
  return {...assemblePlan('No targets loaded', [], null, PLAN_MONTHS), source: 'seed', notice};
}

/** The newest plan version and its targets, read now (no cache). */
async function readNewestPlan(sb: NonNullable<ReturnType<typeof planClient>>): Promise<PlanData> {
  const v = await sb.from('plan_versions').select('id,label,meta').order('id', {ascending: false}).limit(1);
  if (v.error) {
    // 42P01 / PGRST205: the SQL was never applied here. Say so instead of crashing the page.
    if (v.error.code === '42P01' || v.error.code === 'PGRST205') return emptyPlan('The plan tables are not applied on this database yet (supabase/plan_report.sql). No targets are shown.');
    throw new Error(`plan_versions read failed: ${v.error.message}`);
  }
  const version = v.data?.[0];
  if (!version) return emptyPlan('No plan targets are loaded on this database yet (run scripts/seed-plan-from-workbook.mjs). No targets are shown.');
  const rows = await fetchAllRows('plan_targets', (from, to) =>
    sb.from('plan_targets').select('month,metric,value').eq('plan_version', version.id).order('month', {ascending: true}).order('metric', {ascending: true}).range(from, to));
  const pins = readPins((version.meta as {pins?: unknown} | null)?.pins);
  return {...assemblePlan(version.label as string, rows as unknown as PlanTargetRow[], Number(version.id)), ...(Object.keys(pins).length ? {pins} : {})};
}

const readPlan = unstable_cache(
  async (): Promise<PlanData> => readNewestPlan(createClient(url as string, serviceKey as string, {auth: {persistSession: false}})),
  ['plan-report'],
  {revalidate: 60, tags: [PLAN_TAG]},
);

export const getPlan = cache(async (): Promise<PlanData> => {
  if (usingPlanMock()) return emptyPlan('Demo mode: no database is connected, so there are no targets or results to show.');
  return readPlan();
});

// ---- BHR-02: real GMV actuals --------------------------------------------------------------------------------------------------
// Computed at read time from Coop's own readers, one soft read per source: a source that fails, is not configured, or is truncated
// is a GAP for its channel (empty cell, "waiting"), never PHP 0 and never an understated number. Mock mode has no real data, so every
// actual is a gap there: the page never shows demo money as a result.
async function soft<T>(read: () => Promise<T>, what: string): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    console.warn(`plan actuals: ${what} read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

export type GmvActuals = Record<'gmv_events' | 'gmv_website' | 'gmv_marketplace' | 'gmv_total', ActualCell[]>;

export const noGmvActuals = (months: readonly string[]): GmvActuals => {
  const gaps = months.map(() => GAP);
  return {gmv_events: gaps, gmv_website: gaps, gmv_marketplace: gaps, gmv_total: gaps};
};

export async function getGmvActuals(months: readonly string[], nowKey: string, opts?: {fresh?: boolean}): Promise<GmvActuals> {
  return (await getGmvActualsSynced(months, nowKey, opts)).gmv;
}

/**
 * getGmvActuals plus when the Website orders were last read from the CRM Worker (BHR-09: they sync on Refresh; null = not read) and the Website
 * NET revenue by month (BHR-12: Σ totalPrice from the SAME CRM read, no extra fetch; never snapshotted at close, so a closed month reads it live),
 * and the Shopee / Lazada split of Marketplace GMV by month (v1.42.0: the SAME month buckets as gmv_marketplace, no extra read).
 */
export async function getGmvActualsSynced(months: readonly string[], nowKey: string, opts?: {fresh?: boolean}): Promise<{gmv: GmvActuals; webSyncedAt: string | null; webNet: ActualCell[]; mpSplit: (MarketplaceSplit | null)[]}> {
  if (usingPlanMock() || months.length === 0) return {gmv: noGmvActuals(months), webSyncedAt: null, webNet: months.map(() => GAP), mpSplit: months.map(() => null)};
  const today = phDay(Date.now());
  const fromDay = `${months[0].slice(0, 7)}-01`;
  const [orders, events, digests, daily, crm, shopeeOrders] = await Promise.all([
    soft(getPosOrders, 'pos_orders'), soft(getPosEvents, 'pos_events'), soft(getDigests, 'digest_archive'), soft(getMarketplaceDaily, 'marketplace_daily_sales'),
    soft(() => getCrmOrdersForPlan(fromDay, opts), 'crm orders'),
    soft(getShopeeOrdersDaily, 'marketplace_orders_daily'),
  ]);
  const pos = orders && events ? {orders, events} : null;
  // Same definition as the Sales page: stored digests' per-day figures plus the backend's per-day rows and Shopee's My Orders days (D1, plan
  // 2026-12-10: GMV is Gross, so Shopee's order-price Gross where an order file exists), merged by rollupChannels. Never Net.
  let buckets = null;
  if (digests && fromDay <= today) {
    try {
      buckets = rollupChannels({fromDay, toDay: today, channels: ['shopee', 'lazada'], granularity: 'month', digests: [...digests, ...dailyRowsToDigests(daily ?? []), ...ordersRowsToDigests(shopeeOrders ?? [])], website: null, offline: null});
    } catch (error) {
      console.warn(`plan actuals: marketplace rollup failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const gmv_events = eventsCells(months, nowKey, pos);
  const gmv_website = websiteCells(months, nowKey, crm);
  const gmv_marketplace = marketplaceCells(months, nowKey, buckets);
  return {gmv: {gmv_events, gmv_website, gmv_marketplace, gmv_total: totalCells([gmv_events, gmv_website, gmv_marketplace])}, webSyncedAt: crm?.syncedAt ?? null, webNet: websiteNetCells(months, nowKey, crm), mpSplit: marketplaceSplit(months, nowKey, buckets)};
}

// ---- BHR-03: typed monthly lines ------------------------------------------------------------------------------------------------
/** The service-role client for plan writes (the RPCs). Null in mock mode: nothing is saved there. */
export function planClient() {
  return usingPlanMock() ? null : createClient(url as string, serviceKey as string, {auth: {persistSession: false}});
}

/**
 * The typed lines (the workbook's input rows: costs, stock bought, funding, one-time payments, and ROAS) by plan month (pesos, null = empty). Never cached: a person just typed it. Null when the read failed or the table is
 * not applied: the page then shows no typed numbers and no inputs (it never lets someone type blind over values it could not read).
 */
export async function getTypedLines(months: readonly string[]): Promise<{lines: LineSeries} | null> {
  // BHR-10: the P&L overrides are stored rows too (by their own metric id), read here and applied by resolveActuals.
  const lines: Record<string, (number | null)[]> = Object.fromEntries([...ALL_LINE_IDS, ...OVERRIDE_IDS].map((id) => [id, months.map(() => null)]));
  const sb = planClient();
  if (!sb) return {lines}; // mock mode: nothing typed, nothing saved
  try {
    const rows = await fetchAllRows('plan_actuals', (from, to) => sb.from('plan_actuals').select('month,metric,amount_php').order('month', {ascending: true}).order('metric', {ascending: true}).range(from, to));
    for (const r of rows as unknown as Array<{month: string; metric: string; amount_php: number | string}>) {
      const i = months.indexOf(r.month);
      if (i >= 0 && lines[r.metric]) lines[r.metric][i] = Number(r.amount_php);
    }
    return {lines};
  } catch (error) {
    console.warn(`plan actuals: typed lines read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}


// ---- BHR-15: Event costs for the Sales page's Offline net ------------------------------------------------------------------------
const EVENT_COST_METRICS = ['event_costs', ...EVENT_COST_PART_IDS];
const readEventCostRows = unstable_cache(
  async (): Promise<EventCostRow[]> => {
    const sb = createClient(url as string, serviceKey as string, {auth: {persistSession: false}});
    const rows = await fetchAllRows('plan_actuals', (from, to) => sb.from('plan_actuals').select('month,metric,amount_php').in('metric', EVENT_COST_METRICS).order('month', {ascending: true}).order('metric', {ascending: true}).range(from, to));
    return (rows as unknown as Array<{month: string; metric: string; amount_php: number | string}>).map((r) => ({month: r.month, metric: r.metric, amount: Number(r.amount_php)}));
  },
  ['plan-event-costs'],
  {revalidate: 60, tags: [PLAN_TAG]}, // a P&L line save expires PLAN_TAG (src/plan-actions.ts), so a typed Event costs shows on Sales at once
);
/**
 * Event costs and its 4 lines by month (plan_actuals, pesos), for Sales → Compare channels → Net → Offline (src/offline-event-costs.ts). Null in mock
 * mode or when the read fails: Offline net then stays the POS net with no note, never a crash.
 */
export async function getEventCostRows(): Promise<EventCostRow[] | null> {
  if (usingPlanMock()) return null;
  try {
    return await readEventCostRows();
  } catch (error) {
    console.warn(`plan actuals: event costs read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

// ---- BHR-10: the change log ---------------------------------------------------------------------------------------------------------
/**
 * Every logged change to the plan months (edits and clears of a line or override, closes, unlocks), newest first, mapped by mapPlanLog (a row it
 * cannot name is dropped). Never cached: it moves with every save, and the save's revalidatePath brings it back fresh like the lines. Selects only
 * the log columns (no id). Mock mode: none. Null when the read failed: a page must then show no log, never a wrong one.
 */
export async function getPlanLog(months: readonly string[]): Promise<PlanLogEntry[] | null> {
  const sb = planClient();
  if (!sb || months.length === 0) return [];
  try {
    const rows = await fetchAllRows('plan_actuals_log', (from, to) => sb.from('plan_actuals_log').select('at,actor,month,metric,action,old_value,new_value,reason,meta').order('at', {ascending: false}).order('id', {ascending: false}).range(from, to));
    return mapPlanLog(rows, months);
  } catch (error) {
    console.warn(`plan actuals: change log read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

// ---- BHR-04: closed months --------------------------------------------------------------------------------------------------------
/** Closed months by 'YYYY-MM-01', never cached. Null when the read failed: the page then shows no close controls (and no inputs). */
export async function getMonthCloses(): Promise<Record<string, ClosedMonth> | null> {
  const sb = planClient();
  if (!sb) return {};
  try {
    const rows = await fetchAllRows('plan_month_closes', (from, to) => sb.from('plan_month_closes').select('month,plan_version,closed_by,closed_at,gmv_snapshot').order('month', {ascending: true}).range(from, to));
    return Object.fromEntries((rows as unknown as Array<{month: string; plan_version: number; closed_by: string; closed_at: string; gmv_snapshot: Record<string, ActualCell>}>)
      .map((r) => [r.month, {by: r.closed_by, at: r.closed_at, planVersion: Number(r.plan_version), gmv: r.gmv_snapshot ?? {}} satisfies ClosedMonth]));
  } catch (error) {
    console.warn(`plan actuals: month closes read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

// ---- BHR-05: plan versions ---------------------------------------------------------------------------------------
/**
 * Targets of the versions the closed months closed under, for those months only (a closed month is judged against its own version). Never cached.
 * Null when the read failed: without them a closed month would silently show the newest version, so the page treats it like unreadable closes.
 */
export async function getClosedTargets(closes: Readonly<Record<string, ClosedMonth>>): Promise<ClosedTargetRow[] | null> {
  const sb = planClient();
  const months = Object.keys(closes);
  if (!sb || months.length === 0) return [];
  try {
    const versions = [...new Set(Object.values(closes).map((c) => c.planVersion))];
    const rows = await fetchAllRows('plan_targets', (from, to) => sb.from('plan_targets').select('plan_version,month,metric,value').in('plan_version', versions).in('month', months).order('plan_version').order('month').order('metric').range(from, to));
    return rows as unknown as ClosedTargetRow[];
  } catch (error) {
    console.warn(`plan targets: closed-month versions read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * What /health-report shows, read once for the page AND for Ask Coop's get_plan_pnl (BHR-14, app/api/chat/plan-seam.ts), so the two cannot drift:
 * the synced GMV, the typed lines and the closes, and the plan with each closed month judged against the version it closed under (BHR-05).
 * typed / closes null = unreadable. If the closed months' versions cannot be read, a closed month would silently show the newest one, so closesOk is
 * false and the page treats it like unreadable closes (notice, no edits).
 */
export async function getPlanReport(livePlan: PlanData, nowKey: string): Promise<{plan: PlanData; gmv: GmvActuals; webSyncedAt: string | null; webNet: ActualCell[]; mpSplit: (MarketplaceSplit | null)[]; typed: {lines: LineSeries} | null; closes: Record<string, ClosedMonth> | null; closesOk: boolean}> {
  const [{gmv, webSyncedAt, webNet, mpSplit}, typed, closes] = await Promise.all([getGmvActualsSynced(livePlan.months, nowKey), getTypedLines(livePlan.months), getMonthCloses()]);
  const closedTargets = closes ? await getClosedTargets(closes) : null;
  const plan = closes && closedTargets ? overlayClosedTargets(livePlan, closes, closedTargets) : livePlan;
  return {plan, gmv, webSyncedAt, webNet, mpSplit, typed, closes, closesOk: closes !== null && closedTargets !== null};
}

/**
 * BHR-11: the plan a target save works from, read NOW (never the minute-cached page read): the newest version with the closed months overlaid
 * (each closed month holds the version it closed under, as the page shows it), and the closes. Null when anything could not be read (the save then
 * refuses: it never recomputes from a plan it could not see whole) or there is no stored version.
 */
export async function getPlanForSave(): Promise<{plan: PlanData; closes: Record<string, ClosedMonth>} | null> {
  const sb = planClient();
  if (!sb) return null;
  try {
    const plan = await readNewestPlan(sb);
    if (plan.versionId === null) return null;
    const closes = await getMonthCloses();
    if (!closes) return null;
    const closed = await getClosedTargets(closes);
    if (!closed) return null;
    return {plan: overlayClosedTargets(plan, closes, closed), closes};
  } catch (error) {
    console.warn(`plan save: plan read failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

export interface PlanVersionInfo {id: number; label: string; reason: string | null; by: string | null; at: string}
/** The newest plan versions (who, when, why), newest first. Empty when unreadable. */
export async function getPlanVersions(limit = 8): Promise<PlanVersionInfo[]> {
  const sb = planClient();
  if (!sb) return [];
  const {data, error} = await sb.from('plan_versions').select('id,label,reason,created_by,created_at').order('id', {ascending: false}).limit(limit);
  if (error) { console.warn(`plan versions read failed: ${error.message}`); return []; }
  return (data ?? []).map((r) => ({id: Number(r.id), label: r.label as string, reason: (r.reason as string | null) ?? null, by: (r.created_by as string | null) ?? null, at: r.created_at as string}));
}

/**
 * BHR-10 Slice D: target and setting edits for History, newest version first: the view plan_target_changes (each version against the one before it;
 * supabase/plan_report.sql). Never cached: it moves with every target save. Mock mode: none. Null when the read failed (the page then shows no
 * History, never a partial one); [] when the view is not applied yet.
 */
export async function getPlanTargetChanges(): Promise<PlanTargetChange[] | null> {
  const sb = planClient();
  if (!sb) return [];
  try {
    const rows = await fetchAllRows('plan_target_changes', (from, to) => sb.from('plan_target_changes').select('plan_version,label,reason,created_by,created_at,month,metric,old_value,new_value,meta')
      .order('plan_version', {ascending: false}).order('metric', {ascending: true}).order('month', {ascending: true}).range(from, to));
    return mapTargetChanges(rows as unknown as Record<string, unknown>[]);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    // Not applied on this database yet: the old plan_edit_targets cannot make an input-target version either, so there is nothing to list.
    // Only the view itself missing counts (PostgREST's schema-cache miss, or Postgres' relation not found); a missing COLUMN is drift: null.
    if (/Could not find the table|relation "(public\.)?plan_target_changes" does not exist/.test(msg)) return [];
    console.warn(`plan targets: change history read failed: ${msg}`);
    return null;
  }
}
