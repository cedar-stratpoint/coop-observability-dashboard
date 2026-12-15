'use client';

// Stock at one event (per-event stock, Dec 6): what was sent here, sold or sampled, moved away, and what is left.
// Since Dec 15 an ended event's leftovers go back to the Office on their own at 6:00 AM (closed, or past its end
// date, D9), unless "Keep at event" is on. One line under the figures always says what will happen next:
//   running or upcoming   "Leftovers go back to the Office at 6:00 AM after Dec 20."
//   ended, waiting        amber: "30 pieces left. They go back to the Office tomorrow at 6:00 AM." + Return now
//   ended, kept           neutral: "30 pieces kept here." + Return to Office / Move there
//   returned              green: "Returned 30 pieces to Office automatically on Dec 15, 6:00 AM."
// A short (negative) product is never moved; it is fixed with Edit stock on Inventory (D10).

import {useEffect, useRef, useState, useTransition} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Tooltip} from '@base-ui/react/tooltip';
import {ArrowRight, Check, Clock3, Package, Undo2} from 'lucide-react';
import {cn} from '@/lib/utils';
import {returnEventStockAction, setEventKeepStockAction} from '@/src/pos-transfer-actions';
import type {EventPoolStock} from '@/src/pos-event-stock-data';
import {AUTO_RETURN_TIME, shortDay, type StockPlace} from '@/src/pos-event-stock';
import {Hint} from './goldline-combo-chart';
import {ResultChip} from './result-chip';
import {PlaceSelect} from './place-select';

const pcs = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'piece' : 'pieces'}`;
const manilaWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
/** "today" before 6:00 AM Manila, else "tomorrow". */
function nextRunDay(): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', {timeZone: 'Asia/Manila', hour: 'numeric', hourCycle: 'h23'}).format(new Date()));
  return hour < 6 ? 'today' : 'tomorrow';
}

export function EventStockCard({eventId, stock, places, usingMock}: {
  eventId: string; stock: EventPoolStock; places: StockPlace[]; usingMock: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keep, setKeep] = useState(stock.keepStock);
  const targets = places.filter((p) => p.kind === 'event' && p.eventId !== eventId && p.state !== 'ended');
  const [target, setTarget] = useState(targets[0]?.code ?? '');
  const endsOn = places.find((p) => p.eventId === eventId)?.endsOn ?? null;

  const positive = stock.products.filter((p) => p.units > 0);
  const leftUnits = positive.reduce((n, p) => n + p.units, 0);
  const ended = stock.state === 'ended';
  const waiting = ended && leftUnits > 0 && !done;
  const nothingYet = stock.flow.sent === 0 && stock.products.length === 0;

  function move(to: string, toLabel: string) {
    setError(null);
    startTransition(async () => {
      const res = await returnEventStockAction({eventId, to});
      if (res.ok) {
        setDone(`Moved ${pcs(res.units)} to ${toLabel}.`);
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <section aria-labelledby="event-stock" className="mb-6 rounded-xl border bg-card p-5 shadow-[var(--elev-1)]">
      <Tooltip.Provider delay={350} closeDelay={60}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="event-stock" className="flex items-center gap-2 text-sm font-semibold"><Package className="size-4 text-muted-foreground" aria-hidden /> Stock at this event</h2>
          <div className="flex items-center gap-4">
            <KeepSwitch eventId={eventId} keep={keep} onChange={setKeep} disabled={usingMock} />
            <Link href="/inventory" className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">Open Inventory</Link>
          </div>
        </div>

        {nothingYet ? (
          <p className="text-sm text-muted-foreground">
            No stock sent here yet. {ended ? 'Sales at this event came out of the shared pool before each event had its own.' : 'Use Move stock on Inventory to send pieces from the Office.'}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 @container sm:grid-cols-4">
              <Stat label="Sent here" value={stock.flow.sent} hint="Moved in from Office or another event, added here, or carried over when each event got its own stock" />
              <Stat label="Sold or sampled" value={stock.flow.soldOrSampled} hint="Sales, free tastes and prizes, after voids and edits" />
              <Stat label="Moved away" value={stock.flow.movedOut} hint="Returned to Office (by a person or at 6:00 AM) or sent to another event" />
              <Stat label="Left" value={stock.left} strong tone={stock.left < 0 ? 'crit' : ended && stock.left > 0 ? 'warn' : undefined}
                hint={stock.left < 0 ? 'More was sold than was sent here' : 'Counted per product below'} />
            </dl>

            {waiting ? (
              <div className={cn('mt-4 rounded-lg border px-4 py-3', keep && 'bg-muted/40')}
                style={keep ? undefined : {borderColor: 'color-mix(in oklab, var(--status-warn) 35%, var(--border))', background: 'color-mix(in oklab, var(--status-warn) 9%, transparent)'}}>
                <p className="text-sm">
                  <span className="font-semibold tabular-nums">{pcs(leftUnits)}</span> left across {positive.length} {positive.length === 1 ? 'product' : 'products'}.{' '}
                  {keep ? 'Kept at this event, so nothing moves until someone moves it.' : `They go back to the Office ${nextRunDay()} at ${AUTO_RETURN_TIME}.`}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Hint hint={`Moves all ${pcs(leftUnits)} back to the Office now. It shows in each product's Stock history.`}>
                    <button type="button" disabled={pending || usingMock} onClick={() => move('office', 'Office')}
                      className={cn('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-[background-color,color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:opacity-50',
                        keep ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'border text-foreground hover:border-foreground/25')}>
                      <Undo2 className="size-3.5" aria-hidden /> {pending ? 'Moving…' : keep ? `Return ${leftUnits.toLocaleString()} to Office` : 'Return now'}
                    </button>
                  </Hint>
                  {targets.length > 0 && (
                    <span className="flex w-full min-w-0 items-center gap-2 sm:inline-flex sm:w-auto">
                      <span className="text-xs text-muted-foreground">or</span>
                      <span className="min-w-0 flex-1 sm:w-56 sm:flex-none"><PlaceSelect places={targets} value={target} onChange={setTarget} ariaLabel="Move leftovers to" /></span>
                      <Hint hint="Moves all leftover pieces straight to the event you picked. It shows in each product's Stock history.">
                        <button type="button" disabled={pending || usingMock || !target}
                          onClick={() => move(target, targets.find((t) => t.code === target)?.label ?? 'that event')}
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs font-medium text-muted-foreground transition-[color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-foreground/25 hover:text-foreground active:scale-[0.97] disabled:opacity-50">
                          Move there <ArrowRight className="size-3.5" aria-hidden />
                        </button>
                      </Hint>
                    </span>
                  )}
                </div>
                {pending && <div aria-hidden className="mt-3 h-0.5 overflow-hidden rounded-full bg-muted"><div className="skel-bone h-full w-full" /></div>}
              </div>
            ) : stock.lastAutoReturn && !done && leftUnits === 0 ? (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--status-good)]"
                style={{background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}>
                <Check className="size-3.5" aria-hidden />
                Returned {pcs(stock.lastAutoReturn.units)} to Office automatically on {manilaWhen(stock.lastAutoReturn.at)}
              </p>
            ) : !ended && !done ? (
              <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock3 className="size-3.5 shrink-0" aria-hidden />
                {keep
                  ? 'Kept at event: leftovers stay here after it ends, until someone moves them.'
                  : `Leftovers go back to the Office at ${AUTO_RETURN_TIME}${endsOn ? ` after ${shortDay(endsOn)}` : ' after it ends'}.`}
              </p>
            ) : null}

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
                More was sold than was sent here, so these stay behind. Count what is really left and fix it with Edit stock on <Link href="/inventory" className="underline underline-offset-4 hover:text-foreground">Inventory</Link>.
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
      </Tooltip.Provider>
    </section>
  );
}

// "Keep at event" (Dec 15). Optimistic: the knob moves on click, the switch locks with a thin sweep while it saves,
// then a result chip lands for a moment ("Kept at event" / "Back at 6:00 AM"). A failed save puts it back.
function KeepSwitch({eventId, keep, onChange, disabled}: {eventId: string; keep: boolean; onChange: (v: boolean) => void; disabled: boolean}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [landed, setLanded] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {if (timer.current) clearTimeout(timer.current);}, []);

  function toggle() {
    const next = !keep;
    onChange(next);
    setLanded(null);
    startTransition(async () => {
      const res = await setEventKeepStockAction({eventId, keep: next});
      if (!res.ok) {
        onChange(!next);
        setLanded(null);
        return;
      }
      setLanded(next ? 'Kept at event' : `Back at ${AUTO_RETURN_TIME}`);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setLanded(null), 1600);
      router.refresh();
    });
  }

  return (
    <span className="relative inline-flex items-center gap-2">
      {landed && <ResultChip className="absolute right-full mr-2">{landed}</ResultChip>}
      <Hint hint={keep
        ? `Leftovers stay here after the event ends. Turn off to send them back to the Office at ${AUTO_RETURN_TIME}.`
        : `Leftovers go back to the Office at ${AUTO_RETURN_TIME} after the event ends. Turn on to keep them here.`}>
        <button type="button" role="switch" aria-checked={keep} disabled={disabled || pending} onClick={toggle}
          className="inline-flex items-center gap-2 rounded-md text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60">
          <span aria-hidden className={cn('relative h-4.5 w-8 overflow-hidden rounded-full transition-colors duration-150', keep ? 'bg-primary' : 'bg-muted-foreground/30')}>
            <span className={cn('absolute left-0.5 top-0.5 size-3.5 rounded-full bg-background shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none', keep && 'translate-x-3.5')} />
            {pending && <span className="skel-bone absolute inset-0 opacity-60" />}
          </span>
          <span className={keep ? 'text-foreground' : 'text-muted-foreground'}>Keep at event</span>
        </button>
      </Hint>
    </span>
  );
}

function Stat({label, value, hint, strong, tone}: {label: string; value: number; hint: string; strong?: boolean; tone?: 'warn' | 'crit'}) {
  return (
    <Hint hint={hint}>
      <div tabIndex={0} className="cursor-help rounded-lg bg-muted/50 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
        <dt className="text-[11px] text-muted-foreground">{label}</dt>
        <dd className={cn('mt-0.5 tabular-nums', strong ? 'text-lg font-semibold' : 'text-base font-medium',
          tone === 'crit' && 'text-[var(--status-crit)]', tone === 'warn' && 'text-[var(--status-warn)]')}>
          {value < 0 ? `short ${Math.abs(value)}` : value.toLocaleString()}
        </dd>
      </div>
    </Hint>
  );
}
