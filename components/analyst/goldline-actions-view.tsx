'use client';

// Action Feed (plan §07h; Dec 9 first-glance plan, P5): everything that needs doing at the stores, in
// one table with a row per group (Counts missing, Send today, Running low, Numbers to check, Not
// selling), most urgent first. Send today and Running low are Inventory's own lists, so the numbers
// match. Every row's button names its job in the step colours: Upload red, Send amber, Decide on
// Restock green, Check the form blue, Plan grey. Filter, search and page live in the URL.

import {useMemo} from 'react';
import Link from 'next/link';
import {ListChecks, Search, Upload, X} from 'lucide-react';
import type {Action, ActionKind} from '@/src/goldline-actions';
import {Card, CardContent} from '@/components/ui/card';
import {buttonVariants} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {fmtRange, StorePicker} from '@/components/analyst/goldline-ops-shared';
import {GL_PAGE, titleName} from '@/src/goldline-ui';
import {PagerBar, usePageSize} from '@/components/analyst/pager-bar';
import {TableScroll, TodoChip} from '@/components/analyst/table-parts';
import {SegmentedControl} from '@/components/analyst/segmented-control';
import {PageHeader} from '@/components/analyst/page-header';
import {StepStrip} from '@/components/analyst/step-strip';
import {useListParams} from '@/components/analyst/back-nav';
import type {StockJobs} from '@/src/goldline-steps';

export type FeedAction = Action & {storeCode: string; storeName: string | null};

type Group = Exclude<ActionKind, 'reorder'>;
const GROUPS: Group[] = ['gap', 'send', 'low', 'anomaly', 'dead'];
/** Each group's plain name, what it means, its dot, and the colour of its rows' job (the step colours). */
const GROUP: Record<Group, {label: string; why: string; dot: string; job: string}> = {
  gap: {label: 'Counts missing', why: 'no form yet for the latest half month', dot: 'var(--status-crit)', job: 'var(--status-crit)'},
  send: {label: 'Send today', why: 'out, or will run out before a delivery could arrive', dot: 'var(--status-crit)', job: 'var(--status-warn)'},
  low: {label: 'Running low', why: 'about 10 days left', dot: 'var(--status-warn)', job: 'var(--status-good)'},
  anomaly: {label: 'Numbers to check', why: 'a count went up with no delivery, or jumped past its usual', dot: 'var(--sheet-2)', job: 'var(--sheet-2)'},
  dead: {label: 'Not selling', why: 'no sales in two half months', dot: 'var(--muted-foreground)', job: 'var(--muted-foreground)'},
};
const groupOf = (a: FeedAction): Group => (a.kind === 'reorder' ? 'low' : a.kind);
// The job words on each row (the old feed said "Order" and only opened Inventory).
const JOB_LABEL = (a: FeedAction): string => (a.kind === 'anomaly' ? 'Check the form' : a.kind === 'dead' ? 'Plan' : a.cta.label);

type Filter = 'all' | Group;
const FILTER_KEYS: Record<Filter, true> = {all: true, gap: true, send: true, low: true, anomaly: true, dead: true};
const LIST = {show: '', q: '', page: '1'};

export function GoldlineActionsView({
  actions,
  stores,
  store,
  period,
  hasCounts,
  canEdit,
  jobs,
}: {
  actions: FeedAction[];
  stores: Array<{code: string; name: string | null}>;
  store: string | null; // null = all stores
  period: {start: string; end: string} | null;
  hasCounts: boolean;
  canEdit: boolean;
  jobs: StockJobs;
}) {
  const [lp, setLp] = useListParams(LIST);
  const [size, setSize] = usePageSize('gl-actions-table');
  const filter: Filter = Object.hasOwn(FILTER_KEYS, lp.show) ? (lp.show as Filter) : 'all';
  const counts = useMemo(() => {
    const c: Record<Filter, number> = {all: actions.length, gap: 0, send: 0, low: 0, anomaly: 0, dead: 0};
    for (const a of actions) c[groupOf(a)]++;
    return c;
  }, [actions]);
  const q = lp.q.trim().toLowerCase();
  const shown = actions
    .filter((a) => filter === 'all' || groupOf(a) === filter)
    .filter((a) => !q || [a.title, a.detail, a.itemCode ?? '', a.storeCode, a.storeName ?? ''].some((t) => t.toLowerCase().includes(q)));
  const pageCount = Math.max(1, Math.ceil(shown.length / size));
  const page = Math.min(pageCount, Math.max(1, Number.parseInt(lp.page, 10) || 1));
  const rows = shown.slice((page - 1) * size, page * size);
  const showStore = !store;

  return (
    <div className={GL_PAGE}>
      <PageHeader
        icon={ListChecks}
        title="Action feed"
        subtitle={hasCounts && period ? `Everything that needs doing at the stores, most urgent first · from the latest counts, ${fmtRange(period.start, period.end)}` : 'Everything that needs doing at the stores, most urgent first'}
        actions={stores.length > 1 && <StorePicker stores={stores} value={store} allLabel="All stores" />}
      />
      <StepStrip page="overview" jobs={jobs} />

      {!hasCounts ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <h2 className="font-heading text-base font-semibold">Nothing to rank yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              The feed works from committed inventory counts. Once stores&apos; forms are reviewed and committed, what to send, numbers to check and products not
              selling show up here, most urgent first.
            </p>
            {canEdit && (
              <Link href="/uploads" className={cn(buttonVariants({size: 'sm'}), 'mt-1')}>
                <Upload className="size-4" /> Upload a scan
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<Filter> pill
              ariaLabel="Show actions"
              tint
              value={filter}
              onChange={(v) => setLp({show: v === 'all' ? '' : v, page: '1'})}
              options={[
                ...GROUPS.map((g) => ({
                  value: g,
                  label: GROUP[g].label,
                  count: counts[g],
                  dot: GROUP[g].dot,
                  hint:
                    g === 'send' || g === 'low'
                      ? `${GROUP[g].label}: ${GROUP[g].why}. Inventory's own list${g === 'low' ? ', less the ones already under Send today' : ''}.`
                      : `${GROUP[g].label}: ${GROUP[g].why}.`,
                })),
                {value: 'all' as const, label: 'All', count: counts.all, hint: 'Everything, most urgent first.'},
              ]}
            />
            <span className="text-xs text-muted-foreground">Send today and Running low are Inventory&apos;s lists</span>
          </div>

          <Card className="gap-0 py-0">
            <div className="flex items-center justify-end border-b border-border/70 px-4 py-2.5">
              <div className="relative w-full max-w-xs">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={lp.q}
                  onChange={(e) => setLp({q: e.target.value, page: '1'})}
                  placeholder="Search product or store"
                  aria-label="Search actions by product or store"
                  className="h-8 w-full rounded-md border border-border bg-background pr-7 pl-8 text-sm outline-none transition-colors hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                />
                {lp.q && (
                  <button type="button" aria-label="Clear search" onClick={() => setLp({q: '', page: '1'})} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
            {rows.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                {actions.length === 0 ? 'Nothing to act on. Every counted product has stock and is selling, and every store’s form is in.' : 'Nothing matches.'}
              </p>
            ) : (
              <TableScroll label="Actions, most urgent first">
                <table className="w-full min-w-[40rem] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border/70 text-left text-xs text-muted-foreground">
                      <th scope="col" className="h-10 pr-3 pl-4 font-medium">What</th>
                      {showStore && <th scope="col" className="h-10 px-3 font-medium">Where</th>}
                      <th scope="col" className="h-10 pr-4 pl-3 font-medium">To do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((a, i) => {
                      const g = groupOf(a);
                      const first = i === 0 || groupOf(rows[i - 1]) !== g;
                      const href = a.itemCode && a.storeCode ? `/stock/${encodeURIComponent(a.itemCode)}?store=${encodeURIComponent(a.storeCode)}` : a.itemCode ? `/stock/${encodeURIComponent(a.itemCode)}` : null;
                      return (
                        <GroupedRow key={`${a.storeCode}-${a.id}`} first={first} group={g} count={counts[g]} cols={showStore ? 3 : 2}>
                          <th scope="row" className="py-3 pr-3 pl-4 text-left font-medium">
                            <span className="flex items-start gap-2.5">
                              <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{background: GROUP[g].dot}} />
                              <span>
                                {href ? (
                                  <Link href={href} className="underline-offset-4 hover:underline">
                                    {a.title}
                                  </Link>
                                ) : (
                                  a.title
                                )}
                                <span className="block text-xs font-normal text-muted-foreground">{a.detail}</span>
                              </span>
                            </span>
                          </th>
                          {showStore && (
                            <td className="px-3 py-3 text-xs whitespace-nowrap">
                              {a.storeCode ? (
                                <>
                                  {a.storeName ? titleName(a.storeName) : `Store ${a.storeCode}`}
                                  {a.storeName && <span className="block text-[11px] text-muted-foreground tabular-nums">{a.storeCode}</span>}
                                </>
                              ) : (
                                <span className="text-muted-foreground">{a.storeName ?? 'All stores'}</span>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 pr-4 pl-3 whitespace-nowrap">
                            <TodoChip
                              label={JOB_LABEL(a)}
                              tone={a.kind === 'low' && a.cta.label === 'Send' ? 'var(--status-warn)' : GROUP[g].job}
                              href={a.cta.href}
                              hint={`${GROUP[g].label}: ${a.detail}`}
                              srSuffix={`${a.title}${a.storeName ? `, ${a.storeName}` : ''}`}
                            />
                          </td>
                        </GroupedRow>
                      );
                    })}
                  </tbody>
                </table>
              </TableScroll>
            )}
            <PagerBar page={page} pageCount={pageCount} total={shown.length} size={size} onPage={(n) => setLp({page: String(n)})} onSize={setSize} noun="actions" inset />
          </Card>
          <p className="text-xs text-muted-foreground">
            Numbers to check and Not selling use movement between consecutive counts. A product needs two counts before it can be judged on movement.
          </p>
        </>
      )}
    </div>
  );
}

/** A row, with its group's header row above it when it starts a group (or a page). */
function GroupedRow({first, group, count, cols, children}: {first: boolean; group: Group; count: number; cols: number; children: React.ReactNode}) {
  return (
    <>
      {first && (
        <tr className="border-b border-border/60 bg-muted/30">
          <th scope="colgroup" colSpan={cols} className="py-2 pr-3 pl-4 text-left text-xs font-normal">
            <span className="font-medium text-foreground">
              {GROUP[group].label} · {count.toLocaleString('en-US')}
            </span>{' '}
            <span className="text-muted-foreground">{GROUP[group].why}</span>
          </th>
        </tr>
      )}
      <tr className="border-b border-border/40 transition-colors duration-150 last:border-0 pointer-fine:hover:bg-muted/30">{children}</tr>
    </>
  );
}
