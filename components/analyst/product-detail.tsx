'use client';

// Zoomy (Stratpoint Offline) product page, reached from a row on Inventory. Redesigned Dec 14 (owner: "utilize the
// whole page… more modern and aesthetic… as if users are in a hurry, and they can understand on first glance"),
// following the Nichido product page the owner approved:
//   1. a header (back to Inventory, the name, line · SKU · price);
//   2. one "what to do" card: a state pill, one sentence, one line of why, and four figures under it
//      (on hand with each event's count on hover, sold last month, how long it lasts, suggested order);
//   3. the chart beside a column for "where the stock is" (Office and each event, drawn to scale) and the
//      stock history, filling the width (GL_PAGE) instead of a narrow centred column.
// The chart explainer lives in an ⓘ; the marks are named on the chart itself.

import {useState} from 'react';
import Link from 'next/link';
import {ArrowLeft, Check, TriangleAlert} from 'lucide-react';
import {Tooltip} from '@base-ui/react/tooltip';
import {cn} from '@/lib/utils';
import {formatPeso} from '@/src/pos-format';
import {GL_PAGE} from '@/src/goldline-ui';
import {productVerdict, type VerdictTone} from '@/src/pos-product-verdict';
import {unitsText, type EventStockLine, type StockPlace} from '@/src/pos-event-stock';
import {StockSalesChart} from './stock-sales-chart';
import {Hint, YearToggle} from './goldline-combo-chart';
import {AddStockButton} from './add-stock-button';
import {TransferStockButton} from './transfer-stock-button';
import {InfoTip} from './info-tip';
import {EventStockTip} from './event-stock-tip';
import {placeDot} from './place-select';
import type {ProductDetail} from '@/src/pos-product-detail';

type PlaceStock = {office: number; event: number; pools: Record<string, number>; lines: EventStockLine[]};

const TONE: Record<VerdictTone, string> = {crit: 'var(--status-crit)', warn: 'var(--status-warn)', good: 'var(--status-good)'};
const CARD = 'rounded-xl border bg-card shadow-[var(--elev-1)]';
const when = (iso: string) => new Date(iso).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
const n = (v: number) => v.toLocaleString('en-US');

export function ProductDetailView({detail, placeStock, places = [], backHref = '/inventory', boxme, boxmeFirst = false}: {
  detail: ProductDetail; placeStock?: PlaceStock | null; places?: StockPlace[]; backHref?: string; boxme?: React.ReactNode; boxmeFirst?: boolean;
}) {
  const {product, forecast, series, chart, yoy, hasLastYear, lastCountedWeeksAgo, countsMatched, latestRealLabel, history} = detail;
  const [vsLastYear, setVsLastYear] = useState(false);
  const lastMonthSold = series.length >= 2 ? series[series.length - 2].sold : 0;
  const threeMonths = series.reduce((s, m) => s + m.sold, 0);
  const verdict = productVerdict({
    stock: product.stock, office: placeStock?.office, runningEvents: places.filter((p) => p.kind === 'event' && p.state === 'running').length,
    forecast, soldLastMonth: lastMonthSold, soldThreeMonths: threeMonths,
  });
  const out = product.stock <= 0 || forecast?.status === 'out';
  const meta = [product.category ?? product.product_line, product.product_id, product.price != null ? formatPeso(product.price) : null]
    .filter((v): v is string => Boolean(v));

  return (
    <div className={GL_PAGE}>
      <header className="flex flex-col gap-2">
        <Link href={backHref} className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden /> Inventory
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-medium tracking-tight text-balance md:text-[30px] md:leading-tight">{product.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
            {meta.map((v, i) => (
              <span key={v} className="inline-flex items-center gap-2.5">
                {i > 0 && <span aria-hidden className="size-[3px] rounded-full bg-muted-foreground/50" />}
                <span className={v === product.product_id ? 'font-mono text-xs' : undefined}>{v}</span>
              </span>
            ))}
            <span aria-hidden className="size-[3px] rounded-full bg-muted-foreground/50" />
            <span>Stratpoint · Offline</span>
            {!product.active && (
              <span className="rounded-full bg-[color-mix(in_oklab,var(--status-warn)_12%,transparent)] px-2 py-0.5 text-xs font-medium text-[var(--status-warn)]">Unlisted</span>
            )}
          </p>
        </div>
      </header>

      {boxmeFirst && boxme}

      <section
        aria-label="What to do"
        className={cn('rounded-2xl border px-5 pt-5 pb-5 md:px-9 md:pt-8 md:pb-7', !verdict.act && 'bg-card shadow-[var(--elev-1)]')}
        style={verdict.act ? {background: `color-mix(in oklab, ${TONE[verdict.tone]} 7%, var(--card))`, borderColor: `color-mix(in oklab, ${TONE[verdict.tone]} 24%, transparent)`} : undefined}
      >
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between md:gap-8">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[13px] font-semibold" style={{color: `color-mix(in oklab, ${TONE[verdict.tone]} 80%, var(--foreground))`}}>
              <span aria-hidden className="size-2 rounded-full" style={{background: TONE[verdict.tone]}} />
              {verdict.pill}
            </p>
            <h2 className="mt-3 font-heading text-2xl leading-tight font-medium tracking-tight text-balance md:text-[32px]">{verdict.heading}</h2>
            <p className="mt-2 text-sm text-muted-foreground md:text-[15px]">{verdict.body}</p>
          </div>
          <NextJob action={verdict.action} product={product} place={placeStock ?? null} places={places} />
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-y-5 border-t border-border pt-5 md:grid-cols-4">
          <OnHandFact stock={product.stock} place={placeStock ?? null} />
          <Fact label="Sold last month" value={n(lastMonthSold)}
            sub={series.map((m) => `${m.label} ${n(m.sold)}`).join(' · ')} />
          <Fact label="Lasts"
            value={out ? 'Out' : forecast?.coverEventDays != null ? `~${Math.round(forecast.coverEventDays * 10) / 10} days` : 'No sales'}
            sub={out ? 'none at events' : forecast?.coverEventDays != null ? `selling days · runs out ${forecast.runsOutLabel}` : 'nothing sold lately'}
            valueClass={out ? 'text-[var(--status-crit)]' : undefined} />
          <Fact label="Suggested order"
            value={forecast?.reorderQty ? n(forecast.reorderQty) : 'None'}
            sub={forecast?.reorderQty ? (forecast.reorderByLabel ?? null) : 'nothing to order now'}
            valueClass={forecast?.reorderQty ? 'text-primary' : 'text-muted-foreground'} />
        </dl>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="chart-heading" className={cn(CARD, 'flex min-w-0 flex-col gap-4 p-5 md:p-6')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="chart-heading" className="flex items-center gap-2 font-heading text-[19px] font-medium">
              Sold and in stock, month by month
              <InfoTip text={`Bars are pieces sold: solid is real (latest data: ${latestRealLabel}), dashed is the forecast (recent pace, adjusted by last year's pattern when there is one). The blue line is stock on hand: a delivery pushes it up, and the dotted part shows it running down if nothing is ordered.`} />
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              {yoy && <YoyChip yoy={yoy} />}
              <YearToggle value={vsLastYear} onChange={setVsLastYear} enabled={hasLastYear} />
            </div>
          </div>
          <StockSalesChart data={chart} vsLastYear={vsLastYear && hasLastYear} lastCountedWeeksAgo={lastCountedWeeksAgo} directLabels />
        </section>

        <aside className="grid gap-6 md:grid-cols-2 xl:grid-cols-1">
          <WhereCard stock={product.stock} place={placeStock ?? null} countsMatched={countsMatched} />
          <HistoryCard history={history} />
        </aside>
      </div>

      {!boxmeFirst && boxme}
    </div>
  );
}

// The card's one main button, the next job: move Office stock to a running event, or add stock. It opens the
// usual Inventory dialog already on this product.
const MAIN_BTN = 'h-9 rounded-[10px] border-transparent bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary/90 hover:text-primary-foreground active:scale-[0.97]';
function NextJob({action, product, place, places}: {action: 'move' | 'add' | null; product: ProductDetail['product']; place: PlaceStock | null; places: StockPlace[]}) {
  if (!action) return null;
  return (
    <Tooltip.Provider delay={350} closeDelay={60}>
      <Hint hint={action === 'move'
        ? `Opens Move stock on ${product.name}, from the Office to a running event.`
        : `Opens Add stock on ${product.name}: record a delivery into the Office or an event.`}>
        <span className="shrink-0">
          {action === 'move' ? (
            <TransferStockButton className={MAIN_BTN} initialSku={product.product_id} places={places}
              products={[{product_id: product.product_id, name: product.name, office: place?.office ?? 0, event: place?.event ?? 0, pools: place?.pools ?? {}}]} />
          ) : (
            <AddStockButton className={MAIN_BTN} initialSku={product.product_id} places={places.length ? places : undefined}
              products={[{product_id: product.product_id, name: product.name, stock: product.stock}]} />
          )}
        </span>
      </Hint>
    </Tooltip.Provider>
  );
}

function Fact({label, value, sub, valueClass}: {label: string; value: React.ReactNode; sub: string | null; valueClass?: string}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 pr-2 md:pr-6">
      <dt className="text-xs text-muted-foreground md:text-[13px]">{label}</dt>
      <dd className={cn('text-lg leading-tight font-semibold tracking-tight tabular-nums md:text-[22px]', valueClass)}>{value}</dd>
      {sub && <dd className="truncate text-[12.5px] tabular-nums text-muted-foreground">{sub}</dd>}
    </div>
  );
}

// On hand, with Office and each event's count on hover (owner, Dec 14). The hover opens below the figure.
function OnHandFact({stock, place}: {stock: number; place: PlaceStock | null}) {
  const tip = place != null && place.lines.length > 0;
  return (
    <Tooltip.Provider delay={350} closeDelay={60}>
      <EventStockTip lines={place?.lines ?? []} eventTotal={place?.event ?? 0} office={place?.office} side="bottom" align="start">
        <div tabIndex={tip ? 0 : undefined} className={cn('flex min-w-0 flex-col gap-0.5 rounded-md pr-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:pr-6', tip && 'cursor-help')}>
          <dt className="text-xs text-muted-foreground md:text-[13px]">On hand</dt>
          <dd className={cn('text-lg leading-tight font-semibold tracking-tight tabular-nums md:text-[22px]', stock <= 0 && 'text-[var(--status-crit)]')}>
            <span className={cn(tip && 'underline decoration-muted-foreground/45 decoration-dotted underline-offset-4')}>{n(stock)}</span>
          </dd>
          {place && <dd className="truncate text-[12.5px] tabular-nums text-muted-foreground">{n(place.office)} in Office · {n(place.event)} at Events</dd>}
        </div>
      </EventStockTip>
    </Tooltip.Provider>
  );
}

function YoyChip({yoy}: {yoy: NonNullable<ProductDetail['yoy']>}) {
  const d = yoy.deltaPct ?? 0;
  const tone = d > 0 ? 'var(--status-good)' : d < 0 ? 'var(--status-crit)' : 'var(--muted-foreground)';
  return (
    <span className="rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
      style={{color: tone, background: `color-mix(in oklab, ${tone} 12%, transparent)`}}
      aria-label={`This month ${yoy.thisMonth} against ${yoy.lastYearSold} in ${yoy.monthLabel}`}>
      This month {d > 0 ? '▲' : d < 0 ? '▼' : '±'}{Math.abs(d)}% vs {yoy.monthLabel}
    </span>
  );
}

// Where the units are, drawn to scale: Office, then each event (running ones always, others while they hold
// stock). The same lines as the hover, so phones and anyone in a hurry see the split without hovering.
function WhereCard({stock, place, countsMatched}: {stock: number; place: PlaceStock | null; countsMatched: boolean | null}) {
  const rows: {key: string; label: string; detail: string | null; units: number; dot: string; ended?: boolean}[] = place
    ? [
        {key: 'office', label: 'Office', detail: 'Back room', units: place.office, dot: placeDot({kind: 'office', state: null})},
        ...place.lines.map((l) => ({
          key: l.place?.code ?? 'other', label: l.place?.label ?? 'Not tied to an event', detail: l.place?.detail ?? 'Old shared event stock',
          units: l.units, dot: l.place ? placeDot(l.place) : 'var(--muted-foreground)', ended: l.place?.state === 'ended',
        })),
      ]
    : [];
  const max = Math.max(1, ...rows.map((r) => Math.max(0, r.units)));
  return (
    <section aria-labelledby="where-heading" className={cn(CARD, 'flex flex-col gap-4 p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="where-heading" className="font-heading text-[17px] font-medium">Where the stock is</h2>
        <span className="text-sm font-semibold tabular-nums">{n(stock)} <span className="font-normal text-muted-foreground">in all</span></span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No stock places recorded for this product yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background: r.dot}} />
                  <span className="truncate font-medium">{r.label}</span>
                  {r.detail && <span className="truncate text-xs text-muted-foreground">{r.detail}</span>}
                </span>
                <span className={cn('shrink-0 font-semibold tabular-nums',
                  r.units < 0 ? 'text-[var(--status-crit)]' : r.ended && r.units > 0 ? 'text-[var(--status-warn)]' : r.units === 0 ? 'text-muted-foreground' : '')}>
                  {unitsText(r.units)}
                </span>
              </div>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full" style={{width: `${(Math.max(0, r.units) / max) * 100}%`, background: r.key === 'office' ? 'color-mix(in oklab, var(--foreground) 55%, transparent)' : r.dot}} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {countsMatched != null && (
        <p className="flex items-center gap-2 border-t border-border pt-3 text-xs"
          style={{color: countsMatched ? 'var(--status-good)' : 'var(--status-warn)'}}>
          {countsMatched ? <Check className="size-3.5 shrink-0" aria-hidden /> : <TriangleAlert className="size-3.5 shrink-0" aria-hidden />}
          {countsMatched ? 'Counts matched the register in each of the last 3 months.' : 'A count differed from the register in the last 3 months.'}
        </p>
      )}
    </section>
  );
}

function HistoryCard({history}: {history: ProductDetail['history']}) {
  return (
    <section aria-labelledby="history-heading" className={cn(CARD, 'flex flex-col gap-3 p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="history-heading" className="font-heading text-[17px] font-medium">Stock history</h2>
        {history.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{n(history.length)} {history.length === 1 ? 'change' : 'changes'}</span>}
      </div>
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">No stock added or edited for this product yet. Adds and edits from Inventory show here.</p>
      ) : (
        <ul className="-mx-1 flex max-h-[22rem] flex-col overflow-y-auto px-1">
          {history.map((h) => {
            const label = h.kind === 'recount' ? 'Edited stock' : h.kind === 'add-void' ? 'Reversed an add' : 'Added stock';
            const up = h.delta > 0;
            return (
              <li key={h.id} className="flex items-center gap-3 border-b border-border py-2.5 text-sm last:border-0">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{label}{h.kind === 'recount' && <span className="ml-1.5 text-xs font-normal tabular-nums text-muted-foreground">{h.before} to {h.after}</span>}</span>
                  <span className="block truncate text-xs text-muted-foreground">{h.created_by ?? 'Someone'} · {when(h.created_at)}</span>
                </span>
                <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums"
                  style={{color: up ? 'var(--status-good)' : 'var(--status-crit)', background: `color-mix(in oklab, ${up ? 'var(--status-good)' : 'var(--status-crit)'} 12%, transparent)`}}>
                  {up ? '+' : ''}{h.delta}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
