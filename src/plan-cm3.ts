// BHR-10 Slice C / BHR-13: CM1, CM2 and CM3 split by channel (Marketplace = Shopee + Lazada, Events, Website). Pure, no I/O, in pesos.
// Each channel: its GMV − its COGS = CM1; − its delivery cost = CM2; − its own ad spend − its share of Content & Socials and Other (by GMV) = CM3.
// Delivery: platform fees 59 + fulfilment 60 split between Marketplace and Website by their GMV; Events carries events cost 61.
// Rows are the Business Plan sheet's own row numbers. A line whose inputs are missing is null (it waits) and says which rows it waits for:
// nothing is invented. The three channels add up to the sheet's CM1 (56), CM2 (62) and CM3 (72); any residual goes to Events.
import {GAP, type ActualCell} from './plan-compute';
import {TYPED_ROW, feedNames, rowName, sheetRow, targetId} from './plan-sheet';
import type {MarketplaceSplit} from './plan-gmv';

export type ChannelId = 'mp' | 'ev' | 'web';
export interface Cm3Cell {value: number | null; partial?: boolean}
/** One value of the sheet by row number (the actuals line or the targets line). */
export type Cm3Get = (row: number) => Cm3Cell;
export interface Cm3Split {mp: number; ev: number; web: number; /** An input was partial (understated), so the split is too. */ partial: boolean}

/** The sheet rows each channel is built from: GMV, COGS, own ad spend. Delivery: platform fees 59 and fulfilment 60 (Marketplace and Website), events cost 61 (Events). */
export const CM3_CHANNELS: Readonly<Record<ChannelId, {gmv: number; cogs: number; ad: number}>> = {
  mp: {gmv: 48, cogs: 52, ad: 66},
  ev: {gmv: 50, cogs: 54, ad: 68},
  web: {gmv: 49, cogs: 53, ad: 67},
};
/** The Health Report's channel ids (the GMV metric ids) to this module's. */
export const CM_CHANNEL: Readonly<Record<'gmv_marketplace' | 'gmv_events' | 'gmv_website', ChannelId>> = {gmv_marketplace: 'mp', gmv_events: 'ev', gmv_website: 'web'};
const IDS: readonly ChannelId[] = ['mp', 'ev', 'web'];
const SHARED = [69, 70]; // Content & Socials, Other spend: shared by GMV
const FEES = [59, 60]; // platform fees + fulfilment: Marketplace and Website, by GMV
const GMV_ROWS = IDS.map((c) => CM3_CHANNELS[c].gmv);

/** One line of the waterfall: its value (null = waiting), whether an input was partial, and the sheet rows still empty that it needs. */
export interface CmValue {value: number | null; partial: boolean; missing: readonly number[]; /** Events only: this line took a residual (e.g. platform fees with no Marketplace or Website GMV to split them by). */ absorbed?: boolean}
export const CM_LINES = ['gmv', 'productCost', 'cm1', 'delivery', 'cm2', 'ownAds', 'shared', 'cm3'] as const;
export type CmLine = (typeof CM_LINES)[number];
/** One channel's month: GMV → − product cost → CM1 → − delivery → CM2 → − own ads → − shared spend → CM3. */
export type ChannelWaterfall = Record<CmLine, CmValue>;
export type CmWaterfalls = Record<ChannelId, ChannelWaterfall>;

const combine = (parts: readonly CmValue[], fn: (v: number[]) => number): CmValue => {
  const missing = [...new Set(parts.flatMap((p) => p.missing))].sort((a, b) => a - b);
  const partial = parts.some((p) => p.partial);
  return parts.some((p) => p.value === null) ? {value: null, partial, missing} : {value: fn(parts.map((p) => p.value as number)), partial, missing: []};
};
/** Below this (pesos) a subtotal's difference from the sheet total is float noise, not a residual. */
const RESIDUAL_EPS = 0.005;
const GAP_V: CmValue = {value: null, partial: false, missing: []};
const sum = (v: number[]) => v.reduce((t, x) => t + x, 0);

/** Every channel's waterfall for one month (actuals or targets, by `get`). */
export function cmWaterfall(get: Cm3Get): CmWaterfalls {
  const read = (row: number): CmValue => { const c = get(row); return c.value === null || !Number.isFinite(c.value) ? {value: null, partial: false, missing: [row]} : {value: c.value, partial: !!c.partial, missing: []}; };
  const gmvs = GMV_ROWS.map(read);
  const [gm, , gw] = gmvs;
  const fees = FEES.map(read), shared = SHARED.map(read);
  const out = {} as CmWaterfalls;
  for (const c of IDS) {
    const ch = CM3_CHANNELS[c];
    const gmv = read(ch.gmv), productCost = read(ch.cogs), ownAds = read(ch.ad);
    const cm1 = combine([gmv, productCost], ([g, p]) => g - p);
    // A channel's share of a cost split by GMV: none when the base has no GMV (the residual then goes to Events, so the totals still add up).
    const delivery = c === 'ev' ? read(61) : combine([...fees, gm, gw, gmv], ([f, u, m, w, g]) => (m + w > 0 ? ((f + u) * g) / (m + w) : 0));
    const share = combine([...shared, ...gmvs, gmv], ([a, b, m, e, w, g]) => (m + e + w > 0 ? ((a + b) * g) / (m + e + w) : 0));
    out[c] = {gmv, productCost, cm1, delivery, cm2: GAP_V, ownAds, shared: share, cm3: GAP_V};
  }
  // Each subtotal adds up to the sheet's own total: the residual (rounding, or a cost with no GMV base to split it by) goes to Events' line above it.
  const settle = (level: 'cm1' | 'cm2' | 'cm3', total: number, line: 'productCost' | 'delivery' | 'shared') => {
    const t = read(total);
    if (t.value === null || IDS.some((c) => out[c][level].value === null)) return;
    let r = t.value - sum(IDS.map((c) => out[c][level].value as number));
    if (Math.abs(r) < RESIDUAL_EPS) r = 0; // float noise (a sub-centavo residual) is not a residual: a month with no events stays exactly 0
    const ev = out.ev;
    if (r !== 0) ev[line] = {...ev[line], value: (ev[line].value as number) - r, absorbed: true};
    ev[level] = {...ev[level], value: (ev[level].value as number) + r, partial: ev[level].partial || t.partial};
  };
  settle('cm1', 56, 'productCost');
  for (const c of IDS) out[c].cm2 = combine([out[c].cm1, out[c].delivery], ([a, d]) => a - d);
  settle('cm2', 62, 'delivery');
  for (const c of IDS) out[c].cm3 = combine([out[c].cm2, out[c].ownAds, out[c].shared], ([a, o, s]) => a - o - s);
  settle('cm3', 72, 'shared');
  return out;
}
/** CM3 per channel for one month, or null when any channel waits (the BHR-10 split; the same computation as the waterfall). */
export function cm3ByChannel(get: Cm3Get): Cm3Split | null {
  const w = cmWaterfall(get);
  if (IDS.some((c) => w[c].cm3.value === null)) return null;
  return {mp: w.mp.cm3.value as number, ev: w.ev.cm3.value as number, web: w.web.cm3.value as number, partial: IDS.some((c) => w[c].cm3.partial)};
}

/** One month of every channel: actuals (from the computed sheet lines) and targets (from the plan's target lines). */
export interface CmMonth {actual: CmWaterfalls; target: CmWaterfalls}
/** The waterfalls for every plan month. `sheet` = sheetActuals(...) (the worksheet's own actual lines), so the cards, table and panel match it. */
export function cmMonths(plan: {months: readonly string[]; targets: Readonly<Record<string, readonly (number | null)[]>>}, sheet: Readonly<Record<number, readonly ActualCell[]>>): CmMonth[] {
  return plan.months.map((_, i) => ({
    actual: cmWaterfall((row) => { const c = sheet[row]?.[i] ?? GAP; return {value: c.value, partial: c.state === 'partial'}; }),
    target: cmWaterfall((row) => { const r = sheetRow(row); return {value: r ? (plan.targets[targetId(r)]?.[i] ?? null) : null}; }),
  }));
}

/** x as a share of GMV, in percent (52 = 52%); null when either is missing or GMV is not above zero. */
/** A peso figure for display: anything under half a peso is 0, so float noise never reads "−₱0k" or turns red. */
export const shown = (v: number | null): number | null => (v === null ? null : Math.abs(v) < 0.5 ? 0 : v);
export const pctOfGmv = (v: number | null, gmv: number | null): number | null => (v === null || gmv === null || gmv <= 0 ? null : (v / gmv) * 100);

/** What a waiting line waits for, in words: "fill Marketplace COGS", "Events GMV not in yet, or type it". Typed rows to fill first, then synced GMV (an admin can type over it). */
export function waitingFor(missing: readonly number[]): string {
  const typed = missing.filter((r) => TYPED_ROW[r]);
  const synced = missing.filter((r) => !TYPED_ROW[r]);
  return [typed.length ? `fill ${feedNames(typed)}` : '', synced.length ? `${synced.map(rowName).join(', ')} not in yet, or type it` : ''].filter(Boolean).join('; ') || 'waiting';
}

/**
 * v1.42.0 (owner 2026-12-09): the Shopee / Lazada split shown under the Marketplace panel's GMV, only when it adds up to that GMV within ₱1.
 * A closed month's frozen snapshot or an owner override can differ from the live split: then no split, never one that does not add up.
 */
export function splitThatAddsUp(gmv: number | null, split: MarketplaceSplit | null | undefined): MarketplaceSplit | null {
  if (gmv === null || !split) return null;
  return Math.abs((split.shopee ?? 0) + (split.lazada ?? 0) - gmv) <= 1 ? split : null;
}
