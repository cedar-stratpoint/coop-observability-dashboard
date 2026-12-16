// What happens when a sales file finishes uploading (Dec 16): which queued file goes next, the row the Files
// list shows straight away (before the server's list arrives), and the figures for the "sales are in" card.
// PURE (no React/DB) so it unit-tests.

import type {WatsonsResult} from './upload-transport';

type Queued = {state: string; kind: string};

/**
 * The queued files to start now, up to `limit` running at once. Watsons months go one at a time: each one reads
 * the chain's SKU list, widens its first/last month and writes it back, so two at once can undo each other.
 */
export function nextToRun<T extends Queued>(items: readonly T[], limit: number): T[] {
  const running = items.filter((i) => i.state === 'running');
  let room = Math.max(0, limit - running.length);
  let monthBusy = running.some((i) => i.kind === 'xlsx');
  const out: T[] = [];
  for (const i of items) {
    if (room <= 0) break;
    if (i.state !== 'queued' || (i.kind === 'xlsx' && monthBusy)) continue;
    if (i.kind === 'xlsx') monthBusy = true;
    out.push(i);
    room--;
  }
  return out;
}

export type LandedItem = {
  kind: string;
  state: string;
  name: string;
  uploadId?: string;
  finishedAt?: number;
  retrying?: boolean;
  rowsCommitted?: number;
  watsons?: WatsonsResult;
};

/** A finished sales file as the Files list shows it. */
export type LandedRow = {
  id: string;
  company_id: string;
  kind: 'pos_csv' | 'pos_xlsx';
  filename: string;
  status: 'committed';
  page_count: null;
  reject_reason: null;
  uploaded_by: null;
  created_at: string;
  storage_path: null;
};

const saved = (i: LandedItem) => i.state === 'done' && i.kind !== 'pdf';

/** Saved sales files the server's list doesn't have yet, newest first. `known`: ids it has shown at any time, so a
 *  file deleted later never comes back as a ghost. */
export function landedRows(items: readonly LandedItem[], known: ReadonlySet<string>, company: string): LandedRow[] {
  return items
    .filter((i) => saved(i) && i.uploadId && !known.has(i.uploadId))
    .map((i): LandedRow => ({
      id: i.uploadId!,
      company_id: company,
      kind: i.kind === 'csv' ? 'pos_csv' : 'pos_xlsx',
      filename: i.name,
      status: 'committed',
      page_count: null,
      reject_reason: null,
      uploaded_by: null,
      created_at: new Date(i.finishedAt ?? 0).toISOString(),
      storage_path: null,
    }))
    .reverse();
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const list = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/** "October 2026" from 2026-10-01. */
export function monthYear(start: string): string {
  const [y, m] = start.split('-');
  return `${MONTHS[Number(m) - 1] ?? m} ${y}`;
}

export type SalesFiled = {
  title: string;
  units: number | null; // null when only sales exports (no unit count comes back)
  rows: number;
  months: Array<{start: string; label: string; file: string; units: number; stores: number}>;
  files: number;
  storesAdded: number;
  skusNew: number;
  linkedNow: number;
  /** Share of units on SKUs tied to a product, 0 to 100, rounded down so 99.9% never reads as all. */
  linkedPct: number | null;
};

/** The finished upload's own figures, or null while a sales file is still going, or when the drop holds scans. */
export function salesFiled(items: readonly LandedItem[]): SalesFiled | null {
  const live = items.filter((i) => i.state !== 'cancelled');
  if (live.some((i) => i.kind === 'pdf' || i.retrying || (i.state !== 'done' && i.state !== 'failed'))) return null;
  const done = live.filter(saved);
  if (!done.length) return null;
  const w = done.flatMap((i) => (i.watsons ? [{r: i.watsons, file: i.name}] : [])).sort((a, b) => a.r.month.start.localeCompare(b.r.month.start));
  // The same month twice (a corrected file) is one month: the later file replaced the earlier one.
  const byMonth = new Map(w.map((x) => [x.r.month.start, x]));
  const months = [...byMonth.values()];
  const sum = (f: (r: WatsonsResult) => number) => w.reduce((a, x) => a + f(x.r), 0);
  const units = months.reduce((a, x) => a + x.r.units, 0);
  const linked = months.reduce((a, x) => a + x.r.linkedUnits, 0);
  const years = new Set(months.map((x) => x.r.month.start.slice(0, 4)));
  const names = months.map((x) => (years.size > 1 ? monthYear(x.r.month.start) : monthYear(x.r.month.start).split(' ')[0]));
  const exports_ = done.filter((i) => !i.watsons).length;
  const what = months.length > 3 ? `${months.length} months of` : list(names);
  return {
    title: months.length ? `${what} sales are in` : exports_ === 1 ? 'Your sales export is in' : `${exports_} sales exports are in`,
    units: months.length ? units : null,
    rows: months.reduce((a, x) => a + x.r.salesRows, 0) + done.filter((i) => !i.watsons).reduce((a, i) => a + (i.rowsCommitted ?? 0), 0),
    months: months.map((x) => ({start: x.r.month.start, label: monthYear(x.r.month.start), file: x.file, units: x.r.units, stores: x.r.stores})),
    files: done.length,
    storesAdded: sum((r) => r.storesAdded),
    skusNew: sum((r) => r.skusNew),
    linkedNow: sum((r) => r.linkedNow.length),
    linkedPct: units > 0 ? Math.floor((linked / units) * 100) : null,
  };
}
