import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {getOpsData} from '@/src/goldline-ops-data';
import {buildActions} from '@/src/goldline-actions';
import {getBoardData} from '@/src/goldline-board-data';
import {buildBoard, inFocus, manilaDate} from '@/src/goldline-supply';
import {getRestockRun} from '@/src/goldline-restock-data';
import {restockItemHref} from '@/src/goldline-restock-item';
import {GoldlineActionsView, type FeedAction} from '@/components/analyst/goldline-actions-view';
import {NO_JOBS, stockJobs} from '@/src/goldline-stock-jobs';

export const dynamic = 'force-dynamic';

// Goldline Action Feed (plan §07h; Dec 9 first-glance plan, P5). Everything that needs doing at the
// stores, most urgent first, for all stores (each row tagged with its store) or one via ?store=.
// Counts missing, numbers to check and products not selling come from stock movement (getOpsData),
// working from the newest half month. Send today and Running low are Inventory's own lists (the
// same board), so the two pages never disagree. Company + store-scope fenced in the loaders.
export default async function Page(props: {searchParams: Promise<{store?: string}>}) {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Pick a company you belong to to see its action feed.</p>
      </div>
    );
  }
  const {store: requested} = await props.searchParams;
  const scope = ctx.storeScope ?? null;
  const today = manilaDate();
  const [ops, board, jobs] = await Promise.all([getOpsData(ctx.companyId, scope), getBoardData(ctx.companyId, scope), stockJobs(ctx.companyId, scope).catch(() => NO_JOBS)]);
  const store = ops.stores.some((s) => s.storeCode === requested) ? (requested as string) : null;
  const run = await getRestockRun(ctx.companyId, today, store, scope).catch(() => null);
  // Products with a suggestion waiting on Restock (this half month), so Running low can say "Decide on Restock" (Q3: else Send).
  const pending = new Set((run?.lines ?? []).filter((l) => l.state === 'send' && l.decision === 'pending').map((l) => l.itemCode));
  const catalog = Object.fromEntries(Object.entries(ops.catalog).map(([code, c]) => [code, {name: c.name, price: c.price}]));
  const storeName = new Map(ops.stores.map((s) => [s.storeCode, s.storeName]));

  const fromMovement: FeedAction[] = ops.stores
    .filter((s) => !store || s.storeCode === store)
    .flatMap((s) =>
      buildActions({
        storeCode: s.storeCode,
        items: s.movement.items,
        catalog,
        countedCurrent: s.countedCurrent,
        currentPeriod: ops.currentPeriod,
        lastCountEnd: s.movement.latest?.period_end ?? null,
      })
        .filter((a) => a.kind !== 'reorder')
        .map((a) => ({...a, storeCode: s.storeCode, storeName: s.storeName})),
    );

  const rows = buildBoard({stores: board.stores, catalog: board.catalog, warehouse: board.warehouse, config: board.config, shipments: board.shipments, currentMonth: board.currentMonth, today: board.today, store}).filter((r) => !r.hidden);
  // The Where column for one product across stores: how many need it, of the stores that counted it.
  const where = (r: (typeof rows)[number]) =>
    store
      ? (storeName.get(store) ?? null)
      : r.storesNeeding > 0 && r.storesCounted > 0
        ? `${r.storesNeeding} of ${r.storesCounted} ${r.storesCounted === 1 ? 'store' : 'stores'}`
        : r.storesCounted > 0
          ? `${r.storesCounted} ${r.storesCounted === 1 ? 'store' : 'stores'} counted`
          : null;
  const q = (r: (typeof rows)[number], focus: string) => {
    const p = new URLSearchParams({focus, q: r.itemCode});
    if (store) p.set('store', store);
    return `/stock?${p}`;
  };
  const value = (r: (typeof rows)[number]) => (r.need || 1) * (r.price ?? 0);
  const send: FeedAction[] = rows
    .filter((r) => inFocus(r, 'shipNow', board.today))
    .map((r) => ({
      id: `send-${r.itemCode}`,
      kind: 'send',
      severity: 'critical',
      title: r.status === 'out' ? `${r.name} is out of stock` : `${r.name} runs out before a delivery could arrive`,
      detail: `${r.need ? `Send ${r.need.toLocaleString('en-US')}` : 'Send stock'}${r.status === 'out' ? '' : ' today'}`,
      impact: value(r),
      itemCode: r.itemCode,
      cta: {label: 'Send', href: q(r, 'shipNow')},
      storeCode: store ?? '',
      storeName: where(r),
    }));
  const sending = new Set(send.map((a) => a.itemCode));
  const low: FeedAction[] = rows
    .filter((r) => inFocus(r, 'reorder', board.today) && !sending.has(r.itemCode))
    .map((r) => ({
      id: `low-${r.itemCode}`,
      kind: 'low',
      severity: 'warn',
      title: r.status === 'out' ? `${r.name} is out of stock` : `${r.name} is running low`,
      detail: pending.has(r.itemCode) ? 'Restock has a suggestion waiting for your OK' : 'No suggestion on Restock for it yet · send it from Inventory',
      impact: value(r),
      itemCode: r.itemCode,
      cta: pending.has(r.itemCode) ? {label: 'Decide on Restock', href: restockItemHref(r.itemCode, store)} : {label: 'Send', href: q(r, 'reorder')},
      storeCode: store ?? '',
      storeName: where(r),
    }));

  const ORDER = {gap: 0, send: 1, low: 2, reorder: 3, anomaly: 4, dead: 5} as const;
  const actions = [...fromMovement, ...send, ...low].sort(
    (a, b) => ORDER[a.kind] - ORDER[b.kind] || b.impact - a.impact || `${a.storeCode}-${a.id}`.localeCompare(`${b.storeCode}-${b.id}`),
  );

  return (
    <GoldlineActionsView
      actions={actions}
      stores={ops.stores.map((s) => ({code: s.storeCode, name: s.storeName}))}
      store={store}
      period={ops.currentPeriod}
      hasCounts={Boolean(ops.currentPeriod)}
      canEdit={canEditData(ctx.role)}
      jobs={jobs}
    />
  );
}
