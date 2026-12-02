import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {pageCoverage} from './goldline-inventory';
import type {PrevCount} from './goldline-history-check';

// Server-only reads for the Goldline Inventory page. Every query is filtered by the
// active company_id — the service-role key bypasses RLS, so that filter is the
// tenant fence. The page shows ONE store × form period at a time (≤ ~260 rows), so
// nothing here scans the whole inventory history; the pickers come from the
// inventory_snapshots view.

const db = nichidoDb;

export type InventorySource = {
  uploadId: string;
  filename: string;
  page: number | null;
  uploadedBy: string | null;
  createdAt: string;
};

export type CountSources = {
  latest: {period_start: string; period_end: string; consultant: string | null; last_committed_at: string | null} | null;
  sources: InventorySource[];
  missingPages: number[];
  pendingReview: number;
};

/**
 * What the Inventory board shows about a store's latest count: when, by whom, the
 * scans it was committed from (with their form pages) and pages not in yet — plus how
 * many scans are waiting for review. One store's latest count only (≤ a few hundred
 * rows), never the inventory history. `store` null = just the review count.
 */
export async function getCountSources(companyId: string, store: string | null, storeScope?: string[] | null): Promise<CountSources> {
  const empty: CountSources = {latest: null, sources: [], missingPages: [], pendingReview: 0};
  if (!nichidoConfigured()) return empty;
  if (store && storeScope && !storeScope.includes(store)) store = null;
  const supa = db();
  if (!store) {
    // pagination-ok: count-only head request, returns no rows.
    const pending = await supa.from('uploads').select('id', {count: 'exact', head: true}).eq('company_id', companyId).eq('status', 'needs_review');
    return {...empty, pendingReview: pending.count ?? 0};
  }
  // One round trip (count_sources): latest count + its scans + the review count.
  const {data, error} = await supa.rpc('count_sources', {p_company: companyId, p_store: store});
  if (error) throw new Error(`count_sources failed: ${error.message}`);
  const r = (data ?? {}) as {
    pending?: number;
    latest?: CountSources['latest'];
    sources?: Array<{id: string; filename: string; uploaded_by: string | null; created_at: string; page: number | null}>;
  };
  const sources: InventorySource[] = (r.sources ?? []).map((u) => ({uploadId: u.id, filename: u.filename, page: u.page ?? null, uploadedBy: u.uploaded_by, createdAt: u.created_at}));
  return {
    latest: r.latest ?? null,
    sources,
    missingPages: r.latest ? pageCoverage(sources.map((s) => s.page)).missing : [],
    pendingReview: Number(r.pending ?? 0),
  };
}

/** Where a committed scan landed (store + period), for the review page's
 *  "View in Inventory" link. Null when the upload hasn't been committed. */
export async function committedSnapshotFor(
  companyId: string,
  uploadId: string,
): Promise<{store_code: string; period_start: string; period_end: string; consultant: string | null} | null> {
  if (!nichidoConfigured()) return null;
  // pagination-ok: single row.
  const res = await db()
    .from('inventory')
    .select('store_code,period_start,period_end,consultant')
    .eq('company_id', companyId)
    .eq('source_upload_id', uploadId)
    .limit(1)
    .maybeSingle();
  return (res.data as {store_code: string; period_start: string; period_end: string; consultant: string | null} | null) ?? null;
}

/**
 * The same store's committed counts of these items that end before `before` (YYYY-MM-DD), for
 * the review's history check. One store and one page's codes (≤ ~70 items × its past periods).
 */
export async function previousCounts(companyId: string, store: string | null, before: string | null, codes: string[]): Promise<PrevCount[]> {
  if (!nichidoConfigured() || !store || !before || codes.length === 0) return [];
  const supa = db();
  return (await fetchAllRows('inventory', (from, to) =>
    supa
      .from('inventory') // pagination-ok: paged by fetchAllRows (.range below)
      .select('item_code,period_end,ending_on_hand')
      .eq('company_id', companyId)
      .eq('store_code', store)
      .lt('period_end', before)
      .in('item_code', codes)
      .order('id')
      .range(from, to),
  )) as unknown as PrevCount[];
}
