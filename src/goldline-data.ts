import {dropOf, familyOf, type BatchLink} from './upload-drops';
import {storableDate} from './period-date';
import {cleanBands, flaggedRowIndexes, type PaperBand} from './band-prices';
import 'server-only';
import {unstable_cache} from 'next/cache';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import type {PosSaleRow} from './goldline-csv';
import type {ExtractedPage} from './goldline-extract-run';
import type {FormVersion} from './goldline-extract';
import {applyStoreRegistry, assignBlankFormRuns, dominantYear, inheritFormStores, isRealForm, reconcileYears, segmentBundle, snapStoreWithName, type ClassifiedPage, type StoreRef} from './goldline-segment';
import {consultantOf, toClassifiedPage, UPLOAD_CLS_COLS, type UploadClsRow} from './goldline-triage-data';
import {formConsultants} from './goldline-ba-reconcile';
import {knownStores} from './goldline-store-registry';
import {uploadSource, distinctPages, pagesByStatus, pageNeed, storesFromForm} from './goldline-upload-groups';
import {scanPosition, splitName} from './upload-batch';
import {getGlCatalog, getGlStores, glTags} from './goldline-ref-data';

// Server-only writes/reads for the Goldline tables, in Goldline's own Nichido
// project (src/nichido-client.ts): service-role key, never exposed to the browser.
// Every row is stamped with company_id; callers pass the ACTIVE company from the
// scoping layer (src/active-context.ts) so one tenant can never write another's data.

export const GOLDLINE_BUCKET = 'goldline-uploads';

/** False when the Nichido env is absent — callers should refuse writes, not no-op silently. */
export function goldlineConfigured(): boolean {
  return nichidoConfigured();
}

const db = nichidoDb;

/**
 * Reduce an uploaded file name to a single safe Storage path segment: basename
 * only (drop any directory parts), `..` collapsed, and anything outside
 * [A-Za-z0-9._-] (including control chars and separators) replaced with `_`.
 * Defense-in-depth so a crafted `file.name` can never climb out of the
 * `${companyId}/` prefix or break the `company_id/rest` split of storage_path.
 */
export function safeObjectName(filename: string): string {
  const base = (filename || '').split(/[/\\]/).pop() ?? '';
  const cleaned = base
    .replace(/\.{2,}/g, '.') // collapse .. so no path traversal survives
    .replace(/[^A-Za-z0-9._-]/g, '_') // control chars, spaces, separators → _
    .replace(/^\.+/, ''); // no leading dots (hidden / relative)
  return cleaned.slice(0, 180) || 'upload';
}

export type UploadKind = 'pos_csv' | 'pos_xlsx' | 'inventory_pdf';

const SALES_CHUNK = 2000;
// 'queued' is the server-driven path's pre-read state: the page is split + stored, waiting for
// the pump to read it. The pump claims it (→ 'processing') before calling the reader, so a
// 'queued' row is never mid-read (and the stale-processing reaper only ever sees 'processing').
// 'queued_batch' (L7 batch mode, flag-gated) is set after classify+locate run but the expensive
// anchored read was submitted to the Anthropic Message Batches API instead of read inline; the
// batch poller (goldline-batch-read.ts) later ingests the result and advances it to needs_review /
// rejected / failed. Like 'queued', it is NOT mid-read, so the stale-'processing' reaper ignores it;
// the poller owns its lifecycle.
export type UploadStatus = 'queued' | 'queued_batch' | 'processing' | 'needs_review' | 'committed' | 'failed' | 'rejected';
export type Period = {start: string; end: string}; // ISO dates

export type UploadRow = {
  id: string;
  company_id: string;
  kind: UploadKind;
  filename: string;
  status: UploadStatus;
  page_count: number | null;
  reject_reason: string | null;
  uploaded_by: string | null;
  created_at: string;
  storage_path: string | null;
  batch_id?: string | null; // set when uploaded as part of a store's form (multi-file upload)
  drop_id?: string | null; // the upload batch_id was split from (one Uploads tile per upload); listUploads fills it
  batch_name?: string | null; // optional name the user gave this upload at drop time (else filename)
  form_version?: string | null; // detected inventory-form layout (legacy/v1/v2), when classified
  page_kind?: string | null; // inventory | sales | blank | unknown, once classified
  orientation?: number | null; // 180 when the classifier found the page upside down (the stored file is never turned)
  needs?: 'store' | 'date' | null; // what a page to review lacks before Commit all can file it (listUploads fills it)
};

/**
 * Store the raw file, then open an uploads row. Returns the row id and whether an
 * existing row was reused.
 *
 * Idempotent within a batch: the uploader splits a scan into per-page files named
 * "(page N of M)", and a retry re-POSTs the identical file. When a page's first request
 * times out at the edge the server often still finishes and inserts the row, so the
 * naive insert produced a *second* row on retry (the 98-page scan that became 109 rows).
 * So when this upload belongs to a batch, reuse any existing non-failed row with the same
 * (company, batch, filename) instead of inserting again — and short-circuit before the
 * storage write so a reused page leaves no orphan object. A *failed* first attempt is
 * excluded, so a genuine retry-after-failure still creates the authoritative row.
 */
export async function createUpload(input: {
  companyId: string;
  kind: UploadKind;
  filename: string;
  bytes: ArrayBuffer;
  contentType: string;
  uploadedBy: string | null;
  batchId?: string | null;
  /** Optional name the user typed for this group upload; stored on the row so source-grouped
   *  views can show it instead of the filename. Null when the user named nothing. */
  batchName?: string | null;
  /** The row's starting status. Default 'processing' (the client path reads synchronously);
   *  the server-driven ingest passes 'queued' so the pump reads it later. */
  status?: UploadStatus;
}): Promise<{id: string; reused: boolean}> {
  const supa = db();
  if (input.batchId) {
    const existing = await supa
      .from('uploads')
      .select('id')
      .eq('company_id', input.companyId)
      .eq('batch_id', input.batchId)
      .eq('filename', input.filename)
      .neq('status', 'failed')
      .order('created_at', {ascending: true})
      .limit(1)
      .maybeSingle();
    if (existing.error) throw new Error(`uploads dedup check failed: ${existing.error.message}`);
    if (existing.data) return {id: (existing.data as {id: string}).id, reused: true};
  }
  // Original name kept for display in the row; the storage KEY uses the sanitized
  // basename so a crafted filename can't escape the company prefix.
  const path = `${input.companyId}/${Date.now()}-${safeObjectName(input.filename)}`;
  const up = await supa.storage
    .from(GOLDLINE_BUCKET)
    .upload(path, input.bytes, {contentType: input.contentType, upsert: false});
  if (up.error) throw new Error(`storage upload failed: ${up.error.message}`);

  const ins = await supa
    .from('uploads')
    .insert({
      company_id: input.companyId,
      kind: input.kind,
      filename: input.filename,
      storage_path: path,
      status: input.status ?? ('processing' satisfies UploadStatus),
      uploaded_by: input.uploadedBy,
      batch_id: input.batchId ?? null,
      batch_name: input.batchName?.trim() || null,
    })
    .select('id')
    .single();
  if (ins.error) throw new Error(`uploads insert failed: ${ins.error.message}`);
  return {id: (ins.data as {id: string}).id, reused: false};
}

export async function setUploadStatus(
  id: string,
  status: UploadStatus,
  extra?: {rejectReason?: string; pageCount?: number; errorDetail?: string | null; anthropicBatchId?: string | null},
): Promise<void> {
  const supa = db();
  const patch: Record<string, unknown> = {status};
  if (extra?.rejectReason !== undefined) patch.reject_reason = extra.rejectReason;
  if (extra?.pageCount !== undefined) patch.page_count = extra.pageCount;
  // Scrubbed technical detail for diagnosis (never shown prominently in the UI).
  if (extra?.errorDetail !== undefined) patch.error_detail = extra.errorDetail?.slice(0, 500) ?? null;
  // L7 batch mode: the Anthropic Message Batch id this page's anchored read was submitted in, so
  // the poller can find and ingest it. Cleared (null) once the page leaves 'queued_batch'.
  if (extra?.anthropicBatchId !== undefined) patch.anthropic_batch_id = extra.anthropicBatchId;
  const res = await supa.from('uploads').update(patch).eq('id', id);
  if (res.error) throw new Error(`uploads update failed: ${res.error.message}`);
}

/**
 * L7 batch mode: the pages waiting on a Message Batch to return. One row per 'queued_batch' upload
 * with the batch id and the (version, page) the poller needs to rebuild the template and map the
 * result. Oldest first, bounded, so one poll cycle ingests a steady slice. `submittedAt` =
 * claimed_at (when the batch was submitted) for the stale-batch fallback.
 */
export type QueuedBatchUpload = {
  uploadId: string;
  companyId: string;
  filename: string;
  anthropicBatchId: string;
  version: FormVersion | null;
  page: number | null;
  submittedAt: string | null;
};
export async function listQueuedBatchUploads(limit = 200): Promise<QueuedBatchUpload[]> {
  if (!goldlineConfigured()) return [];
  const res = await db()
    .from('uploads')
    .select('id, company_id, filename, anthropic_batch_id, form_version, page_no, claimed_at')
    .eq('status', 'queued_batch')
    .eq('kind', 'inventory_pdf')
    .not('anthropic_batch_id', 'is', null)
    .order('claimed_at', {ascending: true, nullsFirst: true})
    .limit(limit);
  if (res.error) {
    console.error('listQueuedBatchUploads', res.error.message);
    return [];
  }
  return (res.data ?? []).map((r) => {
    const row = r as {id: string; company_id: string; filename: string; anthropic_batch_id: string; form_version: string | null; page_no: number | null; claimed_at: string | null};
    return {
      uploadId: row.id,
      companyId: row.company_id,
      filename: row.filename,
      anthropicBatchId: row.anthropic_batch_id,
      version: (row.form_version as FormVersion | null) ?? null,
      page: row.page_no,
      submittedAt: row.claimed_at,
    };
  });
}

// A read cannot outlive the read-page route's maxDuration (600s), so an inventory page still
// 'processing' well past that is an orphan: its function was hard-killed (a deploy mid-read,
// or a platform timeout) before it could mark itself, and a dead function never will. 15 min
// is comfortably past the 600s (10m) window, so this backstop never catches a live read.
const STALE_READ_MIN = 15;

/**
 * Flip orphaned reads (stuck 'processing' past STALE_READ_MIN) to 'failed' with a re-read
 * reason, so a page is never frozen and the reviewer can retry it. Scoped to one batch or one
 * scan, so it is a cheap bounded write run when that page is opened (no background job needed).
 * Returns how many it reset. Best-effort: a failure here never blocks the page load.
 */
export async function reconcileStaleReads(companyId: string, scope: {batchId: string} | {source: string}): Promise<number> {
  if (!goldlineConfigured()) return 0;
  const cutoff = new Date(Date.now() - STALE_READ_MIN * 60_000).toISOString();
  let q = db()
    .from('uploads')
    .update({
      status: 'failed' satisfies UploadStatus,
      reject_reason: 'The read stalled and did not finish. Re-read this page to try again.',
      error_detail: 'auto-reset: stuck in processing past the read window',
    })
    .eq('company_id', companyId)
    .eq('kind', 'inventory_pdf')
    .eq('status', 'processing')
    // The staleness clock starts when the READ started: claimed_at for a server-driven (pumped)
    // page, else created_at for a client-driven one. A page enqueued long ago but only just
    // claimed is not stale; a 'queued' page (never 'processing') is never matched here, so a
    // page waiting in the pump queue is left alone instead of being failed.
    .or(`claimed_at.lt.${cutoff},and(claimed_at.is.null,created_at.lt.${cutoff})`);
  if ('batchId' in scope) {
    q = q.eq('batch_id', scope.batchId);
  } else {
    // LIKE metacharacters in the scan name are escaped so the prefix matches literally.
    q = q.like('filename', `${scope.source.replace(/[\\%_]/g, (c) => `\\${c}`)} (page%`);
  }
  const res = await q.select('id');
  if (res.error) {
    console.error('reconcileStaleReads', res.error.message);
    return 0;
  }
  return res.data?.length ?? 0;
}

/**
 * Phase 0 — persist a page's classifier output on its upload row (additive columns),
 * plus the semantic `page_key` used for duplicate / re-upload detection. Best-effort:
 * callers should not fail the upload if this write errors (classification is metadata,
 * not the extracted counts).
 */
/**
 * Stamp a confirmed store onto a form's pages — the guided "which store?" step for a
 * form the OCR couldn't read. Merges the store into each page's classification JSONB
 * (store_code + store_snap {code, status:'confirmed'}, keeping everything else) so the
 * forms view regroups it under the real store and it leaves "needs a store". Does not
 * touch committed inventory. Returns the distinct batch ids the pages belong to, so the
 * caller can make those batches commit-ready under the store.
 */
export async function setUploadsStore(companyId: string, uploadIds: string[], storeCode: string, storeName: string | null): Promise<string[]> {
  const ids = uploadIds.filter((x) => typeof x === 'string').slice(0, 50);
  if (!ids.length) return [];
  const supa = db();
  // Paginated so the read is never silently capped at PostgREST's db.max_rows (1000);
  // stable .order('id') keeps pages from overlapping or skipping.
  const rows = (await fetchAllRows('uploads', (from, to) =>
    supa.from('uploads').select('id,batch_id,classification').eq('company_id', companyId).in('id', ids).order('id').range(from, to),
  )) as Array<{id: string; batch_id: string | null; classification: Record<string, unknown> | null}>;
  const batches = new Set<string>();
  for (const row of rows) {
    if (row.batch_id) batches.add(row.batch_id);
    const c = {...(row.classification ?? {})};
    c.store_code = storeCode;
    if (storeName) c.store_name = storeName;
    c.store_snap = {code: storeCode, status: 'confirmed'};
    const up = await supa.from('uploads').update({classification: c}).eq('company_id', companyId).eq('id', row.id);
    if (up.error) throw new Error(`uploads store update failed: ${up.error.message}`);
  }
  return [...batches];
}

/** Stamp a BA (consultant) onto the given pages' classification, so a scan's forms regroup
 *  under the chosen person. Mirrors setUploadsStore: paginated read, writes the name plus a
 *  confirmed `ba_snap` marker. BA doesn't drive batch splitting, so no re-split is needed. */
export async function setUploadsBa(companyId: string, uploadIds: string[], baName: string): Promise<void> {
  const ids = uploadIds.filter((x) => typeof x === 'string').slice(0, 50);
  if (!ids.length) return;
  const name = baName.trim();
  if (!name) return;
  const supa = db();
  const rows = (await fetchAllRows('uploads', (from, to) =>
    supa.from('uploads').select('id,classification').eq('company_id', companyId).in('id', ids).order('id').range(from, to),
  )) as Array<{id: string; classification: Record<string, unknown> | null}>;
  for (const row of rows) {
    const c = {...(row.classification ?? {})};
    c.consultant = name;
    c.ba_snap = {name, status: 'confirmed'};
    const up = await supa.from('uploads').update({classification: c}).eq('company_id', companyId).eq('id', row.id);
    if (up.error) throw new Error(`uploads BA update failed: ${up.error.message}`);
  }
}

export async function saveClassification(input: {
  uploadId: string;
  pageNo: number;
  pageKind: string;
  orientation: 0 | 180;
  formVersion: string;
  pageKey: string | null;
  classification: unknown;
}): Promise<void> {
  const supa = db();
  const res = await supa
    .from('uploads')
    .update({
      page_no: input.pageNo,
      page_kind: input.pageKind,
      orientation: input.orientation,
      form_version: input.formVersion,
      page_key: input.pageKey,
      classification: input.classification,
      classified_at: new Date().toISOString(),
    })
    .eq('id', input.uploadId);
  if (res.error) throw new Error(`uploads classification update failed: ${res.error.message}`);
}

/**
 * Phase 0 — prior uploads for this company sharing the same semantic `page_key`
 * (a duplicate within the bundle or a re-upload of a page seen before). Newest first,
 * excluding the current upload. The caller FLAGS these; it never auto-drops.
 */
export async function findDuplicatePageKey(
  companyId: string,
  pageKey: string,
  excludeUploadId: string,
): Promise<Array<{id: string; status: string; created_at: string}>> {
  if (!pageKey) return [];
  const supa = db();
  const res = await supa
    .from('uploads')
    .select('id,status,created_at')
    .eq('company_id', companyId)
    .eq('page_key', pageKey)
    .neq('id', excludeUploadId)
    .order('created_at', {ascending: false})
    .limit(10);
  if (res.error) throw new Error(`uploads duplicate check failed: ${res.error.message}`);
  return (res.data ?? []) as Array<{id: string; status: string; created_at: string}>;
}

/** What deleting an upload will take with it — shown in the confirmation before the
 *  user commits to it. `inventoryRows` are the inventory counts this scan is still
 *  the source of (a later scan that overwrote a count owns it instead). */
export type DeleteImpact = {
  inventoryRows: number;
  salesRows: number;
  snapshots: Array<{store_code: string; store_name: string | null; period_start: string; period_end: string}>;
};

/** Every store an upload touches: the stores of the counts / sales rows it is the
 *  source of, plus the store read off a scan that isn't committed yet. Used to keep a
 *  store-scoped role inside its stores when deleting. */
export async function uploadStores(companyId: string, id: string): Promise<string[]> {
  if (!goldlineConfigured()) return [];
  const supa = db();
  // Paged: a sales export can hold far more than PostgREST's 1000-row cap. Only
  // called for store-scoped roles, so the full read is rare.
  const page = (table: 'inventory' | 'sales') =>
    fetchAllRows(table, (from, to) =>
      supa.from(table).select('store_code').eq('company_id', companyId).eq('source_upload_id', id).order('id').range(from, to),
    ) as unknown as Promise<Array<{store_code: string}>>;
  const [inv, sales, ext] = await Promise.all([page('inventory'), page('sales'), getExtraction(companyId, id)]);
  const codes = new Set<string>();
  for (const r of [...inv, ...sales]) if (r.store_code) codes.add(r.store_code);
  const header = ext?.data?.store_code?.trim();
  if (header) codes.add(header);
  return [...codes];
}

export async function deleteImpact(companyId: string, id: string): Promise<DeleteImpact | null> {
  if (!goldlineConfigured()) return null;
  const supa = db();
  const upload = await getUpload(companyId, id);
  if (!upload) return null;
  const [inv, sales] = await Promise.all([
    // pagination-ok: count-only head request, returns no rows.
    supa.from('inventory').select('id', {count: 'exact', head: true}).eq('company_id', companyId).eq('source_upload_id', id),
    // pagination-ok: count-only head request, returns no rows.
    supa.from('sales').select('id', {count: 'exact', head: true}).eq('company_id', companyId).eq('source_upload_id', id),
  ]);
  // Fail loud: an unknown impact must never be shown as "nothing changes".
  if (inv.error) throw new Error(`inventory count failed: ${inv.error.message}`);
  if (sales.error) throw new Error(`sales count failed: ${sales.error.message}`);
  let snapshots: DeleteImpact['snapshots'] = [];
  if ((inv.count ?? 0) > 0) {
    // pagination-ok: a scan feeds one store/period; limit guards the odd re-commit.
    const one = await supa
      .from('inventory')
      .select('store_code,period_start,period_end')
      .eq('company_id', companyId)
      .eq('source_upload_id', id)
      .limit(50);
    const seen = new Set<string>();
    const distinct = ((one.data ?? []) as Array<{store_code: string; period_start: string; period_end: string}>).filter((s) => {
      const k = `${s.store_code}|${s.period_start}|${s.period_end}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    // pagination-ok: names for the handful of stores above.
    const names = await supa
      .from('stores')
      .select('store_code,name')
      .eq('company_id', companyId)
      .in('store_code', [...new Set(distinct.map((s) => s.store_code))]);
    const nameOf = new Map(((names.data ?? []) as Array<{store_code: string; name: string}>).map((n) => [n.store_code, n.name]));
    snapshots = distinct.map((s) => ({...s, store_name: nameOf.get(s.store_code) ?? null}));
  }
  return {inventoryRows: inv.count ?? 0, salesRows: sales.count ?? 0, snapshots};
}

/** Delete an upload, scoped to a company: the stored file, its staged extraction,
 *  the inventory counts / sales rows it is still the source of, then the row itself.
 *  Removing the committed data too keeps Inventory and Overview from showing numbers
 *  whose source scan no longer exists. */
export async function deleteUpload(companyId: string, id: string): Promise<boolean> {
  if (!goldlineConfigured()) return false;
  const supa = db();
  const upload = await getUpload(companyId, id); // company-scoped ownership check
  if (!upload) return false;
  // Committed data first (fail loud: we must not drop the upload but keep its data).
  const inv = await supa.from('inventory').delete().eq('company_id', companyId).eq('source_upload_id', id);
  if (inv.error) throw new Error(`inventory delete failed: ${inv.error.message}`);
  const sales = await supa.from('sales').delete().eq('company_id', companyId).eq('source_upload_id', id);
  if (sales.error) throw new Error(`sales delete failed: ${sales.error.message}`);
  const ext = await supa.from('extractions').delete().eq('company_id', companyId).eq('upload_id', id);
  if (ext.error) throw new Error(`extractions delete failed: ${ext.error.message}`);
  // The stored file is best-effort (an orphaned object is harmless and private);
  // the row goes last so a failure above leaves a visible, retryable upload.
  if (upload.storage_path) {
    const rm = await supa.storage.from(GOLDLINE_BUCKET).remove([upload.storage_path]);
    if (rm.error) console.error('deleteUpload: storage remove failed', rm.error.message);
  }
  const res = await supa.from('uploads').delete().eq('company_id', companyId).eq('id', id);
  if (res.error) throw new Error(`uploads delete failed: ${res.error.message}`);
  return true;
}

export type ScanGroupSummary = {files: number; pages: number; committed: number; needsReview: number; issues: number; stores: string[]; bas: string[]};

/** What deleting a whole scan drop will take with it — shown in the confirmation before
 *  the user commits to it. A scan = every upload whose filename shares this source. */
export async function scanGroupSummary(companyId: string, source: string): Promise<ScanGroupSummary> {
  if (!goldlineConfigured()) return {files: 0, pages: 0, committed: 0, needsReview: 0, issues: 0, stores: [], bas: []};
  const rows = (await fetchAllRows('uploads', (from, to) =>
    db().from('uploads').select('id,filename,status,classification').eq('company_id', companyId).order('created_at', {ascending: false}).range(from, to),
  )) as unknown as Array<{id: string; filename: string; status: string; classification: Record<string, unknown> | null}>;
  const scoped = rows.filter((r) => uploadSource(r.filename) === source);
  const stores = new Set<string>();
  const bas = new Set<string>();
  // Counts are per page, not per row: a page re-fed after a failed read counts once, at its
  // best outcome, so retries don't inflate "issues" (or any other count).
  const byStatus = pagesByStatus(scoped);
  const committed = byStatus.committed ?? 0;
  const needsReview = byStatus.needs_review ?? 0;
  const issues = (byStatus.failed ?? 0) + (byStatus.rejected ?? 0);
  for (const r of scoped) {
    const c = (r.classification ?? {}) as Record<string, unknown>;
    const snap = (c.store_snap ?? {}) as Record<string, unknown>;
    const store = (typeof snap.code === 'string' ? snap.code : typeof c.store_code === 'string' ? c.store_code : null) || null;
    if (store) stores.add(store);
    if (typeof c.consultant === 'string' && c.consultant.trim()) bas.add(c.consultant.trim());
  }
  return {files: scoped.length, pages: distinctPages(scoped.map((r) => r.filename)), committed, needsReview, issues, stores: [...stores].sort(), bas: [...bas].sort()};
}

/** Delete a whole scan drop: every upload whose filename shares this source, with its
 *  committed counts, sales, extractions and stored files. Chunked so a 100-page drop
 *  deletes in a few bulk statements. Returns how many uploads were removed. */
export async function deleteScanGroup(companyId: string, source: string): Promise<number> {
  if (!goldlineConfigured()) return 0;
  const supa = db();
  const rows = (await fetchAllRows('uploads', (from, to) =>
    supa.from('uploads').select('id,filename,storage_path').eq('company_id', companyId).order('created_at', {ascending: false}).range(from, to),
  )) as unknown as Array<{id: string; filename: string; storage_path: string | null}>;
  const scoped = rows.filter((r) => uploadSource(r.filename) === source);
  if (!scoped.length) return 0;
  const pathById = new Map(scoped.map((r) => [r.id, r.storage_path]));
  for (let i = 0; i < scoped.length; i += 100) {
    const ids = scoped.slice(i, i + 100).map((r) => r.id);
    // Committed data first (fail loud), then extractions, then stored files, then rows.
    const inv = await supa.from('inventory').delete().eq('company_id', companyId).in('source_upload_id', ids);
    if (inv.error) throw new Error(`inventory delete failed: ${inv.error.message}`);
    const sales = await supa.from('sales').delete().eq('company_id', companyId).in('source_upload_id', ids);
    if (sales.error) throw new Error(`sales delete failed: ${sales.error.message}`);
    const ext = await supa.from('extractions').delete().eq('company_id', companyId).in('upload_id', ids);
    if (ext.error) throw new Error(`extractions delete failed: ${ext.error.message}`);
    const paths = ids.map((id) => pathById.get(id)).filter((p): p is string => typeof p === 'string');
    if (paths.length) {
      const rm = await supa.storage.from(GOLDLINE_BUCKET).remove(paths);
      if (rm.error) console.error('deleteScanGroup: storage remove failed', rm.error.message);
    }
    const del = await supa.from('uploads').delete().eq('company_id', companyId).in('id', ids);
    if (del.error) throw new Error(`uploads delete failed: ${del.error.message}`);
  }
  return scoped.length;
}

/** Delete ONE upload batch (a single drop), not the whole scan source. Used by a duplicate
 *  tile so removing a re-upload leaves the original drop (and any other re-uploads) intact.
 *  Same irreversible cascade as deleteScanGroup: committed data first (fail loud), then
 *  extractions, then stored files, then the rows. Company-scoped. */
export async function deleteBatch(companyId: string, batchId: string): Promise<number> {
  if (!goldlineConfigured() || !batchId) return 0;
  const supa = db();
  // The whole upload: the batch and every group store sorting split off it.
  const family = await batchFamily(companyId, batchId);
  const rows = (await fetchAllRows('uploads', (from, to) =>
    supa.from('uploads').select('id,batch_id,storage_path').eq('company_id', companyId).in('batch_id', family).order('created_at', {ascending: false}).range(from, to),
  )) as unknown as Array<{id: string; batch_id: string | null; storage_path: string | null}>;
  if (!rows.length) return 0;
  const pathById = new Map(rows.map((r) => [r.id, r.storage_path]));
  for (let i = 0; i < rows.length; i += 100) {
    const ids = rows.slice(i, i + 100).map((r) => r.id);
    const inv = await supa.from('inventory').delete().eq('company_id', companyId).in('source_upload_id', ids);
    if (inv.error) throw new Error(`inventory delete failed: ${inv.error.message}`);
    const sales = await supa.from('sales').delete().eq('company_id', companyId).in('source_upload_id', ids);
    if (sales.error) throw new Error(`sales delete failed: ${sales.error.message}`);
    const ext = await supa.from('extractions').delete().eq('company_id', companyId).in('upload_id', ids);
    if (ext.error) throw new Error(`extractions delete failed: ${ext.error.message}`);
    const paths = ids.map((id) => pathById.get(id)).filter((p): p is string => typeof p === 'string');
    if (paths.length) {
      const rm = await supa.storage.from(GOLDLINE_BUCKET).remove(paths);
      if (rm.error) console.error('deleteBatch: storage remove failed', rm.error.message);
    }
    const del = await supa.from('uploads').delete().eq('company_id', companyId).in('id', ids);
    if (del.error) throw new Error(`uploads delete failed: ${del.error.message}`);
  }
  return rows.length;
}

/** What deleting ONE batch (a single drop) will take with it — shown in the duplicate tile's
 *  delete confirmation, scoped to the batch instead of the whole scan source. */
export async function scanBatchSummary(companyId: string, batchId: string): Promise<ScanGroupSummary> {
  if (!goldlineConfigured() || !batchId) return {files: 0, pages: 0, committed: 0, needsReview: 0, issues: 0, stores: [], bas: []};
  const family = await batchFamily(companyId, batchId);
  const scoped = (await fetchAllRows('uploads', (from, to) =>
    db().from('uploads').select('id,filename,status,classification').eq('company_id', companyId).in('batch_id', family).order('created_at', {ascending: false}).range(from, to),
  )) as unknown as Array<{id: string; filename: string; status: string; classification: Record<string, unknown> | null}>;
  const stores = new Set<string>();
  const bas = new Set<string>();
  const byStatus = pagesByStatus(scoped);
  const committed = byStatus.committed ?? 0;
  const needsReview = byStatus.needs_review ?? 0;
  const issues = (byStatus.failed ?? 0) + (byStatus.rejected ?? 0);
  for (const r of scoped) {
    const c = (r.classification ?? {}) as Record<string, unknown>;
    const snap = (c.store_snap ?? {}) as Record<string, unknown>;
    const store = (typeof snap.code === 'string' ? snap.code : typeof c.store_code === 'string' ? c.store_code : null) || null;
    if (store) stores.add(store);
    if (typeof c.consultant === 'string' && c.consultant.trim()) bas.add(c.consultant.trim());
  }
  return {files: scoped.length, pages: distinctPages(scoped.map((r) => r.filename)), committed, needsReview, issues, stores: [...stores].sort(), bas: [...bas].sort()};
}

/** Idempotent upsert of POS sale rows for one company + period (keyed on the natural key).
 *  Goes through the upsert_sales RPC, which encrypts the peso figures and units into
 *  sales.amounts_enc with the Vault key (supabase/nichido/s1_sales_encryption.sql,
 *  s3_sales_units_encryption.sql); none of the three reach the table in plain. */
export async function upsertSales(
  companyId: string,
  rows: PosSaleRow[],
  period: Period,
  uploadId: string,
): Promise<number> {
  if (!rows.length) return 0;
  const supa = db();
  const payload = rows.map((r) => ({
    store_code: r.storeCode,
    sku_code: r.skuCode,
    period_start: period.start,
    period_end: period.end,
    gross_retail: r.grossRetail,
    units: r.units,
    net_of_vat: r.netOfVat,
    source_upload_id: uploadId,
  }));
  // A Watsons month is ~40k rows: send it in chunks so no single request is huge.
  for (let i = 0; i < payload.length; i += SALES_CHUNK) {
    const res = await supa.rpc('upsert_sales', {p_company: companyId, p_rows: payload.slice(i, i + SALES_CHUNK)});
    if (res.error) throw new Error(`sales upsert failed: ${res.error.message}`);
  }
  return payload.length;
}

/** Stage one extracted page for review (extractions). Idempotent on (upload, page).
 *  The full page (header + rows) is stored in the `rows` jsonb so the review screen
 *  and commit have the store code + period, not just the counts. */
export async function saveExtraction(input: {
  companyId: string;
  uploadId: string;
  page: number;
  extracted: ExtractedPage;
  docConfidence: number;
}): Promise<void> {
  const supa = db();
  // A re-read replaces the read, but the total the reviewer typed from the paper still holds.
  const prior = await getExtraction(input.companyId, input.uploadId).catch(() => null);
  const formTotal = prior?.data?.form_total;
  const res = await supa.from('extractions').upsert(
    {
      company_id: input.companyId,
      upload_id: input.uploadId,
      page: input.page,
      rows: formTotal != null && input.extracted.form_total == null ? {...input.extracted, form_total: formTotal} : input.extracted,
      doc_confidence: input.docConfidence,
      status: 'pending_review',
    },
    {onConflict: 'upload_id,page'},
  );
  if (res.error) throw new Error(`extractions upsert failed: ${res.error.message}`);
}

/** Save a band's price pick on the page's read (bands[].use_price; null takes it back). Returns
 *  the page's bands as saved, or null when the band isn't on this page. */
export async function setExtractionBandPrice(companyId: string, uploadId: string, group: string, price: number | null): Promise<PaperBand[] | null> {
  return setExtractionBandPrices(companyId, uploadId, [{group, price}]);
}

/** Several band picks on one page in one write (Use the paper prices on this page). Null when
 *  any band isn't on this page. */
export async function setExtractionBandPrices(companyId: string, uploadId: string, picks: ReadonlyArray<{group: string; price: number | null}>): Promise<PaperBand[] | null> {
  const ex = await getExtraction(companyId, uploadId);
  if (!ex?.data) return null;
  const bands = cleanBands(ex.data.bands);
  const want = new Map(picks.map((p) => [p.group, p.price]));
  if ([...want.keys()].some((g) => !bands.some((b) => b.group === g))) return null;
  const next = bands.map((b) => {
    if (!want.has(b.group)) return b;
    const price = want.get(b.group) ?? null;
    const {use_price: _drop, ...rest} = b;
    return price == null ? rest : {...rest, use_price: price};
  });
  const res = await db()
    .from('extractions') // pagination-ok: an update of one page's read, no rows returned
    .update({rows: {...ex.data, bands: next}})
    .eq('company_id', companyId)
    .eq('upload_id', uploadId)
    .eq('page', ex.page);
  if (res.error) throw new Error(`extractions band price update failed: ${res.error.message}`);
  return next;
}

/** Save the total written on the form (form_total; null clears it) on the page's read. Not counts,
 *  so it can be set on a committed page too. Returns false when the page has no read. */
export async function setExtractionFormTotal(companyId: string, uploadId: string, total: number | null): Promise<boolean> {
  const ex = await getExtraction(companyId, uploadId);
  if (!ex?.data) return false;
  const {form_total: _drop, ...rest} = ex.data;
  const res = await db()
    .from('extractions') // pagination-ok: an update of one page's read, no rows returned
    .update({rows: total == null ? rest : {...rest, form_total: total}})
    .eq('company_id', companyId)
    .eq('upload_id', uploadId)
    .eq('page', ex.page);
  if (res.error) throw new Error(`extractions form total update failed: ${res.error.message}`);
  return true;
}

/** One upload, scoped to a company (null if not found / not this company's). */
export async function getUpload(companyId: string, id: string): Promise<UploadRow | null> {
  if (!goldlineConfigured()) return null;
  const supa = db();
  const res = await supa
    .from('uploads')
    .select('id,company_id,kind,filename,status,page_count,reject_reason,uploaded_by,created_at,storage_path,batch_id,batch_name,form_version,orientation')
    .eq('company_id', companyId)
    .eq('id', id)
    .maybeSingle();
  if (res.error) throw new Error(`uploads read failed: ${res.error.message}`);
  return (res.data as UploadRow | null) ?? null;
}

/**
 * A short-lived signed URL to view the stored file for an upload, scoped to the
 * company (so one tenant can't fetch another's scan by guessing an id). The bucket
 * is private, so a signed URL is the only way the browser can load it. Returns null
 * if the upload isn't this company's, has no stored file, or signing fails.
 */
export async function signedUploadUrl(companyId: string, uploadId: string, expiresInSec = 600): Promise<string | null> {
  if (!goldlineConfigured()) return null;
  const upload = await getUpload(companyId, uploadId); // company-scoped ownership check
  if (!upload?.storage_path) return null;
  const supa = db();
  const res = await supa.storage.from(GOLDLINE_BUCKET).createSignedUrl(upload.storage_path, expiresInSec);
  if (res.error) {
    console.error('signedUploadUrl failed', res.error.message);
    return null;
  }
  return res.data?.signedUrl ?? null;
}

/**
 * Server-driven upload (plan 2026-11-09): a one-time signed URL the browser uses to PUT the
 * WHOLE scan PDF straight to the private bucket, bypassing the Next.js request-body limit.
 * Returns the storage path (handed back to the ingest route) + the token/url the client gives
 * `uploadToSignedUrl`. The path is under the company prefix so one tenant can't write elsewhere.
 */
export async function createScanUploadUrl(companyId: string, filename: string): Promise<{path: string; token: string; signedUrl: string} | null> {
  if (!goldlineConfigured()) return null;
  const path = `${companyId}/incoming/${Date.now()}-${safeObjectName(filename)}`;
  const res = await db().storage.from(GOLDLINE_BUCKET).createSignedUploadUrl(path);
  if (res.error || !res.data) {
    console.error('createScanUploadUrl failed', res.error?.message);
    return null;
  }
  return {path, token: res.data.token, signedUrl: res.data.signedUrl};
}

/**
 * Server-driven ingest: given a whole scan PDF already in the bucket (from createScanUploadUrl),
 * split it into one PDF per page on the SERVER (pdf-lib), store each page, and open a `queued`
 * uploads row per page under one new batch — then the pump reads them. Mirrors the client
 * splitter's `(page N of M)` naming so everything downstream (grouping, dedup, the scan views)
 * is unchanged. Removes the temporary whole-PDF object once the per-page files exist. Returns
 * the new batch id and page count. maxDuration on the caller must cover the split + N stores.
 */
export async function ingestScanPdf(input: {companyId: string; storagePath: string; filename: string; uploadedBy: string | null; name?: string | null}): Promise<{batchId: string; pages: number}> {
  const supa = db();
  const dl = await supa.storage.from(GOLDLINE_BUCKET).download(input.storagePath);
  if (dl.error || !dl.data) throw new Error(`ingest download failed: ${dl.error?.message ?? 'no data'}`);
  const srcBytes = await dl.data.arrayBuffer();
  const {PDFDocument} = await import('pdf-lib');
  const src = await PDFDocument.load(srcBytes, {ignoreEncryption: true, updateMetadata: false});
  const total = src.getPageCount();
  if (total < 1) throw new Error('ingest: the PDF has no pages');
  const batchId = await createBatch(input.companyId, input.uploadedBy, {kind: 'scan'});
  for (let i = 0; i < total; i++) {
    const doc = await PDFDocument.create();
    const [pg] = await doc.copyPages(src, [i]);
    doc.addPage(pg);
    const u8 = await doc.save();
    await createUpload({
      companyId: input.companyId,
      kind: 'inventory_pdf',
      filename: splitName(input.filename, i, total),
      // A fresh, exactly-sized ArrayBuffer so no unrelated bytes ride along with the page.
      bytes: u8.slice().buffer,
      contentType: 'application/pdf',
      uploadedBy: input.uploadedBy,
      batchId,
      batchName: input.name,
      status: 'queued',
    });
  }
  // The per-page files are the source of truth now; drop the temporary whole-PDF object.
  const rm = await supa.storage.from(GOLDLINE_BUCKET).remove([input.storagePath]);
  if (rm.error) console.error('ingestScanPdf: temp PDF remove failed', rm.error.message);
  return {batchId, pages: total};
}

/**
 * The stored bytes for an upload (company-scoped), for re-reading a page without a fresh
 * upload. Returns the file plus the batch it belongs to; null if it isn't this company's
 * upload, has no stored file, or the download fails.
 */
export async function downloadUpload(
  companyId: string,
  uploadId: string,
): Promise<{bytes: ArrayBuffer; filename: string; fileSize: number; batchId: string | null} | null> {
  if (!goldlineConfigured()) return null;
  const upload = await getUpload(companyId, uploadId); // company-scoped ownership check
  if (!upload?.storage_path) return null;
  const supa = db();
  const res = await supa.storage.from(GOLDLINE_BUCKET).download(upload.storage_path);
  if (res.error || !res.data) {
    console.error('downloadUpload failed', res.error?.message);
    return null;
  }
  const bytes = await res.data.arrayBuffer();
  return {bytes, filename: upload.filename, fileSize: bytes.byteLength, batchId: upload.batch_id ?? null};
}

export type ExtractionRecord = {
  page: number;
  status: string;
  docConfidence: number | null;
  /** The full extracted page (header + rows) as staged. */
  data: ExtractedPage;
};

/** The staged extraction for an upload — one page per PDF (the auto-detected page). */
export async function getExtraction(companyId: string, uploadId: string): Promise<ExtractionRecord | null> {
  if (!goldlineConfigured()) return null;
  const supa = db();
  const res = await supa
    .from('extractions')
    .select('page,status,doc_confidence,rows')
    .eq('company_id', companyId)
    .eq('upload_id', uploadId)
    .order('page', {ascending: true})
    .limit(1)
    .maybeSingle();
  if (res.error) throw new Error(`extractions read failed: ${res.error.message}`);
  if (!res.data) return null;
  const row = res.data as {page: number; status: string; doc_confidence: number | null; rows: ExtractedPage};
  return {page: row.page, status: row.status, docConfidence: row.doc_confidence, data: row.rows};
}

/** One reviewed inventory line (the five counts), confirmed by a human. */
export type ReviewedInventoryRow = {
  item_code: string;
  stockroom: number | null;
  drawer: number | null;
  selling_area: number | null;
  delivery: number | null;
  ending_on_hand: number | null;
  // Phase 1 · Legacy-only sidecar (beginning / begin_plus_delivery / deducted_pcs),
  // carried verbatim into inventory.extra. Absent/null for v1/v2 rows.
  extra?: Record<string, number | null> | null;
};

/**
 * Commit a reviewed extraction into inventory and close out the upload.
 * Idempotent on the inventory natural key (re-committing a period overwrites it).
 * All three writes are company-scoped so a reviewer can only ever touch their own
 * tenant's rows. total_value is left null (derived downstream as ending × price).
 */
export async function commitInventory(input: {
  companyId: string;
  uploadId: string;
  storeCode: string;
  period: Period;
  consultant?: string | null;
  rows: ReviewedInventoryRow[];
}): Promise<number> {
  const supa = db();
  const payload = input.rows.map((r) => ({
    company_id: input.companyId,
    store_code: input.storeCode,
    item_code: r.item_code,
    period_start: input.period.start,
    period_end: input.period.end,
    consultant: input.consultant ?? null,
    stockroom: r.stockroom,
    drawer: r.drawer,
    selling_area: r.selling_area,
    delivery: r.delivery,
    ending_on_hand: r.ending_on_hand,
    // The price this form was valued at when the reviewer picked a band's written price.
    extra: r.extra ?? null,
    source_upload_id: input.uploadId,
  }));
  if (payload.length) {
    const ins = await supa
      .from('inventory')
      .upsert(payload, {onConflict: 'company_id,store_code,item_code,period_start,period_end'});
    if (ins.error) throw new Error(`inventory upsert failed: ${ins.error.message}`);
  }
  const ext = await supa
    .from('extractions')
    .update({status: 'confirmed'})
    .eq('company_id', input.companyId)
    .eq('upload_id', input.uploadId);
  if (ext.error) throw new Error(`extractions update failed: ${ext.error.message}`);
  const up = await supa
    .from('uploads')
    .update({status: 'committed'})
    .eq('company_id', input.companyId)
    .eq('id', input.uploadId);
  if (up.error) throw new Error(`uploads update failed: ${up.error.message}`);
  return payload.length;
}

/** What Coop read about ONE page, to prefill its review: the store (the registry-snapped
 *  code the classifier settled on), period and BA from that page's own classification.
 *  Null fields when the page didn't show them (pages 2 to 5 rarely print a store). */
/** How sure Coop is of the store it read on a page (QA Nov 26: "Coop read Store 2944" showed with
 *  no warning although the read code isn't a known store). Null when the code read is a known store
 *  that its written name agrees with, or a reviewer confirmed the store. */
export type StoreCheck = {
  status: 'corrected' | 'ambiguous' | 'unknown' | 'name_mismatch' | 'missing' | 'from_form';
  /** Status 'from_form': the form page number whose code this page took. */
  fromPage?: number | null;
  /** The code as read, when Coop changed it. */
  from: string | null;
  by: 'name' | null;
  /** Registry stores to offer, nearest first. */
  candidates: string[];
};

export type PageSuggestion = {
  storeCode: string | null;
  storeName: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  consultant: string | null;
  storeCheck: StoreCheck | null;
  /** Nothing proved this V1/V2 page's version (QA Nov 26, p30): the review says so. */
  versionUnsure: boolean;
  /** Set when `consultant` is the form's agreed BA rather than this page's own read: what the page
   *  read (null = none). */
  consultantRead?: string | null;
};

/** The year most pages of this page's drop read (its batch, else its scan file), or null when
 *  there is no clear one. The page review moves a misread year to it (snapPeriodYear), the way
 *  the scan board already groups pages (reconcileYears). QA Nov 27. */
export async function scanPeriodYear(companyId: string, upload: {batch_id?: string | null; filename: string}): Promise<number | null> {
  if (!goldlineConfigured()) return null;
  const supa = db();
  const rows = (await fetchAllRows('uploads', (from, to) => {
    let q = supa.from('uploads').select('id,classification').eq('company_id', companyId).eq('kind', 'inventory_pdf'); // pagination-ok: paged by fetchAllRows (.range below)
    q = upload.batch_id ? q.eq('batch_id', upload.batch_id) : q.like('filename', `${uploadSource(upload.filename).replace(/[%_]/g, '\\$&')}%`);
    return q.order('id').range(from, to);
  })) as Array<{classification: {period_start?: string | null; period_end?: string | null} | null}>;
  return dominantYear(rows.map((r) => ({period_start: r.classification?.period_start ?? null, period_end: r.classification?.period_end ?? null})));
}

export async function getPageSuggestion(companyId: string, uploadId: string): Promise<PageSuggestion> {
  const none: PageSuggestion = {storeCode: null, storeName: null, periodStart: null, periodEnd: null, consultant: null, storeCheck: null, versionUnsure: false};
  if (!goldlineConfigured()) return none;
  const res = await db().from('uploads').select('classification,batch_id').eq('company_id', companyId).eq('id', uploadId).maybeSingle();
  if (res.error) throw new Error(`uploads read failed: ${res.error.message}`);
  const row = res.data as {classification?: Record<string, unknown> | null; batch_id?: string | null} | null;
  const c = (row?.classification ?? {}) as Record<string, unknown>;
  const snap = (c.store_snap ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  const iso = (v: unknown): string | null => {
    const t = str(v);
    return t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
  };
  // Re-check the code read against today's registry and the written store name, so pages read
  // before the name check (or before a store was added) get the same answer as a fresh read. A
  // reviewer-confirmed store is final.
  let storeCode = str(snap.code) ?? str(c.store_code);
  let storeCheck: StoreCheck | null = null;
  let consultant = str(c.consultant);
  let consultantRead: string | null | undefined;
  if (snap.status !== 'confirmed') {
    const stores = await knownStores(companyId).catch(() => [] as StoreRef[]);
    if (stores.length) {
      const live = snapStoreWithName(str(c.store_code), str(c.store_name), stores);
      storeCode = live.code ?? storeCode;
      storeCheck = live.status === 'exact' || live.status === 'confirmed' || live.status === 'from_form'
        ? null
        : {status: live.status, from: live.from ?? null, by: live.by ?? null, candidates: live.candidates ?? []};
      // The page's own form: a store when this page has no sure code (QA Nov 26, "Lee Plaza
      // Dipolog": 1325 on page 1 only), and the BA name its pages agree on. Best-effort; any error
      // keeps the page's own reads.
      if (row?.batch_id) {
        try {
          const form = await formContextFor(companyId, row.batch_id, uploadId, stores);
          if (form.store && live.status !== 'exact' && live.status !== 'corrected') {
            storeCode = form.store.code;
            storeCheck = {status: 'from_form', from: str(c.store_code), by: null, candidates: [], fromPage: form.store.fromPage};
          }
          if (form.ba) {
            consultant = form.ba.name;
            consultantRead = form.ba.read;
          }
        } catch (e) {
          console.error('goldline: form store lookup failed', e instanceof Error ? e.message : String(e));
        }
      }
    }
  }
  return {
    storeCode,
    storeCheck,
    versionUnsure: c.version_unsure === true,
    storeName: str(c.store_name),
    periodStart: iso(c.period_start),
    periodEnd: iso(c.period_end),
    consultant,
    ...(consultantRead !== undefined ? {consultantRead} : {}),
  };
}

/** What this page takes from its own physical form, over its batch's pages: the store
 *  (inheritFormStores; null when the form has no single sure code) and the form's agreed BA
 *  (formConsultants; null when the page keeps its own read). */
async function formContextFor(
  companyId: string,
  batchId: string,
  uploadId: string,
  stores: StoreRef[],
): Promise<{store: {code: string; fromPage: number | null} | null; ba: {name: string; read: string | null} | null}> {
  const sib = await db().from('uploads').select(UPLOAD_CLS_COLS).eq('company_id', companyId).eq('batch_id', batchId).limit(300);
  if (sib.error) throw new Error(sib.error.message);
  const rows = (sib.data ?? []) as unknown as UploadClsRow[];
  const fileOf = new Map(rows.map((r) => [r.id, r.filename]));
  const posOf = (p: ClassifiedPage) => scanPosition(fileOf.get(p.id) ?? '');
  const storeName = new Map(stores.map((s) => [s.code, s.name]));
  const pages = formConsultants(inheritFormStores(applyStoreRegistry(rows.map(toClassifiedPage), stores), posOf), posOf, [], (c) => storeName.get(c) ?? null);
  const me = pages.find((p) => p.id === uploadId);
  return {
    store: me?.store_snap?.status === 'from_form' && me.store_code ? {code: me.store_code, fromPage: me.store_snap.fromPage ?? null} : null,
    ba: me && me.consultant_read !== undefined && me.consultant ? {name: me.consultant, read: me.consultant_read ?? null} : null,
  };
}

/** List a company's uploads, newest first (paginated — never silently capped). Cached
 *  across requests (the /uploads home re-reads the whole table on every load); the
 *  upload / commit / reject writes expire gl-uploads so a change shows on the next load. */
export function listUploads(companyId: string): Promise<UploadRow[]> {
  if (!goldlineConfigured()) return Promise.resolve([]);
  const supa = db();
  return unstable_cache(
    async () => {
      // Which upload each batch was split from, so a sorted upload stays one tile.
      const [links, known] = await Promise.all([batchLinks(companyId), knownStores(companyId)]);
      const drops = dropOf(links);
      const hasStore = new Set(links.filter((b) => b.store_code?.trim()).map((b) => b.id));
      const rows = (await fetchAllRows('uploads', (from, to) =>
        supa
          .from('uploads')
          .select(
            'id,company_id,kind,filename,status,page_count,reject_reason,uploaded_by,created_at,storage_path,batch_id,batch_name,page_no,form_version,page_kind,orientation,cls_store:classification->>store_code,cls_name:classification->>store_name,cls_start:classification->>period_start',
          )
          .eq('company_id', companyId)
          .order('created_at', {ascending: false})
          .order('id', {ascending: true})
          .range(from, to),
      )) as unknown as Array<UploadRow & {page_no?: number | null; cls_store?: string | null; cls_name?: string | null; cls_start?: string | null}>;
      // Pages filed under the store their own form read, as the scan board files them (Nov 26).
      const fromForm = storesFromForm(
        rows.map((r) => ({id: r.id, filename: r.filename, batch_id: r.batch_id ?? null, status: r.status, page_no: r.page_no ?? null, page_kind: r.page_kind ?? null, form_version: r.form_version ?? null, readStore: r.cls_store, readName: r.cls_name, readStart: r.cls_start})),
        known,
      );
      return rows.map(({cls_store, cls_name, cls_start, page_no: _pageNo, ...u}): UploadRow =>
        u.batch_id
          ? {
              ...u,
              drop_id: drops.get(u.batch_id) ?? u.batch_id,
              needs: pageNeed({status: u.status, batchHasStore: hasStore.has(u.batch_id), readStore: cls_store, readName: cls_name, readStart: cls_start ?? fromForm.get(u.id)?.periodStart ?? null, storeFromForm: fromForm.get(u.id)?.store ?? false}, known),
            }
          : u,
      );
    },
    ['gl-uploads', companyId],
    {tags: [glTags.uploads(companyId)], revalidate: 30},
  )();
}

/** The files of ONE scan (its split pages, or the single file named `source`), with only the
 *  columns the page review's ‹ › stepper and page picker read. Speed (Nov 30): the review used
 *  to take these from listUploads, the whole company's table; every commit expires that cache,
 *  so "Commit and go to next page" rebuilt all of it (2,000+ rows, seconds) to find two
 *  neighbours. This is one small query, always fresh. Newest first, as listUploads orders. */
export async function listScanFiles(
  companyId: string,
  source: string,
): Promise<Array<Pick<UploadRow, 'id' | 'filename' | 'status' | 'created_at' | 'page_kind' | 'form_version'>>> {
  if (!goldlineConfigured()) return [];
  const supa = db();
  const pattern = `${source.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = (await fetchAllRows('uploads', (from, to) =>
    supa
      .from('uploads')
      .select('id,filename,status,created_at,page_kind,form_version')
      .eq('company_id', companyId)
      .like('filename', pattern)
      .order('created_at', {ascending: false})
      .order('id', {ascending: true})
      .range(from, to),
  )) as unknown as Array<Pick<UploadRow, 'id' | 'filename' | 'status' | 'created_at' | 'page_kind' | 'form_version'>>;
  // The LIKE prefix also catches another scan whose name starts the same; keep this one only.
  return rows.filter((r) => uploadSource(r.filename) === source);
}

/** Catalog line + printed price for the given item codes (the review page's family
 *  grouping and totals check). Served from the cached full catalog (gl-catalog) so the
 *  review page no longer queries products on every load. Company-scoped. */
export async function catalogForCodes(
  companyId: string,
  codes: string[],
): Promise<Record<string, {productLine: string | null; unitPrice: number | null}>> {
  if (!goldlineConfigured() || !codes.length) return {};
  const want = new Set(codes);
  const out: Record<string, {productLine: string | null; unitPrice: number | null}> = {};
  for (const p of await getGlCatalog(companyId)) {
    if (!want.has(p.item_code)) continue;
    out[p.item_code] = {productLine: p.product_line, unitPrice: p.unit_price == null ? null : Number(p.unit_price)};
  }
  return out;
}

export type FormPageCell = {page: number; uploadId: string | null; status: UploadStatus | null; flagged: number; current: boolean};
export type FormPageStrip = {
  /** count = the scans committed into the same store + period; batch = the scans
   *  uploaded together as one store's form (its upload batch); recent = legacy uploads
   *  with no batch: the same person's scans around the same time. */
  scope: 'count' | 'batch' | 'recent';
  batchId: string | null;
  cells: FormPageCell[];
};

const BATCH_WINDOW_MS = 12 * 60 * 60 * 1000;

/**
 * The review page's "form pages 1–5" strip, limited to the SAME form so a link never
 * opens another store's page:
 *  • committed scan → the scans committed into the same store + period count;
 *  • pending scan in an upload batch → exactly the scans of that batch (pages that
 *    weren't uploaded show as empty — never someone's other uploads from that day);
 *  • pending scan with no batch (older uploads) → the uploader's scans within ±12 h.
 * For each page: this scan if it's that page, else the newest sibling of that page.
 * Company-scoped; every read is bounded.
 */
export async function formPageStrip(companyId: string, currentUploadId: string, flagBelow = 0.6): Promise<FormPageStrip | null> {
  if (!goldlineConfigured()) return null;
  const supa = db();
  const upload = await getUpload(companyId, currentUploadId);
  if (!upload) return null;

  let scope: FormPageStrip['scope'] = 'recent';
  let ids: string[] = [];
  if (upload.status === 'committed') {
    // pagination-ok: single row — where this scan landed.
    const at = await supa
      .from('inventory')
      .select('store_code,period_start,period_end')
      .eq('company_id', companyId)
      .eq('source_upload_id', currentUploadId)
      .limit(1)
      .maybeSingle();
    if (at.data) {
      scope = 'count';
      const snap = at.data as {store_code: string; period_start: string; period_end: string};
      const src = (await fetchAllRows('inventory', (from, to) =>
        supa
          .from('inventory')
          .select('source_upload_id')
          .eq('company_id', companyId)
          .eq('store_code', snap.store_code)
          .eq('period_start', snap.period_start)
          .eq('period_end', snap.period_end)
          .order('id')
          .range(from, to),
      )) as unknown as Array<{source_upload_id: string | null}>;
      ids = [...new Set(src.map((r) => r.source_upload_id).filter((x): x is string => Boolean(x)))];
    }
  }
  if (scope !== 'count' && upload.batch_id) {
    scope = 'batch';
    // pagination-ok: one upload batch (≤ 20 files).
    const inBatch = await supa
      .from('uploads')
      .select('id')
      .eq('company_id', companyId)
      .eq('batch_id', upload.batch_id)
      .eq('kind', 'inventory_pdf')
      .in('status', ['needs_review', 'committed'])
      .limit(50);
    if (inBatch.error) throw new Error(`uploads read failed: ${inBatch.error.message}`);
    ids = ((inBatch.data ?? []) as Array<{id: string}>).map((u) => u.id);
  }
  if (scope === 'recent') {
    const t = Date.parse(upload.created_at);
    let q = supa
      .from('uploads')
      .select('id')
      .eq('company_id', companyId)
      .eq('kind', 'inventory_pdf')
      .in('status', ['needs_review', 'committed'])
      .gte('created_at', new Date(t - BATCH_WINDOW_MS).toISOString())
      .lte('created_at', new Date(t + BATCH_WINDOW_MS).toISOString())
      .order('created_at', {ascending: false})
      .limit(50); // pagination-ok: one sitting's scans
    q = upload.uploaded_by ? q.eq('uploaded_by', upload.uploaded_by) : q.is('uploaded_by', null);
    const near = await q;
    if (near.error) throw new Error(`uploads read failed: ${near.error.message}`);
    ids = ((near.data ?? []) as Array<{id: string}>).map((u) => u.id);
  }
  if (!ids.includes(currentUploadId)) ids.push(currentUploadId);

  const [ext, ups] = await Promise.all([
    // pagination-ok: one extraction per scan in this form (bounded by ids).
    supa.from('extractions').select('upload_id,page,rows,created_at').eq('company_id', companyId).in('upload_id', ids.slice(0, 60)),
    // pagination-ok: same bound.
    supa.from('uploads').select('id,status,created_at').eq('company_id', companyId).in('id', ids.slice(0, 60)),
  ]);
  if (ext.error) throw new Error(`extractions read failed: ${ext.error.message}`);
  if (ups.error) throw new Error(`uploads read failed: ${ups.error.message}`);
  const meta = new Map(((ups.data ?? []) as Array<{id: string; status: UploadStatus; created_at: string}>).map((u) => [u.id, u]));
  const list = ((ext.data ?? []) as Array<{upload_id: string; page: number; rows: {rows?: Array<{confidence?: unknown}>; bands?: PaperBand[] | null} | null}>)
    .filter((e) => meta.has(e.upload_id))
    .sort((a, b) => (meta.get(b.upload_id)?.created_at ?? '').localeCompare(meta.get(a.upload_id)?.created_at ?? ''));
  const flaggedOf = (e: (typeof list)[number]) => flaggedRowIndexes(e.rows, flagBelow).length;

  const current = list.find((e) => e.upload_id === currentUploadId);
  const cells = [1, 2, 3, 4, 5].map((page) => {
    const pick = current && current.page === page ? current : list.find((e) => e.page === page && e.upload_id !== currentUploadId);
    return {
      page,
      uploadId: pick?.upload_id ?? null,
      status: pick ? (meta.get(pick.upload_id)?.status ?? null) : null,
      flagged: pick ? flaggedOf(pick) : 0,
      current: Boolean(current && current.page === page),
    };
  });
  return {scope, batchId: upload.batch_id ?? null, cells};
}


// ── Upload batches (one store's form for one period, uploaded together) ─────────

export type BatchRow = {
  id: string;
  company_id: string;
  store_code: string | null;
  period_start: string | null;
  period_end: string | null;
  status: 'open' | 'committed';
  // 'form' = one store's multi-page form (manual upload), reviewed + committed together in
  // batch-review. 'scan' = a server-ingested whole-scan batch (many pages / stores); its
  // pages are reviewed one at a time in the per-file review + worked from the triage board,
  // never routed into batch-review.
  kind: 'form' | 'scan';
  created_by: string | null;
  created_at: string;
  committed_at: string | null;
  /** The batch this one was split from by store sorting (null for an upload as made). */
  parent_batch_id?: string | null;
};

const BATCH_COLS = 'id,company_id,store_code,period_start,period_end,status,kind,created_by,created_at,committed_at,parent_batch_id';

export async function createBatch(
  companyId: string,
  createdBy: string | null,
  // 'scan' for a server-ingested whole-scan batch; defaults to 'form' (one store's form) so
  // the manual upload / split paths are unchanged.
  opts?: {kind?: 'form' | 'scan'; parentBatchId?: string | null},
): Promise<string> {
  const res = await db()
    .from('upload_batches')
    .insert({company_id: companyId, created_by: createdBy, kind: opts?.kind ?? 'form', parent_batch_id: opts?.parentBatchId ?? null})
    .select('id')
    .single();
  if (res.error) throw new Error(`upload_batches insert failed: ${res.error.message}`);
  return (res.data as {id: string}).id;
}

/** A batch, scoped to the company (null when it isn't theirs or doesn't exist). */
/** Every batch's split-from link for a company (small: one row per upload batch). */
export async function batchLinks(companyId: string): Promise<Array<BatchLink & {store_code?: string | null}>> {
  if (!goldlineConfigured()) return [];
  const supa = db();
  return (await fetchAllRows('upload_batches', (from, to) =>
    supa.from('upload_batches').select('id,parent_batch_id,store_code').eq('company_id', companyId).order('id').range(from, to),
  )) as unknown as Array<BatchLink & {store_code?: string | null}>;
}

/**
 * Commit all (Nov 25): give one form's pages a store form of their own, with this store and
 * period, so it can commit. Sorting only peels off forms of two or more pages, so a lone page
 * (or one whose store was just picked) otherwise stays in the upload's leftover pile and never
 * commits. Every page must still be to review and sit in the same open batch; a batch holding
 * exactly these pages is reused, otherwise they move to a new batch of the same upload.
 */
export async function fileFormPages(
  companyId: string,
  uploadIds: string[],
  info: {storeCode: string; storeName: string | null; periodStart: string; periodEnd: string; picked: boolean},
  createdBy: string | null,
): Promise<string> {
  const ids = [...new Set(uploadIds)].slice(0, 50);
  const supa = db();
  // pagination-ok: at most 50 rows by id.
  const res = await supa.from('uploads').select('id,batch_id,status,kind').eq('company_id', companyId).in('id', ids);
  if (res.error) throw new Error(`uploads read failed: ${res.error.message}`);
  const rows = (res.data ?? []) as Array<{id: string; batch_id: string | null; status: string; kind: string}>;
  if (rows.length !== ids.length) throw new Error('page_not_found');
  if (rows.some((r) => r.status !== 'needs_review' || r.kind !== 'inventory_pdf')) throw new Error('page_not_to_review');
  const batchIds = new Set(rows.map((r) => r.batch_id));
  if (batchIds.size !== 1 || !rows[0].batch_id) throw new Error('pages_in_several_batches');
  const batch = await getBatch(companyId, rows[0].batch_id);
  if (!batch || batch.status !== 'open') throw new Error('batch_not_open');
  // pagination-ok: a head count, no rows.
  const others = await supa.from('uploads').select('id', {count: 'exact', head: true}).eq('company_id', companyId).eq('batch_id', batch.id).not('id', 'in', `(${ids.join(',')})`);
  if (others.error) throw new Error(`uploads count failed: ${others.error.message}`);
  let target = batch.id;
  if ((others.count ?? 0) > 0 || batch.kind !== 'form') {
    target = await createBatch(companyId, createdBy, {parentBatchId: batch.parent_batch_id ?? batch.id});
    const moved = await supa.from('uploads').update({batch_id: target}).eq('company_id', companyId).eq('batch_id', batch.id).in('id', ids);
    if (moved.error) throw new Error(`move pages failed: ${moved.error.message}`);
  }
  if (info.picked) await setUploadsStore(companyId, ids, info.storeCode, info.storeName);
  await updateBatchInfo(companyId, target, {storeCode: info.storeCode, periodStart: info.periodStart, periodEnd: info.periodEnd});
  return target;
}

/** Set pages aside (no store to file them under, e.g. a nearly blank sheet): they leave the
 *  review queue and count with the upload's other set-aside pages. Only pages still to review. */
export async function setAsidePages(companyId: string, uploadIds: string[], reason: string): Promise<number> {
  const ids = [...new Set(uploadIds)].slice(0, 50);
  // pagination-ok: an update of at most 50 rows by id.
  const res = await db()
    .from('uploads')
    .update({status: 'rejected', reject_reason: reason})
    .eq('company_id', companyId)
    .eq('status', 'needs_review')
    .in('id', ids)
    .select('id');
  if (res.error) throw new Error(`set aside failed: ${res.error.message}`);
  return (res.data ?? []).length;
}

/** The batch and every batch split off the same upload. */
export async function batchFamily(companyId: string, batchId: string): Promise<string[]> {
  return familyOf(await batchLinks(companyId), batchId);
}

export async function getBatch(companyId: string, id: string): Promise<BatchRow | null> {
  if (!goldlineConfigured()) return null;
  // pagination-ok: single row by primary key.
  const res = await db().from('upload_batches').select(BATCH_COLS).eq('company_id', companyId).eq('id', id).maybeSingle();
  if (res.error) throw new Error(`upload_batches read failed: ${res.error.message}`);
  return (res.data as BatchRow | null) ?? null;
}

export async function updateBatchInfo(
  companyId: string,
  id: string,
  info: {storeCode: string | null; periodStart: string | null; periodEnd: string | null},
): Promise<void> {
  const res = await db()
    .from('upload_batches')
    // A read period can hold an impossible date (2026-09-31); the database refuses it, which used to
    // fail the whole store assignment. Store the month's last day for an end, or nothing.
    .update({store_code: info.storeCode, period_start: storableDate(info.periodStart), period_end: storableDate(info.periodEnd, true)})
    .eq('company_id', companyId)
    .eq('id', id)
    .eq('status', 'open');
  if (res.error) throw new Error(`upload_batches update failed: ${res.error.message}`);
}

/** One form found in a scan, after splitting (see splitBatchIntoForms). */
export type SplitForm = {
  batchId: string;
  pages: number[]; // page numbers read, in scan order (null = not numbered)
  files: number;
  storeCode: string | null; // from page 1's header, when written
  periodStart: string | null;
  periodEnd: string | null;
  consultant: string | null;
  /** The origin batch kept as the "needs sorting" lane (fragments + sales/blanks), not a real
   *  form. The UI counts and renders real forms only; this entry just signals a split ran. */
  unsorted?: boolean;
};

/**
 * Many stores in one scan (Q25): after every page of a drop is read, split the batch into
 * one batch per FORM. Grouping uses the Phase 0 classification (store · period · version,
 * store code snapped to the registry, year reconciled) via the same `segmentBundle` the
 * triage board uses, so a shuffled multi-store scan separates where the old page-number
 * heuristic lumped it into one pile.
 *
 * Only a REAL form is peeled off (see isRealForm: a registry-matched store with at least
 * two of its pages). Fragments (a lone page, or a page whose printed store couldn't be read)
 * plus sales / blanks / unplaceable all stay together in the original batch — the "needs
 * sorting" lane — instead of each spawning its own one-page batch. Each peeled form's new
 * batch is pre-filled with its store and period so review opens ready. Returns the batches
 * touched (origin first); length <= 1 means nothing moved.
 */
export async function splitBatchIntoForms(companyId: string, batchId: string, createdBy: string | null): Promise<SplitForm[]> {
  const batch = await getBatch(companyId, batchId);
  if (!batch || batch.status !== 'open') return [];
  const supa = db();
  const uploads = (await fetchAllRows('uploads', (from, to) =>
    supa.from('uploads').select(UPLOAD_CLS_COLS).eq('company_id', companyId).eq('batch_id', batchId).eq('kind', 'inventory_pdf').order('created_at').order('id').range(from, to),
  )) as unknown as UploadClsRow[];
  if (!uploads.length) return [];

  const byId = new Map(uploads.map((u) => [u.id, u]));
  // Re-snap store codes against the current registry before grouping, so drift the
  // classifier left raw ("DS 5300", "5360", a misread "472") collapses into the real
  // store's form instead of each variant spinning off its own. snapStoreCode trusts a
  // code that is itself a registered store, so genuinely different stores stay apart.
  // Then cut store-less pages into per-scan runs (uploads already read oldest-first) so a
  // blank-store form stays one physical form instead of merging several unreadable stores.
  const known = await knownStores(companyId);
  // Pages with no sure code take the one their own physical form read (QA Nov 26), so a form splits
  // out whole under its store instead of leaving pages 2 to 5 in a "needs a store" form.
  const posOf = (p: ClassifiedPage) => scanPosition(byId.get(p.id)?.filename ?? '');
  const storeName = new Map(known.map((s) => [s.code, s.name]));
  // ...and the pages of one form agree on one BA name (QA Nov 26).
  const filed = formConsultants(inheritFormStores(applyStoreRegistry(uploads.map(toClassifiedPage), known), posOf), posOf, [], (c) => storeName.get(c) ?? null);
  const baOf = new Map(filed.map((p) => [p.id, p.consultant]));
  const {forms} = segmentBundle(reconcileYears(assignBlankFormRuns(filed)));
  const realForms = forms.filter(isRealForm);
  if (realForms.length === 0) return []; // nothing confidently a form — leave the pile to sort

  // The origin hosts the "needs sorting" remainder (fragments + sales + blanks + unplaceable)
  // when there is one; otherwise the first real form keeps it, so the origin is never empty.
  const inRealForm = new Set(realForms.flatMap((g) => g.slots.flatMap((s) => s.ids)));
  const originIsRemainder = uploads.some((u) => !inRealForm.has(u.id));

  const toSplit = realForms.map((g, i) => ({g, ownBatch: originIsRemainder || i > 0}));

  const out: SplitForm[] = [];
  if (originIsRemainder) {
    const remainder = uploads.filter((u) => !inRealForm.has(u.id));
    out.push({batchId, pages: [], files: remainder.length, storeCode: null, periodStart: null, periodEnd: null, consultant: null, unsorted: true});
  }
  for (const {g, ownBatch} of toSplit) {
    const ids = g.slots.flatMap((s) => s.ids);
    let id = batchId;
    if (ownBatch) {
      // Remember the upload it came from, so the Uploads page keeps one tile per upload.
      id = await createBatch(companyId, createdBy, {parentBatchId: batch.parent_batch_id ?? batchId});
      const moved = await supa.from('uploads').update({batch_id: id}).eq('company_id', companyId).eq('batch_id', batchId).in('id', ids);
      if (moved.error) throw new Error(`move pages failed: ${moved.error.message}`);
      // Pre-fill each peeled form with its grouped store + period (the reviewer can still
      // edit). The origin is never re-stamped, so a reviewer's own correction is never lost.
      await updateBatchInfo(companyId, id, {storeCode: g.store_code ?? null, periodStart: g.period_start ?? null, periodEnd: g.period_end ?? null});
    }
    out.push({
      batchId: id,
      pages: g.present,
      files: ids.length,
      storeCode: g.store_code,
      periodStart: g.period_start,
      periodEnd: g.period_end,
      consultant: ids.map((id) => baOf.get(id)).find((n): n is string => Boolean(n)) ?? consultantOf(byId.get(ids[0]) ?? uploads[0]),
    });
  }
  return out;
}

export type BatchPage = {
  upload: UploadRow;
  extraction: ExtractionRecord | null;
  /** Phase 0 detected/snapped store for this page, for the store-change guard. */
  detectedStore: string | null;
};

/** The batch's uploads with their staged readings, oldest first. Company-scoped. */
/**
 * The company's most recent scan still being read server-side (any inventory page still
 * queued or processing), with every page's status. Feeds the refresh-surviving "reading"
 * indicator (floating dock + Uploads card): it reads straight from the DB, so it is correct
 * on any page and after a refresh, unlike the browser's in-memory upload queue. Returns null
 * when nothing is in flight. A lighter, status-only read than getBatchPages (no extraction
 * join), and it reads every page of the batch (up to 250) so progress never undercounts.
 */
export async function latestActiveScan(
  companyId: string,
): Promise<{batchId: string; filename: string | null; statuses: string[]; firstToReview: string | null} | null> {
  if (!goldlineConfigured()) return null;
  const supa = db();
  // The newest batch with at least one page still waiting or being read (queued_batch = its read
  // is out in a Message Batch under L7, still in flight until the poller ingests it).
  const head = await supa
    .from('uploads')
    .select('batch_id')
    .eq('company_id', companyId)
    .eq('kind', 'inventory_pdf')
    .in('status', ['queued', 'queued_batch', 'processing'])
    .not('batch_id', 'is', null)
    .order('created_at', {ascending: false})
    .limit(1)
    .maybeSingle();
  if (head.error) throw new Error(`active scan head read failed: ${head.error.message}`);
  const batchId = head.data?.batch_id ?? null;
  if (!batchId) return null;
  // Every page of that batch — the whole denominator, not just the in-flight ones.
  const res = await supa
    .from('uploads')
    .select('id,status,filename,created_at')
    .eq('company_id', companyId)
    .eq('batch_id', batchId)
    .eq('kind', 'inventory_pdf')
    .order('created_at', {ascending: true})
    .limit(300); // ingest caps a whole-scan batch at 250 pages; 300 stays under the 1000 row cap
  if (res.error) throw new Error(`active scan rows read failed: ${res.error.message}`);
  const data = (res.data ?? []) as Array<{id: string; status: string; filename: string | null}>;
  if (!data.length) return null;
  // The earliest page already read, so the reviewer can start while the rest is read (P3).
  const ready = data
    .filter((r) => r.status === 'needs_review')
    .sort((a, b) => (scanPosition(a.filename ?? '')?.index ?? 1e9) - (scanPosition(b.filename ?? '')?.index ?? 1e9));
  return {batchId, filename: data[0]?.filename ?? null, statuses: data.map((r) => r.status), firstToReview: ready[0]?.id ?? null};
}

export async function getBatchPages(companyId: string, batchId: string): Promise<BatchPage[]> {
  if (!goldlineConfigured()) return [];
  const supa = db();
  const ups = await supa
    .from('uploads')
    .select('id,company_id,kind,filename,status,page_count,reject_reason,uploaded_by,created_at,storage_path,classification,form_version,orientation')
    .eq('company_id', companyId)
    .eq('batch_id', batchId)
    .order('created_at', {ascending: true})
    // A client store-form batch is ≤20 files, but a server-driven whole-scan batch can hold
    // up to 250 pages — cap above that so its progress/commit never silently undercounts.
    // 300 stays under PostgREST's 1000-row ceiling.
    .limit(300);
  if (ups.error) throw new Error(`uploads read failed: ${ups.error.message}`);
  const rawUploads = (ups.data ?? []) as Array<UploadRow & {classification?: Record<string, unknown> | null}>;
  if (!rawUploads.length) return [];
  // Phase 0 store the page's detected/snapped store in classification; carry it so the
  // review can flag a batch whose pages read different stores (store-change guard).
  const detectedStore = new Map<string, string | null>();
  for (const u of rawUploads) {
    const c = u.classification ?? {};
    const snap = (c.store_snap ?? {}) as Record<string, unknown>;
    const code = (typeof snap.code === 'string' ? snap.code : typeof c.store_code === 'string' ? c.store_code : null) || null;
    detectedStore.set(u.id, code);
  }
  const uploads = rawUploads.map(({classification: _c, ...u}) => u) as UploadRow[];
  // Chunk the id list (a whole-scan batch can be up to 250 pages) so the `.in(...)` request
  // URL stays bounded; one chunk for an ordinary batch, same as before.
  const ids = uploads.map((u) => u.id);
  type ExtRow = {upload_id: string; page: number; status: string; doc_confidence: number | null; rows: ExtractedPage};
  const extRows: ExtRow[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const ext = await supa
      .from('extractions')
      .select('upload_id,page,status,doc_confidence,rows')
      .eq('company_id', companyId)
      .in('upload_id', ids.slice(i, i + 100)); // pagination-ok: ≤100 ids per chunk, one extraction row each
    if (ext.error) throw new Error(`extractions read failed: ${ext.error.message}`);
    extRows.push(...((ext.data ?? []) as ExtRow[]));
  }
  const byUpload = new Map(
    extRows.map((e) => [
      e.upload_id,
      {page: e.page, status: e.status, docConfidence: e.doc_confidence, data: e.rows} as ExtractionRecord,
    ]),
  );
  return uploads.map((upload) => ({upload, extraction: byUpload.get(upload.id) ?? null, detectedStore: detectedStore.get(upload.id) ?? null}));
}

/**
 * Commit every page of a batch into inventory in ONE upsert (all-or-nothing for the
 * counts), then close the pages and the batch. Refuses when two pages carry the same
 * item code — e.g. page 3 scanned twice — since one upsert can't write a key twice and
 * the counts would be ambiguous anyway.
 */
export async function commitBatch(input: {
  companyId: string;
  batchId: string;
  storeCode: string;
  period: Period;
  consultant: string | null;
  pages: Array<{uploadId: string; rows: ReviewedInventoryRow[]}>;
}): Promise<{committed: number}> {
  // One code per count. Checked here for a friendly message; commit_batch re-checks
  // inside its transaction (it also locks the batch and requires exactly the batch's
  // pages awaiting review, so a concurrent or partial commit is refused, not half-applied).
  const seen = new Set<string>();
  for (const p of input.pages) {
    for (const r of p.rows) {
      if (seen.has(r.item_code)) throw new BatchConflictError(r.item_code);
      seen.add(r.item_code);
    }
  }
  const {data, error} = await db().rpc('commit_batch', {
    p_company: input.companyId,
    p_batch: input.batchId,
    p_store: input.storeCode,
    p_start: input.period.start,
    p_end: input.period.end,
    p_consultant: input.consultant,
    p_pages: input.pages.map((p) => ({
      upload_id: p.uploadId,
      rows: p.rows.map((r) => ({
        item_code: r.item_code,
        stockroom: r.stockroom,
        drawer: r.drawer,
        selling_area: r.selling_area,
        delivery: r.delivery,
        ending_on_hand: r.ending_on_hand,
        // Legacy sidecar (null for v1/v2); commit_batch writes it to inventory.extra.
        extra: r.extra ?? null,
      })),
    })),
  });
  if (error) {
    const msg = error.message ?? '';
    const dup = /duplicate_item:(.+)$/.exec(msg);
    if (dup) throw new BatchConflictError(dup[1].trim());
    if (msg.includes('batch_not_open')) throw new BatchStateError('closed');
    if (msg.includes('pages_mismatch')) throw new BatchStateError('pages');
    throw new Error(`commit_batch failed: ${msg}`);
  }
  return {committed: typeof data === 'number' ? data : 0};
}

/** The batch changed under the reviewer: already committed, or its page set moved. */
export class BatchStateError extends Error {
  constructor(public reason: 'closed' | 'pages') {
    super(`batch state: ${reason}`);
  }
}

export class BatchConflictError extends Error {
  constructor(public itemCode: string) {
    super(`item ${itemCode} appears more than once`);
  }
}

export type StoreOption = {code: string; name: string};

/** The company's stores (for the store-code pickers), by code. Served from the cached
 *  store list (gl-stores) so the pickers don't re-read the stores table every load.
 *  Company-scoped. */
export async function listStores(companyId: string): Promise<StoreOption[]> {
  if (!goldlineConfigured()) return [];
  const rows = await getGlStores(companyId);
  return rows
    .filter((r) => r.status !== 'closed')
    .map((r) => ({code: r.store_code, name: r.name}))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, {numeric: true}));
}
