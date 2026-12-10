'use client';

// Goldline Orders (F12), as one list (Dec 9 first-glance plan, P3). It used to be organised by the
// day a PO was made (month, then date, then the order), but people come here to see what arrived and
// what to do about it. Now: every purchase order, newest first, each saying when it left, when it
// arrives, how much is received and its job. "Record received" (amber, the Order colour) marks one that
// has arrived and isn't recorded yet. Status filter, search and page live in the URL, so an order's
// page returns here as you left it.

import {useEffect, useMemo, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {ClipboardList, Info, Search, Truck, X} from 'lucide-react';
import type {OrderRow} from '@/src/goldline-po-data';
import {Card} from '@/components/ui/card';
import {peso} from '@/components/analyst/goldline-ops-shared';
import {InfoTip} from '@/components/analyst/info-tip';
import {PageHeader} from '@/components/analyst/page-header';
import {StepStrip} from '@/components/analyst/step-strip';
import {TodoChip} from '@/components/analyst/table-parts';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {useListParams, useReturnTrip} from '@/components/analyst/back-nav';
import {OrdersEmpty} from '@/components/analyst/orders-empty';
import {cn} from '@/lib/utils';
import {GL_PAGE, titleName} from '@/src/goldline-ui';
import type {StockJobs} from '@/src/goldline-steps';

export type OrdersViewData = {configured: boolean; rows: OrderRow[]; jobs: StockJobs; today: string; canEdit?: boolean};

type View = 'all' | 'to_record' | 'partly' | 'received';
const VIEW_KEYS: Record<View, true> = {all: true, to_record: true, partly: true, received: true};
const LIST = {show: '', q: '', page: '1'};

const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}) : '—');
const half = (c: string) =>
  c ? `the ${c.endsWith('a') ? 'first' : 'second'} ${new Date(`${c.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'})} half` : null;

/** Which list an order belongs to. No delivery-time estimate (Dec 10): a sent order is to record until it is. */
function viewOf(r: OrderRow, _today: string): Exclude<View, 'all'> {
  if (r.status === 'received') return 'received';
  if (r.status === 'partly_received') return 'partly';
  return 'to_record';
}

const TH = 'border-b border-border/70 text-left text-xs font-medium whitespace-nowrap text-muted-foreground';
const ROW = 'group/row relative border-b border-border/50 transition-colors duration-150 last:border-0 pointer-fine:hover:bg-muted/35';
const ROW_LINK = 'font-medium after:absolute after:inset-0 focus-visible:underline focus-visible:outline-none';
const HOW_IT_WORKS =
  'Approved lines on Restock become a purchase order per store. When stock arrives, open the order and record what came; it then counts as delivered in the next form vs. sales check.';

function ReceivedMeter({received, lines}: {received: number; lines: number}) {
  const done = lines > 0 && received === lines;
  const ratio = lines > 0 ? Math.min(1, received / lines) : 0;
  return (
    <span className="inline-flex items-center gap-3">
      <span aria-hidden className="relative hidden h-1 w-16 overflow-hidden rounded-full bg-foreground/10 sm:block">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{width: `${ratio * 100}%`, background: done ? 'var(--status-good)' : 'var(--primary)'}} />
      </span>
      <span className={cn('tabular-nums', done ? 'text-[var(--status-good)]' : 'text-muted-foreground')}>{done ? 'All received' : `${received} of ${lines}`}</span>
    </span>
  );
}

export function GoldlineOrders({data}: {data: OrdersViewData}) {
  const [lp, setLp] = useListParams(LIST);
  // Just made on Restock (Dec 10): ?new=<ids> marks those orders for a few seconds, so the hop from Make purchase
  // orders lands on them. The param is dropped from the address once read, so a refresh doesn't repeat it.
  const params = useSearchParams();
  const [fresh, setFresh] = useState<Set<string>>(() => new Set((params.get('new') ?? '').split(',').filter(Boolean)));
  useEffect(() => {
    if (!fresh.size) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('new');
    window.history.replaceState(window.history.state, '', url);
    const first = document.querySelector(`[data-kept-id="${[...fresh][0]}"]`);
    first?.scrollIntoView({block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    const t = setTimeout(() => setFresh(new Set()), 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const {leave} = useReturnTrip('orders');
  const [pageSize, setPageSize] = usePageSize('orders');
  const counts = useMemo(() => {
    const c: Record<View, number> = {all: data.rows.length, to_record: 0, partly: 0, received: 0};
    for (const r of data.rows) c[viewOf(r, data.today)]++;
    return c;
  }, [data.rows, data.today]);
  // Opens on what needs doing (house rule): the arrivals to record, else every order.
  const defaultView: View = counts.to_record > 0 ? 'to_record' : 'all';
  const view: View = Object.hasOwn(VIEW_KEYS, lp.show) ? (lp.show as View) : defaultView;
  const q = lp.q.trim().toLowerCase();
  const shown = data.rows
    .filter((r) => view === 'all' || viewOf(r, data.today) === view)
    .filter((r) => !q || r.storeCode.toLowerCase().includes(q) || (r.storeName ?? '').toLowerCase().includes(q) || r.number.toLowerCase().includes(q));
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(lp.page, 10) || 1));
  const pageRows = shown.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className={cn(GL_PAGE, 'min-w-0 *:min-w-0')}>
      <PageHeader
        icon={ClipboardList}
        title={
          <span className="inline-flex items-center gap-2">
            Orders
            <InfoTip text={HOW_IT_WORKS} />
          </span>
        }
        subtitle="Purchase orders sent to stores, and what arrived"
        actions={
          data.rows.length > 0 && (
            <div className="relative w-60 max-sm:w-full">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                value={lp.q}
                onChange={(e) => setLp({q: e.target.value, page: '1'})}
                placeholder="Store or PO number"
                aria-label="Search orders by store or PO number"
                className="h-9 w-full rounded-lg border border-border bg-card pr-7 pl-8 text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
              />
              {lp.q && (
                <button type="button" aria-label="Clear search" onClick={() => setLp({q: '', page: '1'})} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )
        }
      />
      <StepStrip page="orders" jobs={data.jobs} />

      {!data.configured ? (
        <Card className="items-center gap-3 px-6 py-12 text-center">
          <Info className="size-6 text-muted-foreground" aria-hidden />
          <p className="max-w-sm text-sm text-muted-foreground text-pretty">Purchase orders live in the Nichido database, which isn&apos;t set up in this environment.</p>
        </Card>
      ) : data.rows.length === 0 ? (
        <OrdersEmpty />
      ) : (
        <>
          {/* Status as pills (Dec 9 mockup): number first, then what it is; a click shows only those, a second click
              shows every order again. */}
          <ul aria-label="Show orders" className="flex flex-wrap items-center gap-2">
            {(
              [
                ['to_record', 'to record', 'var(--status-warn)', 'Sent, and nobody has recorded what arrived yet. Open one to record it.'],
                ['partly', 'partly received', 'var(--muted-foreground)', 'Some lines recorded, some still to record.'],
                ['received', 'received', 'var(--status-good)', 'Every line recorded.'],
              ] as const
            ).map(([key, label, dot, hint]) => {
              const on = view === key;
              // Dec 10 simplify pass: a status with no orders shows no pill.
              if (!counts[key] && !on) return null;
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    title={`${hint} ${on ? 'Click to show every order.' : 'Click to show only these.'}`}
                    onClick={() => setLp({show: on ? 'all' : key, page: '1'})}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-xs shadow-[var(--elev-1)] dark:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)] outline-none transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] pointer-fine:hover:border-foreground/25 motion-reduce:active:scale-100',
                      on && 'border-foreground/30 bg-[color-mix(in_oklab,var(--foreground)_5%,var(--card))]',
                    )}
                  >
                    <span aria-hidden className="size-2 rounded-full" style={{background: dot}} />
                    <b className="font-semibold tabular-nums">{counts[key]}</b>
                    <span className="text-muted-foreground">{label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Card className="gap-0 py-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className={TH}>
                    <th className="py-3 pr-4 pl-6 font-medium">Store · PO</th>
                    <th className="py-3 pr-4 font-medium">Sent</th>
                    <th className="py-3 pr-4 text-right font-medium">Products</th>
                    <th className="py-3 pr-6 text-right font-medium">Value</th>
                    <th className="py-3 pr-4 font-medium">Received</th>
                    <th className="py-3 pr-6 font-medium">To do</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => {
                    const v = viewOf(r, data.today);
                    const href = `/stock/orders/${r.id}`;
                    const from = half(r.cycle);
                    return (
                      <tr
                        key={r.id}
                        data-kept-id={r.id}
                        className={cn(ROW, 'transition-[background-color] duration-700 ease-out', fresh.has(r.id) && 'bg-[color-mix(in_oklab,var(--status-good)_10%,transparent)]')}
                      >
                        <td className="py-4 pr-4 pl-6">
                          <Link data-row href={href} onClick={() => leave(r.id, href)} className={ROW_LINK}>
                            {r.storeName ? titleName(r.storeName) : `Store ${r.storeCode}`}
                          </Link>{' '}
                          <span className="text-xs text-muted-foreground tabular-nums">{r.storeCode}</span>
                          <div className="text-xs text-muted-foreground">
                            <span className="font-mono">{r.number}</span>
                            {from && <> · from {from}</>}
                            {fresh.has(r.id) && (
                              <span className="ml-2 inline-flex h-5 items-center rounded-full bg-[color-mix(in_oklab,var(--status-good)_16%,transparent)] px-2 text-[11px] font-medium text-[var(--status-good)] duration-300 animate-in fade-in-0 motion-reduce:animate-none">
                                Just made
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-4 pr-4 whitespace-nowrap tabular-nums">
                          {day(r.shippedOn ?? r.date)}
                        </td>
                        <td className="py-4 pr-4 text-right font-medium tabular-nums">{r.lines}</td>
                        <td className="py-4 pr-6 text-right tabular-nums">{peso(r.approvedTotal)}</td>
                        <td className="py-4 pr-4 whitespace-nowrap">
                          <ReceivedMeter received={r.receivedLines} lines={r.lines} />
                        </td>
                        <td className="relative z-10 py-4 pr-6 whitespace-nowrap">
                          {v === 'received' ? (
                            // Nothing left to do: the Received column already says "All received" (Dec 10 simplify pass).
                            <span className="text-muted-foreground">—</span>
                          ) : data.canEdit === false ? (
                            // Read-only roles see the state, not a job they can't do (Dec 10 QA stories); the PO number opens it.
                            <span className="text-xs font-medium text-[var(--status-warn)]">To record</span>
                          ) : (
                            <TodoChip
                              label="Record received"
                              tone="var(--status-warn)"
                              href={href}
                              hint={`Opens ${r.number} to record what arrived at ${r.storeName ? titleName(r.storeName) : `store ${r.storeCode}`}: ${r.lines - r.receivedLines} of ${r.lines} ${r.lines === 1 ? 'line' : 'lines'} to go.`}
                              srSuffix={r.number}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {pageRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-sm text-muted-foreground">
                        No orders match.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {shown.length > pageSize ? (
              <PagerBar page={page} pageCount={pages} total={shown.length} size={pageSize} onPage={(n) => setLp({page: String(n)})} onSize={setPageSize} noun="orders" inset />
            ) : (
              <div className="flex items-center gap-3.5 border-t border-border/60 px-6 py-5 text-sm text-muted-foreground">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted/60">
                  <Truck className="size-4" />
                </span>
                <span>
                  That&apos;s every order. New ones appear here when you approve lines on <b className="font-medium text-foreground">Restock</b> and make purchase orders.
                </span>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
