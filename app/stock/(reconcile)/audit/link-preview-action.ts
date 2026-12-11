'use server';

import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {linkPreview, type LinkPreview} from '@/src/goldline-audit-data';

// Hovering "Link to X" on Reconcile's "Not on Reconcile yet" (Dec 1, P3): which recommendations
// would change if this Watsons SKU were linked to that product, this month, for the store on
// screen (or every store). Read-only. Only a role that can link (every store, edits) asks.

const SKU = /^[0-9A-Za-z-]{1,40}$/;
const MONTH = /^\d{4}-\d{2}$/;

export async function linkPreviewAction(input: {company: string | null; month: string; store: string | null; sku: string; item: string}): Promise<{ok: true; preview: LinkPreview} | {ok: false; error: string}> {
  const ctx = await getDataContext(input.company);
  if (!ctx || !ctx.companyId) return {ok: false, error: 'Not authorized for this company.'};
  if (!canEditData(ctx.role) || Array.isArray(ctx.storeScope)) return {ok: false, error: 'Only someone who can link SKUs sees this.'};
  const month = (input.month ?? '').slice(0, 7);
  const item = (input.item ?? '').trim();
  if (!MONTH.test(month) || !SKU.test(input.sku ?? '') || !item || item.length > 80) return {ok: false, error: 'Nothing to preview.'};
  const store = input.store && input.store.length <= 40 ? input.store : null;
  try {
    return {ok: true, preview: await linkPreview(ctx.companyId, month, store, input.sku, item)};
  } catch (e) {
    console.error('linkPreviewAction', e);
    return {ok: false, error: 'Couldn’t work that out. Please try again.'};
  }
}
