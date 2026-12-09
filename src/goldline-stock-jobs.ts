import 'server-only';
import {unstable_cache} from 'next/cache';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {glTags} from './goldline-ref-data';
import {lineState, runCycle} from './goldline-restock';
import {manilaDate} from './goldline-supply';
import {stepCounts, type StockJobs} from './goldline-steps';
import {stockOnHand} from './goldline-stock-value';

// The stock to-dos, counted once (Dec 9 first-glance plan, P0). Overview's Needs you, the drawer,
// the Count › Decide › Ship › Receive strip and the Action feed all read these, so a number never
// differs between two pages:
// - scans: scan pages waiting for review (Count)
// - toDecide: this half month's suggested lines nobody has decided yet (Decide)
// - readyToSend: approved lines with no purchase order yet (Ship)
// - onTheWay: PO lines not received yet; toRecord: POs with a line that has arrived and isn't recorded (Receive)
// Cached a minute per company and store scope, dropped by any stock write (glTags.stock) or upload.

export {type StockJobs} from './goldline-steps';
export const NO_JOBS: StockJobs = {scans: 0, sendToday: 0, toDecide: 0, decideStores: 0, readyToSend: 0, onTheWay: 0, toRecord: 0, toRecordLines: 0};

type RecRow = {id: string; store_code: string; suggested: number | null; holds: string[] | null; decision: string; final_qty: number | null};
type PoLineRow = {id: string; po_id: string; recommendation_id: string | null; received_qty: number | null; shipments: {arrives_on: string | null} | Array<{arrives_on: string | null}> | null};
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export async function stockJobs(companyId: string, scope: string[] | null): Promise<StockJobs> {
  if (!nichidoConfigured()) return NO_JOBS;
  // Check's number is Inventory's own Send today, from the same cached board as Overview's Stock on hand.
  const [jobs, board] = await Promise.all([countJobs(companyId, scope), stockOnHand(companyId, scope).catch(() => null)]);
  return {...jobs, sendToday: board?.sendToday ?? 0};
}

async function countJobs(companyId: string, scope: string[] | null): Promise<StockJobs> {
  return unstable_cache(
    async (): Promise<StockJobs> => {
      const db = nichidoDb();
      const today = manilaDate();
      const scans = db
        .from('uploads')
        .select('id', {count: 'exact', head: true}) // pagination-ok: count-only head request
        .eq('company_id', companyId)
        .eq('status', 'needs_review')
        .then((r) => (r.error ? 0 : (r.count ?? 0)));
      // pagination-ok: one row by (company_id, cycle), unique.
      const run = db.from('restock_runs').select('id').eq('company_id', companyId).eq('cycle', runCycle(today)).maybeSingle();
      const [scanCount, runRes, pos] = await Promise.all([
        scans,
        run,
        fetchAllRows('purchase_orders', (from, to) => {
          let q = db.from('purchase_orders').select('id,store_code').eq('company_id', companyId); // pagination-ok: paged by fetchAllRows (.range below)
          if (scope) q = q.in('store_code', scope);
          return q.order('id').range(from, to);
        }) as unknown as Promise<Array<{id: string; store_code: string}>>,
      ]);
      const runId = (runRes.data as {id: string} | null)?.id ?? null;

      const recs: RecRow[] = runId
        ? ((await fetchAllRows('recommendations', (from, to) => {
            let q = db.from('recommendations').select('id,store_code,suggested,holds,decision,final_qty').eq('company_id', companyId).eq('run_id', runId); // pagination-ok: paged by fetchAllRows (.range below)
            if (scope) q = q.in('store_code', scope);
            return q.order('id').range(from, to);
          })) as unknown as RecRow[])
        : [];
      const lines: PoLineRow[] = [];
      const ids = pos.map((p) => p.id);
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        lines.push(
          ...((await fetchAllRows('po_lines', (from, to) =>
            db.from('po_lines').select('id,po_id,recommendation_id,received_qty,shipments(arrives_on)').eq('company_id', companyId).in('po_id', chunk).order('id').range(from, to), // pagination-ok: paged by fetchAllRows (.range below)
          )) as unknown as PoLineRow[]),
        );
      }
      return stepCounts({
        scans: scanCount,
        recs: recs.map((r) => ({id: r.id, storeCode: r.store_code, state: lineState({suggested: r.suggested, holds: (r.holds ?? []) as never}), decision: r.decision, finalQty: r.final_qty})),
        poLines: lines.map((l) => ({poId: l.po_id, recommendationId: l.recommendation_id, received: l.received_qty != null, arrivesOn: one(l.shipments)?.arrives_on ?? null})),
        today,
      });
    },
    ['gl-stock-jobs', 'v3', companyId, scope ? [...scope].sort().join(',') : 'all'],
    {tags: [glTags.stock(companyId), glTags.uploads(companyId)], revalidate: 60},
  )();
}
