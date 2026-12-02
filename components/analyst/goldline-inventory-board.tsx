'use client';

// Goldline Inventory — counts and forecast in one board (like Zoomy's Inventory), plus
// the warehouse side: how many each store needs, what's in the warehouse, when to ship
// so it arrives in time, and when to produce more. One store, or all stores added up.
// Row → product page; ⋯ → ship / warehouse stock / price / hide.

import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {useMemo, useRef, useState, useTransition} from 'react';
import {useListParams, useReturnTrip} from '@/components/analyst/back-nav';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Menu} from '@base-ui/react/menu';
import {Archive, ArchiveRestore, ArrowDown, CalendarRange, ArrowUp, ChevronRight, ChevronsUpDown, Eye, EyeOff, Factory, FileText, Info, MoreHorizontal, Package, PackageMinus, PackageX, Pencil, RefreshCw, Search, Settings2, Star, Tag, Truck, Upload, Warehouse, X} from 'lucide-react';
import type {BoardFocus, BoardRow, BoardSummary, Shipment, SupplyConfig} from '@/src/goldline-supply';
import {inFocus, lastsLabel, sortRank} from '@/src/goldline-supply';
import {tint, toneVar} from '@/components/analyst/goldline-flags';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {SearchableSelect} from '@/components/analyst/searchable-select';
import {Card, CardContent} from '@/components/ui/card';
import {Button, buttonVariants} from '@/components/ui/button';
import {fmtDay, MOVEMENT_STATUS, peso, StorePicker, ToneChip} from '@/components/analyst/goldline-ops-shared';
import {NumberDialog, priceSubmit, ShipmentDialog, SupplySettingsDialog, warehouseSubmit, type ShipTarget} from '@/components/analyst/goldline-supply-dialogs';
import {cancelShipmentAction, setHiddenAction, setRetiredAction} from '@/app/stock/actions';
import {cn} from '@/lib/utils';
import {GL_PAGE, GL_SCROLL_ROW_MOBILE} from '@/src/goldline-ui';
import {Exception, TableScroll, TodoChip} from '@/components/analyst/table-parts';

export type BoardViewData = {
  company: string | null;
  canEdit: boolean;
  storeScoped: boolean;
  stores: Array<{code: string; name: string | null}>;
  store: string | null; // null = all stores
  rows: BoardRow[];
  summary: BoardSummary;
  config: SupplyConfig;
  productLines: string[];
  warehouse: Record<string, number>;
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
};

type SortKey = 'urgency' | 'product' | 'price' | 'onHand' | 'thisMonth' | 'lastMonth' | 'threeMonths' | 'lasts' | 'need' | 'warehouse' | 'shipBy';
type Filter = 'all' | 'action' | 'out' | 'healthy' | 'not_counted';
const FILTERS: readonly Filter[] = ['all', 'action', 'out', 'healthy', 'not_counted'];
const SORT_KEYS: readonly SortKey[] = ['urgency', 'product', 'price', 'onHand', 'thisMonth', 'lastMonth', 'threeMonths', 'lasts', 'need', 'warehouse', 'shipBy'];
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

const addDaysIso = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const num = (v: number | null) => (v == null ? '—' : v.toLocaleString('en-US'));
const monthName = (key: string, d = 0) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + d, 1)).toLocaleDateString('en-US', {month: 'short', timeZone: 'UTC'});
};
const needsAction = (r: BoardRow, warehouse: boolean) =>
  r.status === 'out' || r.status === 'reorder' || (r.shipBy?.kind === 'now' && r.need > 0) || (warehouse && (r.warehouseShort || r.produceBy?.kind === 'now'));
const shipRank = (r: BoardRow) => (r.shipBy == null ? '9999' : r.shipBy.kind === 'now' ? '0000' : r.shipBy.date);

function sortRows(rows: BoardRow[], key: SortKey, dir: 1 | -1): BoardRow[] {
  const val = (r: BoardRow): number | string => {
    switch (key) {
      case 'urgency':
        return `${sortRank(r.status)}|${shipRank(r)}`;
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
      case 'warehouse':
        return r.warehouse ?? -1;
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
  const {rows, summary, store, config, today} = data;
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
  const [whEdit, setWhEdit] = useState<BoardRow | null>(null);
  const [priceEdit, setPriceEdit] = useState<BoardRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [, startHide] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const companyWide = data.canEdit && !data.storeScoped;
  // The warehouse serves every store; a store-scoped role only sees its own stores' needs,
  // so warehouse-wide flags (short, produce by) would be wrong for it — not shown.
  const showWarehouse = !data.storeScoped;
  const transitDays = store ? (config.storeTransitDays[store] ?? config.defaultTransitDays) : 0;

  const hiddenCount = rows.filter((r) => r.hidden).length;
  const visible = useMemo(() => rows.filter((r) => showHidden || !r.hidden), [rows, showHidden]);
  const counts = {
    all: visible.length,
    action: visible.filter((r) => needsAction(r, showWarehouse)).length,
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
            (filter === 'action' && needsAction(r, showWarehouse)) ||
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
  }, [visible, filter, focus, line, query, sort, showWarehouse, today]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function pickFocus(f: BoardFocus) {
    const next = focus === f ? null : f;
    setLp({focus: next ?? '', filter: 'all', page: '1'});
    if (next) tableRef.current?.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  }
  const tile = (f: BoardFocus) => ({active: focus === f, onClick: () => pickFocus(f)});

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

  function toggleHidden(r: BoardRow) {
    startHide(async () => {
      const res = await setHiddenAction({company: data.company, item: r.itemCode, hidden: !r.hidden});
      setNotice(res.ok ? (r.hidden ? `${r.name} is back on the board.` : `${r.name} is hidden. Turn on “Show hidden” to see it.`) : res.error);
      router.refresh();
    });
  }

  function toggleRetired(r: BoardRow) {
    startHide(async () => {
      const res = await setRetiredAction({company: data.company, item: r.itemCode, retired: !r.retired});
      setNotice(res.ok ? (r.retired ? `${r.name} is back in matching and restock.` : `${r.name} is retired: left out of SKU matching and restock.`) : res.error);
      router.refresh();
    });
  }

  const empty = data.stores.length === 0 || rows.length === 0;

  return (
    <div className={GL_PAGE}>
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">Inventory</h1>
            <p className="text-sm text-muted-foreground">
              {data.count?.latestEnd
                ? [`Latest count ${fmtDay(data.count.latestEnd)}`, data.count.consultant && `by ${data.count.consultant}`].filter(Boolean).join(' · ')
                : store
                  ? 'No count yet for this store'
                  : `${data.stores.length} stores · each store's latest count`}
              {store && (
                <span>
                  {' · '}
                  {transitDays} {transitDays === 1 ? 'day' : 'days'} from the warehouse, sent today arrives ~{fmtDay(addDaysIso(today, transitDays))}
                </span>
              )}
            </p>
          </div>
          {data.stores.length > 0 && <StorePicker stores={data.stores} value={store} allLabel={data.stores.length > 1 ? `All stores (${data.stores.length})` : undefined} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={store ? `/stock/restock?store=${encodeURIComponent(store)}` : '/stock/restock'} className={buttonVariants({variant: 'outline', size: 'sm'})}>
            <CalendarRange className="size-4" /> Restock
          </Link>
          <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)} disabled={!data.canEdit}>
            <Settings2 className="size-4" /> Supply settings
          </Button>
          {data.canEdit && (
            <Button size="sm" onClick={() => setShip({store, item: null})} disabled={empty}>
              <Truck className="size-4" /> Record shipment
            </Button>
          )}
        </div>
      </header>

      {(data.pendingReview > 0 || config.isSample) && (
        <div className="flex flex-col gap-3">
          {data.pendingReview > 0 && (
            <Link
              href="/uploads?status=needs_review"
              className="group flex items-center justify-between gap-4 rounded-xl border border-[var(--b)] bg-[var(--bg)] px-5 py-4 outline-none transition-[background-color,border-color,transform] duration-150 ease-out hover:border-[var(--b-hover)] hover:bg-[var(--bg-hover)] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.995]"
              style={{['--b' as string]: tint('info', 30), ['--bg' as string]: tint('info', 6), ['--b-hover' as string]: tint('info', 50), ['--bg-hover' as string]: tint('info', 11)}}
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full" style={{background: tint('info', 16), color: toneVar('info')}}>
                  <Upload aria-hidden className="size-4" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium">
                    {data.pendingReview} {data.pendingReview === 1 ? 'scan is' : 'scans are'} waiting for review
                  </p>
                  <p className="text-sm text-muted-foreground">Open them to review. The numbers below update once they&apos;re committed.</p>
                </div>
              </div>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground transition-[color,transform] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          )}
          {config.isSample && (
            <p className="flex items-start gap-2.5 px-1 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-medium text-foreground">Warehouse stock and lead times are sample values</span> until the real figures are gathered. Edit them in{' '}
                <button type="button" onClick={() => setSettingsOpen(true)} className="font-medium text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground">
                  Supply settings
                </button>{' '}
                or a product&apos;s ⋯ menu.
              </span>
            </p>
          )}
        </div>
      )}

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
          <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryTile Icon={RefreshCw} tone="warn" value={summary.reorder} label="Reorder now" sub={`${summary.out} out, the rest under ~10 days`} {...tile('reorder')} />
            <SummaryTile Icon={Truck} tone="crit" value={summary.shipNow} label="Ship now" sub="Won't arrive in time if sent later" {...tile('shipNow')} />
            {showWarehouse ? (
              <>
                <SummaryTile Icon={Warehouse} tone="crit" value={summary.warehouseShort} label="Warehouse short" sub="Stores need more than it holds" {...tile('warehouseShort')} />
                <SummaryTile Icon={Factory} tone="warn" value={summary.produceSoon} label="Produce soon" sub="Start within 2 weeks to keep up" {...tile('produceSoon')} />
              </>
            ) : (
              <>
                <SummaryTile Icon={PackageX} tone="crit" value={summary.out} label="Out of stock" sub="Deliver first" {...tile('out')} />
                <SummaryTile Icon={Truck} tone="info" value={data.shipments.length} label="On the way" sub="Shipments not yet counted" onClick={() => document.getElementById('on-the-way')?.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'})} />
              </>
            )}
          </section>

          <dl className="flex flex-wrap gap-x-10 gap-y-3 rounded-xl bg-muted/40 px-5 py-4">
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">Stock on hand</dt>
              <dd className="font-heading text-lg font-semibold tabular-nums">₱{Math.round(summary.stockValue).toLocaleString('en-US')}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">Delivered in the latest count</dt>
              <dd className="font-heading text-lg font-semibold tabular-nums">
                ₱{Math.round(summary.deliveredValue).toLocaleString('en-US')}{' '}
                <span className="font-sans text-sm font-normal text-muted-foreground">{summary.deliveredUnits.toLocaleString('en-US')} units</span>
              </dd>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 self-end text-xs text-muted-foreground sm:ml-auto">
              <span>
                At selling price
                {summary.unpriced ? ` · ${summary.unpriced} counted item${summary.unpriced === 1 ? '' : 's'} without a price left out` : ''}
              </span>
              {summary.formPriced > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium"
                  style={{color: 'var(--status-warn)', background: 'color-mix(in oklab, var(--status-warn) 14%, transparent)'}}
                  title="A form picked a different price for these items (“Use ₱150” on the page review). Those stores' stock is valued at the form's price."
                >
                  <Tag className="size-3" aria-hidden />
                  {summary.formPriced} {summary.formPriced === 1 ? 'item' : 'items'} at a form price
                </span>
              )}
            </p>
          </dl>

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
                    style={{borderColor: tint(FOCUS_META[focus].tone, 45), background: tint(FOCUS_META[focus].tone, 10)}}
                  >
                    {FOCUS_META[focus].label}
                    <span className="text-muted-foreground tabular-nums">{filtered.length}</span>
                    <X aria-hidden className="size-3.5 text-muted-foreground" />
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 px-4">
<div className={GL_SCROLL_ROW_MOBILE}>
                <SegmentedControl<Filter>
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
                          <Th k="threeMonths" sort={sort} onSort={setSortKey} right title={`Sold in ${monthName(data.currentMonth)}, in ${monthName(data.currentMonth, -1)}, and over the last 3 months`}>
                            Sold {monthName(data.currentMonth)} · {monthName(data.currentMonth, -1)} · 3 mo
                          </Th>
                          {showWarehouse && (
                            <Th k="warehouse" sort={sort} onSort={setSortKey} right title="Units in the warehouse · when to start producing">
                              Warehouse
                            </Th>
                          )}
                          <Th k="urgency" sort={sort} onSort={setSortKey} title="What to do next, most urgent first">To do</Th>
                          <th scope="col" className="w-10 py-2 pr-3"><span className="sr-only">More actions</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((r) => (
                          <tr
                            key={r.itemCode}
                            data-kept-id={r.itemCode}
                            className={cn(
                              'relative border-b border-border/60 transition-colors duration-150 last:border-b-0 hover:bg-muted/40 has-[a[data-row]:focus-visible]:bg-muted/40',
                              r.hidden && 'opacity-55',
                            )}
                          >
                            <th scope="row" className="max-w-[20rem] py-2 pr-3 pl-4 text-left font-normal">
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
                              <span className="block truncate font-mono text-[11px] text-muted-foreground">
                                {r.itemCode}
                                {r.productLine ? ` · ${r.productLine}` : ''}
                                {r.hidden ? ' · hidden' : ''}
                                {r.retired ? ' · retired' : ''}
                              </span>
                              <StockLine r={r} all={!store} />
                            </th>
                            <td className="py-2 pr-3 text-right font-mono text-xs tabular-nums">
                              <PriceCell r={r} single={Boolean(store)} />
                            </td>
                            <td className="py-2 pr-3 text-right whitespace-nowrap">
                              <span className="block font-mono text-xs font-semibold tabular-nums">{num(r.onHand)}</span>
                              {r.onHand != null && (
                                <span className="block font-mono text-[10.5px] text-muted-foreground tabular-nums" title="back room · on display">
                                  {num(r.backRoom)} · {num(r.display)}
                                </span>
                              )}
                            </td>
                            <td className="py-2 pr-3 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                <span className="font-mono text-xs tabular-nums">
                                  {num(r.thisMonth)} <span className="text-muted-foreground">·</span> <span className="text-muted-foreground">{num(r.lastMonth)}</span>{' '}
                                  <span className="text-muted-foreground">·</span> <span className="font-semibold">{num(r.threeMonths)}</span>
                                </span>
                                <Trend values={r.trend} />
                              </span>
                            </td>
                            {showWarehouse && (
                              <td className="py-2 pr-3 text-right whitespace-nowrap">
                                <WarehouseCell r={r} />
                              </td>
                            )}
                            <td className="py-2 pr-3 whitespace-nowrap">
                              <TodoCell r={r} canEdit={data.canEdit} onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})} />
                            </td>
                            <td className="relative z-10 py-2 pr-3">
                              <RowMenu
                                r={r}
                                href={productHref(r)}
                                canEdit={data.canEdit}
                                companyWide={companyWide}
                                onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})}
                                onWarehouse={() => setWhEdit(r)}
                                onPrice={() => setPriceEdit(r)}
                                onHide={() => toggleHidden(r)}
                                onRetire={() => toggleRetired(r)}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableScroll>

                  {/* Mobile cards */}
                  <ul className="flex flex-col divide-y divide-border border-y border-border md:hidden">
                    {pageRows.map((r) => (
                      <li key={r.itemCode} data-kept-id={r.itemCode} className={cn('relative flex flex-col gap-2 px-4 py-3', r.hidden && 'opacity-55')}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link data-row href={productHref(r)} onClick={() => leave(r.itemCode, productHref(r))} className="font-medium outline-none after:absolute after:inset-0 after:content-['']">
                              {r.name}
                            </Link>
                            <span className="block truncate font-mono text-[11px] text-muted-foreground">
                              {r.itemCode}
                              {r.productLine ? ` · ${r.productLine}` : ''}
                            </span>
                            <StockLine r={r} all={!store} />
                          </div>
                          <div className="relative z-10 flex items-center gap-1">
                            <TodoCell r={r} canEdit={data.canEdit} onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})} />
                            <RowMenu
                              r={r}
                              href={productHref(r)}
                              canEdit={data.canEdit}
                              companyWide={companyWide}
                              onShip={() => setShip({store, item: r.itemCode, need: r.need || undefined})}
                              onWarehouse={() => setWhEdit(r)}
                              onPrice={() => setPriceEdit(r)}
                              onHide={() => toggleHidden(r)}
                              onRetire={() => toggleRetired(r)}
                            />
                          </div>
                        </div>
                        <dl className="grid grid-cols-4 gap-x-3 gap-y-1.5 text-xs">
                          <Stat k="On hand" v={num(r.onHand)} />
                          <Stat k={monthName(data.currentMonth)} v={num(r.thisMonth)} />
                          <Stat k="3 mo" v={num(r.threeMonths)} />
                          <Stat k="Need" v={r.need ? String(r.need) : '—'} />
                          {showWarehouse ? <Stat k="Warehouse" v={num(r.warehouse)} warn={r.warehouseShort} /> : <Stat k="Last mo" v={num(r.lastMonth)} />}
                          <Stat k="Last mo" v={num(r.lastMonth)} />
                          <div className="flex flex-col">
                            <dt className="text-[10.5px] text-muted-foreground">Price</dt>
                            <dd className="font-mono tabular-nums">
                              <PriceCell r={r} single={Boolean(store)} align="start" />
                            </dd>
                          </div>
                        </dl>
                      </li>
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

          {data.shipments.length > 0 && <OnTheWay shipments={data.shipments} rows={rows} storeName={storeName} company={data.company} canEdit={data.canEdit} today={today} />}

          <p className="text-xs leading-relaxed text-muted-foreground">
            On hand is the latest count (back room = stockroom + drawer · on display). Sold per month is estimated from consecutive counts (or the sales
            report once a product&apos;s POS SKU is linked. <span className="font-medium text-foreground">Need</span> tops each store up to two cycles of
            cover, less anything on the way. <span className="font-medium text-foreground">Ship by</span> is the run-out date minus the store&apos;s delivery
            time. <span className="font-medium text-foreground">Warehouse</span> covers every store&apos;s need; the date under it is when to start producing
            (the line&apos;s production time before the warehouse runs dry). Dates use Philippine time.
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
          warehouse={data.warehouse}
          config={config}
          today={today}
        />
      )}
      {whEdit && (
        <NumberDialog
          open
          onClose={() => setWhEdit(null)}
          title="Warehouse stock"
          description={`${whEdit.productLine ? `${whEdit.productLine} · ` : ''}${whEdit.name}: units in the warehouse now.`}
          label="Units in the warehouse"
          initial={whEdit.warehouse}
          submitLabel="Save"
          onSubmit={warehouseSubmit(data.company, whEdit.itemCode)}
        />
      )}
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
      {settingsOpen && (
        <SupplySettingsDialog
          company={data.company}
          open
          onClose={() => setSettingsOpen(false)}
          config={config}
          stores={data.stores}
          productLines={data.productLines}
          storeScoped={data.storeScoped}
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

const FOCUS_META: Record<BoardFocus, {label: string; tone: 'warn' | 'crit'}> = {
  reorder: {label: 'Reorder now', tone: 'warn'},
  out: {label: 'Out of stock', tone: 'crit'},
  shipNow: {label: 'Ship now', tone: 'crit'},
  warehouseShort: {label: 'Warehouse short', tone: 'crit'},
  produceSoon: {label: 'Produce soon', tone: 'warn'},
};

// Opaque tint over the card colour, so a hovered or picked tile never goes see-through.
const onCard = (tone: 'warn' | 'crit' | 'info', pct: number) => `color-mix(in oklab, ${toneVar(tone)} ${pct}%, var(--card))`;

/**
 * A summary tile: tinted icon, big number, plain label. Colour only when there's something to do.
 * Clicking one filters the table below to those products (pressed while it's the filter, click
 * again to clear). A tile at zero stays a plain card, nothing to click.
 */
function SummaryTile({Icon, tone, value, label, sub, active = false, onClick}: {Icon: typeof Truck; tone: 'warn' | 'crit' | 'info'; value: number; label: string; sub: string; active?: boolean; onClick?: () => void}) {
  const live = value > 0;
  const clickable = live && !!onClick;
  return (
    <button
      type="button"
      onClick={clickable ? onClick : undefined}
      disabled={!clickable}
      aria-pressed={clickable ? active : undefined}
      title={clickable ? (active ? 'Show every product again' : 'Show only these in the table') : undefined}
      className={cn(
        'flex items-center gap-4 rounded-xl border bg-card px-5 py-4 text-left outline-none transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
        clickable && 'cursor-pointer hover:border-[var(--tile-b)] hover:bg-[var(--tile-bg)] active:scale-[0.98]',
      )}
      style={{
        ['--tile-b' as string]: tint(tone, 45),
        ['--tile-bg' as string]: onCard(tone, 5),
        ...(active ? {borderColor: tint(tone, 65), background: onCard(tone, 9), boxShadow: `0 0 0 1px ${tint(tone, 65)}`} : {}),
      }}
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full"
        style={live ? {background: tint(tone, 16), color: toneVar(tone)} : {background: 'var(--muted)', color: 'var(--muted-foreground)'}}
      >
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="flex items-baseline gap-2">
          <span className="font-heading text-2xl font-semibold tabular-nums" style={live ? {color: toneVar(tone)} : undefined}>
            {value}
          </span>
          <span className="text-sm font-medium">{label}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">{sub}</p>
      </div>
    </button>
  );
}

/**
 * The row's stock, said once under its name and only when it's unusual (table audit, Dec 3):
 * out, reorder or within a cycle in status ink, "Needs 2 counts" / "Not counted" quietly.
 * Healthy rows get no line. Replaces the Status and Lasts columns, which said "Out" twice.
 */
function StockLine({r, all}: {r: BoardRow; all: boolean}) {
  const lasts = lastsLabel(r.coverDays);
  const stores = all && r.storesNeeding > 0 ? ` · ${r.storesNeeding} of ${r.storesCounted} ${r.storesCounted === 1 ? 'store' : 'stores'}` : '';
  const transit = r.inTransit ? <span className="font-normal text-muted-foreground" title={`${r.inTransit.qty} on the way, arriving ${fmtDay(r.inTransit.arrivesOn)}`}> · +{r.inTransit.qty} by {fmtDay(r.inTransit.arrivesOn)}</span> : null;
  switch (r.status) {
    case 'out':
      return <Exception tone="var(--status-crit)">Out of stock{stores}{transit}</Exception>;
    case 'reorder':
      return <Exception tone="var(--status-warn)">Reorder{lasts && lasts !== 'not selling' ? `, lasts ${lasts}` : ''}{stores}{transit}</Exception>;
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
function TodoCell({r, canEdit, onShip}: {r: BoardRow; canEdit: boolean; onShip: () => void}) {
  // Same rule the old Ship by column used: "now" shows when there's a need, or when it's already out.
  if (r.shipBy == null || (!r.need && !(r.shipBy.kind === 'now' && r.status === 'out'))) return null;
  if (r.shipBy.kind === 'now') {
    if (!canEdit) return <span className="text-xs font-medium text-[var(--status-crit)]">Ship now</span>;
    const hint = r.need
      ? `Record a shipment of ${r.need}. It has to leave now to arrive before the shelf runs out.`
      : 'Out of stock. Record a shipment; it has to leave now to reach the shelf soon.';
    return <TodoChip label="Ship now" tone="var(--status-crit)" hint={hint} onClick={onShip} srSuffix={r.name} />;
  }
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">Ship by {fmtDay(r.shipBy.date)}</span>;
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

function WarehouseCell({r}: {r: BoardRow}) {
  if (r.warehouse == null) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className="flex flex-col items-end">
      <span className={cn('font-mono text-xs font-semibold tabular-nums', r.warehouseShort && 'text-[var(--status-crit)]')} title={r.warehouseShort ? `Stores need ${-(r.warehouseAfterNeeds ?? 0)} more than the warehouse holds` : undefined}>
        {num(r.warehouse)}
      </span>
      {r.produceBy && (
        <span className={cn('text-[10.5px]', r.produceBy.kind === 'now' ? 'font-semibold text-[var(--status-crit)]' : 'text-muted-foreground')} title={`${r.productionDays} days to produce`}>
          {r.produceBy.kind === 'now' ? 'produce now' : `produce by ${fmtDay(r.produceBy.date)}`}
        </span>
      )}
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
  onWarehouse,
  onPrice,
  onHide,
  onRetire,
}: {
  r: BoardRow;
  href: string;
  canEdit: boolean;
  companyWide: boolean;
  onShip: () => void;
  onWarehouse: () => void;
  onPrice: () => void;
  onHide: () => void;
  onRetire: () => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={`Actions for ${r.name}`} className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[popup-open]:bg-muted">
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
                <Menu.Item className={MENU_ITEM} onClick={onWarehouse}>
                  <Warehouse className="size-4 text-muted-foreground" /> Edit warehouse stock
                </Menu.Item>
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

function OnTheWay({shipments, rows, storeName, company, canEdit, today}: {shipments: Shipment[]; rows: BoardRow[]; storeName: (c: string) => string | null; company: string | null; canEdit: boolean; today: string}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const nameOf = new Map(rows.map((r) => [r.itemCode, `${r.productLine ? `${r.productLine} · ` : ''}${r.name}`]));
  return (
    <Card id="on-the-way" className="scroll-mt-20 py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4">
          <h2 className="flex items-center gap-2 font-heading text-base font-semibold">
            <Truck className="size-4 text-muted-foreground" aria-hidden /> On the way
          </h2>
          <span className="text-xs text-muted-foreground">until the store&apos;s next count records the delivery</span>
        </div>
        {error && (
          <p role="alert" className="px-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-[11px] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                <th className="py-2 pr-3 pl-4 font-medium">Product</th>
                <th className="py-2 pr-3 font-medium">To</th>
                <th className="py-2 pr-3 text-right font-medium">Units</th>
                <th className="py-2 pr-3 font-medium">Sent</th>
                <th className="py-2 pr-3 font-medium">Arrives</th>
                <th className="py-2 pr-4" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {shipments.map((s) => (
                <tr key={s.id} className="border-b border-border/60 last:border-b-0">
                  <td className="max-w-[18rem] truncate py-2 pr-3 pl-4">{nameOf.get(s.itemCode) ?? s.itemCode}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{storeName(s.storeCode) ? `${s.storeCode} · ${storeName(s.storeCode)}` : `Store ${s.storeCode}`}</td>
                  <td className="py-2 pr-3 text-right font-mono text-xs font-semibold tabular-nums">{s.qty}</td>
                  <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap">{fmtDay(s.shippedOn)}</td>
                  <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap">{fmtDay(s.arrivesOn)}</td>
                  <td className="py-2 pr-4 text-right whitespace-nowrap">
                    {s.arrivesOn <= today ? (
                      <span className="text-xs text-muted-foreground">due · awaiting count</span>
                    ) : canEdit &&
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
                                router.refresh();
                              })
                            }
                          >
                            Cancel shipment
                          </Button>
                          <Button size="xs" variant="ghost" onClick={() => setConfirm(null)}>
                            Keep
                          </Button>
                        </span>
                      ) : (
                        <Button size="xs" variant="ghost" onClick={() => setConfirm(s.id)}>
                          Cancel…
                        </Button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
