'use client';

import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {useMemo, useState, useTransition, type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowDown, ArrowUp, Info, Package, ReceiptText, Search, Store, Wallet, type LucideIcon} from 'lucide-react';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import type {SalesSummary, StoreRollup} from '@/src/goldline-analytics';
import type {StoreScope} from '@/src/goldline-ref-data';
import {setStoreScopeAction} from '@/app/stores/actions';
import {NativeSelect} from '@/components/ui/native-select';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {cn} from '@/lib/utils';
import {GL_PAGE, GL_TILES_MOBILE, titleName} from '@/src/goldline-ui';

// Store leaderboard for the active company: sales rolled up per store (from sales),
// searchable and sortable, with each store's scope (F2, S2): in scope when it sold in
// (shown as "Restock: on / paused", Oct 27: "scope" read as jargon)
// the latest 3 loaded months, unless an admin switches it always in or always out.
// The restock (P3) only suggests for stores in scope.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtMonth = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fullMonth = (ym: string) => `${FULL[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
/** The 3 months the rule looks at, from the latest loaded month: "Jul to Sep 2026". */
const windowOf = (end: string | null) => {
  if (!end) return null;
  const y = Number(end.slice(0, 4));
  const m = Number(end.slice(5, 7)) - 1;
  const sm = (m + 10) % 12;
  const sy = m >= 2 ? y : y - 1;
  return sy === y ? `${MONTHS[sm]} to ${MONTHS[m]} ${y}` : `${MONTHS[sm]} ${sy} to ${MONTHS[m]} ${y}`;
};
type ScopeFilter = 'all' | 'in' | 'out';
const peso = (n: number) => `₱${Math.round(n).toLocaleString()}`;
/** Headline figures: "₱12.4M", "48.2K". The exact value rides in the tile's title. */
const compact = (n: number) => new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1}).format(n);
type SortKey = 'gross' | 'units' | 'net' | 'name';

export function GoldlineStoresView({
  company,
  stores,
  summary,
  scope = [],
  canEditScope = false,
  initialSort = 'gross',
  latestEnd = null,
  months = [],
  month = null,
}: {
  company?: string;
  stores: StoreRollup[];
  summary: SalesSummary;
  scope?: StoreScope[];
  canEditScope?: boolean;
  initialSort?: SortKey;
  /** The latest loaded period's end, for the restock rule's 3-month window. */
  latestEnd?: string | null;
  /** Months with sales, newest first (YYYY-MM); empty hides the month picker. */
  months?: string[];
  /** The month in view (YYYY-MM), or null for every month on file. */
  month?: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const scopeOf = useMemo(() => new Map(scope.map((s) => [s.store_code, s])), [scope]);
  const inCount = scope.filter((s) => s.in_scope).length;
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>(initialSort);
  const [asc, setAsc] = useState(initialSort === 'name');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('stores-leaderboard');
  const [loadingMonth, startMonth] = useTransition();

  function pickMonth(next: string) {
    const qs = new URLSearchParams();
    if (next) qs.set('month', next);
    if (sort !== 'gross') qs.set('sort', sort);
    const q = qs.toString();
    startMonth(() => router.push(q ? `/stores?${q}` : '/stores', {scroll: false}));
  }

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = stores.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.store_code.toLowerCase().includes(q)) return false;
      if (scopeFilter === 'all' || !scope.length) return true;
      return Boolean(scopeOf.get(s.store_code)?.in_scope) === (scopeFilter === 'in');
    });
    const dir = asc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sort === 'name') return dir * a.name.localeCompare(b.name);
      return dir * (a[sort] - b[sort]);
    });
  }, [stores, query, sort, asc, scopeFilter, scope.length, scopeOf]);

  function changeScope(store: string, value: 'auto' | 'in' | 'out') {
    setNotice(null);
    start(async () => {
      const res = await setStoreScopeAction({company: company ?? null, store, scope: value});
      setNotice(res.ok ? {ok: true, text: value === 'auto' ? 'Restock follows sales again.' : value === 'in' ? 'This store always gets restock.' : 'This store never gets restock.'} : {ok: false, text: res.error});
      router.refresh();
    });
  }

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  function toggleSort(key: SortKey) {
    if (key === sort) setAsc((a) => !a);
    else {
      setSort(key);
      setAsc(key === 'name');
    }
    setPage(1);
  }

  const showRegion = stores.some((s) => s.region);
  const restockWindow = windowOf(latestEnd ?? summary.periodEnd);
  const rankOf = useMemo(() => new Map([...stores].sort((a, b) => b.gross - a.gross).map((s, i) => [s.store_code, i + 1])), [stores]);
  const topGross = Math.max(1, ...stores.map((s) => s.gross));

  const Th = ({label, k, right}: {label: string; k: SortKey; right?: boolean}) => (
    <th aria-sort={sort === k ? (asc ? 'ascending' : 'descending') : undefined} className={cn('h-10 px-3 font-medium', right ? 'text-right' : 'text-left')}>
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className={cn('inline-flex items-center gap-1 hover:text-foreground', right && 'flex-row-reverse')}
      >
        {label}
        {sort === k && (asc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  );

  return (
    <div className={GL_PAGE}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Stores</h1>
          <p className="text-sm text-muted-foreground">
            {month ? (
              <>Sales by store in {fullMonth(month)}.</>
            ) : (
              <>
                Sales by store, every month on file
                {summary.periodStart && summary.periodEnd ? ` (${fmtMonth(summary.periodStart)} to ${fmtMonth(summary.periodEnd)})` : ''}.
              </>
            )}
          </p>
        </div>
        {months.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Month</span>
            <NativeSelect
              value={month ?? ''}
              onChange={(e) => pickMonth(e.target.value)}
              aria-label="Show sales for one month"
              className={cn('min-w-40', month && 'border-primary/50')}
            >
              <option value="">All months</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {fullMonth(m)}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
      </header>

      <div aria-busy={loadingMonth} className={cn('grid grid-cols-2 gap-4 transition-opacity duration-200 lg:grid-cols-4', loadingMonth && 'opacity-60', GL_TILES_MOBILE)}>
        <Stat Icon={Store} label="Stores" value={stores.length.toLocaleString()} exact={`${stores.length.toLocaleString()} stores`}>
          {scope.length > 0 ? <RestockSplit on={inCount} paused={scope.length - inCount} /> : <span>with sales{month ? ' this month' : ' on file'}</span>}
        </Stat>
        <Stat Icon={Wallet} label="Gross sales" value={`₱${compact(summary.gross)}`} exact={peso(summary.gross)}>
          {stores.length > 0 && <span className="tabular-nums">{peso(summary.gross / stores.length)} per store</span>}
        </Stat>
        <Stat Icon={Package} label="Units" value={compact(summary.units)} exact={`${summary.units.toLocaleString()} units`}>
          {stores.length > 0 && <span className="tabular-nums">{Math.round(summary.units / stores.length).toLocaleString()} per store</span>}
        </Stat>
        <Stat Icon={ReceiptText} label="Net of VAT" value={`₱${compact(summary.net)}`} exact={peso(summary.net)}>
          {summary.gross > 0 && <span className="tabular-nums">{Math.round((summary.net / summary.gross) * 100)}% of gross</span>}
        </Stat>
      </div>

      <Card aria-busy={loadingMonth} className={cn('transition-opacity duration-200', loadingMonth && 'opacity-60')}>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <CardTitle>Leaderboard</CardTitle>
              <p className="text-xs text-muted-foreground">Ranked by gross sales. Sort by any column.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {scope.length > 0 && (
                <SegmentedControl<ScopeFilter>
                  ariaLabel="Filter by restock"
                  value={scopeFilter}
                  onChange={(v) => {
                    setScopeFilter(v);
                    setPage(1);
                  }}
                  options={[
                    {value: 'all', label: 'All', count: scope.length, hint: 'Every store with sales on file.'},
                    {value: 'in', label: 'Get restock', count: inCount, dot: 'var(--status-good)', hint: 'Sold in the last 3 months, or set to always on. Coop suggests restock for these.'},
                    {value: 'out', label: 'Paused', count: scope.length - inCount, dot: 'var(--muted-foreground)', hint: 'No sales in the last 3 months, or set to never. No restock suggested.'},
                  ]}
                />
              )}
              <div className="relative max-sm:w-full">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Search stores"
                  placeholder="Search store or code"
                  className="h-8 w-60 rounded-full border border-border bg-background pr-3 pl-8 text-sm outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted-foreground/80 pointer-fine:hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 max-sm:w-full"
                />
              </div>
            </div>
          </div>
          {scope.length > 0 && (
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Coop restocks stores with a sale in the last 3 months{restockWindow ? ` (${restockWindow})` : ''}. The rest are paused.
                {canEditScope ? ' Override any store in the Restock column.' : ''}
              </span>
            </p>
          )}
          {notice && (
            <p role="status" className={cn('text-xs', notice.ok ? 'text-muted-foreground' : 'text-destructive')}>
              {notice.text}
            </p>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {pageRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No stores yet. Upload a POS sales CSV to populate this.
            </p>
          ) : (
            <div className="-mx-(--card-spacing) overflow-x-auto">
              <table className="w-full min-w-[46rem] border-collapse text-sm">
                <thead>
                  <tr className="border-y border-border/70 bg-muted/30 text-xs text-muted-foreground">
                    <th className="h-10 w-12 pr-1 pl-(--card-spacing) text-right font-medium" title="Rank by gross sales">
                      #
                    </th>
                    <Th label="Store" k="name" />
                    {showRegion && <th className="h-10 px-3 text-left font-medium">Region</th>}
                    <Th label="Units" k="units" right />
                    <Th label="Gross" k="gross" right />
                    <Th label="Net of VAT" k="net" right />
                    <th className="h-10 px-3 text-right font-medium">SKUs</th>
                    {scope.length > 0 && <th className="h-10 pr-(--card-spacing) pl-3 text-left font-medium">Restock</th>}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((s) => {
                    const sc = scopeOf.get(s.store_code);
                    const out = scope.length > 0 && sc != null && !sc.in_scope;
                    return (
                      <tr key={s.store_code} className={cn('border-b border-border/40 transition-colors duration-150 last:border-0 hover:bg-muted/30', out && 'text-muted-foreground')}>
                        <td className="py-2.5 pr-1 pl-(--card-spacing) text-right">
                          <Rank n={rankOf.get(s.store_code) ?? 0} />
                        </td>
                        <td className="max-w-[22rem] px-3 py-2.5">
                          <span className="flex min-w-0 items-baseline gap-2" title={s.name}>
                            <span className={cn('truncate', !out && 'text-foreground')}>{titleName(s.name)}</span>
                            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{s.store_code}</span>
                          </span>
                        </td>
                        {showRegion && <td className="px-3 py-2.5 text-xs text-muted-foreground">{s.region ?? '—'}</td>}
                        <td className="px-3 py-2.5 text-right tabular-nums">{s.units.toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-right">
                          {/* The bar is the store's gross against the top store's: rank at a glance. */}
                          <span className="inline-flex flex-col items-end gap-1">
                            <span className={cn('font-medium tabular-nums', !out && 'text-foreground')}>{peso(s.gross)}</span>
                            <span aria-hidden className="h-[3px] w-20 overflow-hidden rounded-full bg-muted">
                              <span className="block h-full rounded-full bg-primary/55" style={{width: `${Math.max(2, (s.gross / topGross) * 100)}%`}} />
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{peso(s.net)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{s.skuCount}</td>
                        {scope.length > 0 && (
                          <td className="py-2 pr-(--card-spacing) pl-3">
                            <ScopeCell sc={sc} canEdit={canEditScope} pending={pending} onChange={(v) => changeScope(s.store_code, v)} />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <PagerBar
            page={safePage}
            pageCount={pageCount}
            total={rows.length}
            size={pageSize}
            onPage={setPage}
            onSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            noun={rows.length === 1 ? 'store' : 'stores'}
            label="Store pages"
          />
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({Icon, label, value, exact, children}: {Icon: LucideIcon; label: string; value: string; exact: string; children?: ReactNode}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card px-5 py-5 max-sm:gap-3 max-sm:px-4 max-sm:py-4">
      <span className="flex items-center gap-2.5 text-sm font-medium">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
          <Icon aria-hidden className="size-4" />
        </span>
        {label}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <p title={exact} className="font-heading text-3xl font-semibold tracking-tight tabular-nums max-sm:text-2xl">
          {value}
          <span className="sr-only"> ({exact})</span>
        </p>
        <div className="text-xs text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

/** Restock on vs paused as one thin bar, then the two counts. */
function RestockSplit({on, paused}: {on: number; paused: number}) {
  const total = Math.max(1, on + paused);
  return (
    <span className="flex flex-col gap-1.5">
      <span aria-hidden className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full">
        <span className="h-full rounded-full" style={{width: `${(on / total) * 100}%`, background: 'var(--status-good)'}} />
        {paused > 0 && <span className="h-full flex-1 rounded-full bg-muted-foreground/30" />}
      </span>
      <span className="flex flex-wrap gap-x-1.5 tabular-nums">
        <span className="font-medium text-foreground">{on.toLocaleString()} get restock</span>
        <span aria-hidden>·</span>
        <span>{paused.toLocaleString()} paused</span>
      </span>
    </span>
  );
}

/** The top three ranks get a filled badge; the rest stay quiet. */
function Rank({n}: {n: number}) {
  if (n >= 1 && n <= 3)
    return (
      <span className="inline-grid size-6 place-items-center rounded-full bg-primary/15 font-mono text-[11px] font-semibold text-primary tabular-nums">
        {n}
      </span>
    );
  return <span className="font-mono text-xs text-muted-foreground tabular-nums">{n}</span>;
}

function ScopeCell({sc, canEdit, pending, onChange}: {sc: StoreScope | undefined; canEdit: boolean; pending: boolean; onChange: (v: 'auto' | 'in' | 'out') => void}) {
  if (!sc) return <span className="text-xs text-muted-foreground">—</span>;
  // Say why only when it isn't the usual case (on, following sales).
  const why = sc.override != null ? 'set by hand' : sc.sold_recently ? null : sc.last_sale_month ? `no sales since ${fmtMonth(sc.last_sale_month)}` : 'no sales on file';
  const status = (
    <span className="flex min-w-0 flex-col">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
        <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{background: sc.in_scope ? 'var(--status-good)' : 'var(--muted-foreground)'}} />
        <span className={sc.in_scope ? 'text-foreground' : 'text-muted-foreground'}>{sc.in_scope ? 'On' : 'Paused'}</span>
      </span>
      {why && <span className="pl-3 text-[11px] whitespace-nowrap text-muted-foreground">{why}</span>}
    </span>
  );
  if (!canEdit) return status;
  return (
    <span className="flex items-center justify-between gap-3">
      {status}
      <NativeSelect
        aria-label="Restock setting"
        title="Follow sales: on when the store sold in the last 3 months. Always on or never: your choice overrides the sales."
        value={sc.override == null ? 'auto' : sc.override ? 'in' : 'out'}
        disabled={pending}
        onChange={(e) => onChange(e.target.value as 'auto' | 'in' | 'out')}
        className="h-7 w-[8.5rem] border-transparent bg-transparent text-xs text-muted-foreground shadow-none hover:border-border hover:text-foreground focus-visible:text-foreground"
      >
        <option value="auto">Follow sales</option>
        <option value="in">Always on</option>
        <option value="out">Never</option>
      </NativeSelect>
    </span>
  );
}
