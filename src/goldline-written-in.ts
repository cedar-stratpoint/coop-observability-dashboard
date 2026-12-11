// Products a BA writes on a form that aren't in the catalog (owner QA, Nov 30). Until now such a
// row had no item code and the commit dropped it, counts and all. Now a commit keeps it (table
// written_in_counts, p13), the SKU Linking page lists it, and linking it to a product moves its
// counts into Inventory under that product. Also the "pulled out" mark (the BA wrote "for pull
// out"): the count stays in Inventory and its value, badged, and restock treats it as leaving.
// Pure; the reads and writes are in goldline-written-in-data.ts.

export const COUNTS = ['stockroom', 'drawer', 'selling_area', 'delivery', 'ending_on_hand'] as const;
export type CountKey = (typeof COUNTS)[number];
export type Counts = Record<CountKey, number | null>;

/** A written-in row as committed: what the BA wrote, its counts, and any price written beside it. */
export type WrittenInRow = Counts & {name: string; nameKey: string; writtenCode: string | null; unitPrice: number | null; pulledOut: boolean};

/** One entry per product per page: case, spacing and punctuation don't make a new product. */
export function writtenInKey(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);
}

const int = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};
const price = (v: unknown): number | null => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
};

/** A submitted review row with no item code but a name: a written-in product. Null otherwise. */
export function writtenInFrom(raw: unknown): WrittenInRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const code = typeof o.item_code === 'string' ? o.item_code.trim() : '';
  if (code) return null;
  const name = (typeof o.printed_name === 'string' ? o.printed_name : typeof o.name === 'string' ? o.name : '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!name) return null;
  const counts = Object.fromEntries(COUNTS.map((k) => [k, int(o[k])])) as Counts;
  return {
    name,
    nameKey: writtenInKey(name),
    writtenCode: typeof o.written_code === 'string' && o.written_code.trim() ? o.written_code.trim().slice(0, 40) : null,
    unitPrice: price(o.unit_price),
    pulledOut: o.pulled_out === true,
    ...counts,
  };
}

/** The written-in rows of a page, one per product (the last one typed wins). */
export function writtenInRows(raw: unknown[]): WrittenInRow[] {
  const byKey = new Map<string, WrittenInRow>();
  for (const r of Array.isArray(raw) ? raw : []) {
    const w = writtenInFrom(r);
    if (w && w.nameKey) byKey.set(w.nameKey, w);
  }
  return [...byKey.values()];
}

/** Whether a submitted row is marked pulled out (stored on the inventory row as extra.pulled_out). */
export const isPulledOut = (raw: unknown): boolean => Boolean(raw && typeof raw === 'object' && (raw as {pulled_out?: unknown}).pulled_out === true);

/** Read back from inventory.extra. */
export const pulledOutExtra = (extra: unknown): boolean => Boolean(extra && typeof extra === 'object' && Number((extra as {pulled_out?: unknown}).pulled_out) === 1);

/** Counts after linking a written-in entry onto a product's count for the same store and period.
 *  'new': none there yet. 'add': the two added cell by cell (a blank stays blank only if both are).
 *  'keep': the existing count unchanged (the entry is recorded as linked, nothing moves). Pure. */
export function linkedCounts(existing: Counts | null, entry: Counts, mode: 'new' | 'add' | 'keep'): Counts {
  if (mode === 'keep' && existing) return existing;
  if (mode === 'new' || !existing) return Object.fromEntries(COUNTS.map((k) => [k, entry[k]])) as Counts;
  return Object.fromEntries(COUNTS.map((k) => [k, existing[k] == null && entry[k] == null ? null : (existing[k] ?? 0) + (entry[k] ?? 0)])) as Counts;
}

/** A linked entry going back into a page's commit (the page was reopened and committed again):
 *  added as its product's row, or onto the row the page already has for it, per the link mode. */
export function reapplyLinks<R extends Counts & {item_code: string; extra?: Record<string, number | null> | null}>(
  rows: R[],
  linked: ReadonlyArray<Counts & {itemCode: string; mode: 'new' | 'add' | 'keep'; pulledOut: boolean}>,
  blank: (code: string) => R,
): R[] {
  const out = rows.map((r) => ({...r}));
  for (const l of linked) {
    const at = out.findIndex((r) => r.item_code === l.itemCode);
    if (at >= 0) {
      if (l.mode === 'keep') continue;
      out[at] = {...out[at], ...linkedCounts(out[at], l, 'add')};
    } else {
      out.push({...blank(l.itemCode), ...linkedCounts(null, l, 'new'), ...(l.pulledOut ? {extra: {pulled_out: 1}} : {})});
    }
  }
  return out;
}

/** The value a written-in entry adds to the page (counts × a written price), or 0 with no price. */
export const writtenInValue = (w: {ending_on_hand: number | null; unitPrice: number | null}): number => (w.unitPrice && w.ending_on_hand ? w.ending_on_hand * w.unitPrice : 0);
