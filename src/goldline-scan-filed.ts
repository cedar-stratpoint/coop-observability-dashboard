// "Scan filed" (peak-end plan P1, Nov 30): the end of a scan is the moment a reviewer
// remembers, and it used to be one line of text after the last page. When the page just
// committed was the last one of its scan still to review, the commit returns this summary and
// the review shows an end card. Every figure is real (no "time saved" estimate, owner decision
// Nov 30). Pure: the data module (goldline-scan-filed-data.ts) gathers the rows.

import {pagesByStatus} from './goldline-upload-groups';
import {scanPosition} from './upload-batch';

/** Behind GOLDLINE_END_MOMENTS_COMPANIES (comma list of company ids; on for staging first). */
export function endMomentsEnabled(companyId: string, env: string | undefined = process.env.GOLDLINE_END_MOMENTS_COMPANIES): boolean {
  return (env ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(companyId);
}

export type ScanFiledSummary = {
  /** The scan's name as the reviewer knows it (the drop's typed name, else the file name). */
  name: string;
  /** Distinct scan pages (re-uploads of a page count once). */
  pages: number;
  /** Pages committed into Inventory. */
  committedPages: number;
  /** Pages set aside: blanks, sales sheets and the like. */
  setAside: number;
  /** Pages every copy of which failed to read (said plainly, never hidden). */
  unread: number;
  /** Inventory rows the committed pages hold now. */
  rows: number;
  /** Distinct stores those rows count. */
  stores: number;
  /** Values this reviewer changed from the first read, across the scan. */
  yourFixes: number;
  /** The month most of the rows count (YYYY-MM), for Reconcile. */
  month: string | null;
  /** The scan's root upload batch: the key for its one-tap pulse (P4). */
  dropId?: string;
  /** That month against the stores expected to send a form (P4); null when none are expected. */
  monthCount?: MonthCount | null;
};

/** "Month counted" (peak-end plan P4, owner rule Nov 30): a month is counted when every store
 *  that had a BA assigned during it has a committed form for it. Watsons sales cover ~300
 *  stores, but only BA stores send forms, so sales don't set the bar. */
export type MonthCount = {month: string; expected: number; counted: number; missing: string[]; complete: boolean};

/** Coverage of `month` from the BA stores expected and the stores with a committed form. */
export function monthCoverage(month: string, expected: string[], counted: Set<string>, nameOf: (code: string) => string | null = () => null): MonthCount | null {
  const want = [...new Set(expected.map((c) => c.trim()).filter(Boolean))].sort();
  if (!want.length) return null;
  const missing = want.filter((c) => !counted.has(c));
  return {
    month,
    expected: want.length,
    counted: want.length - missing.length,
    missing: missing.map((c) => nameOf(c) ?? `Store ${c}`),
    complete: missing.length === 0,
  };
}

/** The first and last day of a YYYY-MM month (ISO dates). */
export function monthBounds(month: string): {start: string; end: string} {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {start: `${month}-01`, end: `${month}-${String(last).padStart(2, '0')}`};
}

type PageRow = {id: string; filename: string; status: string};
type InvRow = {source_upload_id: string | null; store_code: string; period_start: string};

/** Statuses that mean a page still needs someone (or is still being read). */
const OPEN = new Set(['needs_review', 'processing', 'queued', 'queued_batch']);

/**
 * The scan's summary once nothing in it is left to review, else null. `pages` are every upload
 * of the scan (all copies), `inventory` the rows whose source is one of its committed pages,
 * `fixes` the review_corrections count for this reviewer on those pages.
 */
export function scanFiledFrom(input: {name: string; pages: PageRow[]; inventory: InvRow[]; fixes: number}): ScanFiledSummary | null {
  if (!input.pages.length) return null;
  // A page is still open when none of its copies is committed and any copy is waiting or
  // being read (a re-read of a failed page counts: the reviewer will want to see it).
  const copies = new Map<string, string[]>();
  for (const p of input.pages) {
    const pos = scanPosition(p.filename);
    const key = pos ? `${pos.source}|p${pos.index}` : `f|${p.filename}`;
    copies.set(key, [...(copies.get(key) ?? []), p.status]);
  }
  for (const statuses of copies.values()) {
    if (!statuses.includes('committed') && statuses.some((s) => OPEN.has(s))) return null;
  }
  const by = pagesByStatus(input.pages);
  const committedPages = by.committed ?? 0;
  if (!committedPages) return null; // nothing was filed (all set aside or failed): no celebration
  const months = new Map<string, number>();
  for (const r of input.inventory) {
    const m = (r.period_start ?? '').slice(0, 7);
    if (m) months.set(m, (months.get(m) ?? 0) + 1);
  }
  const month = [...months.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
  return {
    name: input.name,
    pages: Object.values(by).reduce((n, c) => n + c, 0),
    committedPages,
    setAside: by.rejected ?? 0,
    unread: by.failed ?? 0,
    rows: input.inventory.length,
    stores: new Set(input.inventory.map((r) => r.store_code.trim()).filter(Boolean)).size,
    yourFixes: input.fixes,
    month,
  };
}
