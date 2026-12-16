import 'server-only';
import {nichidoConfigured, nichidoDb} from './nichido-client';
import {fetchAllRows} from './pos-fetch-paginate';
import {salesUnits} from './goldline-sales-units';
import {
  DEFAULT_SETTINGS,
  HALF_MONTH_CLOSE,
  halfMonthStops,
  monthBounds,
  monthlyChecks,
  rowFindings,
  withdrawnBy,
  type Adjustment,
  type CellMark,
  type CheckSettings,
  type CountRow,
  type Finding,
  type FlagCause,
  type MarkedRow,
  type MonthCheck,
} from './goldline-checks';
import {receiptsByMonth} from './goldline-po';

// Runs the P2 checks over committed counts and keeps `flags` in step (F6, F7):
//   * a new finding opens a flag
//   * an open flag whose finding is still there gets fresh numbers
//   * an open flag whose finding is gone (a corrected count, a logged adjustment, a
//     newly linked SKU) is marked 'resolved': the data changed since, but it still counts
//   * a resolved flag whose finding comes back opens again
// There's no checked or dismissed, and no admin step: every flag Coop raises counts
// against the BA for good (Oct 26).
// An admin's remark is kept through every re-run. Re-running is safe; flags are unique
// per kind, store, item and period.

const db = nichidoDb;

// 'withdrawn' (Nov 27): closed because its page was reopened for review. Unlike 'resolved' it does
// NOT count against the BA; re-committing re-runs the checks, so a real problem opens again.
// A sales check whose month turned out to have forms for only part of it closes the same way (Dec 16,
// closed_by HALF_MONTH_CLOSE).
// 'disregarded' (Dec 1): an admin looked at the form and took it off the BA's scorecard, with a
// reason. Check runs never reopen it; only "Count it again" does.
export type FlagStatus = 'open' | 'resolved' | 'withdrawn' | 'disregarded';
export type MonthCoverage = {month: string; match: number; flag: number; baseline: number; waiting_count: number; waiting_sales: number; unlinked: number; not_counted: number};
export type ChecksRun = {opened: number; updated: number; resolved: number; withdrawn?: number; months: MonthCheck[]};

type StoredFlag = {id: string; kind: string; cause: string; store_code: string; item_code: string; period_start: string; period_end: string; status: FlagStatus; consultant: string | null; source_upload_id: string | null; details: unknown};

const fkey = (f: {kind: string; store_code: string; item_code: string; period_start: string; period_end: string}) =>
  `${f.kind}|${f.store_code}|${f.item_code}|${f.period_start}|${f.period_end}`;

/** Stable JSON (sorted keys) so stored jsonb and fresh details compare equal. */
const stable = (v: unknown): string =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
    : Array.isArray(v)
      ? `[${v.map(stable).join(',')}]`
      : JSON.stringify(v ?? null);
const sameFlag = (prev: StoredFlag, f: Finding) =>
  prev.cause === f.cause &&
  (prev.consultant ?? null) === (f.consultant ?? null) && (prev.source_upload_id ?? null) === (f.source_upload_id ?? null) && stable(prev.details) === stable(f.details);

export async function getCheckSettings(companyId: string): Promise<CheckSettings> {
  const res = await db().from('check_settings').select('gap_min_units,gap_pct').eq('company_id', companyId).maybeSingle();
  if (res.error || !res.data) return DEFAULT_SETTINGS;
  return {gapMinUnits: Number(res.data.gap_min_units), gapPct: Number(res.data.gap_pct)};
}

/** Everything the checks read, for the given stores (all counted stores when omitted). */
async function loadInputs(companyId: string, stores?: string[]) {
  const supa = db();
  const counts = (await fetchAllRows('inventory', (from, to) => {
    let q = supa
      .from('inventory') // pagination-ok: paged by fetchAllRows (.range below)
      .select('store_code,item_code,period_start,period_end,stockroom,drawer,selling_area,delivery,ending_on_hand,consultant,source_upload_id,form_version,extra')
      .eq('company_id', companyId);
    if (stores) q = q.in('store_code', stores);
    return q.order('id').range(from, to);
  })) as unknown as CountRow[];
  const counted = [...new Set(counts.map((c) => c.store_code))];
  if (!counted.length) return {counts, counted, adjustments: [], marked: [], products: [], sales: [], salesMonths: new Set<string>(), receipts: new Map<string, number>(), settings: DEFAULT_SETTINGS};

  const months = [...new Set(counts.map((c) => c.period_end.slice(0, 7)))].sort();
  const uploadIds = [...new Set(counts.map((c) => c.source_upload_id).filter((u): u is string => !!u))];
  const [adjustments, received, products, settings, extractions] = await Promise.all([
    fetchAllRows('adjustments', (from, to) =>
      supa.from('adjustments').select('store_code,item_code,period_end,qty').eq('company_id', companyId).in('store_code', counted).order('id').range(from, to),
    ) as unknown as Promise<Adjustment[]>,
    // What arrived on purchase orders (F12): it counts as delivered over the form's column.
    fetchAllRows('po_lines', (from, to) =>
      supa
        .from('po_lines') // pagination-ok: paged by fetchAllRows (.range below)
        .select('store_code,item_code,received_qty,received_on')
        .eq('company_id', companyId)
        .in('store_code', counted)
        .not('received_qty', 'is', null)
        .gte('received_on', `${months[0]}-01`)
        .order('id')
        .range(from, to),
    ) as unknown as Promise<Array<{store_code: string; item_code: string; received_qty: number; received_on: string}>>,
    fetchAllRows('products', (from, to) =>
      supa.from('products').select('item_code,sku_code').eq('company_id', companyId).order('item_code').range(from, to),
    ) as unknown as Promise<Array<{item_code: string; sku_code: string | null}>>,
    getCheckSettings(companyId),
    // Only the scans behind the counts being checked (cell marks, F3), not every scan ever.
    (async () => {
      const out: Array<{upload_id: string; rows: unknown}> = [];
      for (let i = 0; i < uploadIds.length; i += 100) {
        const chunk = uploadIds.slice(i, i + 100);
        out.push(
          ...((await fetchAllRows('extractions', (from, to) =>
            supa.from('extractions').select('upload_id,rows').eq('company_id', companyId).eq('status', 'confirmed').in('upload_id', chunk).order('id').range(from, to),
          )) as unknown as Array<{upload_id: string; rows: unknown}>),
        );
      }
      return out;
    })(),
  ]);

  // POS units only for counted stores and the months they were counted in.
  const sales: SaleRow[] = await salesUnits(companyId, {fromStart: `${months[0]}-01`, stores: counted});
  // A store has POS data for a month only when it has whole-month rows for it (a Watsons
  // file, or a CSV covering the 1st to the last day). Partial-period CSVs don't count.
  const wholeMonth = sales.filter((r) => {
    const b = monthBounds(r.period_start.slice(0, 7));
    return r.period_start === b.start && r.period_end === b.end;
  });
  const salesMonths = new Set(wholeMonth.map((r) => `${r.store_code}|${r.period_start.slice(0, 7)}`));

  // Cells the scan reader marked (F3), from confirmed pages, tied to the counted row.
  const countAt = new Map(counts.map((c) => [`${c.source_upload_id}|${c.item_code}`, c]));
  const marked: MarkedRow[] = [];
  for (const e of extractions) {
    const page = e.rows as {rows?: Array<{item_code?: string; marks?: CellMark[]}>} | null;
    for (const r of page?.rows ?? []) {
      if (!r.item_code || !r.marks?.length) continue;
      const c = countAt.get(`${e.upload_id}|${r.item_code}`);
      if (c) marked.push({store_code: c.store_code, item_code: c.item_code, period_start: c.period_start, period_end: c.period_end, upload_id: e.upload_id, marks: r.marks});
    }
  }
  const receipts = receiptsByMonth(received.map((r) => ({storeCode: r.store_code, itemCode: r.item_code, qty: r.received_qty, receivedOn: r.received_on})));
  return {counts, counted, adjustments, marked, products, sales: wholeMonth, salesMonths, receipts, settings};
}

/** POS units per store, item and month, through the Watsons SKU links. */
type SaleRow = {store_code: string; sku_code: string; period_start: string; period_end: string; units: number | null};
function posIndex(products: Array<{item_code: string; sku_code: string | null}>, sales: SaleRow[]) {
  const itemBySku = new Map(products.filter((p) => p.sku_code?.trim()).map((p) => [p.sku_code!.trim(), p.item_code]));
  const pos = new Map<string, number>();
  for (const s of sales) {
    const item = itemBySku.get(s.sku_code);
    if (!item) continue;
    const k = `${s.store_code}|${item}|${s.period_start.slice(0, 7)}`;
    pos.set(k, (pos.get(k) ?? 0) + (Number(s.units) || 0));
  }
  return {linked: new Set(itemBySku.values()), posSold: (store: string, item: string, month: string) => pos.get(`${store}|${item}|${month}`)};
}

/** Run the checks for some stores (all counted stores when omitted) and sync `flags`. */
export async function runChecks(companyId: string, stores?: string[], opts: {withdrawFor?: string; by?: string | null} = {}): Promise<ChecksRun> {
  if (!nichidoConfigured()) return {opened: 0, updated: 0, resolved: 0, months: []};
  const supa = db();
  const inp = await loadInputs(companyId, stores);
  // Flags are synced for the stores asked about (even ones whose counts were all deleted,
  // so their flags resolve), or for every counted store.
  const flagStores = stores ?? inp.counted;
  if (!flagStores.length) return {opened: 0, updated: 0, resolved: 0, months: []};

  const idx = posIndex(inp.products, inp.sales);
  const monthly = monthlyChecks({counts: inp.counts, adjustments: inp.adjustments, posSold: idx.posSold, salesMonths: inp.salesMonths, linked: idx.linked, settings: inp.settings, receipts: inp.receipts});
  const findings: Finding[] = [...rowFindings(inp.counts, inp.marked), ...monthly.findings];

  const existing = (await fetchAllRows('flags', (from, to) =>
    supa
      .from('flags')
      .select('id,kind,cause,store_code,item_code,period_start,period_end,status,consultant,source_upload_id,details')
      .eq('company_id', companyId)
      .in('store_code', flagStores)
      .order('id')
      .range(from, to),
  )) as unknown as StoredFlag[];
  const byKey = new Map(existing.map((f) => [fkey(f), f]));
  const now = new Date().toISOString();

  const inserts: Array<Record<string, unknown>> = [];
  let updated = 0;
  const seen = new Set<string>();
  for (const f of findings) {
    const k = fkey(f);
    seen.add(k);
    const prev = byKey.get(k);
    // A disregarded flag stays disregarded: an admin decided it (Dec 1). Its numbers stay as decided.
    if (prev?.status === 'disregarded') continue;
    const fields = {cause: f.cause, consultant: f.consultant, source_upload_id: f.source_upload_id, details: f.details, updated_at: now};
    if (!prev) inserts.push({company_id: companyId, kind: f.kind, store_code: f.store_code, item_code: f.item_code, period_start: f.period_start, period_end: f.period_end, ...fields});
    else if (prev.status === 'resolved' || prev.status === 'withdrawn' || (prev.status === 'open' && !sameFlag(prev, f))) {
      // Still there (or back again after it cleared): refresh the numbers, keep it open.
      const res = await supa
        .from('flags')
        .update({...fields, status: 'open', closed_at: null, closed_by: null})
        .eq('id', prev.id);
      if (res.error) throw new Error(`flag update failed: ${res.error.message}`);
      updated++;
    }
  }
  for (let i = 0; i < inserts.length; i += 500) {
    const res = await supa.from('flags').insert(inserts.slice(i, i + 500));
    if (res.error) throw new Error(`flag insert failed: ${res.error.message}`);
  }
  const stopped = existing.filter((f) => f.status === 'open' && !seen.has(fkey(f)));
  // A reopened page's own checks are withdrawn (they don't count against the BA); any other check
  // that stopped firing is resolved (it still counts: the form was wrong when written).
  const reopened = opts.withdrawFor ? withdrawnBy(stopped, opts.withdrawFor) : [];
  // Nor do sales checks whose month only has forms for part of it: they were never a fair comparison.
  const halfMonth = halfMonthStops(stopped, monthly.months).filter((id) => !reopened.includes(id));
  const withdrawn = [...reopened, ...halfMonth];
  for (const [ids, by] of [[reopened, opts.by ?? 'coop'], [halfMonth, HALF_MONTH_CLOSE]] as const) {
    for (let i = 0; i < ids.length; i += 200) {
      const res = await supa
        .from('flags')
        .update({status: 'withdrawn', closed_at: now, closed_by: by, updated_at: now})
        .in('id', ids.slice(i, i + 200));
      if (res.error) throw new Error(`flag withdraw failed: ${res.error.message}`);
    }
  }
  const gone = stopped.map((f) => f.id).filter((id) => !withdrawn.includes(id));
  for (let i = 0; i < gone.length; i += 200) {
    const res = await supa
      .from('flags')
      .update({status: 'resolved', closed_at: now, closed_by: 'coop', updated_at: now})
      .in('id', gone.slice(i, i + 200));
    if (res.error) throw new Error(`flag resolve failed: ${res.error.message}`);
  }
  return {opened: inserts.length, updated, resolved: gone.length, withdrawn: withdrawn.length, months: monthly.months};
}

/** Read-only: the month-by-month form vs. sales picture (for coverage on the flags page). */
export async function monthCoverage(companyId: string): Promise<MonthCoverage[]> {
  if (!nichidoConfigured()) return [];
  const inp = await loadInputs(companyId);
  if (!inp.counted.length) return [];
  const idx = posIndex(inp.products, inp.sales);
  const {months} = monthlyChecks({counts: inp.counts, adjustments: inp.adjustments, posSold: idx.posSold, salesMonths: inp.salesMonths, linked: idx.linked, settings: inp.settings, receipts: inp.receipts});
  const by = new Map<string, MonthCoverage>();
  for (const m of months) {
    const r = by.get(m.month) ?? {month: m.month, match: 0, flag: 0, baseline: 0, waiting_count: 0, waiting_sales: 0, unlinked: 0, not_counted: 0};
    r[m.state]++;
    by.set(m.month, r);
  }
  return [...by.values()].sort((a, b) => b.month.localeCompare(a.month));
}

export type {FlagCause};
