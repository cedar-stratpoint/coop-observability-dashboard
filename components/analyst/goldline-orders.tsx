'use client';

// Goldline Orders (F12), as one list (Dec 9 first-glance plan, P3). It used to be organised by the
// day a PO was made (month, then date, then the order), but people come here to see what arrived and
// what to do about it. Now: every purchase order, newest first, each saying when it left, when it
// arrives, how much is received and its job. "Record received" (amber, the Order colour) marks one that
// has arrived and isn't recorded yet. Status filter, search and page live in the URL, so an order's
// page returns here as you left it.

import {useMemo} from 'react';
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

export type OrdersViewData = {configured: boolean; rows: OrderRow[]; jobs: StockJobs; today: string};

type View = 'all' | 'to_record' | 'on_the_way' | 'partly' | 'received';
const VIEW_KEYS: Record<View, true> = {all: true, to_record: true, on_the_way: true, partly: true, received: true};
const LIST = {show: '', q: '', page: '1'};

const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}) : '—');
const half = (c: string) =>
  c ? `the ${c.endsWith('a') ? 'first' : 'second'} ${new Date(`${c.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'})} half` : null;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Which list an order belongs to. */
function viewOf(r: OrderRow, today: string): Exclude<View, 'all'> {
  if (r.status === 'received') return 'received';
  if (r.status === 'partly_received') return 'partly';
  return r.arrivesOn != null && r.arrivesOn <= today ? 'to_record' : 'on_the_way';
}

const TH = 'border-b border-border/70 text-left text-xs font-medium whitespace-nowrap text-muted-foreground';
const ROW = 'group/row relative border-b border-border/50 transition-colors duration-150 last:border-0 pointer-fine:hover:bg-muted/35';
const ROW_LINK = 'font-medium after:absolute after:inset-0 focus-visible:underline focus-visible:outline-none';
const HOW_IT_WORKS =
  'Approved lines on Restock become a purchase order per store and leave the warehouse. When stock arrives, open the order and record what came; it then counts as delivered in the next form vs. sales check.';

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
  const {leave} = useReturnTrip('orders');
  const [pageSize, setPageSize] = usePageSize('orders');
  const counts = useMemo(() => {
    const c: Record<View, number> = {all: data.rows.length, to_record: 0, on_the_way: 0, partly: 0, received: 0};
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
                ['to_record', 'arrived, to record', 'var(--status-warn)', 'Their arrival date has passed and nobody has recorded what came. Open one to record it.'],
                ['on_the_way', 'on the way', 'var(--sheet-2)', 'Sent from the warehouse and not due yet.'],
                ['partly', 'partly received', 'var(--muted-foreground)', 'Some lines recorded, some still to record.'],
                ['received', 'received', 'var(--status-good)', 'Every line recorded.'],
              ] as const
            ).map(([key, label, dot, hint]) => {
              const on = view === key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    title={`${hint} ${on ? 'Click to show every order.' : 'Click to show only these.'}`}
                    onClick={() => setLp({show: on ? 'all' : key, page: '1'})}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-xs outline-none transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] pointer-fine:hover:border-foreground/25 motion-reduce:active:scale-100',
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
                    <th className="py-3 pr-4 font-medium">Arrival</th>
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
                      <tr key={r.id} data-kept-id={r.id} className={ROW}>
                        <td className="py-4 pr-4 pl-6">
                          <Link data-row href={href} onClick={() => leave(r.id, href)} className={ROW_LINK}>
                            {r.storeName ? titleName(r.storeName) : `Store ${r.storeCode}`}
                          </Link>{' '}
                          <span className="text-xs text-muted-foreground tabular-nums">{r.storeCode}</span>
                          <div className="text-xs text-muted-foreground">
                            <span className="font-mono">{r.number}</span>
                            {from && <> · from {from}</>}
                            {r.sentWithoutPo > 0 && (
                              <span title="Shipments recorded for this store the same day, outside a purchase order (sent from Inventory).">
                                {' '}
                                · {plural(r.sentWithoutPo, 'more product')} sent without a PO
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-4 pr-4 whitespace-nowrap tabular-nums">{day(r.shippedOn ?? r.date)}</td>
                        <td className="py-4 pr-4 whitespace-nowrap tabular-nums">
                          <div>{day(r.arrivesOn)}</div>
                          {v === 'to_record' && <div className="text-xs text-[color-mix(in_oklab,var(--status-warn)_85%,var(--foreground))]">Arrived, not recorded yet</div>}
                          {v === 'on_the_way' && <div className="text-xs text-muted-foreground">On the way</div>}
                        </td>
                        <td className="py-4 pr-4 text-right font-medium tabular-nums">{r.lines}</td>
                        <td className="py-4 pr-6 text-right tabular-nums">{peso(r.approvedTotal)}</td>
                        <td className="py-4 pr-4 whitespace-nowrap">
                          <ReceivedMeter received={r.receivedLines} lines={r.lines} />
                        </td>
                        <td className="relative z-10 py-4 pr-6 whitespace-nowrap">
                          {v === 'received' ? (
                            <span className="inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium" style={{color: 'var(--status-good)', background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}>
                              Received
                            </span>
                          ) : v === 'on_the_way' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Truck className="size-3.5" aria-hidden /> Due {day(r.arrivesOn)}
                            </span>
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
                      <td colSpan={7} className="px-6 py-10 text-center text-sm text-muted-foreground">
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
