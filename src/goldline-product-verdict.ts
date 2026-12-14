// Goldline product page, the answer card (Dec 9 redesign, Hick's law + Von Restorff): one sentence
// that says what to do, in the status colour, with the facts behind it. Pure, so every status's
// wording is unit-tested. The numbers are the same engine's as Restock and Inventory.

import {monthShort, type ProductRestock, type ProductRestockLine, type ProductViewData} from './goldline-product';
import {HOLD_LABEL} from './goldline-hold-labels';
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
  // Dec 14: Restock's line is the answer when there is one (one number on both pages).
  if (data.restock?.line) return restockSingle(data.restock, data.restock.line, store, when, shelf);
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
  if (data.restock) return restockAll(data, data.restock);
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


// ── Restock's answer (Dec 14) ─────────────────────────────────────────────────────────────

const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'});
/** "Jan to Mar" for the run's months. */
export const runRange = (months: string[]) => (months.length > 1 ? `${monthShort(months[0])} to ${monthShort(months[months.length - 1])}` : months[0] ? monthShort(months[0]) : '');
/** Drop the leading space of a body that starts with a joined sentence. */
const tidy = (runs: Run[]): Run[] => runs.map((r, i) => (i === 0 ? {...r, text: r.text.trimStart()} : r));

/** "3 + 11 + 10 sold in Jan to Mar last year, plus 10 for safety, minus 8 on the shelf." */
export function sendWhy(line: ProductRestockLine, months: string[]): string | null {
  if (line.need == null) return null;
  const parts = line.lyUnits.map((u) => String(u ?? 0)).join(' + ');
  const shelf = Math.max(0, line.onHand ?? 0);
  return `${parts} sold in ${runRange(months)} last year, plus ${line.safety ?? 0} for safety, minus ${shelf} on the shelf${line.onTheWay ? `, minus ${line.onTheWay} on the way` : ''}.`;
}

/** Why Restock has no number, in its own words ("blank on form, open flag"). */
export const holdWords = (line: Pick<ProductRestockLine, 'holds'>) => (line.holds.length ? joinAnd(line.holds.map((h) => HOLD_LABEL[h].label.toLowerCase())) : 'not enough data yet');

function restockSingle(r: ProductRestock, line: ProductRestockLine, store: string, when: Run[], shelf: string): Verdict {
  const range = runRange(r.months);
  const lastYear: Run[] = line.need != null ? [{text: 'Last year it sold '}, {text: String(line.need), strong: true}, {text: ` in ${range}.`}] : [];
  const counted: Run[] = when.length ? [{text: ' Counted '}, ...when, {text: shelf ? `, with ${shelf}.` : '.'}] : [];
  if (line.state === 'held')
    return {
      tone: 'none',
      pill: line.holds.length ? HOLD_LABEL[line.holds[0]].label : 'Held',
      heading: `No Restock number for ${store} yet`,
      body: tidy([{text: `Restock holds it: ${holdWords(line)}.`}, ...counted]),
      order: 0,
      why: null,
    };
  if (line.state === 'covered')
    return {tone: 'good', pill: 'Has enough', heading: `Enough at ${store} through ${monthName(r.months[r.months.length - 1])}`, body: tidy([...lastYear, ...counted]), order: 0, why: null};
  const n = line.send ?? 0;
  if (line.decision === 'rejected')
    return {tone: 'none', pill: 'Not sending', heading: `Not sending to ${store} this run`, body: tidy([...lastYear, ...counted]), order: 0, why: null};
  if (line.decision === 'approved' || line.decision === 'edited')
    return {tone: 'good', pill: 'Approved', heading: `${n} approved for ${store}`, body: tidy([...lastYear, ...counted]), order: 0, why: null};
  const out = (line.onHand ?? 0) <= 0;
  const runsOut: Run[] = !out && r.runsOut ? [{text: ` At last year's pace that runs out in ${monthName(r.runsOut)} if nothing is sent.`}] : [];
  return {tone: out ? 'crit' : 'warn', pill: out ? 'Out' : 'Send', heading: `Send ${n} to ${store}`, body: tidy([...lastYear, ...counted, ...runsOut]), order: n, why: sendWhy(line, r.months)};
}

/** All stores: which stores Restock sends to, by name, from its lines. */
function restockAll(data: ProductViewData, r: ProductRestock): Verdict {
  const rows = data.storeRows.filter((x) => x.restock);
  const total = data.stores.length;
  const range = runRange(r.months);
  const pending = (l: ProductRestockLine) => l.state === 'send' && (l.decision == null || l.decision === 'pending');
  const isOut = (l: ProductRestockLine) => (l.onHand ?? 0) <= 0;
  const needing = rows
    .filter((x) => pending(x.restock!))
    .sort((a, b) => Number(isOut(b.restock!)) - Number(isOut(a.restock!)) || (b.restock!.send ?? 0) - (a.restock!.send ?? 0) || a.code.localeCompare(b.code, undefined, {numeric: true}));
  const phrase = (x: (typeof rows)[number]) => `${storeName(x.code, x.name)} ${isOut(x.restock!) ? `is out, send ${x.restock!.send}` : `needs ${x.restock!.send}`}`;
  const shown = needing.slice(0, 3).map(phrase);
  if (needing.length > 3) shown.push(`${needing.length - 3} more`);

  const t = data.totals;
  const body: Run[] = [];
  if (t.onHand != null) body.push({text: `${t.onHand} on the shelf across the ${t.storesCounted === 1 ? 'store' : `${t.storesCounted} stores`} that counted it.`});
  const held = rows.filter((x) => x.restock!.state === 'held').length;
  if (held) body.push({text: ` ${held} ${held === 1 ? 'store waits' : 'stores wait'} for a data check.`});
  const reason = (x: (typeof rows)[number]) => {
    const l = x.restock!;
    return `${storeName(x.code, x.name)}: send ${l.send}. Sold ${l.need ?? 0} in ${range} last year, ${Math.max(0, l.onHand ?? 0)} on the shelf.`;
  };
  const why = needing.length ? needing.slice(0, 5).map(reason).join('\n') + (needing.length > 5 ? `\n${needing.length - 5} more in By store.` : '') : null;
  // No number on the card's button for all stores (owner, Dec 9): each store's job is on its own row.
  const order = 0;
  if (!needing.length)
    return {
      tone: 'none',
      pill: held && held === rows.length ? 'Waiting for data' : 'Has enough',
      heading: held && held === rows.length ? 'Restock has no number for any store yet' : `No store needs a send for ${range}`,
      body: tidy(body),
      order,
      why,
    };
  body.push({text: " Each store's job is in By store."});
  return {
    tone: needing.some((x) => isOut(x.restock!)) ? 'crit' : 'warn',
    pill: `${needing.length} of ${total} ${total === 1 ? 'store needs' : needing.length === 1 ? 'stores needs' : 'stores need'} it`,
    heading: joinAnd(shown, true),
    body: tidy(body),
    order,
    why,
  };
}
