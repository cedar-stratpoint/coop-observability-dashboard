import 'server-only';
import {nichidoDb} from './nichido-client';

// Server-only writes for the Goldline supply side (shipments, price, hidden). Callers (app/stock/actions.ts) have already authorized
// the company, role and store scope; every statement here is still company-fenced.
// (Warehouse stock and lead times were removed Dec 10: placeholders nobody filled in.)

const db = nichidoDb;

export class SupplyError extends Error {
  constructor(public code: 'not_enough_stock' | 'not_in_transit' | 'already_arrived' | 'on_po' | 'item_not_found' | 'store_not_found', public detail?: number) {
    super(code);
  }
}

const now = () => new Date().toISOString();

export async function recordShipment(companyId: string, store: string, item: string, qty: number, by: string | null, today: string): Promise<string> {
  const {data, error} = await db().rpc('record_shipment', {p_company: companyId, p_store: store, p_item: item, p_qty: qty, p_by: by, p_today: today});
  if (error) {
    const m = /not_enough_stock:(\d+)/.exec(error.message ?? '');
    if (m) throw new SupplyError('not_enough_stock', Number(m[1]));
    throw new Error(`record_shipment failed: ${error.message}`);
  }
  return data as string;
}

export async function cancelShipment(companyId: string, id: string, by: string | null, today: string): Promise<void> {
  const {error} = await db().rpc('cancel_shipment', {p_company: companyId, p_id: id, p_by: by, p_today: today});
  if (error) {
    if ((error.message ?? '').includes('not_in_transit')) throw new SupplyError('not_in_transit');
    if ((error.message ?? '').includes('on_po')) throw new SupplyError('on_po'); // p20: a PO's shipment is undone on Restock
    if ((error.message ?? '').includes('already_arrived')) throw new SupplyError('already_arrived');
    throw new Error(`cancel_shipment failed: ${error.message}`);
  }
}

/** The store a shipment goes to (for the caller's store-scope check), or null. */
export async function shipmentStore(companyId: string, id: string): Promise<string | null> {
  // pagination-ok: one row by primary key.
  const {data, error} = await db().from('shipments').select('store_code').eq('company_id', companyId).eq('id', id).maybeSingle();
  if (error) throw new Error(`shipments read failed: ${error.message}`);
  return (data as {store_code: string} | null)?.store_code ?? null;
}

/** Which of `items` are this company's catalog items. */
export async function existingItems(companyId: string, items: string[]): Promise<Set<string>> {
  if (!items.length) return new Set();
  // pagination-ok: bounded by the (≤ 500) codes asked about.
  const {data, error} = await db().from('products').select('item_code').eq('company_id', companyId).in('item_code', items.slice(0, 500));
  if (error) throw new Error(`products read failed: ${error.message}`);
  return new Set(((data ?? []) as Array<{item_code: string}>).map((r) => r.item_code));
}

/** Which of `stores` are this company's stores. */
export async function existingStores(companyId: string, stores: string[]): Promise<Set<string>> {
  if (!stores.length) return new Set();
  // pagination-ok: bounded by the (≤ 1000) codes asked about.
  const {data, error} = await db().from('stores').select('store_code').eq('company_id', companyId).in('store_code', stores.slice(0, 1000));
  if (error) throw new Error(`stores read failed: ${error.message}`);
  return new Set(((data ?? []) as Array<{store_code: string}>).map((r) => r.store_code));
}

/** Which of `lines` are product lines in this company's catalog. */


export async function setPrice(companyId: string, item: string, price: number, by: string | null): Promise<void> {
  const {error} = await db().rpc('set_price', {p_company: companyId, p_item: item, p_price: price, p_by: by});
  if (error) {
    if ((error.message ?? '').includes('item_not_found')) throw new SupplyError('item_not_found');
    throw new Error(`set_price failed: ${error.message}`);
  }
}

export async function setHidden(companyId: string, item: string, hidden: boolean): Promise<void> {
  // pagination-ok: one row by primary key (company_id, item_code).
  const {data, error} = await db().from('products').update({hidden}).eq('company_id', companyId).eq('item_code', item).select('item_code');
  if (error) throw new Error(`products update failed: ${error.message}`);
  if (!data?.length) throw new SupplyError('item_not_found');
}

/** Retire a product (no longer sold) or bring it back. Separate from hiding it on the board. */
export async function setRetired(companyId: string, item: string, retired: boolean): Promise<void> {
  // pagination-ok: one row by primary key (company_id, item_code).
  const {data, error} = await db()
    .from('products')
    .update({retired_at: retired ? new Date().toISOString() : null})
    .eq('company_id', companyId)
    .eq('item_code', item)
    .select('item_code');
  if (error) throw new Error(`products update failed: ${error.message}`);
  if (!data?.length) throw new SupplyError('item_not_found');
}

/** Switch a store's scope: true (always in), false (always out), null (automatic). */
export async function setStoreScope(companyId: string, store: string, inScope: boolean | null): Promise<void> {
  // pagination-ok: one row by primary key (company_id, store_code).
  const {data, error} = await db().from('stores').update({in_scope: inScope}).eq('company_id', companyId).eq('store_code', store).select('store_code');
  if (error) throw new Error(`stores update failed: ${error.message}`);
  if (!data?.length) throw new SupplyError('store_not_found');
}


/** Restock window and safety months (F10), company-wide. */
export async function saveForecastSettings(companyId: string, input: {windowMonths: number; safetyMonths: number}, by: string | null): Promise<void> {
  const {error} = await db()
    .from('forecast_settings')
    .upsert(
      {company_id: companyId, window_months: input.windowMonths, safety_months: input.safetyMonths, updated_by: by, updated_at: now()},
      {onConflict: 'company_id'},
    );
  if (error) throw new Error(`forecast_settings upsert failed: ${error.message}`);
}
