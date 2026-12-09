import Link from 'next/link';
import {Suspense} from 'react';
import {StepStrip} from '@/components/analyst/step-strip';
import {stockOnHand} from '@/src/goldline-stock-value';
import {ArrowDownRight, ArrowUpRight, Boxes, ChevronRight, FileSpreadsheet, Package, Store, Wallet} from 'lucide-react';
import {getDataContext} from '@/src/active-context';
import {canEditData} from '@/src/company';
import {getGoldlineOverviewData, type TrendMonth} from '@/src/goldline-analytics';
import {greetingFor, type OverviewKpi} from '@/src/goldline-overview';
import {GoldlineCategories} from '@/components/analyst/goldline-categories';
import {buttonVariants} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {GL_CARD_CUE, GL_CARD_LINK, GL_PAGE, stockPeso} from '@/src/goldline-ui';
import {NO_BADGES, navBadges, type NavBadges} from '@/src/goldline-nav-badges';
import {TodoChip} from '@/components/analyst/table-parts';

export const dynamic = 'force-dynamic';

const compact = (n: number) => new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1}).format(n);
const peso = (n: number) => `₱${compact(n)}`;

/** "Sep 16 – Sep 30, 2026" from two ISO dates (UTC so the day never shifts). */
function fmtWindow(start: string | null, end: string | null): string | null {
  if (!end) return null;
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  const md = (s: string) => d(s).toLocaleDateString('en-US', {month: 'short', day: '2-digit', timeZone: 'UTC'});
  const year = d(end).getUTCFullYear();
  return start && start !== end ? `${md(start)} to ${md(end)}, ${year}` : `${md(end)}, ${year}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A whole calendar month reads as "September 2026"; anything else as the date range. */
function windowLabel(start: string | null, end: string | null): string | null {
  if (!end) return null;
  const lastDay = new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)), 0)).getUTCDate();
  if (start && start.slice(0, 7) === end.slice(0, 7) && start.endsWith('-01') && Number(end.slice(8, 10)) === lastDay)
    return `${FULL[Number(end.slice(5, 7)) - 1]} ${end.slice(0, 4)}`;
  return fmtWindow(start, end);
}

/** What the change compares with, in words (Dec 9 Words page): "in August" for a whole month, else "the period before". */
function priorLabel(w: {start: string | null; end: string | null} | null): string {
  if (!w?.start || !w.end) return 'the period before';
  const whole = windowLabel(w.start, w.end);
  return whole && /^[A-Z][a-z]+ \d{4}$/.test(whole) ? `in ${whole.split(' ')[0]}` : 'the period before';
}

/** Months with no Watsons sales yet between the window's month and this one ("October and November"). */
function monthsNotIn(end: string | null, today: string): string[] {
  if (!end) return [];
  const out: string[] = [];
  let y = Number(end.slice(0, 4));
  let m = Number(end.slice(5, 7));
  const stopY = Number(today.slice(0, 4));
  const stopM = Number(today.slice(5, 7));
  for (;;) {
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    if (y > stopY || (y === stopY && m >= stopM)) break;
    out.push(FULL[m - 1]);
    if (out.length > 12) break;
  }
  return out;
}

/** Hour 0–23 in Manila, where Goldline's stores are. */
function manilaHour(): number {
  return Number(new Intl.DateTimeFormat('en-US', {hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Manila'}).format(new Date()));
}

// Goldline (non-Zoomy company) Overview, per plan §07a: greeting + window + stores
// live, three KPI tiles with change vs the previous period, and top categories.
// Reads sales / products / stores scoped to the active company. With no
// sales yet it keeps the same frame (greeting, pill, "—" tiles) and swaps the
// categories for an upload prompt, so the page never looks broken.
export default async function Page() {
  const ctx = await getDataContext();
  if (!ctx || !ctx.companyId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-heading text-lg font-semibold">No company in view</h1>
        <p className="text-sm text-muted-foreground">Pick a company you belong to to see its overview.</p>
      </div>
    );
  }

  const linkRole = canEditData(ctx.role) && !Array.isArray(ctx.storeScope);
  const [{companyName, storesLive, overview: o, trend}, jobs] = await Promise.all([
    getGoldlineOverviewData(ctx.companyId),
    ctx.companyId === 'zoomy' ? Promise.resolve(NO_BADGES) : navBadges(ctx.companyId, ctx.storeScope ?? null, linkRole).catch(() => NO_BADGES),
  ]);
  const firstName = companyName.split(/\s+/)[0] || companyName;
  const window = windowLabel(o.window.start, o.window.end);
  const canEdit = canEditData(ctx.role);
  const notIn = monthsNotIn(o.window.end, new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Manila'}).format(new Date()));

  const sub = (k: OverviewKpi, fmt: (n: number) => string) => {
    if (!o.hasSales) return 'No sales yet';
    if (!o.hasPrior) return 'First period on record';
    if (!o.priorComparable) return 'No like-for-like previous period';
    if (k.deltaPct == null || k.prior == null) return 'No prior figure to compare';
    return `vs ${fmt(k.prior)} ${priorLabel(o.priorWindow)}`;
  };

  return (
    <div className={GL_PAGE}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">
            {greetingFor(manilaHour())}, {firstName}
          </h1>
          {/* Freshness said once (Dec 9 plan, P4): which Watsons sales the figures use, and which months aren't in. */}
          {o.window.end ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="inline-flex h-6 items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs font-medium text-foreground" title={window ? `Figures below are Watsons sales for ${window}.` : undefined}>
                <FileSpreadsheet aria-hidden className="size-3.5 text-muted-foreground" />
                Watsons sales to {FULL[Number(o.window.end.slice(5, 7)) - 1]}
              </span>
              {notIn.length > 0 && <span>{notIn.length === 1 ? `${notIn[0]} isn't in yet` : `${notIn.slice(0, -1).join(', ')} and ${notIn.at(-1)} aren't in yet`}</span>}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Waiting for your first sales upload</p>
          )}
        </div>
        <StoresPill count={storesLive} />
      </header>

      <NeedsYou jobs={jobs} />

      <section aria-label="Sales this window" className="grid grid-cols-2 gap-3 sm:grid-cols-3 max-sm:[&>*:last-child]:col-span-2">
        <KpiTile href="/stores?sort=net" Icon={Wallet} label="Net sales" value={o.hasSales ? peso(o.net.current) : '—'} delta={o.net.deltaPct} sub={sub(o.net, peso)} />
        <KpiTile href="/stores?sort=units" Icon={Package} label="Units sold" value={o.hasSales ? compact(o.units.current) : '—'} delta={o.units.deltaPct} sub={sub(o.units, compact)} />
        {/* Gross sales moved almost exactly with Net, so its place shows the stock on shelves (Dec 9 plan, D3). Streams in on its own. */}
        <Suspense fallback={<StockTileShell />}>
          <StockTile companyId={ctx.companyId} scope={ctx.storeScope ?? null} />
        </Suspense>
      </section>

      {o.categories.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {trend.length > 0 && <TrendCard trend={trend} />}
          <GoldlineCategories categories={o.categories} unmappedSkus={o.unmappedSkus} />
        </div>
      ) : (
        <EmptySales canEdit={canEdit} hasSales={o.hasSales} />
      )}
    </div>
  );
}

/** A Needs you card (owner, Dec 3): hovering lifts it 2px, deepens its border and fill in the job's colour
 *  and lights its chip (`group/job` in TodoChip); pressing settles it. Same strong ease-out and 200ms as
 *  GL_CARD_LINK. Keyboard focus on the chip gives the card the same state. The blocking card keeps its
 *  red tint at rest (`--rest`, `--edge`). Touch devices skip the hover and keep the press. */
const JOB_TILE =
  'group/job relative flex min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ' +
  'border-[color-mix(in_oklab,var(--job)_var(--edge),var(--border))] bg-[color-mix(in_oklab,var(--job)_var(--rest),var(--card))] ' +
  'transition-[border-color,background-color,box-shadow,translate,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ' +
  'pointer-fine:hover:-translate-y-0.5 pointer-fine:hover:border-[color-mix(in_oklab,var(--job)_50%,var(--border))] pointer-fine:hover:bg-[color-mix(in_oklab,var(--job)_var(--lit),var(--card))] pointer-fine:hover:shadow-[0_10px_28px_-14px_color-mix(in_oklab,var(--job)_55%,transparent)] ' +
  'has-[:focus-visible]:-translate-y-0.5 has-[:focus-visible]:border-[color-mix(in_oklab,var(--job)_50%,var(--border))] has-[:focus-visible]:bg-[color-mix(in_oklab,var(--job)_var(--lit),var(--card))] ' +
  'active:translate-y-0 active:scale-[0.99] active:duration-100 motion-reduce:translate-y-0 motion-reduce:hover:translate-y-0 motion-reduce:has-[:focus-visible]:translate-y-0 motion-reduce:active:scale-100';

/** "Needs you" (Dec 3 UI/UX laws audit, 02 · Von Restorff, Miller): the queues that need someone, named
 *  with their real counts and one job each, above the sales nobody acts on from here. The counts are the
 *  drawer's own (navBadges), so the two always agree. Only the job that blocks other work (flags that block a
 *  commit) is tinted. With nothing waiting it is one quiet line. */
function NeedsYou({jobs}: {jobs: NavBadges}) {
  const fmt = (n: number) => n.toLocaleString('en-US');
  const skus = jobs.skus + jobs.writtenIn;
  type Tile = {key: string; text: string; label: string; tone: string; href: string; hint: string; blocks?: boolean};
  const scans: Tile[] = [];
  const stock: Tile[] = [];
  if (jobs.flagsNeeds > 0)
    scans.push({
      key: 'flags',
      text: `${fmt(jobs.flagsNeeds)} ${jobs.flagsNeeds === 1 ? 'flag blocks' : 'flags block'} a commit`,
      label: 'Answer flags',
      tone: 'var(--status-crit)',
      href: '/flags',
      hint: 'Opens Flags on To do. Pages with these flags can’t be committed until they’re answered.',
      blocks: true,
    });
  if (jobs.uploads > 0)
    scans.push({
      key: 'uploads',
      text: `${fmt(jobs.uploads)} ${jobs.uploads === 1 ? 'page' : 'pages'} waiting for review`,
      label: 'Review',
      tone: 'var(--sheet-2)',
      href: '/uploads',
      hint: 'Opens Uploads. Check each page against its scan, then commit it.',
    });
  if (skus > 0)
    scans.push({
      key: 'skus',
      text: `${fmt(skus)} ${skus === 1 ? 'product' : 'products'} to link`,
      label: 'Link SKUs',
      tone: 'var(--status-warn)',
      href: '/stock/skus',
      hint: 'Opens SKU linking. Until a Watsons SKU is linked, its sales skew Reconcile and Restock.',
    });
  // Stock jobs (Dec 9 first-glance plan, P4): the same counts as the drawer and the step strip.
  const st = jobs.stock;
  if (st.toDecide > 0)
    stock.push({
      key: 'decide',
      text: `${fmt(st.toDecide)} restock ${st.toDecide === 1 ? 'line' : 'lines'} to decide${st.decideStores > 1 ? ` at ${st.decideStores} stores` : ''}`,
      label: 'Decide',
      tone: 'var(--status-good)',
      href: '/stock/restock',
      hint: 'Opens Restock. Approve, change or reject what Coop suggests sending this half month.',
    });
  if (st.readyToSend > 0)
    stock.push({
      key: 'ship',
      text: `${fmt(st.readyToSend)} approved ${st.readyToSend === 1 ? 'line' : 'lines'} not sent yet`,
      label: 'Make orders',
      tone: 'var(--status-warn)',
      href: '/stock/restock?show=ready',
      hint: 'Opens the approved lines on Restock. Make purchase orders sends them from the warehouse.',
    });
  if (st.toRecord > 0)
    stock.push({
      key: 'receive',
      text: `${fmt(st.toRecord)} ${st.toRecord === 1 ? 'delivery' : 'deliveries'} to record`,
      label: 'Record received',
      tone: 'var(--status-warn)',
      href: '/stock/orders',
      hint: 'Opens Orders on what has arrived. Record what came so the next form check counts it.',
    });
  const total = scans.length + stock.length;
  if (total === 0) return <p className="-mt-2 text-sm text-muted-foreground">Nothing is waiting for you.</p>;
  const group = (name: string, tiles: Tile[]) =>
    tiles.length > 0 && (
      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{name}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {tiles.map((t) => (
            <div
              key={t.key}
              className={JOB_TILE}
              style={{'--job': t.tone, '--rest': t.blocks ? '6%' : '0%', '--edge': t.blocks ? '35%' : '0%', '--lit': t.blocks ? '11%' : '6%'} as React.CSSProperties}
            >
              {/* The whole card opens the job (Fitts): a pointer-only cover link under the chip, which
                  stays the one focusable, labelled link for keyboards and screen readers. */}
              <Link href={t.href} aria-hidden tabIndex={-1} className="absolute inset-0 rounded-xl" />
              <span className="min-w-0 text-sm font-medium text-pretty tabular-nums">{t.text}</span>
              <TodoChip label={t.label} tone={t.tone} href={t.href} hint={t.hint} />
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <section aria-label="Needs you" className="flex flex-col gap-3">
      <h2 className="flex items-baseline gap-2 text-sm font-medium">
        Needs you <span className="text-xs font-normal text-muted-foreground tabular-nums">{total} {total === 1 ? 'job' : 'jobs'}</span>
      </h2>
      {group('Scans', scans)}
      {group('Stock', stock)}
      <StepStrip page="overview" jobs={st} className="pt-1" />
    </section>
  );
}

/** Stock on hand at selling price (Dec 9 plan, D3), with how much of it is running low; opens Inventory. */
async function StockTile({companyId, scope}: {companyId: string; scope: string[] | null}) {
  const s = await stockOnHand(companyId, scope).catch(() => null);
  if (!s) return <StockTileShell />;
  return (
    <KpiTile
      href="/stock"
      Icon={Boxes}
      label="Stock on hand"
      value={stockPeso(s.value)}
      delta={null}
      sub={s.runningLow > 0 ? `${stockPeso(s.runningLow)} of it running low` : 'At selling price, from the latest counts'}
      cue="Inventory"
      aria={`Stock on hand: ${stockPeso(s.value)} at selling price. Open Inventory`}
    />
  );
}
/** The stock tile's frame while its figure loads (same size as a KPI tile). */
function StockTileShell() {
  return (
    <Link href="/stock" className={cn(GL_CARD_LINK, 'flex min-w-0 flex-col gap-4 rounded-xl border bg-card px-5 py-5 max-sm:gap-3 max-sm:px-4 max-sm:py-4')}>
      <span className="flex items-center gap-2.5 text-sm font-medium">
        <span className="grid size-8 place-items-center rounded-full bg-primary/12 text-primary">
          <Boxes aria-hidden className="size-4" />
        </span>
        Stock on hand
      </span>
      <div className="flex flex-col gap-2">
        <span className="skel-bone h-8 w-28 rounded-md" aria-hidden />
        <span className="skel-bone h-3 w-40 rounded-md" aria-hidden />
      </div>
    </Link>
  );
}

/** A KPI: tinted icon, big value, the change as a small pill, and what it's compared with.
 *  The tile opens Stores ranked by the same figure. */
function KpiTile({href, Icon, label, value, delta, sub, cue = 'By store', aria}: {href: string; Icon: typeof Wallet; label: string; value: string; delta: number | null; sub: string; cue?: string; aria?: string}) {
  const up = delta != null && delta >= 0;
  const tone = up ? 'var(--status-good)' : 'var(--status-crit)';
  return (
    <Link href={href} aria-label={aria ?? `${label}: ${value}. See sales by store`} className={cn(GL_CARD_LINK, 'flex min-w-0 flex-col gap-4 rounded-xl border bg-card px-5 py-5 max-sm:gap-3 max-sm:px-4 max-sm:py-4')}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5 text-sm font-medium">
          <span className="grid size-8 place-items-center rounded-full bg-primary/12 text-primary transition-colors duration-200 group-hover/card:bg-primary/20">
            <Icon aria-hidden className="size-4" />
          </span>
          {label}
        </span>
        {delta != null && (
          <span className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums" style={{color: tone, background: `color-mix(in oklab, ${tone} 14%, transparent)`}}>
            {up ? <ArrowUpRight aria-hidden className="size-3.5" /> : <ArrowDownRight aria-hidden className="size-3.5" />}
            {up ? '+' : ''}
            {delta}%
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums max-sm:text-2xl">{value}</p>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-xs text-muted-foreground">{sub}</p>
          <span className={GL_CARD_CUE} aria-hidden>
            {cue} <ChevronRight className="size-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/** Units sold per month for the last 12 months; the latest month stands out, a missing month
 *  is dashed. Each loaded month is its own link to that month's store leaderboard: hovering
 *  one lifts it out (its figure rises in, the other months fade back). */
function TrendCard({trend}: {trend: TrendMonth[]}) {
  const max = Math.max(1, ...trend.map((t) => t.units));
  const latest = trend[trend.length - 1];
  const peak = trend.reduce((a, t) => (t.units > a.units ? t : a), trend[0]);
  const avg = trend.filter((t) => t.loaded).reduce((a, t, _, arr) => a + t.units / arr.length, 0);
  const EASE = 'ease-[cubic-bezier(0.23,1,0.32,1)]';
  return (
    <section aria-labelledby="trend-title" className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card px-6 py-5 max-sm:px-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trend-title" className="font-heading text-lg font-semibold tracking-tight">
          Units sold, last 12 months
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          Peak {MONTHS[Number(peak.month.slice(5, 7)) - 1]} {compact(peak.units)} · monthly average {compact(avg)}
        </p>
      </div>
      <ol className="flex min-h-56 flex-1 gap-1 sm:gap-2" aria-label="Units sold per month. Pick a month to see its stores.">
        {trend.map((t, i) => {
          const isLatest = t === latest;
          const isPeak = t === peak;
          const mon = MONTHS[Number(t.month.slice(5, 7)) - 1];
          const full = `${FULL[Number(t.month.slice(5, 7)) - 1]} ${t.month.slice(0, 4)}`;
          const h = t.loaded ? Math.max(4, (t.units / max) * 100) : 18;
          const always = isLatest || isPeak;
          const column = (
            <>
              {/* Track: the bar grows from the bottom; the top 24px leaves room for the peak's figure. */}
              <span className="relative w-full flex-1">
                <span className="absolute inset-x-0 top-6 bottom-0">
                  <span
                    aria-hidden
                    className={cn(
                      'absolute inset-x-0 text-center text-[11px] tabular-nums transition-[opacity,translate,color] duration-200',
                      EASE,
                      always ? 'font-medium text-foreground' : 'translate-y-1 text-muted-foreground opacity-0 group-hover/bar:translate-y-0 group-hover/bar:text-foreground group-hover/bar:opacity-100 group-focus-visible/bar:translate-y-0 group-focus-visible/bar:opacity-100 motion-reduce:translate-y-0',
                    )}
                    style={{bottom: `calc(${h}% + 6px)`}}
                  >
                    {t.loaded ? compact(t.units) : ''}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      'absolute inset-x-0 bottom-0 origin-bottom rounded-md transition-[background-color,box-shadow,scale] duration-200',
                      EASE,
                      !t.loaded
                        ? 'border border-dashed border-border'
                        : isLatest
                          ? 'bg-primary group-hover/bar:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_22%,transparent)]'
                          : 'bg-primary/30 group-hover/bar:bg-primary/70 group-hover/bar:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_16%,transparent)] group-focus-visible/bar:bg-primary/70',
                      t.loaded && 'group-active/bar:scale-y-[0.98] group-active/bar:duration-100 motion-reduce:group-active/bar:scale-y-100',
                      'group-focus-visible/bar:ring-2 group-focus-visible/bar:ring-ring group-focus-visible/bar:ring-offset-2 group-focus-visible/bar:ring-offset-card',
                    )}
                    style={{height: `${h}%`}}
                  />
                </span>
              </span>
              <span
                className={cn(
                  'h-8 text-center text-[11px] text-muted-foreground transition-colors duration-200',
                  isLatest && 'font-medium text-foreground',
                  t.loaded && 'group-hover/bar:text-foreground',
                )}
              >
                {mon}
                {(i === 0 || t.month.slice(5, 7) === '01') && <span className="block text-[10px] tabular-nums">{t.month.slice(0, 4)}</span>}
              </span>
            </>
          );
          return (
            <li key={t.month} className="flex min-w-0 flex-1">
              {t.loaded ? (
                <Link
                  href={`/stores?month=${t.month.slice(0, 7)}&sort=units`}
                  aria-label={`${full}: ${t.units.toLocaleString('en-US')} units. See stores for ${full}`}
                  className={cn(
                    'group/bar flex min-w-0 flex-1 flex-col items-center gap-2 outline-none transition-opacity duration-200',
                    EASE,
                    // The other months fade back while one is hovered or focused (pointer devices).
                    'pointer-fine:[ol:has(a:hover)_&:not(:hover)]:opacity-50 [ol:has(a:focus-visible)_&:not(:focus-visible)]:opacity-50',
                  )}
                >
                  {column}
                </Link>
              ) : (
                <div
                  aria-label={`${full}: not loaded`}
                  className="group/bar flex min-w-0 flex-1 flex-col items-center gap-2 transition-opacity duration-200 pointer-fine:[ol:has(a:hover)_&]:opacity-50"
                >
                  {column}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-xs text-muted-foreground">Pick a month to see its stores.</p>
        <Link href="/stores?sort=units" className={cn(GL_CARD_CUE, 'group/card rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring')}>
          Units by store, all months <ChevronRight className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}

function StoresPill({count}: {count: number}) {
  const live = count > 0;
  return (
    <Link
      href="/stores"
      className={cn(
        'group/pill inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-medium tabular-nums outline-none sm:self-auto',
        'ring-1 ring-transparent transition-[box-shadow,background-color,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] active:duration-100 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:active:scale-100',
        live
          ? 'bg-[color-mix(in_oklab,var(--status-good)_14%,transparent)] hover:bg-[color-mix(in_oklab,var(--status-good)_22%,transparent)] hover:ring-[color-mix(in_oklab,var(--status-good)_35%,transparent)]'
          : 'bg-muted text-muted-foreground hover:ring-border',
      )}
      style={live ? {color: 'var(--status-good)'} : undefined}
    >
      <Store className="size-3.5" aria-hidden />
      {live ? `${count} ${count === 1 ? 'store' : 'stores'} live` : 'No stores live yet'}
      <ChevronRight className="-mr-1 size-3.5 opacity-60 transition-[translate,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/pill:translate-x-0.5 group-hover/pill:opacity-100 motion-reduce:group-hover/pill:translate-x-0" aria-hidden />
    </Link>
  );
}

function EmptySales({canEdit, hasSales}: {canEdit: boolean; hasSales: boolean}) {
  return (
    <div className="rounded-xl border border-dashed">
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <FileSpreadsheet className="size-5" aria-hidden />
        </span>
        <div className="flex max-w-sm flex-col gap-1">
          <h2 className="font-heading text-base font-semibold">
            {hasSales ? 'No category sales in this window' : 'No sales data yet'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {hasSales
              ? 'This window has no net sales to break down by product line.'
              : 'Upload your POS sales export (.csv) and this page fills in with net and gross sales, units sold, and your top product categories.'}
          </p>
        </div>
        {!hasSales &&
          (canEdit ? (
            <Link href="/uploads" className={cn(buttonVariants({size: 'sm'}), 'mt-1')}>
              Upload sales CSV
            </Link>
          ) : (
            <p className="text-xs text-muted-foreground">Ask a Company User to upload a sales export.</p>
          ))}
      </div>
    </div>
  );
}
