import {getDigests} from '@/src/data';
import {requireZoomyData} from '@/src/active-context';
import {getBrief} from '@/src/salesSignals';
import {pickIndex} from '@/src/week';
import {salesWeeks} from '@/src/sales-week-nav';
import {ChannelOverview, type Channel} from '@/components/analyst/channel-compare';
import {HomeLanding} from '@/components/analyst/home-landing';
import {OfflineChannelCard} from '@/components/analyst/offline-channel-card';
import {getPosOrders} from '@/src/pos-sales';
import {computeKpis, filterOrdersByRange, offlineCompareMetrics} from '@/src/pos-sales-compute';
import {getDailyTarget} from '@/src/pos-target';
import {progress as computeProgress, todaysRevenue} from '@/src/pos-target-compute';
import type {SalesKpis} from '@/src/pos-sales-types';
import type {DailyProgress} from '@/src/pos-target-types';
import {inRange, periodDays, websiteRangeMetrics} from '@/src/custom-range';
import {crmConfigured, getCrmOrders} from '@/src/crm-data';
import {getEventCostRows} from '@/src/plan-data';
import {offlineEventCosts, type OfflineEventCosts} from '@/src/offline-event-costs';
import {isRangeRequest} from '@/src/sales-range';
import {loadSalesRange} from '@/src/sales-range-load';
import {SalesRangeView} from '@/components/analyst/sales-range-view';
import {getMarketplaceDaily} from '@/src/marketplace-daily-data';
import {overlayShopeeFacts} from '@/src/shopee-facts-overlay';
import {getShopeeSyncStatus} from '@/src/shopee-sync-data';

export const dynamic = 'force-dynamic'; // reflect the latest archive when live

// All channels, including offline, are selected by default on the compare
// Overview (PO decision 2026-09-07). Offline is filtered to the same window as
// the digest (the period, or the custom range inside it), so the headline totals
// share one basis. Trend arrows still exclude offline (see CombinedKpis).
const ALL_CHANNELS: Channel[] = ['shopee', 'lazada', 'website', 'offline'];
const DEFAULT_CHANNELS: Channel[] = ['shopee', 'lazada', 'website', 'offline'];

// Offline 30-day KPIs for the Overview home card. Isolated + fail-soft: an
// offline data hiccup must never break the core (digest-driven) Overview — on
// any error the card is simply omitted.
async function offlineKpis(): Promise<SalesKpis | null> {
  try {
    const orders = filterOrdersByRange(await getPosOrders(), '30d');
    return computeKpis(orders);
  } catch {
    return null;
  }
}

// Offline metrics for the period's window, for the Compare
// Channels chart. Same fail-soft contract: null on any error so the chart just omits offline.
// BHR-15: its Net takes out the event costs of those days (Event costs from the Health Report; a part month by its share of days).
async function offlineCompare(range: {from: string; to: string}): Promise<(NonNullable<ReturnType<typeof offlineCompareMetrics>> & {eventCosts: OfflineEventCosts | null}) | null> {
  try {
    const [orders, costRows] = await Promise.all([getPosOrders(), getEventCostRows()]);
    const m = offlineCompareMetrics(orders.filter((o) => inRange(o.created_at, range)));
    if (!m) return null;
    const days = periodDays(range.from, range.to);
    return {...m, eventCosts: offlineEventCosts(costRows, days.min, days.max)};
  } catch {
    return null;
  }
}

// Website gross (before discounts) for the week, from the same CRM orders the date-range view uses: the stamped digest carries no
// gross. Fail-soft: null just leaves Website's Gross bar as "—".
async function websiteWeekGross(range: {from: string; to: string}): Promise<number | null> {
  try {
    const orders = crmConfigured() ? await getCrmOrders() : null;
    return orders ? (websiteRangeMetrics(orders, range).metrics?.gross ?? null) : null;
  } catch {
    return null;
  }
}

// Today's revenue (Manila day) vs the owner-set goal, for the landing's compact
// health bar. Same fail-soft contract: null on any error hides the bar.
// getPosOrders is React-cached, so this shares the fetch with offlineKpis().
async function offlineDailyProgress(): Promise<DailyProgress | null> {
  try {
    const target = await getDailyTarget();
    return computeProgress(todaysRevenue(await getPosOrders()), target.amount);
  } catch {
    return null;
  }
}

// The Shopee sync card's first status. Fail-soft like the offline readers: any error just leaves the card out.
async function shopeeSyncStatus() {
  try {
    return await getShopeeSyncStatus();
  } catch {
    return null;
  }
}

export default async function Page(props: {searchParams: Promise<{week?: string; channel?: string; from?: string; to?: string; span?: string}>}) {
  await requireZoomyData(); // Zoomy-only overview — bounce a non-Zoomy viewer to /uploads
  const searchParams = await props.searchParams;
  // Customer PII is masked inside getDigests() (server-only) rather than here, so
  // every route is fail-closed — see src/data.ts + src/pii.ts.
  const digests = await getDigests();
  const idx = pickIndex(digests, searchParams.week);
  const row = digests[idx];
  if (!row) return <div className="p-10 text-muted-foreground">No digests archived yet.</div>;
  const priorRow = digests[idx + 1] ?? null; // the next-older period, for KPI deltas

  // Home ("What should we do today?") is the default; a ?channel opens the unified
  // overview — 'all' (or an unknown value) selects every channel, a single channel
  // starts filtered to it (drills into its detail).
  const ch = searchParams.channel;
  if (!ch) {
    const [kpis, progress] = await Promise.all([offlineKpis(), offlineDailyProgress()]);
    return (
      <>
        <HomeLanding row={row} progress={progress} />
        {kpis && (
          <div className="mx-auto -mt-6 max-w-5xl px-6 pb-12 md:px-10">
            <OfflineChannelCard kpis={kpis} />
          </div>
        )}
      </>
    );
  }
  const initial = ALL_CHANNELS.includes(ch as Channel) ? [ch as Channel] : DEFAULT_CHANNELS;
  // ?from&to (PH days) or ?span=all widen this same page past the selected week: totals, ad spend, ROAS and top products for any
  // dates, built from every stored digest (src/sales-range.ts). With no dates the weekly view below is unchanged.
  // Sales opens on All time; a week, dates or a span in the link are optional narrowings.
  const narrowed = Boolean(searchParams.week || searchParams.from || searchParams.to || searchParams.span);
  const span = {from: searchParams.from, to: searchParams.to, span: narrowed ? searchParams.span : 'all'};
  if (isRangeRequest(span)) {
    const [view, syncStatus] = await Promise.all([loadSalesRange(span, digests), shopeeSyncStatus()]);
    return <SalesRangeView view={view} initialChannels={initial} shopeeSync={{status: syncStatus, at: new Date().toISOString()}} />;
  }
  const week = {from: row.window_from, to: row.window_to};
  const [offline, websiteGross, daily, syncStatus] = await Promise.all([offlineCompare(week), websiteWeekGross(week), getMarketplaceDaily(), shopeeSyncStatus()]);
  // Shopee figures come from the imported daily facts when every day of the week has one, so this view agrees with the date-range view.
  const shopee = overlayShopeeFacts(row, daily);
  const moved = shopee.facts != null && shopee.published != null && shopee.facts !== shopee.published;
  return (
    <>
      {moved && (
        <p className="mx-auto max-w-5xl px-6 pt-4 text-xs text-muted-foreground md:px-10">
          Shopee sales use the imported daily report (₱{shopee.facts!.toLocaleString()}). The digest published ₱{shopee.published!.toLocaleString()}.
        </p>
      )}
      <ChannelOverview brief={getBrief()} row={shopee.row} priorRow={priorRow} initialChannels={initial} weeks={salesWeeks(digests)} offline={offline} websiteGross={websiteGross} shopeeSync={{status: syncStatus, at: new Date().toISOString()}} />
    </>
  );
}
