'use server';

import {revalidatePath, revalidateTag} from 'next/cache';
import {auth} from '@/auth';
import {getDataContext} from '@/src/active-context';
import {canEditData, outOfScopeStores} from '@/src/company';
import {manilaDate} from '@/src/goldline-supply';
import {glTags} from '@/src/goldline-ref-data';
import {MAX_WINDOW_MONTHS} from '@/src/goldline-forecast';
import {decideRecommendations, makeRestockRun, RestockError} from '@/src/goldline-restock-writes';
import type {Decision} from '@/src/goldline-restock';
import {makePurchaseOrders, PoError, receivePoLines, setPoModule} from '@/src/goldline-po-writes';
import {poLineStores, poStore} from '@/src/goldline-po-data';
import {runChecks} from '@/src/goldline-checks-data';
import {activatePoForm, discardPoFormDraft, PoFormError, setPoFormItem} from '@/src/goldline-po-form-data';
import {
  cancelShipment,
  existingItems,
  existingLines,
  existingStores,
  recordShipment,
  saveForecastSettings,
  saveSupplySettings,
  setHidden,
  setRetired,
  setPrice,
  setWarehouseStock,
  shipmentStore,
  SupplyError,
} from '@/src/goldline-supply-writes';

// Server actions behind the Goldline Inventory board's controls. Each re-derives the
// tenant context server-side, re-checks write capability and store scope, validates
// input, then writes. A store-scoped role can only touch its own stores, and can't
// change company-wide settings (defaults, production lead times, warehouse, catalog).

export type ActionResult<T = object> = ({ok: true} & T) | {ok: false; error: string};

const ITEM = /^.{1,80}$/;
const MAX_QTY = 100_000;

async function editorContext(company: string | null) {
  const ctx = await getDataContext(company);
  if (!ctx || !ctx.companyId) return {error: 'Not authorized for this company.'} as const;
  if (!canEditData(ctx.role)) return {error: 'Your role can’t change inventory.'} as const;
  // A store-scoped role with no stores assigned can touch nothing (never "unrestricted").
  if (Array.isArray(ctx.storeScope) && ctx.storeScope.length === 0) return {error: 'No stores are assigned to your role.'} as const;
  const session = await auth();
  return {ctx, companyId: ctx.companyId, by: session?.user?.email ?? null} as const;
}

const intIn = (v: unknown, min: number, max: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null);

/** Expire the cached reference data this write changed (next load is fresh), then the pages. */
function refresh(companyId: string, changed: Array<'catalog' | 'supply' | 'forecast'>) {
  for (const c of changed) revalidateTag(glTags[c](companyId), {expire: 0});
  revalidateTag(glTags.stock(companyId), {expire: 0}); // the step strip, drawer and Needs you counts
  revalidatePath('/stock', 'layout');
  revalidatePath('/action-feed');
}

export async function recordShipmentAction(input: {company: string | null; store: string; item: string; qty: number}): Promise<ActionResult<{arrivesOn: string | null}>> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  const qty = intIn(input.qty, 1, MAX_QTY);
  if (!qty) return {ok: false, error: 'Enter how many units to send (1 or more).'};
  if (!input.store || !ITEM.test(input.item ?? '')) return {ok: false, error: 'Pick a store and a product.'};
  if (outOfScopeStores(e.ctx.storeScope, [input.store]).length) return {ok: false, error: `Store ${input.store} is outside your access.`};
  try {
    const [items, stores] = await Promise.all([existingItems(e.companyId, [input.item]), existingStores(e.companyId, [input.store])]);
    if (!items.has(input.item) || !stores.has(input.store)) return {ok: false, error: 'That store or product isn’t in this company.'};
    await recordShipment(e.companyId, input.store, input.item, qty, e.by, manilaDate());
    refresh(e.companyId, ['supply']);
    return {ok: true, arrivesOn: null};
  } catch (err) {
    if (err instanceof SupplyError && err.code === 'not_enough_stock') {
      return {ok: false, error: `Only ${err.detail ?? 0} in the warehouse. Send ${err.detail ?? 0} or fewer, or update the warehouse stock first.`};
    }
    console.error('recordShipmentAction', err);
    return {ok: false, error: 'Could not record the shipment. Please try again.'};
  }
}

export async function cancelShipmentAction(input: {company: string | null; id: string}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (!/^[0-9a-f-]{36}$/i.test(input.id ?? '')) return {ok: false, error: 'Shipment not found.'};
  try {
    const store = await shipmentStore(e.companyId, input.id);
    if (!store) return {ok: false, error: 'Shipment not found.'};
    if (outOfScopeStores(e.ctx.storeScope, [store]).length) return {ok: false, error: `Store ${store} is outside your access.`};
    await cancelShipment(e.companyId, input.id, e.by, manilaDate());
    refresh(e.companyId, ['supply']);
    return {ok: true};
  } catch (err) {
    if (err instanceof SupplyError && err.code === 'not_in_transit') return {ok: false, error: 'That shipment was already cancelled.'};
    if (err instanceof SupplyError && err.code === 'already_arrived') {
      return {ok: false, error: 'That shipment is due to have arrived. The store’s next count records it, so it can’t be cancelled.'};
    }
    console.error('cancelShipmentAction', err);
    return {ok: false, error: 'Could not cancel the shipment. Please try again.'};
  }
}

export async function setWarehouseStockAction(input: {company: string | null; item: string; onHand: number}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (e.ctx.storeScope) return {ok: false, error: 'Only company-wide roles can change warehouse stock.'};
  const onHand = intIn(input.onHand, 0, 10_000_000);
  if (onHand == null) return {ok: false, error: 'Enter a whole number, 0 or more.'};
  if (!ITEM.test(input.item ?? '')) return {ok: false, error: 'Product not found.'};
  try {
    if (!(await existingItems(e.companyId, [input.item])).has(input.item)) return {ok: false, error: 'Product not found.'};
    await setWarehouseStock(e.companyId, input.item, onHand, e.by);
    refresh(e.companyId, ['supply']);
    return {ok: true};
  } catch (err) {
    console.error('setWarehouseStockAction', err);
    return {ok: false, error: 'Could not save the warehouse stock. Please try again.'};
  }
}

export async function setPriceAction(input: {company: string | null; item: string; price: number}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (e.ctx.storeScope) return {ok: false, error: 'Only company-wide roles can change prices.'};
  const price = typeof input.price === 'number' && Number.isFinite(input.price) && input.price >= 0 && input.price <= 1_000_000 ? Math.round(input.price * 100) / 100 : null;
  if (price == null) return {ok: false, error: 'Enter a price of ₱0 or more.'};
  if (!ITEM.test(input.item ?? '')) return {ok: false, error: 'Product not found.'};
  try {
    await setPrice(e.companyId, input.item, price, e.by);
    refresh(e.companyId, ['catalog']);
    return {ok: true};
  } catch (err) {
    if (err instanceof SupplyError) return {ok: false, error: 'Product not found.'};
    console.error('setPriceAction', err);
    return {ok: false, error: 'Could not change the price. Please try again.'};
  }
}

export async function setHiddenAction(input: {company: string | null; item: string; hidden: boolean}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (e.ctx.storeScope) return {ok: false, error: 'Only company-wide roles can hide products.'};
  if (!ITEM.test(input.item ?? '')) return {ok: false, error: 'Product not found.'};
  try {
    await setHidden(e.companyId, input.item, Boolean(input.hidden));
    refresh(e.companyId, ['catalog']);
    return {ok: true};
  } catch (err) {
    if (err instanceof SupplyError) return {ok: false, error: 'Product not found.'};
    console.error('setHiddenAction', err);
    return {ok: false, error: 'Could not update the product. Please try again.'};
  }
}

export async function setRetiredAction(input: {company: string | null; item: string; retired: boolean}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (e.ctx.storeScope) return {ok: false, error: 'Only company-wide roles can retire products.'};
  if (!ITEM.test(input.item ?? '')) return {ok: false, error: 'Product not found.'};
  try {
    await setRetired(e.companyId, input.item, Boolean(input.retired));
    refresh(e.companyId, ['catalog']);
    return {ok: true};
  } catch (err) {
    if (err instanceof SupplyError) return {ok: false, error: 'Product not found.'};
    console.error('setRetiredAction', err);
    return {ok: false, error: 'Could not update the product. Please try again.'};
  }
}

export async function saveSupplySettingsAction(input: {
  company: string | null;
  defaults: {productionDays: number; transitDays: number} | null;
  lines: Array<{line: string; days: number}>;
  stores: Array<{store: string; days: number}>;
}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  const scoped = Boolean(e.ctx.storeScope);
  if (scoped && (input.defaults || input.lines?.length)) return {ok: false, error: 'Only company-wide roles can change production times or defaults.'};
  if (input.defaults && (intIn(input.defaults.productionDays, 0, 365) == null || intIn(input.defaults.transitDays, 0, 60) == null)) {
    return {ok: false, error: 'Defaults: production 0 to 365 days, delivery 0 to 60 days.'};
  }
  const lines = (input.lines ?? []).slice(0, 500);
  const stores = (input.stores ?? []).slice(0, 1000);
  if (lines.some((l) => !l.line || l.line.length > 200 || intIn(l.days, 0, 365) == null)) return {ok: false, error: 'Production times must be 0 to 365 days.'};
  if (stores.some((s) => !s.store || intIn(s.days, 0, 60) == null)) return {ok: false, error: 'Delivery times must be 0 to 60 days.'};
  const out = outOfScopeStores(e.ctx.storeScope, stores.map((s) => s.store));
  if (out.length) return {ok: false, error: `Store ${out[0]} is outside your access.`};
  try {
    const [knownStores, knownLines] = await Promise.all([existingStores(e.companyId, stores.map((s) => s.store)), existingLines(e.companyId, lines.map((l) => l.line))]);
    if (stores.some((s) => !knownStores.has(s.store)) || lines.some((l) => !knownLines.has(l.line))) {
      return {ok: false, error: 'A store or product line isn’t in this company. Reload and try again.'};
    }
    await saveSupplySettings(e.companyId, {defaults: input.defaults, lines, stores}, e.by);
    refresh(e.companyId, ['supply']);
    return {ok: true};
  } catch (err) {
    // Some tables may have saved before the failure — expire the cache so they show.
    revalidateTag(glTags.supply(e.companyId), {expire: 0});
    console.error('saveSupplySettingsAction', err);
    return {ok: false, error: 'Could not save the settings. Please try again.'};
  }
}

export async function saveForecastSettingsAction(input: {company: string | null; windowMonths: number; safetyMonths: number}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (e.ctx.storeScope) return {ok: false, error: 'Only company-wide roles can change the restock window.'};
  const windowMonths = intIn(input.windowMonths, 1, MAX_WINDOW_MONTHS);
  if (windowMonths == null) return {ok: false, error: `Cover 1 to ${MAX_WINDOW_MONTHS} months.`};
  const safetyMonths = intIn(input.safetyMonths, 0, windowMonths);
  if (safetyMonths == null) return {ok: false, error: `Safety stock is 0 to ${windowMonths} months (it can’t be longer than the window).`};
  try {
    await saveForecastSettings(e.companyId, {windowMonths, safetyMonths}, e.by);
    refresh(e.companyId, ['forecast']);
    return {ok: true};
  } catch (err) {
    console.error('saveForecastSettingsAction', err);
    return {ok: false, error: 'Could not save the restock settings. Please try again.'};
  }
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_REMARK = 500;
const MAX_IDS = 2000;

/** Make (or re-make) the restock run for a date's half month. Company-wide roles only. */
export async function makeRestockRunAction(input: {company: string | null; runDate: string}): Promise<ActionResult<{saved: number}>> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (e.ctx.storeScope) return {ok: false, error: 'Only company-wide roles can make a restock run (the warehouse serves every store).'};
  const runDate = ISO_DAY.test(input.runDate ?? '') && !Number.isNaN(Date.parse(input.runDate)) ? input.runDate : manilaDate();
  try {
    const {saved} = await makeRestockRun(e.companyId, runDate, e.by);
    revalidateTag(glTags.stock(e.companyId), {expire: 0});
    revalidatePath('/stock/restock');
    return {ok: true, saved};
  } catch (err) {
    console.error('makeRestockRunAction', err);
    return {ok: false, error: 'Could not make the run. Please try again.'};
  }
}

const DECIDE_ERROR: Record<RestockError['code'], string> = {
  remark_required: 'Add a remark that says why.',
  bad_qty: 'Enter how many units to send (0 or more).',
  over_warehouse: 'That is more than the warehouse holds.',
  edit_one: 'Edit one line at a time.',
  already_received: 'That line was already received at the store, so it can’t change. Clear its received qty on the purchase order first.',
  already_arrived: 'That line shipped and is due to have arrived, so it can’t be taken back. Record what was received on its purchase order instead.',
  nothing_changed: 'Those lines can’t be decided (held, covered, or not in your stores). Refresh and try again.',
};

/** Approve many lines as is, or edit, reject or undo one. */
export async function decideRecommendationsAction(input: {
  company: string | null;
  ids: string[];
  decision: Decision;
  qty?: number | null;
  remark?: string | null;
}): Promise<ActionResult<{changed: number}>> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  const ids = Array.isArray(input.ids) ? [...new Set(input.ids.filter((id) => typeof id === 'string' && UUID.test(id)))] : [];
  if (!ids.length || ids.length > MAX_IDS) return {ok: false, error: 'Pick the lines to decide.'};
  if (!['approved', 'edited', 'rejected', 'pending'].includes(input.decision)) return {ok: false, error: 'Unknown decision.'};
  const remark = typeof input.remark === 'string' ? input.remark.trim().slice(0, MAX_REMARK) : '';
  if ((input.decision === 'edited' || input.decision === 'rejected') && !remark) return {ok: false, error: DECIDE_ERROR.remark_required};
  const qty = input.decision === 'edited' ? intIn(input.qty, 0, MAX_QTY) : null;
  if (input.decision === 'edited' && qty == null) return {ok: false, error: DECIDE_ERROR.bad_qty};
  try {
    const changed = await decideRecommendations(e.companyId, e.ctx.storeScope ?? null, {ids, decision: input.decision, qty, remark: remark || null, by: e.by});
    // Changing a line already on a PO cancels its shipment, which moves warehouse stock (F12).
    refresh(e.companyId, ['supply']);
    return {ok: true, changed};
  } catch (err) {
    if (err instanceof RestockError) return {ok: false, error: DECIDE_ERROR[err.code]};
    console.error('decideRecommendationsAction', err);
    return {ok: false, error: 'Could not save the decision. Please try again.'};
  }
}

// ── Purchase orders (F12) ────────────────────────────────────────────────────────────

const PO_ERROR: Record<PoError['code'], string> = {
  run_not_found: 'That restock run is gone. Refresh and try again.',
  not_enough_stock: 'The warehouse doesn’t hold enough for one of these lines. Nothing was shipped.',
  over_qty: 'Received can’t be more than was sent.',
  bad_date: 'Pick a received date between the day it was sent and today.',
  line_not_found: 'A line wasn’t found. Refresh and try again.',
};

function poError(err: unknown, where: string, fallback: string): {ok: false; error: string} {
  if (err instanceof PoError) {
    if (err.code === 'not_enough_stock' && err.detail != null) {
      return {ok: false, error: `The warehouse holds only ${err.detail} of one item, so nothing was shipped. Update the warehouse stock, or edit that line on the run.`};
    }
    return {ok: false, error: PO_ERROR[err.code]};
  }
  console.error(where, err);
  return {ok: false, error: fallback};
}

/** Put a run's approved lines on each store's purchase order (one per store per run) and ship them. */
export async function makePurchaseOrdersAction(input: {company: string | null; runId: string}): Promise<ActionResult<{pos: number; lines: number}>> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (!UUID.test(input.runId ?? '')) return {ok: false, error: PO_ERROR.run_not_found};
  try {
    const out = await makePurchaseOrders(e.companyId, input.runId, e.ctx.storeScope ?? null, e.by, manilaDate());
    refresh(e.companyId, ['supply']); // shipping takes stock out of the warehouse
    return {ok: true, ...out};
  } catch (err) {
    return poError(err, 'makePurchaseOrdersAction', 'Could not make the purchase orders. Please try again.');
  }
}

/** Save the received section: qty and date per line. A blank qty clears that line's receipt. */
export async function receivePoLinesAction(input: {
  company: string | null;
  lines: Array<{id: string; qty: number | null; date: string | null}>;
}): Promise<ActionResult<{changed: number}>> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  const raw = Array.isArray(input.lines) ? input.lines.slice(0, MAX_IDS) : [];
  const lines: Array<{id: string; qty: number | null; date: string | null}> = [];
  for (const l of raw) {
    if (!l || !UUID.test(l.id ?? '')) return {ok: false, error: PO_ERROR.line_not_found};
    if (l.qty == null) {
      lines.push({id: l.id, qty: null, date: null});
      continue;
    }
    const qty = intIn(l.qty, 0, MAX_QTY);
    if (qty == null) return {ok: false, error: 'Received qty is a whole number, 0 or more.'};
    if (!ISO_DAY.test(l.date ?? '') || Number.isNaN(Date.parse(l.date as string))) return {ok: false, error: PO_ERROR.bad_date};
    lines.push({id: l.id, qty, date: l.date});
  }
  if (!lines.length) return {ok: false, error: 'Nothing to save.'};
  try {
    const ids = [...new Set(lines.map((l) => l.id))];
    const stores = await poLineStores(e.companyId, ids);
    if (stores.size !== ids.length) return {ok: false, error: PO_ERROR.line_not_found};
    const out = outOfScopeStores(e.ctx.storeScope, [...new Set(stores.values())]);
    if (out.length) return {ok: false, error: `Store ${out[0]} is outside your access.`};
    const changed = await receivePoLines(e.companyId, e.ctx.storeScope ?? null, {lines, by: e.by, today: manilaDate()});
    // Received counts as delivered in form vs. sales: re-run the checks for these stores so
    // their flags reflect it now. The receipt is saved either way.
    await runChecks(e.companyId, [...new Set(stores.values())]).catch((err) => console.error('receivePoLinesAction runChecks', err));
    refresh(e.companyId, []);
    revalidatePath('/flags');
    return {ok: true, changed};
  } catch (err) {
    return poError(err, 'receivePoLinesAction', 'Could not save what was received. Please try again.');
  }
}

/** The paper form's Module field (free text until its meaning is confirmed). */
export async function setPoModuleAction(input: {company: string | null; id: string; module: string | null}): Promise<ActionResult> {
  const e = await editorContext(input.company);
  if ('error' in e) return {ok: false, error: e.error as string};
  if (!UUID.test(input.id ?? '')) return {ok: false, error: 'Purchase order not found.'};
  const module = typeof input.module === 'string' ? input.module.trim().slice(0, 80) || null : null;
  try {
    const store = await poStore(e.companyId, input.id);
    if (!store) return {ok: false, error: 'Purchase order not found.'};
    if (outOfScopeStores(e.ctx.storeScope, [store]).length) return {ok: false, error: `Store ${store} is outside your access.`};
    await setPoModule(e.companyId, input.id, module, e.by);
    revalidatePath('/stock', 'layout');
    return {ok: true};
  } catch (err) {
    console.error('setPoModuleAction', err);
    return {ok: false, error: 'Could not save the module. Please try again.'};
  }
}

// ── The PO form (NICH-17, PO leg) ─────────────────────────────────────────────────────
// Company-wide editors only: the PO form decides which products are active everywhere.

const FORM_ID = /^[0-9a-f-]{36}$/i;

async function poFormEditor(company: string | null) {
  const e = await editorContext(company);
  if ('error' in e) return {error: e.error as string} as const;
  if (e.ctx.storeScope) return {error: 'Only company-wide roles can change the PO form.'} as const;
  return e;
}

function refreshPoForm(companyId: string) {
  revalidateTag(glTags.poForm(companyId), {expire: 0});
  refresh(companyId, ['forecast']);
  revalidatePath('/stock/po-form');
  revalidatePath('/stock/audit', 'layout');
}

function poFormFail(where: string, err: unknown): {ok: false; error: string} {
  if (err instanceof PoFormError) return {ok: false, error: err.message};
  console.error(where, err);
  return {ok: false, error: 'Could not update the PO form. Please try again.'};
}

export async function setPoFormItemAction(input: {company: string | null; form: string; item: string; on: boolean}): Promise<ActionResult> {
  const e = await poFormEditor(input.company);
  if ('error' in e) return {ok: false, error: e.error ?? 'Not authorized.'};
  if (!FORM_ID.test(input.form ?? '') || !ITEM.test(input.item ?? '')) return {ok: false, error: 'Product not found.'};
  try {
    await setPoFormItem(e.companyId, input.form, input.item, Boolean(input.on));
    refreshPoForm(e.companyId);
    return {ok: true};
  } catch (err) {
    return poFormFail('setPoFormItemAction', err);
  }
}

export async function activatePoFormAction(input: {company: string | null; form: string}): Promise<ActionResult> {
  const e = await poFormEditor(input.company);
  if ('error' in e) return {ok: false, error: e.error ?? 'Not authorized.'};
  if (!FORM_ID.test(input.form ?? '')) return {ok: false, error: 'That PO form was not found.'};
  try {
    await activatePoForm(e.companyId, input.form, e.by);
    refreshPoForm(e.companyId);
    return {ok: true};
  } catch (err) {
    return poFormFail('activatePoFormAction', err);
  }
}

export async function discardPoFormDraftAction(input: {company: string | null; form: string}): Promise<ActionResult> {
  const e = await poFormEditor(input.company);
  if ('error' in e) return {ok: false, error: e.error ?? 'Not authorized.'};
  if (!FORM_ID.test(input.form ?? '')) return {ok: false, error: 'That PO form was not found.'};
  try {
    await discardPoFormDraft(e.companyId, input.form);
    refreshPoForm(e.companyId);
    return {ok: true};
  } catch (err) {
    return poFormFail('discardPoFormDraftAction', err);
  }
}
