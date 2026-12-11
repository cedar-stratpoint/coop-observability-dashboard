'use server';

import {getDataContext} from '@/src/active-context';
import {getCountMath, type CountMath} from '@/src/goldline-product-data';

// Hovering "0 sold" on a Reconcile row (Dec 9): what the store's inventory counts say for that
// product that month, with the math, so "Watsons to audit" explains itself. Read-only. A
// store-limited role only asks about its own stores.

const MONTH = /^\d{4}-\d{2}$/;

export async function countMathAction(input: {company: string | null; month: string; store: string; item: string}): Promise<{ok: true; result: CountMath} | {ok: false; error: string}> {
  const ctx = await getDataContext(input.company);
  if (!ctx || !ctx.companyId) return {ok: false, error: 'Not authorized for this company.'};
  const month = (input.month ?? '').slice(0, 7);
  const store = (input.store ?? '').trim();
  const item = (input.item ?? '').trim();
  if (!MONTH.test(month) || !store || store.length > 40 || !item || item.length > 80) return {ok: false, error: 'Nothing to show.'};
  if (Array.isArray(ctx.storeScope) && !ctx.storeScope.includes(store)) return {ok: false, error: 'Not one of your stores.'};
  try {
    return {ok: true, result: await getCountMath(ctx.companyId, store, item, month)};
  } catch (e) {
    console.error('countMathAction', e);
    return {ok: false, error: 'Couldn’t work that out. Please try again.'};
  }
}
