import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {getGlCatalog, getGlStores} from './goldline-ref-data';
import {itemDisplayName} from './goldline-item-name';
import {checkWhy, filePage, markWhy, withdrawnNote, type FlagLine} from './goldline-flag-lines';
import type {MarkKind} from './goldline-review-marks';
import {cleanBands, type PaperBand} from './band-prices';
import {getCurrentBas, getStoreBas} from './goldline-ba-data';
import {shownBa} from './goldline-ba';
import {dominantYear} from './goldline-segment';
import {firstIsoDate, snapPeriodYear} from './period-date';

// Every flag as one line, with where it is (NICH-43 §3, §4). Reads the BA scorecard flags and
// the review flags, then joins each to its page (uploads), the page's form (upload_batches:
// store and period) and the page's read header (BA, store and period as written), live, since
// a page's store is often set after it was flagged. A store-limited role sees only its stores;
// a flag whose store isn't known yet is hidden from such a role. Nichido project, service role.

const db = nichidoDb;
const ISO = /^\d{4}-\d{2}-\d{2}/;

type MarkRow = {id: string; upload_id: string; item_code: string | null; row_index: number | null; kind: MarkKind; source: 'reader' | 'reviewer'; reason: string | null; status: string; created_at: string};
type CheckRow = {id: string; kind: string; status: string; details: Record<string, unknown> | null; store_code: string; item_code: string; period_end: string; consultant: string | null; source_upload_id: string | null; remark: string | null; disregard_reason?: string | null; closed_by?: string | null; created_at: string};
type PageInfo = {filename: string; batchId: string | null; batchName: string | null; status: string | null; sortStart: string | null; sortEnd: string | null};
type FormInfo = {store: string | null; periodEnd: string | null};
type HeadInfo = {store: string | null; periodEnd: string | null; ba: string | null; bands: PaperBand[]};

async function inChunks<T>(ids: string[], read: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 100) out.push(...(await read(ids.slice(i, i + 100))));
  return out;
}

/** The band a "Price written" mark sits on (its first row's code), as the two prices a reviewer
 *  may pick. Null when the band was answered, re-read away, or has no price to offer. */
function bandFor(bands: PaperBand[], itemCode: string | null): FlagLine['band'] {
  if (!itemCode) return null;
  const b = bands.find((x) => x.kind != null && x.codes?.[0] === itemCode) ?? bands.find((x) => x.kind != null && x.codes?.includes(itemCode));
  if (!b || b.use_price != null || b.printed_price == null || b.offer_price == null) return null;
  return {group: b.group, printed: b.printed_price, offer: b.offer_price};
}

/** The band an answered "Price written" mark sat on, when its price is still picked. */
function pickedBandFor(bands: PaperBand[], itemCode: string | null): string | null {
  if (!itemCode) return null;
  const b = bands.find((x) => x.kind != null && x.codes?.[0] === itemCode) ?? bands.find((x) => x.kind != null && x.codes?.includes(itemCode));
  return b && b.use_price != null ? b.group : null;
}

export type FlagLinesData = {configured: boolean; lines: FlagLine[]; stores: Array<{code: string; name: string | null}>; months: string[]};

export async function flagLines(companyId: string, scope: string[] | null): Promise<FlagLinesData> {
  if (!nichidoConfigured()) return {configured: false, lines: [], stores: [], months: []};
  if (scope && scope.length === 0) return {configured: true, lines: [], stores: [], months: []};
  const [catalog, stores, marks, checks] = await Promise.all([
    getGlCatalog(companyId),
    getGlStores(companyId),
    fetchAllRows('review_marks', (from, to) =>
      db().from('review_marks').select('id,upload_id,item_code,row_index,kind,source,reason,status,created_at').eq('company_id', companyId).order('created_at', {ascending: false}).order('id').range(from, to),
    ) as unknown as Promise<MarkRow[]>,
    fetchAllRows('flags', (from, to) => {
      let q = db().from('flags').select('id,kind,status,details,store_code,item_code,period_end,consultant,source_upload_id,remark,disregard_reason,closed_by,created_at').eq('company_id', companyId); // pagination-ok: paged by fetchAllRows (.range below)
      if (scope) q = q.in('store_code', scope);
      return q.order('created_at', {ascending: false}).order('id').range(from, to);
    }) as unknown as Promise<CheckRow[]>,
  ]);

  const uploadIds = [...new Set([...marks.map((m) => m.upload_id), ...checks.map((c) => c.source_upload_id).filter((x): x is string => Boolean(x))])];
  const pages = new Map<string, PageInfo>();
  const heads = new Map<string, HeadInfo>();
  // pagination-ok: chunks of 100 ids, one row per upload (and one extraction per upload) each.
  const [ups, exts] = await Promise.all([
    inChunks(uploadIds, async (chunk) => {
      const r = await db().from('uploads').select('id,filename,batch_id,batch_name,status,cps:classification->>period_start,cpe:classification->>period_end').eq('company_id', companyId).in('id', chunk);
      if (r.error) throw new Error(`uploads read failed: ${r.error.message}`);
      return (r.data ?? []) as unknown as Array<{id: string; filename: string; batch_id: string | null; batch_name: string | null; status: string | null; cps: string | null; cpe: string | null}>;
    }),
    inChunks(uploadIds, async (chunk) => {
      const r = await db().from('extractions').select('upload_id,store:rows->>store_code,pe:rows->>period_end,ba:rows->>consultant,bands:rows->bands').eq('company_id', companyId).in('upload_id', chunk); // pagination-ok: ≤100 ids, one extraction each
      if (r.error) throw new Error(`extractions read failed: ${r.error.message}`);
      return (r.data ?? []) as unknown as Array<{upload_id: string; store: string | null; pe: string | null; ba: string | null; bands: unknown}>;
    }),
  ]);
  for (const u of ups) pages.set(u.id, {filename: u.filename, batchId: u.batch_id, batchName: u.batch_name, status: u.status, sortStart: firstIsoDate(u.cps), sortEnd: firstIsoDate(u.cpe)});
  // The scan's year (most of its pages), to move a misread year on one page's date, as the review does.
  const scanYear = new Map<string, number | null>();
  const byScan = new Map<string, Array<{period_start: string | null; period_end: string | null}>>();
  for (const u of ups) {
    const key = u.batch_id ?? u.filename.replace(/ \(page.*$/i, '');
    byScan.set(key, [...(byScan.get(key) ?? []), {period_start: firstIsoDate(u.cps), period_end: firstIsoDate(u.cpe)}]);
  }
  for (const [key, group] of byScan) scanYear.set(key, dominantYear(group));

  // The BA a flag shows (owner QA, Dec 1: the list showed each page's raw read, "Aia Nikta
  // Trazona" beside "Aira Nikka Trazona", even on committed pages). A committed page shows the BA
  // it was committed with; a page in review shows what its BA field defaults to (shownBa): a
  // recorded spelling, else the store's BA for the period, else the read.
  const committedIds = ups.filter((u) => u.status === 'committed').map((u) => u.id);
  const [committedBa, storeBas, baReg] = await Promise.all([
    (async () => {
      // One row per committed page (every row of a page carries the same BA), ten at a time.
      const out = new Map<string, string>();
      for (let i = 0; i < committedIds.length; i += 10) {
        await Promise.all(
          committedIds.slice(i, i + 10).map(async (id) => {
            // pagination-ok: one row
            const r = await db().from('inventory').select('consultant').eq('company_id', companyId).eq('source_upload_id', id).not('consultant', 'is', null).limit(1).maybeSingle();
            const name = (r.data as {consultant: string | null} | null)?.consultant?.trim();
            if (name) out.set(id, name);
          }),
        );
      }
      return out;
    })().catch((e) => (console.error('flag lines committed BA', e), new Map<string, string>())),
    getStoreBas(companyId).catch((e) => (console.error('flag lines store BAs', e), new Map())),
    getCurrentBas(companyId),
  ]);
  for (const e of exts) heads.set(e.upload_id, {store: e.store?.trim() || null, periodEnd: e.pe && ISO.test(e.pe) ? e.pe.slice(0, 10) : null, ba: e.ba?.trim() || null, bands: cleanBands(e.bands)});

  const batchIds = [...new Set(ups.map((u) => u.batch_id).filter((x): x is string => Boolean(x)))];
  const forms = new Map<string, FormInfo>();
  // pagination-ok: chunks of 100 ids, one row per batch.
  for (const b of await inChunks(batchIds, async (chunk) => {
    const r = await db().from('upload_batches').select('id,store_code,period_end').eq('company_id', companyId).in('id', chunk);
    if (r.error) throw new Error(`upload_batches read failed: ${r.error.message}`);
    return (r.data ?? []) as Array<{id: string; store_code: string | null; period_end: string | null}>;
  }))
    forms.set(b.id, {store: b.store_code, periodEnd: b.period_end});

  const prod = new Map(catalog.map((p) => [p.item_code, itemDisplayName(p.product_line, p.variant, p.item_code)]));
  const storeName = new Map(stores.map((s) => [s.store_code, s.name]));
  const where = (uploadId: string | null) => {
    const pg = uploadId ? pages.get(uploadId) : undefined;
    const form = pg?.batchId ? forms.get(pg.batchId) : undefined;
    const head = uploadId ? heads.get(uploadId) : undefined;
    const store = form?.store ?? head?.store ?? null;
    const periodEnd = form?.periodEnd ?? head?.periodEnd ?? null;
    // The read's own date is often "10/31" (not a date): the BA lookup takes the page sort's date
    // instead, year-checked against the scan, like the review's Period field (owner QA, Dec 1).
    const sortKey = pg ? pg.batchId ?? pg.filename.replace(/ \(page.*$/i, '') : null;
    const lookupEnd = periodEnd ?? (pg ? snapPeriodYear({start: pg.sortStart, end: pg.sortEnd}, sortKey ? scanYear.get(sortKey) ?? null : null).end : null);
    const ba =
      (uploadId ? committedBa.get(uploadId) : undefined) ??
      (pg?.status === 'committed' ? head?.ba ?? null : shownBa({written: head?.ba, storeBas: (store ? storeBas.get(store) : undefined) ?? [], known: baReg.roster, periodEnd: lookupEnd}).name);
    return {pg, ...filePage(pg?.filename, pg?.batchName), store, periodEnd, ba, bands: head?.bands ?? []};
  };

  const lines: FlagLine[] = [];
  for (const m of marks) {
    const w = where(m.upload_id);
    if (!w.pg) continue; // the page was deleted
    if (scope && (!w.store || !scope.includes(w.store))) continue;
    const code = m.item_code && !m.item_code.startsWith('written-in ') ? m.item_code : null;
    lines.push({
      key: `m:${m.id}`,
      source: m.source,
      why: markWhy(m.kind),
      note: m.reason,
      open: m.status === 'open',
      storeCode: w.store,
      storeName: w.store ? (storeName.get(w.store) ?? null) : null,
      ba: w.ba,
      month: w.periodEnd?.slice(0, 7) ?? null,
      itemCode: code ?? (m.item_code ? m.item_code : null),
      product: code ? (prod.get(code) ?? null) : m.item_code ? 'Hand-written, no code read' : 'Whole page',
      uploadId: m.upload_id,
      file: w.file,
      page: w.page,
      pageOf: w.pageOf,
      createdAt: m.created_at,
      id: m.id,
      kind: m.kind,
      uploadStatus: w.pg.status,
      closedAs: m.status === 'open' ? null : 'cleared',
      rowIndex: m.row_index,
      band: m.kind === 'price' && m.status === 'open' && w.pg.status === 'needs_review' ? bandFor(w.bands, m.item_code) : null,
      pickedGroup: m.kind === 'price' && m.status !== 'open' && w.pg.status === 'needs_review' ? pickedBandFor(w.bands, m.item_code) : null,
    });
  }
  for (const c of checks) {
    const w = where(c.source_upload_id);
    lines.push({
      key: `f:${c.id}`,
      source: 'check',
      why: checkWhy(c.kind),
      note: c.status === 'withdrawn' ? withdrawnNote(c.remark, c.closed_by) : c.status === 'disregarded' ? `Disregarded: ${c.disregard_reason ?? 'no reason given'}. It doesn’t count on the BA scorecard.` : c.remark,
      open: c.status === 'open',
      storeCode: c.store_code,
      storeName: storeName.get(c.store_code) ?? null,
      ba: c.consultant ?? w.ba,
      month: c.period_end?.slice(0, 7) ?? null,
      itemCode: c.item_code,
      product: prod.get(c.item_code) ?? null,
      uploadId: w.pg ? c.source_upload_id : null,
      file: w.file,
      page: w.page,
      pageOf: w.pageOf,
      createdAt: c.created_at,
      id: c.id,
      kind: c.kind,
      uploadStatus: w.pg?.status ?? null,
      details: c.details ?? null,
      closedAs: c.status === 'withdrawn' ? 'withdrawn' : c.status === 'disregarded' ? 'disregarded' : c.status === 'open' ? null : 'resolved',
    });
  }
  const inStores = [...new Set(lines.map((l) => l.storeCode).filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
  const months = [...new Set(lines.map((l) => l.month).filter((x): x is string => Boolean(x)))].sort().reverse();
  return {configured: true, lines, stores: inStores.map((code) => ({code, name: storeName.get(code) ?? null})), months};
}
