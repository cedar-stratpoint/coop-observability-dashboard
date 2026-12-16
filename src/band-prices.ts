// Band prices (QA San Pablo, Nov 25). PURE so it unit-tests.
//
// A heading band prints one unit price (ULTRA STAY MATTE LIQUID LIP COLOR, ₱225). Consultants
// sometimes write their own price beside it (180) and total the band at that price
// (36 pcs × 180 = ₱6,480). Coop read both but never said so: the band check only spoke when the
// numbers disagreed, and here they agree at the written price. So every read now saves each
// band's paper total and written price with the page, and a band whose paper says a different
// price gets ONE flag, on the band. The reviewer picks the price for this form ("Use ₱180" or
// "Keep ₱225"); the catalog never changes. Unanswered, the form commits at the printed price.
//
// Two ways a band says "another price":
//  - written: the reader saw a handwritten price that differs from the printed one;
//  - implied: no price was read, but the paper total only works at another whole price
//    (₱6,480 ÷ 36 pcs = ₱180) and not at the printed one.

/** What the paper says for one band, as read. */
export type PaperTotal = {family: string; amount: number | null; written_price?: number | null};

/** One band as saved on the page (extractions.rows.bands). */
export type PaperBand = {
  /** The printed heading, as on the form. */
  group: string;
  /** Handwritten "Total Amount of Ending Inventory" for the band, pesos; null when none read. */
  amount: number | null;
  /** Handwritten unit price beside the band, when the reader saw one; else null. */
  written_price: number | null;
  /** The band's printed unit price. */
  printed_price: number | null;
  /** Pieces on hand across the band's rows at read time. */
  pieces: number;
  /** Why the band is flagged, or null when the paper agrees with the printed price. */
  kind: 'written' | 'implied' | null;
  /** The other price the paper points at (written, or implied by the total). */
  offer_price: number | null;
  /** Row index of the band's first row on the page: where its one flag sits. */
  first_index: number | null;
  /** Item codes in the band, page order. */
  codes: string[];
  /** The reviewer's pick for this form: the offered or printed price. Absent = not answered. */
  use_price?: number | null;
  /** 'chain' when the pick came from the chain's remembered answer (p21, Dec 16), not from this form. */
  use_source?: 'chain';
};

type Item = {code: string; group: string | null; price: number | null};
type Row = {item_code: string; ending_on_hand?: number | null};

const keyOf = (s: string) => s.toUpperCase().replace(/[^A-Z0-9#&]+/g, '');
/** Pesos as printed on the forms: whole amounts plain, centavos always two places (₱158.40). */
export const peso = (n: number) =>
  `₱${n.toLocaleString('en-US', Number.isInteger(n) ? {maximumFractionDigits: 0} : {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Printed items grouped into consecutive heading bands, each with one price when all agree. */
function bandsOf(items: Item[]): Array<{group: string; price: number | null; items: Item[]}> {
  const out: Array<{group: string; price: number | null; items: Item[]}> = [];
  for (const it of items) {
    if (!it.group) continue;
    const last = out[out.length - 1];
    if (last && last.group === it.group) last.items.push(it);
    else out.push({group: it.group, price: null, items: [it]});
  }
  for (const b of out) {
    const prices = new Set(b.items.map((i) => i.price));
    b.price = prices.size === 1 ? b.items[0].price : null;
  }
  return out;
}

/** The paper total written for a band: same heading, or one clearly containing the other. */
function paperFor(group: string, paper: PaperTotal[]): PaperTotal | null {
  const k = keyOf(group);
  return paper.find((t) => {
    const tk = keyOf(t.family ?? '');
    return tk === k || (tk.length > 4 && (tk.includes(k) || k.includes(tk)));
  }) ?? null;
}

/**
 * Each printed band with its paper total and the price check. Rows are matched to printed lines
 * by code in page order (several accessories share one code). Only bands with one printed price
 * and something on paper (a total or a written price) are returned.
 */
export function checkBands(items: Item[], rows: Row[], paper: PaperTotal[]): PaperBand[] {
  const queue = new Map<string, number[]>();
  rows.forEach((r, i) => queue.set(r.item_code, [...(queue.get(r.item_code) ?? []), i]));
  const indexOf = new Map<Item, number>();
  for (const it of items) {
    const i = queue.get(it.code)?.shift();
    if (i != null) indexOf.set(it, i);
  }
  const out: PaperBand[] = [];
  for (const band of bandsOf(items)) {
    const printed = band.price;
    if (printed == null || !(printed > 0)) continue;
    const p = paperFor(band.group, paper);
    if (!p) continue;
    const amount = num(p.amount) != null && (p.amount as number) > 0 ? (p.amount as number) : null;
    const written = num(p.written_price) != null && (p.written_price as number) > 0 ? (p.written_price as number) : null;
    if (amount == null && written == null) continue;
    const idx = band.items.map((it) => indexOf.get(it)).filter((i): i is number => i != null);
    const pieces = idx.reduce((a, i) => a + (num(rows[i].ending_on_hand) ?? 0), 0);
    let kind: PaperBand['kind'] = null;
    let offer: number | null = null;
    // Nothing on hand in the band: there is nothing to value, so no price to pick (audit Nov 25:
    // three 5300 bands had a written price and no counts).
    const wholeAtPrinted = amount != null && Math.abs(amount / printed - Math.round(amount / printed)) < 1e-6;
    if (pieces <= 0) {
      // saved below with kind null
    } else if (written != null && written !== printed) {
      kind = 'written';
      offer = written;
    } else if (written == null && amount != null && !wholeAtPrinted && Math.abs(amount - pieces * printed) > 1) {
      // Only a whole peso price in a believable range: a misread count makes nonsense prices,
      // and those stay with the ordinary "total doesn't match" note. A total that is a whole
      // number of pieces at the printed price says a COUNT is off, not the price (audit Nov 25:
      // Elise Lashes ₱4,522 = 19 x ₱238, read as 17 pcs, offered "₱266").
      const implied = amount / pieces;
      const whole = Math.round(implied);
      if (Math.abs(implied - whole) < 1e-6 && whole !== printed && whole >= printed * 0.25 && whole <= printed * 2) {
        kind = 'implied';
        offer = whole;
      }
    }
    out.push({
      group: band.group,
      amount,
      written_price: written,
      printed_price: printed,
      pieces,
      kind,
      offer_price: offer,
      first_index: idx.length ? Math.min(...idx) : null,
      codes: band.items.map((it) => it.code),
    });
  }
  return out;
}

/** True when a band is flagged and nobody has picked its price yet. */
export const bandOpen = (b: PaperBand): boolean => bandFlagged(b) && b.use_price == null;
/** A band whose paper points at another price: a flag, answered or not. */
export const bandFlagged = (b: PaperBand): boolean => b.kind != null && b.offer_price != null && b.first_index != null;

/** Row indexes carrying a band flag (one per band, on its first row). Open ones only, unless
 *  `answered`: the review keeps a picked band in Needs review, resolved, so the page's flags
 *  stay in view after they're handled (owner QA, Nov 30). */
export function bandFlagRows(bands: readonly PaperBand[] | null | undefined, opts: {answered?: boolean} = {}): number[] {
  return (bands ?? []).filter(opts.answered ? bandFlagged : bandOpen).map((b) => b.first_index as number);
}

/** Row indexes of band flags already answered (a price picked), whose row has nothing else to
 *  look at (not low confidence, no O/S check): they start resolved. */
export function answeredBandRows(
  page: {rows?: ReadonlyArray<{confidence?: unknown; oos?: {check?: boolean} | null}> | null; bands?: readonly PaperBand[] | null} | null | undefined,
  below: number,
): number[] {
  const rows = page?.rows ?? [];
  return (page?.bands ?? [])
    .filter((b) => bandFlagged(b) && b.use_price != null)
    .map((b) => b.first_index as number)
    .filter((i) => {
      const r = rows[i];
      if (!r) return false;
      const c = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? r.confidence : 1;
      return c >= below && !r.oos?.check;
    });
}

type MathRow = {
  item_code?: string | null;
  confidence?: unknown;
  oos?: {check?: boolean} | null;
  stockroom?: number | null;
  drawer?: number | null;
  selling_area?: number | null;
  ending_on_hand?: number | null;
};
type MathPage = {rows?: ReadonlyArray<MathRow> | null; bands?: readonly PaperBand[] | null} | null | undefined;

/** The row adds up as read: Stockroom + Drawer + Selling area = Ending. Delivery is not part of it (637 of 659
 *  committed rows with a delivery, Dec 16). A row with no location counts (the Legacy deducted model) can't be
 *  checked this way, so it never adds up here. */
export function rowAddsUp(r: MathRow | null | undefined): boolean {
  if (!r) return false;
  const e = num(r.ending_on_hand);
  const parts = [num(r.stockroom), num(r.drawer), num(r.selling_area)];
  if (e == null || parts.every((p) => p == null)) return false;
  return parts.reduce<number>((a, p) => a + (p ?? 0), 0) === e;
}

/** The band's paper total = its pieces × a price it can be valued at (picked, printed or the paper's own), to ₱1.
 *  Pieces are summed from the rows as they are now. Null when it can't be told: no paper total, or one of its codes
 *  also sits in another band on the page (accessories share codes, so the pieces would be double counted). */
export function bandTotalMatches(band: PaperBand, rows: ReadonlyArray<MathRow>, bands: readonly PaperBand[]): boolean | null {
  if (band.amount == null || !(band.amount > 0)) return null;
  const codes = new Set(band.codes);
  if (bands.some((b) => b !== band && b.codes.some((c) => codes.has(c)))) return null;
  const pieces = rows.reduce((a, r) => a + (r.item_code && codes.has(r.item_code) ? (num(r.ending_on_hand) ?? 0) : 0), 0);
  const prices = [band.use_price, band.printed_price, band.offer_price].filter((p): p is number => num(p) != null && (p as number) > 0);
  return prices.some((p) => Math.abs((band.amount as number) - pieces * p) <= 1);
}

/**
 * Low-confidence rows Coop has checked itself (Justin, Dec 14: "if the computation is right, I don't want to check
 * it"): the row adds up AND its band's paper total matches (owner, Dec 16: both, not the row alone). On past
 * commits this got the Ending wrong on 6 of 130 rows (4.6%) against 7 of 81 (8.6%) for the row alone. A row with an
 * O/S mark or an open band price is never cleared here; the band's own flag stays where it is.
 */
export function mathClearedRows(page: MathPage, below: number): number[] {
  const rows = page?.rows ?? [];
  const bands = page?.bands ?? [];
  const bandRows = new Set(bandFlagRows(bands, {answered: true}));
  const out: number[] = [];
  rows.forEach((r, i) => {
    const c = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? r.confidence : 1;
    if (c >= below || r.oos?.check || bandRows.has(i) || !r.item_code || !rowAddsUp(r)) return;
    const band = bands.find((b) => b.codes.includes(r.item_code as string));
    if (band && bandTotalMatches(band, rows, bands) === true) out.push(i);
  });
  return out;
}

/** A page's rows that need review: low confidence, O/S rows that want a look, plus one row per
 *  open band flag (or every band flag with `answered`, for the review's list). Sorted. A low-confidence row Coop
 *  checked itself (`mathClearedRows`) is not a flag; `readerOnly` counts it anyway (the read logs keep the reader's
 *  own count, for the OCR audits). */
export function flaggedRowIndexes(
  page: MathPage,
  below: number,
  opts: {answered?: boolean; readerOnly?: boolean} = {},
): number[] {
  const set = new Set<number>();
  (page?.rows ?? []).forEach((r, i) => {
    const c = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? r.confidence : 1;
    // Low confidence, or "O/S" that wants a look (O/S only, or O/S and a number in one cell).
    if (c < below || r.oos?.check) set.add(i);
  });
  if (!opts.readerOnly) for (const i of mathClearedRows(page, below)) set.delete(i);
  for (const i of bandFlagRows(page?.bands, opts)) if (i < (page?.rows?.length ?? 0)) set.add(i);
  return [...set].sort((a, b) => a - b);
}

/** The band's flag in words, for the row line and the reports (≤ 200 chars). */
export function bandNote(b: PaperBand): string {
  if (b.kind == null || b.offer_price == null || b.printed_price == null) return '';
  const head = b.kind === 'written'
    ? `${peso(b.offer_price)} written beside the band, printed ${peso(b.printed_price)}`
    : `Paper total fits ${peso(b.offer_price)} a piece, not the printed ${peso(b.printed_price)}`;
  const total = b.amount != null ? `. Paper total ${peso(b.amount)}` : '';
  return `${head}${total}`.slice(0, 200);
}

/** The "use the paper's price" button. The pick prices every row of the band, though the flag
 *  sits on its first row, so the label says so (QA Nov 27: read as "just this cell"). */
export function pickPaperPriceLabel(b: Pick<PaperBand, 'offer_price' | 'codes'>): string {
  if (b.offer_price == null) return '';
  const n = new Set(b.codes ?? []).size;
  const head = `Use ${peso(b.offer_price)}`;
  return n > 2 ? `${head} for all ${n}` : n === 2 ? `${head} for both` : head;
}

/** The line beside the band's price buttons. */
export const BAND_PICK_SCOPE = 'Applies to the whole band, and to every open form of this chain with the same price.';

/** The prices a reviewer may pick for a band: its printed price or the one the paper offers. */
export function allowedPrices(b: PaperBand): number[] {
  return [b.printed_price, b.offer_price].filter((p): p is number => p != null && p > 0);
}

/** The price each code on the page is valued at for this form: the band's pick when it differs
 *  from the printed price. */
export function pickedPrices(bands: readonly PaperBand[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const b of bands ?? []) {
    if (b.use_price == null || b.use_price === b.printed_price) continue;
    for (const c of b.codes) out.set(c, b.use_price);
  }
  return out;
}

/** Overlay the picked prices on a code → {unitPrice} catalog (review totals and headings). */
export function withPickedPrices<C extends {unitPrice: number | null}>(catalog: Record<string, C>, bands: readonly PaperBand[] | null | undefined): Record<string, C> {
  const picked = pickedPrices(bands);
  if (!picked.size) return catalog;
  const out: Record<string, C> = {...catalog};
  for (const [code, price] of picked) if (out[code]) out[code] = {...out[code], unitPrice: price};
  return out;
}

/** Stamp the picked price on committed rows (inventory.extra.unit_price), so the count keeps
 *  the price this form was valued at. Rows of bands without a pick are left as they are. */
export function stampPickedPrices<R extends {item_code: string; extra?: Record<string, number | null> | null}>(rows: R[], bands: readonly PaperBand[] | null | undefined): R[] {
  const picked = pickedPrices(bands);
  if (!picked.size) return rows;
  return rows.map((r) => {
    const p = picked.get(r.item_code);
    return p == null ? r : {...r, extra: {...(r.extra ?? {}), unit_price: p}};
  });
}

/** Clean bands from stored JSON (never trust the shape of an old or hand-edited page). */
export function cleanBands(v: unknown): PaperBand[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === 'object' && typeof (b as {group?: unknown}).group === 'string')
    .map((b) => ({
      group: b.group as string,
      amount: num(b.amount),
      written_price: num(b.written_price),
      printed_price: num(b.printed_price),
      pieces: num(b.pieces) ?? 0,
      kind: b.kind === 'written' || b.kind === 'implied' ? b.kind : null,
      offer_price: num(b.offer_price),
      first_index: num(b.first_index),
      codes: Array.isArray(b.codes) ? b.codes.filter((c): c is string => typeof c === 'string') : [],
      ...(num(b.use_price) != null ? {use_price: num(b.use_price)} : {}),
      ...(num(b.use_price) != null && b.use_source === 'chain' ? {use_source: 'chain' as const} : {}),
    }));
}

/** A remembered chain answer (p21): a band printed at `printed` whose paper points at `paper` is valued at `price`. */
export type ChainAnswer = {group: string; paper: number; printed: number | null; price: number};

/** The paper's price of a flagged band (written, or implied by its total). */
export const paperPriceOf = (b: PaperBand): number | null => (bandFlagged(b) ? b.offer_price : null);

/** The chain answer for an open band: same heading and printed price, the paper pointing at the same price within
 *  ₱1 (totals round: ₱213 implied vs ₱213.75 written). The answer must be a price the band allows. */
export function chainAnswerFor(b: PaperBand, answers: readonly ChainAnswer[], opts: {reanswer?: boolean} = {}): ChainAnswer | null {
  const paper = paperPriceOf(b);
  // Open bands only; `reanswer` also takes bands a chain answer filled before (the answer changed), never a hand pick.
  if (paper == null || !(bandOpen(b) || (opts.reanswer && b.use_source === 'chain'))) return null;
  const hit = answers.find((a) => a.group === b.group && (a.printed == null || b.printed_price == null || Math.abs(a.printed - b.printed_price) < 0.005) && Math.abs(a.paper - paper) <= 1);
  if (!hit) return null;
  // Picking the printed price is allowed as is; the paper's price is this form's own offer (a cent off is the same answer).
  const price = Math.abs(hit.price - (b.printed_price ?? -1)) < 0.005 ? (b.printed_price as number) : paper;
  return {...hit, price};
}
