import 'server-only';
import {getDigests} from './data';
import {getPosOrders} from './pos-sales';
import {crmConfigured, getCrmOrders} from './crm-data';
import {phDay} from './custom-range';
import {dailyRowsToDigests, ordersRowsToDigests} from './daily-sales-digests';
import {getShopeeOrdersDaily} from './shopee-orders-data';
import {getMarketplaceDaily} from './marketplace-daily-data';
import {getLazadaLive} from './lazada-live-data';
import {buildSalesRange, firstDigestDay, offlineInput, readWindow, resolveSpan, type SalesRangeView, type SpanRequest} from './sales-range';
import {getShopeeAdsWeeks, getShopeeSkuWeeks} from './shopee-weekly-data';
import {adsWeeksToDigests, skuCoverageNotes, skuWeeksToDigests} from './shopee-weekly-digests';
import type {DigestArchiveRow} from './types';
import {getEventCostRows} from './plan-data';
import {withOfflineEventCosts} from './offline-event-costs';

// A source that fails must never take the page down: that channel says so and the rest still render.
async function soft<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

/**
 * Reads the stored digests, live CRM orders and POS orders and builds the Sales page's range view (any dates, or all time).
 * Pass the digests the page already read to avoid a second read.
 */
export async function loadSalesRange(span: SpanRequest, digests?: DigestArchiveRow[]): Promise<SalesRangeView> {
  const rows = digests ?? (await getDigests());
  const todayDay = phDay(Date.now());
  const [pos, crm, daily, adsWeeks, skuWeeks, costRows, shopeeOrders] = await Promise.all([soft(getPosOrders), crmConfigured() ? soft(getCrmOrders) : Promise.resolve(null), soft(getMarketplaceDaily), soft(getShopeeAdsWeeks), soft(getShopeeSkuWeeks), soft(getEventCostRows), soft(getShopeeOrdersDaily)]);
  const savedDaily = dailyRowsToDigests(daily ?? []);
  const first = [firstDigestDay(rows), firstDigestDay(savedDaily)].filter((d): d is string => d !== null).sort()[0] ?? todayDay;
  // Imported weekly Shopee ads and SKU reports feed ad spend, ROAS and top products; the coverage note is worked out for the dates the page will show.
  const dates = resolveSpan(span, {firstDay: first, todayDay});
  // Lazada live from its API for the dates shown (up to today) and the span before them (Compare with the span before), so both sides of
  // the change use the same live basis: one fetch, one synthetic run created now, so it wins over the digests per day.
  // Null (not configured, token expired, API down) leaves the stored digests in charge.
  const liveDays = readWindow(dates.fromDay, dates.toDay, first);
  const live = await soft(() => getLazadaLive(liveDays.fromDay, liveDays.toDay));
  // Shopee's My Orders days (Gross = order price, Net = payout) win over its Business Insights figure per day (plan 2026-12-10).
  const ordersDigests = ordersRowsToDigests(shopeeOrders ?? []);
  const dailyDigests = [...savedDaily, ...ordersDigests, ...(live ? [live] : [])];
  const weeklyDigests = [...adsWeeksToDigests(adsWeeks ?? []), ...skuWeeksToDigests(skuWeeks ?? [])];
  const view = buildSalesRange({
    span,
    digests: rows,
    dailyDigests,
    website: crm ? {orders: crm, asOf: new Date().toISOString()} : null,
    offline: offlineInput(pos),
    firstDay: first,
    todayDay,
    weeklyDigests,
    weeklyNotes: skuCoverageNotes(skuWeeks ?? [], daily ?? [], dates.fromDay, dates.toDay),
  });
  // BHR-15: Offline's Net in Compare channels takes out the event costs of the dates shown, in By channel and in every Over time bar (each bar its
  // own days). No plan data read (null) = Net stays the POS net, no note.
  const cost = <T extends {fromDay: string; toDay: string; channels: SalesRangeView['channels']}>(x: T): T => ({...x, channels: withOfflineEventCosts(x.channels, costRows, x.fromDay, x.toDay)});
  return {...cost(view), series: {week: view.series.week.map(cost), month: view.series.month.map(cost)}, recentWeeks: view.recentWeeks.map(cost)};
}
