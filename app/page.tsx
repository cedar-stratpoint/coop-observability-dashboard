import {getLazadaLive} from '@/src/lazada-live-data';
import {SalesNavProvider} from '@/components/analyst/sales-nav-pending';
import {getDigests} from '@/src/data';
import {requireZoomyData} from '@/src/active-context';
import {getBrief} from '@/src/salesSignals';
import {pickIndex} from '@/src/week';
import {salesWeeks} from '@/src/sales-week-nav';
import {weekSeries, type WeekSources} from '@/src/sales-week';
import {ChannelOverview, type Channel} from '@/components/analyst/channel-compare';
import {HomeLanding} from '@/components/analyst/home-landing';
import {OfflineChannelCard} from '@/components/analyst/offline-channel-card';
import {getPosOrders} from '@/src/pos-sales';
import {computeKpis, filterOrdersByRange} from '@/src/pos-sales-compute';
import {getDailyTarget} from '@/src/pos-target';
import {progress as computeProgress, todaysRevenue} from '@/src/pos-target-compute';
import type {SalesKpis} from '@/src/pos-sales-types';
import type {DailyProgress} from '@/src/pos-target-types';
import {crmConfigured, getCrmOrders} from '@/src/crm-data';
import {getEventCostRows} from '@/src/plan-data';
import {firstDigestDay, isRangeRequest} from '@/src/sales-range';
import {periodDays, phDay} from '@/src/custom-range';
import {loadSalesRange} from '@/src/sales-range-load';
import {SalesRangeView} from '@/components/analyst/sales-range-view';
import {getMarketplaceDaily} from '@/src/marketplace-daily-data';
import {getShopeeOrdersDaily} from '@/src/shopee-orders-data';
import {ordersDaySales} from '@/src/daily-sales-digests';
import {overlayShopeeFacts} from '@/src/shopee-facts-overlay';
import {getShopeeSyncStatus} from '@/src/shopee-sync-data';

export const dynamic = 'force-dynamic'; // reflect the latest archive when live

// All channels, including offline, are selected by default on the compare
// Overview (PO decision 2026-09-07). Offline is filtered to the same window as
// the digest (the period, or the custom range inside it), so the headline totals
// share one basis. The week view's tiles and their change cover every selected channel, offline included (src/sales-week.ts).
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

// The week view's sources, each read ONCE for the 5 weeks it shows (src/sales-week.ts builds every week from them). Fail-soft per source:
// POS orders null = Offline left out; event costs null = Offline Net is the POS net; CRM null = Website gross "—".
// Lazada is read live for the 5 weeks shown (fromDay..toDay, clamped to today), the same reader as custom dates, so a week and a custom
// range of the same days agree (owner 2026-12-10); null (not configured, API down) leaves the digests in charge.
async function weekSources(lazadaDays: {fromDay: string; toDay: string}): Promise<WeekSources> {
  const soft = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  const toDay = lazadaDays.toDay < phDay(Date.now()) ? lazadaDays.toDay : phDay(Date.now());
  const [daily, posOrders, eventCostRows, websiteOrders, lazada, shopeeOrders] = await Promise.all([
    soft(getMarketplaceDaily()),
    soft(getPosOrders()),
    soft(getEventCostRows()),
    crmConfigured() ? soft(getCrmOrders()) : Promise.resolve(null),
    soft(getLazadaLive(lazadaDays.fromDay, toDay)),
    soft(getShopeeOrdersDaily()),
  ]);
  const days = lazada?.digest.daily?.lazada;
  return {daily: daily ?? [], posOrders, eventCostRows, websiteOrders, lazadaLive: days ? {fromDay: lazadaDays.fromDay, toDay, days} : null, shopeeOrders: shopeeOrders ? shopeeOrders.map(ordersDaySales) : null};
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
    // The same blocks as the week view (SALES-WEEK-01 W6); Actions come from the newest weekly digest.
    const weeks = salesWeeks(digests);
    const latest = weeks[0] ? (digests.find((d) => d.window_from === weeks[0].from) ?? null) : null;
    return (
      <SalesNavProvider>
        <SalesRangeView view={view} weeks={weeks} latest={latest} initialChannels={initial} shopeeSync={{status: syncStatus, at: new Date().toISOString()}} />
      </SalesNavProvider>
    );
  }
  // The 5 weeks the view shows end with this week; Lazada is read live for all of them at once.
  const fiveWeeks = {fromDay: periodDays(new Date(Date.parse(row.window_from) - 28 * 86_400_000).toISOString(), row.window_to).min, toDay: periodDays(row.window_from, row.window_to).max};
  const [sources, syncStatus] = await Promise.all([weekSources(fiveWeeks), shopeeSyncStatus()]);
  // Shopee figures come from the imported daily facts when every day of the week has one, so this view agrees with the date-range view.
  const shopee = overlayShopeeFacts(row, sources.daily);
  // The selected week and the 4 before it, every one built the same way (tiles, their change, the 5 bars and the chart share it).
  const series = weekSeries(digests, idx, sources);
  // When the imported daily report and the published digest disagree on Shopee, say so quietly under Compare channels (Shopee's own
  // place), never as a line above the page (owner 2026-12-10).
  const shopeeNote = shopee.facts != null && shopee.published != null && shopee.facts !== shopee.published ? `Shopee uses its imported daily report: ₱${shopee.facts.toLocaleString('en-PH')} (the weekly digest said ₱${shopee.published.toLocaleString('en-PH')}).` : null;
  return (
    <SalesNavProvider>
      <ChannelOverview
        brief={getBrief()}
        row={shopee.row}
        initialChannels={initial}
        weeks={salesWeeks(digests)}
        series={series}
        shopeeSync={{status: syncStatus, at: new Date().toISOString()}}
        shopeeNote={shopeeNote}
        bounds={{min: firstDigestDay(digests) ?? phDay(Date.now()), max: phDay(Date.now())}}
      />
    </SalesNavProvider>
  );
}
