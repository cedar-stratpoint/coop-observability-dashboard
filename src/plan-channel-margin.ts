// BHR-12: each channel's net revenue and gross margin per month, for the Health Report's channel cards and their "See all months" table.
// Pure, no I/O. Gross margin = (net revenue − that channel's typed COGS) ÷ net revenue × 100. No net or no COGS = a gap ("waiting"), never 0.
import {GAP, fmtPlan, monthTag, type ActualCell, type LineId} from './plan-compute';
import {pctOfGmv, shown, type ChannelWaterfall} from './plan-cm3';

export type ChannelId = 'gmv_events' | 'gmv_website' | 'gmv_marketplace';
export const CHANNEL_NAME: Readonly<Record<ChannelId, string>> = {gmv_events: 'Events', gmv_website: 'Website', gmv_marketplace: 'Marketplace'};
/** "Nov ’26" */
export const monthText = (m: string): string => monthTag(m).replace("'", ' ’');

/** Each channel's product cost: the P&L's typed COGS line (plan_actuals), per month. */
export const CHANNEL_COGS: Readonly<Record<ChannelId, LineId>> = {gmv_events: 'events_cogs', gmv_website: 'website_cogs', gmv_marketplace: 'marketplace_cogs'};

/**
 * Net revenue per month. Events (Σ pos_orders.total, non-voided) and Marketplace (Shopee confirmed + Lazada net of cancelled/returned) are
 * treated as net (Lazada's part is its order price before vouchers; see NET_HELP), so their net IS their effective GMV cell: an override or a closed month's snapshot carries through. Website GMV is Shopify gross,
 * so its net is the separate Σ totalPrice series, read live (closed months have no net snapshot). `websiteNet` null = not read: every month waits.
 */
export function channelNetCells(channel: ChannelId, gmv: readonly ActualCell[], websiteNet: readonly ActualCell[] | null): ActualCell[] {
  if (channel !== 'gmv_website') return [...gmv];
  return gmv.map((_, i) => websiteNet?.[i] ?? GAP);
}

const PARTIAL_NOTE = 'Net revenue is partial for this month, so this margin is not final.';

/** Gross margin % per month (52 = 52%). A partial net gives a partial margin. Net ≤ 0 has no margin. */
export function channelMarginCells(net: readonly ActualCell[], cogs: readonly (number | null)[] | undefined): ActualCell[] {
  return net.map((n, i) => {
    const c = cogs?.[i];
    if (n.value === null || n.value <= 0 || typeof c !== 'number') return GAP;
    const value = Math.round(((n.value - c) / n.value) * 100 * 100) / 100;
    return n.state === 'partial' ? {value, state: 'partial', note: PARTIAL_NOTE} : {value, state: 'ok'};
  });
}

/** "52.0%", "−4.3%", or "—" when waiting. */
export const fmtMarginPct = (v: number | null | undefined): string => (v === null || v === undefined || Number.isNaN(v) ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);

export interface ChannelMonthRow {month: string; /** Its plan month index. */ index: number; current: boolean; partial: boolean; gmv: ActualCell; target: number | null; actual: ChannelWaterfall; plan: ChannelWaterfall}

/** BHR-13: the "See all months" table: every plan month up to and including the current one (it reads "so far"), newest first, with that channel's
 * CM1 / CM2 / CM3 waterfall (src/plan-cm3.ts) actual and target. Future months are left out. */
export function channelMonthRows(i: {months: readonly string[]; nowKey: string; gmv: readonly ActualCell[]; targets: readonly (number | null)[] | undefined; cm: readonly {actual: ChannelWaterfall; target: ChannelWaterfall}[]}): ChannelMonthRow[] {
  const rows: ChannelMonthRow[] = [];
  i.months.forEach((m, k) => {
    const mk = m.slice(0, 7);
    if (mk > i.nowKey || !i.cm[k]) return;
    const gmv = i.gmv[k] ?? GAP, {actual, target} = i.cm[k];
    rows.push({month: m, index: k, current: mk === i.nowKey, partial: gmv.state === 'partial' || actual.cm3.partial, gmv, target: i.targets?.[k] ?? null, actual, plan: target});
  });
  return rows.reverse();
}

/** BHR-13: a channel card month box's CM3 line (₱; % of GMV, or partial; the CM3 target). `value` '—' = waiting, never 0. */
export interface Cm3Line {value: string; neg: boolean; note: string; negNote: boolean; target: string}
/** Red below zero; "partial" like the margin line; waiting when the waterfall has no CM3 yet. */
export function cm3Line(a: ChannelWaterfall, t: ChannelWaterfall): Cm3Line {
  const v = shown(a.cm3.value), pct = pctOfGmv(v, a.gmv.value);
  return {value: v === null ? '—' : fmtPlan('php', v), neg: v !== null && v < 0, note: v === null ? '' : a.cm3.partial ? 'partial' : pct === null ? '' : `${fmtMarginPct(pct)} of GMV`, negNote: !a.cm3.partial && pct !== null && pct < 0, target: fmtPlan('php', shown(t.cm3.value))};
}

/** What each channel's net revenue is, for the table's tip. Website's net is not frozen at close: a closed month reads it live. */
export const NET_HELP: Readonly<Record<ChannelId, string>> = {
  gmv_events: 'Net revenue = Events GMV: POS order totals after discounts, voided orders left out (already net). A closed month uses its frozen snapshot.',
  gmv_marketplace: 'Net revenue = Marketplace GMV: Shopee confirmed sales plus Lazada orders without cancelled and returned ones. The Lazada part is the order price BEFORE vouchers (Lazada\'s own figure), so it reads higher than what was paid. A closed month uses its frozen snapshot.',
  gmv_website: 'Net revenue = what customers paid: each Shopify order total after discounts, including shipping and tax, refunds not subtracted. It is read live from the CRM, closed months too (no snapshot), so it can move after a close. GMV here is Shopify gross sales (line price × quantity).',
};
