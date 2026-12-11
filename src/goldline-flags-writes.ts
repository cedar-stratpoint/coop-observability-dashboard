import 'server-only';
import {nichidoDb} from './nichido-client';
import {runChecks, type FlagStatus} from './goldline-checks-data';

// Writes behind the flag queue (F7) and adjustments (F5): remark on a flag (it never
// changes the count), log stock that left without a sale, and re-run the store's checks
// after every adjustment so the next start is right.
// Store-scoped roles pass their scope; anything outside it is refused.

const db = nichidoDb;

export type AdjustmentReason = 'pull_out' | 'damage' | 'loss';

export class FlagError extends Error {}

async function flagFor(companyId: string, id: string, scope: string[] | null) {
  const res = await db()
    .from('flags')
    .select('id,store_code,item_code,period_start,period_end,status,disregarded_from')
    .eq('company_id', companyId)
    .eq('id', id)
    .maybeSingle();
  if (res.error) throw new Error(res.error.message);
  if (!res.data) throw new FlagError('That flag no longer exists.');
  if (scope && !scope.includes(res.data.store_code)) throw new FlagError(`Store ${res.data.store_code} is outside your access.`);
  return res.data as {
    id: string;
    store_code: string;
    item_code: string;
    period_start: string;
    period_end: string;
    status: FlagStatus;
  };
}

/**
 * Add or replace an admin's remark on a flag. A remark never changes the count: every
 * flag Coop raises counts against the BA (Oct 26, no approve or dismiss step).
 */
export async function remarkFlag(companyId: string, scope: string[] | null, input: {id: string; remark: string; by: string | null}) {
  await flagFor(companyId, input.id, scope);
  const res = await db()
    .from('flags')
    .update({remark: input.remark, remark_by: input.by, remarked_at: new Date().toISOString(), updated_at: new Date().toISOString()})
    .eq('company_id', companyId)
    .eq('id', input.id);
  if (res.error) throw new Error(`remark failed: ${res.error.message}`);
}

/**
 * Disregard one of Coop's checks (owner QA, Dec 1): it stops counting on the BA scorecard. The
 * reason, who and when are kept; "Count it again" (restoreFlag) puts it back as it was. Only an
 * open or resolved check can be disregarded (a withdrawn one already doesn't count).
 */
export async function disregardFlag(companyId: string, scope: string[] | null, input: {id: string; reason: string; by: string | null}) {
  const f = await flagFor(companyId, input.id, scope);
  if (f.status === 'disregarded') throw new FlagError('This flag is already disregarded.');
  if (f.status === 'withdrawn') throw new FlagError('This flag no longer counts: its page was reopened.');
  const now = new Date().toISOString();
  const res = await db()
    .from('flags')
    .update({status: 'disregarded', disregarded_from: f.status, disregarded_by: input.by, disregarded_at: now, disregard_reason: input.reason, updated_at: now})
    .eq('company_id', companyId)
    .eq('id', input.id)
    .eq('status', f.status);
  if (res.error) throw new Error(`disregard failed: ${res.error.message}`);
}

/** Count a disregarded flag again, with the status it had before. The reason stays on record. */
export async function restoreFlag(companyId: string, scope: string[] | null, input: {id: string}) {
  const f = await flagFor(companyId, input.id, scope);
  if (f.status !== 'disregarded') throw new FlagError('This flag already counts.');
  const back = (f as {disregarded_from?: string | null}).disregarded_from === 'resolved' ? 'resolved' : 'open';
  const res = await db()
    .from('flags')
    .update({status: back, disregarded_from: null, updated_at: new Date().toISOString()})
    .eq('company_id', companyId)
    .eq('id', input.id)
    .eq('status', 'disregarded');
  if (res.error) throw new Error(`restore failed: ${res.error.message}`);
}

/** Log stock that left without a sale (F5), then re-run that store's checks. */
export async function addAdjustment(
  companyId: string,
  scope: string[] | null,
  input: {
    store: string;
    item: string;
    periodStart: string;
    periodEnd: string;
    reason: AdjustmentReason;
    qty: number;
    note: string | null;
    by: string | null;
    flagId?: string | null;
  },
  rerun = true,
): Promise<void> {
  if (scope && !scope.includes(input.store)) throw new FlagError(`Store ${input.store} is outside your access.`);
  const supa = db();
  const [store, item] = await Promise.all([
    supa.from('stores').select('store_code').eq('company_id', companyId).eq('store_code', input.store).maybeSingle(),
    supa.from('products').select('item_code').eq('company_id', companyId).eq('item_code', input.item).maybeSingle(),
  ]);
  if (!store.data) throw new FlagError(`Store ${input.store} isn’t in the store list.`);
  if (!item.data) throw new FlagError(`Item ${input.item} isn’t in the catalog.`);
  const res = await supa.from('adjustments').insert({
    company_id: companyId,
    store_code: input.store,
    item_code: input.item,
    period_start: input.periodStart,
    period_end: input.periodEnd,
    reason: input.reason,
    qty: input.qty,
    note: input.note,
    created_by: input.by,
    source_flag_id: input.flagId ?? null,
  });
  if (res.error) throw new Error(`adjustment failed: ${res.error.message}`);
  if (rerun) await runChecks(companyId, [input.store]);
}

/**
 * Log the stock behind a sales-gap flag as a pull-out, damage or loss, keep the remark on
 * the flag, then re-run the store's checks so next month starts from the right number.
 * The flag keeps counting against the BA either way (Oct 26).
 */
export async function logLossFromFlag(
  companyId: string,
  scope: string[] | null,
  input: {
    id: string;
    reason: AdjustmentReason;
    qty: number;
    remark: string;
    by: string | null;
  },
): Promise<void> {
  const f = await flagFor(companyId, input.id, scope);
  await addAdjustment(
    companyId,
    scope,
    {
      store: f.store_code,
      item: f.item_code,
      periodStart: f.period_start,
      periodEnd: f.period_end,
      reason: input.reason,
      qty: input.qty,
      note: input.remark,
      by: input.by,
      flagId: input.id,
    },
    false,
  );
  await remarkFlag(companyId, scope, {id: input.id, remark: input.remark, by: input.by});
  await runChecks(companyId, [f.store_code]);
}

export async function deleteAdjustment(companyId: string, scope: string[] | null, id: string): Promise<void> {
  const supa = db();
  const a = await supa.from('adjustments').select('store_code').eq('company_id', companyId).eq('id', id).maybeSingle();
  if (a.error) throw new Error(a.error.message);
  if (!a.data) throw new FlagError('That adjustment no longer exists.');
  if (scope && !scope.includes(a.data.store_code)) throw new FlagError(`Store ${a.data.store_code} is outside your access.`);
  const res = await supa.from('adjustments').delete().eq('company_id', companyId).eq('id', id);
  if (res.error) throw new Error(`delete failed: ${res.error.message}`);
  await runChecks(companyId, [a.data.store_code]);
}
