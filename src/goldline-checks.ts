// Goldline checks (P2 · F6, F7). Pure + unit-tested; the data side is
// src/goldline-checks-data.ts.
//
// Every committed form row goes through the plan's checks, and each finding names one
// of three causes, in the words Justin's dad uses (plan §06, Oct 26 meeting):
//   unreadable     a cell the scan reader marked as overwritten, unclear or straddling
//                                                                  → messy handwriting
//   row_math       the written ending doesn't add up               → incorrect total
//   zero_or_below  ending at 0 or less (every 0, plan Q13)         → padding
//   sales_gap      the month's form sold vs. POS sold differ:
//                    the counts show more gone than POS sold       → incorrect total
//                    POS sold more than the counts show            → padding
// A row with an unreadable cell skips the math check: the math can't be judged on a
// number nobody could read. Every flag counts against the BA as soon as it's raised;
// there's no approve or dismiss step (baTags below).
//
// Form vs. sales runs per store, item and calendar month, because POS Sales Data is
// whole-month totals (plan §05):
//   start     = final on hand before the month + delivered this month − adjustments
//   form_sold = start − this month's final on hand
//   gap       = form_sold − POS sold;  flag when |gap| > max(min units, pct × POS sold)
// On hand is the written ending, else stockroom + drawer + selling area (onHandOf).
// A store's first count is the baseline only (Q11); a month with no POS file waits. So does a month whose counts
// don't reach both its ends (Dec 16): half a month of forms against a whole month of sales is never a fair gap.
// Delivered is what the store received on purchase orders that month (F12), else the
// form's Delivery column.
import {onHandOf} from './goldline-inventory';
import {deliveredFrom} from './goldline-po';

export type FlagKind = 'sales_gap' | 'zero_or_below' | 'row_math' | 'unreadable';
export type FlagCause = 'messy_handwriting' | 'incorrect_total' | 'padding';
export const FLAG_CAUSES: FlagCause[] = ['messy_handwriting', 'incorrect_total', 'padding'];
export const CAUSE_OF: Record<Exclude<FlagKind, 'sales_gap'>, FlagCause> = {
  unreadable: 'messy_handwriting',
  row_math: 'incorrect_total',
  zero_or_below: 'padding',
};
/** Reopen for review (Nov 27): of the checks that just stopped firing, the ids that came from the
 *  reopened page. They close as 'withdrawn' and stop counting against the BA; the rest resolve. */
export function withdrawnBy(stopped: ReadonlyArray<{id: string; source_upload_id: string | null}>, uploadId: string): string[] {
  return stopped.filter((f) => f.source_upload_id === uploadId).map((f) => f.id);
}

/** Whether a stored check counts on the BA scorecard: every one does (open or resolved, Oct 26)
 *  except one withdrawn by a reopen, or one an admin disregarded (owner QA, Dec 1). */
export const countsAgainstBa = (status: string | null | undefined) => status !== 'withdrawn' && status !== 'disregarded';

/** A sales gap is named by its direction: POS sold more than the counts show is padding. */
export const gapCause = (gap: number): FlagCause => (gap < 0 ? 'padding' : 'incorrect_total');

export type CountRow = {
  store_code: string;
  item_code: string;
  period_start: string;
  period_end: string;
  stockroom: number | null;
  drawer: number | null;
  selling_area: number | null;
  delivery: number | null;
  ending_on_hand: number | null;
  consultant: string | null;
  source_upload_id: string | null;
  // Phase 1/3 · the form layout the row was read from, and the Legacy-only deducted
  // values (beginning / begin_plus_delivery / deducted_pcs) that have no three-location
  // column. Absent for older rows (treated as v1 / three-location).
  form_version?: string | null;
  extra?: Record<string, number | null> | null;
};
export type Adjustment = {store_code: string; item_code: string; period_end: string; qty: number};
export type CellMark = {field: string; mark: 'overwritten' | 'unclear' | 'straddle'; written?: string | null};
export type MarkedRow = {store_code: string; item_code: string; period_start: string; period_end: string; upload_id: string; marks: CellMark[]};
export type CheckSettings = {gapMinUnits: number; gapPct: number};
export const DEFAULT_SETTINGS: CheckSettings = {gapMinUnits: 1, gapPct: 0.05};

export type Finding = {
  kind: FlagKind;
  cause: FlagCause;
  store_code: string;
  item_code: string;
  period_start: string;
  period_end: string;
  consultant: string | null;
  source_upload_id: string | null;
  details: Record<string, unknown>;
};

export type MonthState = 'match' | 'flag' | 'baseline' | 'waiting_count' | 'waiting_sales' | 'unlinked' | 'not_counted';
export type MonthCheck = {
  store_code: string;
  item_code: string;
  month: string; // YYYY-MM
  state: MonthState;
  start: number | null;
  delivered: number; // the PO receipt when there is one, else the form's Delivery column (F12)
  formDelivered: number; // the form's Delivery column
  received: number | null; // units received on POs this month (null = no receipt)
  adjusted: number;
  ending: number | null;
  formSold: number | null;
  posSold: number | null;
  gap: number | null;
  allowed: number | null;
};

const monthOf = (isoDate: string) => isoDate.slice(0, 7);
export const prevMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
export const monthBounds = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {start: `${month}-01`, end: `${month}-${String(last).padStart(2, '0')}`};
};

/** A form may stop this many days before the month does ("Oct 1 to 30") and still close it. */
export const MONTH_END_SLACK_DAYS = 1;
/** True when a count dated `periodEnd` stands for the end of `month`. */
export function closesMonth(periodEnd: string, month: string): boolean {
  const days = (Date.parse(`${monthBounds(month).end}T00:00:00Z`) - Date.parse(`${periodEnd}T00:00:00Z`)) / 86_400_000;
  return days >= 0 && days <= MONTH_END_SLACK_DAYS;
}

/** Who closed a check that was comparing half a month of forms with a whole month of sales. */
export const HALF_MONTH_CLOSE = 'coop half-month';
/**
 * Of the sales checks that just stopped firing, the ids whose month can't be judged because its forms don't reach
 * both ends. They were never a fair comparison, so they close as 'withdrawn' (they don't count against the BA),
 * not 'resolved' (which does). They come back by themselves once the missing form is in, if the gap is real.
 */
export function halfMonthStops(stopped: ReadonlyArray<{id: string; kind: string; store_code: string; item_code: string; period_end: string}>, months: readonly MonthCheck[]): string[] {
  const waiting = new Set(months.filter((m) => m.state === 'waiting_count').map((m) => `${m.store_code}|${m.item_code}|${m.month}`));
  return stopped.filter((f) => f.kind === 'sales_gap' && waiting.has(`${f.store_code}|${f.item_code}|${monthOf(f.period_end)}`)).map((f) => f.id);
}

/** How big a gap may be before it's flagged: max(min units, pct × POS sold). */
export function allowedGap(posSold: number, s: CheckSettings = DEFAULT_SETTINGS): number {
  return Math.max(s.gapMinUnits, s.gapPct * Math.abs(posSold));
}

/** A numeric field from the Legacy `extra` sidecar, or null. */
function extraNum(r: CountRow, key: string): number | null {
  const v = r.extra?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Row math, only when an ending is written and the inputs are. Version-aware:
 * - V1 / V2 (and older rows): ending (col 5) = stockroom + drawer + selling area; the
 *   delivery column is not part of it (Justin, Q23, answered Oct 27).
 * - Legacy filed as stockroom / drawer / selling: the same three-location sum as V1/V2.
 * - Legacy on the printed model (7-column deducted, counts live in `extra`): ending = beginning + delivery
 *   − deducted (using the written "beginning + delivery" when present, else computing
 *   it), so Legacy forms are validated even though they have no three-location split.
 * Returns the written ending vs the expected one, or null when consistent / not enough
 * inputs to check.
 */
export function rowMathOff(r: CountRow): {written: number; counted: number} | null {
  if (r.ending_on_hand == null) return null;
  // A Legacy row filed as stockroom / drawer / selling (the way consultants fill it) is checked
  // like V1/V2 below; only a Legacy row on the printed deducted model uses the deducted math.
  const located = r.stockroom != null || r.drawer != null || r.selling_area != null;
  if (r.form_version === 'legacy' && !located) {
    const bd = extraNum(r, 'begin_plus_delivery');
    const dp = extraNum(r, 'deducted_pcs');
    const b = extraNum(r, 'beginning');
    let expected: number | null = null;
    if (bd != null && dp != null) expected = bd - dp;
    else if (b != null && r.delivery != null && dp != null) expected = b + r.delivery - dp;
    if (expected == null) return null; // not enough of the deducted inputs to check
    return r.ending_on_hand === expected ? null : {written: r.ending_on_hand, counted: expected};
  }
  const parts = [r.stockroom, r.drawer, r.selling_area];
  if (parts.every((p) => p == null)) return null;
  const counted = parts.reduce<number>((a, p) => a + (p ?? 0), 0);
  if (r.ending_on_hand === counted) return null;
  return {written: r.ending_on_hand, counted};
}

/** Row-level findings for every committed count (unreadable first, then math, then zero). */
export function rowFindings(counts: CountRow[], marked: MarkedRow[] = []): Finding[] {
  const key = (r: {store_code: string; item_code: string; period_start: string; period_end: string}) =>
    `${r.store_code}|${r.item_code}|${r.period_start}|${r.period_end}`;
  const marksBy = new Map(marked.filter((m) => m.marks.length).map((m) => [key(m), m]));
  const out: Finding[] = [];
  for (const r of counts) {
    const base = {
      store_code: r.store_code,
      item_code: r.item_code,
      period_start: r.period_start,
      period_end: r.period_end,
      consultant: r.consultant,
      source_upload_id: r.source_upload_id,
    };
    const m = marksBy.get(key(r));
    if (m) out.push({...base, kind: 'unreadable', cause: CAUSE_OF.unreadable, source_upload_id: m.upload_id, details: {marks: m.marks}});
    const math = m ? null : rowMathOff(r);
    if (math) {
      out.push({
        ...base,
        kind: 'row_math',
        cause: CAUSE_OF.row_math,
        details: {...math, stockroom: r.stockroom, drawer: r.drawer, selling_area: r.selling_area, delivery: r.delivery},
      });
    }
    const onHand = onHandOf(r).onHand;
    if (onHand != null && onHand <= 0) {
      out.push({...base, kind: 'zero_or_below', cause: CAUSE_OF.zero_or_below, details: {onHand, source: onHandOf(r).source}});
    }
  }
  return out;
}

/**
 * Form vs. sales per store, item and month. `posSold` gives a month's POS units for a
 * store and item (undefined = no units recorded); `salesMonths` lists `store|YYYY-MM`
 * pairs that have whole-month POS data for that store; `linked` lists items with a
 * Watsons SKU. A month is only compared against the month right before it: when the
 * previous count is older, form sold would span months POS doesn't, so the month
 * restarts as a baseline. Both counts must also stand at a month's end (closesMonth),
 * or the month waits for the form that does.
 */
export function monthlyChecks(input: {
  counts: CountRow[];
  adjustments: Adjustment[];
  posSold: (store: string, item: string, month: string) => number | undefined;
  salesMonths: ReadonlySet<string>;
  linked: ReadonlySet<string>;
  settings?: CheckSettings;
  receipts?: ReadonlyMap<string, number>; // store|item|YYYY-MM → units received on POs (receiptsByMonth)
}): {months: MonthCheck[]; findings: Finding[]} {
  const s = input.settings ?? DEFAULT_SETTINGS;
  const series = new Map<string, CountRow[]>(); // store|item → counts by date
  for (const r of input.counts) {
    const k = `${r.store_code}|${r.item_code}`;
    series.set(k, [...(series.get(k) ?? []), r]);
  }
  const adjBy = new Map<string, number>(); // store|item|month → qty
  for (const a of input.adjustments) {
    const k = `${a.store_code}|${a.item_code}|${monthOf(a.period_end)}`;
    adjBy.set(k, (adjBy.get(k) ?? 0) + a.qty);
  }

  const months: MonthCheck[] = [];
  const findings: Finding[] = [];
  for (const [k, rows] of series) {
    const [store, item] = k.split('|');
    rows.sort((a, b) => a.period_end.localeCompare(b.period_end) || a.period_start.localeCompare(b.period_start));
    const byMonth = new Map<string, CountRow[]>();
    for (const r of rows) byMonth.set(monthOf(r.period_end), [...(byMonth.get(monthOf(r.period_end)) ?? []), r]);

    for (const [month, inMonth] of [...byMonth].sort(([a], [b]) => a.localeCompare(b))) {
      // Final on hand before this month: the latest earlier count that has one.
      const before = rows.filter((r) => r.period_end < `${month}-01` && onHandOf(r).onHand != null).at(-1);
      const last = [...inMonth].reverse().find((r) => onHandOf(r).onHand != null);
      const formDelivered = inMonth.reduce((a, r) => a + (r.delivery ?? 0), 0);
      const received = input.receipts?.get(`${store}|${item}|${month}`);
      const delivered = deliveredFrom(formDelivered, received);
      const adjusted = adjBy.get(`${store}|${item}|${month}`) ?? 0;
      const ending = last ? (onHandOf(last).onHand as number) : null;
      const row: MonthCheck = {store_code: store, item_code: item, month, state: 'baseline', start: null, delivered, formDelivered, received: received ?? null, adjusted, ending, formSold: null, posSold: null, gap: null, allowed: null};
      if (ending == null) {
        months.push({...row, state: 'not_counted'}); // left blank on the form this month
        continue;
      }
      if (!before || before.period_end.slice(0, 7) !== prevMonth(month)) {
        months.push(row); // first count, or a month skipped since the last one: baseline (Q11)
        continue;
      }
      if (!closesMonth(last!.period_end, month) || !closesMonth(before.period_end, prevMonth(month))) {
        months.push({...row, state: 'waiting_count'}); // e.g. only the Oct 1 to 15 form is in
        continue;
      }
      row.start = (onHandOf(before).onHand as number) + delivered - adjusted;
      row.formSold = row.start - ending;
      if (!input.linked.has(item)) {
        months.push({...row, state: 'unlinked'});
        continue;
      }
      if (!input.salesMonths.has(`${store}|${month}`)) {
        months.push({...row, state: 'waiting_sales'});
        continue;
      }
      const pos = input.posSold(store, item, month) ?? 0;
      row.posSold = pos;
      row.gap = row.formSold - pos;
      row.allowed = allowedGap(pos, s);
      row.state = Math.abs(row.gap) > row.allowed ? 'flag' : 'match';
      months.push(row);
      if (row.state === 'flag') {
        const {start, end} = monthBounds(month);
        findings.push({
          kind: 'sales_gap',
          cause: gapCause(row.gap),
          store_code: store,
          item_code: item,
          period_start: start,
          period_end: end,
          // Every BA on the month's forms shares the gap (a mid-month change tags both).
          consultant: [...new Set(inMonth.map((r) => r.consultant?.trim()).filter(Boolean))].join(', ') || null,
          source_upload_id: last?.source_upload_id ?? null,
          details: {
            start: row.start,
            opening: onHandOf(before).onHand,
            opening_period_end: before.period_end,
            delivered,
            // Only with a PO receipt, so flags raised before F12 keep their stored details.
            ...(received !== undefined ? {form_delivered: formDelivered, received} : {}),
            adjusted,
            ending,
            form_sold: row.formSold,
            pos_sold: pos,
            gap: row.gap,
            allowed: row.allowed,
            direction: row.gap > 0 ? 'form_sold_more' : 'pos_sold_more',
          },
        });
      }
    }
  }
  return {months, findings};
}

// ── BA tags (F7 tiles, F8) ──────────────────────────────────────────────────────────
// Per BA, store and month: Clear with no flags, At risk with 1 to 2, Delinquent with 3 or
// more or any padding (Oct 26). Every flag Coop raises counts, with no admin step: a
// flag whose data later changed (status 'resolved') still counts, because the form was
// wrong when the BA wrote it. The category is the cause seen most, padding first on a tie.

export type BaTag = 'clear' | 'at_risk' | 'delinquent';
export type TagFlag = {store_code: string; period_end: string; consultant: string | null; cause: FlagCause};
export type BaMonth = {
  key: string; // store|month|ba
  store_code: string;
  month: string; // YYYY-MM
  ba: string | null; // full name from the form, null when the form has none
  points: number;
  byCause: Record<FlagCause, number>;
  tag: BaTag;
  category: FlagCause | null;
};

export function tagFor(byCause: Record<FlagCause, number>): BaTag {
  const points = byCause.messy_handwriting + byCause.incorrect_total + byCause.padding;
  if (points === 0) return 'clear';
  return byCause.padding > 0 || points >= 3 ? 'delinquent' : 'at_risk';
}

const TIE_ORDER: FlagCause[] = ['padding', 'incorrect_total', 'messy_handwriting'];
export function categoryOf(byCause: Record<FlagCause, number>): FlagCause | null {
  let best: FlagCause | null = null;
  for (const c of TIE_ORDER) if (byCause[c] > 0 && (best == null || byCause[c] > byCause[best])) best = c;
  return best;
}

/** BA names on a flag: a sales gap shared by a mid-month change lists both ("A, B"). */
export const basOf = (consultant: string | null | undefined): Array<string | null> => {
  const names = (consultant ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return names.length ? names : [null];
};

/**
 * One row per store, month and BA. `forms` lists the store, month and BA of every
 * committed form, so a BA with a clean form shows as Clear; flags add the points.
 */
export function baTags(flags: TagFlag[], forms: Array<{store_code: string; month: string; consultant: string | null}> = []): BaMonth[] {
  const by = new Map<string, BaMonth>();
  const get = (store: string, month: string, ba: string | null) => {
    const key = `${store}|${month}|${ba ?? ''}`;
    let r = by.get(key);
    if (!r) {
      r = {key, store_code: store, month, ba, points: 0, byCause: {messy_handwriting: 0, incorrect_total: 0, padding: 0}, tag: 'clear', category: null};
      by.set(key, r);
    }
    return r;
  };
  for (const f of forms) for (const ba of basOf(f.consultant)) get(f.store_code, f.month, ba);
  for (const f of flags) {
    for (const ba of basOf(f.consultant)) {
      const r = get(f.store_code, monthOf(f.period_end), ba);
      r.byCause[f.cause]++;
      r.points++;
    }
  }
  for (const r of by.values()) {
    r.tag = tagFor(r.byCause);
    r.category = categoryOf(r.byCause);
  }
  const rank: Record<BaTag, number> = {delinquent: 0, at_risk: 1, clear: 2};
  return [...by.values()].sort((a, b) => b.month.localeCompare(a.month) || rank[a.tag] - rank[b.tag] || b.points - a.points || a.store_code.localeCompare(b.store_code, undefined, {numeric: true}));
}

/** One BA's month across every store they covered (F8 scorecard). */
export type BaScore = {
  ba: string;
  month: string;
  stores: string[];
  points: number;
  byCause: Record<FlagCause, number>;
  tag: BaTag;
  category: FlagCause | null;
};

/**
 * Store tiles (baTags) rolled up per BA and month: a BA who covers two stores gets one
 * row with both stores' flags, and one tag from the sum. Tiles with no BA name are
 * left out (the BA list on /bas is how they get one).
 */
export function baScores(tiles: BaMonth[]): BaScore[] {
  const by = new Map<string, BaScore>();
  for (const t of tiles) {
    if (!t.ba) continue;
    const key = `${t.ba}|${t.month}`;
    const r = by.get(key) ?? {ba: t.ba, month: t.month, stores: [], points: 0, byCause: {messy_handwriting: 0, incorrect_total: 0, padding: 0}, tag: 'clear', category: null};
    if (!r.stores.includes(t.store_code)) r.stores.push(t.store_code);
    for (const c of FLAG_CAUSES) r.byCause[c] += t.byCause[c];
    r.points += t.points;
    by.set(key, r);
  }
  for (const r of by.values()) {
    r.tag = tagFor(r.byCause);
    r.category = categoryOf(r.byCause);
  }
  const rank: Record<BaTag, number> = {delinquent: 0, at_risk: 1, clear: 2};
  return [...by.values()].sort((a, b) => b.month.localeCompare(a.month) || rank[a.tag] - rank[b.tag] || b.points - a.points || a.ba.localeCompare(b.ba));
}
