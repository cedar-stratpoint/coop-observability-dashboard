// RET-19 Task 6: fixing a lead's Instagram handle. Pure: the server action (spin-leads-actions.ts) injects the session, the database and the clock.
// The fix lives in spin_wheel_leads.instagram_fixed beside the original `instagram`, never over it. Nothing is sent: it records what the team found.
import {igHandle} from './customer-links';
import {isMissingColumn, spinLeadsNotSetUp, type DbError} from './supabase-errors';

const HANDLE = /^[a-z0-9._]{1,30}$/;
export const INVALID_HANDLE = 'That is not a valid Instagram handle (letters, numbers, dots and underscores, up to 30).';
export const FIX_NOT_SET_UP = 'Fixing a handle is not set up yet in this environment (supabase/spin_wheel_leads_fixes.sql has not been applied). Nothing was saved.';

export type FixCheck = {ok: true; handle: string | null} | {ok: false; error: string};

/** The handle to store: normalised; null (clear the fix) when empty or the same as the original. */
export function validateFix(raw: string, original: string | null): FixCheck {
  const handle = igHandle(raw);
  if (!handle || handle === igHandle(original)) return {ok: true, handle: null};
  return HANDLE.test(handle) ? {ok: true, handle} : {ok: false, error: INVALID_HANDLE};
}

export type FixResult = {ok: true; handle: string | null} | {ok: false; error: string};

export interface FixDeps {
  /** The signed-in email, or null with no session. */
  actor: () => Promise<string | null>;
  original: (leadId: string) => Promise<{found: true; instagram: string | null} | {found: false}>;
  /** Returns the database error, or null. */
  update: (leadId: string, patch: {instagram_fixed: string | null; fixed_by: string | null; fixed_at: string | null}) => Promise<DbError | null>;
  now: () => string;
}

export async function fixLeadWith(deps: FixDeps, leadId: string, raw: string): Promise<FixResult> {
  const by = await deps.actor();
  if (!by) return {ok: false, error: 'Sign in again to fix a handle.'};
  const lead = await deps.original(leadId);
  if (!lead.found) return {ok: false, error: 'That lead was not found. Refresh the page.'};
  const check = validateFix(raw, lead.instagram);
  if (!check.ok) return check;
  const {handle} = check;
  const error = await deps.update(leadId, {instagram_fixed: handle, fixed_by: handle ? by : null, fixed_at: handle ? deps.now() : null});
  if (error) {
    console.warn(`spin-leads fix: update failed: ${error.message}`);
    return {ok: false, error: isMissingColumn(error) ? spinLeadsNotSetUp('Fixing a handle', error) : 'Saving the handle failed. Nothing was saved.'};
  }
  return {ok: true, handle};
}
