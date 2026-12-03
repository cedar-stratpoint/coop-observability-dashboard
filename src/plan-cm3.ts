// BHR-10 Slice C: CM3 split by channel (Marketplace = Shopee + Lazada, Events, Website). Pure, no I/O, in pesos.
// Each channel: its GMV − its COGS − its delivery cost − its own ad spend − its share of Content & Socials and Other (by GMV). The three add up to CM3.
// Rows are the Business Plan sheet's own row numbers. Any input the formula needs that is missing makes the answer null (the cell waits): nothing is invented.

export type ChannelId = 'mp' | 'ev' | 'web';
export interface Cm3Cell {value: number | null; partial?: boolean}
/** One value of the sheet by row number (the actuals line or the targets line). */
export type Cm3Get = (row: number) => Cm3Cell;
export interface Cm3Split {mp: number; ev: number; web: number; /** An input was partial (understated), so the split is too. */ partial: boolean}

/** The sheet rows each channel is built from: GMV, COGS, COGS % (actual), own ad spend. Delivery: platform fees 59 and fulfilment 60 (Marketplace and Website), events cost 61 (Events). */
export const CM3_CHANNELS: Readonly<Record<ChannelId, {gmv: number; cogs: number; cogsPct: number; ad: number}>> = {
  mp: {gmv: 48, cogs: 52, cogsPct: 24, ad: 66},
  ev: {gmv: 50, cogs: 54, cogsPct: 26, ad: 68},
  web: {gmv: 49, cogs: 53, cogsPct: 25, ad: 67},
};
const IDS: readonly ChannelId[] = ['mp', 'ev', 'web'];
const SHARED = [69, 70]; // Content & Socials, Other spend: shared by GMV

export function cm3ByChannel(get: Cm3Get): Cm3Split | null {
  let partial = false;
  const num = (row: number): number | null => { const c = get(row); if (c.value === null || !Number.isFinite(c.value)) return null; if (c.partial) partial = true; return c.value; };
  const all = (rows: number[]): number[] | null => { const v = rows.map(num); return v.some((x) => x === null) ? null : (v as number[]); };

  const gmv = all(IDS.map((c) => CM3_CHANNELS[c].gmv));
  if (!gmv) return null;
  const G = gmv[0] + gmv[1] + gmv[2];
  const g = {mp: gmv[0], ev: gmv[1], web: gmv[2]};
  const MW = g.mp + g.web;
  const out = {mp: 0, ev: 0, web: 0};

  const typed = all([...IDS.map((c) => CM3_CHANNELS[c].cogs), 59, 60, 61, ...IDS.map((c) => CM3_CHANNELS[c].ad), ...SHARED]);
  if (typed) {
    const [cm, ce, cw, fees, ful, evCost, am, ae, aw, content, other] = typed;
    const cogs = {mp: cm, ev: ce, web: cw}, ads = {mp: am, ev: ae, web: aw};
    for (const c of IDS) out[c] = g[c] - cogs[c] - (c === 'ev' ? evCost : MW > 0 ? ((fees + ful) * g[c]) / MW : 0) - ads[c] - (G > 0 ? ((content + other) * g[c]) / G : 0);
    // The sheet's CM3 = GMV − all cost lines, so this adds up already. The residual (rounding, or delivery with no Marketplace / Website GMV) goes to Events.
    const cm3 = num(72);
    if (cm3 !== null) out.ev += cm3 - (out.mp + out.ev + out.web);
    return {...out, partial};
  }

  // Cost lines not typed: COGS from each channel's COGS %, delivery = CM1 − CM2 and ads = total ad spend (row 71), both split by GMV share.
  const rest = all([...IDS.map((c) => CM3_CHANNELS[c].cogsPct), 56, 62, 71, 72]);
  if (!rest || G <= 0) return null;
  const [pm, pe, pw, cm1, cm2, ads, cm3] = rest;
  const pct = {mp: pm, ev: pe, web: pw};
  for (const c of IDS) out[c] = g[c] - g[c] * pct[c] - ((cm1 - cm2) * g[c]) / G - (ads * g[c]) / G;
  out.ev += cm3 - (out.mp + out.ev + out.web);
  return {...out, partial};
}
