'use server';

import {revalidatePath} from 'next/cache';
import {auth} from '@/auth';
import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {runChecks} from '@/src/goldline-checks-data';
import {addAdjustment, deleteAdjustment, disregardFlag, FlagError, logLossFromFlag, remarkFlag, restoreFlag, type AdjustmentReason} from '@/src/goldline-flags-writes';
import {getFormPages, type FormCycle} from '@/src/goldline-flags-data';
import {catalogForCodes, getExtraction, getUpload} from '@/src/goldline-data';
import {committedSnapshotFor} from '@/src/goldline-inventory-data';
import {pageItemNames} from '@/src/goldline-legacy-extract';
import {estimateRowBoxes} from '@/src/row-box-fill';

// Actions behind the flag queue and adjustments. Each re-derives the tenant context,
// re-checks write capability (reads only need the context), and passes the role's store
// scope down so a store-scoped role can only touch its own stores. Flags can't be closed
// or dismissed: every open flag counts against the BA (Oct 26); admins add remarks.

export type FlagActionResult = {ok: true; note?: string} | {ok: false; error: string};

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const REASONS: AdjustmentReason[] = ['pull_out', 'damage', 'loss'];
const MAX_REMARK = 500;

async function editor(company: string | null) {
  const ctx = await getDataContext(company);
  if (!ctx || !ctx.companyId) return {error: 'Not authorized for this company.'} as const;
  if (!canEditData(ctx.role)) return {error: 'Your role can’t change flags.'} as const;
  if (Array.isArray(ctx.storeScope) && ctx.storeScope.length === 0) return {error: 'No stores are assigned to your role.'} as const;
  const session = await auth();
  return {companyId: ctx.companyId, scope: ctx.storeScope ?? null, by: session?.user?.email ?? null} as const;
}

async function run(company: string | null, fn: (e: {companyId: string; scope: string[] | null; by: string | null}) => Promise<string | void>): Promise<FlagActionResult> {
  const e = await editor(company);
  if ('error' in e) return {ok: false, error: e.error as string};
  try {
    const note = await fn(e);
    revalidatePath('/flags');
    revalidatePath('/stock', 'layout');
    return {ok: true, ...(note ? {note} : {})};
  } catch (err) {
    if (err instanceof FlagError) return {ok: false, error: err.message};
    console.error('flag action failed', err);
    return {ok: false, error: 'Couldn’t save that. Please try again.'};
  }
}

const remarkOf = (r: unknown) => (typeof r === 'string' ? r.trim().slice(0, MAX_REMARK) : '');

export async function remarkFlagAction(input: {company: string | null; id: string; remark: string}): Promise<FlagActionResult> {
  const remark = remarkOf(input.remark);
  if (!UUID.test(input.id ?? '')) return {ok: false, error: 'Pick a flag.'};
  if (!remark) return {ok: false, error: 'Write the remark first.'};
  return run(input.company, async (e) => {
    await remarkFlag(e.companyId, e.scope, {id: input.id, remark, by: e.by});
    return 'Remark saved. The flag still counts.';
  });
}

/** Disregard a flag (owner QA, Dec 1): it stops counting on the BA scorecard. A reason is required. */
export async function disregardFlagAction(input: {company: string | null; id: string; reason: string}): Promise<FlagActionResult> {
  const reason = remarkOf(input.reason);
  if (!UUID.test(input.id ?? '')) return {ok: false, error: 'Pick a flag.'};
  if (!reason) return {ok: false, error: 'Say why it should be disregarded.'};
  return run(input.company, async (e) => {
    // Only a role that sees every store decides what counts on a BA's scorecard.
    if (e.scope) throw new FlagError('Only someone who sees every store can change what counts against a BA.');
    await disregardFlag(e.companyId, e.scope, {id: input.id, reason, by: e.by});
    return 'Disregarded. It no longer counts against the BA.';
  });
}

/** Count a disregarded flag again. */
export async function restoreFlagAction(input: {company: string | null; id: string}): Promise<FlagActionResult> {
  if (!UUID.test(input.id ?? '')) return {ok: false, error: 'Pick a flag.'};
  return run(input.company, async (e) => {
    // Only a role that sees every store decides what counts on a BA's scorecard.
    if (e.scope) throw new FlagError('Only someone who sees every store can change what counts against a BA.');
    await restoreFlag(e.companyId, e.scope, {id: input.id});
    return 'It counts against the BA again.';
  });
}

/** The tile's form, page by page. Read-only: any role that can see the company. */
export async function formPagesAction(input: {company: string | null; store: string; month: string; ba: string | null}): Promise<{ok: true; cycles: FormCycle[]} | {ok: false; error: string}> {
  if (!input.store || !MONTH.test(input.month ?? '')) return {ok: false, error: 'Pick a store and month.'};
  const ctx = await getDataContext(input.company);
  if (!ctx || !ctx.companyId) return {ok: false, error: 'Not authorized for this company.'};
  try {
    const scope = Array.isArray(ctx.storeScope) ? ctx.storeScope : null;
    return {ok: true, cycles: await getFormPages(ctx.companyId, scope, {store: input.store, month: input.month, ba: input.ba?.trim() || null})};
  } catch (err) {
    console.error('form pages failed', err);
    return {ok: false, error: 'Couldn’t load that form. Please try again.'};
  }
}

export async function logLossAction(input: {company: string | null; id: string; reason: AdjustmentReason; qty: number; remark: string}): Promise<FlagActionResult> {
  const remark = remarkOf(input.remark);
  if (!UUID.test(input.id ?? '')) return {ok: false, error: 'Pick a flag.'};
  if (!REASONS.includes(input.reason)) return {ok: false, error: 'Pick pull-out, damage or loss.'};
  if (!Number.isInteger(input.qty) || input.qty < 1 || input.qty > 100_000) return {ok: false, error: 'Enter how many units (1 or more).'};
  if (!remark) return {ok: false, error: 'Add a remark: what happened to the stock.'};
  return run(input.company, async (e) => {
    await logLossFromFlag(e.companyId, e.scope, {id: input.id, reason: input.reason, qty: input.qty, remark, by: e.by});
    return `Logged ${input.qty} as ${input.reason.replace('_', '-')}. The checks ran again.`;
  });
}

export async function addAdjustmentAction(input: {
  company: string | null;
  store: string;
  item: string;
  periodStart: string;
  periodEnd: string;
  reason: AdjustmentReason;
  qty: number;
  note: string;
}): Promise<FlagActionResult> {
  if (!input.store || !input.item) return {ok: false, error: 'Pick a store and an item.'};
  if (!DATE.test(input.periodStart ?? '') || !DATE.test(input.periodEnd ?? '') || input.periodStart > input.periodEnd) return {ok: false, error: 'Pick the cycle it happened in.'};
  if (!REASONS.includes(input.reason)) return {ok: false, error: 'Pick pull-out, damage or loss.'};
  if (!Number.isInteger(input.qty) || input.qty < 1 || input.qty > 100_000) return {ok: false, error: 'Enter how many units (1 or more).'};
  return run(input.company, (e) =>
    addAdjustment(e.companyId, e.scope, {
      store: input.store,
      item: input.item,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      reason: input.reason,
      qty: input.qty,
      note: remarkOf(input.note) || null,
      by: e.by,
    }),
  );
}

export async function deleteAdjustmentAction(input: {company: string | null; id: string}): Promise<FlagActionResult> {
  if (!UUID.test(input.id ?? '')) return {ok: false, error: 'Pick an adjustment.'};
  return run(input.company, (e) => deleteAdjustment(e.companyId, e.scope, input.id));
}

export async function runChecksAction(input: {company: string | null}): Promise<FlagActionResult> {
  return run(input.company, async (e) => {
    const r = await runChecks(e.companyId, e.scope ?? undefined);
    // `updated` is flags whose numbers changed or that came back, not every open flag.
    const parts = [r.opened && `${r.opened} new`, r.updated && `${r.updated} changed`, r.resolved && `${r.resolved} cleared`].filter(Boolean);
    return parts.length ? `Checks done · ${parts.join(', ')}.` : 'Checks done · nothing changed. Every flag is up to date.';
  });
}

/** The scan of one committed form page, for the BA scorecard's side-by-side view (owner QA, Dec 1:
 *  so the owner can check a flag against the paper). Each read row's spot on the page: its own box,
 *  else the estimate from its neighbours, as the review page points. */
export type FormScan = {
  url: string;
  orientation: number | null;
  slant: {angle: number; px: number} | null;
  rows: Array<{code: string; box: {y_top: number; y_bottom: number} | null; estimate: {y_top: number; y_bottom: number} | null}>;
};
export async function formScanAction(input: {company: string | null; uploadId: string}): Promise<{ok: true; scan: FormScan | null} | {ok: false; error: string}> {
  if (!UUID.test(input.uploadId ?? '')) return {ok: false, error: 'Pick a page.'};
  const ctx = await getDataContext(input.company);
  if (!ctx || !ctx.companyId) return {ok: false, error: 'Not authorized for this company.'};
  try {
    const companyId = ctx.companyId;
    const [upload, extraction, saved] = await Promise.all([getUpload(companyId, input.uploadId), getExtraction(companyId, input.uploadId), committedSnapshotFor(companyId, input.uploadId)]);
    if (!upload || !upload.storage_path) return {ok: true, scan: null};
    if (Array.isArray(ctx.storeScope) && (!saved || !ctx.storeScope.includes(saved.store_code))) return {ok: false, error: 'Not authorized for this store.'};
    const head = extraction?.data;
    const read = head?.rows ?? [];
    const catalog = await catalogForCodes(companyId, read.map((r) => r.item_code).filter(Boolean));
    const names = pageItemNames(upload.form_version, extraction?.page);
    const est = estimateRowBoxes(read, (c) => catalog[c]?.productLine, (c) => names[c]);
    const box = (b: {y_top: number; y_bottom: number} | null | undefined) => (b && b.y_bottom > b.y_top ? {y_top: b.y_top, y_bottom: b.y_bottom} : null);
    return {
      ok: true,
      scan: {
        url: `/api/goldline/uploads/${upload.id}/file`,
        orientation: upload.orientation ?? null,
        slant: head?.slant ? {angle: head.slant.angle, px: head.slant.px} : null,
        rows: read.map((r, i) => ({code: r.item_code, box: box(r.box), estimate: box(est[i])})),
      },
    };
  } catch (err) {
    console.error('form scan failed', err);
    return {ok: false, error: 'Couldn’t load the scan. Please try again.'};
  }
}
