'use client';
import {PageHeader} from '@/components/analyst/page-header';
import {CalendarRange} from 'lucide-react';

// Goldline Restock · Hit or miss. Every line the owner decides on the Restock run is a hit
// (approved as is) or a miss (edited or rejected) for Coop's number. The board answers:
// is Coop getting better run after run, where does it miss (product lines, stores, items),
// which way is it off (too high or too low), and what did the owner say.
//
// Charts follow the dataviz method: one axis per chart (hit rate and decision counts are
// two charts), two validated colors (--hit, --miss; rejected is the miss color hatched and
// always labelled), thin marks, hover tooltips, and a table view for both charts.

import {RestockBody} from '@/components/analyst/restock-tab-switch';
import {RESTOCK_PAGE} from '@/components/analyst/goldline-restock-run';
import {useMemo, useState} from 'react';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {ArrowDown, ArrowUp, Info, Target} from 'lucide-react';
import {Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis} from 'recharts';
import type {HitRateData} from '@/src/goldline-hit-rate-data';
import {
  byProductLine,
  byRun,
  byStore,
  change,
  deltaVsPrevious,
  filterLines,
  isHit,
  missDirection,
  mostMissed,
  OTHER_LINE,
  tally,
  type DecidedLine,
  type RunTally,
} from '@/src/goldline-hit-rate';
import {Card, CardContent} from '@/components/ui/card';
import {NativeSelect} from '@/components/ui/native-select';
import {ChartContainer, ChartTooltip, type ChartConfig} from '@/components/ui/chart';
import {BarKey, GuidePop, SplitBar, type Segment} from '@/components/analyst/glance';
import {Hint} from '@/components/analyst/goldline-combo-chart';
import {Tooltip} from '@base-ui/react/tooltip';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {fmtDay, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {TableScroll} from '@/components/analyst/table-parts';
import {cn} from '@/lib/utils';
import {GL_SCROLL_ROW_MOBILE} from '@/src/goldline-ui';

export type HitRateViewData = HitRateData & {nav: React.ReactNode};

type RangeKey = '6' | '12' | 'all';
const NO_NAME = '__none__';

const pct = (x: number | null) => (x == null ? '·' : `${Math.round(x * 100)}%`);
const num = (n: number) => n.toLocaleString('en-US');
const signed = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0');
/** "Nov 1st" / "Oct 2nd" for a run cycle like 2026-11-a. */
const runLabel = (cycle: string) =>
  `${new Date(`${cycle.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'})} ${cycle.endsWith('a') ? '1st' : '2nd'}`;
const DECISION_CHIP = {edited: {label: 'Edited', tone: 'var(--status-warn)'}, rejected: {label: 'Rejected', tone: 'var(--status-crit)'}} as const;

const chartConfig = {
  rate: {label: 'As suggested', color: 'var(--hit)'},
  hits: {label: 'Hits', color: 'var(--hit)'},
  edited: {label: 'Edited', color: 'var(--miss)'},
  rejected: {label: 'Rejected', color: 'var(--miss)'},
} satisfies ChartConfig;

export function GoldlineHitRate({data}: {data: HitRateViewData}) {
  const router = useRouter();
  const pathname = usePathname();
  const [store, setStore] = useState('');
  const [line, setLine] = useState('');
  const [by, setBy] = useState('');
  const [showTable, setShowTable] = useState(false);
  const [chart, setChart] = useState<'rate' | 'mix'>('rate');

  const storeName = (code: string) => data.storeNames[code] ?? `Store ${code}`;
  const itemName = (code: string) => data.itemNames[code] ?? code;

  const options = useMemo(() => {
    const nameOf = (c: string) => data.storeNames[c] ?? `Store ${c}`;
    const stores = [...new Set(data.lines.map((l) => l.storeCode))].sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, {numeric: true}));
    const lines = [...new Set(data.lines.map((l) => l.productLine?.trim() || OTHER_LINE))].sort((a, b) => (a === OTHER_LINE ? 1 : b === OTHER_LINE ? -1 : a.localeCompare(b)));
    const people = [...new Set(data.lines.map((l) => l.decidedBy ?? ''))].sort();
    return {stores, lines, people};
  }, [data.lines, data.storeNames]);

  const shown = useMemo(
    () => filterLines(data.lines, {store: store || null, productLine: line || null, decidedBy: by === '' ? null : by === NO_NAME ? '' : by}),
    [data.lines, store, line, by],
  );
  const t = tally(shown);
  const runs = byRun(shown);
  const delta = deltaVsPrevious(runs);
  const rangeKey: RangeKey = data.range == null ? 'all' : (String(data.range) as RangeKey);
  const setRange = (k: RangeKey) => {
    const q = new URLSearchParams({tab: 'hits'});
    if (k !== '6') q.set('range', k);
    router.push(`${pathname}?${q}`, {scroll: false});
  };

  return (
    <div className={RESTOCK_PAGE}>
      <header className="flex flex-col gap-5">
        <PageHeader icon={CalendarRange} title="Restock" subtitle="What to send each store this half month" />
        {data.nav}
      </header>
      <RestockBody tab="hits">

      {!data.configured ? (
        <Empty icon={<Info className="size-6 text-muted-foreground" aria-hidden />} title="Restock isn't connected">
          The restock reads the Nichido database, which isn&apos;t set up in this environment.
        </Empty>
      ) : data.lines.length === 0 ? (
        <Empty icon={<Target className="size-6 text-muted-foreground" aria-hidden />} title="No decisions yet">
          The hit rate starts with the first line approved, edited or rejected on the{' '}
          <Link href="/stock/restock" className="underline underline-offset-4">
            Restock run
          </Link>
          .
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2" aria-label="Filters">
            <div className={GL_SCROLL_ROW_MOBILE}>
              <SegmentedControl<RangeKey> pill
                ariaLabel="Runs"
                value={rangeKey}
                onChange={setRange}
                options={[
                  {value: '6', label: 'Last 6 runs', hint: 'About three months of runs'},
                  {value: '12', label: 'Last 12 runs', hint: 'About six months of runs'},
                  {value: 'all', label: 'All runs', hint: 'Every run since the first decision'},
                ]}
              />
            </div>
            <NativeSelect aria-label="Store" value={store} onChange={(e) => setStore(e.target.value)}>
              <option value="">All stores ({options.stores.length})</option>
              {options.stores.map((s) => (
                <option key={s} value={s}>
                  {storeName(s)}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect aria-label="Product line" value={line} onChange={(e) => setLine(e.target.value)}>
              <option value="">All product lines</option>
              {options.lines.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </NativeSelect>
            {options.people.length > 1 && (
              <NativeSelect aria-label="Decided by" value={by} onChange={(e) => setBy(e.target.value)}>
                <option value="">Decided by anyone</option>
                {options.people.map((p) => (
                  <option key={p || NO_NAME} value={p || NO_NAME}>
                    {p || 'No name on file'}
                  </option>
                ))}
              </NativeSelect>
            )}
            <GuidePop label="How hits are counted" align="end" className="ml-auto">
              <p className="mb-2 font-medium text-foreground">Every decided line on a Restock run counts once.</p>
              <ul className="flex flex-col gap-1.5">
                <li className="flex items-start gap-2">
                  <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full bg-[var(--hit)]" /> <span><b>Hit</b>: approved as is. Coop&apos;s number was right.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full bg-[var(--miss)]" /> <span><b>Miss</b>: edited or rejected. The owner changed Coop&apos;s number.</span>
                </li>
              </ul>
              <p className="mt-2 text-muted-foreground">Lines still waiting, held back or covered by stock don&apos;t count either way.</p>
            </GuidePop>
          </div>

          <Hero lines={shown} runs={runs} delta={delta} />

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Panel
              title="Run by run"
              legend={
                <SegmentedControl<'rate' | 'mix'> pill
                  ariaLabel="Chart"
                  value={chart}
                  onChange={setChart}
                  options={[
                    {value: 'rate', label: 'As suggested', dot: 'var(--hit)', hint: 'The share of lines approved with Coop’s number, each half month'},
                    {value: 'mix', label: 'Decisions', dot: 'var(--miss)', hint: 'Hits, edits and rejections per run'},
                  ]}
                />
              }
            >
              <div key={chart} className="tab-panel-in">
                {chart === 'rate' ? <RateChart runs={runs} /> : <MixChart runs={runs} />}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {chart === 'mix' ? (
                  <span className="flex flex-wrap items-center gap-3">
                    <Swatch kind="hit" label="Hit" />
                    <Swatch kind="miss" label="Edited" />
                    <Swatch kind="rejected" label="Rejected" />
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">Hover a run for its numbers</span>
                )}
                <button type="button" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable} className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  {showTable ? 'Hide the table' : 'Show as a table'}
                </button>
              </div>
              {showTable && <RunTable runs={runs} />}
            </Panel>
            <Panel title="Stores" legend={<span className="text-xs text-muted-foreground">lowest hit rate first</span>}>
              <StoreTable lines={shown} storeName={storeName} />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Where Coop misses, by product line" legend={<><Swatch kind="miss" label="Too high" /><Swatch kind="hit" label="Too low" /></>}>
              <LineTable lines={shown} />
            </Panel>
            <Panel title="Misses to learn from" legend={<span className="text-xs text-muted-foreground">most missed first</span>}>
              <MissList lines={shown} itemName={itemName} storeName={storeName} />
            </Panel>
          </div>
        </>
      )}
      </RestockBody>
    </div>
  );
}

// ── Charts ──────────────────────────────────────────────────────────────────────────

const AXIS = {tickLine: false, axisLine: false, fontSize: 11} as const;

function RateChart({runs}: {runs: RunTally[]}) {
  const rows = runs.map((r) => ({...r, label: runLabel(r.cycle), rate: r.rate == null ? null : Math.round(r.rate * 1000) / 10}));
  return (
    <ChartContainer config={chartConfig} className="h-[220px] w-full">
      <LineChart data={rows} margin={{left: 0, right: 12, top: 12, bottom: 0}}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" {...AXIS} tickMargin={8} />
        <YAxis {...AXIS} width={40} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} />
        <ChartTooltip cursor={{strokeDasharray: '3 3'}} content={<RunTooltip />} />
        <Line dataKey="rate" type="linear" stroke="var(--hit)" strokeWidth={2} dot={{r: 4, strokeWidth: 2, fill: 'var(--card)'}} activeDot={{r: 6}} isAnimationActive={false} />
      </LineChart>
    </ChartContainer>
  );
}

function MixChart({runs}: {runs: RunTally[]}) {
  const rows = runs.map((r) => ({...r, label: runLabel(r.cycle)}));
  return (
    <ChartContainer config={chartConfig} className="h-[220px] w-full">
      <BarChart data={rows} margin={{left: 0, right: 4, top: 12, bottom: 0}} barCategoryGap="28%">
        <defs>
          <pattern id="hit-rate-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="var(--miss-soft)" />
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--miss)" strokeWidth="2.4" />
          </pattern>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" {...AXIS} tickMargin={8} />
        <YAxis {...AXIS} width={32} allowDecimals={false} />
        <ChartTooltip cursor={{fill: 'var(--muted)', opacity: 0.4}} content={<RunTooltip />} />
        {/* A 2px card-colored stroke separates the stacked segments. */}
        <Bar dataKey="hits" stackId="d" fill="var(--hit)" stroke="var(--card)" strokeWidth={2} isAnimationActive={false} />
        <Bar dataKey="edited" stackId="d" fill="var(--miss)" stroke="var(--card)" strokeWidth={2} isAnimationActive={false} />
        <Bar dataKey="rejected" stackId="d" fill="url(#hit-rate-hatch)" stroke="var(--card)" strokeWidth={2} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}

function RunTooltip({active, payload}: {active?: boolean; payload?: Array<{payload: RunTally & {label: string}}>}) {
  const r = payload?.[0]?.payload;
  if (!active || !r) return null;
  return (
    <div className="grid gap-0.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md tabular-nums">
      <span className="font-medium">{r.label} run</span>
      <span>{pct(r.rate)} as suggested</span>
      <span className="text-muted-foreground">
        {num(r.hits)} hits · {num(r.edited)} edited · {num(r.rejected)} rejected
      </span>
    </div>
  );
}

function RunTable({runs}: {runs: RunTally[]}) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-left text-[11px] tracking-wide text-muted-foreground uppercase">
            <th className="py-2 pr-3 pl-4 font-medium">Half month</th>
            <th className="py-2 pr-3 text-right font-medium">As suggested</th>
            <th className="py-2 pr-3 text-right font-medium">Hits</th>
            <th className="py-2 pr-3 text-right font-medium">Edited</th>
            <th className="py-2 pr-3 text-right font-medium">Rejected</th>
            <th className="py-2 pr-4 text-right font-medium">Units off (too high · too low)</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.cycle} className="border-b border-border/60 last:border-0">
              <td className="py-2 pr-3 pl-4">{runLabel(r.cycle)}</td>
              <td className="py-2 pr-3 text-right">{pct(r.rate)}</td>
              <td className="py-2 pr-3 text-right">{num(r.hits)}</td>
              <td className="py-2 pr-3 text-right">{num(r.edited)}</td>
              <td className="py-2 pr-3 text-right">{num(r.rejected)}</td>
              <td className="py-2 pr-4 text-right">
                {num(r.tooHigh)} · {num(r.tooLow)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Tables ──────────────────────────────────────────────────────────────────────────

const TH = 'py-2 pr-3 text-xs font-medium whitespace-nowrap text-muted-foreground';
const TD = 'py-2 pr-3 align-middle';

function RateBar({rate, hint}: {rate: number | null; hint?: React.ReactNode}) {
  const bar = (
    <span className={cn('flex min-w-[7rem] items-center gap-2', hint && 'cursor-help')} tabIndex={hint ? 0 : undefined}>
      <span className="relative h-2 flex-1 rounded-full bg-muted" aria-hidden>
        <span className="absolute inset-y-0 left-0 origin-left rounded-full bg-[var(--hit)] transition-transform duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-x-0 motion-reduce:transition-none" style={{width: `${Math.round((rate ?? 0) * 100)}%`}} />
      </span>
      <span className="w-9 text-right tabular-nums">{pct(rate)}</span>
    </span>
  );
  return hint ? <Hint hint={hint}>{bar}</Hint> : bar;
}

/**
 * Product lines, misses first. Lines that hit every time fold into one line (11 of 13 read
 * "100% · 0 of N" with an empty chart), and "units off" shows only where Coop missed. Dec 3 audit.
 */
function LineTable({lines}: {lines: DecidedLine[]}) {
  const rows = byProductLine(lines);
  const [showHits, setShowHits] = useState(false);
  const missed = rows.filter((r) => r.misses > 0);
  const hits = rows.filter((r) => r.misses === 0);
  const shown = showHits ? [...missed, ...hits] : missed;
  const max = Math.max(1, ...rows.flatMap((r) => [r.tooHigh, r.tooLow]));
  const names = hits.slice(0, 3).map((r) => r.key);
  return (
    <TableScroll label="Where Coop misses, by product line">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="border-b border-border text-left">
            <th scope="col" className={TH}>Product line</th>
            <th scope="col" className={TH}>As suggested</th>
            <th scope="col" className={cn(TH, 'text-right')}>Misses</th>
            <th scope="col" className={cn(TH, 'text-center')}>Units off: too high · too low</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key} className="border-b border-border/60 transition-colors duration-150 last:border-0 pointer-fine:hover:bg-muted/40">
              <th scope="row" className={cn(TD, 'max-w-[16rem] text-left font-normal')}>{r.key}</th>
              <td className={TD}>
                <RateBar rate={r.rate} hint={<><b>{r.key}</b>: {num(r.hits)} of {num(r.decided)} lines kept Coop&apos;s number.</>} />
              </td>
              <td className={cn(TD, 'text-right whitespace-nowrap')}>
                {num(r.misses)} of {num(r.decided)}
              </td>
              <td className={cn(TD, 'pr-0')} title={r.misses > 0 ? `Coop too high ${r.tooHigh} units · too low ${r.tooLow} units` : undefined}>
                {r.misses > 0 && (
                  <>
                    <span className="grid min-w-[8rem] grid-cols-[1fr_1px_1fr] items-center">
                      <span className="flex justify-end">
                        <span className="block h-2 rounded-l-full bg-[var(--miss)]" style={{width: `${(r.tooHigh / max) * 100}%`}} />
                      </span>
                      <span className="h-4 bg-muted-foreground/50" aria-hidden />
                      <span className="flex">
                        <span className="block h-2 rounded-r-full bg-[var(--hit)]" style={{width: `${(r.tooLow / max) * 100}%`}} />
                      </span>
                    </span>
                    <span className="flex justify-between text-[11px] text-muted-foreground">
                      <span>{num(r.tooHigh)}</span>
                      <span>{num(r.tooLow)}</span>
                    </span>
                  </>
                )}
              </td>
            </tr>
          ))}
          {hits.length > 0 && (
            <tr>
              <td colSpan={4} className={cn(TD, 'pt-3 text-xs text-muted-foreground')}>
                <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-[var(--hit)]" />
                {missed.length ? `${num(hits.length)} more ${hits.length === 1 ? 'line' : 'lines'}` : `Every line (${num(hits.length)})`} hit every time
                {!showHits && names.length > 0 && (
                  <span>
                    {' '}({names.join(', ')}
                    {hits.length > names.length ? `, and ${num(hits.length - names.length)} more` : ''})
                  </span>
                )}{' '}
                <button type="button" onClick={() => setShowHits((v) => !v)} aria-expanded={showHits} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
                  {showHits ? 'Hide them' : 'Show them'}
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </TableScroll>
  );
}

function StoreTable({lines, storeName}: {lines: DecidedLine[]; storeName: (c: string) => string}) {
  const rows = byStore(lines);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="border-b border-border text-left">
            <th className={TH}>Store</th>
            <th className={TH}>As suggested</th>
            <th className={cn(TH, 'text-right')}>Decided</th>
            <th className={cn(TH, 'text-right')}>Misses</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="relative border-b border-border/60 transition-colors duration-150 last:border-0 hover:bg-muted/40">
              <td className={TD}>
                {/* Opens the store's lines on the Run tab; the link stretches over the row. */}
                <Link href={`/stock/restock?store=${encodeURIComponent(r.key)}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:outline-none">
                  {storeName(r.key)}
                </Link>
              </td>
              <td className={cn(TD, 'relative z-10')}>
                <RateBar rate={r.rate} hint={<><b>{storeName(r.key)}</b>: {num(r.hits)} of {num(r.decided)} lines kept Coop&apos;s number. Click the row for its lines.</>} />
              </td>
              <td className={cn(TD, 'text-right')}>{num(r.decided)}</td>
              <td className={cn(TD, 'text-right')}>{num(r.misses)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The answer first (Dec 9, owner: "modern and aesthetic… tooltips and guides"): the hit rate large,
 * how it moved since the run before, what happened to Coop's numbers as one bar, and which way
 * the misses leaned. Every figure explains itself on hover or focus.
 */
function Hero({lines, runs, delta}: {lines: DecidedLine[]; runs: RunTally[]; delta: ReturnType<typeof deltaVsPrevious>}) {
  const t = tally(lines);
  const prev = runs.length > 1 ? runs[runs.length - 2] : null;
  const last = runs.length ? runs[runs.length - 1] : null;
  const highLines = lines.filter((l) => missDirection(l) === 'too_high').length;
  const lowLines = lines.filter((l) => missDirection(l) === 'too_low').length;
  const segments: Segment[] = [
    {key: 'hit', value: t.hits, color: 'var(--hit)', label: 'approved as is', hint: <><b>{num(t.hits)} hits.</b> The owner approved Coop&apos;s number without changing it.</>},
    {key: 'edited', value: t.edited, color: 'var(--miss)', label: 'edited', hint: <><b>{num(t.edited)} edited.</b> The owner sent a different number than Coop suggested.</>},
    {key: 'rejected', value: t.rejected, color: 'var(--miss)', hatch: true, label: 'rejected', hint: <><b>{num(t.rejected)} rejected.</b> The owner sent nothing for a line Coop suggested.</>},
  ];
  const max = Math.max(1, t.tooHigh, t.tooLow);
  const up = delta?.points != null && delta.points > 0;
  return (
    <Card className="py-0">
      <CardContent className="grid gap-6 p-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-12">
        <Tooltip.Provider delay={350} closeDelay={60}>
          <div className="flex flex-col items-start gap-1.5">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Approved as suggested</span>
            <Hint hint={<>Of the <b>{num(t.decided)}</b> lines decided in view, <b>{num(t.hits)}</b> kept Coop&apos;s number. Higher means Coop is learning what each store needs.</>}>
              <button type="button" className="cursor-help rounded-md font-heading text-6xl leading-none font-semibold tracking-tight tabular-nums text-[var(--hit)] outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {pct(t.rate)}
              </button>
            </Hint>
            <span className="text-sm text-muted-foreground">
              <b className="font-medium text-foreground tabular-nums">{num(t.hits)}</b> of {num(t.decided)} lines kept Coop&apos;s number
            </span>
            {delta?.points != null && delta.points !== 0 && prev && last && (
              <Hint hint={<>The {runLabel(last.cycle)} run hit <b>{pct(last.rate)}</b>, {up ? 'up' : 'down'} from <b>{pct(prev.rate)}</b> on the {runLabel(prev.cycle)} run.</>}>
                <button
                  type="button"
                  className={cn(
                    'mt-1 inline-flex cursor-help items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    up ? 'bg-[color-mix(in_oklab,var(--status-good)_14%,transparent)] text-[var(--status-good)]' : 'bg-[color-mix(in_oklab,var(--status-crit)_14%,transparent)] text-[var(--status-crit)]',
                  )}
                >
                  {up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
                  {Math.abs(delta.points)} pts since the last run
                </button>
              </Hint>
            )}
          </div>
        </Tooltip.Provider>
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">What happened to Coop&apos;s numbers</span>
            <SplitBar segments={segments} label="Hits, edits and rejections" />
            <BarKey segments={segments} />
          </div>
          {t.misses > 0 && (
            <Tooltip.Provider delay={250} closeDelay={60}>
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">When Coop missed, it was</span>
                <div className="grid grid-cols-[minmax(0,1fr)_2px_minmax(0,1fr)] items-center gap-2">
                  <Hint hint={<>On <b>{num(highLines)}</b> {highLines === 1 ? 'line' : 'lines'}, Coop suggested <b>{num(t.tooHigh)}</b> more units than the owner sent.</>}>
                    <button type="button" aria-label={`Too high by ${t.tooHigh} units`} className="group/d flex cursor-help items-center justify-end gap-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="text-xs whitespace-nowrap tabular-nums text-muted-foreground"><b className="font-medium text-foreground">{num(t.tooHigh)}</b> too high</span>
                      <span className="block h-2.5 origin-right rounded-l-full bg-[var(--miss)] transition-transform duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-x-0 motion-reduce:transition-none pointer-fine:group-hover/d:scale-y-125" style={{width: `${(t.tooHigh / max) * 60}%`, minWidth: t.tooHigh ? 4 : 0}} />
                    </button>
                  </Hint>
                  <span className="h-6 bg-border" aria-hidden />
                  <Hint hint={<>On <b>{num(lowLines)}</b> {lowLines === 1 ? 'line' : 'lines'}, Coop suggested <b>{num(t.tooLow)}</b> fewer units than the owner sent.</>}>
                    <button type="button" aria-label={`Too low by ${t.tooLow} units`} className="group/d flex cursor-help items-center gap-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="block h-2.5 origin-left rounded-r-full bg-[var(--hit)] transition-transform duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-x-0 motion-reduce:transition-none pointer-fine:group-hover/d:scale-y-125" style={{width: `${(t.tooLow / max) * 60}%`, minWidth: t.tooLow ? 4 : 0}} />
                      <span className="text-xs whitespace-nowrap tabular-nums text-muted-foreground"><b className="font-medium text-foreground">{num(t.tooLow)}</b> too low</span>
                    </button>
                  </Hint>
                </div>
              </div>
            </Tooltip.Provider>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

const when = (l: DecidedLine) => (l.decidedAt ?? l.runDate) || '';

/**
 * The items Coop missed most, each with its latest miss and what the owner said (Dec 9: "Most missed
 * items" and "Owner's remarks" repeated the same lines in two cards; now one list).
 */
function MissList({lines, itemName, storeName}: {lines: DecidedLine[]; itemName: (c: string) => string; storeName: (c: string) => string}) {
  const rows = mostMissed(lines, 6).map((r) => ({
    ...r,
    latest: lines.filter((l) => l.itemCode === r.itemCode && !isHit(l)).sort((a, b) => when(b).localeCompare(when(a)))[0],
  }));
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">No misses in view. Every decided line was approved as is.</p>;
  return (
    <Tooltip.Provider delay={350} closeDelay={60}>
      <ul className="flex flex-col">
        {rows.map((r) => {
          const l = r.latest;
          const chip = l ? DECISION_CHIP[l.decision as 'edited' | 'rejected'] : null;
          const final = l ? (l.decision === 'rejected' ? 0 : (l.finalQty ?? 0)) : 0;
          return (
            <li key={r.itemCode} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 rounded-lg border-b border-border/60 px-2 py-3 transition-colors duration-150 last:border-0 pointer-fine:hover:bg-muted/40">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-sm font-medium" title={itemName(r.itemCode)}>
                  {itemName(r.itemCode)} <span className="font-mono text-xs font-normal text-muted-foreground">{r.itemCode}</span>
                </span>
                {l && (
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {chip && <ToneChip tone={chip.tone}>{chip.label}</ToneChip>}
                    <span>{storeName(l.storeCode)}</span>
                    <span aria-hidden>·</span>
                    <span className="tabular-nums">{fmtDay(when(l).slice(0, 10))}</span>
                  </span>
                )}
                {l?.remark?.trim() && <span className="text-xs text-foreground/80 italic">&ldquo;{l.remark.trim()}&rdquo;</span>}
              </div>
              <div className="flex flex-col items-end gap-1">
                {l && (
                  <Hint hint={<>Coop suggested <b>{num(l.suggested ?? 0)}</b>; the owner sent <b>{num(final)}</b>.</>}>
                    <button type="button" className="cursor-help rounded-md text-sm font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {num(l.suggested ?? 0)} <span className="text-muted-foreground">→</span> {num(final)}
                    </button>
                  </Hint>
                )}
                <Hint hint={<>Coop missed this item on <b>{num(r.missed)}</b> of the <b>{num(r.decided)}</b> times it was decided{r.typicalChange ? `, typically by ${num(Math.abs(r.typicalChange))} ${r.typicalChange < 0 ? 'too many' : 'too few'}` : ''}.</>}>
                  <button type="button" className="cursor-help rounded-md text-[11px] tabular-nums text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    missed {num(r.missed)} of {num(r.decided)}
                  </button>
                </Hint>
              </div>
            </li>
          );
        })}
      </ul>
    </Tooltip.Provider>
  );
}

// ── Bits ────────────────────────────────────────────────────────────────────────────

function Panel({title, legend, children}: {title: string; legend?: React.ReactNode; children: React.ReactNode}) {
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {legend && <span className="flex flex-wrap items-center gap-3">{legend}</span>}
        </div>
        <Tooltip.Provider delay={350} closeDelay={60}>
          {children}
        </Tooltip.Provider>
      </CardContent>
    </Card>
  );
}

function Swatch({kind, label}: {kind: 'hit' | 'miss' | 'rejected'; label: string}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        aria-hidden
        className="size-3 rounded-[3px]"
        style={{
          background:
            kind === 'hit' ? 'var(--hit)' : kind === 'miss' ? 'var(--miss)' : 'repeating-linear-gradient(45deg, var(--miss) 0 2px, var(--miss-soft) 2px 4px)',
        }}
      />
      {label}
    </span>
  );
}

function Empty({icon, title, children}: {icon: React.ReactNode; title: string; children: React.ReactNode}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
        {icon}
        <h2 className="font-heading text-base font-semibold">{title}</h2>
        <p className="max-w-md text-sm text-muted-foreground text-pretty">{children}</p>
      </CardContent>
    </Card>
  );
}
