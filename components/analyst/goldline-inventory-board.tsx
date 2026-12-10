'use client';

// Goldline Inventory: counts and forecast in one board (like Zoomy's Inventory): how many each store needs and
// when it runs out. One store, or all stores added up. Row → product page; ⋯ → ship / price / hide.
// Dec 10 (owner): no warehouse stock, production days or delivery days. They were placeholders nobody filled in, and
// Coop only tracks whether each store has enough to sustain itself.

import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {Fragment, useMemo, useRef, useState, useTransition} from 'react';
import {LAND_MS, reducedMotion, useSlideUp, workMinimum} from '@/components/analyst/leaving';
import {ToastStack, useToasts} from '@/components/analyst/toast-stack';
import {useListParams, useReturnTrip} from '@/components/analyst/back-nav';
import Link from 'next/link';
import {StepStrip} from '@/components/analyst/step-strip';
import {restockItemHref} from '@/src/goldline-restock-item';
import {PageHeader} from '@/components/analyst/page-header';
import type {StockJobs} from '@/src/goldline-steps';
import {useRouter} from 'next/navigation';
import {Menu} from '@base-ui/react/menu';
import {Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Eye, EyeOff, FileText, MoreHorizontal, Package, PackageMinus, Pencil, Search, Star, Tag, Truck, Upload, X} from 'lucide-react';
import type {BoardFocus, BoardRow, BoardSummary, Shipment} from '@/src/goldline-supply';
import {inFocus, lastsLabel, sortRank} from '@/src/goldline-supply';
import {tint, toneVar} from '@/components/analyst/goldline-flags';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {Card, CardContent} from '@/components/ui/card';
import {Hint} from '@/components/analyst/goldline-combo-chart';
import {Tooltip} from '@base-ui/react/tooltip';
import {Button, buttonVariants} from '@/components/ui/button';
import {fmtDay, MOVEMENT_STATUS, peso, StorePicker, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {NumberDialog, priceSubmit, ShipmentDialog, type ShipTarget} from '@/components/analyst/goldline-supply-dialogs';
import {cancelShipmentAction, setHiddenAction, setRetiredAction} from '@/app/stock/actions';
import {ResultChip, SavingChip} from '@/components/analyst/result-chip';
import {cn} from '@/lib/utils';
import {InfoTip} from '@/components/analyst/info-tip';
import {stockPeso, GL_PAGE, GL_SCROLL_ROW_MOBILE, titleName} from '@/src/goldline-ui';
import {CODE, Exception, Figure, TableScroll, TodoChip} from '@/components/analyst/table-parts';

export type BoardViewData = {
  company: string | null;
  canEdit: boolean;
  storeScoped: boolean;
  stores: Array<{code: string; name: string | null}>;
  store: string | null; // null = all stores
  rows: BoardRow[];
  summary: BoardSummary;
  productLines: string[];
  shipments: Shipment[]; // in transit, for the stores in view
  today: string;
  currentMonth: string;
  count: {
    latestEnd: string | null;
    consultant: string | null;
    committedAt: string | null;
    sources: Array<{uploadId: string; filename: string; page: number | null}>;
    missingPages: number[];
  } | null;
  pendingReview: number;
  /** Count › Decide › Ship › Receive counts (the strip under the title). */
  jobs: StockJobs;
  /** Products with a Restock suggestion waiting for a decision (this store, or any store when all): their row says Decide. */
  decideItems: string[];
  shipItems: string[]; // approved on Restock, not on a purchase order yet
};

type SortKey = 'urgency' | 'product' | 'price' | 'onHand' | 'thisMonth' | 'lastMonth' | 'threeMonths' | 'lasts' | 'need' | 'shipBy';
type Filter = 'all' | 'action' | 'out' | 'healthy' | 'not_counted';
const FILTERS: readonly Filter[] = ['all', 'action', 'out', 'healthy', 'not_counted'];
const SORT_KEYS: readonly SortKey[] = ['urgency', 'product', 'price', 'onHand', 'thisMonth', 'lastMonth', 'threeMonths', 'lasts', 'need', 'shipBy'];
// The board's filters live in the URL (replaceState, so not Back steps): opening a product and
// coming back returns to the same filter, sort, search and page. Values at default stay out.
const BOARD_LIST = {filter: 'all', focus: '', line: '', q: '', hidden: '0', sort: 'urgency', dir: '1', page: '1'};

const STATUS_LABEL: Record<BoardRow['status'], {label: string; tone: string | null}> = {
  ...MOVEMENT_STATUS,
  not_moving: {label: 'Not moving', tone: null},
} as Record<BoardRow['status'], {label: string; tone: string | null}>;

const MENU_POPUP =
  'z-50 min-w-52 origin-[var(--transform-origin)] rounded-lg border bg-popover p-1 text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0';
const MENU_ITEM =
  'flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-muted';

const num = (v: number | null) => (v == null ? '—' : v.toLocaleString('en-US'));
const monthName = (key: string, d = 0) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + d, 1)).toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'});
};
const needsAction = (r: BoardRow) => r.status === 'out' || r.status === 'reorder' || (r.shipBy?.kind === 'now' && r.need > 0);
const shipRank = (r: BoardRow) => (r.shipBy == null ? '9999' : r.shipBy.kind === 'now' ? '0000' : r.shipBy.date);
// The row's job, as its To do cell shows it (same rule as TodoCell). The To do sort groups rows by it
// (stock tables audit, Dec 9): Ship now first, then a ship-by date, then nothing to ship.
// "Ship now" with an amount to send is the Ship now tile (inFocus 'shipNow'), so the first group's
// count matches the tile; an out-of-stock product with no amount worked out also reads Ship now in its
// To do cell, and gets its own group so the two counts never disagree on screen.
type Job = 'now' | 'out' | 'by' | 'none';
const jobOf = (r: BoardRow): Job =>
  r.shipBy == null || (!r.need && !(r.shipBy.kind === 'now' && r.status === 'out')) ? 'none' : r.shipBy.kind !== 'now' ? 'by' : r.need > 0 ? 'now' : 'out';
const JOB_RANK: Record<Job, number> = {now: 0, out: 1, by: 2, none: 3};
const JOB_GROUP: Record<Job, {label: string; why: string; tone: string}> = {
  now: {label: 'Send today', why: 'out, or running out today', tone: 'var(--primary)'}, // a job: forest, like its pill (Dec 10)
  out: {label: 'Out of stock, send today', why: 'no amount to send worked out yet', tone: 'var(--status-crit)'},
  by: {label: 'Send by a date', why: 'earliest first', tone: 'var(--status-warn)'},
  none: {label: 'Nothing to send', why: 'enough stock, or not enough data yet', tone: 'var(--muted-foreground)'},
};

function sortRows(rows: BoardRow[], key: SortKey, dir: 1 | -1): BoardRow[] {
  const val = (r: BoardRow): number | string => {
    switch (key) {
      case 'urgency':
        return `${JOB_RANK[jobOf(r)]}|${sortRank(r.status)}|${shipRank(r)}`;
      case 'product':
        return `${r.productLine ?? ''} ${r.name}`.toLowerCase();
      case 'price':
        return r.price ?? -1;
      case 'onHand':
        return r.onHand ?? -1;
      case 'thisMonth':
        return r.thisMonth ?? -1;
      case 'lastMonth':
        return r.lastMonth ?? -1;
      case 'threeMonths':
        return r.threeMonths ?? -1;
      case 'lasts':
        return r.coverDays == null ? Number.MAX_VALUE : Number.isFinite(r.coverDays) ? r.coverDays : Number.MAX_VALUE / 2;
      case 'need':
        return r.need;
      case 'shipBy':
        return shipRank(r);
    }
  };
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return c * dir || a.name.localeCompare(b.name);
  });
}

export function GoldlineInventoryBoard({data}: {data: BoardViewData}) {
  const router = useRouter();
  const {rows, summary, store, today} = data;
  const [lp, setLp] = useListParams(BOARD_LIST);
  const {leave} = useReturnTrip('stock');
  const filter: Filter = FILTERS.find((f) => f === lp.filter) ?? 'all';
  // A summary tile picked as the table's filter (click it again to clear). Picking one resets
  // the status segments to All so the two never stack into an empty table.
  const focus: BoardFocus | null = Object.hasOwn(FOCUS_META, lp.focus) ? (lp.focus as BoardFocus) : null;
  const tableRef = useRef<HTMLDivElement>(null);
  const line = lp.line;
  const query = lp.q;
  const showHidden = lp.hidden === '1';
  const sort: {key: SortKey; dir: 1 | -1} = {key: SORT_KEYS.find((k) => k === lp.sort) ?? 'urgency', dir: lp.dir === '-1' ? -1 : 1};
  const page = Math.max(1, Number.parseInt(lp.page, 10) || 1);
  const setPage = (n: number) => setLp({page: String(n)});
  const [pageSize, setPageSize] = usePageSize('inventory-board');
  const [ship, setShip] = useState<ShipTarget | null>(null);
  const [priceEdit, setPriceEdit] = useState<BoardRow | null>(null);
  const [, startHide] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const companyWide = data.canEdit && !data.storeScoped;
  const decideSet = useMemo(() => new Set(data.decideItems), [data.decideItems]);
  const shipSet = useMemo(() => new Set(data.shipItems), [data.shipItems]);

  const hiddenCount = rows.filter((r) => r.hidden).length;
  const visible = useMemo(() => rows.filter((r) => showHidden || !r.hidden), [rows, showHidden]);
  const counts = {
    all: visible.length,
    action: visible.filter((r) => needsAction(r)).length,
    out: visible.filter((r) => r.status === 'out').length,
    healthy: visible.filter((r) => r.status === 'healthy').length,
    not_counted: visible.filter((r) => r.status === 'not_counted' || r.status === 'no_history').length,
  };
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortRows(
      visible.filter(
        (r) =>
          (filter === 'all' ||
            (filter === 'action' && needsAction(r)) ||
            (filter === 'out' && r.status === 'out') ||
            (filter === 'healthy' && r.status === 'healthy') ||
            (filter === 'not_counted' && (r.status === 'not_counted' || r.status === 'no_history'))) &&
          (!focus || inFocus(r, focus, today)) &&
          (!line || r.productLine === line) &&
          (!q || r.itemCode.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || (r.productLine ?? '').toLowerCase().includes(q)),
      ),
      sort.key,
      sort.dir,
    );
  }, [visible, filter, focus, line, query, sort, today]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  // Hide / Retire (Dec 10 motion pass): the row shows it's working, lands with what happened, and, when hiding takes it
  // off the board, fades while the rows below glide up. A toast says so, with Undo. (Was an inline note and a jump.)
  const add = (set: (f: (s: Set<string>) => Set<string>) => void, k: string) => set((s) => new Set([...s, k]));
  const drop = (set: (f: (s: Set<string>) => Set<string>) => void, k: string) => set((s) => new Set([...s].filter((x) => x !== k)));
  const [rowWorking, setRowWorking] = useState<Set<string>>(new Set());
  const [rowLanded, setRowLanded] = useState<Map<string, string>>(new Map());
  const [rowFading, setRowFading] = useState<Set<string>>(new Set());
  const [rowGone, setRowGone] = useState<Set<string>>(new Set());
  const [rowsSeen, setRowsSeen] = useState(rows);
  if (rowsSeen !== rows) {
    setRowsSeen(rows);
    setRowGone(new Set());
  }
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const cardsRef = useRef<HTMLUListElement>(null);
  const armBody = useSlideUp(bodyRef, 260);
  const armCards = useSlideUp(cardsRef, 260);
  const {toasts, push: toast, dismiss} = useToasts();
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize).filter((r) => !rowGone.has(r.itemCode));
  // Under the To do sort, a header row opens each job's run of rows, and again at the top of a page
  // that continues one, so the reason is said once instead of a red button on every row.
  const grouped = sort.key === 'urgency' && sort.dir === 1;
  const jobCounts = useMemo(() => {
    const c: Record<Job, number> = {now: 0, out: 0, by: 0, none: 0};
    for (const r of filtered) c[jobOf(r)]++;
    return c;
  }, [filtered]);
  const groupAt = (i: number): Job | null => {
    if (!grouped) return null;
    const j = jobOf(pageRows[i]);
    return i === 0 || jobOf(pageRows[i - 1]) !== j ? j : null;
  };
  const continued = (i: number) => i === 0 && safePage > 1 && jobOf(filtered[(safePage - 1) * pageSize - 1]) === jobOf(pageRows[0]);

  function pickFocus(f: BoardFocus) {
    const next = focus === f ? null : f;
    setLp({focus: next ?? '', filter: 'all', page: '1'});
    if (next) tableRef.current?.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  }

  const setSortKey = (key: SortKey) => {
    const dir = sort.key === key ? sort.dir * -1 : key === 'product' || key === 'shipBy' || key === 'lasts' || key === 'urgency' ? 1 : -1;
    setLp({sort: key, dir: String(dir), page: '1'});
  };
  const productHref = (r: BoardRow) => `/stock/${encodeURIComponent(r.itemCode)}${store ? `?store=${encodeURIComponent(store)}` : ''}`;
  const itemOptions = useMemo(
    () =>
      rows
        .filter((r) => !r.hidden)
        .map((r) => ({code: r.itemCode, label: `${r.productLine ? `${r.productLine} · ` : ''}${r.name} (${r.itemCode})`}))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [rows],
  );
  const storeName = (code: string) => data.stores.find((s) => s.code === code)?.name ?? null;


  function rowAction(r: BoardRow, run: () => Promise<{ok: true} | {ok: false; error: string}>, outcome: {chip: string; leaves: boolean; text: string; undo: () => void}) {
    const k = r.itemCode;
    add(setRowWorking, k);
    const t0 = performance.now();
    startHide(async () => {
      const res = await run();
      await workMinimum(t0);
      drop(setRowWorking, k);
      if (!res.ok) return setNotice(res.error);
      setNotice(null);
      setRowLanded((m) => new Map([...m, [k, outcome.chip]]));
      if (!reducedMotion()) await new Promise((x) => setTimeout(x, LAND_MS));
      if (outcome.leaves) {
        add(setRowFading, k);
        if (!reducedMotion()) await new Promise((x) => setTimeout(x, 200));
        armBody();
        armCards();
        add(setRowGone, k);
      }
      setRowLanded((m) => new Map([...m].filter(([x]) => x !== k)));
      drop(setRowFading, k);
      toast({kind: 'ok', text: outcome.text, action: {label: 'Undo', onClick: outcome.undo}});
      router.refresh();
    });
  }

  function toggleHidden(r: BoardRow) {
    const hiding = !r.hidden;
    rowAction(r, () => setHiddenAction({company: data.company, item: r.itemCode, hidden: hiding}), {
      chip: hiding ? 'Hidden' : 'Back on the board',
      leaves: hiding && !showHidden,
      text: hiding ? `${r.name} hidden. "Show hidden" brings it back into view.` : `${r.name} is back on the board.`,
      undo: () => startHide(async () => void (await setHiddenAction({company: data.company, item: r.itemCode, hidden: !hiding}), router.refresh())),
    });
  }

  function toggleRetired(r: BoardRow) {
    const retiring = !r.retired;
    rowAction(r, () => setRetiredAction({company: data.company, item: r.itemCode, retired: retiring}), {
      chip: retiring ? 'Retired' : 'Back in use',
      leaves: false,
      text: retiring ? `${r.name} retired: left out of SKU matching and restock.` : `${r.name} is back in matching and restock.`,
      undo: () => startHide(async () => void (await setRetiredAction({company: data.company, item: r.itemCode, retired: !retiring}), router.refresh())),
    });
  }

  const empty = data.stores.length === 0 || rows.length === 0;

  return (
    <div className={GL_PAGE}>
      {/* The shared page header (Dec 9 first-glance plan, P2): icon, title, one line, then the store
          picker and Record shipment as the one main button. */}
      <PageHeader
        icon={Package}
        title={
          <span className="inline-flex items-center gap-2">
            Inventory
            <InfoTip
              text="Each store's latest committed count, how fast it sells, and when it runs out."
            />
          </span>
        }
        subtitle={
          <>
            {data.count?.latestEnd
              ? [`Latest count ${fmtDay(data.count.latestEnd)}`, data.count.consultant && `by ${data.count.consultant}`].filter(Boolean).join(' · ')
              : store
                ? 'No count yet for this store'
                : `What every store holds, from its latest count · ${data.stores.length} stores`}
          </>
        }
        actions={
          <>
            {data.stores.length > 0 && <StorePicker stores={data.stores} value={store} allLabel={data.stores.length > 1 ? `All stores (${data.stores.length})` : undefined} />}
            {data.canEdit && (
              <Button onClick={() => setShip({store, item: null})} disabled={empty}>
                <Truck className="size-4" /> Record shipment
              </Button>
            )}
          </>
        }
      />
      <StepStrip page="inventory" jobs={data.jobs} />

      {empty ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
            <Package className="size-5" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-medium">No counts yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">Upload a store&apos;s inventory form and commit it. Each product then shows its stock, sales pace and when to ship.</p>
          </div>
          {data.canEdit && (
            <Link href="/uploads" className={cn(buttonVariants({size: 'sm'}), 'mt-1')}>
              <Upload className="size-4" /> Upload a scan
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Pills, not tiles (Dec 9 first-glance plan, P2): the same four numbers in one row, about 150px less
              height, each explaining itself with a real product; the stock value is one quiet line beside them. */}
          <JobPills
            pills={[
              {focus: 'shipNow', value: summary.shipNow, tone: 'crit', color: SEND_JOB, icon: Truck, why: 'Out, or running out today, and the store needs more.'},
              {focus: 'reorder', value: summary.reorder, tone: 'warn', why: `${num(summary.out)} out, the rest under about 10 days left.`},
              {focus: 'out', value: summary.out, tone: 'crit', why: 'Counted at zero in the latest count. Send these first.'},
            ]}
            rows={visible}
            today={today}
            focus={focus}
            onPick={pickFocus}
            all={!store}
          >
            <ValueLine rows={visible} summary={summary} />
          </JobPills>


          {data.count && (data.count.sources.length > 0 || data.count.missingPages.length > 0) && (
            <section aria-label="Source scans" className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
              <span className="text-muted-foreground">Latest count from:</span>
              {data.count.sources.map((s) => (
                <Link
                  key={s.uploadId}
                  href={`/uploads/${s.uploadId}`}
                  className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border px-2.5 transition-colors hover:border-foreground/30 hover:bg-muted"
                  title={s.filename}
                >
                  <FileText className="size-3 text-muted-foreground" aria-hidden />
                  {s.page ? `Page ${s.page}` : 'Scan'}
                </Link>
              ))}
              {data.count.missingPages.length > 0 && data.count.missingPages.length < 5 && (
                <span className="text-muted-foreground">Not in yet: page {data.count.missingPages.join(', ')}</span>
              )}
            </section>
          )}

          <div ref={tableRef} className="scroll-mt-20">
          <Card className="py-0">
            <CardContent className="flex flex-col gap-3 px-0 pt-4 pb-3">
              {focus && (
                <div className="flex flex-wrap items-center gap-2 px-4 text-sm">
                  <span className="text-muted-foreground">Showing only</span>
                  <button
                    type="button"
                    onClick={() => setLp({focus: ''})}
                    aria-label={`Clear the ${FOCUS_META[focus].label} filter`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-full border px-3 font-medium outline-none transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]"
                    style={{borderColor: focusMix(focus, 45), background: focusMix(focus, 10)}}
                  >
                    {FOCUS_META[focus].label}
                    <span className="text-muted-foreground tabular-nums">{filtered.length}</span>
                    <X aria-hidden className="size-3.5 text-muted-foreground" />
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 px-4">
<div className={GL_SCROLL_ROW_MOBILE}>
                <SegmentedControl<Filter> pill
                  ariaLabel="Filter by status"
                  value={filter}
                  onChange={(v) => {
                    setLp({filter: v, focus: '', page: '1'});
                  }}
                  options={[
                    {value: 'all', label: 'All', count: counts.all, hint: 'Every product on the board, whatever its stock.'},
                    {
                      value: 'action',
                      label: 'Needs action',
                      count: counts.action,
                      dot: 'var(--status-warn)',
                      hint: 'Out of stock, under 10 days of stock left, or due to ship now. Start here.',
                    },
                    {value: 'out', label: 'Out', count: counts.out, dot: 'var(--status-crit)', hint: 'Counted at zero in the latest count. Deliver these first.'},
                    {
                      value: 'healthy',
                      label: 'Healthy',
                      count: counts.healthy,
                      dot: 'var(--status-good)',
                      hint: 'Enough stock to last past the next count. Nothing to do.',
                    },
                    {
                      value: 'not_counted',
                      label: 'Not enough data',
                      count: counts.not_counted,
                      dot: 'var(--muted-foreground)',
                      hint: 'Not counted yet, or too few counts to tell how fast it sells.',
                    },
                  ]}
                />
                </div>
                <SearchableSelect
                  ariaLabel="Product line"
                  value={line}
                  options={[{value: '', label: 'All product lines'}, ...data.productLines.map((l) => ({value: l, label: l}))]}
                  placeholder="All product lines"
                  searchPlaceholder="Product line"
                  className="h-8 w-56 py-0 max-sm:w-full"
                  onChange={(v) => setLp({line: v, page: '1'})}
                />
                {hiddenCount > 0 && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <input type="checkbox" checked={showHidden} onChange={(e) => setLp({hidden: e.target.checked ? '1' : '0'})} className="size-3.5 accent-[var(--primary)]" />
                    Show hidden ({hiddenCount})
                  </label>
                )}
                <div className="relative ml-auto min-w-[12rem] max-md:w-full">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => {
                      setLp({q: e.target.value, page: '1'});
                    }}
                    placeholder="Search product or code…"
                    aria-label="Search products"
                    className="h-8 w-full rounded-md border border-border bg-background pr-7 pl-8 text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                  />
                  {query && (
                    <button type="button" aria-label="Clear search" onClick={() => setLp({q: '', page: '1'})} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {notice && (
                <p role="status" className="mx-4 flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-1.5 text-xs">
                  {notice}
                  <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="text-muted-foreground hover:text-foreground">
                    <X className="size-3.5" />
                  </button>
                </p>
              )}

              {pageRows.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">No products match.</p>
              ) : (
                <>
                  {/* Desktop table */}
                  <TableScroll label="Products" className="max-md:hidden">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-y border-border bg-muted/40 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
                          <Th k="product" sort={sort} onSort={setSortKey} className="pl-4">Product</Th>
                          <Th k="price" sort={sort} onSort={setSortKey} right>Price</Th>
                          <Th k="onHand" sort={sort} onSort={setSortKey} right title="Back room (stockroom + drawer) · on display">On hand</Th>
                          <Th k="threeMonths" sort={sort} onSort={setSortKey} right title="Sold over the last 3 months. Hover a row for each month.">
                            Sold, 3 months
                          </Th>
                          <Th k="urgency" sort={sort} onSort={setSortKey} title="What to do next, most urgent first">To do</Th>
                          <th scope="col" className="w-10 py-2 pr-3"><span className="sr-only">More actions</span></th>
                        </tr>
                      </thead>
                      <tbody ref={bodyRef}>
                        {pageRows.map((r, i) => (
                          <Fragment key={r.itemCode}>
                          {groupAt(i) && <GroupRow flipKey={`g-${groupAt(i)}`} job={groupAt(i) as Job} count={jobCounts[groupAt(i) as Job]} continued={continued(i)} colSpan={6} />}
                          <tr
                            data-kept-id={r.itemCode}
                            data-flip-key={r.itemCode}
                            className={cn(
                              'group/row relative border-b border-border/60 transition-[background-color,opacity] duration-200 last:border-b-0 hover:bg-muted/40 has-[a[data-row]:focus-visible]:bg-muted/40 motion-reduce:transition-none',
                              r.hidden && 'opacity-55',
                              rowWorking.has(r.itemCode) && 'pointer-events-none opacity-60',
                              rowFading.has(r.itemCode) && 'pointer-events-none opacity-0',
                            )}
                          >
                            <th scope="row" className="max-w-[20rem] py-3.5 pr-3 pl-4 text-left font-normal">
                              <span className="flex items-center gap-1.5">
                                <Link
                                  data-row
                                  href={productHref(r)}
                                  onClick={() => leave(r.itemCode, productHref(r))}
                                  className="truncate font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                                >
                                  {r.name}
                                </Link>
                                {r.bestseller && <Star aria-label="Bestseller" className="size-3.5 shrink-0 fill-current" style={{color: 'var(--status-warn)'}} />}
                                {r.pulledOut.length > 0 && (
                                  <span
                                    className="relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-medium"
                                    style={{color: 'var(--status-warn)', background: 'color-mix(in oklab, var(--status-warn) 12%, transparent)'}}
                                    title={`Marked for pull out on the latest form: ${r.pulledOut.map((p) => `${p.storeName ?? `Store ${p.storeCode}`}${p.qty != null ? ` (${p.qty})` : ''}`).join('; ')}. Still counted and valued; restock treats it as leaving.`}
                                  >
                                    <PackageMinus aria-hidden className="size-3" /> Pull out
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                <span className={CODE}>{r.itemCode}</span>
                                {r.productLine ? ` · ${r.productLine}` : ''}
                                {r.hidden ? ' · hidden' : ''}
                                {r.retired ? ' · retired' : ''}
                              </span>
                              <StockLine r={r} all={!store} />
                            </th>
                            <td className="py-3.5 pr-3 text-right text-xs tabular-nums">
                              <PriceCell r={r} single={Boolean(store)} />
                            </td>
                            <td className="py-3.5 pr-3 text-right whitespace-nowrap">
                              {/* The split was an unlabelled "80 · —" explained only in the footnote (Dec 9). */}
                              <Figure className="text-xs" sub={r.onHand != null ? <span title="Back room (stockroom + drawer) · on display">{num(r.backRoom)} back · {num(r.display)} shelf</span> : null}>
                                {num(r.onHand)}
                              </Figure>
                            </td>
                            <td className="py-3.5 pr-3 text-right whitespace-nowrap">
                              {/* The 3-month figure leads (it's what the bars show); the two months sit under it (Dec 9). */}
                              <span className="inline-flex items-center gap-2 text-xs tabular-nums" title={`${monthName(data.currentMonth)} ${num(r.thisMonth)} · ${monthName(data.currentMonth, -1)} ${num(r.lastMonth)}`}>
                                {num(r.threeMonths)}
                                <Trend values={r.trend} />
                              </span>
                            </td>
                            <td className="py-3.5 pr-3 whitespace-nowrap">
                              {rowLanded.has(r.itemCode) ? <ResultChip>{rowLanded.get(r.itemCode)}</ResultChip> : rowWorking.has(r.itemCode) ? <SavingChip /> : <TodoCell r={r} canEdit={data.canEdit} onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})} decideHref={decideSet.has(r.itemCode) ? restockItemHref(r.itemCode, store) : null} shipHref={shipSet.has(r.itemCode) ? restockShipHref(store) : null} />}
                            </td>
                            <td className="relative z-10 py-3.5 pr-3">
                              <RowMenu
                                r={r}
                                href={productHref(r)}
                                canEdit={data.canEdit}
                                companyWide={companyWide}
                                onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})}
                                onPrice={() => setPriceEdit(r)}
                                onHide={() => toggleHidden(r)}
                                onRetire={() => toggleRetired(r)}
                              />
                            </td>
                          </tr>
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </TableScroll>

                  {/* Mobile cards */}
                  <ul ref={cardsRef} className="flex flex-col divide-y divide-border border-y border-border md:hidden">
                    {pageRows.map((r, i) => (
                      <Fragment key={r.itemCode}>
                      {groupAt(i) && (
                        <li className="bg-muted/30 px-4 py-2 text-xs">
                          <GroupLabel job={groupAt(i) as Job} count={jobCounts[groupAt(i) as Job]} continued={continued(i)} />
                        </li>
                      )}
                      <li data-kept-id={r.itemCode} data-flip-key={r.itemCode} className={cn('relative flex flex-col gap-2 px-4 py-3 transition-opacity duration-200', r.hidden && 'opacity-55', rowWorking.has(r.itemCode) && 'pointer-events-none opacity-60', rowFading.has(r.itemCode) && 'pointer-events-none opacity-0')}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link data-row href={productHref(r)} onClick={() => leave(r.itemCode, productHref(r))} className="font-medium outline-none after:absolute after:inset-0 after:content-['']">
                              {r.name}
                            </Link>
                            <span className={cn(CODE, 'block truncate')}>
                              {r.itemCode}
                              {r.productLine ? ` · ${r.productLine}` : ''}
                            </span>
                            <StockLine r={r} all={!store} />
                          </div>
                          <div className="relative z-10 flex items-center gap-1">
                            {rowLanded.has(r.itemCode) ? <ResultChip>{rowLanded.get(r.itemCode)}</ResultChip> : rowWorking.has(r.itemCode) ? <SavingChip /> : <TodoCell r={r} canEdit={data.canEdit} onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})} decideHref={decideSet.has(r.itemCode) ? restockItemHref(r.itemCode, store) : null} shipHref={shipSet.has(r.itemCode) ? restockShipHref(store) : null} />}
                            <RowMenu
                              r={r}
                              href={productHref(r)}
                              canEdit={data.canEdit}
                              companyWide={companyWide}
                              onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})}
                              onPrice={() => setPriceEdit(r)}
                              onHide={() => toggleHidden(r)}
                              onRetire={() => toggleRetired(r)}
                            />
                          </div>
                        </div>
                        {/* Three numbers a card (Dec 9): Need read "—" on every card and Price rarely drives the job;
                            both, and the month split, stay on the product page. */}
                        <dl className="grid grid-cols-3 gap-x-3 gap-y-1.5 text-xs">
                          <Stat k="On hand" v={num(r.onHand)} />
                          <Stat k="Sold, 3 mo" v={num(r.threeMonths)} />
                          <Stat k={monthName(data.currentMonth)} v={num(r.thisMonth)} />
                        </dl>
                      </li>
                      </Fragment>
                    ))}
                  </ul>
                </>
              )}
              <PagerBar
                page={safePage}
                pageCount={pageCount}
                total={filtered.length}
                size={pageSize}
                onPage={setPage}
                onSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                noun={filtered.length === 1 ? 'product' : 'products'}
                label="Product pages"
                className="px-4"
              />
            </CardContent>
          </Card>
          </div>

          {data.shipments.length > 0 && (
            <OnTheWay
              shipments={data.shipments}
              rows={rows}
              storeName={storeName}
              company={data.company}
              canEdit={data.canEdit}
              today={today}
              onCancelled={(text) => toast({kind: 'ok', text})}
            />
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">
            On hand is the latest count (back room = stockroom + drawer · on display). Sold per month is estimated from consecutive counts (or the sales
            report once a product&apos;s POS SKU is linked. <span className="font-medium text-foreground">Need</span> tops each store up to two cycles of
            cover, less anything on the way. <span className="font-medium text-foreground">Send by</span> is the day the store runs out. Dates use Philippine
            time.
          </p>
        </>
      )}

      {ship && (
        <ShipmentDialog
          key={`${ship.store}-${ship.item}`}
          company={data.company}
          open
          onClose={() => setShip(null)}
          initial={ship}
          stores={data.stores}
          items={itemOptions}
          onDone={(v) => {
            const name = rows.find((x) => x.itemCode === v.item)?.name ?? v.item;
            toast({
              kind: 'ok',
              text: `${v.qty} × ${name} recorded for ${storeName(v.store) ? titleName(storeName(v.store) as string) : `store ${v.store}`}. On the way until the store's next count.`,
              action: {label: 'Undo', onClick: () => startHide(async () => void (await cancelShipmentAction({company: data.company, id: v.id}), router.refresh()))},
            });
          }}
        />
      )}
      <ToastStack toasts={toasts} dismiss={dismiss} />
      {priceEdit && (
        <NumberDialog
          open
          onClose={() => setPriceEdit(null)}
          title="Change price"
          description={`${priceEdit.productLine ? `${priceEdit.productLine} · ` : ''}${priceEdit.name}. The change is logged.`}
          label="Price"
          prefix="₱"
          step={0.01}
          initial={priceEdit.price}
          submitLabel="Change price"
          onSubmit={priceSubmit(data.company, priceEdit.itemCode)}
        />
      )}
    </div>
  );
}

function Th({k, sort, onSort, children, right, className, title}: {k: SortKey; sort: {key: SortKey; dir: 1 | -1}; onSort: (k: SortKey) => void; children: React.ReactNode; right?: boolean; className?: string; title?: string}) {
  const active = sort.key === k;
  const Icon = !active ? ChevronsUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
  return (
    <th scope="col" className={cn('py-2 pr-3 font-medium', right && 'text-right', className)} aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} title={title}>
      <button type="button" onClick={() => onSort(k)} className={cn('inline-flex items-center gap-1 transition-colors hover:text-foreground', active && 'text-foreground')}>
        {children}
        <Icon className={cn('size-3', !active && 'opacity-50')} aria-hidden />
      </button>
    </th>
  );
}

/** Send today is a job, not a state (owner, Dec 10: it looked like Out of stock): forest, the action colour, with a
 *  truck. Running low and Out of stock are states and keep their status dots. */
const SEND_JOB = 'var(--primary)';
const FOCUS_META: Record<BoardFocus, {label: string; tone: 'warn' | 'crit'; color?: string}> = {
  reorder: {label: 'Running low', tone: 'warn'},
  out: {label: 'Out of stock', tone: 'crit'},
  shipNow: {label: 'Send today', tone: 'crit', color: SEND_JOB},
};
const focusMix = (f: BoardFocus, pct: number) => (FOCUS_META[f].color ? `color-mix(in oklab, ${FOCUS_META[f].color} ${pct}%, transparent)` : tint(FOCUS_META[f].tone, pct));

/**
 * The row's stock, said once under its name and only when it's unusual (table audit, Dec 3):
 * out, reorder or within a cycle in status ink, "Needs 2 counts" / "Not counted" quietly.
 * Healthy rows get no line. Replaces the Status and Lasts columns, which said "Out" twice.
 */
/** A job's header in the To do sort: what the rows below have in common, said once. */
function GroupLabel({job, count, continued}: {job: Job; count: number; continued: boolean}) {
  const g = JOB_GROUP[job];
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span aria-hidden className="size-1.5 rounded-full" style={{background: g.tone}} />
      <span className="font-medium">
        {g.label} · {num(count)}
      </span>
      <span className="text-muted-foreground">
        · {g.why}
        {continued && ', continued'}
      </span>
    </span>
  );
}
function GroupRow({job, count, continued, colSpan, flipKey}: {job: Job; count: number; continued: boolean; colSpan: number; flipKey?: string}) {
  return (
    <tr data-flip-key={flipKey} className="border-b border-border/60 bg-muted/30">
      <th scope="colgroup" colSpan={colSpan} className="py-2 pr-3 pl-4 text-left text-xs font-normal">
        <GroupLabel job={job} count={count} continued={continued} />
      </th>
    </tr>
  );
}

function StockLine({r, all}: {r: BoardRow; all: boolean}) {
  const lasts = lastsLabel(r.coverDays);
  const at = all && r.storesNeeding > 0 && r.storesCounted > 0 ? ` at ${r.storesNeeding} of ${r.storesCounted} ${r.storesCounted === 1 ? 'store' : 'stores'}` : '';
  const stores = '';
  // No arrival estimate (Dec 10): what's on the way counts until the store's next count records it.
  const transit = r.inTransit ? <span className="font-normal text-muted-foreground" title={`${r.inTransit.qty} on the way, until the store's next count records it`}> · +{r.inTransit.qty} on the way</span> : null;
  switch (r.status) {
    case 'out':
      return <Exception tone="var(--status-crit)">{at ? `Out${at}` : 'Out of stock'}{transit}</Exception>;
    case 'reorder':
      return <Exception tone="var(--status-warn)">Running low{at}{lasts && lasts !== 'not selling' ? `, lasts ${lasts}` : ''}{transit}</Exception>;
    case 'watch':
      return <Exception tone="var(--status-warn)">Within a cycle{lasts ? `, lasts ${lasts}` : ''}{transit}</Exception>;
    case 'not_moving':
      return <Exception tone="var(--status-warn)">Not selling{transit}</Exception>;
    case 'no_history':
      return <Exception>Needs 2 counts{transit}</Exception>;
    case 'not_counted':
      return <Exception>Not counted{transit}</Exception>;
    default:
      return transit ? <Exception>{transit}</Exception> : null;
  }
}

/**
 * The job, at the end of the row (Ship by used to say "Now" in orange on every out row). Ship now
 * when it should leave today and there is a need; a later deadline reads quietly as "Ship by Dec 4".
 */
/** Restock's Ship view (approved lines waiting for their purchase order), on this store when there is one. */
function restockShipHref(store: string | null) {
  return `/stock/restock?${store ? `store=${encodeURIComponent(store)}&` : ''}show=ready`;
}

function TodoCell({r, canEdit, onShip, decideHref, shipHref}: {r: BoardRow; canEdit: boolean; onShip: () => void; decideHref: string | null; shipHref: string | null}) {
  // Same rule the old Ship by column used: "now" shows when there's a need, or when it's already out.
  if (r.shipBy == null || (!r.need && !(r.shipBy.kind === 'now' && r.status === 'out'))) return null;
  if (r.shipBy.kind === 'now') {
    if (!canEdit) return <span className="text-xs font-medium text-[var(--status-crit)]">Send today</span>;
    // Restock already has a suggestion for it (Dec 10, owner: "What does Send differ from Restock's Check?"):
    // decide it there, so it goes through Ship (a purchase order) and shows up on Orders to receive.
    if (decideHref)
      return <TodoChip label="Decide" tone="var(--status-good)" href={decideHref} hint="Restock has a suggestion for this product waiting for your OK. Opens it there, so it ships on a purchase order and shows on Orders." srSuffix={r.name} />;
    // Approved on Restock, its order not made yet (Dec 10 QA stories): Send here would ship it twice.
    if (shipHref)
      return <TodoChip label="Ship" tone="var(--status-warn)" href={shipHref} hint="Approved on Restock, its purchase order isn't made yet. Opens the approved lines there, so Make purchase orders sends it." srSuffix={r.name} />;
    const hint = `${r.need ? `Records a shipment of ${r.need} to this store. ` : 'Out of stock. Records a shipment to this store. '}Restock has no suggestion for it, so this doesn't make a purchase order and won't show on Orders.`;
    // Quiet (Dec 9): Ship now sat filled on every row of page 1; the group header carries the colour.
    return <TodoChip quiet label="Send" tone="var(--status-crit)" hint={hint} onClick={onShip} srSuffix={r.name} />;
  }
  return <span className="text-xs text-muted-foreground tabular-nums">Send by {fmtDay(r.shipBy.date)}</span>;
}

function Trend({values}: {values: [number | null, number | null, number | null]}) {
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const none = values.every((v) => !v);
  return (
    <span className="flex h-5 items-end gap-0.5" aria-label={`Sold: ${values.map((v) => v ?? 'no data').join(', ')}`} role="img">
      {values.map((v, i) => (
        <span
          key={i}
          className={cn('w-1.5 rounded-sm', none || v == null ? 'bg-muted-foreground/25' : 'bg-[var(--status-good)]')}
          style={{height: `${v == null ? 12 : Math.max(12, (v / max) * 100)}%`, opacity: i === 2 ? 1 : 0.65}}
        />
      ))}
    </span>
  );
}


/**
 * The price cell (Nov 29). Normally the catalog price. When a store's latest form was committed at a
 * band price picked on the page review ("Use ₱150"), the cell flags it in amber so it's seen at once,
 * and still shows the catalog price. One store: the form's price leads ("₱150 · Form price", catalog
 * below). All stores: the catalog price leads, with "Form ₱150 · 1 store" (or "Form price · 3 stores"
 * when they differ); the tooltip names each store and its price.
 */
function PriceCell({r, single, align = 'end'}: {r: BoardRow; single: boolean; align?: 'start' | 'end'}) {
  const catalog = r.price == null ? '—' : peso(r.price);
  if (!r.formPrices.length) return <>{catalog}</>;
  const prices = [...new Set(r.formPrices.map((f) => f.price))];
  const one = prices.length === 1 ? prices[0] : null;
  const who = r.formPrices.map((f) => `${f.storeName ?? `Store ${f.storeCode}`} ${peso(f.price)}`).join('; ');
  const title = `Priced on the form: ${who}. Catalog price ${catalog}. ${single ? 'This store’s' : 'Those stores’'} stock is valued at the form’s price.`;
  const chip = (text: string) => (
    <span
      className="inline-flex items-center gap-1 rounded-full px-1.5 py-px font-sans text-[10.5px] font-medium whitespace-nowrap"
      style={{color: 'var(--status-warn)', background: 'color-mix(in oklab, var(--status-warn) 14%, transparent)'}}
    >
      <Tag className="size-2.5" aria-hidden />
      {text}
    </span>
  );
  return (
    <span className={cn('inline-flex flex-col gap-0.5', align === 'end' ? 'items-end' : 'items-start')} title={title}>
      {single && one != null ? (
        <>
          <span className="font-semibold" style={{color: 'var(--status-warn)'}}>
            {peso(one)}
          </span>
          {chip('Form price')}
          <span className="font-sans text-[10.5px] text-muted-foreground">catalog {catalog}</span>
        </>
      ) : (
        <>
          <span>{catalog}</span>
          {chip(one != null ? `Form ${peso(one)} · ${r.formPrices.length} ${r.formPrices.length === 1 ? 'store' : 'stores'}` : `Form price · ${r.formPrices.length} stores`)}
        </>
      )}
      <span className="sr-only">{title}</span>
    </span>
  );
}

function Stat({k, v, warn}: {k: string; v: string; warn?: boolean}) {
  return (
    <div className="flex flex-col">
      <dt className="text-[10.5px] text-muted-foreground">{k}</dt>
      <dd className={cn('font-mono tabular-nums', warn && 'font-semibold text-[var(--status-crit)]')}>{v}</dd>
    </div>
  );
}

function RowMenu({
  r,
  href,
  canEdit,
  companyWide,
  onShip,
  onPrice,
  onHide,
  onRetire,
}: {
  r: BoardRow;
  href: string;
  canEdit: boolean;
  companyWide: boolean;
  onShip: () => void;
  onPrice: () => void;
  onHide: () => void;
  onRetire: () => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`Actions for ${r.name}`} className="rounded-md p-1.5 text-muted-foreground transition-[background-color,color,opacity] hover:bg-muted hover:text-foreground focus-visible:opacity-100 data-[popup-open]:bg-muted data-[popup-open]:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100">
        <MoreHorizontal className="size-4" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4}>
          <Menu.Popup className={MENU_POPUP}>
            <Menu.Item className={MENU_ITEM} render={<Link href={href} />}>
              <Eye className="size-4 text-muted-foreground" /> View product page
            </Menu.Item>
            {canEdit && (
              <Menu.Item className={MENU_ITEM} onClick={onShip}>
                <Truck className="size-4 text-muted-foreground" /> Record shipment
              </Menu.Item>
            )}
            {companyWide && (
              <>
                <Menu.Item className={MENU_ITEM} onClick={onPrice}>
                  <Pencil className="size-4 text-muted-foreground" /> Change price
                </Menu.Item>
                <Menu.Separator className="my-1 h-px bg-border" />
                <Menu.Item className={MENU_ITEM} onClick={onHide}>
                  {r.hidden ? <Eye className="size-4 text-muted-foreground" /> : <EyeOff className="size-4 text-muted-foreground" />}
                  {r.hidden ? 'Show on the board' : 'Hide product'}
                </Menu.Item>
                <Menu.Item className={MENU_ITEM} onClick={onRetire}>
                  {r.retired ? <ArchiveRestore className="size-4 text-muted-foreground" /> : <Archive className="size-4 text-muted-foreground" />}
                  {r.retired ? 'Bring back (sold again)' : 'Retire product'}
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

// One row per shipment (stock tables audit, Dec 9): the list had a row per product, so a store and its
// two dates repeated 82 times for what were 3 shipments, each saying "due · awaiting count". A shipment
// is a store and the day it was sent; it opens to its lines. Normal waits read quietly; one that
// arrived more than half a month ago with no count since is the thing to see, in amber.
const STALE_DAYS = 15;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
type ShipmentGroup = {key: string; storeCode: string; shippedOn: string; firstArrives: string; lastArrives: string; units: number; lines: Shipment[]};

function OnTheWay({shipments, rows, storeName, company, canEdit, today, onCancelled}: {shipments: Shipment[]; rows: BoardRow[]; storeName: (c: string) => string | null; company: string | null; canEdit: boolean; today: string; onCancelled?: (text: string) => void}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('on-the-way');
  const nameOf = new Map(rows.map((r) => [r.itemCode, {line: r.productLine, name: r.name}]));
  const groups = useMemo(() => {
    const m = new Map<string, ShipmentGroup>();
    for (const s of shipments) {
      const key = `${s.storeCode}|${s.shippedOn}`;
      const g = m.get(key) ?? {key, storeCode: s.storeCode, shippedOn: s.shippedOn, firstArrives: s.arrivesOn, lastArrives: s.arrivesOn, units: 0, lines: []};
      g.units += s.qty;
      g.lines.push(s);
      if (s.arrivesOn < g.firstArrives) g.firstArrives = s.arrivesOn;
      if (s.arrivesOn > g.lastArrives) g.lastArrives = s.arrivesOn;
      m.set(key, g);
    }
    // Oldest first: the ones most likely to be stuck lead.
    return [...m.values()].sort((x, y) => x.lastArrives.localeCompare(y.lastArrives) || x.storeCode.localeCompare(y.storeCode, undefined, {numeric: true}));
  }, [shipments]);
  const units = groups.reduce((a, g) => a + g.units, 0);
  const pageCount = Math.max(1, Math.ceil(groups.length / pageSize));
  const at = Math.min(page, pageCount);
  const pageGroups = groups.slice((at - 1) * pageSize, at * pageSize);
  const toggle = (k: string) =>
    setOpenKeys((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const store = (code: string) => {
    const n = storeName(code);
    return n ? titleName(n) : `Store ${code}`;
  };

  return (
    <Card id="on-the-way" className="scroll-mt-20 py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4">
          <h2 id="on-the-way-title" className="flex items-center gap-2 font-heading text-base font-semibold">
            <Truck className="size-4 text-muted-foreground" aria-hidden /> On the way
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {num(groups.length)} {groups.length === 1 ? 'shipment' : 'shipments'} · {num(shipments.length)} {shipments.length === 1 ? 'line' : 'lines'} · {num(units)} units, until each store&apos;s next count records them
          </span>
        </div>
        {error && (
          <p role="alert" className="px-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <TableScroll labelledBy="on-the-way-title" className="mt-2">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-xs whitespace-nowrap text-muted-foreground">
                <th scope="col" className="py-2 pr-3 pl-4 font-medium">Shipment</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Products</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Units</th>
                <th scope="col" className="py-2 pr-4 font-medium">Sent</th>
              </tr>
            </thead>
            <tbody>
              {pageGroups.map((g) => {
                const isOpen = openKeys.has(g.key);
                // No delivery-time estimate (Dec 10): a shipment waits for the store's next count from the day it's sent.
                const since = daysBetween(g.shippedOn, today);
                const stale = since > STALE_DAYS;
                return (
                  <Fragment key={g.key}>
                    <tr className="border-b border-border/60 transition-colors duration-150 hover:bg-muted/35">
                      <th scope="row" className="py-2.5 pr-3 pl-4 text-left font-normal">
                        <button type="button" onClick={() => toggle(g.key)} aria-expanded={isOpen} className="group/ship inline-flex items-start gap-1.5 text-left outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">
                          <ChevronRight aria-hidden className={cn('mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none', isOpen && 'rotate-90')} />
                          <span>
                            <span className="font-medium underline-offset-4 group-hover/ship:underline">{store(g.storeCode)}</span> <span className="text-xs text-muted-foreground tabular-nums">{g.storeCode}</span>
                            {stale ? (
                              <Exception tone="var(--status-warn)">
                                Sent {num(since)} days ago, no count since
                              </Exception>
                            ) : (
                              <Exception>Counts in the store&apos;s next form</Exception>
                            )}
                          </span>
                        </button>
                      </th>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{num(g.lines.length)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{num(g.units)}</td>
                      <td className="py-2.5 pr-4 whitespace-nowrap tabular-nums">{fmtDay(g.shippedOn)}</td>
                    </tr>
                    {isOpen &&
                      g.lines.map((s) => {
                        const n = nameOf.get(s.itemCode);
                        return (
                          <tr key={s.id} className="border-b border-border/40 bg-muted/20 text-xs">
                            <th scope="row" className="py-2 pr-3 pl-10 text-left font-normal">
                              {n ? (
                                <>
                                  {n.line && <span className="text-muted-foreground">{n.line} · </span>}
                                  {n.name}
                                </>
                              ) : (
                                s.itemCode
                              )}
                            </th>
                            <td />
                            <td className="py-2 pr-3 text-right tabular-nums">{num(s.qty)}</td>
                            <td className="py-2 pr-4 text-right whitespace-nowrap">
                              {!s.received && canEdit && s.onPo && (
                                // p20: a purchase order's shipment comes back with Undo on Restock, which takes it off the order too.
                                <span className="inline-flex items-center gap-1 text-muted-foreground">
                                  On a PO
                                  <InfoTip text="This shipment is on a purchase order. To take it back, Undo its line on Restock, so it leaves the order too." />
                                </span>
                              )}
                              {!s.received &&
                                canEdit &&
                                !s.onPo &&
                                (confirm === s.id ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Button
                                      size="xs"
                                      variant="destructive"
                                      disabled={pending}
                                      onClick={() =>
                                        start(async () => {
                                          const res = await cancelShipmentAction({company, id: s.id});
                                          setConfirm(null);
                                          if (!res.ok) return setError(res.error);
                                          setError(null);
                                          onCancelled?.(`Shipment of ${s.qty} × ${n?.name ?? s.itemCode} to ${store(s.storeCode)} cancelled.`);
                                          router.refresh();
                                        })
                                      }
                                    >
                                      Cancel this line
                                    </Button>
                                    <Button size="xs" variant="ghost" onClick={() => setConfirm(null)}>
                                      Keep
                                    </Button>
                                  </span>
                                ) : (
                                  <Button size="xs" variant="ghost" onClick={() => setConfirm(s.id)} aria-label={`Cancel the shipment of ${n?.name ?? s.itemCode} to ${store(s.storeCode)}`}>
                                    Cancel…
                                  </Button>
                                ))}
                            </td>
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        {groups.length > pageSize && (
          <PagerBar
            page={at}
            pageCount={pageCount}
            total={groups.length}
            size={pageSize}
            onPage={setPage}
            onSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            noun={groups.length === 1 ? 'shipment' : 'shipments'}
            label="Shipment pages"
            className="px-4"
          />
        )}
      </CardContent>
    </Card>
  );
}

const pesoShort = stockPeso;

/**
 * What the stock is worth, and how much of it is moving (Dec 9, owner: the value strip "looks flat, and
 * users won't get much of value by looking at this on first glance"; moved above the job tiles). One
 * figure, then one bar of the same pesos split by how the stock is doing: selling, running low, not
 * moving, too new to tell. Each part explains itself on hover; selling and running low filter the table.
 */

type PillTone = 'warn' | 'crit';
/**
 * The board's jobs as one row of pills (Dec 9 first-glance plan, P2), replacing four tiles: a status dot,
 * the number and the job's plain name. Hover or focus says what it means with a real product from the
 * list; a click shows only those products (click again to clear). A pill at zero is quiet text.
 */
function JobPills({pills, rows, today, focus, onPick, all, children}: {
  pills: Array<{focus: BoardFocus; value: number; tone: PillTone; why: string; dot?: string; color?: string; icon?: typeof Truck}>;
  rows: BoardRow[];
  today: string;
  focus: BoardFocus | null;
  onPick: (f: BoardFocus) => void;
  all: boolean;
  children?: React.ReactNode;
}) {
  const example = (f: BoardFocus) => {
    const r = rows.find((x) => inFocus(x, f, today));
    if (!r) return null;
    const where = all && r.storesCounted > 1 && r.storesNeeding > 0 ? ` at ${r.storesNeeding} of ${r.storesCounted} stores` : '';
    return `Example: ${r.name}${r.status === 'out' ? ` is out of stock${where}` : where ? ` needs stock${where}` : ''}.`;
  };
  return (
    <Tooltip.Provider delay={250} closeDelay={60}>
      <section aria-label="What needs doing" className="flex flex-wrap items-center gap-2">
        {pills.map((p) => {
          const meta = FOCUS_META[p.focus];
          // A job pill (Send today) carries its own colour and an icon; states (Running low, Out of stock) keep a dot.
          const c = p.color ?? toneVar(p.tone);
          const mix = (pct: number) => `color-mix(in oklab, ${c} ${pct}%, transparent)`;
          const Icon = p.icon;
          const on = focus === p.focus;
          const live = p.value > 0;
          const ex = live ? example(p.focus) : null;
          return (
            <Hint key={p.focus} side="bottom" hint={<><b>{num(p.value)} {meta.label.toLowerCase()}.</b> {p.why}{ex ? <> {ex}</> : null}{live ? (on ? ' Click to show every product again.' : ' Click to show only these.') : ''}</>}>
              <button
                type="button"
                onClick={live ? () => onPick(p.focus) : undefined}
                aria-disabled={!live || undefined}
                aria-pressed={live ? on : undefined}
                className={cn(
                  'inline-flex h-8 items-center gap-2 rounded-full border px-3.5 text-sm outline-none transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring',
                  live
                    ? 'bg-card shadow-[var(--elev-1)] dark:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)] pointer-fine:hover:border-[var(--pill-b)] pointer-fine:hover:bg-[var(--pill-bg)] active:scale-[0.97] motion-reduce:active:scale-100'
                    : 'cursor-default border-transparent bg-[color-mix(in_oklab,var(--muted)_70%,transparent)] text-muted-foreground',
                )}
                style={{
                  ['--pill-b' as string]: mix(45),
                  ['--pill-bg' as string]: `color-mix(in oklab, ${c} 6%, var(--card))`,
                  ...(on ? {borderColor: mix(65), background: `color-mix(in oklab, ${c} 10%, var(--card))`} : {}),
                }}
              >
                {Icon ? (
                  <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={2.2} style={{color: live ? c : 'var(--muted-foreground)'}} />
                ) : (
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: live ? (p.dot ?? c) : 'var(--muted-foreground)'}} />
                )}
                <b className="font-semibold tabular-nums">{num(p.value)}</b>
                <span className={live ? 'text-muted-foreground' : undefined}>{meta.label}</span>
              </button>
            </Hint>
          );
        })}
        {children}
      </section>
    </Tooltip.Provider>
  );
}

/** The stock value as one quiet line beside the pills (Dec 9 plan, P2): what is on hand, and how much of it is running low. */
function ValueLine({rows, summary}: {rows: BoardRow[]; summary: BoardSummary}) {
  const live = rows.filter((r) => !r.hidden);
  const low = live.filter((r) => r.status === 'reorder').reduce((a, r) => a + r.stockValue, 0);
  const still = live.filter((r) => r.status === 'not_moving').reduce((a, r) => a + r.stockValue, 0);
  return (
    <Hint
      side="bottom"
      hint={
        <>
          <b>{peso(summary.stockValue)}</b> of stock on store shelves, at selling price. {peso(low)} of it is running low and {peso(still)} isn&apos;t selling.
          {summary.unpriced ? ` ${num(summary.unpriced)} ${summary.unpriced === 1 ? 'item has' : 'items have'} no price yet, so ${summary.unpriced === 1 ? "it isn't" : "they aren't"} counted.` : ''}
        </>
      }
    >
      <button type="button" className="ml-1 cursor-help rounded-md text-left text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="font-medium text-foreground tabular-nums">{pesoShort(summary.stockValue)}</span> on hand at selling price · {pesoShort(low)} of it running low
      </button>
    </Hint>
  );
}
