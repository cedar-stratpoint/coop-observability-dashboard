// Totals check (Nov 29): Coop's own value of a page (each count × its price) against the TOTAL the
// BA wrote at the bottom of the form. PURE so it unit-tests; the page review shows it, and
// goldline-total-mark.ts keeps a "Paper total doesn't match" mark on committed pages that are off.
//
// The written total is a check only: it never replaces Coop's value or any count.

import {onHandOf, type InventoryRowIn} from './goldline-inventory';

/** Within ₱1 counts as a match (rounding on the paper). */
export const TOTAL_TOLERANCE = 1;

export type TotalGap = {state: 'match' | 'off'; diff: number};

/** Coop's value minus the paper's (positive: Coop counted more). */
export function totalGap(coop: number, paper: number): TotalGap {
  const diff = Math.round((coop - paper) * 100) / 100;
  return {state: Math.abs(diff) <= TOTAL_TOLERANCE ? 'match' : 'off', diff};
}

/** A page's value from its counts: on hand × price per row; rows without a price are skipped. */
export function countedValue(rows: ReadonlyArray<InventoryRowIn>, priceOf: (code: string) => number | null | undefined): number {
  let total = 0;
  for (const r of rows) {
    const {onHand} = onHandOf(r);
    const p = priceOf(r.item_code);
    if (onHand == null || typeof p !== 'number' || !Number.isFinite(p)) continue;
    total += onHand * p;
  }
  return Math.round(total * 100) / 100;
}

const peso = (n: number) => `₱${Math.abs(n).toLocaleString('en-US', {maximumFractionDigits: 2})}`;

/** The mark's reason: both totals and which way the page is off. */
export function totalMarkReason(coop: number, paper: number): string {
  const {diff} = totalGap(coop, paper);
  return `Paper TOTAL ${peso(paper)}, Coop counted ${peso(coop)} (${peso(diff)} ${diff > 0 ? 'more' : 'less'} than the paper).`;
}

/** One count change. `others`: other rows at the same price that could be the one instead. */
export type GapChange = {code: string; index: number; delta: number; price: number; others?: string[]};
export type GapFix = GapChange[];

/**
 * Count changes that would close the gap exactly (to the centavo; the ₱1 tolerance is only for
 * calling two totals a match): first a single row changed by up to 3, then two rows changed by up
 * to 2 each. A row never goes below zero. `diff` is Coop minus paper, so a positive diff is closed
 * by lowering counts. Rows at the same price are interchangeable, so each price combination is
 * listed once, naming the other rows it could be. Smallest changes first; at most `limit`. Pure.
 */
export function gapFixes(rows: ReadonlyArray<{code: string; index: number; onHand: number | null; price: number | null}>, diff: number, limit = 3): GapFix[] {
  const target = -Math.round(diff * 100) / 100;
  if (Math.abs(target) <= TOTAL_TOLERANCE) return [];
  const priced = rows.filter((r): r is {code: string; index: number; onHand: number | null; price: number} => typeof r.price === 'number' && r.price > 0);
  const okDelta = (r: {onHand: number | null}, d: number) => d !== 0 && (r.onHand ?? 0) + d >= 0;
  const hits = (v: number) => Math.abs(v - target) < 0.005;
  const singles: GapFix[] = [];
  const seen = new Set<string>();
  for (const r of priced)
    for (let d = -3; d <= 3; d++) {
      if (!okDelta(r, d) || !hits(d * r.price) || seen.has(`${r.price}:${d}`)) continue;
      seen.add(`${r.price}:${d}`);
      singles.push([{code: r.code, index: r.index, delta: d, price: r.price}]);
    }
  const pairs: GapFix[] = [];
  for (let i = 0; i < priced.length; i++)
    for (let j = i + 1; j < priced.length; j++) {
      const a = priced[i], b = priced[j];
      if (a.price === b.price) continue; // the same as one row changed by the sum, listed above
      for (let da = -2; da <= 2; da++)
        for (let db = -2; db <= 2; db++) {
          if (!okDelta(a, da) || !okDelta(b, db) || !hits(da * a.price + db * b.price)) continue;
          // Rows of the same price are interchangeable; list one pair per price combination.
          const key = [`${a.price}:${da}`, `${b.price}:${db}`].sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          pairs.push([{code: a.code, index: a.index, delta: da, price: a.price}, {code: b.code, index: b.index, delta: db, price: b.price}]);
        }
    }
  const size = (f: GapFix) => f.reduce((n, c) => n + Math.abs(c.delta), 0);
  const picked = [...singles.sort((x, y) => size(x) - size(y)), ...pairs.sort((x, y) => size(x) - size(y))].slice(0, limit);
  return picked.map((fix) =>
    fix.map((c) => {
      const others = priced.filter((r) => r.price === c.price && r.code !== c.code && !fix.some((f) => f.code === r.code) && okDelta(r, c.delta)).map((r) => r.code);
      return others.length ? {...c, others} : c;
    }),
  );
}
