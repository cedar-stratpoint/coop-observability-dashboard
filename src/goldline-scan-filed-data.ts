import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {batchLinks} from './goldline-data';
import {dropOf} from './upload-drops';
import {uploadSource} from './goldline-upload-groups';
import {monthBounds, monthCoverage, scanFiledFrom, type MonthCount, type ScanFiledSummary} from './goldline-scan-filed';
import {knownStores} from './goldline-store-registry';
import {titleName} from './goldline-ui';

// Gathers what "Scan filed" needs after a commit: every page of the upload's drop (the batch it
// came in, plus batches split from it by store sorting), the inventory rows its committed pages
// hold, and this reviewer's corrections on them. Company-scoped on every read. Null when the
// upload isn't part of a batched scan, or something in it is still waiting for review.

const db = nichidoDb;

async function inChunks<T>(ids: string[], read: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 100) out.push(...(await read(ids.slice(i, i + 100))));
  return out;
}

/** After one page's commit: the summary for the scan that page belongs to. */
export async function scanFiledSummary(companyId: string, uploadId: string, reviewer: string | null): Promise<ScanFiledSummary | null> {
  if (!nichidoConfigured()) return null;
  const me = await db().from('uploads').select('batch_id').eq('company_id', companyId).eq('id', uploadId).maybeSingle();
  const batchId = (me.data?.batch_id as string | null) ?? null;
  return batchId ? scanFiledForBatch(companyId, batchId, reviewer) : null;
}

/** The summary for the scan a batch belongs to (any batch of the drop: "Commit all" passes the drop). */
export async function scanFiledForBatch(companyId: string, batchId: string, reviewer: string | null): Promise<ScanFiledSummary | null> {
  if (!nichidoConfigured()) return null;

  const links = await batchLinks(companyId);
  const drops = dropOf(links);
  const drop = drops.get(batchId) ?? batchId;
  const batchIds = links.filter((b) => (drops.get(b.id) ?? b.id) === drop).map((b) => b.id);
  if (!batchIds.includes(batchId)) batchIds.push(batchId);

  const pages = await inChunks(batchIds, async (chunk) => {
    const rows = await fetchAllRows('uploads', (from, to) =>
      db().from('uploads').select('id,filename,status,batch_name').eq('company_id', companyId).in('batch_id', chunk).order('id').range(from, to),
    );
    return rows as unknown as Array<{id: string; filename: string; status: string; batch_name: string | null}>;
  });
  // Cheap exit before the heavier reads: a page still open (copies resolved to their best
  // outcome) or nothing committed means the scan isn't filed.
  if (!scanFiledFrom({name: '', pages, inventory: [], fixes: 0})) return null;

  const committedIds = pages.filter((p) => p.status === 'committed').map((p) => p.id);
  const [inventory, fixes] = await Promise.all([
    inChunks(committedIds, async (chunk) => {
      const rows = await fetchAllRows('inventory', (from, to) =>
        db().from('inventory').select('source_upload_id,store_code,period_start').eq('company_id', companyId).in('source_upload_id', chunk).order('id').range(from, to),
      );
      return rows as unknown as Array<{source_upload_id: string | null; store_code: string; period_start: string}>;
    }),
    reviewer
      ? inChunks(committedIds, async (chunk) => {
          const r = await db()
            .from('review_corrections')
            .select('id', {count: 'exact', head: true})
            .eq('company_id', companyId)
            .eq('reviewer', reviewer)
            .in('upload_id', chunk);
          return [r.count ?? 0];
        }).then((counts) => counts.reduce((n, c) => n + c, 0)).catch(() => 0) // no p11 table yet: no fixes line
      : Promise.resolve(0),
  ]);

  const first = pages[0];
  const name = pages.find((p) => p.batch_name?.trim())?.batch_name?.trim() || uploadSource(first?.filename ?? '');
  const summary = scanFiledFrom({name, pages, inventory, fixes});
  if (!summary) return null;
  const monthCount = summary.month ? await monthCounted(companyId, summary.month).catch((e) => (console.error('monthCounted', e), null)) : null;
  return {...summary, dropId: drop, monthCount};
}

/** P4: the month against its BA stores (owner rule Nov 30). Null when no store had a BA then. */
export async function monthCounted(companyId: string, month: string): Promise<MonthCount | null> {
  const {start, end} = monthBounds(month);
  const assigned = await db()
    .from('store_bas')
    .select('store_code')
    .eq('company_id', companyId)
    .lte('started_on', end)
    .or(`ended_on.is.null,ended_on.gte.${start}`)
    .limit(1000); // pagination-ok: a handful of BA stores; far under the cap
  if (assigned.error) throw new Error(assigned.error.message);
  const expected = [...new Set((assigned.data ?? []).map((r) => String(r.store_code).trim()).filter(Boolean))];
  if (!expected.length) return null;
  const counted = new Set<string>();
  for (const code of expected) {
    const r = await db()
      .from('inventory')
      .select('id', {count: 'exact', head: true})
      .eq('company_id', companyId)
      .eq('store_code', code)
      .gte('period_start', start)
      .lte('period_start', end);
    if (r.error) throw new Error(r.error.message);
    if ((r.count ?? 0) > 0) counted.add(code);
  }
  const names = new Map((await knownStores(companyId).catch(() => [])).map((s) => [s.code, s.name]));
  return monthCoverage(month, expected, counted, (c) => {
    const n = names.get(c);
    return n ? titleName(n) : null;
  });
}

/** P4: one reviewer's answer for one scan drop (a second tap changes it). */
export async function saveScanPulse(companyId: string, dropId: string, reviewer: string, answer: 'smooth' | 'okay' | 'rough', pages: number | null): Promise<void> {
  const r = await db()
    .from('scan_pulse')
    .upsert({company_id: companyId, drop_id: dropId, reviewer, answer, pages, updated_at: new Date().toISOString()}, {onConflict: 'company_id,drop_id,reviewer'});
  if (r.error) throw new Error(r.error.message);
}
