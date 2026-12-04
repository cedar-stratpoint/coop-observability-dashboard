'use client';

import {Fragment, useEffect, useMemo, useState} from 'react';
import {ChevronDown, PencilLine, SquareFunction, Zap, type LucideIcon} from 'lucide-react';
import {cn} from '@/lib/utils';
import {HelpTip as InfoTip} from './help-tip';
import {PLAN_HELP} from '@/src/plan-help';
import {
  GAP, GRID_LINE_LABEL, LINES, MEASURE_LINES, OVERRIDE_LABEL, fmtPlan, INPUT_TARGET_IDS, isSettingTarget, lineInputText, monthPhase, monthTag, settingValue,
  type ActualCell, type ClosedMonth, type LineSeries, type OverrideId, type PlanData, type Status,
} from '@/src/plan-compute';
import {CM3_CAPTION, CM3_CHANNEL_ROWS, SHEET_ROWS, OVERRIDE_ROW, channelInfo, sheetRow, actualKind, actualSource, blockOf, feedNames, namedFormula, rowName, fmtCell, isSingle, judgedAs, sheetActuals, sheetCtx, sheetStatus, shownRows, targetId, TYPED_ROW, type ActualSource, type SheetRow} from '@/src/plan-sheet';
import {cm3ByChannel, type Cm3Split} from '@/src/plan-cm3';
import {changedExisting, forCell, targetCell, type CellRef, type HistoryItem} from '@/src/plan-history';
import {cellKey, type Cell} from '@/src/plan-breakdown';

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
  /** BHR-10: the change log as the drawer shows it (newest first), open it (all or one cell), and revert one entry. Absent: no History. */
  history?: {items: HistoryItem[]; /** `from`: the cell's own button, which gets focus back when the drawer closes (its popover is gone by then). */ open: (cell: CellRef | null, from?: HTMLElement | null) => void; revert: (item: HistoryItem) => void};
  /** BHR-11: open the breakdown modal on a cell (`from`: the cell's button, which gets focus back when it closes). Absent: cells are plain text. */
  openCell?: (cell: Cell, from: HTMLElement) => void;
}

export const cellOf = (actuals: Actuals, id: string, i: number): ActualCell => actuals[id]?.[i] ?? GAP;
export const cellActual = (s: Status) => (s === 'ok' ? 'bg-[var(--status-good)]/15 text-[var(--status-good)]' : s === 'bad' ? 'bg-[var(--status-crit)]/15 text-[var(--status-crit)]' : 'text-muted-foreground');
export const GROUP_ROW = 'sticky left-0 z-10 whitespace-normal border-b border-border bg-muted px-2 py-[5px] text-left text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground';
export const LABEL_CELL = 'sticky left-0 z-10 max-w-[108px] whitespace-normal border-b border-r-2 border-border bg-card px-2 py-[5px] text-left leading-snug md:min-w-[150px] md:max-w-none md:whitespace-nowrap';
export const SUB_CELL = 'sticky left-0 z-10 border-b border-r-2 border-border bg-card py-[5px] md:py-[3px] pl-5 pr-2 text-left text-[11px] font-medium text-muted-foreground max-md:pl-3.5';
const SHEET_LABEL = 'sticky left-0 z-10 max-w-[116px] whitespace-normal border-b border-r-2 border-border bg-card px-2 py-[5px] md:py-[3px] text-left text-[11px] leading-snug md:min-w-[220px] md:max-w-[260px] md:text-[12.5px]';
const LINE_LABEL: Record<string, string> = {...Object.fromEntries([...LINES, ...MEASURE_LINES].map((l) => [l.id, l.label])), ...OVERRIDE_LABEL};
/**
 * Sheet labels as the sheet has them; leading spaces mark a sub-row, shown indented. On a phone a long label is clamped to three lines at a smaller size, so a sub-row's own word (Salaries, Rent) still shows (the text in the
 * DOM, so its accessible name, stays the full sheet label; the title shows it on hover).
 */
const CLAMP = 'max-md:line-clamp-3';
const sheetLabel = (r: SheetRow) => <span className={cn('block [overflow-wrap:anywhere]', CLAMP, r.label.startsWith(' ') && 'pl-3')}>{r.label.trim()}</span>;

/** The full-cell button every number cell carries: the padding of the cell moved inside it, so a click, the modal or a save never changes the cell's size. */
const CELL_BTN = 'w-full cursor-pointer px-2 text-right font-[inherit] transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
/** Same box as the typed cell's old input (44px on a phone, 26px on a desktop): a typed or synced cell keeps its height. */
const OVERRIDE_BTN = 'flex h-11 items-center justify-end md:h-[26px]';
/** Same box as a plain computed cell's padding. */
const COMPUTED_BTN = 'block py-[5px] md:py-[3px]';

/**
 * BHR-11: one number cell of the grid. Every one (target or actual, input or computed, a viewer's too) is a button that opens the breakdown modal
 * (components/analyst/breakdown-modal.tsx) on its model cell; the modal says what may be changed (a closed month or a viewer: read-only). Without
 * `edit.openCell` the value is plain text. `line` / `month` mark typed and synced cells for Fill in / Enter (they open their modal).
 */
function OpenCell({cell, name, edit, className, tdProps, box = 'computed', line, month, waiting, children}: {cell: Cell; name: string; edit: Edit; className: string; tdProps?: Record<string, unknown>; box?: 'computed' | 'line' | 'setting'; line?: string; month?: string; waiting?: string | null; children: React.ReactNode}) {
  const props = {...tdProps, 'data-mcell': cellKey(cell)};
  if (!edit.openCell) return <td {...props} className={className}>{children}</td>;
  return (
    <td {...props} className={cn(className, 'p-0 md:p-0')}>
      <button type="button" aria-haspopup="dialog" aria-label={name} data-line={line} data-month={month} data-flow={line ? 'breakdown' : undefined}
        onClick={(e) => edit.openCell?.(cell, e.currentTarget)} className={cn(CELL_BTN, box === 'line' ? OVERRIDE_BTN : COMPUTED_BTN, box === 'setting' && 'w-auto text-left')}>
        {waiting && <span className="sr-only">{waiting}</span>}{children}
      </button>
    </td>
  );
}
const valueName = (row: number | 'opening_cash', side: 'target' | 'actual', mo: string | null, shown: string) =>
  `${row === 'opening_cash' ? 'Opening cash' : rowName(row)} ${mo === null ? 'plan setting' : `${side}, ${monthLabel(mo)}`}: ${shown || 'empty'}. Open breakdown`;

/**
 * One synced GMV cell (rows 48-50) on an ACTUAL line. A typed-over cell is amber and names the synced value it replaced; the modal types over it or
 * empties it back to the synced value (BHR-11: the warning lives on that row inside the modal).
 */
function OverrideCell({row, metric, mo, i, edit, status, title, waiting, children, className}: {row: SheetRow; metric: OverrideId; mo: string; i: number; edit: Edit; status: Status; title?: string; waiting: string | null; children: React.ReactNode; className: string}) {
  const closed = !!edit.closes[mo];
  const saved = edit.overrides?.[metric]?.[i] ?? null;
  const src = edit.sources?.[metric]?.[i] ?? null;
  const edited = saved !== null;
  const srcText = `Synced value ${src === null ? 'nothing yet' : fmtPlan('php', src)}`;
  const tip = closed && edit.canEdit ? `${monthTag(mo)} is closed. Unlock it to change this.` : edited ? `Edited · ${srcText}` : title;
  return (
    <OpenCell cell={{line: row.row, side: 'actual', month: i}} name={valueName(row.row, 'actual', mo, edited ? `${fmtPlan('php', saved)}, edited` : src === null ? '' : fmtPlan('php', src))} edit={edit} box="line" line={metric} month={mo} waiting={waiting}
      tdProps={{'data-status': status, 'data-override': metric, 'data-cell': `${metric}|${mo}`, 'data-edited': edited || undefined, title: tip}}
      className={cn(className, 'relative', edited ? EDITED_CELL : cellActual(status), closed && edit.canEdit && 'bg-muted')}>{children}</OpenCell>
  );
}

/** One input target cell (a driver, an itemised input line) or a setting's one-value cell. A changed cell is amber; its modal shows who changed it. */
function TargetCell({row, mo, plan, nowKey, edit, className, setting, colSpan, children}: {row: SheetRow; mo: string; plan: PlanData; nowKey: string; edit: Edit; className: string; setting?: boolean; colSpan?: number; children: React.ReactNode}) {
  const id = targetId(row);
  const i = plan.months.indexOf(mo);
  const value = setting ? settingValue(plan.targets[id], plan.months, nowKey) : (plan.targets[id]?.[i] ?? null);
  const ref = targetCell(id, mo);
  const history = edit.history ? forCell(edit.history.items, ref) : [];
  const first = history[history.length - 1];
  const edited = !!first && value !== first.oldValue;
  const now = fmtCell(row, value, i);
  return (
    <OpenCell cell={{line: row.row, side: 'target', month: setting ? null : i}} name={`${valueName(row.row, 'target', setting ? null : mo, now).replace('. Open', `${edited ? ', edited' : ''}. Open`)}`} edit={edit} box={setting ? 'setting' : 'computed'}
      tdProps={{colSpan, 'data-cell': `${ref.metric}|${ref.month}`, 'data-target': id, 'data-edited': edited || undefined}} className={cn(className, 'relative', edited && EDITED_CELL)}>{children}</OpenCell>
  );
}

/** One typed cell on an actual line: its saved number (empty = waiting), coloured like any actual; the modal types it. Amber once a value was changed. */
function TypedCell({row, metric, mo, i, nowKey, edit, status, col}: {row: number | 'opening_cash'; metric: string; mo: string; i: number; nowKey: string; edit: Edit; status: Status; col: string}) {
  const phase = monthPhase(mo, nowKey);
  const saved = edit.lines[metric]?.[i] ?? null;
  const closed = !!edit.closes[mo];
  const open = edit.canEdit && phase !== 'future' && !closed;
  const tgt = open && edit.ring?.month === mo && edit.ring.metric === metric;
  // BHR-07: every empty typed cell in an open month (past or current, not closed) is waiting for someone to type it, required or not.
  const need = saved === null && phase !== 'future' && !closed;
  // BHR-10: a typed cell whose latest logged entry changed or cleared an existing value is amber (a first fill is normal, and stays in History).
  const history = edit.history ? forCell(edit.history.items, {month: mo, metric}) : [];
  const edited = changedExisting(history[0]);
  const shade = closed ? 'bg-muted' : edited ? EDITED_CELL : need ? '' : cellActual(status);
  const text = saved === null ? '' : lineInputText(metric, saved);
  const tdProps = {'data-status': status, 'data-typed': metric, 'data-cell': `${metric}|${mo}`, 'data-edited': edited || undefined, 'data-tip': tgt ? `Type ${GRID_LINE_LABEL[metric] ?? LINE_LABEL[metric] ?? metric} for ${monthLabel(mo)}` : undefined, title: closed ? 'Closed month, locked' : undefined};
  const cls = cn('relative border-b border-r border-border text-right font-semibold', shade, need && !tgt && 'bhr-need', tgt && 'bhr-tgt', col);
  if (phase === 'future') return <td {...tdProps} data-mcell={cellKey({line: row, side: 'actual', month: i})} className={cn(cls, 'p-0')} />;
  return (
    <OpenCell cell={{line: row, side: 'actual', month: i}} name={valueName(row, 'actual', mo, text)} edit={edit} box="line" line={metric} month={mo} waiting={saved === null ? 'waiting' : null} tdProps={tdProps} className={cls}>
      {edit.openCell ? text : saved === null ? <span className="sr-only">waiting</span> : <span className="block px-2 py-[3px] max-md:py-3">{text}</span>}
    </OpenCell>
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
                <OpenCell key={mo} cell={{line: 72, side: 'target', month: i}} edit={edit} name={`CM3 ${ch.name} target, ${monthLabel(mo)}: ${v === null ? 'empty' : fmtCell(sheetRow(72)!, v, i)}. Open the CM3 breakdown`} tdProps={{'data-channel-cell': ch.id}}
                  className={cn('border-b border-r border-border px-2 py-[5px] text-right text-muted-foreground md:py-[3px]', col(i))}>
                  {v === null ? '—' : <ChannelValue value={v} gmv={gmvOf(ch, i, 'target')} i={i} />}
                </OpenCell>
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
                <OpenCell key={mo} cell={{line: 72, side: 'actual', month: i}} edit={edit} name={`CM3 ${ch.name} actual, ${monthLabel(mo)}: ${v === null ? 'waiting' : fmtCell(sheetRow(72)!, v, i)}. Open the CM3 breakdown`} tdProps={{'data-channel-cell': ch.id, title: fill ? `Waiting: ${fill.full}` : undefined}} className={cls}>
                  {v === null || !s ? <span className="sr-only">{fill ? `waiting, ${fill.full}` : 'waiting'}</span> : <ChannelValue value={v} gmv={gmvOf(ch, i, 'actual')} partial={s.partial} i={i} />}
                </OpenCell>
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
            ) : (
              <OpenCell cell={{line: r.row, side: 'target', month: null}} edit={edit} box="setting" name={valueName(r.row, 'target', null, fmtCell(r, settingValue(plan.targets[id], plan.months, nowKey)))} tdProps={{colSpan: n}}
                className={cn('border-b border-border px-2 py-[5px] text-left md:py-[3px] text-muted-foreground', greyed && 'bg-muted/40')}>{fmtCell(r, settingValue(plan.targets[id], plan.months, nowKey))}<span className="ml-2 text-[10.5px]">one value, not monthly</span></OpenCell>
            )}
          </tr>
        ) : (
          <tr data-sheet-row={r.row} data-line-kind="target" data-dir={r.dir}>
            <th scope="row" title={r.label.trim()} className={cn(SHEET_LABEL, 'font-semibold')}>{sheetLabel(r)}{r.row === 72 && <ChannelToggle open={byChannel} onToggle={toggleChannels} />}</th>
            {plan.months.map((mo, i) => {
              const cls = cn('border-b border-r border-border px-2 py-[5px] text-right text-muted-foreground md:py-[3px]', col(i));
              return INPUT_TARGET_IDS.includes(id)
                ? <TargetCell key={mo} row={r} mo={mo} plan={plan} nowKey={nowKey} edit={edit} className={cls}>{fmtCell(r, plan.targets[id]?.[i], i)}</TargetCell>
                : <OpenCell key={mo} cell={{line: r.row, side: 'target', month: i}} edit={edit} name={valueName(r.row, 'target', mo, fmtCell(r, plan.targets[id]?.[i], i))} tdProps={{'data-computed': r.row}} className={cls}>{fmtCell(r, plan.targets[id]?.[i], i)}</OpenCell>;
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
                {plan.months.map((mo, i) => (once && i > 0) ? <OnceCell key={mo} i={i} plan={plan} win={win} col={col(i)} /> : <TypedCell key={mo} row={r.row} metric={typed} mo={mo} i={i} nowKey={nowKey} edit={edit} status={statusAt(i)} col={col(i)} />)}
              </tr>
            )}
            {kind === 'computed' && ((src) => (
              <tr data-sheet-actual={r.row} data-actual-kind="computed">
                <ActualLabel row={r.row} />
                {plan.months.map((mo, i) => {
                  const c = sheet[r.row]?.[i] ?? GAP;
                  const phase = monthPhase(mo, nowKey);
                  const s = statusAt(i);
                  const cls = cn('border-b border-r border-border px-2 py-[5px] text-right font-semibold md:py-[3px]', cellActual(s), s === 'live' && 'font-normal italic', col(i));
                  const fill = phase !== 'future' && c.value === null ? stillToFill(src, edit.lines, i) : null;
                  const shown = phase === 'future' ? null : c.value === null ? <span className="sr-only">{fill ? `waiting, ${fill.full}` : 'waiting'}</span>
                    : <>{fmtCell(r, c.value, i)}{c.state === 'partial' && <span className="block text-[10px] font-normal not-italic text-muted-foreground/80">partial</span>}</>;
                  const title = fill ? `Waiting: ${fill.full}` : s === 'ok' || s === 'bad' ? `${STATUS_TEXT[s]}${judgedAs(r)}` : s === 'modelled' ? 'Modelled from plan assumptions, not judged' : c.note;
                  const ov = OVERRIDE_ROW[r.row];
                  if (ov && phase !== 'future') return (
                    <OverrideCell key={mo} row={r} metric={ov} mo={mo} i={i} edit={edit} status={s} title={title} waiting={c.value === null ? (fill ? `waiting, ${fill.full}` : 'waiting') : null}
                      className={cn('border-b border-r border-border px-2 py-[5px] text-right font-semibold md:py-[3px]', s === 'live' && 'font-normal italic', col(i))}>{shown}</OverrideCell>
                  );
                  if (phase === 'future') return <td key={mo} data-status={s} className={cls} />;
                  return <OpenCell key={mo} cell={{line: r.row, side: 'actual', month: i}} edit={edit} name={valueName(r.row, 'actual', mo, c.value === null ? 'waiting' : fmtCell(r, c.value, i))} tdProps={{'data-status': s, 'data-computed': r.row, title}} className={cls}>{shown}</OpenCell>;
                })}
              </tr>
            ))(actualSource(r.row))}
            {r.row === 72 && byChannel && <ChannelRows plan={plan} nowKey={nowKey} edit={edit} col={col} split={split} sheet={sheet} />}
            {r.row === 90 && (
              // The sheet starts cash from 0 and has no opening-cash cell: Coop asks for the bank balance at the start of the first month, once.
              <tr data-sheet-actual="opening_cash" data-actual-kind="typed">
                <th scope="row" className={SUB_CELL}><span className="uppercase">opening cash</span><InfoTip text={PLAN_HELP.openingCash(edit.canEdit, (edit.lines.opening_cash?.[0] ?? null) !== null)} label="You type this line: about opening cash" icon={PencilLine} data-source="type" className="ml-0.5 text-[var(--bhr-warn)] [&_svg]:size-3.5" /></th>
                {plan.months.map((mo, i) => i > 0 ? <OnceCell key={mo} i={i} plan={plan} win={win} col={col(i)} /> : <TypedCell key={mo} row="opening_cash" metric="opening_cash" mo={mo} i={0} nowKey={nowKey} edit={edit} status="info" col={col(i)} />)}
              </tr>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
