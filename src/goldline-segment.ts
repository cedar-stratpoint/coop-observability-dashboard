// Goldline Phase 0 — turn a shuffled, multi-store, multi-version bundle of classified
// scan pages into ordered `{store · period · version · page}` form groups, with
// duplicate pages, missing pages, parked sales pages, and anomaly flags surfaced.
//
// PURE (no network, no SDK, no DB) so it unit-tests. The live per-page classifier
// (Claude Vision) lives in goldline-extract-run.ts and feeds its output here. The
// extractor is still V1/V2-shaped; this module only sorts and flags — version-aware
// extraction is Phase 1.

import {FORM_VERSIONS, INVENTORY_PAGES, PAGE_KINDS, type FormVersion, type PageKind} from './goldline-extract';
import {suggestStore} from './store-suggest';

/** One page as read by the classifier (before any extraction). Mirrors
 *  PAGE_CLASSIFY_SCHEMA; see sanitizeClassification for the defensive parse. */
export type PageClassification = {
  page: number; // 0–6 (0 = no printed page number)
  kind: PageKind;
  orientation: 0 | 180;
  version: FormVersion;
  store_code: string | null;
  store_name?: string | null;
  period_start: string | null;
  period_end: string | null;
  consultant: string | null;
  confidence: number;
};

/** A classified page tagged with its upload id, so groups can name exact pages.
 *  `store_snap` is attached by applyStoreRegistry once the known-store list is known. */
export type ClassifiedPage = PageClassification & {
  id: string;
  store_snap?: StoreSnap;
  /** Set by reconcileYears when this page's (OCR-misread) year was snapped to the
   *  bundle's dominant year; keeps the original for the flag / undo. */
  year_snapped?: {from: number; to: number};
  /** Set by assignBlankFormRuns on a store-less page: the scan run it belongs to, so a
   *  blank-store form groups by its physical run instead of collapsing every unreadable
   *  page into one bucket. Ignored once a store is known. */
  contiguityKey?: string;
  /** Set by formConsultants when this page's BA was replaced by its form's agreed name: what the
   *  page itself read (null when it read none). */
  consultant_read?: string | null;
  /** Set by inheritFormStores when this page read no period and took its form's (Nov 26). */
  period_from_form?: boolean;
  /** Set by inheritFormStores when this page's physical form shows two different store codes
   *  (QA Nov 26), so nothing was filled and the form is flagged for a look. */
  form_store_conflict?: boolean;
};

/** All the ids seen for one inventory page number within a form (length > 1 = dup). */
export type PageSlot = {page: number; ids: string[]};

/** One store+period+version form, assembled from its scattered pages. Built from
 *  INVENTORY pages only — sales/blank/unplaceable pages are partitioned out by
 *  segmentBundle, so they never create a junk "unknown" form. */
export type FormGroup = {
  key: string;
  store_code: string | null;
  period_start: string | null;
  period_end: string | null;
  version: FormVersion;
  /** Inventory pages 1–5 present in this form, each with the id(s) seen. */
  slots: PageSlot[];
  present: number[]; // inventory page numbers present (1–5)
  missing: number[]; // inventory pages 1–5 not present
  duplicates: PageSlot[]; // slots whose ids.length > 1
  flags: string[]; // see FORM_FLAGS below
};

/** The whole bundle partitioned: inventory forms, plus the pages set aside. */
export type BundleSegmentation = {
  forms: FormGroup[];
  sales: ClassifiedPage[]; // page-6 sales reports, parked (out of scope)
  blanks: ClassifiedPage[]; // bleed-through / blank back sides, dropped
  unplaceable: ClassifiedPage[]; // looked like a form page but had no usable page number
};

/** True for a page that can be slotted into a form: an item page (1–5) that isn't a
 *  sales report or a blank. A 'unknown'-kind page with a good page number still
 *  counts (the model was unsure of the kind, not the page). */
export function isInventoryPage(c: Pick<PageClassification, 'kind' | 'page'>): boolean {
  return c.kind !== 'sales' && c.kind !== 'blank' && c.page >= 1 && c.page <= 5;
}

/** Stable flag strings a FormGroup can carry (surfaced on the triage board). */
export const FORM_FLAGS = {
  duplicatePages: 'duplicate-pages',
  incomplete: 'incomplete',
  unknownVersion: 'unknown-version',
  unknownStore: 'unknown-store',
  storeCorrected: 'store-corrected', // OCR code snapped to a known store
  storeUnmatched: 'store-unmatched', // OCR code not in the registry, reviewer must pick
  storeNameMismatch: 'store-name-mismatch', // a real code, but the written store name points at another store
  storeFromForm: 'store-from-form', // a page with no usable code took the code another page of its form read
  storeFormConflict: 'store-form-conflict', // one physical form shows two different store codes
  periodMissing: 'period-missing',
  periodUnparsed: 'period-unparsed',
  periodInvalidDay: 'period-invalid-day',
  periodPartial: 'period-partial',
  periodMismatch: 'period-mismatch', // pages in one form reported different exact dates
  yearReconciled: 'year-reconciled', // an OCR-misread year was snapped to the bundle's dominant year
} as const;

const KIND_SET = new Set<string>(PAGE_KINDS);
const VERSION_SET = new Set<string>(FORM_VERSIONS);

/** Coerce a raw model `version` to a known value; anything else → 'unknown'. */
export function normalizeVersion(raw: unknown): FormVersion {
  return typeof raw === 'string' && VERSION_SET.has(raw) ? (raw as FormVersion) : 'unknown';
}

/** Coerce a raw model `kind` to a known value; anything else → 'unknown'. */
export function normalizeKind(raw: unknown): PageKind {
  return typeof raw === 'string' && KIND_SET.has(raw) ? (raw as PageKind) : 'unknown';
}

/** Only 0 or 180 — the scanner produced upright and upside-down pages; a 90°/270°
 *  reading (shouldn't happen for these forms) is treated as upright (0). */
export function normalizeOrientation(raw: unknown): 0 | 180 {
  return raw === 180 || raw === '180' ? 180 : 0;
}

/** Clamp a page number to 0–6 (0 = unrecognized). */
export function clampPage(raw: unknown): number {
  const n = typeof raw === 'number' ? Math.trunc(raw) : Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(n) && n >= 0 && n <= 6 ? n : 0;
}

/** Defensive parse of a raw classifier response into a PageClassification. Never
 *  throws: unknown/empty fields become null or 'unknown' so a bad read can still be
 *  grouped (and flagged) rather than crashing the batch. */
export function sanitizeClassification(raw: unknown): PageClassification {
  const r = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  const conf = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? Math.min(1, Math.max(0, r.confidence)) : 0;
  return {
    page: clampPage(r.page),
    kind: normalizeKind(r.kind),
    orientation: normalizeOrientation(r.orientation),
    version: normalizeVersion(r.version),
    store_code: normalizeStoreCode(str(r.store_code)),
    store_name: str(r.store_name),
    period_start: str(r.period_start),
    period_end: str(r.period_end),
    consultant: str(r.consultant),
    confidence: conf,
  };
}

/** Normalize a store code for keying: trim, collapse inner spaces, drop a leading
 *  '#'. Also strips a leading "DS" store-type prefix before a numeric code, so
 *  "DS 5300" keys as the same store as "5300" instead of spinning off its own form.
 *  Kept as a string ('473', '5300'); null stays null. */
export function normalizeStoreCode(raw: string | null): string | null {
  if (!raw) return null;
  let s = raw.replace(/^#/, '').replace(/\s+/g, ' ').trim();
  const ds = /^DS[\s-]*(\d{2,6})$/i.exec(s);
  if (ds) s = ds[1];
  return s === '' ? null : s;
}

/** Levenshtein edit distance (small strings — store codes are ≤5 chars). */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({length: n + 1}, (_, j) => j);
  let curr = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export type StoreSnap = {
  /** The code to use for keying: the matched/corrected code, or the raw candidate
   *  when nothing matched (so grouping still works, just flagged). */
  code: string | null;
  status: 'exact' | 'corrected' | 'ambiguous' | 'unknown' | 'missing' | 'name_mismatch' | 'from_form' | 'confirmed';
  /** The raw candidate, when it differs from `code` (status 'corrected'). */
  from?: string;
  /** 'name' when the handwritten store name picked the store (snapStoreWithName). */
  by?: 'name';
  /** Status 'from_form': the form page number whose code this page took (inheritFormStores). */
  fromPage?: number;
  /** Nearest known codes to offer the reviewer when not auto-resolved. */
  candidates?: string[];
};

/**
 * Reconcile a (possibly misread) store code against the known store registry.
 * Validation showed handwritten codes are misread at high confidence ("473"→"472"),
 * so we snap to a known code — but NEVER override a candidate that is itself a valid
 * store (a real "472" is trusted). Only a candidate that is NOT in the registry and
 * sits within `maxDistance` of exactly one known code is auto-corrected; anything
 * else is left for the reviewer with nearby candidates.
 */
export function snapStoreCode(candidate: string | null, known: Iterable<string>, maxDistance = 1): StoreSnap {
  const code = normalizeStoreCode(candidate);
  if (!code) return {code: null, status: 'missing'};
  const knownSet = new Set<string>();
  for (const k of known) {
    const n = normalizeStoreCode(k);
    if (n) knownSet.add(n);
  }
  if (knownSet.size === 0) return {code, status: 'unknown'}; // no registry to check against
  if (knownSet.has(code)) return {code, status: 'exact'}; // trust a valid code as written

  // Rank known codes by edit distance; auto-correct only on a unique nearest ≤ max.
  const ranked = [...knownSet]
    .map((k) => ({k, d: editDistance(code, k)}))
    .sort((a, b) => a.d - b.d);
  const best = ranked[0].d;
  const nearest = ranked.filter((r) => r.d === best).map((r) => r.k);
  if (best <= maxDistance && nearest.length === 1) {
    return {code: nearest[0], status: 'corrected', from: code};
  }
  const candidates = ranked.filter((r) => r.d <= maxDistance + 1).slice(0, 5).map((r) => r.k);
  return {code, status: nearest.length > 1 && best <= maxDistance ? 'ambiguous' : 'unknown', candidates};
}

/** A registry store: its code and (truncated, 20-character) name. */
export type StoreRef = {code: string; name: string | null};

/** Edit distance allowed between the code read and the store its NAME points at. Wider than the
 *  code-only snap (1) because the name is independent evidence: QA (Nov 26) saw 2414 read as
 *  2944, 2494, 2140 and 2410, every time beside a correctly read "SM Center Pulilan". */
export const NAME_SNAP_MAX_DISTANCE = 2;

/**
 * snapStoreCode, checked against the handwritten store name (QA Nov 26). suggestStore picks a
 * store from the name only on rare, unambiguous words, so this only acts on a clear name:
 *  - code not a known store, name points at a store within NAME_SNAP_MAX_DISTANCE of it →
 *    that store, status 'corrected', by 'name' (auto-corrected, flagged, the reviewer can undo);
 *  - code IS a known store but the name points at a different one that close → keep the code
 *    (a real code is never overridden), status 'name_mismatch' with the name's store as the
 *    candidate, so it's flagged;
 *  - no code read → stays 'missing', the name's store offered as the first candidate.
 * Without a usable name it is exactly snapStoreCode.
 */
export function snapStoreWithName(candidate: string | null, readName: string | null | undefined, stores: StoreRef[]): StoreSnap {
  const base = snapStoreCode(candidate, stores.map((s) => s.code));
  const named = stores.filter((s): s is {code: string; name: string} => typeof s.name === 'string' && s.name.trim() !== '');
  const byName = named.length ? suggestStore(readName, named) : null;
  if (!byName) return base;
  const raw = normalizeStoreCode(candidate);
  const withFirst = (c: string[] | undefined) => [byName, ...(c ?? []).filter((x) => x !== byName)].slice(0, 5);
  if (!raw) return {...base, candidates: withFirst(base.candidates)};
  if (base.status === 'exact') {
    if (byName === raw || editDistance(raw, byName) > NAME_SNAP_MAX_DISTANCE) return base;
    return {code: raw, status: 'name_mismatch', candidates: [byName]};
  }
  if (editDistance(raw, byName) <= NAME_SNAP_MAX_DISTANCE) return {code: byName, status: 'corrected', from: raw, by: 'name'};
  return {...base, candidates: withFirst(base.candidates)};
}

/** Accept plain codes (no names) or registry stores. */
export function storeRefs(known: Iterable<string | StoreRef>): StoreRef[] {
  return [...known].map((k) => (typeof k === 'string' ? {code: k, name: null} : k));
}

/**
 * Resolve every page's store code against the known registry before grouping, so a
 * misread "472" and the real "473" land in the same form. Returns new pages with
 * `store_code` set to the resolved code and `store_snap` recording how it resolved
 * (for the triage board + flags). With an empty registry it's a no-op pass-through.
 */
export function applyStoreRegistry(pages: ClassifiedPage[], known: Iterable<string | StoreRef>): ClassifiedPage[] {
  const refs = storeRefs(known);
  return pages.map((p) => {
    const snap = snapStoreWithName(p.store_code, p.store_name, refs);
    return {...p, store_code: snap.code, store_snap: snap};
  });
}

/** A verbatim period string (actual dates) for display / exact comparison. */
export function canonicalPeriod(start: string | null, end: string | null): string {
  if (!start && !end) return 'unknown-period';
  return `${start ?? '?'}..${end ?? '?'}`;
}

/**
 * A period bucket for GROUPING: `YYYY-MM-H1|H2` (first half = starts before the
 * 16th, second half = 16th on). This is deliberately coarse so a one-digit date
 * misread or a genuine partial cut-off ("Sep 9–15") still lands in the right form
 * instead of splitting off its own group — validation showed handwritten dates are
 * misread often enough to over-split otherwise. The ACTUAL dates are preserved on
 * the group and still flagged (periodFlags); this only decides co-grouping.
 */
export function periodBucket(start: string | null, end: string | null): string {
  const base = parseYmd(start) ?? parseYmd(end);
  if (!base) return 'unknown-period';
  const half = base.d < 16 ? 'H1' : 'H2';
  return `${base.y}-${String(base.m).padStart(2, '0')}-${half}`;
}

function parseYmd(s: string | null): {y: number; m: number; d: number} | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return null;
  return {y, m: mo, d};
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

/** Replace the YYYY of an ISO-ish date string, keeping month/day. Null stays null. */
function setYear(s: string | null, year: number): string | null {
  if (!s) return s;
  return s.replace(/^\s*\d{4}/, String(year));
}

/**
 * The bundle's dominant year: the single most common year across the pages that read
 * a parseable period, but ONLY when it's a clear plurality (strictly more than the
 * next). A scan uploaded together is one time period, so the year should agree; the
 * handwritten year digit is the noisiest OCR field, so the majority is the truth.
 * Returns null when there's no parseable year or no clear winner (then nothing snaps).
 */
export function dominantYear(pages: Array<Pick<PageClassification, 'period_start' | 'period_end'>>): number | null {
  const counts = new Map<number, number>();
  for (const p of pages) {
    const y = (parseYmd(p.period_start) ?? parseYmd(p.period_end))?.y;
    if (y) counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (sorted.length > 1 && sorted[0][1] <= sorted[1][1]) return null; // tie → don't guess
  return sorted[0][0];
}

/**
 * Snap each page whose year disagrees with the bundle's dominant year to that year
 * (keeping month/day), and record it on `year_snapped` so the form flags it and the
 * reviewer can see/undo. No-op when there's no clear dominant year. This reconciles
 * the OCR year noise that otherwise fragments the triage board into fake-year forms;
 * it is grouping-time only, nothing is committed.
 */
export function reconcileYears<T extends ClassifiedPage>(pages: T[]): T[] {
  const dom = dominantYear(pages);
  if (dom == null) return pages;
  return pages.map((p) => {
    const ys = (parseYmd(p.period_start) ?? parseYmd(p.period_end))?.y;
    if (ys == null || ys === dom) return p;
    return {
      ...p,
      period_start: setYear(p.period_start, dom),
      period_end: setYear(p.period_end, dom),
      year_snapped: {from: ys, to: dom},
    };
  });
}

/** Anomaly flags for a period, best-effort. Empty for a clean standard cut-off
 *  (1st–15th or 16th–end). Does not mutate the dates; Phase 3 decides what to do. */
export function periodFlags(start: string | null, end: string | null): string[] {
  if (!start || !end) return [FORM_FLAGS.periodMissing];
  const s = parseYmd(start);
  const e = parseYmd(end);
  if (!s || !e) return [FORM_FLAGS.periodUnparsed];
  const flags: string[] = [];
  // Day written beyond the month's length (e.g. "Sept 16–31" — Sep has 30 days).
  if (e.d > daysInMonth(e.y, e.m)) flags.push(FORM_FLAGS.periodInvalidDay);
  // A cut-off should start on the 1st or the 16th; anything else is a partial.
  if (s.d !== 1 && s.d !== 16) flags.push(FORM_FLAGS.periodPartial);
  return flags;
}

/** The key identifying one FORM (its five pages share it): store · period-bucket ·
 *  version. Uses the coarse half-month bucket so date misreads don't over-split. When
 *  the store is unreadable, a per-scan contiguity run key (assignBlankFormRuns) stands in
 *  so blank pages don't all collapse into one bucket; without one they fall back to a
 *  single 'unknown-store' group as before. */
export function formKey(c: Pick<ClassifiedPage, 'store_code' | 'period_start' | 'period_end' | 'version' | 'contiguityKey'>): string {
  const storeSlot = c.store_code ?? (c.contiguityKey ? `blank:${c.contiguityKey}` : 'unknown-store');
  return [storeSlot, periodBucket(c.period_start, c.period_end), c.version].join('|');
}

/** Store statuses a form can lend to its other pages: a code that is a known store as read, one
 *  corrected to a known store, or one a reviewer confirmed. */
const SURE_STORE = new Set<StoreSnap['status']>(['exact', 'corrected', 'confirmed']);

/**
 * Pages take the store from their own physical form (QA Nov 26: "Lee Plaza Dipolog" had code 1325
 * on page 1 only; pages 2 to 5 read no code, and the name alone suggested the wrong store, 2596).
 * A form is a run of one scan's inventory pages, in scan position order, whose printed page number
 * keeps rising (1 to 5) on the same version. When exactly one sure store code appears in the run,
 * each other page with no code, an unmatched code, or a code whose written name points at that same
 * store takes it (status 'from_form', `from` = what it read, `fromPage` = the page that had it).
 * Two different sure codes in one run fill nothing and mark every page `form_store_conflict`. A sure
 * code is never overwritten. `positionOf` gives a page's scan and its position in it; pages without
 * one are left as they are. Returns the pages in their input order. Pure.
 */
/** One page of a physical form: the page, its index in the caller's array, and its scan position. */
export type FormRunPage<T> = {p: T; i: number; pos: {source: string; index: number}};

/**
 * Split a scan's pages into physical forms (QA Nov 26): in scan position order, a run of one scan's
 * inventory pages whose printed page number keeps rising (1 to 5) on the same version. Pages without
 * a scan position, and non-inventory pages, belong to no run. Pure.
 */
export function formRuns<T extends ClassifiedPage>(pages: T[], positionOf: (p: T) => {source: string; index: number} | null): FormRunPage<T>[][] {
  const placed = pages
    .map((p, i) => ({p, i, pos: positionOf(p)}))
    .filter((x): x is FormRunPage<T> => x.pos != null && isInventoryPage(x.p))
    .sort((a, b) => a.pos.source.localeCompare(b.pos.source) || a.pos.index - b.pos.index);
  const runs: FormRunPage<T>[][] = [];
  let cur: FormRunPage<T>[] = [];
  for (const x of placed) {
    const prev = cur[cur.length - 1];
    if (!prev || prev.pos.source !== x.pos.source || x.p.page <= prev.p.page || x.p.version !== prev.p.version) {
      if (cur.length) runs.push(cur);
      cur = [];
    }
    cur.push(x);
  }
  if (cur.length) runs.push(cur);
  return runs;
}

export function inheritFormStores<T extends ClassifiedPage>(pages: T[], positionOf: (p: T) => {source: string; index: number} | null): T[] {
  const out = [...pages];
  for (const run of formRuns(out, positionOf)) {
    // One physical form has one period: a page that read none takes the period most of its form's
    // pages read (a tie fills nothing). Nov 26: pages filled with the form's store then showed "need a
    // date", and one misread day on a sibling page must not block the rest.
    const periods = new Map<string, {start: string | null; end: string | null; n: number}>();
    for (const x of run) {
      if (!x.p.period_start && !x.p.period_end) continue;
      const k = `${x.p.period_start}|${x.p.period_end}`;
      const cur = periods.get(k);
      periods.set(k, {start: x.p.period_start, end: x.p.period_end, n: (cur?.n ?? 0) + 1});
    }
    const ranked = [...periods.values()].sort((a, b) => b.n - a.n);
    if (ranked.length && !(ranked[1] && ranked[1].n === ranked[0].n)) {
      const top = ranked[0];
      for (const x of run) {
        if (x.p.period_start || x.p.period_end) continue;
        out[x.i] = {...out[x.i], period_start: top.start, period_end: top.end, period_from_form: true};
      }
    }
    const sure = run.filter((x) => x.p.store_code && x.p.store_snap && SURE_STORE.has(x.p.store_snap.status));
    const codes = new Set(sure.map((x) => x.p.store_code));
    if (codes.size > 1) {
      for (const x of run) out[x.i] = {...out[x.i], form_store_conflict: true};
      continue;
    }
    if (codes.size === 0) continue;
    const code = sure[0].p.store_code as string;
    const fromPage = sure[0].p.page;
    for (const x of run) {
      const snap = x.p.store_snap;
      if (snap && SURE_STORE.has(snap.status)) continue;
      const status = snap?.status ?? (x.p.store_code ? 'unknown' : 'missing');
      const takes =
        status === 'missing' || status === 'ambiguous' || status === 'unknown' || (status === 'name_mismatch' && snap?.candidates?.[0] === code);
      if (!takes) continue;
      out[x.i] = {...out[x.i], store_code: code, store_snap: {code, status: 'from_form', ...(x.p.store_code ? {from: x.p.store_code} : {}), fromPage}};
    }
  }
  return out;
}

/**
 * Give each store-less inventory page a contiguity "run" key, so a scan's consecutive
 * 1→5 run becomes ONE blank-store form instead of every unreadable page collapsing
 * together (which would let a single "needs a store" card mix several real stores).
 * Pages MUST be in scan order (oldest first). A new run starts when the page number does
 * not advance (a reset to an earlier or equal page number) or the form version changes.
 * Pages that already carry a store are returned untouched — they group by store.
 */
export function assignBlankFormRuns<T extends ClassifiedPage>(pagesInScanOrder: T[]): T[] {
  let run = 0;
  let lastPage = Infinity; // forces a new run on the first blank page
  let lastVersion: string | null = null;
  return pagesInScanOrder.map((p) => {
    if (p.store_code || !isInventoryPage(p)) return p;
    if (p.page <= lastPage || p.version !== lastVersion) run++;
    lastPage = p.page;
    lastVersion = p.version;
    return {...p, contiguityKey: `r${run}`};
  });
}

/** The key identifying one PAGE within a form: form key · page number. Two pages
 *  sharing this are duplicates of the same {store · period · version · page}. */
export function pageKey(c: Pick<PageClassification, 'store_code' | 'period_start' | 'period_end' | 'version' | 'page'>): string {
  return `${formKey(c)}|p${c.page}`;
}

/** The store slot `formKey` uses when a page has no store and no contiguity run. */
const UNKNOWN_STORE_SLOT = 'unknown-store';

/**
 * The page key saved on an upload for duplicate / re-upload detection, or null when the page has
 * no store. Pages 2 to 5 never print the store, so without this guard every store-less page 2 of a
 * version and half-month shared `unknown-store|…|p2` and was flagged a duplicate of every other
 * store's page 2 (QA Nov 30: Metro Alabang and SM San Fernando "already uploaded"). No store means
 * we can't tell, not "same store". The triage board's in-memory grouping (formKey / pageKey) is
 * unchanged. Pure.
 */
export function duplicateCheckKey(c: Pick<PageClassification, 'store_code' | 'period_start' | 'period_end' | 'version' | 'page'>): string | null {
  if (!c.store_code?.trim()) return null;
  return pageKey(c);
}

/** A saved page key that can match another upload's: not empty and not the store-less placeholder
 *  older reads saved (those matched every store's same page). Pure. */
export function isMatchablePageKey(key: string | null | undefined): key is string {
  return Boolean(key) && !(key as string).startsWith(`${UNKNOWN_STORE_SLOT}|`);
}

/** The pages of the physical form (see formRuns) that `id` belongs to, in page order, or null when
 *  the page sits in no form (no scan position, or not an inventory page). Pure. */
export function formRunOf<T extends ClassifiedPage>(pages: T[], id: string, positionOf: (p: T) => {source: string; index: number} | null): T[] | null {
  const run = formRuns(pages, positionOf).find((r) => r.some((x) => x.p.id === id));
  return run ? run.map((x) => x.p) : null;
}

/**
 * The page a store-less page's duplicate check goes through (QA Nov 30): pages 2 to 5 never print
 * the store, so they follow the page of their own form that has a matchable key, page 1 when there
 * is one (else the lowest page that has one). Never the page itself. Null when no page of the form
 * has a store, or when its pages read two different stores (a mis-cut form: no guessing). Pure.
 */
export function formAnchor<T extends ClassifiedPage>(run: T[], selfId: string, keyOf: (p: T) => string | null | undefined): {page: T; key: string} | null {
  let best: {page: T; key: string} | null = null;
  const stores = new Set<string>();
  for (const p of run) {
    if (p.id === selfId) continue;
    const key = keyOf(p);
    if (!isMatchablePageKey(key)) continue;
    stores.add(key.split('|')[0]);
    if (!best || p.page < best.page.page) best = {page: p, key};
  }
  return stores.size > 1 ? null : best;
}

/**
 * Partition a whole bundle: group the INVENTORY pages into forms, and set aside the
 * sales reports, blanks, and any form-like page with no usable page number. Sales
 * and blank pages never create a form group (they carry no reliable store/period/
 * version), so a packet's parked pages can't masquerade as an "unknown" form.
 */
export function segmentBundle(pages: ClassifiedPage[]): BundleSegmentation {
  const sales: ClassifiedPage[] = [];
  const blanks: ClassifiedPage[] = [];
  const unplaceable: ClassifiedPage[] = [];
  const inventory: ClassifiedPage[] = [];

  for (const c of pages) {
    if (c.kind === 'sales' || c.page === 6) sales.push(c);
    else if (c.kind === 'blank') blanks.push(c);
    else if (isInventoryPage(c)) inventory.push(c);
    else unplaceable.push(c); // form-like but no usable page number → manual assign
  }

  return {forms: groupIntoForms(inventory), sales, blanks, unplaceable};
}

/**
 * Whether a grouped form is solid enough to peel off into its own review batch, versus a
 * fragment the splitter should leave in the shared "needs sorting" lane. Real = at least two
 * of its template pages are present. A lone page in a shuffled scan is almost always a stray,
 * not a committable form, and one batch per stray is the "30 tiny batches" problem, so lone
 * pages stay together for a human to sort. Store confidence is deliberately NOT required: a
 * multi-page form whose printed store couldn't be read is still a real form (the reviewer
 * picks the store), so it belongs in its own review, not the sorting lane.
 */
export function isRealForm(g: FormGroup): boolean {
  return g.present.length >= 2;
}

/**
 * Group INVENTORY pages into forms by {store · period · version}. Pass only item
 * pages (use segmentBundle to partition first). Each group reports present/missing
 * inventory pages, duplicates, and anomaly flags.
 */
export function groupIntoForms(pages: ClassifiedPage[]): FormGroup[] {
  const groups = new Map<string, FormGroup>();

  const ensure = (c: ClassifiedPage): FormGroup => {
    const key = formKey(c);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        store_code: c.store_code,
        period_start: c.period_start,
        period_end: c.period_end,
        version: c.version,
        slots: [],
        present: [],
        missing: [],
        duplicates: [],
        flags: [],
      };
      groups.set(key, g);
    }
    return g;
  };

  // Distinct exact (start..end) reads seen across each form's member pages, so a
  // within-form date disagreement (one page misread) can be surfaced.
  const periodReads = new Map<string, Set<string>>();
  // Snap statuses seen across a form's pages, to flag corrected / unmatched stores.
  const snapStatuses = new Map<string, Set<StoreSnap['status']>>();
  // Forms that contain at least one page whose year was reconciled.
  const yearSnapped = new Set<string>();
  // Forms holding a page whose physical form showed two different store codes.
  const formConflict = new Set<string>();

  for (const c of pages) {
    if (!isInventoryPage(c)) continue; // defensive: only item pages form groups
    const g = ensure(c);
    const slot = g.slots.find((s) => s.page === c.page);
    if (slot) slot.ids.push(c.id);
    else g.slots.push({page: c.page, ids: [c.id]});
    if (c.period_start || c.period_end) {
      const set = periodReads.get(g.key) ?? new Set<string>();
      set.add(canonicalPeriod(c.period_start, c.period_end));
      periodReads.set(g.key, set);
    }
    if (c.store_snap) {
      const set = snapStatuses.get(g.key) ?? new Set<StoreSnap['status']>();
      set.add(c.store_snap.status);
      snapStatuses.set(g.key, set);
    }
    if (c.year_snapped) yearSnapped.add(g.key);
    if (c.form_store_conflict) formConflict.add(g.key);
  }

  for (const g of groups.values()) {
    g.slots.sort((a, b) => a.page - b.page);
    g.present = g.slots.map((s) => s.page);
    g.missing = INVENTORY_PAGES.filter((p) => !g.present.includes(p));
    g.duplicates = g.slots.filter((s) => s.ids.length > 1);
    g.flags = formFlagsFor(g, {
      periodMismatch: (periodReads.get(g.key)?.size ?? 0) > 1,
      snaps: snapStatuses.get(g.key) ?? new Set(),
      yearReconciled: yearSnapped.has(g.key),
      formConflict: formConflict.has(g.key),
    });
  }

  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function formFlagsFor(
  g: FormGroup,
  extra: {periodMismatch: boolean; snaps: Set<StoreSnap['status']>; yearReconciled: boolean; formConflict?: boolean},
): string[] {
  const flags: string[] = [];
  if (g.duplicates.length > 0) flags.push(FORM_FLAGS.duplicatePages);
  if (g.missing.length > 0) flags.push(FORM_FLAGS.incomplete);
  if (g.version === 'unknown') flags.push(FORM_FLAGS.unknownVersion);
  if (!g.store_code) flags.push(FORM_FLAGS.unknownStore);
  if (extra.snaps.has('corrected')) flags.push(FORM_FLAGS.storeCorrected);
  if (extra.snaps.has('unknown') || extra.snaps.has('ambiguous')) flags.push(FORM_FLAGS.storeUnmatched);
  if (extra.snaps.has('name_mismatch')) flags.push(FORM_FLAGS.storeNameMismatch);
  if (extra.snaps.has('from_form')) flags.push(FORM_FLAGS.storeFromForm);
  if (extra.formConflict) flags.push(FORM_FLAGS.storeFormConflict);
  if (extra.yearReconciled) flags.push(FORM_FLAGS.yearReconciled);
  if (extra.periodMismatch) flags.push(FORM_FLAGS.periodMismatch);
  for (const f of periodFlags(g.period_start, g.period_end)) flags.push(f);
  return flags;
}

/** Flat list of every duplicated page across the whole bundle (intra-bundle dup
 *  flag): same {store · period · version · page} seen more than once. */
export function duplicatePages(pages: ClassifiedPage[]): Array<{key: string; page: number; ids: string[]}> {
  const byKey = new Map<string, {page: number; ids: string[]}>();
  for (const c of pages) {
    if (c.page < 1 || c.page > 5) continue; // only real inventory pages can collide meaningfully
    const k = pageKey(c);
    const e = byKey.get(k);
    if (e) e.ids.push(c.id);
    else byKey.set(k, {page: c.page, ids: [c.id]});
  }
  return [...byKey.entries()]
    .filter(([, v]) => v.ids.length > 1)
    .map(([key, v]) => ({key, page: v.page, ids: v.ids}));
}
