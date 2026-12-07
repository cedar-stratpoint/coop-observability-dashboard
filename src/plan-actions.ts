'use server';

import {revalidatePath, updateTag} from 'next/cache';
import type {ActionResult} from './pos-actions';
import {planEditor} from './plan-auth';
import {PLAN_TAG, getGmvActuals, getPlanForSave, planClient} from './plan-data';
import {OVERRIDE_MSG, currentMonthKey, gmvSnapshot, isOverride, MONTH_NOT_OVER, closeBlocker, monthEnded, monthTag, validateLine} from './plan-compute';
import {cleanTyped, isInputTargetId, planTargetSave, typedOutcome} from './plan-save';
import {SHEET_TARGET_IDS} from './plan-sheet';
import {phDay} from './custom-range';
import {PLAN_WEB_TAG} from './crm-cache';
import {POS_TAGS} from './pos-cache';

// Business Health Report writes. The ONLY write path for typed monthly lines: the editor check re-reads memberships (src/plan-auth.ts), input
// is validated here, and the save is one SECURITY DEFINER RPC (supabase/plan_report.sql) that compares the value the person last saw and writes
// the change and its log row in one transaction. Middleware gates URLs, not actions, so every action checks for itself.

const RPC_ERRORS: Record<string, string> = {
  stale_value: 'Someone else changed this just now. The page has been refreshed, check the new number and try again.',
  month_closed: 'This month is closed. Unlock it with a reason before changing it.',
  negative_cost: 'This number cannot be negative.',
  invalid_line: 'Unknown line.',
  invalid_month: 'Unknown month.',
  already_closed: 'This month was just closed by someone else.',
  month_not_over: 'This month is not over yet. It can be closed once the month has ended.',
  gmv_incomplete: 'Marketplace, Website and Events data must all be complete before a month can be closed. Check the GMV numbers and try again.',
  earlier_month_open: 'An earlier month is still open. Cash carries from month to month, so close the oldest unclosed month first.',
  month_incomplete: 'Close needs every typed line to hold a value (0 counts). Fill in the empty ones first.',
  reason_required: 'Say why you are unlocking this month.',
  not_closed: 'This month is not closed.',
  no_plan_version: 'There is no plan version stored yet.',
  invalid_snapshot: 'Could not take the GMV snapshot. Please try again.',
  stale_version: 'Someone else changed the plan just now. The page has been refreshed, check the new targets and try again.',
  unknown_target: 'That target is not in the plan.',
  calculated_target: 'Total GMV is calculated from the three channels, so it cannot be typed.',
  derived_target: 'That target is calculated by the workbook from other targets, so it cannot be typed.',
  invalid_meta: 'Could not read what was typed. Refresh the page and try again.',
  no_changes: 'Change at least one target first.',
  invalid_part: 'That breakdown does not belong to this line.',
  invalid_change: 'One of the targets is not a valid number.',
  event_costs_split: 'Event costs for this month follows its 4 lines (booth / venue rent, Ditas & manpower, transport, samples). Change those instead.',
};
const rpcMessage = (message: string | undefined): string => RPC_ERRORS[(message ?? '').trim()] ?? 'Could not save. Please try again.';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])-01$/;

/** An override cell (BHR-10) says a refusal in its own words: the closed month by name, and what a stale save does to the cell. */
const overrideMessage = (code: string, month: string): string | null => (code === 'month_closed' ? OVERRIDE_MSG.closed(monthTag(month)) : code === 'stale_value' ? OVERRIDE_MSG.stale : null);

const TYPED_BAD = 'Could not read what was typed. Refresh the page and try again.';

/**
 * Save one typed line for one month, or (BHR-10) an override of a P&L line (src/plan-compute.ts OVERRIDE_IDS). `amountPhp` is pesos (null clears the
 * cell; for an override, null is Reset: the synced or formula value comes back); `expected` is the value the page showed (null = it was empty).
 * BHR-11: `typed` (optional) = the computed actual the person typed when Coop worked this line out for them (src/plan-solve.ts): {line, side
 * 'actual', month, value}. It is a label for History only, stored on the log row: the saved number is `amountPhp`, an input, and every computed
 * actual is worked out from the inputs when the page reads them, so nothing computed is ever stored.
 */
export async function savePlanLineAction(input: {month: string; metric: string; amountPhp: number | null; expected: number | null; typed?: unknown}): Promise<ActionResult> {
  const editor = await planEditor();
  if (!editor) return {ok: false, error: 'Not authorized. You need to be a Coop Admin or a Zoomy admin to change these numbers.'};
  if (!input || typeof input.month !== 'string' || !MONTH.test(input.month)) return {ok: false, error: 'Unknown month.'};
  const bad = validateLine(input.metric, input.amountPhp);
  if (bad) return {ok: false, error: bad};
  if (input.expected !== null && (typeof input.expected !== 'number' || !Number.isFinite(input.expected))) return {ok: false, error: 'Unreadable previous value. Refresh the page.'};
  const typed = cleanTyped(input.typed, 'actual');
  if (typed === 'bad') return {ok: false, error: TYPED_BAD};
  const sb = planClient();
  if (!sb) return {ok: false, error: 'Demo mode: no database is connected, so nothing was saved.'};
  // p_meta only when there is one: a plain save calls the RPC exactly as before BHR-11.
  const {error} = await sb.rpc('plan_set_actual', {p_month: input.month, p_metric: input.metric, p_amount: input.amountPhp, p_expected: input.expected, p_by: editor.email, ...(typed ? {p_meta: typed} : {})});
  if (error) {
    if (error.message?.trim() === 'stale_value') revalidatePath('/health-report');
    else if (!RPC_ERRORS[error.message?.trim() ?? '']) console.error('savePlanLineAction', error.message);
    return {ok: false, error: (isOverride(input.metric) && overrideMessage(error.message?.trim() ?? '', input.month)) || rpcMessage(error.message)};
  }
  updateTag(PLAN_TAG); // BHR-15: the Sales page's Offline net reads Event costs through a PLAN_TAG cache
  revalidatePath('/health-report');
  return {ok: true};
}


const NOT_ALLOWED = 'Not authorized. You need to be a Coop Admin or a Zoomy admin to change these numbers.';

/**
 * Close a month: the server takes the GMV snapshot NOW (from Coop's own readers, never from the browser) and one RPC records the close, the
 * snapshot and the plan version, and locks the month's cells. Only after the month has ended (Manila time), only with all three GMV channels complete (checked here and in the RPC), and only with every typed line filled (the RPC checks).
 */
export async function closeMonthAction(input: {month: string}): Promise<ActionResult> {
  const editor = await planEditor();
  if (!editor) return {ok: false, error: NOT_ALLOWED};
  if (!input || typeof input.month !== 'string' || !MONTH.test(input.month)) return {ok: false, error: 'Unknown month.'};
  const today = phDay(Date.now());
  if (!monthEnded(input.month, today)) return {ok: false, error: MONTH_NOT_OVER(monthTag(input.month))};
  const sb = planClient();
  if (!sb) return {ok: false, error: 'Demo mode: no database is connected, so nothing was saved.'};
  const snapshot = gmvSnapshot(await getGmvActuals([input.month], currentMonthKey(new Date()), {fresh: true}));
  // The same snapshot is what the RPC stores and validates again: a month closes only with all three channels complete.
  const blocked = closeBlocker({month: input.month, today, tag: monthTag(input.month), gmv: snapshot});
  if (blocked) return {ok: false, error: blocked};
  const {error} = await sb.rpc('plan_close_month', {p_month: input.month, p_by: editor.email, p_gmv: snapshot});
  if (error) {
    if (!RPC_ERRORS[error.message?.trim() ?? '']) console.error('closeMonthAction', error.message);
    revalidatePath('/health-report');
    return {ok: false, error: rpcMessage(error.message)};
  }
  revalidatePath('/health-report');
  return {ok: true};
}

/** Unlock a closed month. A reason is required; the RPC logs it in the same transaction as the unlock. The month needs Close month again. */
export async function unlockMonthAction(input: {month: string; reason: string}): Promise<ActionResult> {
  const editor = await planEditor();
  if (!editor) return {ok: false, error: NOT_ALLOWED};
  if (!input || typeof input.month !== 'string' || !MONTH.test(input.month)) return {ok: false, error: 'Unknown month.'};
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (!reason) return {ok: false, error: rpcMessage('reason_required')};
  if (reason.length > 500) return {ok: false, error: 'Keep the reason under 500 characters.'};
  const sb = planClient();
  if (!sb) return {ok: false, error: 'Demo mode: no database is connected, so nothing was saved.'};
  const {error} = await sb.rpc('plan_unlock_month', {p_month: input.month, p_reason: reason, p_by: editor.email});
  if (error) {
    if (!RPC_ERRORS[error.message?.trim() ?? '']) console.error('unlockMonthAction', error.message);
    revalidatePath('/health-report');
    return {ok: false, error: rpcMessage(error.message)};
  }
  revalidatePath('/health-report');
  return {ok: true};
}

/**
 * Change targets as a NEW plan version (BHR-05; BHR-10 Slice D; BHR-11). The client sends only the INPUT cell(s) it changes (an input target, or the
 * input Coop's solver picked for a typed computed cell) and the version it showed; it never sends a computed number. The server loads that version
 * itself (getPlanForSave: newest, closed months overlaid), applies the change(s) and works every formula target out again with the workbook's formulas
 * (src/plan-save.ts planTargetSave), then writes the inputs plus every target that moved, in open months only, through ONE plan_edit_targets call =
 * one new version (lock + expected-version check in the RPC). Every month that is not closed can be changed, past ones too (BHR-11); a setting is
 * written to every open month. A closed month is never written. `typed` (optional) = the computed cell the person typed ({line, side, month,
 * value}; an actual side only when the part Coop changed for it is a plan setting); for a target the server adds what that cell held before and holds now, and stores it on the version for History. Reason required (the grid
 * sends the person's or an automatic one). A change that moves nothing (the same value, or a setting when every month is closed) writes no version
 * and returns `{ok: true, unchanged: true}`, so the page says "Nothing changed" instead of "Saved as a new plan version".
 */
export async function editTargetsAction(input: {changes: Array<{month: string; metric: string; value: number}>; reason: string; expectedVersion: number; typed?: unknown}): Promise<ActionResult | {ok: true; unchanged: true}> {
  const editor = await planEditor();
  if (!editor) return {ok: false, error: NOT_ALLOWED};
  const reason = typeof input?.reason === 'string' ? input.reason.trim() : '';
  if (!reason) return {ok: false, error: 'Say why you are changing the plan. A reason is required.'};
  if (reason.length > 500) return {ok: false, error: 'Keep the reason under 500 characters.'};
  const changes = input.changes;
  if (!Array.isArray(changes) || changes.length === 0) return {ok: false, error: rpcMessage('no_changes')};
  if (changes.length > 400) return {ok: false, error: 'Too many changes at once.'};
  for (const c of changes) {
    if (!c || typeof c.month !== 'string' || !MONTH.test(c.month)) return {ok: false, error: 'Unknown month.'};
    if (c.metric === 'gmv_total') return {ok: false, error: rpcMessage('calculated_target')};
    if (typeof c.metric !== 'string' || !SHEET_TARGET_IDS.includes(c.metric)) return {ok: false, error: rpcMessage('unknown_target')};
    if (!isInputTargetId(c.metric)) return {ok: false, error: rpcMessage('derived_target')};
    if (typeof c.value !== 'number' || !Number.isFinite(c.value) || Math.abs(c.value) > 1e12) return {ok: false, error: rpcMessage('invalid_change')};
  }
  if (typeof input.expectedVersion !== 'number' || !Number.isInteger(input.expectedVersion)) return {ok: false, error: 'Unreadable plan version. Refresh the page.'};
  // Usually the typed target; an ACTUAL typed in the modal whose part Coop changed was a plan setting arrives here too (History keeps it).
  const typed = cleanTyped(input.typed, 'any');
  if (typed === 'bad') return {ok: false, error: TYPED_BAD};
  const sb = planClient();
  if (!sb) return {ok: false, error: 'Demo mode: no database is connected, so nothing was saved.'};
  const refused = (code: string): ActionResult => { updateTag(PLAN_TAG); revalidatePath('/health-report'); return {ok: false, error: rpcMessage(code)}; };
  const loaded = await getPlanForSave();
  if (!loaded) return {ok: false, error: 'Could not read the plan to work the targets out. Nothing was saved. Please try again.'};
  // Work out from exactly the version the person saw: a newer one means someone saved first (the RPC checks again under its lock).
  if (loaded.plan.versionId !== input.expectedVersion) return refused('stale_version');
  const save = planTargetSave(loaded.plan, loaded.closes, changes.map((c) => ({month: c.month, metric: c.metric, value: c.value})));
  if (!save.ok) return save.code === 'no_value' ? {ok: false, error: `That change leaves ${save.line} with no value (it would divide by zero), so it was not saved.`} : refused(save.code);
  if (save.writes.length === 0) return {ok: true, unchanged: true}; // nothing moves: no new version
  // The version's meta: what the person typed, and the stepped-driver months typed over so far (worked out here from the edits and the base
  // version's pins, never taken from the browser; src/plan-model.ts steppedSeries). Neither: no meta, the RPC called as before.
  const pins = Object.keys(save.pins).length ? {pins: save.pins} : null;
  const meta = typed || pins ? {...(typed ? typedOutcome(typed, loaded.plan.months, save) : {}), ...pins} : null;
  const {error} = await sb.rpc('plan_edit_targets', {p_changes: save.writes, p_reason: reason, p_by: editor.email, p_expected_version: input.expectedVersion, ...(meta ? {p_meta: meta} : {})});
  if (error) {
    if (!RPC_ERRORS[error.message?.trim() ?? '']) console.error('editTargetsAction', error.message);
    return refused(error.message ?? '');
  }
  updateTag(PLAN_TAG);
  revalidatePath('/health-report');
  return {ok: true};
}

// BHR-09: everything the report's GMV rows read through a cache. The Website read (PLAN_WEB_TAG) is kept until this runs; POS and the
// marketplace tags also expire on their own short timers, and are included so one click shows every channel as of now.
const HEALTH_REPORT_SYNC_TAGS = [PLAN_WEB_TAG, POS_TAGS.orders, POS_TAGS.events, 'digest-archive'] as const;

/**
 * The report's Refresh: expire the cached GMV reads so the page re-renders with fresh numbers on this click (updateTag, not
 * stale-while-revalidate). Same gate as the other report actions; a non-editor does not see the button, and a call anyway does nothing.
 */
export async function syncHealthReport(): Promise<void> {
  if (!(await planEditor())) return;
  for (const tag of HEALTH_REPORT_SYNC_TAGS) updateTag(tag);
}
