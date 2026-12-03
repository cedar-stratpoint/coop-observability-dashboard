'use client';

import {Fragment, useEffect, useMemo, useState, useTransition} from 'react';
import {ChevronDown, PencilLine, SquareFunction, Zap, type LucideIcon} from 'lucide-react';
import {cn} from '@/lib/utils';
import {HelpTip as InfoTip} from './help-tip';
import {PLAN_HELP} from '@/src/plan-help';
import {
  GAP, GRID_LINE_LABEL, LINES, MEASURE_LINES, OVERRIDE_LABEL, OVERRIDE_MSG, OVERRIDE_SOURCE, REQUIRED_LINE_ORDER, fmtPlan, INPUT_TARGET_IDS, isSettingTarget, lineInputText, lineUnitWords, monthPhase, monthTag, parseLineInput, parseTargetInput, settingValue, targetEditable, targetInputText,
  type ActualCell, type ClosedMonth, type LineSeries, type OverrideId, type PlanData, type PlanUnit, type Status,
} from '@/src/plan-compute';
import {fmtPh} from '@/src/crm-compute';
import {CM3_CAPTION, CM3_CHANNEL_ROWS, SHEET_ROWS, OVERRIDE_ROW, channelInfo, sheetRow, actualKind, actualSource, blockOf, computedInfo, feedNames, namedFormula, rowName, fmtCell, isSingle, judgedAs, sheetActuals, sheetCtx, sheetStatus, shownRows, targetId, TYPED_ROW, type ActualSource, type ComputedInfo, type FeedLink, type SheetRow} from '@/src/plan-sheet';
import {CellPopover, POP_BTN, POP_BTN_PRIMARY} from './cell-popover';
import {cm3ByChannel, type Cm3Split} from '@/src/plan-cm3';
import {changedExisting, forCell, targetCell, type CellRef, type HistoryItem} from '@/src/plan-history';

/** The amber "edited" look of a typed-over cell (style-guide --amber-bg, the "review required" tag colour). */
const EDITED_CELL = 'bg-[var(--amber-bg)] text-[var(--bhr-warn)]';

// BHR-06: the All months grid IS the Business Plan sheet. Rows 5 to 125 down in sheet order with the sheet's labels, months across. Every target cell is
// the workbook value. Under each row that can have an actual sits an "actual" line: an entry cell for a typed row (one per itemised sheet row), the value
// computed by the sheet's formula for a formula row (totals such as row 39 are the sum of their rows, never typed). Colour per the row's rule, on the
// actual line only (src/plan-sheet.ts). Rows with no actual show the target line only.

const MONTH_FMT = new Intl.DateTimeFormat('en-US', {month: 'short', year: '2-digit', timeZone: 'UTC'});
export const monthLabel = (m: string) => {
  const [s, y] = MONTH_FMT.format(new Date(`${m}T00:00:00Z`)).split(' ');
  return `${s}'${y}`;
};
export const STATUS_TEXT: Record<Status, string> = {ok: 'Met', bad: 'Missed', waiting: 'Waiting', live: 'Month to date', future: 'Upcoming', nosource: 'No source yet', partial: 'Partial', info: 'Typed', derived: 'Info only', modelled: 'Modelled'};
export type Actuals = Record<string, ActualCell[]>;

/** Editing: who may type, the last saved values (pesos), and how to save one cell. Read-only users get `canEdit: false` and never see an input. */
export interface Edit {
  canEdit: boolean; lines: LineSeries; closes: Record<string, ClosedMonth>; today: string;
  save: (month: string, metric: string, pesos: number | null, expected: number | null) => Promise<string | null>;
  close: (month: string) => Promise<string | null>;
  askUnlock: (month: string) => void;
  /** The cell carrying the accent ring and the 'Type ...' tag (set by Fill in and by Enter, cleared on blur). */
  ring: {month: string; metric: string} | null;
  clearRing: () => void;
  /** Jump to the next empty required line of `month` after `metric` (the one being saved counts as filled). False when none is left. */
  next: (month: string, metric: string, treatFilled: boolean) => boolean;
  /** BHR-10: the stored P&L overrides by id (pesos, null = not typed over) and, per override id, the synced or formula value it replaces. */
  overrides?: LineSeries;
  sources?: Partial<Record<string, (number | null)[]>>;
  /** The synced GMV (closed months: the snapshot), without overrides: what close gating reads. */
  gmvSynced?: Actuals;
  /** BHR-10: scroll to a line's cell (opening the INPUTS block when needed) and start its edit flow: what a computed cell's popover buttons call. Absent for a viewer. */
  goTo?: (month: string, metric: string) => void;
  /** BHR-10: the change log as the drawer shows it (newest first), open it (all or one cell), and revert one entry. Absent: no History. */
  history?: {items: HistoryItem[]; /** `from`: the cell's own button, which gets focus back when the drawer closes (its popover is gone by then). */ open: (cell: CellRef | null, from?: HTMLElement | null) => void; revert: (item: HistoryItem) => void};
  /** BHR-10 Slice D: save one input target (or a setting: one value, `month` is ignored) as a NEW plan version. Null = saved, else why not. Absent: targets are read-only. */
  saveTarget?: (metric: string, month: string, value: number, reason: string) => Promise<string | null>;
  /** Say something in the page's status line (a failed Reset has no input to show its error in). */
  notify?: (text: string) => void;
}

export const cellOf = (actuals: Actuals, id: string, i: number): ActualCell => actuals[id]?.[i] ?? GAP;
export const cellActual = (s: Status) => (s === 'ok' ? 'bg-[var(--status-good)]/15 text-[var(--status-good)]' : s === 'bad' ? 'bg-[var(--status-crit)]/15 text-[var(--status-crit)]' : 'text-muted-foreground');
export const GROUP_ROW = 'sticky left-0 z-10 whitespace-normal border-b border-border bg-muted px-2 py-[5px] text-left text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground';
export const LABEL_CELL = 'sticky left-0 z-10 max-w-[108px] whitespace-normal border-b border-r-2 border-border bg-card px-2 py-[5px] text-left leading-snug md:min-w-[150px] md:max-w-none md:whitespace-nowrap';
export const SUB_CELL = 'sticky left-0 z-10 border-b border-r-2 border-border bg-card py-[5px] md:py-[3px] pl-5 pr-2 text-left text-[11px] font-medium text-muted-foreground max-md:pl-3.5';
const SHEET_LABEL = 'sticky left-0 z-10 max-w-[116px] whitespace-normal border-b border-r-2 border-border bg-card px-2 py-[5px] md:py-[3px] text-left text-[11px] leading-snug md:min-w-[220px] md:max-w-[260px] md:text-[12.5px]';
const CLICKABLE = new Set(['gmv_total', 'gmv_events', 'gmv_website', 'gmv_marketplace', 'cash']);
const LINE_LABEL: Record<string, string> = {...Object.fromEntries([...LINES, ...MEASURE_LINES].map((l) => [l.id, l.label])), ...OVERRIDE_LABEL};
const REQUIRED = new Set(REQUIRED_LINE_ORDER);
/**
 * Sheet labels as the sheet has them; leading spaces mark a sub-row, shown indented. On a phone a long label is clamped to three lines at a smaller size, so a sub-row's own word (Salaries, Rent) still shows (the text in the
 * DOM, so its accessible name, stays the full sheet label; the title shows it on hover).
 */
const CLAMP = 'max-md:line-clamp-3';
const sheetLabel = (r: SheetRow) => <span className={cn('block [overflow-wrap:anywhere]', CLAMP, r.label.startsWith(' ') && 'pl-3')}>{r.label.trim()}</span>;

/**
 * One entry cell (money in thousands of pesos like the sheet; ROAS as a multiple). Saves when you leave the cell or press Enter. Empty = missing, 0 = a real 0.
 * On a rejected save (not numeric, negative cost, someone else saved first, closed month) the cell goes back to the saved value and says why.
 */
function LineCell({month, metric, saved, edit, display, done}: {month: string; metric: string; saved: number | null; edit: Edit; /** BHR-10 override cell: what it shows while not typed over (the synced value). */ display?: number | null; /** Override cell: the edit is over (nothing to save, saved, or Escape), so the cell goes back to its value. */ done?: () => void}) {
  const over = display !== undefined;
  const shownVal = saved !== null ? saved : (display ?? null);
  const show = shownVal === null ? '' : lineInputText(metric, shownVal);
  const [text, setText] = useState(show);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { setText(show); }, [show]);
  const isTgt = edit.ring?.month === month && edit.ring.metric === metric;
  const commit = () => {
    if (text.trim() === show) { setText(show); done?.(); return; }
    const p = parseLineInput(metric, text);
    if (!p.ok) { setErr(over ? OVERRIDE_MSG.nan : 'Enter a number.'); if (!over) setText(show); return; }
    const value = p.value;
    if (over && value === null && saved === null) { setErr(null); setText(show); done?.(); return; } // nothing typed over, nothing to clear
    setErr(null);
    start(async () => {
      const e = await edit.save(month, metric, value, saved);
      // An override cell keeps what was typed on a refusal, so Enter retries it; a stale one shows the other person's value (the page refreshes).
      if (e) { setErr(e); if (!over || e === OVERRIDE_MSG.stale) setText(show); } else done?.();
    });
  };
  const label = `${LINE_LABEL[metric] ?? metric}, ${monthLabel(month)}, ${lineUnitWords(metric)}`;
  return (
    <>
      <input inputMode="decimal" value={text} aria-label={label} aria-invalid={err ? true : undefined} title={err ?? undefined} disabled={pending} data-line={metric} data-month={month} autoFocus={over}
        onChange={(e) => setText(e.target.value)} onFocus={(e) => e.currentTarget.select()} onBlur={() => { if (isTgt) edit.clearRing(); commit(); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const el = e.target as HTMLInputElement;
            if (REQUIRED.has(metric)) { e.preventDefault(); const filled = text.trim() !== ''; el.blur(); if (edit.next(month, metric, filled)) return; }
            const all = Array.from(document.querySelectorAll<HTMLInputElement>(`input[data-month="${month}"]`));
            const next = all[all.indexOf(el) + 1];
            el.blur(); next?.focus();
          }
          if (e.key === 'Escape') { setText(show); setErr(null); done?.(); }
        }}
        className={cn('block h-11 w-[72px] rounded-none border-0 bg-transparent px-2 text-right text-base font-semibold tabular-nums transition-colors hover:bg-accent focus-visible:bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:h-[26px] md:text-[12.5px]', over && 'ml-auto text-inherit', pending && 'opacity-60', err && 'outline outline-2 -outline-offset-2 outline-[var(--status-crit)]')} />
      {/* An overlay under the cell, never a new line in it: the row keeps its height while an error shows (owner, BHR-10). */}
      {err && <span role="alert" className="pointer-events-none absolute right-0 top-full z-20 mt-0.5 block w-max max-w-[200px] whitespace-normal rounded-md border border-border bg-popover px-2 py-1 text-right text-[10.5px] font-normal leading-tight text-[var(--status-crit)] shadow-md">{err}</span>}
    </>
  );
}

/** The full-cell button every clickable cell carries: the padding of the cell moved inside it, so a click, a popover or an input never changes the cell's size. */
const CELL_BTN = 'w-full cursor-pointer px-2 text-right font-[inherit] transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
/** Same box as the typed-cell input (LineCell), so the value button and the input that replaces it are the same height. */
const OVERRIDE_BTN = 'flex h-11 items-center justify-end md:h-[26px]';
/** Same box as a plain computed cell's padding. */
const COMPUTED_BTN = 'block py-[5px] md:py-[3px]';

/** What a computed cell's popover says (BHR-10). `onFeed` null = a viewer: the formula only, no buttons. */
export function ComputedBody({info, onFeed, canFeed = () => true, onWhy}: {info: ComputedInfo; onFeed: ((f: FeedLink) => void) | null; /** A feed whose cell can't be edited (closed month) shows no button. */ canFeed?: (f: FeedLink) => boolean; /** The cell's own drilldown (a missed Total GMV or cash): "See why". */ onWhy?: () => void}) {
  const feeds = onFeed ? info.feeds.filter(canFeed) : [];
  return (
    <>
      <div className="flex items-center gap-2 font-semibold"><span aria-hidden className="text-primary">ƒ</span>Computed · can&apos;t be typed over</div>
      <p className="text-muted-foreground">Coop works this out: <b className="font-semibold text-foreground">{info.formula}</b>. It changes when they change, so the report always adds up.</p>
      {onFeed && feeds.length > 0 && (
        <div className="grid gap-1.5">
          <span className="text-[11px] uppercase tracking-[0.07em] text-muted-foreground">Type it in</span>
          <div className="flex flex-wrap gap-1.5">
            {feeds.map((f) => <button key={f.line} type="button" data-feed={f.line} className={POP_BTN} onClick={() => onFeed(f)}>{f.label}</button>)}
          </div>
        </div>
      )}
      {onWhy && <div><button type="button" data-why className={POP_BTN} onClick={onWhy}>See why</button></div>}
    </>
  );
}

/** The warning before a synced GMV cell is typed over (BHR-10). */
export function OverrideWarnBody({metric, onGo, onCancel}: {metric: OverrideId; onGo: () => void; onCancel: () => void}) {
  return (
    <>
      <div className="flex items-center gap-2 font-semibold"><span aria-hidden className="text-[var(--amber-fg)]">⚠</span>You are typing over a synced number</div>
      <p className="text-muted-foreground">{OVERRIDE_LABEL[metric]} comes from <b className="font-semibold text-foreground">{OVERRIDE_SOURCE[metric]}</b>.</p>
      <ul className="grid list-disc gap-1 pl-4 text-muted-foreground">
        <li>Refresh will no longer change it until you reset it.</li>
        <li>The Sales pages and Ask Coop still show the synced number.</li>
        <li>The lines below it use your number.</li>
        <li>It shows in amber, is logged, and you can revert it any time.</li>
      </ul>
      <div className="flex gap-1.5">
        <button type="button" data-warn-go className={cn(POP_BTN, POP_BTN_PRIMARY)} onClick={onGo}>Type over it</button>
        <button type="button" data-warn-cancel className={POP_BTN} onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}

/**
 * BHR-10: a computed (ƒ) cell is never typed over. Its value is a button; a click opens "Computed · can't be typed over": the formula in words, and one
 * button per editable line that feeds it (a viewer gets no buttons). A button scrolls to that line's cell and starts its edit flow.
 */
function ComputedCell({row, line, mo, plan, nowKey, edit, status, title, className, why, info: own, name, children}: {row: number; /** BHR-10 Slice C: a display row (a CM3 channel line) brings its own explanation and name. */ info?: ComputedInfo; name?: string; line: 'actual' | 'target'; mo: string; plan: PlanData; nowKey: string; edit: Edit; status?: Status; title?: string; className: string; /** A missed Total GMV or cash: the existing drilldown, offered as "See why" in the popover. */ why?: () => void; children: React.ReactNode}) {
  const info = own ?? computedInfo(row, line);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const close = (refocus: boolean) => { setOpen(false); if (refocus) anchor?.focus(); };
  if (!info) return <td data-status={status} title={title} className={className}>{children}</td>;
  return (
    <td data-status={status} data-computed={row} title={title} className={cn(className, 'p-0 md:p-0')}>
      <button ref={setAnchor} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cn(CELL_BTN, COMPUTED_BTN)}>{children}</button>
      {open && (
        <CellPopover anchor={anchor} onClose={close} label={`${name ?? rowName(row)}, ${monthTag(mo)}: computed`}>
          <ComputedBody info={info} onWhy={why ? () => { setOpen(false); why(); } : undefined}
            onFeed={edit.goTo && edit.canEdit ? (f) => { setOpen(false); edit.goTo?.(f.once ? plan.months[0] : mo, f.line); } : null}
            canFeed={(f) => { const m = f.once ? plan.months[0] : mo; return monthPhase(m, nowKey) !== 'future' && !edit.closes[m]; }} />
        </CellPopover>
      )}
    </td>
  );
}

/**
 * BHR-10: what an edited cell's popover says (an amber typed-over GMV cell, or a pencil cell that has been changed): who, when, the value before, the
 * reason, then the buttons. `children` are the cell's own buttons (Change / Reset). "Revert to X" writes the latest entry's old value back; a typed
 * cell may revert to empty, a GMV override reverts to a number only (Reset already goes back to the synced value).
 */
export function EditedBody({history, current, kind, emptyText, intro, busy = false, onRevert, onHistory, children}: {history: HistoryItem[]; current: number | null; /** A typed cell may revert to empty; a GMV override only to a number (Reset covers the synced value). */ kind: 'typed' | 'override'; /** What an empty "before" is called ("synced value", "empty"). */ emptyText: string; intro?: string; busy?: boolean; onRevert: (item: HistoryItem) => void; onHistory: () => void; children?: React.ReactNode}) {
  const last = history[0] ?? null;
  const canRevert = !!last && last.revertible && !last.closedMonth && current !== last.oldValue && (last.oldValue !== null || kind === 'typed');
  return (
    <>
      {intro && <div className="font-semibold">{intro}</div>}
      {last && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[12.5px]" data-edit-facts>
          <dt className="text-muted-foreground">Who</dt><dd>{last.who.name}, {fmtPh(last.at)}</dd>
          <dt className="text-muted-foreground">Before</dt><dd className="tabular-nums">{last.oldText ?? emptyText}</dd>
          {last.reason && <><dt className="text-muted-foreground">Why</dt><dd>“{last.reason}”</dd></>}
        </dl>
      )}
      <div className="flex flex-wrap gap-1.5">
        {children}
        {last && canRevert && <button type="button" data-revert disabled={busy} className={POP_BTN} onClick={() => onRevert(last)}>Revert to {last.oldText ?? 'empty'}</button>}
        {history.length > 0 && <button type="button" data-cell-history className={POP_BTN} onClick={onHistory}>History ({history.length})</button>}
      </div>
    </>
  );
}

/**
 * BHR-10: one synced GMV cell (rows 48-50) on an ACTUAL line. For an editor in an open month, a click opens the warning "You are typing over a synced
 * number"; "Type over it" turns the cell into an input. A typed-over cell is amber, and a click shows the synced value with Change and Reset. Everyone
 * else sees the number, and still which cell was edited. All popovers are overlays: the cell never changes size.
 */
function OverrideCell({row, metric, mo, i, nowKey, edit, status, cell, title, waiting, children, className}: {row: SheetRow; metric: OverrideId; mo: string; i: number; nowKey: string; edit: Edit; status: Status; cell: ActualCell; title?: string; waiting: string | null; children: React.ReactNode; className: string}) {
  const [pending, start] = useTransition();
  const [pop, setPop] = useState<'warn' | 'edited' | null>(null);
  const [typing, setTyping] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const phase = monthPhase(mo, nowKey);
  const closed = !!edit.closes[mo];
  const saved = edit.overrides?.[metric]?.[i] ?? null;
  const editable = edit.canEdit && phase !== 'future' && !closed;
  const src = edit.sources?.[metric]?.[i] ?? null;
  const edited = saved !== null;
  const srcText = `Synced value ${src === null ? 'nothing yet' : fmtPlan('php', src)}`;
  const tag = monthTag(mo);
  const history = edit.history ? forCell(edit.history.items, {month: mo, metric}) : [];
  const tip = closed && edit.canEdit ? `${tag} is closed. Unlock it to change this.` : edited ? `Edited · ${srcText}` : title;
  const close = (refocus: boolean) => { setPop(null); if (refocus) anchor?.focus(); };
  return (
    <td data-status={status} data-override={metric} data-cell={`${metric}|${mo}`} data-edited={edited || undefined} title={tip}
      className={cn(className, 'relative', edited ? EDITED_CELL : cellActual(status), closed && edit.canEdit && 'bg-muted', editable && 'p-0 md:p-0')}>
      {!editable ? children
        : typing ? <LineCell month={mo} metric={metric} saved={saved} display={cell.value} edit={edit} done={() => setTyping(false)} />
        : <>
          <button ref={setAnchor} type="button" data-month={mo} data-line={metric} data-flow={edited ? 'edited' : 'warn'} aria-haspopup="dialog" aria-expanded={pop !== null} disabled={pending}
            aria-label={`${OVERRIDE_LABEL[metric]}, ${monthLabel(mo)}${edited ? ', edited' : ', synced'}`} onClick={() => setPop((p) => (p ? null : edited ? 'edited' : 'warn'))} className={cn(CELL_BTN, OVERRIDE_BTN, pending && 'opacity-60')}>
            {waiting && <span className="sr-only">{waiting}</span>}{children}
          </button>
          {pop === 'warn' && (
            <CellPopover anchor={anchor} onClose={close} role="alertdialog" initialFocus="[data-warn-cancel]" label={`${OVERRIDE_LABEL[metric]}, ${tag}: you are typing over a synced number`}>
              <OverrideWarnBody metric={metric} onGo={() => { setPop(null); setTyping(true); }} onCancel={() => close(true)} />
            </CellPopover>
          )}
          {pop === 'edited' && (
            <CellPopover anchor={anchor} onClose={close} label={`${OVERRIDE_LABEL[metric]}, ${tag}: edited. ${srcText}`}>
              <EditedBody history={history} current={saved} kind="override" emptyText="synced value" intro={`Edited · ${srcText}`} busy={pending}
                onRevert={(item) => { close(true); edit.history?.revert(item); }} onHistory={() => { setPop(null); edit.history?.open({month: mo, metric}, anchor); }}>
                <button type="button" className={POP_BTN} onClick={() => { setPop(null); setTyping(true); }}>Change</button>
                <button type="button" data-reset disabled={pending} className={POP_BTN} onClick={() => { close(true); start(async () => { const err = await edit.save(mo, metric, null, saved); if (err) edit.notify?.(err); }); }}>Reset</button>
              </EditedBody>
            </CellPopover>
          )}
        </>}
    </td>
  );
}

/** BHR-10 Slice D: the warning before an input target or a setting is typed (approved mockup copy, plus: targets built from it don't follow yet). */
export function TargetWarnBody({setting, name, tag, now, reason, onReason, onGo, onCancel}: {setting: boolean; name: string; tag: string; now: string; reason: string; onReason: (r: string) => void; onGo: () => void; onCancel: () => void}) {
  return (
    <>
      <div className="flex items-center gap-2 font-semibold"><span aria-hidden className="text-[var(--amber-fg)]">⚠</span>{setting ? 'You are editing a plan setting' : 'You are editing a target'}</div>
      <p className="text-muted-foreground">{name}{setting ? '' : ` · ${tag}`} · now <b className="font-semibold text-foreground">{now}</b></p>
      <ul className="grid list-disc gap-1 pl-4 text-muted-foreground">
        <li>This changes the plan, not what happened. It saves as a new plan version.</li>
        <li>{setting ? 'It is one value for every month.' : `Green and red for ${tag} are judged against the new number.`}</li>
        <li>Targets built from it don&apos;t follow yet.</li>
        <li>Closed months keep the plan version they closed under. You can revert it from History.</li>
      </ul>
      <label className="grid gap-1 text-[12px] text-muted-foreground">Why (optional)
        <input data-target-reason value={reason} maxLength={200} onChange={(e) => onReason(e.target.value)} placeholder="e.g. new supplier price"
          className="h-8 rounded-md border border-border bg-background px-2 text-base text-foreground md:text-[13px]" />
      </label>
      <div className="flex gap-1.5">
        <button type="button" data-warn-go className={cn(POP_BTN, POP_BTN_PRIMARY)} onClick={onGo}>{setting ? 'Edit setting' : 'Edit target'}</button>
        <button type="button" data-warn-cancel className={POP_BTN} onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}

const TARGET_UNIT_WORDS: Partial<Record<string, string>> = {php: 'thousands of pesos', pct: 'percent', x: 'a multiple', peso: 'pesos', count: 'a count', months: 'months', mn: 'millions of pesos'};

/**
 * BHR-10 Slice D: the input over a target cell. It lies ON the cell (absolute), the value stays underneath holding the size: the cell never grows.
 * Typed in the grid's own unit (thousands for money, percent for a percentage). Enter or leaving saves; Escape gives up; a refusal stays typed and says why.
 */
function TargetInput({row, metric, month, value, edit, reason, done, wide}: {row: SheetRow; metric: string; month: string; value: number | null; edit: Edit; reason: string; done: () => void; wide?: boolean}) {
  const unit = (row.unit ?? 'num') as PlanUnit;
  const show = value === null ? '' : targetInputText(unit, value);
  const [text, setText] = useState(show);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commit = () => {
    if (pending) return;
    if (text.trim() === show) { done(); return; }
    const p = parseTargetInput(unit, text);
    if (!p.ok) { setErr('Enter a number.'); return; }
    if (p.value === value) { done(); return; }
    setErr(null);
    start(async () => {
      const e = edit.saveTarget ? await edit.saveTarget(metric, month, p.value, reason) : 'Read only.';
      if (e) setErr(e); else done();
    });
  };
  return (
    <>
      <input inputMode="decimal" autoFocus value={text} disabled={pending} data-target-input={metric} aria-invalid={err ? true : undefined} title={err ?? undefined}
        aria-label={`${rowName(row.row)} ${isSettingTarget(metric) ? 'setting' : `target, ${monthLabel(month)}`}${TARGET_UNIT_WORDS[unit] ? `, ${TARGET_UNIT_WORDS[unit]}` : ''}`}
        onChange={(e) => setText(e.target.value)} onFocus={(e) => e.currentTarget.select()} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') { e.preventDefault(); setErr(null); done(); } }}
        className={cn('absolute inset-y-0 left-0 z-[2] h-full rounded-none border-0 bg-card px-2 text-base font-semibold tabular-nums text-foreground outline-2 -outline-offset-2 outline-primary md:text-[12.5px]', wide ? 'w-[160px] text-left' : 'w-full text-right', pending && 'opacity-60', err && 'outline-[var(--status-crit)]')} />
      {err && <span role="alert" className="pointer-events-none absolute right-0 top-full z-20 mt-0.5 block w-max max-w-[220px] whitespace-normal rounded-md border border-border bg-popover px-2 py-1 text-right text-[10.5px] font-normal leading-tight text-[var(--status-crit)] shadow-md">{err}</span>}
    </>
  );
}

/**
 * BHR-10 Slice D: one input target cell (a driver, an itemised input line) or a setting's one-value cell. For an editor where the engine allows it (a
 * monthly target from the current month on and not closed; a setting always), a click opens "You are editing a target / plan setting"; "Edit target"
 * puts the input on the cell; the save is a new plan version. A changed cell is amber and opens who / before / Revert / History. Everyone else sees the number.
 */
function TargetCell({row, mo, plan, nowKey, edit, className, setting, colSpan, children}: {row: SheetRow; mo: string; plan: PlanData; nowKey: string; edit: Edit; className: string; /** A one-value setting: one cell across every month. */ setting?: boolean; colSpan?: number; children: React.ReactNode}) {
  const id = targetId(row);
  const i = plan.months.indexOf(mo);
  const value = setting ? settingValue(plan.targets[id], plan.months, nowKey) : (plan.targets[id]?.[i] ?? null);
  const cell = targetCell(id, mo);
  const history = edit.history ? forCell(edit.history.items, cell) : [];
  const first = history[history.length - 1];
  const edited = !!first && value !== first.oldValue;
  const editable = edit.canEdit && !!edit.saveTarget && plan.versionId != null && targetEditable(mo, id, nowKey, edit.closes);
  const [pop, setPop] = useState<'warn' | 'edited' | null>(null);
  const [typing, setTyping] = useState(false);
  const [reason, setReason] = useState('');
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = (refocus: boolean) => { setPop(null); if (refocus) anchor?.focus(); };
  const name = rowName(row.row), tag = monthTag(mo), now = fmtCell(row, value, i);
  const tdProps = {colSpan, 'data-cell': `${cell.metric}|${cell.month}`, 'data-target': id, 'data-edited': edited || undefined};
  if (!editable && !edited) return <td {...tdProps} className={className}>{children}</td>;
  const what = setting ? `${name}, plan setting` : `${name} target, ${tag}`;
  return (
    <td {...tdProps} className={cn(className, 'relative p-0 md:p-0', edited && EDITED_CELL)}>
      <button ref={setAnchor} type="button" aria-haspopup="dialog" aria-expanded={pop !== null} data-flow={edited ? 'edited' : 'warn'} aria-label={`${what}: ${now}${edited ? ', edited' : ''}`}
        onClick={() => setPop((p) => (p ? null : edited ? 'edited' : editable ? 'warn' : null))} className={cn(CELL_BTN, COMPUTED_BTN, setting && 'w-auto text-left', typing && 'invisible')}>{children}</button>
      {typing && <TargetInput row={row} metric={id} month={setting ? `${nowKey}-01` : mo} value={value} edit={edit} reason={reason} wide={setting} done={() => { setTyping(false); setReason(''); requestAnimationFrame(() => anchor?.focus()); }} />}
      {pop === 'warn' && (
        <CellPopover anchor={anchor} onClose={close} role="alertdialog" initialFocus="[data-warn-cancel]" label={`${what}: you are editing ${setting ? 'a plan setting' : 'a target'}`}>
          <TargetWarnBody setting={!!setting} name={name} tag={tag} now={now} reason={reason} onReason={setReason} onGo={() => { setPop(null); setTyping(true); }} onCancel={() => { setReason(''); close(true); }} />
        </CellPopover>
      )}
      {pop === 'edited' && (
        <CellPopover anchor={anchor} onClose={close} label={`${what}: edited`}>
          <EditedBody history={history} current={value} kind="override" emptyText="empty" intro={`Edited ${setting ? 'setting' : 'target'} · before the first edit ${first?.oldText ?? '—'}`}
            onRevert={(item) => { close(true); edit.history?.revert(item); }} onHistory={() => { setPop(null); edit.history?.open(cell, anchor); }}>
            {editable && <button type="button" className={POP_BTN} onClick={() => setPop('warn')}>Change</button>}
          </EditedBody>
        </CellPopover>
      )}
    </td>
  );
}

/** One typed cell on an actual line: an input for an editor (past and current months, not closed), the saved number for everyone else. Coloured like any actual. */
function TypedCell({metric, mo, i, plan, nowKey, edit, status, col}: {metric: string; mo: string; i: number; plan: PlanData; nowKey: string; edit: Edit; status: Status; col: string}) {
  const phase = monthPhase(mo, nowKey);
  const saved = edit.lines[metric]?.[i] ?? null;
  const closed = !!edit.closes[mo];
  const editable = edit.canEdit && phase !== 'future' && !closed;
  const tgt = editable && edit.ring?.month === mo && edit.ring.metric === metric;
  // BHR-07: every empty typed cell in an open month (past or current, not closed) is waiting for someone to type it, required or not.
  const need = saved === null && phase !== 'future' && !closed;
  // BHR-10: a typed cell whose latest logged entry changed or cleared an existing value is amber (a first fill is normal, and stays in History) and carries a small marker button (inside the cell, over its corner: nothing grows) that opens
  // the same edited-cell popover as a GMV override. The input stays an always-on input.
  const history = edit.history ? forCell(edit.history.items, {month: mo, metric}) : [];
  const edited = editable && changedExisting(history[0]);
  const [pop, setPop] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const shade = closed ? 'bg-muted' : edited ? EDITED_CELL : need ? '' : cellActual(status);
  const who = history[0]?.who.name;
  return (
    <td data-status={status} data-typed={metric} data-cell={`${metric}|${mo}`} data-edited={edited || undefined} className={cn('relative border-b border-r border-border p-0 text-right font-semibold', shade, need && !tgt && 'bhr-need', tgt && 'bhr-tgt', col)}
      data-tip={tgt ? `Type ${GRID_LINE_LABEL[metric] ?? LINE_LABEL[metric] ?? metric} for ${monthLabel(mo)}` : undefined} title={closed ? 'Closed month, locked' : undefined}>
      {editable ? <LineCell month={mo} metric={metric} saved={saved} edit={edit} />
        : phase === 'future' ? null
        : saved === null ? <span className="sr-only">waiting</span> : <span className="block px-2 py-[3px] max-md:py-3">{lineInputText(metric, saved)}</span>}
      {edited && (
        <>
          <button ref={setAnchor} type="button" data-edited-marker aria-haspopup="dialog" aria-expanded={pop} aria-label={`Changed by ${who}: see history. ${LINE_LABEL[metric] ?? metric}, ${monthLabel(mo)}`} onClick={() => setPop((o) => !o)}
            className="absolute left-0 top-0 z-[1] flex size-3.5 items-start justify-start rounded-br-md bg-[var(--bhr-warn)]/80 text-[var(--amber-bg)] hover:bg-[var(--bhr-warn)] focus-visible:outline-2 focus-visible:outline-primary max-md:size-5" />
          {pop && (
            <CellPopover anchor={anchor} onClose={(refocus) => { setPop(false); if (refocus) anchor?.focus(); }} label={`${LINE_LABEL[metric] ?? metric}, ${monthTag(mo)}: changed`}>
              <EditedBody history={history} current={saved} kind="typed" emptyText="empty" intro="Changed"
                onRevert={(item) => { setPop(false); edit.history?.revert(item); }} onHistory={() => { setPop(false); edit.history?.open({month: mo, metric}, anchor); }} />
            </CellPopover>
          )}
        </>
      )}
    </td>
  );
}

/**
 * BHR-07: where an actual line's number comes from, said once in the ⓘ on its label (owner, 2026-11-06: chips and "fill" text in the cells were
 * "too cluttered and messy"; the cells hold numbers only). Type = an admin types it, Auto = read from a Coop source, Calc = the sheet's formula.
 */
export function sourceTip(s: ActualSource): string {
  if (s.kind === 'type') return s.from === 'once' ? 'You type this once, in the first month.' : s.from === 'optional' ? 'You type this (optional).' : 'You type this every month.';
  if (s.kind === 'auto') return `Filled in by Coop from ${s.from}.`;
  const need = [feedNames(s.feeds ?? []), s.opening ? 'opening cash' : ''].filter(Boolean);
  const feeds = need.length ? ` It fills in once ${need.join(' and ')} ${need.length > 1 || /^the /.test(need[0]) ? 'are' : 'is'} typed.` : '';
  return `Worked out: ${namedFormula(s.from)}.${feeds}`;
}
const SOURCE: Record<ActualSource['kind'], {icon: LucideIcon; label: string; tone: string}> = {
  type: {icon: PencilLine, label: 'You type this line', tone: 'text-[var(--bhr-warn)]'},
  auto: {icon: Zap, label: 'Filled in by Coop', tone: ''},
  calc: {icon: SquareFunction, label: 'Worked out by a formula', tone: ''},
};
/** One small icon on the actual line's label that says its kind; tap or hover for where the number comes from. */
const SourceTip = ({source}: {source: ActualSource}) => {
  const {icon, label, tone} = SOURCE[source.kind];
  return <InfoTip text={sourceTip(source)} icon={icon} data-source={source.kind} label={`${label}: where this actual comes from`} className={cn('ml-0.5 [&_svg]:size-3.5', tone)} />;
};

/** The typed rows a waiting calc line still needs this month, for the cell's hover title and screen readers ("fill rows 33-38 and opening cash"). Null when none is empty (it waits for GMV or an earlier month). */
function stillToFill(s: ActualSource | null, lines: LineSeries, i: number): {full: string} | null {
  if (s?.kind !== 'calc') return null;
  const empty = (s.feeds ?? []).filter((row) => (lines[TYPED_ROW[row]]?.[actualSource(row)?.from === 'once' ? 0 : i] ?? null) === null).sort((a, b) => a - b);
  const parts = [...(empty.length ? [feedNames(empty)] : []), ...(s.opening && (lines[s.opening]?.[0] ?? null) === null ? ['opening cash'] : [])];
  return parts.length ? {full: `fill ${parts.join(' and ')}`} : null;
}

/** The INPUTS — DRIVERS block's toggle, rows 6 to 46 behind it. */
const INPUTS_COUNT = SHEET_ROWS.filter((r) => blockOf(r.row) === 'inputs' && r.row > 5 && r.kind !== 'header').length;

/** BHR-10 Slice C: whether the CM3-by-channel rows are open (open by default), remembered per viewer in this browser: a convenience only, so every access is guarded. */
const CHANNELS_KEY = 'coop.health-report.cm3-by-channel';
function useByChannel(): [boolean, () => void] {
  const [open, setOpen] = useState(true);
  useEffect(() => { try { if (window.localStorage.getItem(CHANNELS_KEY) === 'closed') setOpen(false); } catch { /* storage blocked: keep the default */ } }, []);
  return [open, () => setOpen((o) => { const next = !o; try { window.localStorage.setItem(CHANNELS_KEY, next ? 'open' : 'closed'); } catch { /* not remembered */ } return next; })];
}
/** The small "By channel" button on the CM3 label. Inside the label cell, so the row never changes height. */
function ChannelToggle({open, onToggle}: {open: boolean; onToggle: () => void}) {
  return (
    <button type="button" data-channels-toggle aria-expanded={open} onClick={onToggle}
      className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-accent px-2 py-px text-[11px] font-semibold normal-case text-primary hover:brightness-95 focus-visible:outline-2 focus-visible:outline-primary max-md:min-h-6">
      By channel<ChevronDown className={cn('size-3 transition-transform duration-150 motion-reduce:transition-none', !open && '-rotate-90')} aria-hidden />
    </button>
  );
}
const CHANNEL_DOT: Record<string, string> = {mp: 'bg-[#E8502F]', ev: 'bg-[#C9873F]', web: 'bg-[#2E7D57]'};
/** One value of a channel line: ₱'000 like the grid, then "x% of GMV" on a second line (the cell has two lines already, like "partial"). */
function ChannelValue({value, gmv, partial, i}: {value: number; gmv: number | null; partial?: boolean; i: number}) {
  const row = sheetRow(72)!;
  return (
    <>
      {fmtCell(row, value, i)}
      {partial ? <span className="block text-[10px] font-normal not-italic text-muted-foreground/80">partial</span>
        : gmv !== null && gmv > 0 ? <span className="block text-[10px] font-normal not-italic text-muted-foreground/80">{(value / gmv * 100).toFixed(1)}% of GMV</span> : null}
    </>
  );
}
/** BHR-10 Slice C: under CM3, each channel's CM3 as a target line and a computed actual line, then one caption row. Computed: a click explains it (Task 1 popover). */
function ChannelRows({plan, nowKey, edit, col, split, sheet}: {plan: PlanData; nowKey: string; edit: Edit; col: (i: number) => string; split: {t: Cm3Split | null; a: Cm3Split | null}[]; sheet: Record<number, ActualCell[]>}) {
  const n = plan.months.length;
  const gmvOf = (ch: (typeof CM3_CHANNEL_ROWS)[number], i: number, line: 'actual' | 'target'): number | null => {
    return line === 'target' ? (plan.targets[targetId(sheetRow(ch.gmv)!)]?.[i] ?? null) : (sheet[ch.gmv]?.[i]?.value ?? null);
  };
  return (
    <>
      {CM3_CHANNEL_ROWS.map((ch) => (
        <Fragment key={ch.rowId}>
          <tr data-channel-row={ch.rowId} data-line-kind="target">
            <th scope="row" className={cn(SHEET_LABEL, 'pl-5 font-semibold max-md:pl-3.5')}>
              <span className="flex items-center gap-1.5"><span aria-hidden className={cn('size-2 shrink-0 rounded-full', CHANNEL_DOT[ch.id])} /><span className="[overflow-wrap:anywhere]">CM3 · {ch.name}</span></span>
              <span className="block text-[10.5px] font-normal text-muted-foreground max-md:hidden">{ch.sub}</span>
            </th>
            {plan.months.map((mo, i) => {
              const v = split[i].t?.[ch.id] ?? null;
              return (
                <ComputedCell key={mo} row={72} line="target" mo={mo} plan={plan} nowKey={nowKey} edit={edit} info={channelInfo(ch, 'target')} name={`CM3 ${ch.name} target`}
                  className={cn('border-b border-r border-border px-2 py-[5px] text-right text-muted-foreground md:py-[3px]', col(i))}>
                  {v === null ? '—' : <ChannelValue value={v} gmv={gmvOf(ch, i, 'target')} i={i} />}
                </ComputedCell>
              );
            })}
          </tr>
          <tr data-channel-row={ch.rowId} data-line-kind="actual" data-actual-kind="computed">
            <th scope="row" className={cn(SUB_CELL, 'md:max-w-[260px]')}><span className="uppercase">actual</span><InfoTip text={`Worked out: ${channelInfo(ch, 'actual').formula}.`} icon={SquareFunction} data-source="calc" label={`Worked out by a formula: where CM3 ${ch.name} actual comes from`} className="ml-0.5 [&_svg]:size-3.5" /></th>
            {plan.months.map((mo, i) => {
              const phase = monthPhase(mo, nowKey);
              const cls = cn('border-b border-r border-border px-2 py-[5px] text-right font-semibold text-muted-foreground md:py-[3px]', phase === 'current' && 'font-normal italic', col(i));
              if (phase === 'future') return <td key={mo} className={cls} />;
              const s = split[i].a;
              const v = s?.[ch.id] ?? null;
              const fill = v === null ? stillToFill(actualSource(72), edit.lines, i) : null;
              return (
                <ComputedCell key={mo} row={72} line="actual" mo={mo} plan={plan} nowKey={nowKey} edit={edit} info={channelInfo(ch, 'actual')} name={`CM3 ${ch.name} actual`} title={fill ? `Waiting: ${fill.full}` : undefined} className={cls}>
                  {v === null || !s ? <span className="sr-only">{fill ? `waiting, ${fill.full}` : 'waiting'}</span> : <ChannelValue value={v} gmv={gmvOf(ch, i, 'actual')} partial={s.partial} i={i} />}
                </ComputedCell>
              );
            })}
          </tr>
        </Fragment>
      ))}
      <tr data-channel-caption>
        <td className="sticky left-0 z-10 border-b border-r-2 border-border bg-card" />
        <td colSpan={n} className="border-b border-border bg-card px-2 py-1.5 text-left text-[11px] font-normal leading-snug text-muted-foreground">
          <span className="block max-w-[640px] whitespace-normal">{CM3_CAPTION}</span>
        </td>
      </tr>
    </>
  );
}

/** The phone's 3-month window: where it starts, and a jump back to the first month. */
export interface PhoneWindow {start: number; toFirst: () => void}

/**
 * A typed-once line (opening cash, inventory, customers) has its one cell in the FIRST month. On a phone window that starts later the row looked
 * empty ("cant fill ?", owner 2026-11-06), so the window's first visible cell offers a jump back. Phone only: the desktop grid shows the first month.
 */
function OnceCell({i, plan, win, col}: {i: number; plan: PlanData; win?: PhoneWindow; col: string}) {
  const jump = win && win.start > 0 && i === win.start;
  return (
    <td className={cn('border-b border-r border-border', col)}>
      {jump && (
        <button type="button" data-once-jump onClick={win.toFirst}
          className="flex min-h-11 w-full items-center justify-end px-2 text-[12px] font-medium text-foreground/80 underline decoration-dotted underline-offset-2 md:hidden">
          Type in {monthLabel(plan.months[0])}
        </button>
      )}
    </td>
  );
}

export function SheetRows({plan, nowKey, actuals, edit, col, win, onWhy, inputsOpen, setInputsOpen}: {plan: PlanData; nowKey: string; actuals: Actuals; edit: Edit; col: (i: number) => string; win?: PhoneWindow; onWhy: (id: string, i: number) => void; inputsOpen: boolean; setInputsOpen: (open: boolean) => void}) {
  const sheet = useMemo(() => sheetActuals(plan, actuals, edit.lines), [plan, actuals, edit.lines]);
  const n = plan.months.length;
  const [byChannel, toggleChannels] = useByChannel();
  /** CM3 split by channel per month: targets from the target lines, actuals from the computed sheet lines (null = waiting). */
  const split = useMemo(() => {
    const tget = (i: number) => (row: number) => { const r = sheetRow(row); return {value: r ? (plan.targets[targetId(r)]?.[i] ?? null) : null}; };
    const aget = (i: number) => (row: number) => { const c = sheet[row]?.[i] ?? GAP; return {value: c.value, partial: c.state === 'partial'}; };
    return plan.months.map((_, i) => ({t: cm3ByChannel(tget(i)), a: cm3ByChannel(aget(i))}));
  }, [plan, sheet]);
  const ActualLabel = ({row}: {row: number}) => <th scope="row" className={cn(SUB_CELL, 'md:max-w-[260px]')}><span className="uppercase">actual</span><SourceTip source={actualSource(row)!} /></th>;
  return (
    <>
      {shownRows(inputsOpen).map((r) => {
        const key = `sheet-${r.row}`;
        if (r.kind === 'section') {
          if (r.row === 5) return (
            <tr key={key} data-sheet-row={r.row}>
              <td className={cn(GROUP_ROW, 'p-0 md:max-w-[260px]')}>
                <button type="button" aria-expanded={inputsOpen} data-testid="inputs-toggle" onClick={() => setInputsOpen(!inputsOpen)}
                  className="flex min-h-8 w-full items-center gap-1.5 px-2 py-[5px] text-left uppercase tracking-[0.07em] transition-[color,transform] duration-150 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:scale-[0.99] motion-reduce:transition-none max-md:min-h-11">
                  <ChevronDown className={cn('size-3.5 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none', !inputsOpen && '-rotate-90')} aria-hidden />
                  <span className="[overflow-wrap:anywhere]">{r.label}</span>
                  <span className="ml-auto whitespace-nowrap pl-2 text-[10.5px] font-normal normal-case tracking-normal max-md:sr-only">{inputsOpen ? 'Hide' : `Show ${INPUTS_COUNT} rows`}</span>
                </button>
              </td>
              <td colSpan={n} className="border-b border-border bg-muted" />
            </tr>
          );
          const band = cn('border-b border-border', r.sub ? 'bg-muted/50' : 'bg-muted');
          return (
            <tr key={key} data-sheet-row={r.row}>
              <td title={r.label} className={cn(GROUP_ROW, 'md:max-w-[260px]', r.sub && 'bg-muted/50 normal-case tracking-normal text-foreground/80')}><span className={cn('block [overflow-wrap:anywhere]', CLAMP)}>{r.label}</span></td>
              {/* Rows 47 and 80 repeat the month headings across, as the sheet does. */}
              {r.months ? plan.months.map((mo, i) => <td key={mo} className={cn(band, 'border-r px-2 py-[5px] text-right text-[11px] font-medium tracking-[0.07em] text-muted-foreground', col(i))}>{monthLabel(mo)}</td>) : <td colSpan={n} className={band} />}
            </tr>
          );
        }
        if (r.kind === 'spacer') return <tr key={key} data-sheet-row={r.row} aria-hidden><td className="sticky left-0 h-2 border-b border-border bg-card" /><td colSpan={n} className="h-2 border-b border-border" /></tr>;
        if (r.kind === 'label') return <tr key={key} data-sheet-row={r.row}><th scope="row" title={r.label.trim()} className={cn(SHEET_LABEL, 'font-medium text-muted-foreground')}>{sheetLabel(r)}</th><td colSpan={n} className="border-b border-border" /></tr>;
        const id = targetId(r), kind = actualKind(r.row), typed = TYPED_ROW[r.row];
        const greyed = r.kind === 'static';
        const statusAt = (i: number) => sheetStatus({row: r, actual: sheet[r.row]?.[i] ?? GAP, target: plan.targets[id]?.[i] ?? null, phase: monthPhase(plan.months[i], nowKey), ctx: sheetCtx(r, plan, actuals, i)});
        const targetLine = isSingle(r) ? (
          <tr data-sheet-row={r.row} data-line-kind="target" data-greyed={greyed || undefined} className={cn(greyed && 'text-muted-foreground')}>
            <th scope="row" title={r.label.trim()} className={cn(SHEET_LABEL, 'font-normal', greyed && 'text-muted-foreground')}>{sheetLabel(r)}</th>
            {isSettingTarget(id) ? (
              <TargetCell row={r} mo={plan.months[0]} plan={plan} nowKey={nowKey} edit={edit} setting colSpan={n} className={cn('border-b border-border px-2 py-[5px] text-left text-muted-foreground md:py-[3px]', greyed && 'bg-muted/40')}>
                {fmtCell(r, settingValue(plan.targets[id], plan.months, nowKey))}<span className="ml-2 text-[10.5px]">one value, not monthly</span>
              </TargetCell>
            ) : <td colSpan={n} className={cn('border-b border-border px-2 py-[5px] text-left md:py-[3px] text-muted-foreground', greyed && 'bg-muted/40')}>{fmtCell(r, settingValue(plan.targets[id], plan.months, nowKey))}<span className="ml-2 text-[10.5px]">one value, not monthly</span></td>}
          </tr>
        ) : (
          <tr data-sheet-row={r.row} data-line-kind="target" data-dir={r.dir}>
            <th scope="row" title={r.label.trim()} className={cn(SHEET_LABEL, 'font-semibold')}>{sheetLabel(r)}{r.row === 72 && <ChannelToggle open={byChannel} onToggle={toggleChannels} />}</th>
            {plan.months.map((mo, i) => {
              const cls = cn('border-b border-r border-border px-2 py-[5px] text-right text-muted-foreground md:py-[3px]', col(i));
              return INPUT_TARGET_IDS.includes(id)
                ? <TargetCell key={mo} row={r} mo={mo} plan={plan} nowKey={nowKey} edit={edit} className={cls}>{fmtCell(r, plan.targets[id]?.[i], i)}</TargetCell>
                : <ComputedCell key={mo} row={r.row} line="target" mo={mo} plan={plan} nowKey={nowKey} edit={edit} className={cls}>{fmtCell(r, plan.targets[id]?.[i], i)}</ComputedCell>;
            })}
          </tr>
        );
        // A typed line entered once (the opening balances) takes the first month only.
        const once = typed === 'opening_inventory' || typed === 'opening_customers';
        return (
          <Fragment key={key}>
            {targetLine}
            {kind === 'typed' && (
              <tr data-sheet-actual={r.row} data-actual-kind="typed">
                <ActualLabel row={r.row} />
                {plan.months.map((mo, i) => (once && i > 0) ? <OnceCell key={mo} i={i} plan={plan} win={win} col={col(i)} /> : <TypedCell key={mo} metric={typed} mo={mo} i={i} plan={plan} nowKey={nowKey} edit={edit} status={statusAt(i)} col={col(i)} />)}
              </tr>
            )}
            {kind === 'computed' && ((src) => (
              <tr data-sheet-actual={r.row} data-actual-kind="computed">
                <ActualLabel row={r.row} />
                {plan.months.map((mo, i) => {
                  const c = sheet[r.row]?.[i] ?? GAP;
                  const phase = monthPhase(mo, nowKey);
                  const s = statusAt(i);
                  const click = CLICKABLE.has(id) && s === 'bad';
                  const cls = cn('border-b border-r border-border px-2 py-[5px] text-right font-semibold md:py-[3px]', cellActual(s), s === 'live' && 'font-normal italic', col(i));
                  const fill = phase !== 'future' && c.value === null ? stillToFill(src, edit.lines, i) : null;
                  const shown = phase === 'future' ? null : c.value === null ? <span className="sr-only">{fill ? `waiting, ${fill.full}` : 'waiting'}</span>
                    : <>{fmtCell(r, c.value, i)}{c.state === 'partial' && <span className="block text-[10px] font-normal not-italic text-muted-foreground/80">partial</span>}</>;
                  const title = fill ? `Waiting: ${fill.full}` : s === 'ok' || s === 'bad' ? `${STATUS_TEXT[s]}${judgedAs(r)}` : s === 'modelled' ? 'Modelled from plan assumptions, not judged' : c.note;
                  const ov = OVERRIDE_ROW[r.row];
                  if (ov) return (
                    <OverrideCell key={mo} row={r} metric={ov} mo={mo} i={i} nowKey={nowKey} edit={edit} status={s} cell={c} title={title} waiting={phase !== 'future' && c.value === null ? (fill ? `waiting, ${fill.full}` : 'waiting') : null}
                      className={cn('border-b border-r border-border px-2 py-[5px] text-right font-semibold md:py-[3px]', s === 'live' && 'font-normal italic', col(i))}>{shown}</OverrideCell>
                  );
                  return <ComputedCell key={mo} row={r.row} line="actual" mo={mo} plan={plan} nowKey={nowKey} edit={edit} status={s} title={click ? `${title}. Click for the formula and why` : title} className={cls} why={click ? () => onWhy(id, i) : undefined}>{shown}</ComputedCell>;
                })}
              </tr>
            ))(actualSource(r.row))}
            {r.row === 72 && byChannel && <ChannelRows plan={plan} nowKey={nowKey} edit={edit} col={col} split={split} sheet={sheet} />}
            {r.row === 90 && (
              // The sheet starts cash from 0 and has no opening-cash cell: Coop asks for the bank balance at the start of the first month, once.
              <tr data-sheet-actual="opening_cash" data-actual-kind="typed">
                <th scope="row" className={SUB_CELL}><span className="uppercase">opening cash</span><InfoTip text={PLAN_HELP.openingCash(edit.canEdit, (edit.lines.opening_cash?.[0] ?? null) !== null)} label="You type this line: about opening cash" icon={PencilLine} data-source="type" className="ml-0.5 text-[var(--bhr-warn)] [&_svg]:size-3.5" /></th>
                {plan.months.map((mo, i) => i > 0 ? <OnceCell key={mo} i={i} plan={plan} win={win} col={col(i)} /> : <TypedCell key={mo} metric="opening_cash" mo={mo} i={0} plan={plan} nowKey={nowKey} edit={edit} status="info" col={col(i)} />)}
              </tr>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
