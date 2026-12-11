'use client';

// Goldline Restock · forecast inputs (F10), the page's Inputs tab. For the next run: the months it covers, last
// year's same months (loaded or missing), how many store × product lines are ready, and
// which wait ("check data first") and why. All stores = one row per store; one store =
// one row per product. Window and safety months live in Restock settings.

import {RestockBody} from '@/components/analyst/restock-tab-switch';
import {RestockActionBone} from '@/components/analyst/skeletons';
import {PageHeader} from '@/components/analyst/page-header';
import {CalendarRange} from 'lucide-react';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {Fragment, useMemo, useState, useTransition} from 'react';
import {DateField} from '@/components/analyst/date-field';
import {RESTOCK_PAGE} from '@/components/analyst/goldline-restock-run';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {AlertTriangle, CalendarClock, CheckCircle2, Info, Loader2, Settings2} from 'lucide-react';
import type {ForecastData} from '@/src/goldline-forecast-data';
import {restockItemHref} from '@/src/goldline-restock-item';
import {HOLD_REASONS, MAX_WINDOW_MONTHS, type HoldReason} from '@/src/goldline-forecast';
import {BarKey, Fact, GuidePop, ScaleList, SplitBar, type Segment} from '@/components/analyst/glance';
import {Hint} from '@/components/analyst/goldline-combo-chart';
import {Tooltip} from '@base-ui/react/tooltip';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {NativeSelect} from '@/components/ui/native-select';
import {Card, CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {fmtDay, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {Modal} from '@/components/analyst/goldline-supply-dialogs';
import {saveForecastSettingsAction} from '@/app/stock/actions';
import {TableScroll} from '@/components/analyst/table-parts';
import {cn} from '@/lib/utils';
import {GL_SCROLL_ROW_MOBILE, titleName} from '@/src/goldline-ui';

export type RestockViewData = ForecastData & {company: string | null; today: string; preview: boolean; canEditSettings: boolean; nav?: React.ReactNode};

type Filter = 'all' | 'ready' | 'held';

export const HOLD_LABEL: Record<HoldReason, {label: string; hint: string; tone: string | null}> = {
  missing_month: {label: 'Month missing', hint: "A month of last year's POS Sales Data isn't loaded", tone: 'var(--status-warn)'},
  out_of_scope: {label: 'Store out of scope', hint: 'No sales in the last 3 loaded months, or set Always out', tone: null},
  no_count: {label: 'No count yet', hint: 'The store has no counted form, so its stock on hand is unknown', tone: 'var(--status-warn)'},
  blank_on_form: {label: 'Blank on form', hint: "The store's latest form has no figure for this product", tone: 'var(--status-warn)'},
  retired: {label: 'Retired', hint: 'The product is retired', tone: null},
  not_on_po: {label: 'Not on the PO form', hint: "The product isn't on the latest PO form, so it's being phased out", tone: null},
  open_flag: {label: 'Open flag', hint: 'An open flag for this store and product', tone: 'var(--status-crit)'},
  no_history: {label: 'No sales last year', hint: "Counted now, but didn't sell in last year's window", tone: 'var(--status-warn)'},
};

export const num = (n: number) => n.toLocaleString('en-US');
const compact = (n: number) => new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 0}).format(n);
export const monthLabel = (key: string, opts: Intl.DateTimeFormatOptions = {month: 'short', year: 'numeric'}) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {...opts, timeZone: 'UTC'});
};
export const span = (months: string[]) => (months.length === 1 ? monthLabel(months[0]) : `${monthLabel(months[0])} to ${monthLabel(months[months.length - 1])}`);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function GoldlineRestockInputs({data}: {data: RestockViewData}) {
  const router = useRouter();
  const pathname = usePathname();
  const {window: w, summary, settings, store} = data;
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('restock-inputs');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const go = (next: {store?: string | null; asOf?: string | null}) => {
    const q = new URLSearchParams({tab: 'inputs'});
    const s = next.store === undefined ? store : next.store;
    const a = next.asOf === undefined ? (data.preview ? w.runDate : null) : next.asOf;
    if (s) q.set('store', s);
    if (a && a !== data.today) q.set('asOf', a);
    router.push(`${pathname}?${q}`);
  };

  // Stores holding the run back first, most lines to check on top; stores out of scope last, in their
  // own group (stock tables audit, Dec 9). Sorting by code buried the next worst store pages down.
  const storeRows = useMemo(
    () =>
      data.stores
        .filter((r) => (filter === 'ready' ? r.ready > 0 : filter === 'held' ? r.held > 0 : true))
        .sort((a, b) => Number(b.inScope) - Number(a.inScope) || b.held - a.held || a.storeCode.localeCompare(b.storeCode, undefined, {numeric: true})),
    [data.stores, filter],
  );
  const lineRows = useMemo(() => data.lines.filter((l) => (filter === 'ready' ? !l.holds.length : filter === 'held' ? l.holds.length > 0 : true)), [data.lines, filter]);
  const total = store ? lineRows.length : storeRows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const at = Math.min(page, pageCount);
  const slice = <T,>(xs: T[]) => xs.slice((at - 1) * pageSize, at * pageSize);
  const picked = store ? data.stores.find((s) => s.storeCode === store) : null;
  const counts = store
    ? {all: data.lines.length, ready: data.lines.filter((l) => !l.holds.length).length, held: data.lines.filter((l) => l.holds.length).length}
    : {all: summary.lines, ready: summary.ready, held: summary.held};
  const unlinkedPct = summary.windowUnits ? Math.round((summary.unlinkedUnits / summary.windowUnits) * 100) : 0;
  const inWindow = new Set(w.lastYear);
  const safety = new Set(w.safety);

  return (
    <div className={RESTOCK_PAGE}>
      <header className="flex flex-col gap-5">
        <PageHeader
          icon={CalendarRange}
          title="Restock"
          subtitle="What to send each store this half month"
          actions={
            <RestockBody tab="inputs" fallback={<RestockActionBone />}>
              <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)} disabled={!data.canEditSettings} title={data.canEditSettings ? undefined : 'Company-wide admins set the window'}>
                <Settings2 className="size-4" /> Restock settings
              </Button>
            </RestockBody>
          }
        />
        {data.nav}
      </header>
      <RestockBody tab="inputs">
        <div className="flex flex-col gap-6">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect aria-label="Store" value={store ?? ''} onChange={(e) => (setPage(1), go({store: e.target.value || null}))}>
                <option value="">All stores ({data.stores.length})</option>
                {data.stores.map((s) => (
                  <option key={s.storeCode} value={s.storeCode}>
                    {s.name ? `${s.storeCode} · ${titleName(s.name)}` : `Store ${s.storeCode}`}
                  </option>
                ))}
              </NativeSelect>
              <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarClock className="size-3.5" aria-hidden />
                <span id="restock-inputs-date">Run date</span>
                <DateField labelId="restock-inputs-date" value={w.runDate} onChange={(d) => go({asOf: d})} />
              </div>
              {data.preview && (
                <button type="button" onClick={() => go({asOf: null})} className="text-xs font-medium underline-offset-4 hover:underline">
                  Back to today
                </button>
              )}
            </div>
          </div>
        </div>

      {!data.configured ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <Info className="size-6 text-muted-foreground" aria-hidden />
            <h2 className="font-heading text-base font-semibold">Sales data isn&apos;t connected</h2>
            <p className="max-w-md text-sm text-muted-foreground">The restock reads last year&apos;s POS Sales Data from the Nichido database, which isn&apos;t set up in this environment.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {summary.missingMonths.length > 0 && (
            <div role="status" className="flex items-start gap-2.5 rounded-lg border border-[color-mix(in_oklab,var(--status-warn)_35%,transparent)] bg-[color-mix(in_oklab,var(--status-warn)_9%,transparent)] px-3.5 py-3 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--status-warn)]" aria-hidden />
              <p>
                <span className="font-medium">{list(summary.missingMonths.map((m) => monthLabel(m)))} sales aren&apos;t loaded, so every line waits.</span>{' '}
                <span className="text-muted-foreground">Ask Justin for the POS Sales Data (Q16).</span>
              </p>
            </div>
          )}

          <Readiness
            summary={summary}
            lastYear={w.lastYear}
            unlinkedPct={unlinkedPct}
            onFilter={(f) => {
              setFilter(f);
              setPage(1);
            }}
          />

          <MonthStrip
            year={data.year}
            storeYear={data.storeYear}
            months={w.months}
            lastYear={w.lastYear}
            inWindow={inWindow}
            safety={safety}
            storeLabel={picked ? (picked.name ? `${picked.storeCode} · ${titleName(picked.name)}` : `Store ${picked.storeCode}`) : null}
          />

          <Card className="py-0">
            <CardContent className="flex flex-col gap-3 px-0 pt-4 pb-3">
              <div className="flex flex-wrap items-center gap-2 px-4">
                <div className={GL_SCROLL_ROW_MOBILE}>
                  <SegmentedControl<Filter> pill
                    ariaLabel="Filter lines"
                    value={filter}
                    onChange={(v) => {
                      setFilter(v);
                      setPage(1);
                    }}
                    options={[
                      {value: 'all', label: 'All', count: counts.all, hint: 'Every store and product line the run looks at'},
                      {value: 'ready', label: 'Ready', count: counts.ready, dot: 'var(--status-good)', hint: 'Has a count, last year\'s sales and nothing blocking it'},
                      {value: 'held', label: 'Needs data', count: counts.held, dot: 'var(--status-warn)', hint: 'Waits out of the run until its data is fixed'},
                    ]}
                  />
                </div>
                {picked && !picked.inScope && <ToneChip tone={null}>Store out of scope</ToneChip>}
              </div>

              {total === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  {data.stores.length === 0 ? `No sales in ${span(w.lastYear)} and no counts yet.` : 'Nothing matches this filter.'}
                </p>
              ) : store ? (
                <LineTable rows={slice(lineRows)} months={w.lastYear} safety={safety} store={store} asOf={data.preview ? w.runDate : null} />
              ) : (
                <StoreTable rows={slice(storeRows)} onPick={(code) => go({store: code})} />
              )}
              <PagerBar
                page={at}
                pageCount={pageCount}
                total={total}
                size={pageSize}
                onPage={setPage}
                onSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                label="Input pages"
                className="px-4"
              />
            </CardContent>
          </Card>
        </>
      )}

      {settingsOpen && <RestockSettingsDialog company={data.company} initial={settings} onClose={() => setSettingsOpen(false)} />}
      </RestockBody>
    </div>
  );
}

/**
 * Ready vs check data first as one bar (Dec 9, owner: the four cards and "Held because" chips were
 * "too overwhelming"). Each part filters the table below; the reasons sit behind "Why they wait".
 * Last year's units and the unlinked share are two small facts that explain themselves on hover.
 */
function Readiness({summary, lastYear, unlinkedPct, onFilter}: {summary: ForecastData['summary']; lastYear: string[]; unlinkedPct: number; onFilter: (f: Filter) => void}) {
  const pct = summary.lines ? Math.round((summary.ready / summary.lines) * 100) : 0;
  const segments: Segment[] = [
    {
      key: 'ready',
      value: summary.ready,
      color: 'var(--status-good)',
      label: 'ready',
      hint: (
        <>
          <b>{num(summary.ready)} lines are ready.</b> Each has a count, last year&apos;s sales and nothing blocking it. Click to list them.
        </>
      ),
      onClick: () => onFilter('ready'),
    },
    {
      key: 'held',
      value: summary.held,
      color: 'var(--status-warn)',
      label: 'to check first',
      hint: (
        <>
          <b>{num(summary.held)} lines wait</b> out of the run until their data is fixed. Click to list them; &quot;Why they wait&quot; has the reasons.
        </>
      ),
      onClick: () => onFilter('held'),
    },
  ];
  const reasons = HOLD_REASONS.filter((r) => summary.byReason[r])
    .map((r) => ({key: r, label: HOLD_LABEL[r].label, value: summary.byReason[r], hint: HOLD_LABEL[r].hint, color: HOLD_LABEL[r].tone ?? 'var(--muted-foreground)'}))
    .sort((x, y) => y.value - x.value);
  return (
    <Card className="py-0">
      <CardContent className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-10">
        <div className="flex min-w-0 flex-col gap-3">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-heading text-4xl font-semibold tracking-tight tabular-nums text-[var(--status-good)]">{pct}%</span>
            <span className="text-sm text-muted-foreground">
              of {num(summary.lines)} store × product lines are ready for the run
            </span>
          </p>
          <SplitBar segments={segments} label="Lines ready and lines to check first" />
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <BarKey segments={segments} />
            {reasons.length > 0 && (
              <GuidePop label="Why they wait" align="end">
                <p className="mb-3 font-medium text-foreground">Why {num(summary.held)} lines wait</p>
                <ScaleList rows={reasons} of={summary.held} />
                <p className="mt-3 text-muted-foreground">A line can wait for more than one reason.</p>
              </GuidePop>
            )}
          </div>
        </div>
        <Tooltip.Provider delay={350} closeDelay={60}>
          <div className="flex gap-2 border-border/70 lg:border-l lg:pl-6">
            <Fact
              label="Sold last year"
              value={compact(summary.needUnits)}
              sub={span(lastYear)}
              hint={
                <>
                  <b>{num(summary.needUnits)} units</b> sold on the ready lines in {span(lastYear)}. Each run month plans to sell what the same month sold then.
                </>
              }
            />
            <Fact
              label="Not linked"
              value={`${unlinkedPct}%`}
              sub={`${compact(summary.unlinkedUnits)} units`}
              tone={unlinkedPct ? 'var(--status-warn)' : undefined}
              hint={
                <>
                  <b>{num(summary.unlinkedUnits)} units</b> sold on Watsons SKUs that aren&apos;t linked to a product, so the run can&apos;t plan them. Link them on SKU linking.
                </>
              }
            />
          </div>
        </Tooltip.Provider>
      </CardContent>
    </Card>
  );
}

/**
 * The 12 months before the run (all stores, or the picked store's own units), then the run's months,
 * dashed: each sells what the same month sold last year (the F10 rule, no growth adjustment).
 * Dec 9 redesign: a bracket names last year's window and the run instead of a sentence; each month
 * explains itself on hover; the colour key lives in "How to read this".
 */
function MonthStrip({year, storeYear, months, lastYear, inWindow, safety, storeLabel}: {
  year: ForecastData['year'];
  storeYear: number[] | null;
  months: string[];
  lastYear: string[];
  inWindow: Set<string>;
  safety: Set<string>;
  storeLabel: string | null;
}) {
  const cells = year.map((m, i) => ({...m, units: storeYear ? (storeYear[i] ?? 0) : m.units, unlinkedUnits: storeYear ? 0 : m.unlinkedUnits}));
  const byMonth = new Map(cells.map((m) => [m.month, m]));
  const run = months.map((month, i) => {
    const from = byMonth.get(lastYear[i]);
    return {month, from: lastYear[i], loaded: from?.loaded === true, units: from?.units ?? 0};
  });
  const max = Math.max(1, ...cells.map((m) => m.units), ...run.map((m) => m.units));
  const height = (u: number) => `${Math.max(6, (u / max) * 100)}%`;
  const cols = cells.length + run.length;
  const winIdx = cells.findIndex((m) => inWindow.has(m.month));
  const winLen = cells.filter((m) => inWindow.has(m.month)).length;
  const cellCls =
    'group/m flex flex-col gap-1.5 rounded-lg px-1.5 pt-2 pb-1.5 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring pointer-fine:hover:bg-muted/60';
  return (
    <section aria-label={`POS Sales Data by month${storeLabel ? `, ${storeLabel}` : ''}`} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          Sales by month <span className="font-normal text-muted-foreground">· {storeLabel ?? 'all stores'}</span>
        </h2>
        <GuidePop label="How to read this" align="end">
          <ul className="flex flex-col gap-2">
            <li className="flex items-start gap-2">
              <i className="mt-1 inline-block size-2.5 shrink-0 rounded-[2px] bg-primary" aria-hidden /> Last year&apos;s months the run reads, linked SKUs.
            </li>
            {!storeYear && (
              <li className="flex items-start gap-2">
                <i className="mt-1 inline-block size-2.5 shrink-0 rounded-[2px] bg-[color-mix(in_oklab,var(--primary)_28%,transparent)]" aria-hidden /> The light top is units on Watsons SKUs with no product link. The run can&apos;t plan those.
              </li>
            )}
            <li className="flex items-start gap-2">
              <i className="mt-1 inline-block size-2.5 shrink-0 rounded-[2px] border border-dashed border-primary" aria-hidden /> The run&apos;s months: each sells what the same month sold last year.
            </li>
            <li className="flex items-start gap-2">
              <i className="mt-1 inline-block size-2.5 shrink-0 rounded-[2px] bg-[var(--status-warn)]" aria-hidden /> Missing: that month&apos;s POS Sales Data isn&apos;t loaded yet.
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 shrink-0 font-semibold text-foreground">Buffer</span> An extra month of stock on top, set in Restock settings.
            </li>
          </ul>
        </GuidePop>
      </div>
      <div className="overflow-x-auto pb-1">
        <Tooltip.Provider delay={250} closeDelay={40}>
          <ol className="grid min-w-[48rem] gap-x-1.5" style={{gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`}}>
            {/* The bracket row: last year's window over its months, this run over its own. */}
            {winIdx >= 0 && winLen > 0 && (
              <li aria-hidden className="row-start-1 flex flex-col gap-1 px-1.5" style={{gridColumn: `${winIdx + 1} / span ${winLen}`}}>
                <span className="truncate text-[11px] font-medium text-foreground">Last year · {span(lastYear)}</span>
                <span className="h-1.5 rounded-t-[3px] border-x border-t border-primary/45" />
              </li>
            )}
            <li aria-hidden className="row-start-1 ml-2 flex flex-col gap-1 px-1.5" style={{gridColumn: `${cells.length + 1} / span ${run.length}`}}>
              <span className="truncate text-[11px] font-semibold text-primary">This run · {span(months)}</span>
              <span className="h-1.5 rounded-t-[3px] border-x border-t border-dashed border-primary" />
            </li>
            {cells.map((m, i) => {
              const win = inWindow.has(m.month);
              const linked = m.units - m.unlinkedUnits;
              return (
                <li key={m.month} className="row-start-2 min-w-0" style={{gridColumn: i + 1}}>
                  <Hint
                    hint={
                      m.loaded ? (
                        <>
                          <b>{monthLabel(m.month)}</b>: {num(m.units)} units{storeYear ? '' : `, ${num(m.unlinkedUnits)} on unlinked SKUs`}.
                          {win ? ' The run reads this month.' : ''}
                          {safety.has(m.month) ? ' It is also the safety month.' : ''}
                        </>
                      ) : (
                        <>
                          <b>{monthLabel(m.month)}</b>: POS Sales Data isn&apos;t loaded yet.
                        </>
                      )
                    }
                  >
                    <button type="button" className={cn(cellCls, 'w-full', win && 'bg-[color-mix(in_oklab,var(--primary)_6%,transparent)]')}>
                      <span className="flex h-14 w-full items-end" aria-hidden>
                        {m.loaded ? (
                          <span
                            className="flex w-full origin-bottom flex-col justify-end overflow-hidden rounded-[3px] transition-transform duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-y-0 motion-reduce:transition-none pointer-fine:group-hover/m:scale-y-105"
                            style={{height: height(m.units)}}
                          >
                            <span className="bg-[color-mix(in_oklab,var(--primary)_28%,transparent)]" style={{flexGrow: m.unlinkedUnits}} />
                            <span className={win ? 'bg-primary' : 'bg-[color-mix(in_oklab,var(--primary)_45%,transparent)]'} style={{flexGrow: linked}} />
                          </span>
                        ) : (
                          <span className="h-3 w-full rounded-[3px] bg-[repeating-linear-gradient(45deg,var(--status-warn)_0_2px,transparent_2px_5px)]" />
                        )}
                      </span>
                      <span className="flex flex-col leading-tight">
                        <span className={cn('text-xs', win ? 'font-semibold' : 'font-medium text-muted-foreground')}>{monthLabel(m.month, {month: 'short'})}</span>
                        <span className={cn('text-[11px] tabular-nums', m.loaded ? 'text-muted-foreground' : 'font-medium text-[var(--status-warn)]')}>
                          {m.loaded ? compact(m.units) : 'Missing'}
                        </span>
                        <span className={cn('text-[11px] font-semibold', safety.has(m.month) ? 'text-foreground' : 'invisible')} aria-hidden={!safety.has(m.month)}>
                          Buffer
                        </span>
                      </span>
                    </button>
                  </Hint>
                </li>
              );
            })}
            {run.map((m, i) => (
              <li key={m.month} className={cn('row-start-2 min-w-0', i === 0 && 'ml-2')} style={{gridColumn: cells.length + i + 1}}>
                <Hint
                  hint={
                    m.loaded ? (
                      <>
                        <b>{monthLabel(m.month)}</b>: about {num(m.units)} units, what {monthLabel(m.from)} sold.
                      </>
                    ) : (
                      <>
                        <b>{monthLabel(m.month)}</b> can&apos;t be planned: {monthLabel(m.from)} isn&apos;t loaded.
                      </>
                    )
                  }
                >
                  <button type="button" className={cn(cellCls, 'w-full')}>
                    <span className="flex h-14 w-full items-end" aria-hidden>
                      {m.loaded ? (
                        <span
                          className="w-full origin-bottom rounded-[3px] border border-dashed border-primary bg-[color-mix(in_oklab,var(--primary)_12%,transparent)] transition-transform duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-y-0 motion-reduce:transition-none pointer-fine:group-hover/m:scale-y-105"
                          style={{height: height(m.units)}}
                        />
                      ) : (
                        <span className="h-3 w-full rounded-[3px] bg-[repeating-linear-gradient(45deg,var(--status-warn)_0_2px,transparent_2px_5px)]" />
                      )}
                    </span>
                    <span className="flex flex-col leading-tight">
                      <span className="text-xs font-semibold text-primary">{monthLabel(m.month, {month: 'short'})}</span>
                      <span className={cn('text-[11px] tabular-nums', m.loaded ? 'text-muted-foreground' : 'font-medium text-[var(--status-warn)]')}>
                        {m.loaded ? `~${compact(m.units)}` : 'Missing'}
                      </span>
                      <span className="invisible text-[11px]" aria-hidden>
                        Run
                      </span>
                    </span>
                  </button>
                </Hint>
              </li>
            ))}
          </ol>
        </Tooltip.Provider>
      </div>
    </section>
  );
}

const TH = 'py-2 pr-3 font-medium';
const TD = 'py-2.5 pr-3';

function StoreTable({rows, onPick}: {rows: RestockViewData['stores']; onPick: (code: string) => void}) {
  return (
    <TableScroll label="Stores">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-border bg-muted/40 text-left text-xs whitespace-nowrap text-muted-foreground">
            <th scope="col" className={cn(TH, 'pl-4')}>Store</th>
            <th scope="col" className={TH} title="Lines ready for the run, of every line the store has">
              Ready
            </th>
            <th scope="col" className={cn(TH, 'text-right')} title="Lines held out of the suggestions until their data is fixed">
              Needs data
            </th>
            <th scope="col" className={cn(TH, 'pr-4 text-right')} title="Units sold last year in the window, on ready lines">
              Sold last year
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const name = r.name ? titleName(r.name) : `Store ${r.storeCode}`;
            const share = r.lines ? r.ready / r.lines : 0;
            return (
              <Fragment key={r.storeCode}>
                {!r.inScope && (i === 0 || rows[i - 1].inScope) && (
                  <tr className="border-b border-border/60 bg-muted/30">
                    <th scope="colgroup" colSpan={4} className="py-2 pr-4 pl-4 text-left text-xs font-medium">
                      Out of scope <span className="font-normal text-muted-foreground">· not in this run</span>
                    </th>
                  </tr>
                )}
                <tr className="border-b border-border/60 transition-colors duration-150 last:border-b-0 hover:bg-muted/40">
                  <th scope="row" className={cn(TD, 'pl-4 text-left font-normal')}>
                    <button type="button" onClick={() => onPick(r.storeCode)} title={r.name ?? undefined} className="text-left underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                      <span className="font-medium">{name}</span> <span className="text-xs text-muted-foreground tabular-nums">{r.storeCode}</span>
                    </button>
                  </th>
                  <td className={cn(TD, 'whitespace-nowrap tabular-nums')}>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-[var(--status-good)]" style={{width: `${Math.round(share * 100)}%`}} />
                      </span>
                      <span>
                        <span className="font-semibold">{num(r.ready)}</span> <span className="text-muted-foreground">of {num(r.lines)}</span>
                      </span>
                    </span>
                  </td>
                  <td className={cn(TD, 'text-right tabular-nums')}>{num(r.held)}</td>
                  <td className={cn(TD, 'pr-4 text-right tabular-nums')}>{num(r.needUnits)}</td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}

function LineTable({rows, months, safety, store, asOf}: {rows: RestockViewData['lines']; months: string[]; safety: Set<string>; store: string | null; asOf: string | null}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-y border-border bg-muted/40 text-left text-xs whitespace-nowrap text-muted-foreground">
            <th className={cn(TH, 'pl-4')}>Product</th>
            {months.map((m) => (
              <th key={m} className={cn(TH, 'text-right')} title={safety.has(m) ? 'Also the safety month' : undefined}>
                {monthLabel(m, {month: 'short', year: '2-digit'})}
              </th>
            ))}
            <th className={cn(TH, 'text-right')}>Need</th>
            <th className={cn(TH, 'text-right')}>Buffer</th>
            <th className={cn(TH, 'pr-4')}>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.itemCode} className="border-b border-border/60 transition-colors duration-150 last:border-b-0 hover:bg-muted/40">
              <td className={cn(TD, 'pl-4')}>
                <Link href={restockItemHref(l.itemCode, store, asOf)} className="underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                  <span className="font-medium">{l.name}</span> <span className="font-mono text-xs text-muted-foreground">{l.itemCode}</span>
                </Link>
              </td>
              {l.units.map((u, i) => (
                <td key={months[i]} className={cn(TD, 'text-right tabular-nums', u == null && 'text-muted-foreground')}>
                  {u == null ? 'Missing' : num(u)}
                </td>
              ))}
              <td className={cn(TD, 'text-right font-medium tabular-nums')}>{l.need == null ? '·' : num(l.need)}</td>
              <td className={cn(TD, 'text-right tabular-nums')}>{l.safety == null ? '·' : num(l.safety)}</td>
              <td className={cn(TD, 'pr-4')}>
                {l.holds.length ? (
                  <span className="flex flex-wrap gap-1">
                    {l.holds.map((h) => (
                      <span key={h} title={HOLD_LABEL[h].hint}>
                        <ToneChip tone={HOLD_LABEL[h].tone}>{HOLD_LABEL[h].label}</ToneChip>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-good)]">
                    <CheckCircle2 className="size-3.5" aria-hidden /> Ready
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FIELD =
  'h-9 w-full rounded-md border border-border bg-background px-2.5 text-sm tabular-nums outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60';

function RestockSettingsDialog({company, initial, onClose}: {company: string | null; initial: ForecastData['settings']; onClose: () => void}) {
  const router = useRouter();
  const [windowMonths, setWindow] = useState(String(initial.windowMonths));
  const [safetyMonths, setSafety] = useState(String(initial.safetyMonths));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const wn = Number(windowMonths);
  const sn = Number(safetyMonths);
  const valid = Number.isInteger(wn) && wn >= 1 && wn <= MAX_WINDOW_MONTHS && Number.isInteger(sn) && sn >= 0 && sn <= wn;
  const changed = wn !== initial.windowMonths || sn !== initial.safetyMonths;

  return (
    <Modal open onClose={onClose} title="Restock settings" description="How far ahead each run plans, from each store's own sales in last year's same months.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          setError(null);
          start(async () => {
            const res = await saveForecastSettingsAction({company, windowMonths: wn, safetyMonths: sn});
            if (!res.ok) return setError(res.error);
            router.refresh();
            onClose();
          });
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Months to cover</span>
            <input id="forecast-window" type="number" inputMode="numeric" min={1} max={MAX_WINDOW_MONTHS} value={windowMonths} onChange={(e) => setWindow(e.target.value)} className={FIELD} disabled={pending} />
            <span className="text-xs text-muted-foreground">Starting the month after the run.</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Buffer months</span>
            <input id="forecast-safety" type="number" inputMode="numeric" min={0} max={wn || MAX_WINDOW_MONTHS} value={safetyMonths} onChange={(e) => setSafety(e.target.value)} className={FIELD} disabled={pending} />
            <span className="text-xs text-muted-foreground">Last year&apos;s final months of the window.</span>
          </label>
        </div>
        {!valid && <p className="text-sm text-destructive">Cover 1 to {MAX_WINDOW_MONTHS} months; safety can&apos;t be longer than that.</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !valid || !changed}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
