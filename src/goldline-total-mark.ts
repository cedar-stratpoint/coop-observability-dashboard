import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {getExtraction, getUpload} from './goldline-data';
import {committedRowsFor} from './goldline-reopen-data';
import {countedValue, totalGap, totalMarkReason} from './goldline-total-check';

// "Paper total doesn't match" (Nov 29): one page-level review mark on a COMMITTED page whose
// written total (extractions.rows.form_total) is more than ₱1 from Coop's value of its committed
// counts (each count × the price it was committed at, else the catalog price). Re-synced when the
// total is saved, on commit and on reopen; a page in review, a match, or no total clears it. A
// review mark never counts against the BA. Never throws: a failed sync only logs.

export async function syncTotalMark(companyId: string, uploadId: string, by: string | null): Promise<void> {
  if (!nichidoConfigured()) return;
  try {
    const db = nichidoDb();
    const clear = async () => {
      const del = await db.from('review_marks').delete().eq('company_id', companyId).eq('upload_id', uploadId).eq('kind', 'total');
      if (del.error) throw new Error(del.error.message);
    };
    const upload = await getUpload(companyId, uploadId);
    if (!upload || upload.kind !== 'inventory_pdf' || upload.status !== 'committed') return await clear();
    // The typed total wins; else Coop's own reading of the TOTAL box (Dec 16).
    const data = (await getExtraction(companyId, uploadId))?.data;
    const paper = data?.form_total ?? data?.paper_total;
    if (paper == null) return await clear();
    const rows = await committedRowsFor(companyId, uploadId);
    if (!rows.length) return await clear();
    const codes = [...new Set(rows.map((r) => r.item_code))];
    const prices = new Map<string, number>();
    for (let i = 0; i < codes.length; i += 200) {
      const res = await db
        .from('products') // pagination-ok: ≤200 codes of one page, one row each
        .select('item_code,unit_price')
        .eq('company_id', companyId)
        .in('item_code', codes.slice(i, i + 200));
      if (res.error) throw new Error(res.error.message);
      for (const p of res.data ?? []) if (p.unit_price != null) prices.set(p.item_code as string, Number(p.unit_price));
    }
    const stamped = new Map(rows.map((r) => [r.item_code, typeof r.extra?.unit_price === 'number' ? r.extra.unit_price : null]));
    const coop = countedValue(rows, (code) => stamped.get(code) ?? prices.get(code) ?? null);
    if (totalGap(coop, paper).state === 'match') return await clear();
    await clear();
    const ins = await db
      .from('review_marks')
      .insert({company_id: companyId, upload_id: uploadId, item_code: null, row_index: null, kind: 'total', source: 'reviewer', reason: totalMarkReason(coop, paper), created_by: by});
    if (ins.error) throw new Error(ins.error.message);
  } catch (e) {
    console.error('total mark sync skipped', uploadId, e instanceof Error ? e.message : e);
  }
}
