// BHR-12: each channel's net revenue and gross margin per month, for the Health Report's channel cards and their "See all months" table.
// Pure, no I/O. Gross margin = (net revenue − that channel's typed COGS) ÷ net revenue × 100. No net or no COGS = a gap ("waiting"), never 0.
import {GAP, type ActualCell, type LineId} from './plan-compute';

export type ChannelId = 'gmv_events' | 'gmv_website' | 'gmv_marketplace';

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

export interface ChannelMonthRow {month: string; current: boolean; partial: boolean; gmv: ActualCell; target: number | null; net: ActualCell; cost: number | null; margin: ActualCell}

/** The "See all months" table: every plan month up to and including the current one (it reads "so far"), newest first. Future months are left out. */
export function channelMonthRows(i: {months: readonly string[]; nowKey: string; gmv: readonly ActualCell[]; targets: readonly (number | null)[] | undefined; net: readonly ActualCell[]; cogs: readonly (number | null)[] | undefined}): ChannelMonthRow[] {
  const margin = channelMarginCells(i.net, i.cogs);
  const rows: ChannelMonthRow[] = [];
  i.months.forEach((m, k) => {
    const mk = m.slice(0, 7);
    if (mk > i.nowKey) return;
    const gmv = i.gmv[k] ?? GAP, net = i.net[k] ?? GAP, cost = i.cogs?.[k];
    rows.push({month: m, current: mk === i.nowKey, partial: gmv.state === 'partial' || net.state === 'partial', gmv, target: i.targets?.[k] ?? null, net, cost: typeof cost === 'number' ? cost : null, margin: margin[k] ?? GAP});
  });
  return rows.reverse();
}

/** What each channel's net revenue is, for the table's tip. Website's net is not frozen at close: a closed month reads it live. */
export const NET_HELP: Readonly<Record<ChannelId, string>> = {
  gmv_events: 'Net revenue = Events GMV: POS order totals after discounts, voided orders left out (already net). A closed month uses its frozen snapshot.',
  gmv_marketplace: 'Net revenue = Marketplace GMV: Shopee confirmed sales plus Lazada orders without cancelled and returned ones. The Lazada part is the order price BEFORE vouchers (Lazada\'s own figure), so it reads higher than what was paid. A closed month uses its frozen snapshot.',
  gmv_website: 'Net revenue = what customers paid: each Shopify order total after discounts, including shipping and tax, refunds not subtracted. It is read live from the CRM, closed months too (no snapshot), so it can move after a close. GMV here is Shopify gross sales (line price × quantity).',
};
