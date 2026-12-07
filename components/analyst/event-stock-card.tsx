'use client';

// Stock at one event (per-event stock, Dec 6): what was sent here, sold or
// sampled, moved away, and what is left. Once the event has ended (closed or past
// its end date, D9) and units are left, the card asks a person what to do with
// them (D2): Return to Office, or move them to another running or upcoming event.
// Nothing moves on its own. A short (negative) product can't be returned; it is
// fixed with Edit stock on Inventory (D10).

import {useState, useTransition} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowRight, Check, Package, Undo2} from 'lucide-react';
import {cn} from '@/lib/utils';
import {returnEventStockAction} from '@/src/pos-transfer-actions';
import type {EventPoolStock} from '@/src/pos-event-stock-data';
import type {StockPlace} from '@/src/pos-event-stock';
import {PlaceSelect} from './place-select';

export function EventStockCard({eventId, stock, places, usingMock}: {
  eventId: string; stock: EventPoolStock; places: StockPlace[]; usingMock: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const targets = places.filter((p) => p.kind === 'event' && p.eventId !== eventId && p.state !== 'ended');
  const [target, setTarget] = useState(targets[0]?.code ?? '');

  const positive = stock.products.filter((p) => p.units > 0);
  const leftUnits = positive.reduce((n, p) => n + p.units, 0);
  const ended = stock.state === 'ended';
  const askLeftovers = ended && leftUnits > 0 && !done;
  const nothingYet = stock.flow.sent === 0 && stock.products.length === 0;

  function move(to: string, toLabel: string) {
    setError(null);
    startTransition(async () => {
      const res = await returnEventStockAction({eventId, to});
      if (res.ok) {
        setDone(`Moved ${res.units.toLocaleString()} ${res.units === 1 ? 'unit' : 'units'} to ${toLabel}.`);
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <section aria-labelledby="event-stock" className="mb-6 rounded-xl border bg-card p-5 shadow-[var(--elev-1)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="event-stock" className="flex items-center gap-2 text-sm font-semibold"><Package className="size-4 text-muted-foreground" aria-hidden /> Stock at this event</h2>
        <Link href="/inventory" className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">Open Inventory</Link>
      </div>

      {nothingYet ? (
        <p className="text-sm text-muted-foreground">
          No stock sent here yet. {ended ? 'Sales at this event came out of the shared pool before each event had its own.' : 'Use Move stock on Inventory to send units from Office.'}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 @container sm:grid-cols-4">
            <Stat label="Sent here" value={stock.flow.sent} hint="Moved in from Office or another event, added here, or carried over when each event got its own stock" />
            <Stat label="Sold or sampled" value={stock.flow.soldOrSampled} hint="Sales, free tastes and prizes, after voids and edits" />
            <Stat label="Moved away" value={stock.flow.movedOut} hint="Returned to Office or sent to another event" />
            <Stat label="Left" value={stock.left} strong tone={stock.left < 0 ? 'crit' : ended && stock.left > 0 ? 'warn' : undefined}
              hint={stock.left < 0 ? 'More was sold than was sent here' : 'Counted per product below'} />
          </dl>

          {askLeftovers && (
            <div className="mt-4 rounded-lg border px-4 py-3"
              style={{borderColor: 'color-mix(in oklab, var(--status-warn) 35%, var(--border))', background: 'color-mix(in oklab, var(--status-warn) 9%, transparent)'}}>
              <p className="text-sm">
                <span className="font-semibold tabular-nums">{leftUnits.toLocaleString()} {leftUnits === 1 ? 'unit' : 'units'}</span> left across {positive.length} {positive.length === 1 ? 'product' : 'products'}. This event has ended, so send them somewhere they can sell.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" disabled={pending || usingMock} onClick={() => move('office', 'Office')}
                  title={`Moves all ${leftUnits} units back to Office in one go. Logged in the stock history.`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-primary/90 active:scale-[0.97] disabled:opacity-50">
                  <Undo2 className="size-3.5" aria-hidden /> {pending ? 'Moving…' : `Return ${leftUnits.toLocaleString()} to Office`}
                </button>
                {targets.length > 0 && (
                  <span className="flex w-full min-w-0 items-center gap-2 sm:inline-flex sm:w-auto">
                    <span className="text-xs text-muted-foreground">or</span>
                    <span className="min-w-0 flex-1 sm:w-56 sm:flex-none"><PlaceSelect places={targets} value={target} onChange={setTarget} ariaLabel="Move leftovers to" /></span>
                    <button type="button" disabled={pending || usingMock || !target}
                      onClick={() => move(target, targets.find((t) => t.code === target)?.label ?? 'that event')}
                      title="Moves all leftover units straight to the event you picked. Logged in the stock history."
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-medium text-muted-foreground transition-[color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-foreground/25 hover:text-foreground active:scale-[0.97] disabled:opacity-50">
                      Move there <ArrowRight className="size-3.5" aria-hidden />
                    </button>
                  </span>
                )}
              </div>
              {pending && <div aria-hidden className="mt-3 h-0.5 overflow-hidden rounded-full bg-muted"><div className="skel-bone h-full w-full" /></div>}
            </div>
          )}

          {done && (
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--status-good)]"
              style={{background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}>
              <Check className="size-3.5" aria-hidden /> {done}
            </p>
          )}
          {error && <p className="mt-3 text-xs text-destructive">{error}</p>}

          {stock.shortProducts > 0 && (
            <p className="mt-4 text-xs text-muted-foreground">
              <span className="font-medium text-[var(--status-crit)]">Short on {stock.shortProducts} {stock.shortProducts === 1 ? 'product' : 'products'}.</span>{' '}
              More was sold than was sent here. Count what is really left and fix it with Edit stock on <Link href="/inventory" className="underline underline-offset-4 hover:text-foreground">Inventory</Link>.
            </p>
          )}

          {stock.products.length > 0 && (
            <details className="group mt-4">
              <summary className="cursor-pointer list-none text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                <span className="underline-offset-4 group-open:underline">What&apos;s here, by product</span> <span className="font-mono tabular-nums">({stock.products.length})</span>
              </summary>
              <ul className="mt-2 divide-y rounded-lg border">
                {stock.products.map((p) => (
                  <li key={p.product_id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <Link href={`/inventory/${p.product_id}`} className="min-w-0 truncate transition-colors hover:text-primary">{p.name}</Link>
                    <span className={cn('shrink-0 font-mono text-xs tabular-nums', p.units < 0 ? 'text-[var(--status-crit)]' : 'text-foreground')}>
                      {p.units < 0 ? `short ${Math.abs(p.units)}` : p.units.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function Stat({label, value, hint, strong, tone}: {label: string; value: number; hint: string; strong?: boolean; tone?: 'warn' | 'crit'}) {
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2.5" title={hint}>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className={cn('mt-0.5 tabular-nums', strong ? 'text-lg font-semibold' : 'text-base font-medium',
        tone === 'crit' && 'text-[var(--status-crit)]', tone === 'warn' && 'text-[var(--status-warn)]')}>
        {value < 0 ? `short ${Math.abs(value)}` : value.toLocaleString()}
      </dd>
    </div>
  );
}
