'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {focusInto} from './dialog-focus';
import {ChevronRight, X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {fmtPh} from '@/src/crm-compute';
import {OVERRIDE_SOURCE, monthTag, type TypedMeta} from '@/src/plan-compute';
import {OVERRIDE_ROW, sheetRow} from '@/src/plan-sheet';
import {breakdown, lineLabel, recompute, recomputeTargets, resultTypeable, type ModelInputs, type ModelLines, type Operand} from '@/src/plan-model';
import {invalidReason, isSingleDriver, option, optionParts, type SolveOption} from '@/src/plan-solve';
import {
  actualKey, affix, applyDraft, cellKey, displayLines, storedStale, cellKind, changedLines, fmtValue, groupChanges, inputText, nowIndex, parseInput, partLocked, partName, sameCell, typedMeta, valueAt,
  type Cell, type DraftEntry, type LineChange,
} from '@/src/plan-breakdown';
import {FOLLOWS_TEXT, type CellRef, type HistoryItem} from '@/src/plan-history';

// BHR-11: the breakdown modal (approved mockup knowledge/tasks/2026-12-04-bhr-11-mockup.html). Every number on the grid opens it: the cell's formula
// broken into its parts, each input / typed / synced part editable in place, each computed part drilling into its own breakdown. The result can be
// typed too: Coop lists the parts that can reach it (src/plan-solve.ts) and changes the one picked. "Lines that change" follows every keystroke (one
// recompute); the options are solved on a short pause, the visible ones first, so typing never waits. One Save writes the parts only, never a formula.

/** Everything the modal holds, so "show in grid" can park it and "Back to edit" bring it back as it was. */
export interface ModalState {
  stack: Cell[];
  draft: Record<string, DraftEntry>;
  /** The text in each drafted input (so "3." is not reformatted while typed). */
  texts: Record<string, string>;
  /** A result typed into a computed cell (keyed by the cell). */
  rt: {key: string; text: string} | null;
  /** The option picked (a part key), or null for the first one that works. */
  sel: string | null;
  more: boolean;
  /** The options solved so far for one goal and draft (`sig`): kept with the rest, so "Back to edit" does not solve them again. */
  solved?: {sig: string; by: Record<string, SolveOption>};
  /** A save is in flight: nothing closes the modal (Cancel, ✕, Escape, the scrim) until it answers, so a failure is shown here, never lost. */
  saving?: boolean;
}
export const SAVE_THREW = 'Could not reach Coop. Nothing may have saved; check History.';
/**
 * One save: `saving` on while it runs and ALWAYS off after (try/finally), so a save that throws (a network drop, a deploy, a 500 from a
 * server action) never leaves the modal stuck open; the person reads why in the modal. setState after the modal closed is a no-op.
 */
export async function runSave(save: () => Promise<string | null>, setState: (f: (s: ModalState) => ModalState) => void, setErr: (e: string | null) => void): Promise<void> {
  setState((s) => ({...s, saving: true})); setErr(null);
  try {
    const err = await save();
    if (err) setErr(err);
  } catch {
    setErr(SAVE_THREW);
  } finally {
    setState((s) => ({...s, saving: false}));
  }
}
/** Whether the modal may close now: never while a save is in flight. */
export const closeAllowed = (s: ModalState): boolean => !s.saving;
/** After a save: close the modal only if it is still the one that started the save (another cell's modal opened meanwhile stays open). */
export const closeIfSaved = <M extends {id: number}>(m: M | null, savedId: number | undefined): M | null => (m && m.id === savedId ? null : m);
export const freshState = (start: Cell): ModalState => ({stack: [start], draft: {}, texts: {}, rt: null, sel: null, more: false});
/** What a set of solved options belongs to: the cell, the goal typed and the parts drafted. */
export const solveSig = (cell: Cell, goal: number | null, drafted: readonly DraftEntry[]): string => `${cellKey(cell)}|${goal}|${drafted.map((d) => `${cellKey(d.cell)}=${d.value}`).join(',')}`;

export interface SaveRequest {
  draft: DraftEntry[];
  typed: TypedMeta | null;
  /** The model before and after: what the toast names and what flashes. */
  base: ModelLines;
  next: ModelLines;
  changes: LineChange[];
  focus: Cell;
}
export interface BreakdownProps {
  inputs: ModelInputs;
  nowKey: string;
  /** May type at all (an editor); targets also need a stored plan version. */
  canEdit: boolean;
  canEditTargets: boolean;
  state: ModalState;
  setState: (s: ModalState | ((s: ModalState) => ModalState)) => void;
  onClose: (refocus: boolean) => void;
  onSave: (r: SaveRequest) => Promise<string | null>;
  /** "show in grid": park the modal and light the part's cell up. */
  onLocate?: (p: Cell) => void;
  /** The History entries of a cell, and the two History actions. */
  history?: {of: (c: Cell) => HistoryItem[]; cellRef: (c: Cell) => CellRef | null; revert: (item: HistoryItem) => void; open: (cell: CellRef) => void} | null;
}

const BTN = 'inline-flex min-h-9 items-center justify-center rounded-full border border-border bg-card px-3.5 text-[13px] font-medium transition-[border-color,transform] duration-150 ease-out enabled:hover:border-primary enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none max-md:min-h-11';
const BTN_PRIMARY = 'border-primary bg-primary text-primary-foreground enabled:hover:border-primary';
const LINK = 'cursor-pointer whitespace-nowrap rounded text-xs font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const TAG: Record<string, string> = {input: '✎ input', typed: '✎ typed', synced: '⚡ synced', computed: 'ƒ computed', constant: 'fixed'};
const SOLVE_DELAY = 250;
const SHOWN = 6;

/** A small "₱ [ 104.5 ] k" input, the unit around the number. */
function NumInput({id, line, value, label, disabled, tone, placeholder = 'empty', onChange}: {placeholder?: string; id?: string; line: Cell['line']; value: string; label: string; disabled: boolean; tone?: 'draft' | 'adjusted'; onChange: (t: string) => void}) {
  const {pre, suf} = affix(line);
  return (
    <label className={cn('flex h-[34px] w-[124px] items-center gap-1 rounded-lg border border-border bg-card px-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30 max-[420px]:w-[108px]',
      tone === 'draft' && 'border-[var(--amber-fg)] bg-[var(--amber-bg)]', tone === 'adjusted' && 'border-primary bg-accent', disabled && 'bg-muted/60')}>
      <span className="sr-only">{label}</span>
      {pre && <span aria-hidden className="text-xs text-muted-foreground">{pre}</span>}
      <input id={id} type="text" inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder} disabled={disabled} data-modal-input onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-right text-base font-semibold tabular-nums outline-none disabled:text-muted-foreground placeholder:font-normal placeholder:text-muted-foreground md:text-[13px]" />
      {suf && <span aria-hidden className="text-xs text-muted-foreground">{suf}</span>}
    </label>
  );
}

/** One row of the breakdown: the operator, the part's name (with its kind and month), then its input or its value with "breakdown ›". */
function Row({op, after, name, small, note, kindTag, result, children}: {op: string; after?: string; name: React.ReactNode; small?: string; note?: string; kindTag?: string; result?: boolean; children: React.ReactNode}) {
  return (
    <div data-breakdown-row className={cn('grid min-h-12 grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-2.5 py-1.5 last:border-b-0 max-[420px]:grid-cols-[34px_minmax(0,1fr)_auto] max-[420px]:px-2',
      result && 'border-t-2 border-t-foreground/50 bg-muted/50')}>
      <span className="whitespace-nowrap text-[12.5px] tabular-nums text-muted-foreground">{op}</span>
      <span className="min-w-0 leading-tight">
        {name}{small && <span className="ml-1 text-[11px] text-muted-foreground">{small}</span>}
        {kindTag && <small className="block text-[11px] text-muted-foreground">{kindTag}</small>}
        {note && <small className="block text-[11px] text-[var(--bhr-warn)]">{note}</small>}
      </span>
      <span className="flex items-center justify-end gap-2">{children}{after && <span className="text-[12.5px] text-muted-foreground">{after}</span>}</span>
    </div>
  );
}

/**
 * The modal's content. Presentational over `state` (the page owns it, so a parked edit survives "show in grid"); rendered on the server in tests.
 */
export function BreakdownPanel({inputs, nowKey, canEdit, canEditTargets, state, setState, onClose, onSave, onLocate, history}: BreakdownProps) {
  const {months} = inputs.plan;
  const nowIdx = nowIndex(months, nowKey);
  const top = state.stack[state.stack.length - 1];
  const topKey = cellKey(top);
  // Shown numbers are the page's (stored targets + what the draft moves them by); the solver works on the raw model and the goal is moved by the
  // cell's offset between the two, so a typed result lands on what the person sees.
  const baseTargets = useMemo(() => recomputeTargets(inputs.plan), [inputs.plan]);
  const base = useMemo(() => displayLines(inputs, baseTargets), [inputs, baseTargets]);
  const stale = useMemo(() => storedStale(inputs, baseTargets), [inputs, baseTargets]);
  // The parts typed that really change (typing a part's own value back is no change; emptying an actual clears it, or puts a synced GMV back).
  const drafted = useMemo(() => Object.values(state.draft).filter((d) => {
    if (d.value === null) return d.cell.side === 'actual' && (inputs.raw?.[actualKey(d.cell.line) ?? '']?.[d.cell.month ?? 0] ?? null) !== null;
    const now = valueAt(base, d.cell, nowIdx);
    return now === null || inputText(d.cell.line, d.value) !== inputText(d.cell.line, now);
  }), [state.draft, base, inputs.raw, nowIdx]);
  const dInputs = useMemo(() => applyDraft(inputs, drafted), [inputs, drafted]);
  // On a stale version a target save rewrites every open formula target to its recompute: once the draft (or a typed target result) can save a
  // target, show and solve what the save writes (raw), not stored + delta. Untouched, the modal still equals the grid.
  const rtEarly = state.rt?.key === topKey ? parseInput(top.line, state.rt.text) : null;
  const writtenD = stale && (drafted.some((d) => d.cell.side === 'target') || (top.side === 'target' && !!rtEarly && 'value' in rtEarly));
  const dLines = useMemo(() => displayLines(inputs, baseTargets, dInputs, writtenD), [inputs, baseTargets, dInputs, writtenD]);
  const monthClosed = top.month !== null && !!inputs.closes?.[months[top.month]];
  const kind = cellKind(top, base, nowIdx);
  const computed = kind === 'computed';
  const unit = top.line === 'opening_cash' ? 'php' : sheetRow(top.line)?.unit;
  const readOnly = !canEdit || monthClosed || (top.side === 'target' && !canEditTargets);
  const lockedPart = (p: Cell) => readOnly || partLocked(p, inputs, nowIdx) || (p.side === 'target' && !canEditTargets);

  // A typed result: the goal, when it is a number and not what the cell shows already.
  const rtHere = state.rt?.key === topKey ? state.rt.text : null;
  const rtParsed = rtHere === null ? null : parseInput(top.line, rtHere);
  const goal = rtParsed && 'value' in rtParsed && fmtValue(top.line, rtParsed.value, top.month ?? nowIdx) !== fmtValue(top.line, valueAt(dLines, top, nowIdx), top.month ?? nowIdx) ? rtParsed.value : null;
  const raw = useMemo(() => (goal === null ? null : recompute(dInputs)), [goal, dInputs]);
  const offset = raw && !writtenD ? (valueAt(dLines, top, nowIdx) ?? 0) - (valueAt(raw, top, nowIdx) ?? 0) : 0;
  const parts = useMemo(() => (raw === null ? [] : optionParts(dInputs, top.line, top.month ?? nowIdx, top.side, raw)), [raw, dInputs, top, nowIdx]);
  const singleDriver = isSingleDriver(top.line, top.side, parts[0]);
  // A one-driver target says "Coop changes X"; when that driver can't reach the goal, the other parts are offered as a pick list instead.
  const firstSolved = parts[0] ? (state.solved?.sig === solveSig(top, goal, drafted) ? state.solved.by[cellKey(parts[0])] : undefined) : undefined;
  const single = singleDriver && !(firstSolved && (firstSolved.disabled || firstSolved.value === null));
  const fellBack = singleDriver && !single ? firstSolved : undefined;
  const visible = single ? parts.slice(0, 1) : state.more ? [...parts] : parts.slice(0, SHOWN);
  const selPart = state.sel ? parts.find((p) => cellKey(p) === state.sel) : undefined;
  if (selPart && !visible.includes(selPart)) visible.push(selPart);

  // Solve on a pause, the visible parts one by one (each its own task: typing is never blocked for long), dropped when the goal or draft moves.
  const sig = solveSig(top, goal, drafted);
  const solved = state.solved ?? {sig: '', by: {}};
  const by = solved.sig === sig ? solved.by : {};
  const want = visible.filter((p) => !by[cellKey(p)]).map(cellKey).join(',');
  useEffect(() => {
    if (goal === null || !want) return;
    let alive = true;
    const todo = visible.filter((p) => !by[cellKey(p)]);
    let t = setTimeout(function step() {
      if (!alive) return;
      const p = todo.shift();
      if (!p) return;
      const o0 = option(dInputs, top.line, top.month ?? nowIdx, top.side, goal - offset, p, raw ?? undefined);
      const o = {...o0, achieved: o0.achieved === null ? null : o0.achieved + offset};
      setState((s) => ({...s, solved: {sig, by: {...(s.solved?.sig === sig ? s.solved.by : {}), [cellKey(p)]: o}}}));
      t = setTimeout(step, 0);
    }, solved.sig === sig ? 0 : SOLVE_DELAY);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, want]);
  const solvedList = visible.map((p) => by[cellKey(p)]).filter((o): o is SolveOption => !!o);
  const working = goal !== null && solvedList.length < visible.length;
  const picked = goal === null ? null : (state.sel && by[state.sel] && !by[state.sel].disabled ? by[state.sel] : solvedList.find((o) => !o.disabled && o.value !== null) ?? null);

  // The final draft: the parts typed, plus the part Coop changes for a typed result.
  const final = useMemo(() => {
    const out = drafted.filter((d) => !picked || !sameCell(d.cell, picked.part));
    if (picked && picked.value !== null) out.push({cell: picked.part, value: picked.value});
    return out;
  }, [drafted, picked]);
  const writtenF = writtenD || (stale && final.some((d) => d.cell.side === 'target'));
  const fLines = useMemo(() => (picked || writtenF !== writtenD ? displayLines(inputs, baseTargets, applyDraft(inputs, final), writtenF) : dLines), [picked, inputs, baseTargets, final, dLines, writtenF, writtenD]);
  const changes = useMemo(() => (final.length ? changedLines(base, fLines, nowIdx) : []), [final.length, base, fLines, nowIdx]);
  const grouped = groupChanges(changes, top, new Set(final.map((d) => cellKey(d.cell))));

  const b = breakdown(top.line, top.month ?? nowIdx, top.side, dLines);
  const errs = [
    ...drafted.filter((d) => d.value !== null).map((d) => { const why = invalidReason(d.cell, d.value as number); return why ? `${partName(d.cell, months)} ${why}.` : null; }),
    ...Object.entries(state.texts).map(([k, t]) => { const d = state.draft[k]; return d === undefined && t.trim() !== '' && 'bad' in parseInput(lineOfKey(k), t) ? 'Type a number.' : null; }),
    rtParsed && 'bad' in rtParsed ? 'Type a number for the result.' : null,
  ].filter((x): x is string => !!x);
  const plan = final.some((d) => d.cell.side === 'target');
  const canSave = !readOnly && final.length > 0 && errs.length === 0 && (goal === null || (picked !== null && !working));
  const pending = !!state.saving;
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const save = async () => {
    if (!canSave || pending) return;
    const typed = goal !== null && picked ? typedMeta(top, goal, months, nowIdx) : null;
    await runSave(() => onSave({draft: final, typed, base, next: fLines, changes, focus: top}), setState, setSaveErr);
  };

  const set = (f: (s: ModalState) => ModalState) => setState(f);
  const typePart = (p: Cell, text: string) => set((s) => {
    const k = cellKey(p), r = parseInput(p.line, text), draft = {...s.draft};
    if ('value' in r) draft[k] = {cell: p, value: r.value};
    else if ('empty' in r && p.side === 'actual') draft[k] = {cell: p, value: null};
    else delete draft[k];
    return {...s, draft, texts: {...s.texts, [k]: text}, rt: null, sel: null};
  });
  const drill = (p: Cell) => set((s) => ({...s, stack: [...s.stack, p], sel: null, more: false}));
  const crumb = (i: number) => set((s) => ({...s, stack: s.stack.slice(0, i + 1), sel: null, more: false}));
  const shownText = (p: Cell): string => {
    const k = cellKey(p);
    if (picked && sameCell(picked.part, p) && picked.value !== null) return inputText(p.line, picked.value);
    if (k in state.texts) return state.texts[k];
    return inputText(p.line, valueAt(base, p, nowIdx));
  };
  const mon = (m: number | null) => (m === null ? 'all months' : monthTag(months[m]));

  // Focus: the first input that can be typed (the result when one is typed), else Cancel; again after a drill.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const first = (rtHere !== null ? el.querySelector<HTMLInputElement>('#bm-result') : null) ?? el.querySelector<HTMLInputElement>('input[data-modal-input]:not(:disabled)') ?? el.querySelector<HTMLElement>('[data-modal-cancel]');
    first?.focus({preventScroll: true});
    if (first instanceof HTMLInputElement) first.select();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topKey]);

  const items = history?.of(top) ?? [];
  const last = items[0];
  const histRef = history?.cellRef(top) ?? null;
  const operandName = (o: Operand) => o.line === null ? o.label : lineLabel(o.line, o.month);
  const operandSmall = (o: Operand) => {
    const bits: string[] = [];
    if (o.side && o.side !== top.side) bits.push(o.side);
    if (o.month === null && o.line !== null && o.line !== 'opening_cash' && o.side === 'target') bits.push('plan setting');
    else if (o.month !== null && o.month !== top.month && o.line !== 'opening_cash') bits.push(o.month >= 0 && o.month < months.length ? monthTag(months[o.month]) : 'beyond the plan');
    return bits.join(' · ') || undefined;
  };
  const syncedNote = (p: Cell): string | undefined => {
    if (p.side !== 'actual' || p.line === 'opening_cash' || !OVERRIDE_ROW[p.line]) return undefined;
    const typedOver = (inputs.raw?.[OVERRIDE_ROW[p.line]]?.[p.month ?? 0] ?? null) !== null;
    return typedOver ? 'Typed over the synced number. Empty it to go back to the synced value.' : `⚡ synced from ${OVERRIDE_SOURCE[OVERRIDE_ROW[p.line]]}: typing over it stops Refresh changing it`;
  };
  const partRow = (o: Operand, i: number) => {
    const p: Cell | null = o.line === null || o.side === null ? null : {line: o.line, side: o.side, month: o.month};
    const inRange = !p || p.month === null || (p.month >= 0 && p.month < months.length);
    const editable = !!p && inRange && (o.kind === 'input' || o.kind === 'typed' || o.kind === 'synced');
    const k = p ? cellKey(p) : `c${i}`;
    let value: React.ReactNode;
    if (!p) value = <span className="font-semibold tabular-nums">{o.label === '' || o.label === 'zero' || o.label === '1' ? String(o.value ?? '') : (o.value ?? 0).toLocaleString('en-US')}</span>;
    else if (editable) {
      const adjusted = !!picked && sameCell(picked.part, p);
      value = <NumInput line={p.line} value={shownText(p)} label={partName(p, months)} disabled={lockedPart(p)} tone={adjusted ? 'adjusted' : k in state.draft && final.some((d) => sameCell(d.cell, p)) ? 'draft' : undefined} onChange={(t) => typePart(p, t)} />;
    } else {
      const now = inRange ? valueAt(fLines, p, nowIdx) : null, was = inRange ? valueAt(base, p, nowIdx) : null;
      const canDrill = inRange && !!breakdown(p.line, p.month ?? nowIdx, p.side, base);
      value = <>
        <span data-cv className={cn('whitespace-nowrap font-semibold tabular-nums', fmtValue(p.line, now, p.month ?? nowIdx) !== fmtValue(p.line, was, p.month ?? nowIdx) && 'text-primary')}>{fmtValue(p.line, now, p.month ?? nowIdx)}</span>
        {canDrill && <button type="button" data-drill className={LINK} onClick={() => drill(p)}>breakdown ›</button>}
      </>;
    }
    return <Row key={`${k}-${i}`} op={o.op} after={o.after} name={operandName(o)} small={operandSmall(o)} kindTag={p ? TAG[o.kind] : undefined} note={p ? syncedNote(p) : undefined}>{value}</Row>;
  };

  const goalText = goal === null ? '' : fmtValue(top.line, goal, top.month ?? nowIdx);
  const optText = (o: SolveOption) => `${o.current === null ? 'empty' : fmtValue(o.part.line, o.current, o.part.month ?? nowIdx)} → ${o.value === null ? '—' : fmtValue(o.part.line, o.value, o.part.month ?? nowIdx)}`;
  const closest = (o: SolveOption) => (!o.exact && o.achieved !== null ? ` (closest: ${fmtValue(top.line, o.achieved, top.month ?? nowIdx)})` : '');
  const locate = (p: Cell) => onLocate && <button type="button" data-locate className={LINK} onClick={() => onLocate(p)}>show in grid</button>;

  return (
    <div ref={root} className="grid gap-3 text-[13px]" data-breakdown={topKey}>
      {state.stack.length > 1 && (
        <nav aria-label="Breakdown path" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
          {state.stack.map((c, i) => i < state.stack.length - 1
            ? <span key={cellKey(c)} className="inline-flex items-center gap-1.5"><button type="button" data-crumb className={LINK} onClick={() => crumb(i)}>{lineLabel(c.line, c.month)}{c.month === null ? '' : ` · ${monthTag(months[c.month])}`}</button><ChevronRight aria-hidden className="size-3" /></span>
            : <span key={cellKey(c)}>{lineLabel(c.line, c.month)}</span>)}
        </nav>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-2.5">
        <div className="min-w-0">
          <h2 id="bm-title" className="font-serif text-[22px] font-normal leading-tight">{lineLabel(top.line, top.month)}</h2>
          <div className="mt-0.5 text-[12.5px] text-muted-foreground">
            {top.month === null ? 'Plan setting · all months' : `${monthTag(months[top.month])} · ${top.side}`}
            {monthClosed && <span data-month-closed className="ml-1.5 rounded-md bg-muted px-1.5 py-px text-[10.5px] font-semibold">Month closed</span>}
          </div>
        </div>
        <b data-modal-now className="pt-0.5 text-xl font-semibold tabular-nums">{fmtValue(top.line, valueAt(fLines, top, nowIdx), top.month ?? nowIdx)}</b>
        <button type="button" aria-label="Close" disabled={pending} data-modal-close onClick={() => onClose(true)} className="-mr-1 -mt-1 inline-flex size-9 items-center justify-center rounded-full text-muted-foreground enabled:hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 max-md:size-11"><X className="size-4" aria-hidden /></button>
      </div>

      {last && histRef && (
        <div data-last-change className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
          <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[10.5px] font-bold text-primary">{last.who.initials}</span>
          <span className="min-w-0">{last.who.name} changed this · {fmtPh(last.at)}{last.reason ? ` · “${last.reason}”` : ''}</span>
          <span className="flex-1" />
          {canEdit && last.follows && <span data-modal-follows>{FOLLOWS_TEXT}</span>}
          {canEdit && last.revertible && !last.closedMonth && !last.superseded && <button type="button" data-modal-revert className={cn(BTN, 'min-h-7 px-3 text-xs')} onClick={() => history?.revert(last)}>Revert</button>}
          <button type="button" data-modal-history className={cn(BTN, 'min-h-7 px-3 text-xs')} onClick={() => history?.open(histRef)}>History ({items.length})</button>
        </div>
      )}

      {b && (computed
        ? b.formulaText && <p className="text-muted-foreground">{lineLabel(top.line, top.month)} = <b className="font-semibold text-foreground">{b.formulaText}</b></p>
        : <p className="text-muted-foreground">{kind === 'synced' ? 'A synced number. You can type over it.' : kind === 'typed' ? 'A number you type.' : 'An input: every line built from it is worked out again.'}</p>)}

      {b?.hint && <p data-modal-hint className="rounded-lg bg-muted/60 px-3 py-2 text-muted-foreground">{b.hint}</p>}
      {!b ? <p className="rounded-lg bg-muted/60 px-3 py-2 text-muted-foreground">This line has no breakdown.</p>
        : b.note ? <p data-modal-note className="rounded-lg bg-[var(--status-crit)]/10 px-3 py-2 text-[var(--status-crit)]">{b.note}</p>
        : (
          <div className="overflow-hidden rounded-xl border border-border" data-breakdown-rows>
            {b.operands.map(partRow)}
            {computed && unit !== 'check' && (
              <Row op="=" name="Result" kindTag={readOnly || !resultTypeable(b) ? undefined : 'type a result and Coop adjusts a part'} result>
                <NumInput id="bm-result" line={top.line} label="Result" placeholder="waiting" disabled={readOnly || !resultTypeable(b)} value={rtHere ?? inputText(top.line, valueAt(fLines, top, nowIdx))}
                  onChange={(t) => set((s) => ({...s, rt: {key: topKey, text: t}, sel: s.rt?.key === topKey ? s.sel : null, more: false}))} />
              </Row>
            )}
          </div>
        )}

      {monthClosed && <p data-closed-note className="text-xs text-muted-foreground">{monthTag(months[top.month as number])} is closed, so this breakdown is read-only. Unlock the month to change it.</p>}
      {!canEdit && !monthClosed && <p className="text-xs text-muted-foreground">View only.</p>}

      <div aria-live="polite" data-modal-adjust>
        {goal !== null && (parts.length === 0
          ? <p className="rounded-lg bg-[var(--status-crit)]/10 px-3 py-2 text-[var(--status-crit)]">No input line{top.month === null ? '' : ` of ${mon(top.month)}`} can reach {goalText}.</p>
          : single ? (() => {
            const o = solvedList[0];
            if (!o) return <p className="text-muted-foreground">Working it out…</p>;
            if (o.disabled || o.value === null) return <p className="rounded-lg bg-[var(--status-crit)]/10 px-3 py-2 text-[var(--status-crit)]">Can&apos;t reach {goalText}: {partName(o.part, months)} {o.value !== null ? `would have to be ${fmtValue(o.part.line, o.value, o.part.month ?? nowIdx)}, which ${o.disabled}` : o.disabled}.</p>;
            return <p data-coop-changes className="rounded-lg bg-accent px-3 py-2 text-accent-foreground">Coop changes <b className="font-semibold">{partName(o.part, months)}: {optText(o)}</b>{closest(o)} {locate(o.part)}</p>;
          })() : (
            <fieldset className="grid gap-1.5">
              {fellBack && <p className="rounded-lg bg-[var(--status-crit)]/10 px-3 py-2 text-[var(--status-crit)]">{partName(fellBack.part, months)} can&apos;t reach {goalText}: {fellBack.value !== null ? `it would have to be ${fmtValue(fellBack.part.line, fellBack.value, fellBack.part.month ?? nowIdx)}, which ${fellBack.disabled}` : fellBack.disabled}. Pick another line:</p>}
              <legend className="mb-1.5 font-semibold">Which line should change to reach {goalText}?</legend>
              {visible.map((p) => {
                const k = cellKey(p), o = by[k], dis = !o || !!o.disabled || o.value === null, checked = !!picked && sameCell(picked.part, p);
                return (
                  <div key={k} data-option={k} className={cn('grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-2 rounded-lg border border-border px-2.5 py-2', checked && 'border-primary bg-accent', o && dis && 'opacity-60')}>
                    <input type="radio" id={`bm-o-${k}`} name="bm-option" value={k} checked={checked} disabled={dis} onChange={() => set((s) => ({...s, sel: k}))} className="mt-0.5 accent-[var(--primary)]" />
                    <label htmlFor={`bm-o-${k}`} className={cn('min-w-0 cursor-pointer', dis && 'cursor-not-allowed')}>
                      {partName(p, months)}
                      <span className="block font-semibold tabular-nums">{o ? `${optText(o)}${closest(o)}` : 'working it out…'}</span>
                      {o && o.disabled && <small className="block text-[var(--status-crit)]">Not possible: {o.disabled}</small>}
                    </label>
                    {locate(p)}
                  </div>
                );
              })}
              {!state.more && parts.length > visible.length && <button type="button" data-more className={cn(LINK, 'justify-self-start')} onClick={() => set((s) => ({...s, more: true}))}>Show {parts.length - visible.length} more</button>}
              {!working && solvedList.length > 0 && solvedList.every((o) => o.disabled || o.value === null) && <p className="rounded-lg bg-[var(--status-crit)]/10 px-3 py-2 text-[var(--status-crit)]">None of these can reach {goalText}.</p>}
            </fieldset>
          ))}
      </div>
      {(plan || writtenD) && stale && <p data-stale-note className="text-xs text-muted-foreground">This plan version&apos;s stored targets don&apos;t all match their inputs; saving works every target out again from the inputs, so some lines may move more than shown.</p>}
      {(errs.length > 0 || saveErr) && <p role="alert" className="rounded-lg bg-[var(--status-crit)]/10 px-3 py-2 text-[var(--status-crit)]">{[...new Set(errs), saveErr].filter(Boolean).join(' ')}</p>}

      {final.length > 0 && (grouped.here.length > 0 || grouped.others.length > 0) && (
        <div data-lines-change>
          <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">Lines that change{grouped.month >= 0 ? ` · ${mon(grouped.month)}` : ''}</div>
          <ul className="mt-1 grid">
            {grouped.here.slice(0, 10).map((c) => (
              <li key={cellKey(c.cell)} className={cn('flex justify-between gap-2.5 border-b border-dashed border-border py-1 tabular-nums', sameCell(c.cell, top) && 'font-semibold')}>
                <span className="min-w-0 truncate">{lineLabel(c.cell.line, c.cell.month)}{c.cell.side === 'actual' && c.cell.line !== 'opening_cash' ? ' actual' : ''}</span>
                <span className="whitespace-nowrap"><s className="text-muted-foreground">{c.before}</s> → <b className="font-semibold">{c.after}</b></span>
              </li>
            ))}
          </ul>
          {grouped.here.length > 10 && <p className="mt-1 text-xs text-muted-foreground">+ {grouped.here.length - 10} more lines in {grouped.month >= 0 ? mon(grouped.month) : 'the plan'}</p>}
          {grouped.others.length > 0 && <p data-later className="mt-1 text-xs text-muted-foreground">+ {grouped.others.length} {grouped.others.every((m) => m > grouped.month) ? 'later' : 'other'} month{grouped.others.length > 1 ? 's' : ''} change too ({mon(grouped.others[0])}{grouped.others.length > 1 ? `–${mon(grouped.others[grouped.others.length - 1])}` : ''})</p>}
        </div>
      )}

      <div className="sticky -bottom-4 flex flex-wrap items-center gap-2 border-t border-border bg-card pb-0.5 pt-2.5 max-[600px]:-bottom-[calc(16px+env(safe-area-inset-bottom,0px))]">
        <span className="text-xs text-muted-foreground" data-modal-foot>{final.length ? (plan ? `${final.length} input${final.length > 1 ? 's' : ''} change · closed months keep their plan version` : `${final.length} actual line${final.length > 1 ? 's' : ''} change · logged, revertible`) : ''}</span>
        <span className="ml-auto flex gap-2">
        <button type="button" data-modal-cancel disabled={pending} className={BTN} onClick={() => onClose(true)}>{readOnly || !!b?.note ? 'Close' : 'Cancel'}</button>
        {!readOnly && !b?.note && <button type="button" data-modal-save disabled={!canSave || pending} className={cn(BTN, BTN_PRIMARY)} onClick={() => void save()}>{pending ? 'Saving…' : plan ? 'Save as new plan version' : 'Save'}</button>}
        </span>
      </div>
      {/* Enter in any input saves (the mockup's flow); kept off the DOM so the panel stays presentational. */}
      <EnterToSave root={root} onEnter={() => void save()} />
    </div>
  );
}

/** Enter in a text input of the panel saves. */
function EnterToSave({root, onEnter}: {root: React.RefObject<HTMLDivElement | null>; onEnter: () => void}) {
  const ref = useRef(onEnter);
  useEffect(() => { ref.current = onEnter; });
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.target as HTMLElement).matches('input[type="text"]')) { e.preventDefault(); ref.current(); } };
    el.addEventListener('keydown', key);
    return () => el.removeEventListener('keydown', key);
  }, [root]);
  return null;
}

const lineOfKey = (k: string): Cell['line'] => { const l = k.split('|')[1]; return l === 'opening_cash' ? 'opening_cash' : Number(l); };

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/**
 * The overlay: a centred dialog, a bottom sheet under 600px. Focus is trapped inside; Escape and the scrim close it and give focus back to the opener
 * (the caller's onClose), except while `canClose` says no (a save in flight). The page behind does not scroll while it is open. Shared by the BHR-11
 * breakdown modal and the BHR-13 channel CM panel.
 */
export function DialogShell({onClose, canClose = () => true, labelledBy, testId, children}: {onClose: (refocus: boolean) => void; canClose?: () => boolean; labelledBy: string; testId: string; children: React.ReactNode}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const canRef = useRef(canClose);
  useEffect(() => { closeRef.current = onClose; canRef.current = canClose; });
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    focusInto(panel.current, document.activeElement); // runs after the content's own effects (children first), so BHR-11's field keeps its focus
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (canRef.current()) closeRef.current(true); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1], at = document.activeElement;
      if (!panel.current.contains(at) || at === panel.current) { e.preventDefault(); (e.shiftKey && at === panel.current ? last : first).focus(); }
      else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); document.body.style.overflow = prev; };
  }, [mounted]);
  if (!mounted) return null;
  return createPortal(
    <div data-breakdown-scrim className="fixed inset-0 z-[78] grid place-items-center overscroll-contain bg-foreground/40 p-4 max-[600px]:place-items-end max-[600px]:p-0"
      onMouseDown={(e) => { if (e.target === e.currentTarget && canClose()) onClose(true); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={labelledBy} data-testid={testId} tabIndex={-1}
        className="max-h-[min(88vh,800px)] w-[min(600px,100%)] overflow-auto rounded-2xl outline-none border border-border bg-card px-[18px] py-4 text-card-foreground shadow-2xl animate-in fade-in zoom-in-[0.985] slide-in-from-bottom-2 duration-200 motion-reduce:animate-none max-[600px]:max-h-[92vh] max-[600px]:w-full max-[600px]:rounded-b-none max-[600px]:border-b-0 max-[600px]:px-4 max-[600px]:pb-[calc(16px+env(safe-area-inset-bottom,0px))] max-[600px]:pt-3.5 max-[600px]:zoom-in-100 max-[600px]:slide-in-from-bottom-6">
        {children}
      </div>
    </div>, document.body);
}

/** The BHR-11 breakdown modal: the panel in the shared overlay; nothing closes it while its save is in flight (closeAllowed). */
export function BreakdownModal(props: BreakdownProps) {
  return <DialogShell onClose={props.onClose} canClose={() => closeAllowed(props.state)} labelledBy="bm-title" testId="breakdown-modal"><BreakdownPanel {...props} /></DialogShell>;
}
