// BHR-11: the order a breakdown-modal save writes in, pure (the page hands in the two save actions). The target parts go first as ONE plan version,
// then each actual part as a line save. Each write is atomic and checked on the server; what this decides is what the person is told when a later
// write fails after an earlier one saved, and where the typed result (History's "CM1 actual · Oct'26") is stored. No I/O of its own.
import {monthTag, type TypedMeta} from './plan-compute';
import {lineName} from './plan-history';
import type {ActualSave} from './plan-breakdown';
import type {TargetChange} from './plan-save';

/** What saveTargets returns when the change moved no target (the same value, or a setting with every month closed): no version was written. */
export const NOTHING_MOVED: unique symbol = Symbol('nothing moved');
export type TargetsSaved = string | null | typeof NOTHING_MOVED;

export interface WriteIo {
  /** One plan version from input target changes; null = saved, NOTHING_MOVED = nothing to write (no version), else why not. */
  saveTargets: (changes: TargetChange[], reason: string, typed?: TypedMeta) => Promise<TargetsSaved>;
  /** One actual line; null = saved, else why not. */
  saveLine: (a: ActualSave, typed?: TypedMeta) => Promise<string | null>;
}
export interface WriteResult {
  /** Null when everything saved. When an earlier write saved, it says so first ("Plan version saved; ... not saved: <why>"). */
  err: string | null;
  savedTargets: boolean;
  /** The target parts moved nothing, so no version was written (the save may still have written actual lines). */
  unchangedTargets: boolean;
  savedActuals: ActualSave[];
  /** Which write carried the typed result: the version, the first actual line, or none. */
  typedOn: 'targets' | 'actual' | null;
}

/**
 * Writes a save: `targets` as one version, then `actuals` in order, stopping at the first refusal. The typed result rides on the FIRST write
 * (the version when there is one), so History names it even when a later write fails. Nothing saved: the raw error.
 */
export async function writeParts(parts: {targets: TargetChange[]; actuals: ActualSave[]; reason: string; typed: TypedMeta | null}, io: WriteIo): Promise<WriteResult> {
  const {targets, actuals, reason, typed} = parts;
  const out: WriteResult = {err: null, savedTargets: false, unchangedTargets: false, savedActuals: [], typedOn: typed ? (targets.length ? 'targets' : actuals.length ? 'actual' : null) : null};
  if (targets.length) {
    const r = await io.saveTargets(targets, reason, typed ?? undefined);
    if (r === NOTHING_MOVED) out.unchangedTargets = true;
    else if (r) { out.err = r; return out; }
    else out.savedTargets = true;
  }
  for (const [k, a] of actuals.entries()) {
    const e = await io.saveLine(a, k === 0 && out.typedOn === 'actual' ? typed ?? undefined : undefined);
    if (e) { out.err = e; break; }
    out.savedActuals.push(a);
  }
  if (out.err && (out.savedTargets || out.savedActuals.length)) {
    const failed = actuals[out.savedActuals.length];
    const n = out.savedActuals.length;
    const done = [out.savedTargets ? 'Plan version saved' : '', n ? `${n} actual line${n > 1 ? 's' : ''} saved` : ''].filter(Boolean).join(', ');
    out.err = `${done}; ${lineName(failed.metric) ?? 'a line'} actual for ${monthTag(failed.month)} not saved: ${out.err}`;
  }
  return out;
}

/** A save that wrote nothing and failed nothing (the target parts moved nothing, no actual line): the page says "Nothing changed", no Undo. */
export const nothingChanged = (w: WriteResult): boolean => !w.err && !w.savedTargets && w.savedActuals.length === 0;
