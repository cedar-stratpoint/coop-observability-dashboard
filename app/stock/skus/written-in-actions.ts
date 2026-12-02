'use server';

import {revalidatePath, revalidateTag} from 'next/cache';
import {auth} from '@/auth';
import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {glTags} from '@/src/goldline-ref-data';
import {runChecks} from '@/src/goldline-checks-data';
import {linkWrittenIn, setWrittenInStatus, WrittenInConflict, type WrittenInEntry} from '@/src/goldline-written-in-data';
import type {Counts} from '@/src/goldline-written-in';

// Products written on forms that aren't in the catalog (owner QA, Nov 30), decided on the SKU
// Linking page. Linking moves the counts into Inventory for that store and period, so like the
// SKU links only a role that sees every store may decide.

export type WrittenInResult = {ok: true; entry: WrittenInEntry} | {ok: false; error: string; conflict?: Counts};

async function deciderContext(company: string | null) {
  const ctx = await getDataContext(company);
  if (!ctx || !ctx.companyId) return {error: 'Not authorized for this company.'} as const;
  if (!canEditData(ctx.role)) return {error: 'Your role can’t change these.'} as const;
  if (Array.isArray(ctx.storeScope)) return {error: 'Only someone who sees every store can link these.'} as const;
  return {companyId: ctx.companyId} as const;
}

async function actor(): Promise<string | null> {
  const u = (await auth())?.user;
  return u?.name?.trim() || u?.email || null;
}

function refresh(companyId: string) {
  revalidateTag(glTags.uploads(companyId), {expire: 0});
  revalidatePath('/stock', 'layout');
  revalidatePath('/flags');
}

/** Link to a product. `mode` answers "this product already has a count here": add the two, or keep it. */
export async function linkWrittenInAction(input: {company: string | null; id: number; item: string; mode?: 'add' | 'keep' | null}): Promise<WrittenInResult> {
  const c = await deciderContext(input.company);
  if ('error' in c) return {ok: false, error: c.error as string};
  const item = (input.item ?? '').trim();
  if (!Number.isInteger(input.id) || !item || item.length > 80) return {ok: false, error: 'Pick a product to link it to.'};
  try {
    const entry = await linkWrittenIn(c.companyId, input.id, item, input.mode ?? null, await actor());
    await runChecks(c.companyId, [entry.storeCode]).catch((e) => console.error('runChecks after written-in link', e));
    refresh(c.companyId);
    return {ok: true, entry};
  } catch (e) {
    if (e instanceof WrittenInConflict) return {ok: false, error: 'conflict', conflict: e.existing};
    if (e instanceof Error && e.message === 'already_linked') return {ok: false, error: 'This one is already linked.'};
    if (e instanceof Error && e.message === 'not_found') return {ok: false, error: 'This entry is gone. Reload the page.'};
    console.error('linkWrittenInAction', e);
    return {ok: false, error: 'Couldn’t save that. Please try again.'};
  }
}

/** "Not a product" (a note read as a row), or back to waiting. */
export async function setWrittenInStatusAction(input: {company: string | null; id: number; status: 'open' | 'dismissed'}): Promise<WrittenInResult> {
  const c = await deciderContext(input.company);
  if ('error' in c) return {ok: false, error: c.error as string};
  if (!Number.isInteger(input.id) || (input.status !== 'open' && input.status !== 'dismissed')) return {ok: false, error: 'Nothing to change.'};
  try {
    const entry = await setWrittenInStatus(c.companyId, input.id, input.status, await actor());
    refresh(c.companyId);
    return {ok: true, entry};
  } catch (e) {
    if (e instanceof Error && e.message === 'already_linked') return {ok: false, error: 'This one is already linked.'};
    console.error('setWrittenInStatusAction', e);
    return {ok: false, error: 'Couldn’t save that. Please try again.'};
  }
}
