import 'server-only';
import {nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {COUNTS, linkedCounts, type Counts, type WrittenInRow} from './goldline-written-in';

// Reads and writes for written-in products (p13 written_in_counts; owner QA, Nov 30). Nichido
// project, service role, scoped by company on every call. The actions check roles.

const db = nichidoDb;
const COLS =
  'id,upload_id,name,name_key,written_code,store_code,period_start,period_end,consultant,stockroom,drawer,selling_area,delivery,ending_on_hand,unit_price,pulled_out,status,item_code,link_mode,decided_by,decided_at,created_at';

export type WrittenInStatus = 'open' | 'linked' | 'dismissed';
export type WrittenInEntry = Counts & {
  id: number;
  uploadId: string;
  name: string;
  nameKey: string;
  writtenCode: string | null;
  storeCode: string;
  periodStart: string;
  periodEnd: string;
  consultant: string | null;
  unitPrice: number | null;
  pulledOut: boolean;
  status: WrittenInStatus;
  itemCode: string | null;
  linkMode: 'new' | 'add' | 'keep' | null;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
};

type Row = Record<string, unknown>;
const toEntry = (r: Row): WrittenInEntry => ({
  id: Number(r.id),
  uploadId: String(r.upload_id),
  name: String(r.name),
  nameKey: String(r.name_key),
  writtenCode: (r.written_code as string | null) ?? null,
  storeCode: String(r.store_code),
  periodStart: String(r.period_start),
  periodEnd: String(r.period_end),
  consultant: (r.consultant as string | null) ?? null,
  unitPrice: r.unit_price == null ? null : Number(r.unit_price),
  pulledOut: Boolean(r.pulled_out),
  status: r.status as WrittenInStatus,
  itemCode: (r.item_code as string | null) ?? null,
  linkMode: (r.link_mode as WrittenInEntry['linkMode']) ?? null,
  decidedBy: (r.decided_by as string | null) ?? null,
  decidedAt: (r.decided_at as string | null) ?? null,
  createdAt: String(r.created_at),
  ...(Object.fromEntries(COUNTS.map((k) => [k, r[k] == null ? null : Number(r[k])])) as Counts),
});

/** The page's entries, for a commit to keep earlier decisions (a linked one goes back into the commit). */
export async function writtenInForUpload(companyId: string, uploadId: string): Promise<WrittenInEntry[]> {
  const res = await db().from('written_in_counts').select(COLS).eq('company_id', companyId).eq('upload_id', uploadId); // pagination-ok: one page's write-ins
  if (res.error) throw new Error(`written_in_counts read failed: ${res.error.message}`);
  return (res.data ?? []).map((r) => toEntry(r as Row));
}

/**
 * Keep a page's written-in rows as it's committed. One entry per product per page: counts, price
 * and pull-out follow the latest commit; a decision already made (linked, not a product) stays.
 * An open entry the page no longer has is removed. Saved before the commit itself, so a failed
 * commit can't lose them (the SKU Linking page only lists entries of committed pages).
 */
export async function saveWrittenIn(
  companyId: string,
  uploadId: string,
  at: {storeCode: string; periodStart: string; periodEnd: string; consultant: string | null; by: string | null},
  rows: WrittenInRow[],
): Promise<WrittenInEntry[]> {
  const existing = await writtenInForUpload(companyId, uploadId);
  const keys = new Set(rows.map((r) => r.nameKey));
  const stale = existing.filter((e) => e.status === 'open' && !keys.has(e.nameKey)).map((e) => e.id);
  if (stale.length) {
    const del = await db().from('written_in_counts').delete().eq('company_id', companyId).in('id', stale);
    if (del.error) throw new Error(`written_in_counts clear failed: ${del.error.message}`);
  }
  if (rows.length) {
    const now = new Date().toISOString();
    const up = await db()
      .from('written_in_counts')
      .upsert(
        rows.map((r) => ({
          company_id: companyId,
          upload_id: uploadId,
          name: r.name,
          name_key: r.nameKey,
          written_code: r.writtenCode,
          store_code: at.storeCode,
          period_start: at.periodStart,
          period_end: at.periodEnd,
          consultant: at.consultant,
          stockroom: r.stockroom,
          drawer: r.drawer,
          selling_area: r.selling_area,
          delivery: r.delivery,
          ending_on_hand: r.ending_on_hand,
          unit_price: r.unitPrice,
          pulled_out: r.pulledOut,
          created_by: at.by,
          updated_at: now,
        })),
        {onConflict: 'company_id,upload_id,name_key'},
      );
    if (up.error) throw new Error(`written_in_counts save failed: ${up.error.message}`);
  }
  return writtenInForUpload(companyId, uploadId);
}

export type WrittenInListItem = WrittenInEntry & {filename: string | null};

/** Every entry on a committed page, newest first, with the page it came from. */
export async function listWrittenIn(companyId: string): Promise<WrittenInListItem[]> {
  const rows = await fetchAllRows('written_in_counts', (from, to) =>
    db().from('written_in_counts').select(COLS).eq('company_id', companyId).order('created_at', {ascending: false}).order('id').range(from, to),
  );
  const entries = (rows as Row[]).map(toEntry);
  if (!entries.length) return [];
  const ids = [...new Set(entries.map((e) => e.uploadId))];
  const pages = new Map<string, {status: string; filename: string | null}>();
  for (let i = 0; i < ids.length; i += 100) {
    const res = await db().from('uploads').select('id,status,filename').eq('company_id', companyId).in('id', ids.slice(i, i + 100)); // pagination-ok: ≤100 ids
    if (res.error) throw new Error(`uploads read failed: ${res.error.message}`);
    for (const u of res.data ?? []) pages.set(String(u.id), {status: String(u.status), filename: (u.filename as string | null) ?? null});
  }
  return entries.filter((e) => pages.get(e.uploadId)?.status === 'committed').map((e) => ({...e, filename: pages.get(e.uploadId)?.filename ?? null}));
}

export class WrittenInConflict extends Error {
  constructor(public existing: Counts) {
    super('conflict');
  }
}

async function getEntry(companyId: string, id: number): Promise<WrittenInEntry | null> {
  const res = await db().from('written_in_counts').select(COLS).eq('company_id', companyId).eq('id', id).maybeSingle();
  if (res.error) throw new Error(`written_in_counts read failed: ${res.error.message}`);
  return res.data ? toEntry(res.data as Row) : null;
}

/**
 * Link an entry to a product: its counts become that product's inventory for the entry's store and
 * period (decided Nov 30). When the product already has a count there, `mode` says whether to add
 * the two or keep the existing one; without it, a WrittenInConflict carries the existing count so
 * the page can ask.
 */
export async function linkWrittenIn(companyId: string, id: number, itemCode: string, mode: 'add' | 'keep' | null, by: string | null): Promise<WrittenInEntry> {
  const e = await getEntry(companyId, id);
  if (!e) throw new Error('not_found');
  if (e.status === 'linked') throw new Error('already_linked');
  const inv = await db()
    .from('inventory')
    .select(`id,${COUNTS.join(',')},extra`)
    .eq('company_id', companyId)
    .eq('store_code', e.storeCode)
    .eq('item_code', itemCode)
    .eq('period_start', e.periodStart)
    .eq('period_end', e.periodEnd)
    .maybeSingle();
  if (inv.error) throw new Error(`inventory read failed: ${inv.error.message}`);
  const existing = inv.data ? (Object.fromEntries(COUNTS.map((k) => [k, (inv.data as unknown as Row)[k] == null ? null : Number((inv.data as unknown as Row)[k])])) as Counts) : null;
  if (existing && !mode) throw new WrittenInConflict(existing);
  const used: 'new' | 'add' | 'keep' = existing ? (mode as 'add' | 'keep') : 'new';
  const counts = linkedCounts(existing, e, used);
  const extra = {...(((inv.data as unknown as Row | null)?.extra as Record<string, number | null> | null) ?? {}), written_in: 1, ...(e.pulledOut ? {pulled_out: 1} : {}), ...(e.unitPrice && used === 'new' ? {unit_price: e.unitPrice} : {})};
  if (used === 'new') {
    const ins = await db().from('inventory').insert({
      company_id: companyId,
      store_code: e.storeCode,
      item_code: itemCode,
      period_start: e.periodStart,
      period_end: e.periodEnd,
      consultant: e.consultant,
      ...counts,
      extra,
      source_upload_id: e.uploadId,
    });
    if (ins.error) throw new Error(`inventory write failed: ${ins.error.message}`);
  } else if (used === 'add') {
    const upd = await db().from('inventory').update({...counts, extra}).eq('company_id', companyId).eq('id', (inv.data as unknown as Row).id as number);
    if (upd.error) throw new Error(`inventory write failed: ${upd.error.message}`);
  }
  const now = new Date().toISOString();
  const res = await db()
    .from('written_in_counts')
    .update({status: 'linked', item_code: itemCode, link_mode: used, decided_by: by, decided_at: now, updated_at: now})
    .eq('company_id', companyId)
    .eq('id', id)
    .select(COLS)
    .single();
  if (res.error) throw new Error(`written_in_counts update failed: ${res.error.message}`);
  return toEntry(res.data as Row);
}

/** "Not a product" (a note the reader took for a row), or back to waiting. Never touches Inventory. */
export async function setWrittenInStatus(companyId: string, id: number, status: 'open' | 'dismissed', by: string | null): Promise<WrittenInEntry> {
  const e = await getEntry(companyId, id);
  if (!e) throw new Error('not_found');
  if (e.status === 'linked') throw new Error('already_linked');
  const now = new Date().toISOString();
  const res = await db()
    .from('written_in_counts')
    .update({status, decided_by: status === 'open' ? null : by, decided_at: status === 'open' ? null : now, updated_at: now})
    .eq('company_id', companyId)
    .eq('id', id)
    .select(COLS)
    .single();
  if (res.error) throw new Error(`written_in_counts update failed: ${res.error.message}`);
  return toEntry(res.data as Row);
}
