import Link from 'next/link';
import {ArrowRight, Check, PackageCheck} from 'lucide-react';
import {buttonVariants} from '@/components/ui/button';
import {cn} from '@/lib/utils';

// Orders, before the first purchase order (owner, Dec 3: "make this look more aesthetic, use
// graphics if necessary", keep the Go to Restock button). Instead of an icon and a list, the
// card draws the trip an order takes, in Coop's own UI language (as the sign-in showcase does):
// a Restock run with approved lines, the purchase order it becomes (a white paper sheet, fixed
// inks in both themes, like every document in Coop), and the delivery counted as received.
// Each picture keeps its numbered step underneath. Illustrative only: no tenant's names or
// figures. Static on arrival (an empty state isn't a moment that happens while you watch).

const STEPS = [
  {title: 'Decide', body: 'Approve what each store gets on Restock.'},
  {title: 'Ship', body: 'Make purchase orders: one per store, and its lines leave the warehouse.'},
  {title: 'Receive', body: 'Record what arrives. It counts as delivered in the next form check.'},
] as const;

const good = (p: number) => `color-mix(in oklab, var(--status-good) ${p}%, transparent)`;
const warn = (p: number) => `color-mix(in oklab, var(--status-warn) ${p}%, transparent)`;

export function OrdersEmpty() {
  return (
    <section aria-labelledby="orders-empty-title" className="relative overflow-hidden rounded-xl border bg-card shadow-[var(--elev-1)]">
      {/* Texture: a faint dot grid fading out from the top, and one soft glow of the brand green. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]"
        style={{backgroundImage: 'radial-gradient(color-mix(in oklab, var(--foreground) 13%, transparent) 1px, transparent 1px)', backgroundSize: '20px 20px'}}
      />
      <div aria-hidden className="pointer-events-none absolute -top-48 left-1/2 size-[30rem] -translate-x-1/2 rounded-full opacity-50 blur-3xl" style={{background: 'color-mix(in oklab, var(--primary) 16%, transparent)'}} />

      <div className="relative flex flex-col items-center gap-10 px-5 py-12 text-center sm:px-8 sm:py-16">
        <div className="flex max-w-lg flex-col items-center gap-2">
          <h2 id="orders-empty-title" className="font-heading text-2xl font-semibold tracking-tight">
            No purchase orders yet
          </h2>
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">Orders start on Restock, once a store's count is in. Here is the trip each one takes: Decide, Ship, Receive.</p>
        </div>

        <ol className="grid w-full max-w-4xl grid-cols-1 gap-8 sm:grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1fr)_2.5rem_minmax(0,1fr)] sm:gap-0">
          <Step n={1} art={<RunArt />} />
          <Connector />
          <Step n={2} art={<PaperArt />} />
          <Connector />
          <Step n={3} art={<ParcelArt />} />
        </ol>

        <Link href="/stock/restock" className={cn(buttonVariants({size: 'lg'}), 'group/cta px-5')}>
          Go to Restock
          <ArrowRight className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] pointer-fine:group-hover/cta:translate-x-0.5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/** One stop on the trip: its picture on a fixed-height stage, then the numbered step. */
function Step({n, art}: {n: 1 | 2 | 3; art: React.ReactNode}) {
  const s = STEPS[n - 1];
  return (
    <li className="flex min-w-0 flex-col items-center gap-5">
      <div aria-hidden className="flex h-44 w-full items-center justify-center">
        {art}
      </div>
      <div className="flex max-w-[15rem] flex-col items-center gap-1.5">
        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
          <span className="grid size-5 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background tabular-nums">{n}</span>
          {s.title}
        </span>
        <span className="text-[13px] leading-relaxed text-pretty text-muted-foreground">{s.body}</span>
      </div>
    </li>
  );
}

/** The dashed path between two stops, level with the pictures (wide screens only). */
function Connector() {
  return (
    <li aria-hidden className="hidden h-44 items-center sm:flex">
      <span className="relative h-px w-full" style={{backgroundImage: 'linear-gradient(to right, color-mix(in oklab, var(--foreground) 28%, transparent) 50%, transparent 0)', backgroundSize: '6px 1px'}}>
        <span className="absolute top-1/2 -right-0.5 size-1.5 -translate-y-1/2 rotate-45 border-t border-r" style={{borderColor: 'color-mix(in oklab, var(--foreground) 40%, transparent)'}} />
      </span>
    </li>
  );
}

const MINI = 'w-full max-w-[12.5rem] rounded-xl border bg-background/85 p-3.5 text-left shadow-[0_18px_40px_-26px_rgb(0_0_0/0.5)] backdrop-blur-sm';

/** 1 · A Restock run card: three lines, two approved, one still to decide. */
function RunArt() {
  const rows = [
    {w: '68%', qty: 12, done: true},
    {w: '52%', qty: 6, done: true},
    {w: '60%', qty: 9, done: false},
  ];
  return (
    <div className={cn(MINI, 'flex flex-col gap-2.5')}>
      <span className="text-[11px] font-medium text-muted-foreground">Restock</span>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="h-1.5 rounded-full bg-muted-foreground/25" style={{width: r.w}} />
          <span className="ml-auto text-[11px] font-medium text-muted-foreground tabular-nums">{r.qty}</span>
          {r.done ? (
            <span className="grid size-4 shrink-0 place-items-center rounded-full" style={{background: good(18), color: 'var(--status-good)'}}>
              <Check className="size-2.5" strokeWidth={3} />
            </span>
          ) : (
            <span className="size-4 shrink-0 rounded-full border border-dashed" style={{borderColor: warn(70)}} />
          )}
        </div>
      ))}
      <span className="mt-0.5 self-start rounded-full px-2 py-0.5 text-[10px] font-medium" style={{background: good(16), color: 'color-mix(in oklab, var(--status-good) 75%, var(--foreground))'}}>
        2 approved
      </span>
    </div>
  );
}

/** 2 · The purchase order for the two approved lines: a white paper sheet with one behind it. Fixed inks: a document looks
 *  the same in both themes. */
function PaperArt() {
  const ink = '#2B2620';
  const rule = '#E6E0D6';
  return (
    <div className="relative h-40 w-32">
      <div className="absolute inset-0 translate-x-2 translate-y-1 rotate-[5deg] rounded-md bg-white/70 shadow-[0_10px_24px_-14px_rgb(0_0_0/0.45)]" />
      <div className="absolute inset-0 -rotate-[2deg] rounded-md bg-white p-3 shadow-[0_16px_34px_-16px_rgb(0_0_0/0.55)]" style={{color: ink}}>
        <div className="flex items-center justify-between">
          <span className="text-[8px] font-bold tracking-[0.12em]">PURCHASE ORDER</span>
        </div>
        <span className="mt-1.5 block h-1 w-12 rounded-full" style={{background: '#CFC7BA'}} />
        <div className="mt-3 flex flex-col">
          {[70, 54].map((w, i) => (
            <div key={i} className="flex items-center gap-1.5 border-b py-1.5" style={{borderColor: rule}}>
              <span className="h-1 rounded-full" style={{width: `${w}%`, background: '#D9D2C6'}} />
              <span className="ml-auto text-[8px] font-semibold tabular-nums">{[12, 6][i]}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[8px] font-semibold">Total</span>
          <span className="text-[8px] font-bold tabular-nums">18</span>
        </div>
        <span className="absolute right-2.5 bottom-2.5 rounded-full px-1.5 py-0.5 text-[8px] font-semibold" style={{background: '#E3EFE7', color: '#336C4F'}}>
          Shipped
        </span>
      </div>
    </div>
  );
}

/** 3 · The delivery, counted in: a parcel and the received meter the Orders table shows. */
function ParcelArt() {
  return (
    <div className={cn(MINI, 'flex flex-col items-center gap-3 text-center')}>
      <span className="grid size-12 place-items-center rounded-2xl" style={{background: good(15), color: 'var(--status-good)'}}>
        <PackageCheck className="size-6" strokeWidth={1.75} />
      </span>
      <div className="flex w-full flex-col gap-1.5">
        <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <span className="block h-full w-full rounded-full" style={{background: 'color-mix(in oklab, var(--status-good) 75%, transparent)'}} />
        </span>
        <span className="text-[11px] font-medium text-muted-foreground tabular-nums">Received 2 of 2 lines</span>
      </div>
    </div>
  );
}
