'use server';

import {revalidatePath, revalidateTag} from 'next/cache';
import {POS_TAGS} from './pos-cache';
import {auth} from '@/auth';
import {posClient, usingPosMock} from './pos-data';
import {eventPoolCode, isStockPlaceCode, OFFICE} from './pos-event-stock';

// Server actions for moving stock between places (Office and every event's own
// pool, any to any, D8) via the SECURITY DEFINER transfer_stock RPC, which draws
// down the source FEFO and lands it in the matching destination lot, writing
// paired transfer-out / transfer-in ledger rows. Online-only, mirrors the other
// pos_* actions. The RPC refuses to over-transfer, so a shortfall returns its
// error unchanged. Codes are checked here too, so only Office or an event pool
// ever reaches the database.

/** 'office' or 'event-<event_id>'. */
export type LocationCode = string;

async function actor(): Promise<string> {
  try {
    const session = await auth();
    return session?.user?.email ?? 'coop';
  } catch {
    return 'coop';
  }
}

function revalidateStockSurfaces() {
  revalidatePath('/inventory');
  revalidatePath('/offline-sales');
  revalidateTag(POS_TAGS.catalog, 'max');
}

type TransferResult = {ok: true; moved: number} | {ok: false; error: string};

export async function transferStockAction(input: {
  sku: string;
  qty: number;
  from: LocationCode;
  to: LocationCode;
}): Promise<TransferResult> {
  if (usingPosMock()) {
    return {ok: false, error: 'Running in demo mode — set the Supabase pos_* env to move stock.'};
  }
  if (!input.sku) return {ok: false, error: 'Pick a product to move.'};
  if (!isStockPlaceCode(input.from) || !isStockPlaceCode(input.to)) return {ok: false, error: 'Pick where the stock moves from and to.'};
  if (input.from === input.to) return {ok: false, error: 'Source and destination must be different.'};

  const qty = Math.round(input.qty);
  if (!Number.isFinite(qty) || qty <= 0) return {ok: false, error: 'Enter a quantity greater than zero.'};

  const {data, error} = await posClient().rpc('transfer_stock', {
    p_product_id: input.sku,
    p_qty: qty,
    p_from: input.from,
    p_to: input.to,
    p_by: await actor(),
  });
  if (error) return {ok: false, error: error.message};

  revalidateStockSurfaces();
  const moved = Number((data as {moved?: number} | null)?.moved ?? qty);
  return {ok: true, moved};
}

type ReturnResult = {ok: true; units: number; products: number; shortProducts: number} | {ok: false; error: string};

/** Move everything left at an event to Office or another event in one go (D2).
 *  Short (negative) counts stay behind for Edit stock (D10). */
export async function returnEventStockAction(input: {eventId: string; to: LocationCode}): Promise<ReturnResult> {
  if (usingPosMock()) return {ok: false, error: 'Running in demo mode. Set the Supabase pos_* env to move stock.'};
  const to = input.to || OFFICE;
  if (!input.eventId || !isStockPlaceCode(eventPoolCode(input.eventId))) return {ok: false, error: 'Unknown event.'};
  if (!isStockPlaceCode(to)) return {ok: false, error: 'Pick where the leftovers go.'};

  const {data, error} = await posClient().rpc('return_event_stock', {p_event_id: input.eventId, p_to: to, p_by: await actor()});
  if (error) return {ok: false, error: error.message};

  revalidateStockSurfaces();
  revalidatePath(`/offline-sales/events/${input.eventId}`);
  const d = (data ?? {}) as {units?: number; products?: number; short_products?: number};
  return {ok: true, units: Number(d.units ?? 0), products: Number(d.products ?? 0), shortProducts: Number(d.short_products ?? 0)};
}

type KeepResult = {ok: true; keep: boolean} | {ok: false; error: string};

/** "Keep at event" (Dec 15): when on, the 6:00 AM automatic return skips this event and its leftovers wait for a
 *  person. Turning it off lets the next 6:00 AM run return them. */
export async function setEventKeepStockAction(input: {eventId: string; keep: boolean}): Promise<KeepResult> {
  if (usingPosMock()) return {ok: false, error: 'Running in demo mode. Set the Supabase pos_* env to change this.'};
  if (!input.eventId || !isStockPlaceCode(eventPoolCode(input.eventId))) return {ok: false, error: 'Unknown event.'};
  const {data, error} = await posClient().rpc('set_pos_event_keep_stock', {p_event_id: input.eventId, p_keep: input.keep});
  if (error) return {ok: false, error: error.message};
  revalidateTag(POS_TAGS.events, 'max');
  revalidateStockSurfaces();
  revalidatePath(`/offline-sales/events/${input.eventId}`);
  return {ok: true, keep: data === true};
}
