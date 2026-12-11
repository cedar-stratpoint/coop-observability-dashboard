'use client';

// Make purchase orders, with a look first (owner, Dec 10): "add a confirmation modal for Make PO. Along with the modal, a
// list of what products shall be PO'd. Then once this is done, I want the user to know which to look next, which is
// Orders… the transition from it must be smooth enough that the user knows what he/she is doing."
//
// One dialog, three moments in place (no second modal): what will be ordered (per store, product and units) → making
// (the button says so, the list dims) → done (the orders it made, the flow moving from Ship to Receive, and Go to Orders,
// which opens Orders with the new orders marked). Orders is prefetched as soon as they're made, so the hop is instant.

import {useEffect, useMemo, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowRight, Check, ClipboardList, Loader2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {ModalShell, useModalExit} from '@/components/analyst/modal-shell';
import {startStepNav} from '@/components/analyst/step-pending';
import {STEPS} from '@/src/goldline-steps';
import {titleName} from '@/src/goldline-ui';
import {cn} from '@/lib/utils';

export type OrderLine = {id: string; storeCode: string; storeName: string | null; name: string; qty: number};
export type MadeOrder = {id: string; number: string; storeCode: string};
type Result = {ok: true; lines: number; orders: MadeOrder[]} | {ok: false; error: string};

const num = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export function MakeOrdersDialog({lines, title, onMake, onClose}: {lines: OrderLine[]; title: string; onMake: () => Promise<Result>; onClose: () => void}) {
  const router = useRouter();
  const {closing, close} = useModalExit(onClose);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{lines: number; orders: MadeOrder[]} | null>(null);

  const stores = useMemo(() => {
    const m = new Map<string, {code: string; name: string; lines: OrderLine[]; units: number}>();
    for (const l of lines) {
      const g = m.get(l.storeCode) ?? {code: l.storeCode, name: l.storeName ? titleName(l.storeName) : `Store ${l.storeCode}`, lines: [], units: 0};
      g.lines.push(l);
      g.units += l.qty;
      m.set(l.storeCode, g);
    }
    return [...m.values()];
  }, [lines]);
  const units = lines.reduce((a, l) => a + l.qty, 0);
  const nameOf = new Map(stores.map((s) => [s.code, s.name]));
  const ordersHref = done?.orders.length ? `/stock/orders?new=${done.orders.map((o) => o.id).join(',')}` : '/stock/orders';

  // Orders is the next stop: have it ready before the click.
  useEffect(() => {
    if (done) router.prefetch(ordersHref);
  }, [done, ordersHref, router]);

  const make = () =>
    start(async () => {
      setError(null);
      const res = await onMake();
      if (!res.ok) return setError(res.error);
      setDone({lines: res.lines, orders: res.orders});
    });
  const goToOrders = () => {
    startStepNav('/stock/orders');
    router.push(ordersHref);
  };

  return (
    <ModalShell closing={closing} onBackdropClick={pending ? () => {} : close} backdropLabel="Close" labelledBy="make-orders-title" panelClassName="flex max-h-[min(44rem,calc(100dvh-2rem))] w-full max-w-lg flex-col rounded-2xl border bg-popover shadow-lg">
      {!done ? (
        <>
          <div className="flex flex-col gap-1 px-6 pt-6">
            <h2 id="make-orders-title" className="font-heading text-lg font-semibold">
              {title}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              {stores.length === 1 ? 'One purchase order' : `One purchase order for each of ${num(stores.length)} stores`}, sent today. Lines you approve later today join the same
              order.
            </p>
          </div>
          {/* What will be ordered */}
          <div className={cn('mt-4 min-h-0 flex-1 overflow-y-auto border-y px-6 py-3 transition-opacity duration-200', pending && 'opacity-60')}>
            <ul className="flex flex-col gap-4">
              {stores.map((s) => (
                <li key={s.code} className="flex flex-col gap-1.5">
                  <p className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">
                      {s.name} <span className="text-xs font-normal text-muted-foreground tabular-nums">{s.code}</span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {plural(s.lines.length, 'product')} · {plural(s.units, 'unit')}
                    </span>
                  </p>
                  <ul className="flex flex-col divide-y divide-border/60 rounded-lg border">
                    {s.lines.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0 truncate">{l.name}</span>
                        <span className="shrink-0 font-semibold tabular-nums">{num(l.qty)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <p className="text-sm text-muted-foreground tabular-nums">
              <b className="font-semibold text-foreground">{plural(lines.length, 'line')}</b> · {plural(units, 'unit')}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button onClick={make} disabled={pending || !lines.length} aria-busy={pending || undefined}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : <ClipboardList className="size-4" />}
                {pending ? 'Making…' : stores.length === 1 ? 'Make the order' : `Make ${num(stores.length)} orders`}
              </Button>
            </div>
            {error && (
              <p role="alert" className="w-full text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        </>
      ) : (
        <div role="status" className="flex flex-col gap-5 p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--status-good)_16%,transparent)] text-[var(--status-good)] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] animate-in zoom-in-75 fade-in-0 motion-reduce:animate-none">
              <Check className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="make-orders-title" className="font-heading text-lg font-semibold">
                {done.orders.length === 1 ? `${done.orders[0].number} made` : `${num(done.orders.length)} purchase orders made`}
              </h2>
              <p className="text-sm text-muted-foreground">
                {plural(done.lines, 'line')} sent to {done.orders.length === 1 ? (nameOf.get(done.orders[0].storeCode) ?? `store ${done.orders[0].storeCode}`) : `${num(done.orders.length)} stores`}.
              </p>
            </div>
          </div>

          {done.orders.length > 1 && (
            <ul className="flex max-h-40 flex-col divide-y divide-border/60 overflow-y-auto rounded-lg border text-sm">
              {done.orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="font-mono text-xs">{o.number}</span>
                  <span className="truncate">{nameOf.get(o.storeCode) ?? `Store ${o.storeCode}`}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Where the work goes next: Ship is done, Receive is the next stop (the same steps as the strip). */}
          <FlowNext />

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={close}>
              Stay on Restock
            </Button>
            <Button onClick={goToOrders} autoFocus>
              Go to Orders <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}

/** Decide ✓ · Ship ✓ › Receive, the next step lit; Receive's ring draws in once (skipped under reduced motion). */
function FlowNext() {
  const at = (key: string) => STEPS.find((s) => s.key === key)!;
  const decide = at('decide');
  const ship = at('ship');
  const receive = at('receive');
  const doneChip = (s: typeof decide) => (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground" style={{background: `color-mix(in oklab, ${s.colour} 14%, var(--card))`}}>
      <Check className="size-3.5" style={{color: s.colour}} aria-hidden /> {s.label}
    </span>
  );
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Decide and Ship done; Receive is next">
        {doneChip(decide)}
        <span className="text-muted-foreground" aria-hidden>
          ›
        </span>
        {doneChip(ship)}
        <span className="text-muted-foreground" aria-hidden>
          ›
        </span>
        <span
          className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[var(--background)] delay-150 duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] animate-in zoom-in-90 fade-in-0 fill-mode-backwards motion-reduce:animate-none"
          style={{background: receive.colour, boxShadow: `0 0 0 3px color-mix(in oklab, ${receive.colour} 30%, transparent)`}}
        >
          {receive.n} {receive.label}
        </span>
      </div>
      <p className="text-sm">
        <span className="font-medium">Next, on Orders:</span> <span className="text-muted-foreground">when the stock reaches the store, record what arrived.</span>
      </p>
    </div>
  );
}
