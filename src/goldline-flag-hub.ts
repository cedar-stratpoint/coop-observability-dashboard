// Flags hub (P0, Nov 26; To do and Handled, Nov 30). PURE so it unit-tests; the page reads lines
// with flagLines (src/goldline-flag-lines-data.ts). Plans: knowledge/tasks/2026-11-26-nichido-flags-hub.md,
// knowledge/tasks/2026-11-30-flags-todo-handled.md.
//
// Two views (Hick's law): To do opens first, Handled is one switch away. A line is handled when
// it was closed or its page is committed (handledHow in goldline-flag-lines.ts). Within a view,
// lines sit in categories named for the job, one tile per kind of flag inside each:
//   prices    a price on the paper other than the printed one: blocks the commit
//   math      a row or the paper total that doesn't add up
//   stock     counts against POS sales, a count at 0 or below
//   reading   a number the reader couldn't make out
//   other     damage, "take a look"
//   fyi       notes, products written in, relabelled columns: worth knowing, collapsed
// A check is never cleared from the hub: it always counts on the BA scorecard (Oct 26).

import {HANDLED_LABEL, handledHow, type FlagLine} from './goldline-flag-lines';

export type HubView = 'todo' | 'handled';
export const parseHubView = (v: string | null | undefined): HubView => (v === 'handled' ? 'handled' : 'todo');

export type HubCategory = 'prices' | 'math' | 'stock' | 'reading' | 'other' | 'fyi';
export const HUB_CATEGORIES: HubCategory[] = ['prices', 'math', 'stock', 'reading', 'other', 'fyi'];

export type FlagTone = 'crit' | 'warn' | 'info' | 'good' | 'neutral';

/** Each category's name and hint while to do, and once handled (a record, not a job). */
export const CATEGORY: Record<HubCategory, {title: string; hint: string; doneTitle: string; doneHint: string; tone: FlagTone}> = {
  prices: {
    title: 'Prices to pick',
    hint: 'The paper shows a price other than the printed one. Pick it before the page is committed.',
    doneTitle: 'Prices',
    doneHint: 'Band prices picked in review, or on a committed page.',
    tone: 'crit',
  },
  math: {title: 'Counts don’t add up', hint: 'A row, or the paper total, doesn’t match the counts written.', doneTitle: 'Counts that didn’t add up', doneHint: 'Rows and paper totals off on committed pages.', tone: 'warn'},
  stock: {title: 'Stock vs POS sales', hint: 'The counts and POS sales disagree, or a count is at 0 or below.', doneTitle: 'Stock vs POS sales', doneHint: 'Coop’s checks on committed counts. They still count on the BA scorecard.', tone: 'warn'},
  reading: {title: 'Hard to read', hint: 'A number the reader couldn’t make out.', doneTitle: 'Hard to read', doneHint: 'Numbers read again, or on a committed page.', tone: 'info'},
  other: {title: 'Damage and other', hint: 'Damage written on the form, or something a reviewer wants looked at.', doneTitle: 'Damage and other', doneHint: 'Cleared, or on a committed page.', tone: 'info'},
  fyi: {title: 'Worth knowing', hint: 'BA notes, products written in and relabelled columns. Nothing to fix.', doneTitle: 'Worth knowing', doneHint: 'Notes and form changes on committed pages.', tone: 'neutral'},
};

/** One kind of flag across sources: a check kind or a mark kind. */
export const kindKey = (l: Pick<FlagLine, 'source' | 'kind' | 'why'>) => `${l.source === 'check' ? 'check' : 'mark'}:${l.kind ?? l.why}`;

const KIND_CATEGORY: Record<string, HubCategory> = {
  'mark:price': 'prices',
  'check:row_math': 'math',
  'mark:total': 'math',
  'check:sales_gap': 'stock',
  'check:zero_or_below': 'stock',
  'check:unreadable': 'reading',
  'mark:illegible': 'reading',
  'mark:damage': 'other',
  'mark:other': 'other',
  'mark:note': 'fyi',
  'mark:added_row': 'fyi',
  'mark:column_changed': 'fyi',
};
export const categoryOfKind = (kind: string): HubCategory => KIND_CATEGORY[kind] ?? 'other';
export const categoryOf = (l: FlagLine): HubCategory => categoryOfKind(kindKey(l));

/** What each kind of flag means, in one plain sentence for the owners (tile hover, Nov 30).
 *  The hover pairs it with a real flag from their own forms. */
export const KIND_MEANING: Record<string, string> = {
  'mark:price': 'The BA wrote a price beside a group of products that differs from the printed one.',
  'mark:total': 'The TOTAL written at the bottom of the form doesn’t match what the counts add up to.',
  'mark:illegible': 'A number on the form is too messy to read for sure.',
  'mark:damage': 'The BA wrote that some pieces were damaged.',
  'mark:other': 'A reviewer marked something on the page to look at.',
  'mark:note': 'The BA wrote a note or a correction on the form.',
  'mark:added_row': 'The BA wrote in a product that isn’t printed on the form.',
  'mark:column_changed': 'The BA crossed out a column heading and wrote a new one.',
  'check:row_math': 'Stockroom, drawer and selling area don’t add up to the ending the BA wrote.',
  'check:zero_or_below': 'The BA wrote 0 or less on hand. Either it sold out, or the count is off.',
  'check:sales_gap': 'What the counts say sold this month doesn’t match what Watsons POS sold.',
  'check:unreadable': 'The reader marked a number as written over or unclear.',
};
export const meaningOf = (kind: string): string => KIND_MEANING[kind] ?? 'Something on the form worth a look.';

/** One real flag to show as the example for a tile: the first with something to say (a reason
 *  from `reasonOf`), preferring one with a known product; else the first line. */
export function sampleLine<T extends Pick<FlagLine, 'product'>>(lines: readonly T[], reasonOf: (l: T) => string | null): T | null {
  let fallback: T | null = null;
  for (const l of lines) {
    if (!reasonOf(l)) {
      fallback ??= l;
      continue;
    }
    if (l.product && l.product !== 'Whole page') return l;
    fallback = fallback && reasonOf(fallback) ? fallback : l;
  }
  return fallback ?? null;
}

/** Mark kinds that stop a page's value from being right until someone answers. Only a band
 *  price (Dec 1, owner): the page's Commit waits on it. "Can't read the number" never blocks
 *  (Syl: leave the cell blank and flag it), matching the review page and Commit all. */
const BLOCKING_KINDS = new Set(['price']);

/** True when the hub replaces /flags (GOLDLINE_FLAGS_HUB=1). Off = today's pages, unchanged. */
export const flagsHubEnabled = (env: Record<string, string | undefined> = process.env) => env.GOLDLINE_FLAGS_HUB === '1';

export const viewOf = (l: FlagLine): HubView => (handledHow(l) ? 'handled' : 'todo');
export const linesIn = (lines: readonly FlagLine[], view: HubView) => lines.filter((l) => viewOf(l) === view);

/** An unanswered price mark on a page still in review: the page's commit waits on it. */
export const blocksCommit = (l: FlagLine) => l.source !== 'check' && l.open && l.uploadStatus === 'needs_review' && Boolean(l.kind && BLOCKING_KINDS.has(l.kind));

/** The drawer's Flags count: to do, notes left out, and how many block a commit. */
export function todoCounts(lines: readonly FlagLine[]): {todo: number; blocking: number} {
  let todo = 0;
  let blocking = 0;
  for (const l of lines) {
    if (handledHow(l) || categoryOf(l) === 'fyi') continue;
    todo++;
    if (blocksCommit(l)) blocking++;
  }
  return {todo, blocking};
}

// ---- Tiles (Nov 26, owner: "square tiles first, click one to see its flags") ----
// One square tile per kind of flag within its category, for the lines of one view; opening a
// tile swaps the page to its lines (same page, a Back step), paged. The view rides in the URL
// (?status=handled), the tile's kind beside it (?kind=check:row_math).

export type HubTile = {
  /** The kindKey; goes in the URL (?kind=). */
  key: string;
  category: HubCategory;
  label: string;
  count: number;
  stores: number;
  pages: number;
  /** Lines on it that block a commit. */
  blocking: number;
};

const TILE_KEY = /^(check|mark):[a-z_]{1,40}$/;
export const isTileKey = (s: string | null | undefined): s is string => typeof s === 'string' && TILE_KEY.test(s);
export const tileKeyOf = (l: FlagLine): string => kindKey(l);

/** The tiles for lines already filtered to one view, by category, biggest first (then by name). */
export function hubTiles(lines: readonly FlagLine[]): Record<HubCategory, HubTile[]> {
  const by = new Map<string, {tile: HubTile; stores: Set<string>; pages: Set<string>}>();
  for (const l of lines) {
    const key = tileKeyOf(l);
    let t = by.get(key);
    if (!t) {
      t = {tile: {key, category: categoryOfKind(key), label: l.why, count: 0, stores: 0, pages: 0, blocking: 0}, stores: new Set(), pages: new Set()};
      by.set(key, t);
    }
    t.tile.count++;
    if (blocksCommit(l)) t.tile.blocking++;
    if (l.storeCode) t.stores.add(l.storeCode);
    if (l.uploadId) t.pages.add(l.uploadId);
  }
  const out: Record<HubCategory, HubTile[]> = {prices: [], math: [], stock: [], reading: [], other: [], fyi: []};
  for (const {tile, stores, pages} of by.values()) out[tile.category].push({...tile, stores: stores.size, pages: pages.size});
  for (const c of HUB_CATEGORIES) out[c].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return out;
}

/** The lines behind a tile, in the order given. */
export const tileLines = (lines: readonly FlagLine[], key: string): FlagLine[] => lines.filter((l) => tileKeyOf(l) === key);

export const PAGE_SIZE = 25;

/** One page of rows (1-based, clamped), with the page count. */
export function pageOf<T>(rows: readonly T[], page: number, size = PAGE_SIZE): {rows: T[]; page: number; pageCount: number; from: number; to: number} {
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const from = (p - 1) * size;
  return {rows: rows.slice(from, from + size), page: p, pageCount, from: rows.length ? from + 1 : 0, to: Math.min(rows.length, from + size)};
}

/** Ids of the open review marks in a group, for "Clear all". Checks are never in it. */
export const clearableIds = (lines: readonly FlagLine[]) => lines.filter((l) => l.open && l.source !== 'check' && l.id).map((l) => l.id as string);

/** The line's heading: the store (name, else code, else "Store not known yet") and where. */
export function lineTitle(l: FlagLine): string {
  const store = l.storeName ?? l.storeCode ?? 'Store not known yet';
  const where = l.page != null ? (l.pageOf ? `Page ${l.page} of ${l.pageOf}` : `Page ${l.page}`) : null;
  return where ? `${store} · ${where}` : store;
}

// ---- What a flag is about and what to do (Nov 26, owner: "color so it is easier to recognize
// what needs to be done and what the flag is about"). One tone per kind, shared by the tile,
// the list header and every row, so a kind reads the same everywhere. Checks use the BA
// scorecard's cause tones (padding crit, incorrect total warn, messy handwriting info). A
// handled line is good and says how it was handled.

export type FlagMeta = {
  tone: FlagTone;
  /** The next step, in a few words ("Fix the total"), or how it was handled. */
  todo: string;
  /** The scorecard cause a check counts as, for checks only. */
  cause: string | null;
};

const MARK_META: Record<string, Omit<FlagMeta, 'cause'>> = {
  price: {tone: 'crit', todo: 'Pick the price'},
  total: {tone: 'warn', todo: 'Find the gap'},
  illegible: {tone: 'warn', todo: 'Read the number'},
  damage: {tone: 'warn', todo: 'Log the damage'},
  other: {tone: 'info', todo: 'Take a look'},
  note: {tone: 'neutral', todo: 'Read the note'},
  added_row: {tone: 'neutral', todo: 'Check the product'},
  column_changed: {tone: 'neutral', todo: 'Check the columns'},
};

const CHECK_META: Record<string, FlagMeta> = {
  zero_or_below: {tone: 'crit', todo: 'Confirm it sold out', cause: 'Padding'},
  row_math: {tone: 'warn', todo: 'Fix the total', cause: 'Incorrect total'},
  unreadable: {tone: 'info', todo: 'Read the cell again', cause: 'Messy handwriting'},
  sales_gap: {tone: 'warn', todo: 'Check against POS', cause: 'Incorrect total or padding'},
};

/** Tone and next step for a kind (`check:row_math`, `mark:price`). `blocking` (a "can't read" on
 *  a page in review) makes it critical. A sales gap's tone depends on its direction, so a line
 *  refines it with `lineMeta`. */
export function kindMeta(kind: string | null, opts: {blocking?: boolean} = {}): FlagMeta {
  if (!kind) return {tone: 'good', todo: 'Handled', cause: null};
  const [src, k] = kind.split(':');
  if (src === 'check') return CHECK_META[k] ?? {tone: 'info', todo: 'Take a look', cause: null};
  const m = MARK_META[k] ?? {tone: 'info' as const, todo: 'Take a look'};
  return {...m, tone: opts.blocking ? 'crit' : m.tone, cause: null};
}

/** A line's own tone and next step. Handled: good, with how ("Page committed"). A sales gap where
 *  POS sold more than the counts show is padding (the ending looks too high); the other way is
 *  an incorrect total. */
export function lineMeta(l: FlagLine): FlagMeta {
  const how = handledHow(l);
  const base = kindMeta(kindKey(l), {blocking: blocksCommit(l)});
  let cause = base.cause;
  let meta = base;
  if (l.source === 'check' && l.kind === 'sales_gap') {
    const gap = Number(l.details?.gap);
    if (Number.isFinite(gap) && gap !== 0) {
      meta = gap > 0 ? {tone: 'warn', todo: 'Find where it went', cause: 'Incorrect total'} : {tone: 'crit', todo: 'Check the ending', cause: 'Padding'};
      cause = meta.cause;
    }
  }
  return how ? {tone: 'good', todo: HANDLED_LABEL[how], cause} : meta;
}
