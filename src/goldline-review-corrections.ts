// Review corrections (Nov 29, plan knowledge/tasks/2026-11-29-review-corrections-log.md): every value
// a reviewer changed from what the reader saw, captured at commit, for a later per-BA learning
// mechanism (what each BA's handwriting looks like). PURE so it unit-tests; the write is in
// goldline-review-corrections-data.ts.
//
// The baseline is the page's FIRST read: `read_original` when a reopen kept it, else the read.

import type {ExtractedPage, ExtractedRow} from './goldline-extract-run';
import {cleanBands} from './band-prices';
import {isoPeriod} from './period-date';

export const CELL_FIELDS = ['stockroom', 'drawer', 'selling_area', 'delivery', 'ending_on_hand'] as const;
type Cell = (typeof CELL_FIELDS)[number];
export type CorrectionField = Cell | 'added_row' | 'store_code' | 'period_start' | 'period_end' | 'consultant' | 'band_price';

export type Correction = {
  item_code: string | null;
  field: CorrectionField;
  read_value: string | null;
  committed_value: string | null;
  read_confidence: number | null;
  read_alt: string | null;
  detail: Record<string, unknown> | null;
};

/** The first read, as reopen keeps it before restoring the committed values. */
export type ReadOriginal = {rows: ExtractedRow[]; store_code: string | null; period_start: string | null; period_end: string | null; consultant: string | null};

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s : null;
};
const sameName = (a: string | null, b: string | null) => (a ?? '').replace(/\s+/g, ' ').trim().toLowerCase() === (b ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The read a page started from: its kept first read, else the read itself. */
export function baselineOf(page: (Partial<ExtractedPage> & {read_original?: ReadOriginal | null}) | null | undefined): ReadOriginal | null {
  if (!page) return null;
  if (page.read_original && Array.isArray(page.read_original.rows)) return page.read_original;
  return Array.isArray(page.rows) ? {rows: page.rows, store_code: page.store_code ?? null, period_start: page.period_start ?? null, period_end: page.period_end ?? null, consultant: page.consultant ?? null} : null;
}

/** What to keep as `read_original` before a reopen overwrites the read: the existing one if any. */
export function readOriginalToKeep(page: (Partial<ExtractedPage> & {read_original?: ReadOriginal | null}) | null | undefined): ReadOriginal | null {
  return baselineOf(page);
}

/**
 * Every change between the reader's baseline and what was committed: counts per cell (a row the
 * reviewer added is one `added_row`), the store, the period ends, the BA, and each band whose price
 * the reviewer picked away from the printed one. Rows the reviewer added in an earlier pass (marked
 * `added` in the read) aren't reader output and never count as read values. Pure.
 */
export function correctionsFor(input: {
  baseline: ReadOriginal | null;
  committed: ReadonlyArray<{item_code: string} & Partial<Record<Cell, number | null>>>;
  header: {store_code: string | null; period_start: string | null; period_end: string | null; consultant: string | null};
  bands?: unknown;
}): Correction[] {
  const out: Correction[] = [];
  const base = input.baseline;
  const readRows: ExtractedRow[] = (base?.rows ?? []).filter((r) => r && typeof r.item_code === 'string' && !r.added);
  const used = new Set<number>();
  for (const c of input.committed) {
    const i = readRows.findIndex((r, k) => !used.has(k) && r.item_code === c.item_code);
    if (i < 0) {
      out.push({
        item_code: c.item_code,
        field: 'added_row',
        read_value: null,
        committed_value: JSON.stringify(Object.fromEntries(CELL_FIELDS.map((f) => [f, c[f] ?? null]))),
        read_confidence: null,
        read_alt: null,
        detail: null,
      });
      continue;
    }
    used.add(i);
    const r = readRows[i];
    for (const f of CELL_FIELDS) {
      const before = str(r[f]);
      const after = str(c[f]);
      if (before === after) continue;
      out.push({item_code: c.item_code, field: f, read_value: before, committed_value: after, read_confidence: typeof r.confidence === 'number' ? r.confidence : null, read_alt: str(r.alt), detail: null});
    }
  }
  if (base) {
    const h = input.header;
    // A header field counts only when the reader READ something else: pages 2 to 5 don't print the
    // store or BA, so filling a blank is not a misread. (A blank count cell filled in still counts:
    // that's a number the reader missed.)
    const head = (field: CorrectionField, before: string | null, after: string | null) => {
      if (before != null) out.push({item_code: null, field, read_value: before, committed_value: after, read_confidence: null, read_alt: null, detail: null});
    };
    const store = str(base.store_code);
    if (store !== str(h.store_code)) head('store_code', store, str(h.store_code));
    const p = isoPeriod([base.period_start], [base.period_end]);
    const readStart = p.start ?? str(base.period_start);
    const readEnd = p.end ?? str(base.period_end);
    if (readStart !== str(h.period_start)) head('period_start', readStart, str(h.period_start));
    if (readEnd !== str(h.period_end)) head('period_end', readEnd, str(h.period_end));
    if (!sameName(str(base.consultant), str(h.consultant))) head('consultant', str(base.consultant), str(h.consultant));
  }
  for (const b of cleanBands(input.bands)) {
    if (b.use_price == null || b.use_price === b.printed_price) continue;
    out.push({
      item_code: b.codes[0] ?? null,
      field: 'band_price',
      read_value: str(b.printed_price),
      committed_value: str(b.use_price),
      read_confidence: null,
      read_alt: null,
      detail: {group: b.group, written_price: b.written_price, kind: b.kind},
    });
  }
  return out;
}
