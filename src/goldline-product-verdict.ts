// Goldline product page, the answer card (Dec 9 redesign, Hick's law + Von Restorff): one sentence
// that says what to do, in the status colour, with the facts behind it. Pure, so every status's
// wording is unit-tested. The numbers are the same engine's as Restock and Inventory.

import type {ProductViewData} from './goldline-product';
import {titleName} from './goldline-ui';

export type VerdictTone = 'crit' | 'warn' | 'good' | 'none';
/** A run of copy; `strong` runs are set in full ink. */
export type Run = {text: string; strong?: boolean};

export type Verdict = {
  tone: VerdictTone; // tints the card only for crit and warn (the one surface that needs the reader)
  pill: string;
  heading: string;
  body: Run[];
  /** The order the button approves in Restock (0 = no order, or All stores: the button is a quiet "Open in Restock"). */
  order: number;
  /** Why that many, shown on the button's hover (desktop) or under it (phone). */
  why: string | null;
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** "this week", "1 week ago", "7 weeks ago". */
export function ageWords(fromIso: string, asOf: string): string {
  const d = Math.max(0, daysBetween(fromIso, asOf));
  if (d === 0) return 'today';
  if (d < 7) return d === 1 ? 'yesterday' : `${d} days ago`;
  const w = Math.floor(d / 7);
  return w === 1 ? '1 week ago' : `${w} weeks ago`;
}

/** How long an order's cover lasts, in plain words: 30 days reads as "about a month". */
export function coverWords(days: number): string {
  if (days >= 25 && days <= 35) return 'about a month';
  if (days >= 14) return `about ${Math.round(days / 7)} weeks`;
  return `about ${Math.round(days)} days`;
}

/** Joins for a sentence: names read "A and B"; clauses read "A is out, and B needs 8". */
export function joinAnd(parts: string[], clauses = false): string {
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2 && !clauses) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

const storeName = (code: string, name: string | null) => (name ? titleName(name) : `Store ${code}`);

/** The stock-out date has passed since the last count: say "likely out" rather than "6 days of cover". */
export function likelyOutSince(s: NonNullable<ProductViewData['single']>, asOf: string): string | null {
  if (s.status === 'out' || s.missingFromLatest || !s.stockOutDate) return null;
  return s.stockOutDate < asOf ? s.stockOutDate : null;
}

/** One store's answer. */
export function singleVerdict(data: ProductViewData): Verdict | null {
  const s = data.single;
  if (!s || !data.store) return null;
  const store = storeName(data.store, s.storeName);
  const order = s.suggestedOrder;
  const counted = s.latestEnd ? day(s.latestEnd) : null;
  const age = s.latestEnd ? ageWords(s.latestEnd, data.asOf) : null;
  const when: Run[] = counted ? [{text: `${counted}, ${age}`, strong: true}] : [];
  const shelf = s.onHand == null ? '' : s.onHand === 0 ? 'none on the shelf' : `${s.onHand} on the shelf`;
  const why =
    order > 0 && s.onHand != null && s.cycleDays
      ? `Brings the shelf to ${s.onHand + order}, ${coverWords(s.cycleDays * 2)} at the recent pace.`
      : null;
  const outSince = likelyOutSince(s, data.asOf);
  const paceLine: Run[] = s.stockOutDate
    ? [{text: ` At the recent pace that ${outSince ? 'ran' : 'runs'} out around ${day(s.stockOutDate)}.`}]
    : [];

  if (s.missingFromLatest)
    return {
      tone: 'none',
      pill: 'Not on the latest count',
      heading: `Not on ${store}'s latest count`,
      body: [{text: 'Last counted '}, ...when, {text: shelf ? `, with ${shelf}. ` : '. '}, {text: 'The store has counted since without it.'}],
      order: 0,
      why: null,
    };
  if (s.status === 'not_counted')
    return {tone: 'none', pill: 'Not counted', heading: `${store} hasn't counted it`, body: [{text: 'It shows here once a committed count includes it.'}], order: 0, why: null};
  if (s.status === 'out')
    return {
      tone: 'crit',
      pill: 'Out',
      heading: order > 0 ? `Order ${order} for ${store}` : `Out at ${store}`,
      body: [{text: 'Counted '}, ...when, {text: ', with none on the shelf.'}],
      order,
      why,
    };
  if (s.deadStock)
    return {
      tone: 'none',
      pill: 'Not moving',
      heading: `Not selling at ${store}`,
      body: [{text: `${s.onHand ?? 0} on the shelf, and nothing sold across the last 2 counts. Last counted `}, ...when, {text: '.'}],
      order: 0,
      why: null,
    };
  if (s.status === 'no_history')
    return {
      tone: 'none',
      pill: 'Needs 2 counts',
      heading: `One count so far at ${store}`,
      body: [{text: 'Counted '}, ...when, {text: `, with ${shelf}. The order and cover show after the next count.`}],
      order: 0,
      why: null,
    };
  const last: Run[] = [{text: 'Last counted '}, ...when, {text: `, with ${shelf}.`}, ...paceLine];
  if (s.status === 'reorder')
    return {tone: 'warn', pill: 'Running low', heading: order > 0 ? `Order ${order} for ${store}` : `Running low at ${store}`, body: last, order, why};
  if (s.status === 'watch')
    return {
      tone: 'warn',
      pill: 'Within a cycle',
      heading: order > 0 ? `Order ${order} for ${store}` : `Enough until the next count at ${store}`,
      body: last,
      order,
      why,
    };
  return {tone: 'good', pill: 'Healthy', heading: `Enough on the shelf at ${store}`, body: last, order, why};
}

/** All stores: which store needs it, by name, before anything else. */
export function allStoresVerdict(data: ProductViewData): Verdict {
  const rows = data.storeRows;
  const total = data.stores.length;
  const needing = rows
    .filter((r) => r.status === 'out' || r.status === 'reorder')
    .sort((a, b) => (a.status === b.status ? a.code.localeCompare(b.code, undefined, {numeric: true}) : a.status === 'out' ? -1 : 1));
  const phrase = (r: (typeof rows)[number]) =>
    `${storeName(r.code, r.name)} ${r.status === 'out' ? 'is out' : r.suggestedOrder > 0 ? `needs ${r.suggestedOrder}` : 'is running low'}`;
  const shown = needing.slice(0, 3).map(phrase);
  if (needing.length > 3) shown.push(`${needing.length - 3} more`);

  const t = data.totals;
  const body: Run[] = [];
  if (t.onHand != null) body.push({text: `${t.onHand} on the shelf across the ${t.storesCounted === 1 ? 'store' : `${t.storesCounted} stores`} that counted it.`});
  const missing = rows.filter((r) => r.status === 'not_counted');
  if (missing.length)
    body.push({
      text: ` ${missing.length <= 3 ? joinAnd(missing.map((r) => storeName(r.code, r.name))) : `${missing.length} stores`} left it off ${missing.length === 1 ? 'its' : 'their'} last count.`,
    });
  // All stores: no number on the card's button (owner, Dec 9). Each store's job (Ship now, Order 8) is on
  // its own row in By store, so the card only opens Restock, quietly; its hover gives each store's reason.
  const order = 0;
  const reason = (r: (typeof rows)[number]) => {
    const name = storeName(r.code, r.name);
    const tops =
      r.suggestedOrder > 0 && r.onHand != null && r.cycleDays
        ? `, brings its shelf to ${r.onHand + r.suggestedOrder}, ${coverWords(r.cycleDays * 2)} at its recent pace`
        : '';
    if (r.status === 'out') return r.suggestedOrder > 0 ? `${name}: out. Order ${r.suggestedOrder}${tops}.` : `${name}: out, with no recent sales to size an order.`;
    return r.suggestedOrder > 0 ? `${name}: order ${r.suggestedOrder}${tops}.` : `${name}: running low, no order size yet.`;
  };
  const why = needing.length ? needing.slice(0, 5).map(reason).join('\n') + (needing.length > 5 ? `\n${needing.length - 5} more in By store.` : '') : null;

  if (!needing.length) {
    if (t.storesCounted === 0)
      return {tone: 'none', pill: 'Not on the latest counts', heading: 'No store has it on its latest count', body: body.map((r) => ({...r, text: r.text.trim()})), order, why};
    return {
      tone: 'none',
      pill: total > 1 ? `All ${t.storesCounted} counted stores have enough` : 'Has enough',
      heading: 'Every store that counted it has enough',
      body: body.map((r, i) => (i === 0 ? {...r, text: r.text.trim()} : r)),
      order,
      why,
    };
  }
  body.push({text: " Each store's job is in By store."});
  return {
    tone: needing.some((r) => r.status === 'out') ? 'crit' : 'warn',
    pill: `${needing.length} of ${total} ${total === 1 ? 'store needs' : needing.length === 1 ? 'stores needs' : 'stores need'} it`,
    heading: joinAnd(shown, true),
    body: body.map((r, i) => (i === 0 ? {...r, text: r.text.trim()} : r)),
    order,
    why,
  };
}

/** "Trulashes - Glamour Lashes" over "Glamour Lashes 84469" reads "Trulashes": the line's parts the name doesn't already say. */
export function lineWords(productLine: string | null, name: string): string | null {
  if (!productLine) return null;
  const lower = name.toLowerCase();
  const parts = productLine
    .split(/\s+-\s+|\s+·\s+/)
    .map((p) => p.trim())
    .filter((p) => p && !lower.startsWith(p.toLowerCase()));
  return parts.length ? parts.join(' · ') : null;
}

/** The next round number over the data, with 3 or 4 gridlines (12 for a top bar of 10, not 20). */
export function niceAxis(max: number): {top: number; step: number} {
  const raw = Math.max(1, max) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 4, 5, 10].map((k) => k * mag).find((s) => s >= raw && Number.isInteger(s)) ?? 10 * mag;
  return {top: Math.ceil(Math.max(1, max) / step) * step, step};
}
