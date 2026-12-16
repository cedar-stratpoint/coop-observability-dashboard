// Is a scanned form page ready to approve? (Dec 16, Justin: "if the computation is right I don't want to check it";
// owner: a page is Ready when every check passes, and Justin approves it with one click.) PURE so it unit-tests, and
// shared by the review page and Commit all, so there is one meaning of ready.
//
// Four checks, in the order a person reads the page:
//   rows     every row adds up (Stockroom + Drawer + Selling area = Ending), or a person answered it;
//   groups   every group's handwritten peso total = its pieces x price (to the peso);
//   total    the paper's page TOTAL (typed, else read by Coop) = Coop's own total (to the peso);
//   open     store, period and BA are set, and no flag or band price is left open.

import {bandOpen, bandTotalMatches, peso, rowAddsUp, type PaperBand} from './band-prices';

export type ReadyRow = {
  item_code?: string | null;
  stockroom?: number | null;
  drawer?: number | null;
  selling_area?: number | null;
  ending_on_hand?: number | null;
};
export type ReadyCheck = {key: 'rows' | 'groups' | 'total' | 'open'; label: string; ok: boolean; miss: string | null; /** Row to show for the first miss. */ row?: number | null};
export type Readiness = {ready: boolean; checks: ReadyCheck[]};

const has = (s: string | null | undefined) => Boolean(s && s.trim());
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function pageReadiness(input: {
  rows: ReadonlyArray<ReadyRow>;
  bands: readonly PaperBand[];
  /** Rows still needing a look (flagged and not resolved). */
  openFlags: readonly number[];
  /** Rows a person answered ("Looks right" or an edit): they count as checked even when the paper's own sum is off. */
  answered: ReadonlySet<number>;
  storeCode: string | null | undefined;
  periodStart: string | null | undefined;
  periodEnd: string | null | undefined;
  consultant: string | null | undefined;
  /** The page TOTAL on paper: typed by a reviewer, else read by Coop; null when neither. */
  paperTotal: number | null | undefined;
  /** Coop's own total for the page (each count x its price). */
  coopTotal: number;
}): Readiness {
  // 1 · Rows. A row with counts in its locations must add up; a row with none (blank, or the Legacy deducted model)
  // has nothing to sum here.
  const off = input.rows
    .map((r, i) => ({r, i}))
    .filter(({r, i}) => !input.answered.has(i) && r.ending_on_hand != null && [r.stockroom, r.drawer, r.selling_area].some((v) => v != null) && !rowAddsUp(r));
  const rows: ReadyCheck = {key: 'rows', label: 'Rows add up', ok: off.length === 0, miss: off.length ? `${plural(off.length, 'row')} ${off.length === 1 ? "doesn't" : "don't"} add up` : null, row: off[0]?.i ?? null};

  // 2 · Groups. A group with no paper total can't be checked and doesn't block.
  const badGroups = input.bands.filter((b) => bandTotalMatches(b, input.rows, input.bands) === false);
  const groups: ReadyCheck = {
    key: 'groups',
    label: 'Group totals match',
    ok: badGroups.length === 0,
    miss: badGroups.length ? `${plural(badGroups.length, 'group total')} ${badGroups.length === 1 ? "doesn't" : "don't"} match` : null,
    row: badGroups[0]?.first_index ?? null,
  };

  // 3 · Page TOTAL.
  const t = input.paperTotal;
  const totalOk = t != null && Math.abs(t - input.coopTotal) <= 1;
  const total: ReadyCheck = {
    key: 'total',
    label: 'TOTAL matches',
    ok: totalOk,
    miss: t == null ? 'No paper TOTAL yet' : totalOk ? null : `Paper ${peso(t)}, Coop ${peso(Math.round(input.coopTotal * 100) / 100)}`,
  };

  // 4 · Nothing else open.
  const missing = [!has(input.storeCode) && 'store', !(has(input.periodStart) && has(input.periodEnd)) && 'period', !has(input.consultant) && 'BA'].filter(Boolean) as string[];
  const prices = input.bands.filter(bandOpen).length;
  const flags = input.openFlags.length;
  const openParts = [missing.length ? `No ${missing.join(', ')}` : '', flags ? plural(flags, 'flag') + ' open' : '', prices ? plural(prices, 'price') + ' to pick' : ''].filter(Boolean);
  const open: ReadyCheck = {key: 'open', label: 'Nothing open', ok: openParts.length === 0, miss: openParts.length ? openParts.join(' · ') : null, row: input.openFlags[0] ?? null};

  const checks = [rows, groups, total, open];
  return {ready: checks.every((c) => c.ok), checks};
}
