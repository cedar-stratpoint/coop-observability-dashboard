'use client';

import {useEffect, useMemo, useRef, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Download, Search, X} from 'lucide-react';
import {Card, CardContent} from '@/components/ui/card';
import {cn} from '@/lib/utils';
import {MonthPicker, StorePicker} from '@/components/analyst/audit-pickers';
import {titleName} from '@/src/goldline-ui';
import {ALL_PAGE, ALL_STORES, AUDIT_META, auditRows, parsePattern, patternState, RECO_META, recoAction, WHY_LABEL, type AuditQuery, type AuditSort, type AuditState, type Leg} from '@/src/goldline-audit';
import type {AuditResult, AuditRow} from '@/src/goldline-audit-data';
import {keptId, useReturnTrip} from '@/components/analyst/back-nav';
import {PagerBar} from '@/components/analyst/pager-bar';
import {ink, Mark, monthLabel, NeedsStepStat, NeedsStepTip, NoSalesNotice, NotebookGrid, ReconContext, RecoPills, StateChip, tint, toneOf, UnknownReasons} from '@/components/analyst/audit-shared';
import {StickyBar, TopButton, useStuckSentinel} from '@/components/analyst/sticky-bar';
import {NotOnReconcile, UNLINKED_ID, UnlinkedStrip, useMissingOpen} from '@/components/analyst/recon-unlinked';
import {ReconSoldHover} from '@/components/analyst/sold-math';
import type {SearchableOption} from '@/components/analyst/searchable-select';
import type {RecoUnlinked} from '@/src/goldline-reco-unlinked';

// Reconciliation · By store (NICH-17). One store (or every store) and month: every product's
// three legs (Watsons · Inventory · PO) and its recommendation on the line. The tiles are the
// only filter (Nov 24): one state at a time, opening on the most urgent; search looks across
// all, and a pattern like YYX opens its tile. One store is filtered in the browser; every
// store is filtered, sorted and paged on the server. The URL carries it all, so a view can be
// shared.

const FIELD =
  'h-9 rounded-lg border border-border bg-card px-2.5 text-sm outline-none transition-colors duration-150 [@media(hover:hover)]:hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40';



/** The query as URL params, leaving out whatever is already the default. */
function toParams(store: string, month: string, query: AuditQuery): URLSearchParams {
  const sp = new URLSearchParams({store, month, state: query.state});
  if (query.reco) sp.set('reco', query.reco);
  else if (query.state === 'unknown' && query.why) sp.set('why', query.why);
  if (query.q.trim()) sp.set('q', query.q.trim());
  if (query.sort !== 'reco') sp.set('sort', query.sort);
  if (query.dir !== 'asc') sp.set('dir', query.dir);
  if (query.page > 0) sp.set('page', String(query.page));
  if (query.size !== ALL_PAGE) sp.set('size', String(query.size));
  return sp;
}

/** `unlinked`: the month's Watsons SKUs with no product (only for a role that sees every store);
 *  `canLink` adds the Link buttons, with `products` for the picker. */
export function AuditMatrix({data, company, unlinked = null, canLink = false, products = []}: {data: AuditResult; company?: string; unlinked?: RecoUnlinked | null; canLink?: boolean; products?: SearchableOption[]}) {
  const [missingOpen, setMissingOpen] = useMissingOpen();
  const showMissing = () => {
    setMissingOpen(true);
    requestAnimationFrame(() => document.getElementById(UNLINKED_ID)?.scrollIntoView({behavior: 'smooth', block: 'start'}));
  };
  const router = useRouter();
  // Opening a product remembers this view (its URL holds the store, month, box, search and page)
  // and the row, so the product page's Back returns here with the row marked (Nov 30).
  const {leave} = useReturnTrip('reconcile');
  const [pending, start] = useTransition();
  const [query, setQuery] = useState<AuditQuery>(data.query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const sel = data.selected;
  const all = sel?.code === ALL_STORES;

  const go = (next: Partial<AuditQuery>, wait = 0) => {
    if (!sel) return;
    const q = {...query, page: 0, ...next};
    setQuery(q);
    const url = `/stock/audit?${toParams(sel.code, sel.month, q)}`;
    if (timer.current) clearTimeout(timer.current);
    // One store: the rows are here, so only the address changes. Every store: ask the server.
    if (!all) window.history.replaceState(null, '', url);
    else timer.current = setTimeout(() => start(() => router.replace(url, {scroll: false})), wait);
  };

  // A full pattern (YYX) is a tile, so it reads as that tile being picked.
  const typed = query.q.trim();
  const asState = typed ? patternState(typed) : null;
  const state: AuditState = asState ?? query.state;
  const searching = Boolean(typed) && !asState;
  // A Reco letter is the filter unless a box or a search took over.
  const letter = !typed && query.reco ? query.reco : null;
  const lm = letter ? RECO_META[letter] : null;
  const pattern = searching ? parsePattern(typed) : null;

  const hits = useMemo(() => (all ? data.rows : auditRows(data.rows, query)), [all, data.rows, query]);
  // One page size for both views, in the URL (the server pages every store; one store pages here).
  const size = query.size;
  const total = all ? data.total : hits.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const at = Math.min(all ? data.query.page : query.page, pages - 1);
  const shown = all ? hits : hits.slice(at * size, at * size + size);

  const setParam = (key: 'store' | 'month', value: string) => {
    const sp = new URLSearchParams({store: sel?.code ?? '', month: sel?.month ?? ''});
    sp.set(key, value);
    // Widening to every store keeps what you were looking at; anything else opens on its own
    // most urgent state. A filter, not a step: replace, so Back leaves Reconcile.
    if (key === 'store' && value === ALL_STORES) {
      sp.set('state', state);
      if (searching) sp.set('q', typed);
    }
    router.replace(`/stock/audit?${sp}`, {scroll: false});
  };
  const sortBy = (sort: AuditSort) => {
    // Numbers read best biggest first; text reads best A to Z.
    const first = sort === 'units' || sort === 'onHand' ? 'desc' : 'asc';
    go({sort, dir: query.sort === sort ? (query.dir === 'asc' ? 'desc' : 'asc') : first});
  };

  const otherMonth = data.months.find((mo) => mo.loaded && mo.month !== sel?.month)?.month ?? null;
  // Condensed bar (Nov 25, owner QA): store, month, the Reco letters and what the table shows,
  // pinned once the tiles and grid scroll under the app header (components/analyst/sticky-bar.tsx).
  const {ref: filtersEnd, stuck} = useStuckSentinel();
  const m = AUDIT_META[state];
  const c = toneOf(lm ? lm.states[0] : state);
  const owner = lm ? lm.owner : m.owner;
  const label = lm ? lm.label : m.label;
  const where = all ? 'any store' : 'this store';

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {sel && (
        <StickyBar stuck={stuck} gapClass="-mb-8">
          <span className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="shrink-0 font-mono text-[10.5px] tracking-[0.14em] text-muted-foreground uppercase">Reconcile</span>
            <span className="min-w-0 truncate text-sm font-semibold">
              {all ? 'All stores' : `Store ${sel.code}${sel.name ? ` · ${sel.name}` : ''}`} · {monthLabel(sel.month)}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            {data.coverage.loaded && <RecoPills size="sm" summary={data.summary} active={letter} onPick={(l) => go({reco: letter === l ? null : l, why: null, q: ''})} />}
            {!searching && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                {lm ? <span className="font-medium text-foreground">{lm.label}</span> : <StateChip state={state} />}
                <span className="tabular-nums">{total.toLocaleString('en-US')}</span>
              </span>
            )}
            <TopButton />
          </span>
        </StickyBar>
      )}
      {data.mock && (
        <div className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Sample view. Example rows; connect the database to see real counts.
        </div>
      )}

      {!sel ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-1 px-6 py-14 text-center">
            <p className="font-heading text-sm font-semibold">Nothing to reconcile yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">Load a month of Watsons sales or commit an inventory form. Products are then checked against the PO form here.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* One control row and one quiet line (Nov 26): pick, then see what needs a step. */}
          <section aria-label="What you're looking at" className="-mt-3 flex flex-col gap-4">
            {/* Controls on the left (they wrap among themselves), the headline figure in its own
                column on the right, so a wrap never leaves it alone over an empty line. */}
            <div className="grid items-center gap-x-8 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <StorePicker stores={data.stores} value={sel.code} onChange={(code) => setParam('store', code)} />
                <MonthPicker months={data.months} value={sel.month} onChange={(month) => setParam('month', month)} />
                {data.coverage.loaded && (
                  <span className="flex flex-wrap items-center gap-2 max-sm:w-full">
                    <RecoPills summary={data.summary} active={letter} onPick={(l) => go({reco: letter === l ? null : l, why: null, q: ''})} />
                  </span>
                )}
              </div>
              {/* Out of the lines that could be checked (Dec 1): "179 of 33,867" read as 33k checked when
                  most were "Can't tell yet". The hover card shows where the rest went. */}
              <NeedsStepStat
                n={data.summary.needsAction}
                of={data.summary.total - data.summary.unknown}
                unit={all ? 'checked pairs' : 'checked products'}
                target="recon-table"
                tip={<NeedsStepTip summary={data.summary} noun={all ? 'pair' : 'product'} all={all} coverage={data.coverage} />}
              />
            </div>
            {unlinked && data.coverage.loaded && <UnlinkedStrip data={unlinked} onShow={showMissing} />}
            <ReconContext po={data.po} month={sel.month} coverage={data.coverage} all={all} summary={data.summary} reasonsOpen={!searching && !letter && state === 'unknown'} unlinkedShown={Boolean(unlinked && data.coverage.loaded)}>
              <UnknownReasons summary={data.summary} active={!searching && !letter && state === 'unknown'} activeWhy={query.why} onPick={(why) => go({state: 'unknown', reco: null, why, q: ''})} />
            </ReconContext>
          </section>

          {/* A month without sales can't be judged: one notice instead of a grid of zeros. */}
          {!data.coverage.loaded ? (
            <NoSalesNotice
              month={sel.month}
              total={data.summary.total}
              unit={all ? 'store and product pairs' : 'products'}
              otherMonth={otherMonth}
              otherHref={otherMonth ? `/stock/audit?${new URLSearchParams({store: sel.code, month: otherMonth})}` : null}
            />
          ) : (
            <NotebookGrid summary={data.summary} active={searching ? null : lm ? lm.states : state} onPick={(s) => go({state: s, reco: null, why: null, q: ''})} unit={all ? 'store and product pairs' : 'products'} />
          )}
          <div ref={filtersEnd} aria-hidden className="-mt-8 h-0" />

          <Card id="recon-table" className="scroll-mt-28 gap-0 overflow-hidden py-0">
            {/* The table's header says what it shows. No second filter here. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
              {searching ? (
                <p className="text-sm">
                  <span className="font-semibold tabular-nums">{total.toLocaleString('en-US')}</span> {total === 1 ? 'line matches' : 'lines match'} <span className="font-medium">“{typed}”</span>{' '}
                  <span className="text-muted-foreground">{pattern ? 'as a Watsons · Inventory · PO pattern' : 'across every recommendation'}</span>
                </p>
              ) : (
                <>
                  {lm && letter ? (
                    <span className="inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap" style={{color: ink(c), background: tint(c)}}>
                      <span className="font-mono font-semibold">{letter}</span>
                      {lm.label}
                    </span>
                  ) : (
                    <StateChip state={state} />
                  )}
                  <span className="font-heading text-sm font-semibold tabular-nums">{total.toLocaleString('en-US')}</span>
                  <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                    {owner !== 'None' && (
                      <span className="font-medium" style={{color: ink(c)}}>
                        {owner === 'Admin' ? 'You' : owner} ·{' '}
                      </span>
                    )}
                    {!lm && state === 'unknown' && query.why ? `Only lines missing: ${WHY_LABEL[query.why].toLowerCase()}. ` : ''}
                    {lm ? lm.action : m.action}
                  </span>
                </>
              )}
              <div className="ml-auto flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    value={query.q}
                    maxLength={80}
                    onChange={(e) => go({q: e.target.value}, 350)}
                    placeholder={all ? 'Product, store or YYX' : 'Product or YYX'}
                    aria-label="Search products, or type a pattern like YYX"
                    className={cn(FIELD, 'w-56 pl-8', query.q && 'pr-8')}
                  />
                  {query.q && (
                    <button
                      type="button"
                      onClick={() => go({q: ''})}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 [@media(hover:hover)]:hover:bg-muted"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
                {!data.mock && total > 0 && (
                  <a
                    href={`/api/goldline/audit-export?${toParams(sel.code, sel.month, {...query, page: 0})}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium transition-[transform,border-color] duration-150 ease-out active:scale-[0.97] [@media(hover:hover)]:hover:border-foreground/25"
                  >
                    <Download className="size-4" aria-hidden /> CSV
                  </a>
                )}
                {/* One line per product with the stores it is at (Syl's Reco C report, Nov 25). */}
                {!data.mock && total > 0 && all && (
                  <a
                    href={`/api/goldline/audit-export?${toParams(sel.code, sel.month, {...query, page: 0})}&by=sku`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium transition-[transform,border-color] duration-150 ease-out active:scale-[0.97] [@media(hover:hover)]:hover:border-foreground/25"
                  >
                    <Download className="size-4" aria-hidden /> By SKU
                  </a>
                )}
              </div>
            </div>

            <div aria-busy={pending} className={cn('transition-opacity duration-150', pending && 'opacity-50')}>
              {shown.length === 0 ? (
                <p className="px-4 py-12 text-center text-sm text-muted-foreground">
                  {searching ? `Nothing at ${where} matches that search.` : `Nothing is at “${label}” at ${where}${state !== 'unknown' && data.summary.unknown > 0 ? ` yet. ${data.summary.unknown.toLocaleString('en-US')} ${data.summary.unknown === 1 ? 'line is' : 'lines are'} still missing data, so this can change.` : '.'}`}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[56rem] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        <SortHead sort="product" label="Product" query={query} onSort={sortBy} className="pl-4" />
                        {all && <SortHead sort="store" label="Store" query={query} onSort={sortBy} />}
                        <SortHead sort="reco" label="Recommendation" query={query} onSort={sortBy} />
                        <SortHead sort="units" label="Watsons" query={query} onSort={sortBy} center className="w-28" />
                        <SortHead sort="onHand" label="Inventory" query={query} onSort={sortBy} center className="w-32" />
                        <th className="w-16 px-2 py-2 text-center font-medium">PO</th>
                        <th className="w-10 py-2 pr-3" aria-label="Open" />
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => (
                        <ProductRow key={`${r.store}|${r.item_code}`} r={r} showStore={all} company={company ?? null} month={data.selected?.month ?? null} onLeave={(href) => leave(keptId(`${r.store}|${r.item_code}`), href, 'Reconcile')} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <PagerBar
                inset
                page={at + 1}
                pageCount={pages}
                total={total}
                size={size}
                onPage={(p) => go({page: p - 1})}
                onSize={(n) => go({size: n, page: 0})}
                label={searching ? 'Search results' : label}
              />
            </div>
          </Card>
          <p className="text-xs text-muted-foreground">
            Inventory is a yes with stock counted and a no at a counted zero or when the store&apos;s form doesn&apos;t list the product. A blank is not known. This page recommends only: nothing is retired or changed here.
          </p>
          {unlinked && company && data.coverage.loaded && <NotOnReconcile company={company} data={unlinked} canLink={canLink} products={products} open={missingOpen} onOpen={setMissingOpen} />}
        </>
      )}
    </div>
  );
}

function SortHead({sort, label, query, onSort, center, className}: {sort: AuditSort; label: string; query: AuditQuery; onSort: (s: AuditSort) => void; center?: boolean; className?: string}) {
  const on = query.sort === sort;
  const Icon = !on ? ChevronsUpDown : query.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className={cn('px-2 py-1.5 font-medium', center && 'text-center', className)} aria-sort={on ? (query.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sort)}
        className={cn(
          'inline-flex h-7 items-center gap-1 rounded-md uppercase transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none [@media(hover:hover)]:hover:text-foreground',
          on && 'text-foreground',
        )}
      >
        {label}
        <Icon className={cn('size-3', !on && 'opacity-50')} aria-hidden />
      </button>
    </th>
  );
}

/** One line. The row opens the product's page for its store; the name is the real link. */
function ProductRow({r, showStore, company, month, onLeave}: {r: AuditRow; showStore: boolean; company: string | null; month: string | null; onLeave: (href: string) => void}) {
  const router = useRouter();
  const href = `/stock/${encodeURIComponent(r.item_code)}?store=${encodeURIComponent(r.store)}`;
  return (
    <tr
      data-kept-id={keptId(`${r.store}|${r.item_code}`)}
      onClick={() => {
        onLeave(href);
        router.push(href);
      }}
      className="group/row cursor-pointer border-b border-border/60 align-top transition-colors duration-150 last:border-0 focus-within:bg-muted/40 [@media(hover:hover)]:hover:bg-muted/40"
    >
      <td className="py-2.5 pr-3 pl-4">
        <Link
          href={href}
          onClick={(e) => {
            e.stopPropagation();
            onLeave(href);
          }}
          className="block max-w-[22rem] truncate font-medium outline-none focus-visible:underline">
          {r.shade ?? r.product ?? r.item_code}
        </Link>
        <span className="block max-w-[22rem] truncate text-[11px] text-muted-foreground">
          {r.shade && r.line ? `${r.line} · ` : ''}
          <span className="font-mono">{r.item_code}</span>
          {r.retired && ' · retired'}
        </span>
      </td>
      {showStore && (
        <td className="px-2 py-2.5">
          <span className="block max-w-[14rem] truncate">{r.storeName ? titleName(r.storeName) : r.store}</span>
          {r.storeName && <span className="font-mono text-[11px] text-muted-foreground">{r.store}</span>}
        </td>
      )}
      <td className="px-2 py-2.5">
        <span className="flex flex-col items-start gap-1">
          <span title={recoAction(r)}>
            <StateChip state={r.state} label={r.reco} />
          </span>
          {r.state === 'unknown' && (
            <span className="max-w-[17rem] text-[11px] leading-snug text-muted-foreground">
              {r.why.map((w) => WHY_LABEL[w]).join(' · ')}
              {r.between.length === 2 && <span className="block">Either {r.between[0]} or {r.between[1]}</span>}
            </span>
          )}
        </span>
      </td>
      <td className="px-2 py-2.5">
        <LegCell
          leg={r.watsons}
          label="Watsons"
          detail={
            r.units == null ? null : r.units === 0 && r.onForm && month ? (
              // 0 sold on a counted product (Dec 9): hover for what the inventory counts say.
              <ReconSoldHover company={company} month={month} store={r.store} item={r.item_code}>
                0 sold
              </ReconSoldHover>
            ) : (
              `${r.units} sold`
            )
          }
        />
      </td>
      <td className="px-2 py-2.5">
        <LegCell leg={r.inventory} detail={r.onHand != null ? `${r.onHand} on hand` : r.inventory === 'no' ? 'not on form' : r.why.includes('blank') ? 'blank' : null} label="Inventory" />
      </td>
      <td className="px-2 py-2.5">
        <LegCell leg={r.po} label="PO" />
      </td>
      <td className="py-3 pr-3 text-right">
        <ChevronRight
          aria-hidden
          className="ml-auto size-4 text-muted-foreground/40 transition-[transform,color] duration-150 ease-out group-hover/row:translate-x-0.5 group-hover/row:text-foreground group-focus-within/row:text-foreground"
        />
      </td>
    </tr>
  );
}

function LegCell({leg, detail, label}: {leg: Leg; detail?: React.ReactNode; label: string}) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <Mark leg={leg} label={label} />
      {detail && <span className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">{detail}</span>}
    </span>
  );
}
