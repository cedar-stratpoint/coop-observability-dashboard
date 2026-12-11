// Handwritten rows a BA adds on a blank printed line (owner QA, Nov 30: "Caramel" written under
// Electric Pink pointed at the bottom of the page). The reader names the printed row each write-in
// sits under; this moves the write-in right after that row, so the review lists it where it's
// written and the scan pointer lands on its line. A write-in the reader couldn't place stays at the
// end with no position, and review draws no pointer for it. Pure; mutates the page it's given.

import type {PaperBand} from './band-prices';

type Row = {item_code: string; off_manifest?: boolean | null; written_after?: string | null};
type Page = {rows: Row[]; bands?: PaperBand[] | null};
export type PrintedRow = {code: string; key: string; name: string};

const norm = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '');

/** Index of the printed row a reader's "after" names (row key, ITEM#, or product name); -1 if none. */
export function anchorIndex(after: string | null | undefined, printed: PrintedRow[]): number {
  const k = norm(after);
  if (!k) return -1;
  let j = printed.findIndex((p) => norm(p.key) === k);
  if (j < 0) j = printed.findIndex((p) => norm(p.code) === k);
  if (j < 0) j = printed.findIndex((p) => norm(p.name) === k);
  if (j < 0) j = printed.findIndex((p) => k.startsWith(norm(p.code)) && norm(p.code).length >= 4);
  return j;
}

/**
 * Reorder `page.rows` (the printed rows first, in printed order, then the write-ins) so each placed
 * write-in follows its printed row; band `first_index` follows the move. A write-in's
 * `written_after` becomes its row's item code, or null when it couldn't be placed.
 */
export function placeWriteIns(page: Page, printed: PrintedRow[]): void {
  const n = printed.length;
  if (page.rows.length <= n) return;
  const base = page.rows.slice(0, n);
  const extras = page.rows.slice(n);
  const under = new Map<number, Row[]>();
  const loose: Row[] = [];
  for (const r of extras) {
    const j = r.off_manifest ? anchorIndex(r.written_after, printed) : -1;
    if (j < 0) {
      if (r.off_manifest) r.written_after = null;
      loose.push(r);
      continue;
    }
    r.written_after = printed[j].code;
    under.set(j, [...(under.get(j) ?? []), r]);
  }
  if (!under.size) {
    page.rows = [...base, ...loose];
    return;
  }
  const order: Row[] = [];
  const newIndex: number[] = [];
  base.forEach((r, j) => {
    newIndex[j] = order.length;
    order.push(r, ...(under.get(j) ?? []));
  });
  order.push(...loose);
  page.rows = order;
  for (const b of page.bands ?? []) if (b.first_index != null && b.first_index < n) b.first_index = newIndex[b.first_index];
}
