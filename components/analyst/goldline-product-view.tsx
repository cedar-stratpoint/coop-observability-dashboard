'use client';

// Goldline product page: one item at one store (or all of the caller's stores added up).
// Dec 9 redesign (owner-approved plan "Product page redesign"): the answer first, in one tinted
// card with the one button that acts on it; one calm chart on one pieces axis; then the tables
// people already know, in the same place (owner: keep their layout, so nobody learns them again).
// Every figure still says where it comes from (count sheets or the Watsons sales report).

import {useEffect, useId, useState} from 'react';
import Link from 'next/link';
import {Tooltip} from '@base-ui/react/tooltip';
import {AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronRight, Star} from 'lucide-react';
import type {ItemMovement} from '@/src/goldline-movement';
import type {CountLine, ProductViewData, SoldSource} from '@/src/goldline-product';
import {GoldlineComboChart, Hint, YearToggle, type RunsOutMark} from '@/components/analyst/goldline-combo-chart';
import {EmptySoldChart} from '@/components/analyst/empty-sold-chart';
import {Card, CardContent} from '@/components/ui/card';
import {fmtDay, MOVEMENT_STATUS, peso, StorePicker} from '@/components/analyst/goldline-ops-shared';
import {TodoChip} from '@/components/analyst/table-parts';
import {cn} from '@/lib/utils';
import {leaveList, ReturnLink, TripLink, useCameFrom} from '@/components/analyst/back-nav';
import {GL_PAGE} from '@/src/goldline-ui';
import {InfoPop} from '@/components/analyst/info-tip';
import {InventorySays, SoldPills, soldPills, WatsonsSays} from '@/components/analyst/sold-math';
import {titleName} from '@/src/goldline-ui';
import {restockItemHref} from '@/src/goldline-restock-item';
import {allStoresVerdict, holdWords, likelyOutSince, lineWords, runRange, sendWhy, singleVerdict, type Verdict, type VerdictTone} from '@/src/goldline-product-verdict';
import {HOLD_LABEL} from '@/src/goldline-hold-labels';
import {monthShort, type ProductRestock} from '@/src/goldline-product';

type Status = ItemMovement['status'];

const TONE: Record<VerdictTone, string | null> = {crit: 'var(--status-crit)', warn: 'var(--status-warn)', good: 'var(--status-good)', none: null};
const storeLabel = (code: string, name: string | null) => (name ? `${code} · ${name}` : `Store ${code}`);
const num = (v: number | null) => (v == null ? '—' : v.toLocaleString('en-US'));
const monthFull = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'});
const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]';

export function GoldlineProductView({data}: {data: ProductViewData}) {
  const {item, single, chart} = data;
  const [vsLastYear, setVsLastYear] = useState(false);
  // The month lit across the chart and "How many sold" (hover a bar or a row).
  const [month, setMonth] = useState<string | null>(null);
  const line = lineWords(item.productLine, item.name);
  const backHref = data.store ? `/stock?store=${encodeURIComponent(data.store)}` : '/stock';
  const hasSales = chart.some((m) => (m.isForecast ? m.soldForecast : m.sold) != null);
  const verdict = single ? singleVerdict(data) : allStoresVerdict(data);
  const outSince = single ? likelyOutSince(single, data.asOf) : null;
  const runsOut: RunsOutMark = data.restock
    ? data.runsOutMonthLabel
      ? {iso: null, label: data.runsOutMonthLabel, past: false}
      : null
    : single
      ? single.stockOutDate && single.status !== 'out'
        ? {iso: single.stockOutDate, label: fmtDay(single.stockOutDate), past: Boolean(outSince)}
        : null
      : data.runsOutMonthLabel
        ? {iso: null, label: data.runsOutMonthLabel, past: false}
        : null;

  return (
    <div className={GL_PAGE}>
      <header className="flex flex-col gap-2">
        <BackToList backHref={backHref} item={item.itemCode} store={data.store} />
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 font-heading text-2xl font-medium tracking-tight text-balance md:text-[30px] md:leading-tight">
              {item.name}
              {item.bestseller && <Star aria-label="Bestseller" className="size-4 shrink-0 fill-current" style={{color: 'var(--status-warn)'}} />}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
              {[line, item.itemCode, item.price != null ? peso(item.price) : null]
                .filter((v): v is string => Boolean(v))
                .map((v, i) => (
                  <span key={i} className="inline-flex items-center gap-2.5">
                    {i > 0 && <span aria-hidden className="size-[3px] rounded-full bg-muted-foreground/50" />}
                    <span className={v === item.itemCode ? 'font-mono text-xs' : undefined}>{v}</span>
                  </span>
                ))}
            </p>
          </div>
          {data.stores.length > 0 && (
            <div className="md:shrink-0">
              <StorePicker stores={data.stores} value={data.store} allLabel={data.stores.length > 1 ? `All stores (${data.stores.length})` : undefined} />
            </div>
          )}
        </div>
      </header>

      {data.stores.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <h2 className="font-heading text-base font-semibold">Not counted yet</h2>
            <p className="max-w-md text-sm text-muted-foreground">
              No store you can see has counted this product in the last 15 months. It appears here once a committed inventory form includes it.
            </p>
          </CardContent>
        </Card>
      ) : (
        // A new store's figures fade in (180ms); the header and picker stay put.
        <div key={data.store ?? 'all'} className="flex flex-col gap-6 animate-in fade-in duration-[180ms] motion-reduce:animate-none">
          {verdict && (
            <VerdictCard verdict={verdict} href={restockItemHref(item.itemCode, data.store)} tripLabel={item.name}>
              {single && <Facts data={data} outSince={outSince} />}
            </VerdictCard>
          )}

          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <h2 className="flex items-center gap-2 font-heading text-[19px] font-medium">
                  Sold and on the shelf{single ? '' : ' · all stores'}
                  {hasSales && <ChartLegendTip partialMonth={data.soldTable[0]?.partial ? data.soldTable[0].label.split(' ')[0] : null} allStores={!single} lastYear={data.hasLastYear} restock={Boolean(data.restock)} />}
                </h2>
                {hasSales ? (
                  <Legend lastYear={vsLastYear && data.hasLastYear} />
                ) : (
                  <div aria-hidden className="opacity-45">
                    <Legend lastYear={false} />
                  </div>
                )}
                {hasSales && (
                  <div className="md:ml-auto">
                    <YearToggle value={vsLastYear} onChange={setVsLastYear} enabled={data.hasLastYear} />
                  </div>
                )}
              </div>
              {hasSales ? (
                <>
                  <GoldlineComboChart data={chart} vsLastYear={vsLastYear && data.hasLastYear} runsOut={runsOut} active={month} onActive={setMonth} />
                  {single && <RegisterNote check={single.registerCheck} linked={item.skuLinked} source={single.source} />}
                </>
              ) : (
                <EmptySoldChart
                  months={chart}
                  title="Not enough history yet"
                  body={
                    <>
                      Pieces sold come from comparing one count with the next, so the chart starts after this product&apos;s second count
                      {single ? ` at ${storeLabel(data.store as string, single.storeName)}` : ''}.{single?.onHand != null ? ` On the shelf now: ${single.onHand}.` : ''}
                    </>
                  }
                />
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {single ? <CountsCard lines={single.countLines} /> : <StoresCard rows={data.storeRows} item={item.itemCode} itemName={item.name} lastMonth={data.soldLastMonth?.label ?? null} restock={data.restock ?? null} />}
            <SoldCard
              rows={data.soldTable}
              product={item.name}
              sku={item.skuCode ?? null}
              store={single ? (single.storeName ? titleName(single.storeName) : `Store ${data.store}`) : null}
              active={month}
              onActive={setMonth}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** The answer (Hick + Von Restorff): the only tinted surface, in the status colour, and only when it
 *  needs the reader. The button sits next to the number it acts on (Fitts). */
function VerdictCard({verdict, href, tripLabel, children}: {verdict: Verdict; href: string; tripLabel: string; children?: React.ReactNode}) {
  const tone = TONE[verdict.tone];
  const tinted = verdict.tone === 'crit' || verdict.tone === 'warn';
  return (
    <section
      aria-label="What to do"
      className={cn('rounded-2xl border px-5 pt-5 pb-5 md:px-9 md:pt-8 md:pb-7', !tinted && 'bg-card shadow-[var(--elev-1)]')}
      style={tinted ? {background: `color-mix(in oklab, ${tone} 7%, var(--card))`, borderColor: `color-mix(in oklab, ${tone} 24%, transparent)`} : undefined}
    >
      <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between md:gap-8">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold" style={{color: tone ? `color-mix(in oklab, ${tone} 80%, var(--foreground))` : 'var(--muted-foreground)'}}>
            <span aria-hidden className="size-2 rounded-full" style={{background: tone ?? 'var(--muted-foreground)'}} />
            {verdict.pill}
          </p>
          <h2 className="mt-3 font-heading text-2xl leading-tight font-medium tracking-tight text-balance md:text-[32px]">{verdict.heading}</h2>
          {verdict.body.length > 0 && (
            <p className="mt-2.5 max-w-[60ch] text-sm leading-relaxed text-muted-foreground md:text-[15px]">
              {verdict.body.map((r, i) =>
                r.strong ? (
                  <b key={i} className="font-semibold text-foreground">
                    {r.text}
                  </b>
                ) : (
                  <span key={i}>{r.text}</span>
                ),
              )}
            </p>
          )}
        </div>
        <RestockButton href={href} order={verdict.order} why={verdict.why} tripLabel={tripLabel} />
      </div>
      {children && (
        <div className="mt-5 border-t pt-4 md:mt-6 md:pt-5" style={tinted ? {borderColor: `color-mix(in oklab, ${tone} 18%, transparent)`} : undefined}>
          {children}
        </div>
      )}
    </section>
  );
}

/** "Open Restock to approve 8" (Fitts: a 48px button by its number). Why 8 shows on hover and focus
 *  (owner, Dec 9: a tooltip, not a line on the page); a phone can't hover, so there it stays under
 *  the button. */
function RestockButton({href, order, why, tripLabel}: {href: string; order: number; why: string | null; tripLabel: string}) {
  const id = useId();
  if (order <= 0)
    return (
      <div className="flex flex-col gap-2 md:shrink-0 md:items-end">
      <Tooltip.Provider delay={350} closeDelay={60}>
        <Hint hint={why ? <span className="whitespace-pre-line">{why}</span> : 'Opens this product in Restock'}>
          <TripLink
            href={href}
            listKey="product"
            label={tripLabel}
            aria-describedby={why ? id : undefined}
            className={cn(
              'group/btn inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-[13px] font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] pointer-fine:hover:bg-muted motion-reduce:active:scale-100 max-md:w-full',
              EASE,
            )}
          >
            Open in Restock
            <ArrowRight aria-hidden className={cn('size-3.5 transition-transform duration-200 pointer-fine:group-hover/btn:translate-x-[3px]', EASE)} />
          </TripLink>
        </Hint>
      </Tooltip.Provider>
      {why && (
        // A phone can't hover: the reasons stay under the button there.
        <p id={id} className="text-[12.5px] leading-snug whitespace-pre-line text-muted-foreground md:sr-only">{why}</p>
      )}
      </div>
    );
  const button = (
    <TripLink
      href={href}
      listKey="product"
      label={tripLabel}
      aria-describedby={why ? id : undefined}
      className={cn(
        'group/btn inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-[22px] text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-[0_1px_2px_rgb(30_25_15/0.12)] transition-[transform,box-shadow,background-color] duration-150 active:scale-[0.97] pointer-fine:hover:-translate-y-px pointer-fine:hover:bg-[color-mix(in_oklab,var(--primary)_88%,black)] pointer-fine:hover:shadow-[0_8px_18px_-10px_rgb(30_25_15/0.35)] motion-reduce:transition-colors motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 max-md:w-full',
        EASE,
      )}
    >
      Open Restock to approve {order}
      <ArrowRight aria-hidden className={cn('size-4 transition-transform duration-200 pointer-fine:group-hover/btn:translate-x-[3px]', EASE)} />
    </TripLink>
  );
  return (
    <div className="flex flex-col gap-2 md:shrink-0 md:items-end">
      {why ? (
        <Tooltip.Provider delay={350} closeDelay={60}>
          <Hint hint={why} side="bottom">
            {button}
          </Hint>
        </Tooltip.Provider>
      ) : (
        button
      )}
      {why && (
        <p id={id} className="text-[12.5px] leading-snug text-muted-foreground md:sr-only">
          {why}
        </p>
      )}
    </div>
  );
}

/** Three facts behind the answer, in one row (desktop and phone). */
function Facts({data, outSince}: {data: ProductViewData; outSince: string | null}) {
  const s = data.single!;
  const last = data.soldTable.find((x) => x.month === data.soldLastMonth?.month) ?? null;
  const soldSub = !last
    ? null
    : last.source === 'counts'
      ? ['from the counts', last.watsonsState === 'none' ? 'Watsons recorded 0' : last.watsonsState === 'recorded' && last.differ ? `Watsons ${last.watsons}` : null]
      : last.source === 'sales'
        ? ['from Watsons', last.differ && last.counted != null ? `counts say ${last.counted}` : null]
        : last.source === 'mixed'
          ? ['Watsons + counts']
          : null;
  const r = data.restock;
  const line = r?.line ?? null;
  const restockNow =
    r && line && s.status !== 'out'
      ? line.state === 'held'
        ? {label: 'Restock', value: 'No number yet', sub: holdWords(line), crit: false}
        : r.runsOut
          ? {label: 'Runs out', value: monthFull(r.runsOut), sub: 'at last year\'s pace, if nothing is sent', crit: false}
          : {label: 'Runs out', value: `After ${monthShort(r.months[r.months.length - 1])}`, sub: `enough for ${runRange(r.months)} at last year's pace`, crit: false}
      : null;
  const now = restockNow ?? (
    s.status === 'out'
      ? {label: 'Now', value: 'Out', sub: s.latestEnd ? `at the ${fmtDay(s.latestEnd)} count` : null, crit: true}
      : outSince
        ? {label: 'Now', value: 'Likely out', sub: `since about ${fmtDay(outSince)}, estimated`, crit: true}
        : s.coverDays == null
          ? {label: 'Cover', value: '—', sub: 'needs 2 counts', crit: false}
          : !Number.isFinite(s.coverDays)
            ? {label: 'Cover', value: 'No sales yet', sub: 'nothing sold between counts', crit: false}
            : {label: 'Cover', value: `${Math.floor(s.coverDays)} days`, sub: s.stockOutDate ? `runs out about ${fmtDay(s.stockOutDate)}` : null, crit: false});
  const fact = (label: React.ReactNode, value: React.ReactNode, sub: string | null, valueClass?: string) => (
    <div className="flex min-w-0 flex-col gap-0.5 pr-2 md:pr-6">
      <dt className="text-xs text-muted-foreground md:text-[13px]">{label}</dt>
      <dd className={cn('text-lg leading-tight font-semibold tracking-tight tabular-nums md:text-[22px]', valueClass)}>{value}</dd>
      {sub && <dd className="text-[12.5px] text-muted-foreground max-md:hidden">{sub}</dd>}
    </div>
  );
  return (
    <dl className="grid grid-cols-3">
      {fact('On the shelf', num(s.onHand), s.latestEnd ? `at the ${fmtDay(s.latestEnd)} count` : 'not counted', s.onHand === 0 ? 'text-[var(--status-crit)]' : undefined)}
      {fact(
        last ? (
          <>
            <span className="md:hidden">Sold in {last.label.split(' ')[0]}</span>
            <span className="max-md:hidden">Sold in {monthFull(last.month)}</span>
          </>
        ) : (
          'Sold last month'
        ),
        !last || last.sold == null ? (
          '—'
        ) : last.source === 'sales' ? (
          <WatsonsSays r={last} product={data.item.name} sku={data.item.skuCode ?? null} store={s.storeName ? titleName(s.storeName) : null} className="font-sans text-lg font-semibold md:text-[22px]" />
        ) : (
          <InventorySays r={last} className="font-sans text-lg font-semibold md:text-[22px]" />
        ),
        soldSub ? soldSub.filter(Boolean).join(' · ') : null,
      )}
      {fact(now.label, now.value, now.sub, now.crit ? 'text-[var(--status-crit)]' : undefined)}
    </dl>
  );
}

/** The legend sits in the chart's header (Proximity); on a phone, only the two marks that matter. */
function Legend({lastYear}: {lastYear: boolean}) {
  const item = (swatch: React.ReactNode, label: string, phone = true) => (
    <span className={cn('inline-flex items-center gap-1.5', !phone && 'max-md:hidden')}>
      {swatch}
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground">
      {item(<span aria-hidden className="h-3 w-2.5 rounded-[3px] bg-emerald-600 dark:bg-emerald-400" />, 'Sold')}
      {item(<span aria-hidden className="h-3 w-2.5 rounded-[3px] border-[1.5px] border-dashed border-emerald-600 bg-emerald-600/10 dark:border-emerald-400" />, 'Forecast', false)}
      {lastYear && item(<span aria-hidden className="h-3 w-3 rounded-[3px] bg-muted-foreground/30" />, 'Last year', false)}
      {item(<span aria-hidden className="h-[2.5px] w-4 rounded bg-blue-600 dark:bg-blue-400" />, 'On the shelf')}
      {item(
        <svg aria-hidden width="16" height="4" viewBox="0 0 16 4" className="text-blue-600 dark:text-blue-400">
          <line x1="1.5" y1="2" x2="15" y2="2" stroke="currentColor" strokeWidth="2.5" strokeDasharray="0.1 4.5" strokeLinecap="round" />
        </svg>,
        'If nothing is ordered',
        false,
      )}
    </div>
  );
}

function RegisterNote({check, linked, source}: {check: boolean | null; linked: boolean; source: SoldSource}) {
  if (check === true)
    return (
      <p className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs" style={{color: 'color-mix(in oklab, var(--status-good) 75%, var(--foreground))', background: 'color-mix(in oklab, var(--status-good) 10%, transparent)'}}>
        <Check className="size-3.5 shrink-0" aria-hidden /> Store counts matched the register in each of the last 3 months.
      </p>
    );
  if (check === false)
    return (
      <p className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs" style={{color: 'color-mix(in oklab, var(--status-warn) 75%, var(--foreground))', background: 'color-mix(in oklab, var(--status-warn) 10%, transparent)'}}>
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> A month&apos;s count differed from the register by more than 10%. Check that month&apos;s count sheets.
      </p>
    );
  if (!linked || source === 'counts')
    return (
      <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
        {linked
          ? 'Watsons has no sales of this product at this store yet, so sold is worked out from the inventory counts.'
          : "Sold is worked out from the inventory counts. Once this product's Watsons SKU is linked, Watsons' figure shows beside it."}
      </p>
    );
  return null;
}

const COUNTS_SHOWN = 6;

/** A card title with its explainer in an ⓘ (owner, Dec 9: the subtitle becomes a tooltip). */
function CardTitle({children, tip}: {children: React.ReactNode; tip: string}) {
  return (
    <h2 className="flex items-center gap-1.5 px-4 font-heading text-base font-semibold">
      {children}
      <InfoPop label={`About ${typeof children === 'string' ? children : 'this card'}`} delay={350} className="font-sans">
        <p className="text-[13px] leading-snug text-foreground">{tip}</p>
      </InfoPop>
    </h2>
  );
}

/** Today's layout, kept (owner, Dec 9), with the date under its label. */
function CountsCard({lines}: {lines: CountLine[]}) {
  const [all, setAll] = useState(false);
  const shown = all ? lines : lines.slice(0, COUNTS_SHOWN);
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <CardTitle tip="Straight from the count sheets.">What the store counted</CardTitle>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
                <th className="py-2 pr-3 pl-4 font-medium">When</th>
                <th className="py-2 pr-3 text-right font-medium">Back room</th>
                <th className="py-2 pr-3 text-right font-medium">Drawer</th>
                <th className="py-2 pr-3 text-right font-medium">On display</th>
                <th className="py-2 pr-3 text-right font-medium">Delivered</th>
                <th className="py-2 pr-4 text-right font-medium">On hand</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.periodEnd} className="border-b border-border/60 last:border-b-0">
                  <td className="py-2 pr-3 pl-4 whitespace-nowrap">
                    <span className="block font-medium">{l.label}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground">{fmtDay(l.periodEnd)}</span>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono text-xs tabular-nums">{num(l.stockroom)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-xs tabular-nums">{num(l.drawer)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-xs tabular-nums">{num(l.sellingArea)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-xs tabular-nums">{l.delivery ? `+${l.delivery}` : '0'}</td>
                  <td className="py-2 pr-4 text-right font-mono text-xs font-semibold tabular-nums">{num(l.onHand)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lines.length > COUNTS_SHOWN && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            className="mx-4 mt-1 w-fit rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-muted"
          >
            {all ? 'Show the latest 6' : `Show all ${lines.length} counts`}
          </button>
        )}
      </CardContent>
    </Card>
  );
}

const coverWords = (d: number | null) => (d == null ? '—' : Number.isFinite(d) ? `${Math.floor(d)} ${Math.floor(d) === 1 ? 'day' : 'days'}` : 'no sales yet');

/** Each store's job (Table fix 3): Ship now and Order 8 are filled chips in their job's colour;
 *  stores that need nothing stay quiet. The whole row opens the store (Table fix 4). */
export const storeNeedsJob = (r: ProductViewData['storeRows'][number]) => r.status === 'out' || ((r.status === 'reorder' || r.status === 'watch') && r.suggestedOrder > 0);

function StoreJob({r, store, href}: {r: ProductViewData['storeRows'][number]; store: string; href: string}) {
  if (r.status === 'out')
    return <TodoChip label="Send today" tone="var(--status-crit)" href={href} hint={`${store} has none on the shelf. Opens it in Restock, to send stock first.`} srSuffix={`for ${store}`} />;
  if (storeNeedsJob(r))
    return (
      <TodoChip
        label={`Order ${r.suggestedOrder}`}
        tone="var(--status-warn)"
        href={href}
        hint={`Tops ${store} up to about a month at its recent pace. Opens it in Restock, where you approve it.`}
        srSuffix={`for ${store}`}
      />
    );
  const quiet = r.deadStock
    ? {label: 'Not moving', dot: 'var(--muted-foreground)'}
    : r.status === 'healthy' || r.status === 'watch'
      ? {label: 'Has enough', dot: 'var(--status-good)'}
      : {label: MOVEMENT_STATUS[r.status].label, dot: 'var(--muted-foreground)'};
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap text-muted-foreground">
      <span aria-hidden className="size-1.5 rounded-full" style={{background: quiet.dot}} />
      {quiet.label}
    </span>
  );
}

/** Restock's line as the store's job (Dec 14): one number on this page and on Restock. */
type StoreRow = ProductViewData['storeRows'][number];
const restockRank = (r: StoreRow) => {
  const l = r.restock;
  if (!l) return 6;
  if (l.state === 'send' && (l.decision == null || l.decision === 'pending')) return (l.onHand ?? 0) <= 0 ? 0 : 1;
  if (l.state === 'held') return 2;
  if (l.state === 'send') return 3; // decided
  return 4; // covered
};

function RestockJob({r, store, href, months, itemName}: {r: StoreRow; store: string; href: string; months: string[]; itemName: string}) {
  const l = r.restock;
  const quiet = (label: string, dot: string, hint: string) => (
    <Hint hint={hint}>
      <span tabIndex={0} className="inline-flex items-center gap-1.5 rounded text-[13px] whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span aria-hidden className="size-1.5 rounded-full" style={{background: dot}} />
        {label}
      </span>
    </Hint>
  );
  if (!l) return quiet(r.missingFromLatest ? 'Not on latest count' : 'No Restock line', 'var(--muted-foreground)', `Restock has no line for ${store} in this run.`);
  if (l.state === 'held') return quiet(l.holds.length ? HOLD_LABEL[l.holds[0]].label : 'Held', 'var(--muted-foreground)', `Restock holds it: ${holdWords(l)}.`);
  if (l.state === 'covered') return quiet('Has enough', 'var(--status-good)', `Enough for ${runRange(months)} at last year's pace, safety included.`);
  if (l.decision === 'rejected') return quiet('Not sending', 'var(--muted-foreground)', 'Rejected in Restock for this run.');
  if (l.decision === 'approved' || l.decision === 'edited') return quiet(`Approved ${l.send ?? 0}`, 'var(--status-good)', 'Already decided in Restock for this run.');
  const out = (l.onHand ?? 0) <= 0;
  return (
    <TodoChip
      label={`Send ${l.send ?? 0}`}
      tone={out ? 'var(--status-crit)' : 'var(--status-warn)'}
      href={href}
      onClick={() => leaveList('product', null, href, itemName)}
      hint={`${sendWhy(l, months) ?? ''} Opens it in Restock, where you approve it.`.trim()}
      srSuffix={`for ${store}`}
    />
  );
}

function StoresCard({rows, item, itemName, lastMonth, restock}: {rows: StoreRow[]; item: string; itemName: string; lastMonth: string | null; restock: ProductRestock | null}) {
  const sorted = [...rows].sort((a, b) =>
    restock
      ? restockRank(a) - restockRank(b) || a.code.localeCompare(b.code, undefined, {numeric: true})
      : MOVEMENT_STATUS[a.status].rank - MOVEMENT_STATUS[b.status].rank || a.code.localeCompare(b.code, undefined, {numeric: true}),
  );
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4">
          <h2 className="font-heading text-base font-semibold">By store</h2>
          <span className="text-xs text-muted-foreground">needs you first · open a store for its counts</span>
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
                <th className="py-2 pr-3 pl-4 font-medium">Store</th>
                <th className="py-2 pr-3 text-right font-medium">On the shelf</th>
                <th className="py-2 pr-3 text-right font-medium">Sold{lastMonth ? ` in ${lastMonth.split(' ')[0]}` : ''}</th>
                <th className="py-2 pr-3 text-right font-medium">{restock ? `${runRange(restock.months)} last year` : 'Cover'}</th>
                <th className="py-2 pr-3 text-right font-medium">To do</th>
                <th className="w-8 py-2 pr-3" aria-hidden />
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => {
                const name = r.name ? titleName(r.name) : `Store ${r.code}`;
                const sub =
                  r.missingFromLatest && r.storeLatestEnd
                    ? `not on its ${fmtDay(r.storeLatestEnd)} count`
                    : r.status === 'not_counted' && r.latestEnd
                      ? `no figure on its ${fmtDay(r.latestEnd)} count`
                      : r.latestEnd
                        ? `counted ${fmtDay(r.latestEnd)}`
                        : 'not counted';
                const job = restock ? restockRank(r) <= 1 : storeNeedsJob(r);
                return (
                  <tr
                    key={r.code}
                    className={cn(
                      'group/row relative border-b border-border/60 transition-[background-color,transform] duration-150 last:border-b-0 active:scale-[0.995] has-[a:focus-visible]:bg-muted/40 pointer-fine:hover:bg-muted/40 motion-reduce:active:scale-100',
                      EASE,
                    )}
                  >
                    <td className="py-2.5 pr-3 pl-4">
                      <Link
                        href={`/stock/${encodeURIComponent(item)}?store=${encodeURIComponent(r.code)}`}
                        className="font-medium whitespace-nowrap outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                      >
                        {name}
                      </Link>
                      <span className="block text-[11px] text-muted-foreground">
                        <span className="font-mono">{r.code}</span> · {sub}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-xs font-semibold tabular-nums">{num(r.onHand)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums">{num(r.soldLastMonth)}</td>
                    <td className="py-2.5 pr-3 text-right text-xs tabular-nums">{restock ? num(r.restock?.need ?? null) : coverWords(r.coverDays)}</td>
                    {/* The chip sits above the row's cover link, so its hint opens on hover. */}
                    <td className={cn('py-2.5 pr-3 text-right', job && 'relative z-10')}>
                      {restock ? (
                        <RestockJob r={r} store={name} href={restockItemHref(item, r.code)} months={restock.months} itemName={itemName} />
                      ) : (
                        <StoreJob r={r} store={name} href={restockItemHref(item, r.code)} />
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      <ChevronRight
                        aria-hidden
                        className={cn('size-4 transition-[transform,color] duration-200 pointer-fine:group-hover/row:translate-x-[3px] pointer-fine:group-hover/row:text-foreground', EASE)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/** Only the unusual months wear a pill (Table fix 2): "From counts" and "Watsons not in yet" were on
 *  most rows, and both now live in the number's hover (and the cell already says "not in yet"). */
const UNUSUAL = new Set(['none', 'lag']);

/** "How many sold" (Dec 9, owner ask): what the inventory counts say next to what Watsons says,
 *  each number opening where it comes from. Its month lights with the chart's. */
function SoldCard({
  rows,
  product,
  sku,
  store,
  active,
  onActive,
}: {
  rows: ProductViewData['soldTable'];
  product: string;
  sku: string | null;
  store: string | null;
  active: string | null;
  onActive: (month: string | null) => void;
}) {
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-1 px-0 pt-4 pb-2">
        <CardTitle tip="Inventory counts vs Watsons sales. Hover or tap a number to see where it comes from.">How many sold</CardTitle>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-border bg-muted/40 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
                <th className="py-2 pr-3 pl-4 font-medium">Month</th>
                <th className="py-2 pr-3 text-right font-medium">Inventory says</th>
                <th className="py-2 pr-4 text-right font-medium">Watsons says</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pills = soldPills(r).filter((k) => UNUSUAL.has(k));
                return (
                  <tr
                    key={r.month}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && onActive(r.month)}
                    onPointerLeave={(e) => e.pointerType === 'mouse' && onActive(null)}
                    className={cn('border-b border-border/60 align-top transition-colors duration-150 last:border-b-0', EASE, active === r.month && 'bg-muted/50')}
                  >
                    <td className="py-2.5 pr-3 pl-4">
                      <span className="block whitespace-nowrap">{r.label}</span>
                      {r.partial && <span className="block text-xs text-muted-foreground">so far</span>}
                      <SoldPills kinds={pills} className="mt-1.5" />
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <InventorySays r={r} />
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <WatsonsSays r={r} product={product} sku={sku} store={store} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/** The chart's ⓘ (Dec 9, owner ask: "modernize and make it more aesthetic"): a legend card,
 *  one short line per mark, each with a swatch drawn like the chart. */
function ChartLegendTip({partialMonth, allStores, lastYear, restock}: {partialMonth: string | null; allStores: boolean; lastYear: boolean; restock: boolean}) {
  const row = (swatch: React.ReactNode, name: string, line: string) => (
    <li className="grid grid-cols-[1.25rem_1fr] items-start gap-x-2.5">
      <span className="mt-1 flex h-3.5 items-center justify-center" aria-hidden>{swatch}</span>
      <span className="flex flex-col">
        <span className="text-xs font-medium text-foreground">{name}</span>
        <span className="text-[11px] leading-snug text-muted-foreground">{line}</span>
      </span>
    </li>
  );
  return (
    <InfoPop label="How to read this chart" delay={350} className="font-sans">
      <p className="text-[13px] font-semibold text-foreground">How to read this chart</p>
      <ul className="mt-2.5 flex flex-col gap-2.5">
        {row(<span className="h-3.5 w-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-400" />, 'Sold', partialMonth ? `Real months. ${partialMonth} is so far.` : 'Real months.')}
        {row(<span className="h-3.5 w-2.5 rounded-[2px] border-[1.5px] border-dashed border-emerald-600 bg-emerald-600/10 dark:border-emerald-400" />, 'Forecast', restock ? 'Restock’s months: each sells what the same month sold last year, as in Restock.' : 'Recent pace, shaped by last year once there’s a year of history.')}
        {restock && row(<span className="h-3.5 w-2.5 rounded-[2px] border-[1.25px] border-dotted border-muted-foreground/60" />, 'Sales not in yet', 'Watsons sends each month’s sales after it ends.')}
        {lastYear && row(<span className="h-3.5 w-3 rounded-[2px] bg-muted-foreground/30" />, 'Same month last year', 'Shows with “vs last year” on.')}
        {row(<span className="h-[2.5px] w-4 rounded bg-blue-600 dark:bg-blue-400" />, 'On the shelf', 'From each count. A delivery lifts it.')}
        {row(
          <svg width="16" height="4" viewBox="0 0 16 4" className="text-blue-600 dark:text-blue-400"><line x1="1.5" y1="2" x2="15" y2="2" stroke="currentColor" strokeWidth="2.5" strokeDasharray="0.1 4.5" strokeLinecap="round" /></svg>,
          'If nothing is ordered',
          restock ? 'Stock running down at last year’s pace, from the latest count.' : 'Stock running down at the recent pace.',
        )}
        {row(
          <svg width="11" height="10" viewBox="0 0 11 10" className="text-blue-600 dark:text-blue-400"><path d="M5.5 0 L11 10 L0 10 Z" fill="currentColor" /></svg>,
          'Delivery arrived',
          'Hover the month for how many and when.',
        )}
      </ul>
      {allStores && <p className="mt-2.5 border-t border-border pt-2 text-[11px] text-muted-foreground">Each month adds up every store, even on different count days.</p>}
    </InfoPop>
  );
}

/** Back goes where you came from (Nov 30): to Reconcile exactly as you left it (store, month,
 *  box, search, page; the row marked) when you opened this product there, else to Inventory.
 *  Dec 14: also back to Restock's page for this product when you came from it ("Back to Restock",
 *  for the store you're on now). The freshest trip wins when there are several. */
function BackToList({backHref, item, store}: {backHref: string; item: string; store: string | null}) {
  const from = useCameFrom(['reconcile', 'restock-item', 'stock'] as const);
  const cls = 'inline-flex w-fit items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground';
  if (from?.key === 'restock-item')
    return (
      <ReturnLink listKey="restock-item" fallback={restockItemHref(item, store)} to={restockItemHref(item, store)} className={cls}>
        <ArrowLeft className="size-3.5" aria-hidden /> Restock
      </ReturnLink>
    );
  const recon = from?.key === 'reconcile' ? from.url.split(/[?#]/)[0] : null;
  return (
    <ReturnLink listKey={recon ? 'reconcile' : 'stock'} fallback={recon ?? backHref} className={cls}>
      <ArrowLeft className="size-3.5" aria-hidden /> {recon ? 'Reconcile' : 'Inventory'}
    </ReturnLink>
  );
}
