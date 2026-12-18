'use client';

import {NativeSelect} from '@/components/ui/native-select';
import {Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Check, ChevronDown, ChevronLeft, ChevronRight, Lock, Rows3, X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {HelpTip as InfoTip} from './help-tip';
import {axisTicks, fmtAxisTick} from '@/src/plan-axis';
import {PLAN_HELP} from '@/src/plan-help';
import type {PlanVersionInfo} from '@/src/plan-data';
import type {MarketplaceSplit} from '@/src/plan-gmv';
import {leadsShown, type LeadSplit} from '@/src/plan-leads';
import {closeMonthAction, editTargetsAction, savePlanLineAction, syncHealthReport, unlockMonthAction} from '@/src/plan-actions';
import {fmtPh} from '@/src/crm-compute';
import {RefreshControl} from './refresh-control';
import {HistoryDrawer, SaveToast, type HistoryActions} from './plan-history';
import {SETTING_CELL, cellName, fmtLogValue, forCell, historyItems, lineName, markFollowsParts, mergeHistory, revertPayload, targetCell, targetHistoryItems, targetOf, targetReason, targetRevertPayload, targetRow, undoPayload, type CellRef, type HistoryItem, type PlanTargetChange} from '@/src/plan-history';
import type {TargetChange} from '@/src/plan-save';
import {lineLabel, type ModelInputs} from '@/src/plan-model';
import {actualKey, cellKey, cellName as breakdownCellName, draftText, fmtValue, nowIndex, partName, sameCell, savePayload, undoDraft, valueAt, type Cell, type DraftEntry} from '@/src/plan-breakdown';
import {NOTHING_MOVED, nothingChanged, writeParts, type TargetsSaved} from '@/src/plan-write';
import {BreakdownModal, closeAllowed, closeIfSaved, freshState, type ModalState, type SaveRequest} from './breakdown-modal';
import type {PlanLogEntry, TypedMeta} from '@/src/plan-compute';
import {
  METRICS, INPUT_TARGET_IDS, settingValue, isSettingTarget, cardMonths, currentIndex, fmtPlan, metricStatus, monthPhase, runwayMonths, stepWindow, windowStart,
  GRID_LINE_LABEL, REQUIRED_COUNT, resolveActuals, setLine, splitUndo, isOverride, overrideSavedText, closeQueue, closeWaiting, closeWaitingWho, earlierUnclosed, lastPastMonths, monthProgress, daysSinceMonthEnd, nextEmptyLine, REQUIRED_LINE_ORDER, filledCount, monthComplete, monthEnded, closeAction, closeBlocker, monthTag, stockOrderSeries, GAP, type ActualCell, type ClosedMonth, type LineSeries, type MetricDef, type MonthProgress, type PlanData, type Status,
} from '@/src/plan-compute';
import {OVERRIDE_ROW, SHEET_ROWS, TYPED_ROW, blockOf, rowOfLine, sheetActuals, sheetRow, targetId} from '@/src/plan-sheet';
import {CHANNEL_COGS, CHANNEL_NAME, NET_HELP, NET_LABEL, channelMarginCells, channelNetCells, cm3Line, fmtMarginPct, monthText, type ChannelId, type Cm3Line} from '@/src/plan-channel-margin';
import {CM_CHANNEL, cmMonths, type CmMonth} from '@/src/plan-cm3';
import {ChannelMonthsTable} from './channel-months';
import {ChannelCmPanel} from './channel-cm-panel';
import {SegmentedControl} from './segmented-control';
import {GROUP_ROW, LABEL_CELL, SheetRows, STATUS_TEXT, cellActual, cellOf, monthLabel, type Actuals, type Edit} from './plan-sheet-rows';

// Business Health Report: the workbook plan month by month beside the actuals. GMV actuals (BHR-02) come from Coop's readers; a month with
// no data is an empty cell that says waiting, never PHP 0 and never red. Green = met or beat, red = missed, grey = waiting, partial,
// month in progress, or no source.
const WINDOW = 3;
/** Chart axis: every month is labelled; the year shows on the first month and each January so 17 labels still fit. */
/** Month labels for the third-width charts: every other month, always including month `keep` (the highlighted one), so 17 labels never collide.
 * The first shown label and a January carry the year. Null = no label (the bar's tooltip still names the month). */
const sparseLabels = (months: readonly string[], keep: number): (string | null)[] => {
  const first = Math.abs(keep) % 2;
  return months.map((m, k) => ((k - keep) % 2 !== 0 ? null : k === first || m.slice(5, 7) === '01' ? monthLabel(m).replace("'", '’') : monthLabel(m).split("'")[0]));
};
const shortMonth = (m: string) => monthLabel(m).split("'")[0];

/** A save (or a Revert) whose values are what is already stored: no new plan version, nothing to undo. */
const NOTHING_CHANGED = 'Nothing changed: those are already the plan\'s values, so no new version was saved.';
const EMPTY_CLOSES: Record<string, ClosedMonth> = {};
const EMPTY_ACTUALS: Actuals = {};
const EMPTY_LINES: LineSeries = {};
const NO_EDIT: Edit = {canEdit: false, lines: {}, closes: EMPTY_CLOSES, today: '', save: async () => 'Read only.', close: async () => 'Read only.', askUnlock: () => {}, ring: null, clearRing: () => {}, next: () => false};
const NEUTRAL = new Set<string>(['coverage']);
function statusOf(m: MetricDef, plan: PlanData, i: number, nowKey: string, actuals: Actuals): Status {
  return metricStatus({direction: m.direction, actual: cellOf(actuals, m.id, i).value, partial: cellOf(actuals, m.id, i).state === 'partial', target: plan.targets[m.id]?.[i] ?? null, phase: monthPhase(plan.months[i], nowKey), hasSource: m.source !== 'none', informational: NEUTRAL.has(m.id), modelled: m.modelled});
}

/** Mark beside a status in a card header: a drawn icon, never a text glyph. */
function StatusMark({status}: {status: Status}) {
  if (status === 'ok') return <Check className="size-3" strokeWidth={2.5} aria-hidden />;
  if (status === 'bad') return <X className="size-3" strokeWidth={2.5} aria-hidden />;
  return null;
}
const pctText = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`;
const CARDS = 'grid grid-cols-3 gap-2.5 max-[1000px]:grid-cols-2 max-[560px]:-mx-4 max-[560px]:flex max-[560px]:snap-x max-[560px]:snap-mandatory max-[560px]:overflow-x-auto max-[560px]:px-4 max-[560px]:pb-3 max-[560px]:[scrollbar-width:none]';
/** The month a card leads with: the last month that has ended (the current month is still in progress and shows in the chart and the grid). */
const leadIndex = (months: readonly string[], nowKey: string) => Math.max(0, currentIndex(months, nowKey) - 1);

/** BHR-12: a channel card's box also shows that month's net revenue and gross margin (plain text, labelled; waiting when missing, never 0). */
type PastMonthNet = {net: string; margin: string; marginPartial: boolean; netTip?: string; marginTip?: string; /** BHR-15: Events says "net after event costs". */ netLabel?: {label: string; waiting: string}};
type PastMonth = {month: string; value: string; target?: string; chip: string; status: Status; extra?: PastMonthNet; cm3?: Cm3Line; /** BHR-13: the box is a button that opens the month's CM panel. */ open?: (from: HTMLElement) => void; openLabel?: string};
/** The past-3-months view on a card: each of the last three ended months with its own label, value and status chip, most recent last. No data reads waiting, never 0. */
function PastMonths({label, items}: {label: string; items: PastMonth[]}) {
  if (!items.length) return null;
  return (
    <ul className="mt-1.5 grid grid-cols-3 gap-1.5" aria-label={`${label}, past 3 months`} data-testid="past-months">
      {items.map((it) => {
        const body = (<>
          <span className="block text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{shortMonth(it.month)}</span>
          <span className={cn('block truncate text-[13px] font-medium tabular-nums', it.value === '—' && 'text-muted-foreground')}>{it.value}</span>
          {it.target && <span className="block truncate text-[10.5px] tabular-nums text-muted-foreground">target {it.target}</span>}
          <span className={cn('block truncate text-[11px] font-semibold', it.status === 'ok' ? 'text-[var(--status-good)]' : it.status === 'bad' ? 'text-[var(--status-crit)]' : 'font-medium text-muted-foreground')}>{it.chip}</span>
          {it.extra && (
            <span className="mt-0.5 block border-t border-border/70 pt-0.5 text-[10.5px] tabular-nums text-muted-foreground" data-testid="past-month-net">
              <span className="block leading-tight" title={it.extra.netTip} data-testid="past-month-net-value">{it.extra.net === '—' ? (it.extra.netLabel?.waiting ?? 'net waiting') : <><b className="font-medium text-foreground">{it.extra.net}</b> {it.extra.netLabel?.label ?? 'net'}</>}</span>
              <span className="block truncate" title={it.extra.marginTip}>{it.extra.margin === '—' ? 'margin waiting' : <><b className="font-medium text-foreground">{it.extra.margin}</b> {it.extra.marginPartial ? 'partial margin' : 'margin'}</>}</span>
            </span>
          )}
          {it.cm3 && (
            <span className="mt-0.5 block border-t border-border/70 pt-0.5 text-[10.5px] tabular-nums text-muted-foreground" data-testid="past-month-cm3">
              <span className="block truncate">{it.cm3.value === '—' ? 'CM3 waiting' : <>CM3 <b className={cn('font-semibold text-foreground', it.cm3.neg && 'text-[var(--status-crit)]')}>{it.cm3.value}</b></>}</span>
              {/* % of GMV and the target on their own lines; "of GMV" may wrap on a phone rather than be cut (the boxes in a row stretch to one height). */}
              <span className={cn('block leading-tight', it.cm3.negNote && 'text-[var(--status-crit)]')}>{it.cm3.note || '\u00a0'}</span>
              <span className="block truncate">target {it.cm3.target}</span>
            </span>
          )}
        </>);
        return it.open ? (
          <li key={it.month} data-month={it.month} data-status={it.chip} className="min-w-0">
            <button type="button" aria-haspopup="dialog" data-cm-month={it.month} onClick={(e) => it.open?.(e.currentTarget)}
              className="relative block h-full min-h-11 w-full min-w-0 rounded-md bg-muted/60 px-2 py-1 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary">{body}<span className="sr-only">{it.openLabel}</span></button>
          </li>
        ) : <li key={it.month} data-month={it.month} data-status={it.chip} className="min-w-0 rounded-md bg-muted/60 px-2 py-1">{body}</li>;
      })}
    </ul>
  );
}

/** One card: label and status top, the last closed month's figure, its target, then the actual-against-target line. The top rule carries the status colour. */
function Tile({label, status, chip, value, suffix, sub, why, tip, foot, progress, months, children}: {months?: PastMonth[]; label: string; status: Status; chip: string; value: string; suffix?: string; sub: string; why?: () => void; tip?: string; foot?: React.ReactNode; progress?: React.ReactNode; children: React.ReactNode}) {
  return (
    <article className={cn('min-w-0 rounded-lg border border-border border-t-2 bg-card px-3.5 pb-2 pt-2.5 max-[560px]:shrink-0 max-[560px]:basis-[84%] max-[560px]:snap-center', status === 'ok' ? 'border-t-[var(--status-good)]' : status === 'bad' ? 'border-t-[var(--status-crit)]' : 'border-t-muted')} aria-label={label}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{label}</h3>
        <span className={cn('inline-flex items-center gap-1 text-[12.5px] font-semibold tabular-nums', status === 'ok' && 'text-[var(--status-good)]', status === 'bad' && 'text-[var(--status-crit)]', status !== 'ok' && status !== 'bad' && 'font-medium text-muted-foreground')}><StatusMark status={status} />{chip}{tip && <InfoTip text={tip} label={`About ${label}`} className="-my-2 -mr-1.5" />}</span>
      </div>
      <div className={cn('mt-0.5 font-serif text-xl leading-tight tabular-nums max-[560px]:text-[22px]', value === '—' && 'text-muted-foreground')}>{value}{suffix && value !== '—' && <span className="ml-1 font-sans text-sm text-muted-foreground">{suffix}</span>}</div>
      <div className="flex h-[18px] items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground"><span className="truncate" title={sub}>{sub}</span>{why && <button type="button" onClick={why} className="text-primary underline underline-offset-2">Why?</button>}</div>
      {progress}
      {months && <PastMonths label={label} items={months} />}
      {children}
      {foot}
    </article>
  );
}

/** Total GMV's partial note, naming the channels that are not fully in for month i (e.g. "Marketplace is partial; Events is not in yet."). */
const missingChannels = (actuals: Actuals, i: number): string | undefined => { const s = GMV_CHANNELS.flatMap((id) => { const c = cellOf(actuals, id, i); return c.state === 'ok' ? [] : [`${DEF_BY_ID[id].label.replace(' GMV', '')} is ${c.state === 'partial' ? 'partial' : 'not in yet'}`]; }).join('; '); return s ? `${s}.` : undefined; };
/** The days of a month in progress: "Dec 1–14" ("Dec 1" on the first). */
const soFarDays = (month: string, day: number) => `${shortMonth(month)} 1${day > 1 ? `–${day}` : ''}`;
const daysLeftText = (n: number) => (n === 0 ? 'last day' : `${n} day${n === 1 ? '' : 's'} left`);
/** BHR-08: plain progress of the month so far toward its full-month target (owner: no expected-by-today marker, no pace call). Neutral primary
 * fill, never status green or red: a month in progress is never judged. Width caps at 100%; the text says when the target is reached. */
function MonthBar({label, unit, actual, target, p}: {label: string; unit: MetricDef['unit']; actual: number; target: number; p: MonthProgress}) {
  const pct = p.pct ?? 0;
  return (
    <div className="mt-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.max(0, Math.min(target, actual))} aria-valuetext={`${fmtPlan(unit, actual)} of ${fmtPlan(unit, target)}`} aria-label={`${label} so far against the month's target`} data-testid="month-progress">
      <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width: `${Math.max(0, Math.min(100, pct))}%`}} /></div>
      <div className="mt-1 flex justify-between gap-2 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
        <span className="truncate"><b className="font-semibold text-foreground">{fmtPlan(unit, actual)}</b> of {fmtPlan(unit, target)}</span>
        <span className="truncate">{p.reached ? <b className="font-semibold text-foreground">Target reached</b> : <><b className="font-semibold text-foreground">{fmtPlan(unit, p.toGo)}</b> to go · {daysLeftText(p.daysLeft)}</>}</span>
      </div>
    </div>
  );
}

function KeyCard({m, plan, nowKey, today, actuals, onWhy, tip, foot, channel}: {/** BHR-12: a channel card's net and margin by month; BHR-13: its CM3 by month and the month boxes open its CM panel. */ channel?: {net: readonly ActualCell[]; margin: readonly ActualCell[]; netTip?: string; netLabel?: {label: string; waiting: string}; cm?: {months: readonly CmMonth[]; id: ChannelId; open: (k: number, from: HTMLElement) => void}}; foot?: React.ReactNode; m: MetricDef; plan: PlanData; nowKey: string; today: string; actuals: Actuals; onWhy: (id: string, i: number) => void; tip?: string}) {
  // GMV (from Coop's readers) leads with the month in progress so the card tracks it (BHR-08); Cash is typed at month end, so it keeps the last ended month.
  const live = m.source === 'coop';
  const cur = currentIndex(plan.months, nowKey);
  const i = live ? cur : leadIndex(plan.months, nowKey);
  const st = statusOf(m, plan, i, nowKey, actuals);
  const c = cellOf(actuals, m.id, i), t = plan.targets[m.id]?.[i] ?? null;
  const p = monthProgress({actual: c.value, target: t, month: plan.months[i], today});
  const hasTarget = t !== null && t > 0;
  const chip = c.value === null ? 'waiting' : live ? (hasTarget ? `${(p.pct as number) > 0 && (p.pct as number) < 1 ? '<1' : Math.round(p.pct as number)}% of target` : 'no target') : (st === 'ok' || st === 'bad') && t ? pctText(((c.value - t) / Math.abs(t)) * 100) : STATUS_TEXT[st].toLowerCase();
  const partial = c.state === 'partial' ? ' · partial' : '';
  const sub = live ? `${soFarDays(plan.months[i], p.dayOfMonth)}${hasTarget ? ` · target ${fmtPlan(m.unit, t)} for the month` : ''}${partial}` : `${shortMonth(plan.months[i])} · target ${fmtPlan(m.unit, t)}${partial}`;
  const liveTip = c.value === null ? PLAN_HELP.cardWaiting : c.state === 'partial' ? PLAN_HELP.soFarPartial(m.id === 'gmv_total' ? missingChannels(actuals, i) : c.note) : PLAN_HELP.soFar;
  return (
    <Tile label={m.label} status={st} chip={chip} value={c.value === null ? '—' : fmtPlan(m.unit, c.value)} suffix={live ? 'so far' : undefined} sub={sub} why={st === 'bad' ? () => onWhy(m.id, i) : undefined} foot={foot}
      progress={live && c.value !== null && hasTarget ? <MonthBar label={m.label} unit={m.unit} actual={c.value} target={t} p={p} /> : undefined}
      months={lastPastMonths(plan.months, nowKey).map((k) => { const cc = cellOf(actuals, m.id, k), ss = statusOf(m, plan, k, nowKey, actuals); return {month: plan.months[k], value: cc.value === null ? '—' : fmtPlan(m.unit, cc.value), target: fmtPlan(m.unit, plan.targets[m.id]?.[k]), chip: cc.value === null ? 'waiting' : (ss === 'ok' || ss === 'bad') && plan.targets[m.id]?.[k] ? pctText(((cc.value - (plan.targets[m.id]?.[k] as number)) / Math.abs(plan.targets[m.id]?.[k] as number)) * 100) : STATUS_TEXT[ss].toLowerCase(), status: cc.value === null ? 'waiting' as Status : ss, ...(channel ? {extra: {net: fmtPlan('php', channel.net[k]?.value), margin: fmtMarginPct(channel.margin[k]?.value), marginPartial: channel.margin[k]?.state === 'partial', netTip: channel.netTip, netLabel: channel.netLabel, marginTip: channel.margin[k]?.note}} : {}), ...(channel?.cm?.months[k] ? ((cm) => { const w = cm.months[k], c = CM_CHANNEL[cm.id]; return {cm3: cm3Line(w.actual[c], w.target[c]), open: (from: HTMLElement) => cm.open(k, from), openLabel: `, open the ${CHANNEL_NAME[cm.id]} ${monthText(plan.months[k])} CM1 to CM3 breakdown`}; })(channel.cm) : {})}; })} tip={tip ?? (live ? liveTip : c.value === null ? PLAN_HELP.cardWaiting : m.modelled ? PLAN_HELP.modelled : undefined)}>
      <Spark label={m.label} months={plan.months} cur={cur} lead={i} bars={live} getT={(k) => plan.targets[m.id]?.[k] ?? null}
        getA={(k) => { const ph = monthPhase(plan.months[k], nowKey); return ph === 'past' || (live && ph === 'current') ? cellOf(actuals, m.id, k).value : null; }} st={(k) => statusOf(m, plan, k, nowKey, actuals)}
        tip={(k) => (k === cur ? `${monthLabel(plan.months[k])}: ${fmtPlan(m.unit, cellOf(actuals, m.id, k).value)} so far against target ${fmtPlan(m.unit, plan.targets[m.id]?.[k])} for the month` : `${monthLabel(plan.months[k])}: ${fmtPlan(m.unit, cellOf(actuals, m.id, k).value)} against target ${fmtPlan(m.unit, plan.targets[m.id]?.[k])}`)}
        onWhy={(k) => onWhy(m.id, k)} />
    </Tile>
  );
}

/** Actual (a bar per month from 0 plus the solid line, closed months) against target (dashed) for the last six months. A dot and its bar carry the
 * month's status; a red dot (keyboard) or bar (pointer) opens the breakdown. The month in progress, when given, is a dashed outline bar and a hollow
 * grey point joined by a dotted segment: never judged. `bars={false}` keeps the old line-only chart and min-to-max scale (Cash and runway, unchanged by BHR-08). */
function Spark({label, months, cur, lead = cur - 1, getA, getT, st, tip, onWhy, minActs = 1, bars = true, whole = false}: {/** A count (leads): whole-number gridlines. */ whole?: boolean; label: string; months: readonly string[]; cur: number; lead?: number; getA: (i: number) => number | null; getT: (i: number) => number | null; st: (i: number) => Status; tip: (i: number) => string; onWhy?: (i: number) => void; minActs?: number; bars?: boolean}) {
  const a = Math.max(0, cur - 5), b = Math.min(months.length - 1, cur + 1);
  const idx = Array.from({length: b - a + 1}, (_, k) => a + k);
  const all = idx.filter((i) => getA(i) !== null);
  const acts = all.filter((i) => i !== cur); // closed months: dots (+ the solid line when there are no bars)
  const now = all.includes(cur) ? cur : null; // the month in progress: hollow, dotted
  const tgs = idx.filter((i) => getT(i) !== null);
  const vals = [...tgs.map((i) => getT(i) as number), ...all.map((i) => getA(i) as number)];
  const H = bars ? 84 : 65;
  if (b === a || vals.length === 0 || all.length < minActs) return <div className={bars ? 'h-[84px]' : 'h-[65px]'} data-testid="spark-empty" aria-hidden />;
  const W = 340, L = bars ? 36 : 8, R = 8, T = 6, B = 16;
  let mn = Math.min(...vals), mx = Math.max(...vals);
  // Bars start at 0 so their length is honest, on round gridlines with peso labels (MR feedback 2026-12-14: "100k, 200k" on the GMV charts).
  const axis = bars ? axisTicks(Math.min(0, mn), Math.max(0, mx) || 1, 3, whole) : null;
  if (axis) { mn = axis.lo; mx = axis.hi; } else {
    if (mx === mn) { mx += 1; mn -= 1; }
    const pad = (mx - mn) * 0.14; mx += pad; mn -= pad;
  }
  const X0 = axis ? L + 14 : L; // the first bar and month label clear the tick labels
  const x = (i: number) => X0 + ((i - a) / (b - a)) * (W - X0 - R);
  const y = (v: number) => T + (1 - (v - mn) / (mx - mn)) * (H - T - B);
  const line = (ids: number[], f: (i: number) => number | null) => ids.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(f(i) as number).toFixed(1)}`).join(' ');
  const dot = (s: Status) => (s === 'ok' ? 'var(--status-good)' : s === 'bad' ? 'var(--status-crit)' : 'var(--muted)');
  const bw = Math.min(22, ((W - X0 - R) / (b - a)) * 0.4), y0 = y(0);
  const prev = now !== null ? acts.filter((i) => i < now).at(-1) : undefined;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: actual against target by month`} className={cn('mt-0.5 block w-full overflow-visible', bars ? 'h-[84px]' : 'h-[65px]')} data-testid="spark">
      {axis && axis.ticks.map((v) => <g key={v} data-testid="spark-tick"><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth="1" opacity={v === 0 ? 1 : 0.6} /><text x={L - 5} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill="var(--muted-foreground)" className="tabular-nums">{fmtAxisTick(v, axis.ticks[1] - axis.ticks[0])}</text></g>)}
      {bars && all.map((i) => {
        const v = getA(i) as number, top = Math.min(y(v), y0), h = Math.abs(y0 - y(v)), s = st(i);
        if (i === now) return <rect key={i} x={x(i) - bw / 2} y={top} width={bw} height={h} rx="3" fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="3 2" data-testid="spark-bar-now" aria-hidden />;
        const red = s === 'bad' && onWhy;
        return <rect key={i} x={x(i) - bw / 2} y={top} width={bw} height={h} rx="3" fill={s === 'ok' ? 'var(--status-good)' : s === 'bad' ? 'var(--status-crit)' : 'var(--muted-foreground)'} opacity={s === 'ok' || s === 'bad' ? 0.28 : 0.16} className={red ? 'cursor-pointer' : undefined} onClick={red ? () => onWhy(i) : undefined} aria-hidden />;
      })}
      {tgs.length > 1 && <path d={line(tgs, getT)} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.8" />}
      {!bars && acts.length > 1 && <path d={line(acts, getA)} fill="none" stroke="var(--foreground)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
      {!bars && now !== null && prev !== undefined && <path d={line([prev, now], getA)} fill="none" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="2 3" />}
      {acts.map((i) => {
        const s = st(i), cx = x(i), cy = y(getA(i) as number);
        const solid = s === 'ok' || s === 'bad';
        return s === 'bad' && onWhy ? (
          <g key={i} role="button" tabIndex={0} aria-label={`${tip(i)}. Missed. See why`} className="cursor-pointer outline-none [&:focus-visible_circle:nth-child(2)]:stroke-[var(--foreground)]" onClick={() => onWhy(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWhy(i); } }}>
            <circle cx={cx} cy={cy} r="13" fill="transparent" /><circle cx={cx} cy={cy} r="4.5" fill={dot(s)} stroke="var(--card)" strokeWidth="2" /><title>{tip(i)}</title>
          </g>
        ) : <circle key={i} cx={cx} cy={cy} r="4.5" fill={dot(s)} stroke={solid ? 'var(--card)' : 'var(--muted-foreground)'} strokeWidth="2"><title>{tip(i)}</title></circle>;
      })}
      {now !== null && <circle cx={x(now)} cy={y(getA(now) as number)} r="4.5" fill="var(--card)" stroke="var(--muted-foreground)" strokeWidth="2" data-testid="spark-now"><title>{tip(now)}</title></circle>}
      {idx.map((i) => <text key={i} x={x(i)} y={H - 3} textAnchor="middle" fontSize="10" fontWeight={i === lead ? 600 : 500} fill={i === lead ? 'var(--foreground)' : 'var(--muted-foreground)'}>{shortMonth(months[i])}{i === cur ? ' ◔' : ''}</text>)}
      {tgs.length > 0 && getT(b) !== null && <text x={W - R} y={y(getT(b) as number) - 5} textAnchor="end" fontSize="10" fontWeight="500" fill="var(--muted-foreground)">target</text>}
    </svg>
  );
}

const GMV_CHANNELS = ['gmv_events', 'gmv_website', 'gmv_marketplace'] as const;

/** Why a month missed: Total GMV breaks into its channels (actual against each channel's plan); a channel shows itself. Gaps are named, never zeroed. */
function Drilldown({id, i, plan, actuals, onClose}: {id: string; i: number; plan: PlanData; actuals: Actuals; onClose: () => void}) {
  const rows = (id === 'gmv_total' ? GMV_CHANNELS : [id]).map((mid) => {
    const def = METRICS.find((x) => x.id === mid) as MetricDef;
    const c = cellOf(actuals, mid, i);
    const t = plan.targets[mid]?.[i] ?? null;
    return {def, c, t, gap: c.value !== null && t !== null ? c.value - t : null};
  });
  const mx = Math.max(1, ...rows.map((r) => Math.abs(r.gap ?? 0)));
  const head = METRICS.find((x) => x.id === id) as MetricDef;
  return (
    <section className="mt-4 rounded-lg border border-border border-t-2 border-t-[var(--status-crit)] bg-card p-4" data-testid="drilldown" aria-label="Why the month missed">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif text-xl leading-tight">{head.label} missed plan in {monthLabel(plan.months[i])}</h2>
        <button type="button" onClick={onClose} className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-sm">Close</button>
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground">Actual against target, {id === 'gmv_total' ? 'by channel' : 'for this metric'}. Bars grow right when ahead of target, left when behind.</p>
      {rows.map((r) => (
        <div key={r.def.id} className="mt-2.5 grid grid-cols-[96px_minmax(0,1fr)_112px] items-center gap-2.5 text-[13px] max-sm:grid-cols-[76px_minmax(0,1fr)_92px]">
          <span>{r.def.label.replace(' GMV', '')}</span>
          <span className="relative h-[18px] rounded bg-muted after:absolute after:inset-y-[-3px] after:left-1/2 after:w-px after:bg-muted-foreground/60">
            {r.gap !== null && <i className="absolute inset-y-0 rounded-[3px]" style={{[r.gap < 0 ? 'right' : 'left']: '50%', width: `${(Math.abs(r.gap) / mx) * 50}%`, background: r.gap < 0 ? 'var(--status-crit)' : 'var(--status-good)'}} />}
          </span>
          <span className="text-right tabular-nums">{r.c.value === null ? <span className="text-muted-foreground">waiting</span> : `${fmtPlan(r.def.unit, r.c.value)}${r.c.state === 'partial' ? ' (partial)' : ''}`}<span className="block text-xs text-muted-foreground">target {fmtPlan(r.def.unit, r.t)}</span></span>
          {r.c.note && r.c.state === 'ok' && <p className="col-span-full text-xs text-muted-foreground" data-testid="cell-note">{r.c.note}</p>}
        </div>
      ))}
    </section>
  );
}

function RunwayCard({plan, nowKey, actuals, opening}: {plan: PlanData; nowKey: string; actuals: Actuals; opening: number | null}) {
  const cash = plan.months.map((_, i) => cellOf(actuals, 'cash', i).value);
  const cur = currentIndex(plan.months, nowKey), i = leadIndex(plan.months, nowKey);
  const r = runwayMonths(cash, opening, i);
  const series = (k: number) => { if (monthPhase(plan.months[k], nowKey) !== 'past') return null; const v = runwayMonths(cash, opening, k); return typeof v === 'number' ? v : null; };
  const text = (k: number) => { const v = runwayMonths(cash, opening, k); return v === null ? 'waiting' : v === 'not-burning' ? 'not burning' : `${v.toFixed(1)} months`; };
  return (
    <Tile label="Rough runway" status="derived" tip={PLAN_HELP.runway} chip={r === null ? 'waiting' : r === 'not-burning' ? 'cash rising' : 'info only'} value={r === null ? '—' : r === 'not-burning' ? 'Not burning' : `${r.toFixed(1)} mo`} sub={shortMonth(plan.months[i])} months={lastPastMonths(plan.months, nowKey).map((k) => { const v = runwayMonths(cash, opening, k); return {month: plan.months[k], value: v === null ? '—' : v === 'not-burning' ? 'Not burning' : `${v.toFixed(1)} mo`, chip: v === null ? 'waiting' : 'info only', status: (v === null ? 'waiting' : 'derived') as Status}; })}>
      <Spark label="Rough runway" months={plan.months} cur={cur} getT={() => null} getA={series} st={() => 'derived'} tip={(k) => `${monthLabel(plan.months[k])} runway: ${text(k)}`} minActs={2} bars={false} />
    </Tile>
  );
}

const DEF_BY_ID = Object.fromEntries(METRICS.map((m) => [m.id, m])) as Record<string, MetricDef>;
/** Cash plan (dashed, from the workbook) against cash actual (solid, only months whose cash is calculated). Money in thousands of pesos. */
function CashChart({plan, nowKey, actuals}: {plan: PlanData; nowKey: string; actuals: Actuals}) {
  const n = plan.months.length;
  const tgt = plan.targets.cash ?? [];
  const act = plan.months.map((_, i) => cellOf(actuals, 'cash', i).value);
  const vals = [...tgt, ...act].filter((v): v is number => v !== null);
  if (n < 2 || vals.length === 0) return null;
  const W = 420, H = 240, L = 44, R = 10, T = 14, B = 30; // drawn at a third of the row's width, so text stays readable (BHR-16: 3 charts in a row)
  const {lo, hi, ticks} = axisTicks(Math.min(...vals), Math.max(...vals));
  const step = ticks[1] - ticks[0];
  const x = (i: number) => L + (i * (W - L - R)) / (n - 1);
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const path = (ids: number[], f: (i: number) => number | null) => ids.map((i, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(f(i) as number).toFixed(1)}`).join(' ');
  const planIds = plan.months.map((_, i) => i).filter((i) => tgt[i] !== null && tgt[i] !== undefined);
  const actIds = plan.months.map((_, i) => i).filter((i) => act[i] !== null);
  const cur = currentIndex(plan.months, nowKey);
  const def = DEF_BY_ID.cash, last = Math.max(0, cur - 1);
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-4" data-testid="cash-chart">
      <h3 className="font-serif text-base leading-tight">Cash: target vs actual{actIds.length === 0 && <InfoTip text={PLAN_HELP.cashChart} label="About the cash chart" className="ml-1" />}</h3>
      <div className="mb-1.5 mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><svg aria-hidden viewBox="0 0 22 8" className="h-2 w-[22px]"><line x1="0" x2="22" y1="4" y2="4" stroke="var(--foreground)" strokeWidth="2.5" /></svg>Actual</span>
        <span className="inline-flex items-center gap-1.5"><svg aria-hidden viewBox="0 0 22 8" className="h-2 w-[22px]"><line x1="0" x2="22" y1="4" y2="4" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="5 4" /></svg>Target from workbook</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cash at month end, target against actual, by month" className="block h-auto w-full" fontSize="11" fill="var(--muted-foreground)">
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" /><text x={L - 6} y={y(v) + 4} textAnchor="end">{fmtAxisTick(v, step)}</text></g>)}
        {sparseLabels(plan.months, last).map((t, i) => t && <text key={plan.months[i]} x={x(i)} y={H - 10} textAnchor="middle" fontWeight={i === last ? 600 : 400} fill={i === last ? 'var(--foreground)' : undefined}>{t}</text>)}
        <rect x={x(last) - 7} y={T} width={14} height={H - T - B} fill="var(--accent)" />
        {planIds.length > 1 && <path d={path(planIds, (i) => tgt[i])} fill="none" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="6 5" />}
        {actIds.length > 1 && <path d={path(actIds, (i) => act[i])} fill="none" stroke="var(--foreground)" strokeWidth="2.5" strokeLinejoin="round" />}
        {actIds.map((i) => {
          const st = metricStatus({direction: def.direction, actual: act[i], partial: false, target: tgt[i] ?? null, phase: monthPhase(plan.months[i], nowKey), hasSource: true});
          const fill = st === 'ok' ? 'var(--status-good)' : st === 'bad' ? 'var(--status-crit)' : 'var(--muted-foreground)';
          return <circle key={i} cx={x(i)} cy={y(act[i] as number)} r="6" fill={fill} stroke="var(--card)" strokeWidth="2"><title>{`${monthLabel(plan.months[i])}: actual ${fmtPlan('php', act[i])} against target ${fmtPlan('php', tgt[i])}`}</title></circle>;
        })}
      </svg>
    </div>
  );
}

/** A bar per plan month on round gridlines, one month highlighted. Shared by Target stock orders and Offline leads captured. */
export function MonthBarsChart({heading, tip, tipLabel, label, months, series, hl, fmt, whole = false, flat = false, valueLabel, parts, toolbar, testid}: {/** BHR-17: every month drawn alike (the past-month look); the current month is only marked "◔" on its label. */ flat?: boolean;/** Shown under the heading (the leads toggle, whose colour dots are the legend). */ toolbar?: React.ReactNode;/** A value printed above each bar (owner 2026-12-15: hovering is not enough). */ valueLabel?: (v: number) => string; /** Stacked bars, bottom first; series is their total. */ parts?: readonly {name: string; color: string; values: readonly number[]}[]; heading: React.ReactNode; tip?: string; tipLabel?: string; label: string; months: readonly string[]; series: readonly (number | null | undefined)[]; hl: number; fmt: (mo: string, v: number, k: number) => string; whole?: boolean; testid: string}) {
  const vals = series.filter((v): v is number => v !== null && v !== undefined);
  const n = months.length;
  const W = 420, H = 240, L = 44, R = 10, T = 14, B = 30; // a third of the row's width, like the Cash chart
  const labels = sparseLabels(months, hl);
  const hi = (k: number) => k === hl && !flat;
  const {hi: mx, ticks: yTicks} = axisTicks(0, Math.max(...vals, 1), 3, whole), bw = (W - L - R) / n;
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-4" data-testid={testid}>
      <h3 className="mb-1.5 font-serif text-base leading-tight">{heading}{tip && <InfoTip text={tip} label={tipLabel ?? 'About this chart'} className="ml-1" />}</h3>
      {toolbar && <div className="mb-1">{toolbar}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full" fontSize="11" fill="var(--muted-foreground)">
        {yTicks.map((v) => { const yy = T + (1 - v / mx) * (H - T - B); return <g key={v}><line x1={L} x2={W - R} y1={yy} y2={yy} stroke="var(--border)" /><text x={L - 6} y={yy + 4} textAnchor="end">{fmtAxisTick(v, yTicks[1] - yTicks[0])}</text></g>; })}
        {months.map((mo, k) => {
          const v = series[k];
          const h = v === null || v === undefined ? 0 : (v / mx) * (H - T - B), bx = L + k * bw + 2;
          return (
            <g key={mo}>
              {v !== null && v !== undefined && !parts && <rect x={bx} y={H - B - h} width={bw - 4} height={Math.max(h, 0)} rx="2" fill={hi(k) ? 'var(--primary)' : 'var(--muted-foreground)'} opacity={hi(k) ? 1 : 0.55}><title>{fmt(mo, v, k)}</title></rect>}
              {v !== null && v !== undefined && parts && <g opacity={hi(k) ? 1 : 0.6}><title>{fmt(mo, v, k)}</title>{parts.reduce<{y: number; els: React.ReactNode[]}>((acc, p) => {
                const ph = (p.values[k] / mx) * (H - T - B);
                if (ph > 0) acc.els.push(<rect key={p.name} x={bx} y={acc.y - ph} width={bw - 4} height={ph} fill={p.color} data-testid="bar-part" />);
                return {y: acc.y - ph, els: acc.els};
              }, {y: H - B, els: []}).els}</g>}
              {valueLabel && v !== null && v !== undefined && <text x={bx + (bw - 4) / 2} y={H - B - Math.max(h, 0) - 5} textAnchor="middle" fontSize="10" className="tabular-nums" fontWeight={hi(k) ? 600 : 500} fill="var(--foreground)">{valueLabel(v)}</text>}
              {labels[k] && <text x={bx + (bw - 4) / 2} y={H - 10} textAnchor="middle" fontWeight={hi(k) ? 600 : 400} fill={hi(k) ? 'var(--foreground)' : undefined}>{labels[k]}{flat && k === hl ? ' ◔' : ''}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** The plan's inventory purchases by month: the stock orders needed to hold the coverage target. Plan only, there is no actual for it. */
function StockChart({plan, nowKey}: {plan: PlanData; nowKey: string}) {
  const series = stockOrderSeries(plan);
  if (!series.some((v) => v !== null)) return null;
  const cov = settingValue(plan.targets.coverage, plan.months, nowKey); // a setting: the current month's value (BHR-10 Slice D)
  return <MonthBarsChart heading="Target stock orders" tip={PLAN_HELP.stockChart(cov)} tipLabel="About target stock orders" label="Planned inventory purchases by month" testid="stock-chart"
    months={plan.months} series={series} hl={Math.max(0, currentIndex(plan.months, nowKey) - 1)} fmt={(mo, v) => `${monthLabel(mo)}: ${fmtPlan('php', v)} planned`} />;
}

type LeadView = 'all' | 'booth' | 'pawsport';
const LEAD_COLOR = {booth: 'var(--lead-booth)', pawsport: 'var(--lead-pawsport)'} as const;
/** Lead count per month (MR 2026-12-14; owner 2026-12-17: "Lead count", booth and PawSport, not offline only: PawSport is mostly online).
 * All = booth (red) and PawSport (blue) stacked, each person once; Booth / PawSport = that source alone. Up to this month (highlighted, so far).
 * Info only, no target. Null (nothing could be read) shows the frame with a waiting note, never zeros. */
export function LeadsChart({plan, nowKey, leads}: {plan: PlanData; nowKey: string; leads: LeadSplit | null}) {
  const [view, setView] = useState<LeadView>('all');
  const cur = currentIndex(plan.months, nowKey);
  const past = plan.months.map((m) => monthPhase(m, nowKey) !== 'future');
  const {booth, pawsport, series, total} = leads ? leadsShown(leads, view, past) : {booth: null, pawsport: null, series: [], total: 0};
  const n = (v: number) => v.toLocaleString('en-PH');
  const head = <>Lead count{leads && <span className="ml-2 font-sans text-xs font-normal tabular-nums text-muted-foreground">{n(total)} total</span>}<InfoTip text={PLAN_HELP.offlineLeads + (leads && !leads.pawsport ? ' PawSport could not be read, so only booth leads show.' : '')} label="About lead count" className="ml-1" /></>;
  if (leads === null) return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-4" data-testid="leads-chart">
      <h3 className="mb-1.5 font-serif text-base leading-tight">{head}</h3>
      <p className="text-sm text-muted-foreground">Waiting: no leads to count yet.</p>
    </div>
  );
  const shown = {booth, pawsport};
  const parts = (['booth', 'pawsport'] as const).flatMap((src) => (shown[src] ? [{name: src === 'booth' ? 'Booth' : 'PawSport', color: LEAD_COLOR[src], values: shown[src]}] : []));
  const options = [{value: 'all' as const, label: 'All'}, {value: 'booth' as const, label: 'Booth', dot: LEAD_COLOR.booth}, ...(leads.pawsport ? [{value: 'pawsport' as const, label: 'PawSport', dot: LEAD_COLOR.pawsport}] : [])];
  return <MonthBarsChart heading={head} label={`Lead count by month, booth and PawSport, ${n(total)} in all`} testid="leads-chart" whole flat valueLabel={n} parts={parts}
    toolbar={<SegmentedControl ariaLabel="Which leads" options={options} value={view} onChange={setView} />}
    months={plan.months} series={series} hl={cur}
    fmt={(mo, v, k) => `${monthLabel(mo)}${k === cur ? ' so far' : ''}: ${n(v)} ${v === 1 ? 'person' : 'people'}${parts.length > 1 ? parts.map((p) => `\n${p.name} ${n(p.values[k])}`).join('') : ''}`} />;
}

function Grid({plan, nowKey, actuals, edit, reveal, onWhy, inputsOpen, setInputsOpen}: {plan: PlanData; nowKey: string; actuals: Actuals; edit: Edit; reveal: {month: string; n: number} | null; onWhy: (id: string, i: number) => void; inputsOpen: boolean; setInputsOpen: (open: boolean) => void}) {
  const total = plan.months.length;
  const cur = currentIndex(plan.months, nowKey);
  const [start, setStart] = useState(() => windowStart(total, WINDOW, cur));
  const [touchX, setTouchX] = useState<number | null>(null);
  // "Fill in now" / "Monthly close": bring that month into the 3-month phone window.
  useEffect(() => {
    if (!reveal) return;
    const i = plan.months.indexOf(reveal.month);
    if (i >= 0) setStart((s) => (i >= s && i < s + WINDOW ? s : windowStart(total, WINDOW, i)));
  }, [reveal, plan.months, total]);
  const inWindow = (i: number) => i >= start && i < start + WINDOW;
  const col = (i: number) => (inWindow(i) ? '' : 'max-md:hidden');
  const last = Math.min(start + WINDOW, total) - 1;
  const swipe = (x: number) => {
    if (touchX === null || Math.abs(x - touchX) < 40) return;
    setStart((s) => stepWindow(s, x < touchX ? 1 : -1, total, WINDOW));
  };
  const closed = plan.months.filter((m) => edit.closes[m]);
  return (
    <div>
      {closed.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground" data-testid="lock-note">
          <span className="inline-flex items-center gap-1.5"><Lock className="size-3.5" aria-hidden />{closed.map(shortMonth).join(', ')} closed and locked.</span>
          {edit.canEdit && <button type="button" onClick={() => edit.askUnlock(closed[closed.length - 1])} className="min-h-8 rounded-full border border-border bg-card px-3 text-[13px] font-medium transition-colors hover:border-primary max-md:min-h-11 max-md:px-4">Unlock to edit</button>}
        </div>
      )}
      <div className="sticky top-14 z-30 flex items-center justify-between gap-2 border-b border-border bg-card py-2 md:hidden">
        <button type="button" aria-label="Earlier months" disabled={start === 0} onClick={() => setStart((s) => stepWindow(s, -1, total, WINDOW))}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-background transition-transform active:scale-[0.97] disabled:opacity-35"><ChevronLeft className="size-4" /></button>
        <div className="text-center leading-tight"><div className="text-[15px] font-semibold tabular-nums">{monthLabel(plan.months[start])} to {monthLabel(plan.months[last])}</div><div className="text-xs text-muted-foreground">Swipe the table or tap the arrows</div></div>
        <button type="button" aria-label="Later months" disabled={start + WINDOW >= total} onClick={() => setStart((s) => stepWindow(s, 1, total, WINDOW))}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-background transition-transform active:scale-[0.97] disabled:opacity-35"><ChevronRight className="size-4" /></button>
      </div>
      <div className="relative max-h-[620px] overflow-auto max-md:max-h-none max-md:overflow-visible" onTouchStart={(e) => setTouchX(e.touches[0].clientX)} onTouchEnd={(e) => { swipe(e.changedTouches[0].clientX); setTouchX(null); }}>
        <table className="w-full border-separate border-spacing-0 text-[12.5px] tabular-nums md:w-max md:min-w-full" data-testid="plan-grid">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 min-w-[108px] border-b border-r-2 border-border bg-card px-2 py-2 text-left text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground max-md:top-[117px] md:min-w-[150px]">{SHEET_ROWS[0].label}</th>
              {plan.months.map((mo, i) => {
                const phase = monthPhase(mo, nowKey);
                return (
                  <th key={mo} className={cn('sticky top-0 z-20 border-b border-r border-border bg-card min-w-[76px] max-md:min-w-[80px] px-2 py-1.5 text-center text-[10.5px] uppercase leading-tight text-muted-foreground max-md:top-[117px]', phase === 'future' ? 'font-normal' : 'font-medium', col(i))}>
                    {monthLabel(mo)}{edit.closes[mo] && <Lock aria-label="Closed" className="ml-1 inline size-3 align-[-1px] text-muted-foreground" />}
                    {phase !== 'past' && <span className="block text-[10.5px] font-normal">{phase === 'current' ? 'MTD' : 'Target'}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <CloseRow plan={plan} col={col} edit={edit} actuals={actuals} />
            <SheetRows plan={plan} nowKey={nowKey} actuals={actuals} edit={edit} col={col} win={{start, toFirst: () => setStart(0)}} onWhy={onWhy} inputsOpen={inputsOpen} setInputsOpen={setInputsOpen} />
          </tbody>
        </table>
      </div>
    </div>
  );
}

const HEAD_BTN = 'inline-flex min-h-9 items-center justify-center rounded-full border border-border bg-card px-3.5 text-[13px] font-medium transition-[border-color,transform] duration-200 hover:border-primary active:scale-[0.97] motion-reduce:transition-none max-sm:min-h-11';
const dateFmt = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', timeZone: 'Asia/Manila'});
/** What blocks closing a month, or null: it must have ended, every earlier month must be closed (oldest first), and all three GMV channels must be complete. */
const earlierOf = (edit: Edit, months: readonly string[], mo: string) => earlierUnclosed(mo, months, edit.closes, edit.today);
// Close gating reads the SYNCED GMV (BHR-10: a typed-over channel never makes a month closeable; the close action snapshots the synced GMV too).
const blockerOf = (edit: Edit, actuals: Actuals, mo: string, i: number, months: readonly string[]) => { const g = edit.gmvSynced ?? actuals; return closeBlocker({month: mo, today: edit.today, tag: monthTag(mo), earlier: ((e) => (e ? monthTag(e) : null))(earlierOf(edit, months, mo)), gmv: {gmv_events: cellOf(g, 'gmv_events', i), gmv_website: cellOf(g, 'gmv_website', i), gmv_marketplace: cellOf(g, 'gmv_marketplace', i)}}); };

/** Per month: Close month (only after the month has ended, with all three GMV channels complete and every typed line filled; what blocks it stays visible under the button), or the lock with who closed it and Unlock. */
function CloseRow({plan, col, edit, actuals}: {plan: PlanData; col: (i: number) => string; edit: Edit; actuals: Actuals}) {
  return (
    <>
      <tr><td className={GROUP_ROW}>Close</td><td colSpan={plan.months.length} className="border-b border-border bg-muted" /></tr>
      <tr data-testid="close-row">
        <th scope="row" className={cn(LABEL_CELL, 'text-[12.5px] font-normal')}>Close month<InfoTip text={PLAN_HELP.closeMonth(REQUIRED_COUNT)} label="About closing a month" className="ml-0.5" /></th>
        {plan.months.map((mo, i) => <CloseCell key={mo} month={mo} filled={filledCount(edit.lines, i)} complete={monthComplete(edit.lines, i)} blocker={blockerOf(edit, actuals, mo, i, plan.months)} short={earlierOf(edit, plan.months, mo) && monthEnded(mo, edit.today) ? `Close ${monthTag(earlierOf(edit, plan.months, mo) as string)} first.` : undefined} className={cn('border-b border-r border-border px-2 py-1 text-center align-top', col(i))} edit={edit} />)}
      </tr>
    </>
  );
}

function CloseCell({month, filled, complete, blocker, short, className, edit}: {month: string; filled: number; complete: boolean; blocker: string | null; short?: string; className: string; edit: Edit}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const closed = edit.closes[month];
  const ended = monthEnded(month, edit.today);
  if (closed) {
    return (
      <td className={className}>
        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" title={`Closed by ${closed.by}`}><Lock className="size-3" aria-hidden />Closed {dateFmt.format(new Date(closed.at))}</span>
        {edit.canEdit && <button type="button" onClick={() => edit.askUnlock(month)} aria-label={`Unlock ${monthLabel(month)}`} className="mt-0.5 block w-full text-center text-[11px] text-primary underline underline-offset-2 max-md:min-h-9">Unlock</button>}
      </td>
    );
  }
  if (!ended || !edit.canEdit) return <td className={className}><span className="text-[11px] text-muted-foreground">{ended ? `${filled} of ${REQUIRED_COUNT}` : ''}</span></td>;
  return (
    <td className={className}>
      <button type="button" data-close-month={month} disabled={!complete || !!blocker || pending} aria-label={`Close month ${monthLabel(month)}`} title={blocker ?? (complete ? 'Lock this month' : `${filled} of ${REQUIRED_COUNT} lines entered`)}
        onClick={() => start(async () => { setErr(null); setErr(await edit.close(month)); })}
        className="min-h-7 rounded-full border border-border bg-card px-3 text-xs font-medium transition-[border-color,transform] duration-200 enabled:hover:border-primary enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none max-md:min-h-11 max-md:px-4">Close</button>
      {!complete && <span className="mt-0.5 block w-0 min-w-full text-[10.5px] text-[var(--bhr-warn)]">{filled} of {REQUIRED_COUNT}</span>}
      {blocker && <span data-testid="close-blocker" className="mx-auto mt-0.5 block w-0 min-w-full whitespace-normal text-[10.5px] leading-tight text-[var(--bhr-warn)]" title={blocker}>{short ?? blocker}</span>}
      {err && <span role="alert" className="mx-auto block w-0 min-w-full whitespace-normal text-[10.5px] leading-tight text-[var(--status-crit)]">{err}</span>}
    </td>
  );
}

export function HealthReportView({plan, nowKey, leads = null, gmv = EMPTY_ACTUALS, webNet = null, mpSplit = null, lines: savedLines = EMPTY_LINES, canEdit = false, linesNotice = null, closes = EMPTY_CLOSES, today = '', versions = [], syncedAt = null, canSync = false, log = null, targetChanges = []}: {/** Leads per plan month, booth and PawSport (BHR-16); null = not read (the chart waits). */ leads?: LeadSplit | null; log?: PlanLogEntry[] | null; /** BHR-10 Slice D: target and setting edits from the plan versions; null = unreadable (no History then). */ targetChanges?: PlanTargetChange[] | null; versions?: PlanVersionInfo[]; plan: PlanData; nowKey: string; gmv?: Actuals; /** BHR-12: Website net revenue by month (Σ order totalPrice); null = not read. */ webNet?: readonly ActualCell[] | null; /** v1.42.0: Marketplace GMV by Shopee / Lazada per month, for the CM panel; null = not read. */ mpSplit?: readonly (MarketplaceSplit | null)[] | null; lines?: LineSeries; canEdit?: boolean; linesNotice?: string | null; closes?: Record<string, ClosedMonth>; today?: string; syncedAt?: string | null; canSync?: boolean}) {
  const [gmvOpen, setGmvOpen] = useState(false);
  const [monthsOpen, setMonthsOpen] = useState<ChannelId | null>(null); // BHR-12: which channel's See all months table is open
  const [reveal, setReveal] = useState<{month: string; n: number} | null>(null);
  const [lines, setLines] = useState<LineSeries>(savedLines);
  useEffect(() => { setLines(savedLines); }, [savedLines]);
  // BHR-11 (owner): the INPUTS — DRIVERS block (rows 5 to 46) starts OPEN ("mas nakakalito" closed); its Hide toggle stays.
  const [inputsOpen, setInputsOpen] = useState(true);
  const router = useRouter();
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [unlockErr, setUnlockErr] = useState<string | null>(null);
  const [unlockPending, startUnlock] = useTransition();
  // Typed lines and the margins computed from them: recalculated here the moment a save succeeds, so the grid never waits on a refresh.
  // One step (resolveActuals): a closed month's GMV is its snapshot; the itemised rows' totals are their sums; the admin's P&L overrides (BHR-10)
  // replace their line's value and everything below follows; margins, cash, coverage, customers and CAC are derived, never typed.
  const resolved = useMemo(() => resolveActuals(plan, gmv, lines, closes), [gmv, lines, plan, closes]);
  const summed = resolved.lines;
  const actuals: Actuals = resolved.actuals;
  // BHR-12: each channel's net revenue (Marketplace = its effective GMV, override and snapshot included; Events = its GMV − Event costs (BHR-15); Website = Σ totalPrice, live)
  // and gross margin after that channel's typed COGS. Read-only beside the actuals: no card value or grid cell changes.
  const channelNet = useMemo(() => Object.fromEntries(GMV_CHANNELS.map((id) => {
    // BHR-15: Events net is after event costs (Events GMV − the month's Event costs line).
    const net = channelNetCells(id, actuals[id] ?? plan.months.map(() => GAP), webNet, summed.event_costs);
    return [id, {net, margin: channelMarginCells(net, summed[CHANNEL_COGS[id]]), netTip: id === 'gmv_marketplace' ? undefined : NET_HELP[id], netLabel: NET_LABEL[id]}];
  })) as Record<ChannelId, {net: ActualCell[]; margin: ActualCell[]; netTip?: string; netLabel: {label: string; waiting: string}}>, [actuals, summed, webNet, plan.months]);
  // BHR-13: each channel's GMV → CM1 → CM2 → CM3 per month (actual and target), from the worksheet's own lines (sheetActuals, as the grid), so the
  // cards, the See all months table and the CM panel add up to the worksheet's CM rows. The panel is read-only: viewers open it too.
  const cm = useMemo(() => cmMonths(plan, sheetActuals(plan, actuals, summed)), [plan, actuals, summed]);
  const [cmOpen, setCmOpen] = useState<{channel: ChannelId; i: number; from: HTMLElement | null} | null>(null);
  const openCm = useCallback((channel: ChannelId, i: number, from: HTMLElement) => setCmOpen({channel, i, from}), []);
  // The status line after a save (with Undo), and the History drawer (BHR-10).
  const [toast, setToast] = useState<{text: string; undo?: () => void; label?: string; ms?: number} | null>(null);
  const [drawer, setDrawer] = useState<{cell: CellRef | null; from: HTMLElement | null} | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const items = useMemo(() => (log && targetChanges ? markFollowsParts(mergeHistory(historyItems(log, closes), targetHistoryItems(targetChanges, closes, nowKey, plan.months)), lines, plan.months) : null), [log, targetChanges, closes, nowKey, plan.months, lines]);
  // The plan the page shows NOW (its version moves with every target save): what a later Undo or Revert expects.
  const planRef = useRef(plan);
  useEffect(() => { planRef.current = plan; }, [plan]);
  /** A target cell's value now (a setting: its current month's), what the drawer's Revert compares. */
  const targetNow = useCallback((cell: CellRef): number | null => {
    const id = targetOf(cell);
    if (!id) return null;
    return cell.month === SETTING_CELL ? settingValue(plan.targets[id], plan.months, nowKey) : (plan.targets[id]?.[plan.months.indexOf(cell.month)] ?? null);
  }, [plan, nowKey]);
  const queue = useMemo(() => closeQueue(plan.months, closes, today), [plan.months, closes, today]);
  const waiting = closeWaiting(plan.months, closes, today); // the oldest unclosed month: the header Close button starts here
  const fill = queue.find((m) => REQUIRED_COUNT - filledCount(lines, plan.months.indexOf(m)) > 0) ?? null; // the oldest one that still has lines to type: Fill in starts here
  const [ring, setRing] = useState<{month: string; metric: string} | null>(null);
  const clearRing = useCallback(() => setRing(null), []);
  // Fill in / Enter: bring the month into the phone window, put the ring and the tag on the cell, scroll it into view and focus it (Enter focuses at once, Fill in after the scroll).
  const goCell = useCallback((month: string, metric: string, smooth: boolean) => {
    setReveal((r) => ({month, n: (r?.n ?? 0) + 1}));
    if (blockOf(rowOfLine(metric) ?? 999) === 'inputs') setInputsOpen(true);
    setRing({month, metric});
    const go = (tries: number) => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`#all-months [data-month="${month}"][data-line="${metric}"]`); // an input, or the button of a consolidated line
      if (el && el.offsetParent !== null) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const start = () => { el.focus({preventScroll: smooth}); if (el.dataset.flow) el.click(); }; // a typed or synced cell opens its breakdown modal: the edit flow starts there
        if (smooth) { el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'center', inline: 'center'}); setTimeout(start, reduce ? 0 : 350); } else start();
      } else if (tries > 0) go(tries - 1);
      else document.getElementById('all-months')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
    go(6);
  }, []);
  /**
   * Every save of a line goes through here (the modal's actual parts, Undo, Revert): the same action, the same stale check, then the grid takes the
   * number at once. `from` 'modal' leaves the status line to the modal's save; an Undo or a Revert says what it did.
   */
  const saveLine = useCallback(async (month: string, metric: string, pesos: number | null, expected: number | null, from: 'modal' | 'undo' | 'revert', typed?: TypedMeta): Promise<string | null> => {
    const r = await savePlanLineAction({month, metric, amountPhp: pesos, expected, ...(typed ? {typed} : {})});
    if (!r.ok) { router.refresh(); return r.error; }
    const i = plan.months.indexOf(month);
    setLines((prev) => setLine(prev, metric, i, pesos)); // BHR-15: an event cost line rolls Event costs up here as the RPC did
    const tag = monthTag(month), name = lineName(metric) ?? 'Line';
    if (from !== 'modal') setToast({text: from === 'undo' ? `Undone: ${name} for ${tag} is ${fmtLogValue(metric, pesos) ?? 'empty'} again.` : `Reverted ${name} for ${tag} to ${fmtLogValue(metric, pesos) ?? 'empty'}.`});
    return null;
  }, [plan.months, router]);
  /** BHR-11: input target changes saved as ONE new plan version (the server works every formula target out again), expecting the version the page shows. */
  const saveTargets = useCallback(async (changes: TargetChange[], reason: string, typed?: TypedMeta): Promise<TargetsSaved> => {
    const expectedVersion = planRef.current.versionId ?? null;
    if (expectedVersion === null) return 'There is no plan version stored yet.';
    const r = await editTargetsAction({changes, reason, expectedVersion, ...(typed ? {typed} : {})});
    if (!r.ok) { router.refresh(); return r.error; }
    return 'unchanged' in r ? NOTHING_MOVED : null; // nothing moved: no version was written
  }, [router]);
  /** A target change's input cell value now (a setting: the current month's), what a Revert checks. */
  const changeNow = useCallback((c: TargetChange): number | null => (isSettingTarget(c.metric) ? settingValue(plan.targets[c.metric], plan.months, nowKey) : (plan.targets[c.metric]?.[plan.months.indexOf(c.month)] ?? null)), [plan, nowKey]);
  /** Revert one History entry: the old value(s) back through the same save. A target entry sends EVERY input it changed (a new version). */
  const revertItem = useCallback(async (item: HistoryItem) => {
    if (!item.cell) return;
    if (targetOf(item.cell)) {
      const p = targetRevertPayload(item, changeNow, planRef.current.versionId ?? null, nowKey);
      if (!p) return;
      setBusyKey(item.key);
      const err = await saveTargets(p.changes, p.reason);
      setBusyKey(null);
      setToast({text: err === NOTHING_MOVED ? NOTHING_CHANGED : err ?? `Reverted: ${item.what} is ${item.oldText ?? 'empty'} again.`});
      return;
    }
    const p = revertPayload(item, lines[item.cell.metric]?.[plan.months.indexOf(item.cell.month)] ?? null);
    if (!p) return;
    setBusyKey(item.key);
    const err = await saveLine(p.month, p.metric, p.pesos, p.expected, 'revert');
    setBusyKey(null);
    if (err) setToast({text: err});
  }, [lines, plan.months, saveLine, saveTargets, changeNow, nowKey]);
  /** Scroll to a grid cell (the td) and mark it for about two seconds, opening the INPUTS block and the phone window first. `focus`: also focus its button. */
  const lightUp = useCallback((month: string, row: number | null, selector: string, ms = 2000, focus = false) => {
    setReveal((r) => ({month, n: (r?.n ?? 0) + 1}));
    if (row !== null && blockOf(row) === 'inputs') setInputsOpen(true);
    const go = (tries: number) => requestAnimationFrame(() => {
      const td = document.querySelector<HTMLElement>(`#all-months td${selector}`);
      if (td && td.offsetParent !== null) {
        td.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center', inline: 'center'});
        td.classList.add('bhr-flash');
        if (focus) td.querySelector<HTMLElement>('button')?.focus({preventScroll: true});
        setTimeout(() => td.classList.remove('bhr-flash'), ms);
      } else if (tries > 0) go(tries - 1);
    });
    go(6);
  }, []);
  /** History's "Show in grid": the entry's cell. */
  const showCell = useCallback((cell: CellRef) => {
    const t = targetOf(cell);
    lightUp(cell.month === SETTING_CELL ? plan.months[0] : cell.month, (t ? targetRow(t)?.row : rowOfLine(cell.metric)) ?? null, `[data-cell="${cell.metric}|${cell.month}"]`);
  }, [lightUp, plan.months]);

  // BHR-11: the breakdown modal. One at a time; its state lives here so "show in grid" can park it and "Back to edit" bring it back.
  const inputs = useMemo<ModelInputs>(() => ({plan: {months: plan.months, targets: plan.targets, pins: plan.pins}, gmv, raw: lines, closes}), [plan.months, plan.targets, plan.pins, gmv, lines, closes]);
  // `id` tells one opening from the next, so a save that answers late closes only the modal that started it.
  const [modal, setModal] = useState<{id: number; state: ModalState; from: HTMLElement | null; key: string} | null>(null);
  const modalSeq = useRef(0);
  const setModalState = useCallback((f: ModalState | ((s: ModalState) => ModalState)) => setModal((m) => (m ? {...m, state: typeof f === 'function' ? f(m.state) : f} : m)), []);
  /** Focus back on a cell's button: the one that opened the modal, or (after a re-render) the one now carrying that cell. */
  const focusCell = (from: HTMLElement | null, key: string) => {
    const el = from?.isConnected ? from : document.querySelector<HTMLElement>(`#all-months td[data-mcell="${key}"] button`);
    el?.focus({preventScroll: true});
  };
  const openCell = useCallback((cell: Cell, from: HTMLElement) => { setRing(null); setModal({id: ++modalSeq.current, state: freshState(cell), from, key: cellKey(cell)}); }, []);
  /** Nothing closes the modal while its save is in flight (Cancel and ✕ are disabled then; Escape and the scrim check too). */
  const closeModal = (refocus: boolean) => { const m = modal; if (m && !closeAllowed(m.state)) return; setModal(null); if (refocus && m) requestAnimationFrame(() => focusCell(m.from, m.key)); };
  /** Light up every cell a save changed (the parts and the lines that moved) for a moment. */
  const flash = (cells: readonly Cell[]) => requestAnimationFrame(() => {
    const els = cells.map((c) => document.querySelector<HTMLElement>(`#all-months td[data-mcell="${cellKey(c)}"]`)).filter((x): x is HTMLElement => !!x);
    for (const el of els) el.classList.add('bhr-flash');
    setTimeout(() => els.forEach((el) => el.classList.remove('bhr-flash')), 1600);
  });
  /** Writes a draft through src/plan-write.ts (targets as one version, then the actual lines; what saved is told if a later write fails). */
  const writeDraft = (draft: DraftEntry[], why: string, typed: TypedMeta | null) => writeParts({...savePayload(draft, inputs, nowKey), reason: why, typed}, {
    saveTargets: (changes, reason, t) => saveTargets(changes, reason, t),
    saveLine: (a, t) => saveLine(a.month, a.metric, a.amountPhp, a.expected, 'modal', t),
  });
  const saveModal = async (req: SaveRequest): Promise<string | null> => {
    const savingId = modal?.id, from = modal?.from ?? null;
    const nowIdx = nowIndex(plan.months, nowKey), focusName = breakdownCellName(req.focus, plan.months);
    const tag = req.focus.month === null ? null : monthTag(plan.months[req.focus.month]);
    const w = await writeDraft(req.draft, targetReason('edit', lineLabel(req.focus.line), tag), req.typed);
    if (w.err && !w.savedTargets && !w.savedActuals.length) return w.err;
    const close = () => { setModal((m) => closeIfSaved(m, savingId)); if (modalSeq.current === savingId) requestAnimationFrame(() => focusCell(from, cellKey(req.focus))); };
    if (nothingChanged(w)) { close(); setToast({text: NOTHING_CHANGED}); return null; } // the same values: no new version, nothing to undo
    const partial = !!w.err;
    // What did save: all of it, or (a failed second write) the version and the lines before the failure.
    // (Target parts that moved nothing wrote no version: they are left out of the toast and the flash.)
    const savedCells = partial || w.unchangedTargets ? req.draft.filter((d) => (d.cell.side === 'target' ? w.savedTargets : w.savedActuals.some((a) => a.metric === actualKey(d.cell.line) && a.month === plan.months[d.cell.month ?? 0]))) : req.draft;
    if (!partial) close();
    flash([...savedCells.map((d) => d.cell), ...(partial ? [] : req.changes.map((c) => c.cell))]);
    const planSaved = w.savedTargets;
    const what = partial ? `Saved: ${draftText(savedCells, req.base, req.next, plan.months, nowIdx)}.${planSaved ? ' Saved as a new plan version.' : ''}`
      : `${req.typed ? `${focusName} → ${fmtValue(req.focus.line, req.typed.value, req.focus.month ?? nowIdx)} · Coop changed ` : ''}${draftText(savedCells, req.base, req.next, plan.months, nowIdx)}.${planSaved ? ' Saved as a new plan version.' : ''}`;
    // Undo: the saved parts back (targets from the model before the save, actual lines expecting what was just written), as a new save.
    const back = undoDraft(savedCells.filter((d) => d.cell.side === 'target'), req.base, inputs, nowIdx);
    setToast({text: what, undo: () => { void (async () => {
      const t = savePayload(back, inputs, nowKey).targets;
      const r = t.length ? await saveTargets(t, targetReason('revert', lineLabel(req.focus.line), tag)) : null;
      let e: string | null = r === NOTHING_MOVED ? null : r;
      for (const a of w.savedActuals) { if (e) break; const u = undoPayload({month: a.month, metric: a.metric, pesos: a.amountPhp, expected: a.expected}); e = await saveLine(u.month, u.metric, u.pesos, u.expected, 'modal'); }
      // BHR-15: undoing a split puts back the Event costs total the month was typed as before (the 4 lines are empty again, so the RPC takes it).
      for (const t of splitUndo(inputs.raw ?? {}, w.savedActuals, plan.months)) { if (e) break; e = await saveLine(t.month, 'event_costs', t.amount, null, 'modal'); }
      setToast({text: e ?? (partial ? 'Undone: the saved part is back as it was.' : `Undone: ${focusName} is back to ${fmtValue(req.focus.line, valueAt(req.base, req.focus, nowIdx), req.focus.month ?? nowIdx)}.`)});
      if (!e) flash(savedCells.map((d) => d.cell));
    })(); }});
    if (partial) return w.err;
    // Fill in: a typed line saved from its own modal moves on to the next empty line of the month, as Enter did.
    const self = req.draft.length === 1 && sameCell(req.draft[0].cell, req.focus) && req.focus.side === 'actual' && req.focus.line !== 'opening_cash' ? TYPED_ROW[req.focus.line] : undefined;
    if (self && req.focus.month !== null) edit.next(plan.months[req.focus.month], self, true);
    return null;
  };
  /** "show in grid": park the modal, light the part's cell up, and offer "Back to edit". */
  const locate = (p: Cell) => {
    const m = modal;
    if (!m || !closeAllowed(m.state)) return;
    setModal(null);
    lightUp(p.month === null ? plan.months[0] : plan.months[p.month], p.line === 'opening_cash' ? 90 : p.line, `[data-mcell="${cellKey(p)}"]`, 4000);
    setToast({text: `${partName(p, plan.months)} is highlighted in the grid.`, label: 'Back to edit', ms: 12000, undo: () => setModal(m)});
  };
  /** A model cell's History cell (input targets, typed and synced lines, opening cash); null for a computed cell. */
  const historyCell = useCallback((c: Cell): CellRef | null => {
    if (c.line === 'opening_cash') return {month: plan.months[0], metric: 'opening_cash'};
    if (c.side === 'actual') { const k = TYPED_ROW[c.line] ?? OVERRIDE_ROW[c.line]; return k && c.month !== null ? {month: plan.months[c.month], metric: k} : null; }
    const id = targetId(sheetRow(c.line)!);
    if (c.month === null) return isSettingTarget(id) ? targetCell(id, plan.months[0]) : null;
    return INPUT_TARGET_IDS.includes(id) || (c.month === 0 && (id === 'gmv_marketplace' || id === 'gmv_website')) ? targetCell(id, plan.months[c.month]) : null;
  }, [plan.months]);
  const modalHistory = items ? {
    of: (c: Cell) => { const r = historyCell(c); return r ? forCell(items, r) : []; }, cellRef: historyCell,
    revert: (item: HistoryItem) => { if (modal && !closeAllowed(modal.state)) return; setModal(null); void revertItem(item); },
    open: (cell: CellRef) => { const m = modal; if (m && !closeAllowed(m.state)) return; setModal(null); setDrawer({cell, from: m?.from ?? null}); },
  } : null;
  const edit = useMemo<Edit>(() => canEdit ? {
    canEdit: true, lines: summed, closes, today, ring, clearRing, overrides: lines, sources: resolved.source, gmvSynced: resolved.synced, openCell,
    next: (month, metric, treatFilled) => {
      const nx = nextEmptyLine(lines, plan.months.indexOf(month), metric, treatFilled ? metric : undefined);
      if (!nx) return false;
      goCell(month, nx, false);
      return true;
    },
    close: async (month) => { const r = await closeMonthAction({month}); if (!r.ok) router.refresh(); return r.ok ? null : r.error; },
    askUnlock: (month) => { setUnlocking(month); setReason(''); setUnlockErr(null); },
    save: (month, metric, pesos, expected) => saveLine(month, metric, pesos, expected, 'modal'),
    history: items ? {items, open: (cell, from) => setDrawer({cell, from: from ?? null}), revert: (item) => { void revertItem(item); }} : undefined,
  } : {...NO_EDIT, lines: summed, closes, today, overrides: lines, sources: resolved.source, gmvSynced: resolved.synced, openCell}, [canEdit, lines, summed, resolved, closes, today, ring, clearRing, goCell, plan, router, saveLine, items, revertItem, openCell]);
  const fillIn = (month: string) => goCell(month, nextEmptyLine(lines, plan.months.indexOf(month)) ?? REQUIRED_LINE_ORDER[0], true);
  const unlock = () => {
    if (!unlocking) return;
    startUnlock(async () => {
      const r = await unlockMonthAction({month: unlocking, reason});
      if (!r.ok) { setUnlockErr(r.error); router.refresh(); return; }
      setUnlocking(null);
    });
  };
  const actions: HistoryActions = {
    canEdit, busy: busyKey,
    currentOf: (c) => (targetOf(c) ? targetNow(c) : lines[c.metric]?.[plan.months.indexOf(c.month)] ?? null),
    show: (item) => { if (!item.cell) return; setDrawer(null); showCell(item.cell); },
    revert: (item) => { void revertItem(item); },
  };
  const [drill, setDrill] = useState<{id: string; i: number} | null>(null);
  const onWhy = (id: string, i: number) => { setDrill({id, i}); requestAnimationFrame(() => document.querySelector('[data-testid="drilldown"]')?.scrollIntoView({behavior: 'smooth', block: 'nearest'})); };
  const keys = METRICS.filter((m) => m.key);
  const wi = waiting ? plan.months.indexOf(waiting) : -1;
  const closeBtn = closeAction({waiting, tag: waiting ? monthTag(waiting) : '', blocker: waiting ? blockerOf(edit, actuals, waiting, wi, plan.months) : null, filled: wi >= 0 ? filledCount(lines, wi) : 0, required: REQUIRED_COUNT});
  const cur = versions.find((v) => v.id === plan.versionId) ?? versions[0];
  const VERSION_HOW = 'An admin can change any target on the grid through its breakdown: a save writes the inputs as a new version and every target built from them is worked out again. Closed months keep the version they closed under.';
  const versionTip = cur ? `Every target on this page comes from this version. ${cur.reason ?? 'Initial target'} (${cur.by ?? 'seed'}). ${VERSION_HOW}` : `Every target on this page comes from this version. ${VERSION_HOW}`;
  // Header close button: bring that month into view, then focus its Close button in the grid's Close row (a blocked one stays put and explains itself in its tooltip).
  const goClose = (month: string | null = waiting) => {
    if (!month) return;
    setReveal((r) => ({month, n: (r?.n ?? 0) + 1}));
    const go = (tries: number) => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`#all-months [data-testid="close-row"] button[data-close-month="${month}"]`) ?? document.querySelector<HTMLElement>('#all-months [data-testid="close-row"]');
      if (el && el.offsetParent !== null) { el.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center', inline: 'center'}); if (el.tagName === 'BUTTON') (el as HTMLButtonElement).focus({preventScroll: true}); }
      else if (tries > 0) go(tries - 1);
    });
    go(6);
  };
  return (
    <div className="w-full max-w-none px-4 py-4 md:px-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h1 className="font-serif text-[clamp(22px,3vw,28px)] font-normal leading-tight tracking-tight">Business Health Report</h1>
          <InfoTip text={PLAN_HELP.sources} label="Where do these numbers come from?" className="-ml-2" />
          <span className="inline-flex items-center rounded-full bg-muted py-0.5 pl-2.5 pr-1 text-xs font-medium text-muted-foreground" data-testid="target-version">Target {plan.label}<InfoTip text={versionTip} label="About the target version" className="size-6 max-md:size-8" /></span>
          {!canEdit && !linesNotice && <span data-testid="read-only" className="inline-flex items-center text-muted-foreground"><Lock className="size-3.5" aria-hidden /><InfoTip text={PLAN_HELP.readOnly} label="View only" /></span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {/* BHR-09: Website orders are read when an admin presses Refresh, not per load; the time says how fresh the GMV rows are. */}
          <span className="flex items-center gap-0.5" data-testid="sync">
            {canSync
              ? <RefreshControl fetchedAt={syncedAt} beforeRefresh={syncHealthReport} />
              : <span className="text-xs text-muted-foreground">{syncedAt ? `Updated ${fmtPh(syncedAt)}` : 'Not updated: no answer'}</span>}
            <InfoTip text={PLAN_HELP.sync(syncedAt ? fmtPh(syncedAt) : null)} label="When was this data read?" />
          </span>
          {items && (
            <button type="button" data-testid="history-btn" aria-haspopup="dialog" aria-expanded={drawer !== null} onClick={(e) => setDrawer({cell: null, from: e.currentTarget})} className={HEAD_BTN}>
              History{items.length > 0 && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{items.length}</span>}
            </button>
          )}
          {canEdit && closeBtn && (
            <span className="flex items-center gap-1">
              <button type="button" data-testid="header-close" aria-disabled={closeBtn.blocked || undefined} data-blocked={closeBtn.blocked || undefined} onClick={() => goClose()}
                className={cn(HEAD_BTN, !closeBtn.blocked && 'border-primary bg-primary text-primary-foreground hover:border-primary', closeBtn.blocked && 'text-muted-foreground')}>{closeBtn.label}</button>
              {closeBtn.reason && <InfoTip text={closeBtn.reason} label={`Why ${closeBtn.label} is not ready`} />}
            </span>
          )}
        </div>
      </div>
      <SaveToast text={toast?.text ?? ''} onUndo={toast?.undo} undoLabel={toast?.label} ms={toast?.ms} onDone={() => setToast(null)} />
      {modal && <BreakdownModal inputs={inputs} nowKey={nowKey} canEdit={canEdit} canEditTargets={canEdit && plan.versionId != null} state={modal.state} setState={setModalState}
        onClose={closeModal} onSave={saveModal} onLocate={canEdit ? locate : undefined} history={modalHistory} />}
      {drawer && items && <HistoryDrawer items={items} filter={drawer.cell} filterName={drawer.cell ? cellName(drawer.cell) : null}
        returnTo={drawer.from} onClearFilter={() => setDrawer({cell: null, from: drawer.from})} onClose={() => setDrawer(null)} actions={actions} />}
      {linesNotice && <p role="status" className="mb-3 rounded-lg bg-[var(--amber-bg)] px-3.5 py-2 text-[13px] text-[var(--bhr-warn)]">{linesNotice}</p>}
      {plan.notice && <p role="status" className="mb-3 rounded-lg bg-[var(--amber-bg)] px-3.5 py-2 text-[13px] text-[var(--bhr-warn)]">{plan.notice}</p>}

      {waiting && (() => {
        const fi = fill ? plan.months.indexOf(fill) : -1;
        const nxId = fi >= 0 ? nextEmptyLine(lines, fi) : null;
        const nx = nxId ? GRID_LINE_LABEL[nxId] : null;
        const leftOf = (m: string) => REQUIRED_COUNT - filledCount(lines, plan.months.indexOf(m));
        const ready = queue.filter((m) => leftOf(m) === 0), needy = queue.filter((m) => leftOf(m) > 0);
        const headline = [ready.length ? `${ready.length} month${ready.length === 1 ? '' : 's'} ready to close` : '', needy.length === 1 ? `${monthLabel(needy[0])} needs ${leftOf(needy[0])} line${leftOf(needy[0]) === 1 ? '' : 's'}` : needy.length ? `${needy.length} months need data` : ''].filter(Boolean).join(' · ');
        const since = daysSinceMonthEnd(fill ?? waiting, today);
        return (
          <div role="status" data-testid="close-waiting" className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-[var(--amber-bg)] px-3.5 py-2.5 text-sm text-[var(--bhr-warn)]">
            <div>
              <b data-testid="close-headline">{headline}</b>{' '}
              <ul className="my-1 flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums" data-testid="close-queue">
                {queue.map((m) => { const left = leftOf(m); return <li key={m} data-testid="close-queue-item" data-month={m} data-ready={left === 0 || undefined}>{left === 0 ? (canEdit ? <button type="button" onClick={() => goClose(m)} className="rounded-full border border-current px-2.5 py-0.5 text-[12.5px] font-medium max-sm:min-h-11">{monthLabel(m)} ready to close</button> : `${monthLabel(m)} ready to close`) : `${monthLabel(m)} · ${left} line${left === 1 ? '' : 's'} left`}</li>; })}
              </ul>
              <span className="tabular-nums" data-testid="close-next">{nx ? <>Next: <b>{nx}</b> for {monthLabel(fill as string)} · {monthLabel(fill as string)} ended {since} day{since === 1 ? '' : 's'} ago</> : `All ${REQUIRED_COUNT} lines entered. Close ${monthLabel(waiting)} in the grid · ${monthLabel(waiting)} ended ${since} day${since === 1 ? '' : 's'} ago`}</span>
              {!canEdit && <> <span data-testid="close-waiting-who">{closeWaitingWho(monthLabel(fill ?? waiting))}</span></>}
            </div>
            {canEdit && nx && fill && <button type="button" onClick={() => fillIn(fill)} data-testid="fill-in" className="rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-primary-foreground transition-transform active:scale-[0.97] max-sm:min-h-11 max-sm:w-full">Fill in {nx} for {shortMonth(fill)}</button>}
          </div>
        );
      })()}
      <div className={CARDS} data-testid="key-cards">
        {[keys.find((m) => m.id === 'gmv_total'), keys.find((m) => m.id === 'cash')].map((m) => m && <KeyCard key={m.id} m={m} plan={plan} nowKey={nowKey} today={today} actuals={actuals} onWhy={onWhy} foot={m.id === 'gmv_total' ? <button type="button" aria-expanded={gmvOpen} aria-controls="gmv-details" onClick={() => setGmvOpen((v) => !v)} data-testid="gmv-toggle" className="-mb-1 mt-0.5 inline-flex min-h-8 items-center gap-1 self-start rounded text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:text-primary focus-visible:outline-2 focus-visible:outline-primary max-md:min-h-11">{gmvOpen ? 'Hide channels' : 'Show channels'}<ChevronDown className={cn('size-3.5 transition-transform motion-reduce:transition-none', gmvOpen && 'rotate-180')} aria-hidden /></button> : undefined} tip={m.id === 'cash' ? ((lines.opening_cash?.[0] ?? null) === null ? PLAN_HELP.cashNoOpening : PLAN_HELP.cashCheckBank) : undefined} />)}
        <RunwayCard plan={plan} nowKey={nowKey} actuals={actuals} opening={lines.opening_cash?.[0] ?? null} />
      </div>
      {gmvOpen && (
        <div id="gmv-details" className={cn(CARDS, 'mt-2.5')} data-testid="gmv-cards">
          {keys.filter((m) => ['gmv_events', 'gmv_website', 'gmv_marketplace'].includes(m.id)).map((m) => { const id = m.id as ChannelId, on = monthsOpen === id; return <KeyCard key={m.id} m={m} plan={plan} nowKey={nowKey} today={today} actuals={actuals} onWhy={onWhy} channel={{...channelNet[id], cm: {months: cm, id, open: (k, from) => openCm(id, k, from)}}}
            foot={<button type="button" aria-expanded={on} aria-controls="channel-months" onClick={() => setMonthsOpen(on ? null : id)} data-testid="channel-months-toggle" className="-mb-1 mt-1.5 flex min-h-11 w-full items-center gap-1 border-t border-border text-left text-[13px] font-medium text-primary transition-colors hover:text-primary/80 focus-visible:outline-2 focus-visible:outline-primary">{on ? 'Hide all months' : 'See all months'}<ChevronRight className={cn('size-3.5 transition-transform motion-reduce:transition-none', on && 'rotate-90')} aria-hidden /></button>} />; })}
        </div>
      )}
      {gmvOpen && monthsOpen && <ChannelMonthsTable channel={monthsOpen} months={plan.months} nowKey={nowKey} gmv={actuals[monthsOpen] ?? []} targets={plan.targets[monthsOpen]} cm={cm.map((x) => ({actual: x.actual[CM_CHANNEL[monthsOpen]], target: x.target[CM_CHANNEL[monthsOpen]]}))} onOpen={(k, from) => openCm(monthsOpen, k, from)} onRetry={() => router.refresh()} />}
      {cmOpen && cm[cmOpen.i] && (() => {
        const c = CM_CHANNEL[cmOpen.channel], mo = plan.months[cmOpen.i];
        return <ChannelCmPanel channel={cmOpen.channel} month={mo} current={monthPhase(mo, nowKey) === 'current'} actual={cm[cmOpen.i].actual[c]} target={cm[cmOpen.i].target[c]} split={cmOpen.channel === 'gmv_marketplace' ? mpSplit?.[cmOpen.i] ?? null : null}
          onClose={(refocus) => { const from = cmOpen.from; setCmOpen(null); if (refocus) requestAnimationFrame(() => from?.focus({preventScroll: true})); }}
          // "Open in the P&L ›": the worksheet's CM3 actual cell (row 72) for that month, scrolled to, lit up and focused; the panel closes.
          onOpenPnl={() => { setCmOpen(null); lightUp(mo, 72, `[data-mcell="${cellKey({line: 72, side: 'actual', month: cmOpen.i})}"]`, 2000, true); }} />;
      })()}
      {drill && <Drilldown id={drill.id} i={drill.i} plan={plan} actuals={actuals} onClose={() => setDrill(null)} />}

      <section className="mt-6">
        {(
          <div id="all-months" className="">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-3.5">
              <CashChart plan={plan} nowKey={nowKey} actuals={actuals} />
              <StockChart plan={plan} nowKey={nowKey} />
              <LeadsChart plan={plan} nowKey={nowKey} leads={leads} />
            </div>
            <div className="mt-3.5 rounded-lg border border-border bg-card p-4 max-md:px-0">
              <div className="mb-2 flex items-center justify-between gap-2 max-md:px-3">
                <h3 className="font-serif text-base leading-tight">All months<InfoTip text={PLAN_HELP.grid(REQUIRED_COUNT)} label="How to fill the grid" className="ml-1" /><InfoTip text={PLAN_HELP.sheet} label="How the Business Plan rows are judged" className="ml-0.5" /></h3>
              </div>
              {unlocking && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2" data-testid="unlock-panel">
                  <label className="text-[13px] font-medium" htmlFor="unlock-reason">Unlock</label>
                  <NativeSelect aria-label="Month to unlock" value={unlocking} onChange={(e) => { setUnlocking(e.target.value); setUnlockErr(null); }} className="rounded-md border border-border bg-background px-2 py-1.5 text-base md:text-sm">
                    {plan.months.filter((m) => closes[m]).map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
                  </NativeSelect>
                  <input id="unlock-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why change a closed month? (required)" maxLength={500}
                    className="min-w-[220px] flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-base md:text-sm" />
                  <button type="button" onClick={unlock} disabled={!reason.trim() || unlockPending} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50">Unlock</button>
                  <button type="button" onClick={() => setUnlocking(null)} className="rounded-md border border-border px-3 py-1.5 text-sm">Cancel</button>
                  {unlockErr && <p role="alert" className="w-full text-xs text-[var(--status-crit)]">{unlockErr}</p>}
                  <p className="w-full text-xs text-muted-foreground">Every change to a closed month is logged with your reason. The month needs Close month again afterwards, which takes a new GMV snapshot.</p>
                </div>
              )}

              <Grid plan={plan} nowKey={nowKey} actuals={actuals} edit={edit} reveal={reveal} onWhy={onWhy} inputsOpen={inputsOpen} setInputsOpen={setInputsOpen} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
