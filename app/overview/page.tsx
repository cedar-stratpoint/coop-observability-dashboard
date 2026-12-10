import Link from 'next/link';
import {auth} from '@/auth';
import {Suspense} from 'react';
import {StepStrip} from '@/components/analyst/step-strip';
import {stockOnHand} from '@/src/goldline-stock-value';
import {ArrowDownRight, ArrowUpRight, ChevronRight, FileSpreadsheet, Package, Upload} from 'lucide-react';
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
/** 391K, 214K: whole thousands for the chart's one-line summary (mockup). */
const whole = (n: number) => new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 0}).format(n);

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

/** "Lance" from "Lance Amiel Candelaria", or from "lance.candelaria@…" when there's no name. */
function personName(name: string | null | undefined, email: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  if (first) return first;
  const local = email?.split('@')[0]?.split(/[._+-]/)[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1).toLowerCase() : null;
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
  // Greet the person, not the company (owner, Dec 9: "use the name of the user like Good Evening, Name"):
  // their first name from Google sign-in, else from their email, else the company as before.
  const session = await auth().catch(() => null);
  const firstName = personName(session?.user?.name, session?.user?.email) ?? (companyName.split(/\s+/)[0] || companyName);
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
              <span
                className="inline-flex h-7 items-center gap-2 rounded-full px-3 text-xs font-medium"
                style={notIn.length ? {color: 'color-mix(in oklab, var(--status-warn) 85%, var(--foreground))', background: 'color-mix(in oklab, var(--status-warn) 14%, transparent)'} : {color: 'var(--status-good)', background: 'color-mix(in oklab, var(--status-good) 12%, transparent)'}}
                title={window ? `Figures below are Watsons sales for ${window}.` : undefined}
              >
                <span aria-hidden className="size-1.5 rounded-full bg-current" />
                Watsons sales to {FULL[Number(o.window.end.slice(5, 7)) - 1]}
              </span>
              {notIn.length > 0 && <span className="text-xs">{notIn.length === 1 ? `${notIn[0]} not in yet` : `${notIn.slice(0, -1).join(', ')} and ${notIn.at(-1)} not in yet`}</span>}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Waiting for your first sales upload</p>
          )}
        </div>
        <StoresPill count={storesLive} />
      </header>

      <NeedsYou jobs={jobs} />

      <section aria-label="Sales this window" className="grid grid-cols-2 gap-3 sm:grid-cols-3 max-sm:[&>*:last-child]:col-span-2">
        <KpiTile href="/stores?sort=net" label="Net sales" value={o.hasSales ? peso(o.net.current) : '—'} delta={o.net.deltaPct} sub={sub(o.net, peso)} />
        <KpiTile href="/stores?sort=units" label="Units sold" value={o.hasSales ? compact(o.units.current) : '—'} delta={o.units.deltaPct} sub={sub(o.units, compact)} />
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

/** A Needs you row (owner, Dec 3; one card since Dec 9): hovering tints it in the job's colour and lights its chip
 *  (`group/job` in TodoChip); pressing settles it. Keyboard focus on the chip gives the row the same state. */
const JOB_ROW =
  'group/job relative flex min-w-0 items-center gap-4 px-6 py-3 ' +
  'transition-[background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ' +
  'pointer-fine:hover:bg-[color-mix(in_oklab,var(--job)_var(--lit),var(--card))] has-[:focus-visible]:bg-[color-mix(in_oklab,var(--job)_var(--lit),var(--card))]';

/** "Needs you" (Dec 3 UI/UX laws audit, 02 · Von Restorff, Miller): the queues that need someone, named
 *  with their real counts and one job each, above the sales nobody acts on from here. The counts are the
 *  drawer's own (navBadges), so the two always agree. Only the job that blocks other work (flags that block a
 *  commit) is tinted. With nothing waiting it is one quiet line. */
function NeedsYou({jobs}: {jobs: NavBadges}) {
  const fmt = (n: number) => n.toLocaleString('en-US');
  const skus = jobs.skus + jobs.writtenIn;
  // One card, two columns, as the approved mockup (Dec 9): Scans on the left, Stock on the right with the
  // Count › Decide › Ship › Receive strip under it. Each job is a row: its number, what it is, and its job
  // button. Only the job that blocks other work (flags that block a commit) is tinted.
  type Row = {key: string; n: number; text: React.ReactNode; label: string; tone: string; href: string; hint: string; blocks?: boolean};
  const scans: Row[] = [];
  const stock: Row[] = [];
  if (jobs.flagsNeeds > 0)
    scans.push({
      key: 'flags',
      n: jobs.flagsNeeds,
      text: `${jobs.flagsNeeds === 1 ? 'flag blocks' : 'flags block'} a commit`,
      label: 'Answer flags',
      tone: 'var(--status-crit)',
      href: '/flags',
      hint: 'Opens Flags on To do. Pages with these flags can’t be committed until they’re answered.',
      blocks: true,
    });
  if (jobs.uploads > 0)
    scans.push({key: 'uploads', n: jobs.uploads, text: `${jobs.uploads === 1 ? 'page' : 'pages'} waiting for review`, label: 'Review', tone: 'var(--status-warn)', href: '/uploads', hint: 'Opens Uploads. Check each page against its scan, then commit it.'});
  if (skus > 0)
    scans.push({key: 'skus', n: skus, text: `${skus === 1 ? 'product' : 'products'} to link to a code`, label: 'Link', tone: 'var(--status-warn)', href: '/stock/skus', hint: 'Opens SKU linking. Until a Watsons SKU is linked, its sales skew Reconcile and Restock.'});
  const st = jobs.stock;
  if (st.toDecide > 0)
    stock.push({
      key: 'decide',
      n: st.toDecide,
      text: (
        <>
          restock {st.toDecide === 1 ? 'line' : 'lines'} to decide{st.decideStores > 1 && <span className="text-muted-foreground"> · {st.decideStores} stores</span>}
        </>
      ),
      label: 'Decide',
      tone: 'var(--sheet-2)',
      href: '/stock/restock',
      hint: 'Opens Restock. Approve, change or reject what Coop suggests sending this half month.',
    });
  if (st.readyToSend > 0)
    stock.push({key: 'ship', n: st.readyToSend, text: `approved ${st.readyToSend === 1 ? 'line' : 'lines'} not sent yet`, label: 'Make orders', tone: 'var(--status-warn)', href: '/stock/restock?show=ready', hint: 'Opens the approved lines on Restock. Make purchase orders puts them on one order per store and sends them.'});
  if (st.toRecord > 0)
    stock.push({
      key: 'receive',
      n: st.toRecord,
      text: `${st.toRecord === 1 ? 'delivery' : 'deliveries'} arrived, ${fmt(st.toRecordLines)} ${st.toRecordLines === 1 ? 'product' : 'products'} to record`,
      label: 'Record',
      tone: 'var(--status-warn)',
      href: '/stock/orders',
      hint: 'Opens Orders on what has arrived. Record what came so the next form check counts it.',
    });
  const total = scans.length + stock.length;
  if (total === 0) return <p className="-mt-2 text-sm text-muted-foreground">Nothing is waiting for you.</p>;
  const rows = (list: Row[]) =>
    list.map((r) => (
      <div
        key={r.key}
        className={cn(JOB_ROW, r.blocks && 'bg-[color-mix(in_oklab,var(--status-crit)_7%,var(--card))]')}
        style={{'--job': r.tone, '--lit': r.blocks ? '11%' : '5%'} as React.CSSProperties}
      >
        {/* The whole row opens the job (Fitts): a pointer-only cover link under the chip, which stays the
            one focusable, labelled link for keyboards and screen readers. */}
        <Link href={r.href} aria-hidden tabIndex={-1} className="absolute inset-0" />
        <span className={cn('w-14 shrink-0 font-heading text-xl font-semibold tabular-nums', r.blocks && 'text-[var(--status-crit)]')}>{fmt(r.n)}</span>
        <span className="min-w-0 flex-1 text-sm text-pretty">{r.text}</span>
        <TodoChip label={r.label} tone={r.tone} href={r.href} hint={r.hint} />
      </div>
    ));
  return (
    <section aria-labelledby="needs-you" className="overflow-hidden rounded-xl border bg-card shadow-[var(--elev-1)]">
      <h2 id="needs-you" className="px-6 pt-5 pb-1 text-sm">
        <span className="font-semibold">Needs you</span> <span className="text-muted-foreground">· {total} {total === 1 ? 'job' : 'jobs'}, most urgent first</span>
      </h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 lg:divide-x lg:divide-border">
        <div className="flex flex-col pb-3">
          <h3 className="flex items-center gap-2 px-6 pt-3 pb-2 text-xs text-muted-foreground">
            <Upload aria-hidden className="size-3.5" /> Scans
          </h3>
          {scans.length ? rows(scans) : <p className="px-6 py-3 text-sm text-muted-foreground">Every scan is in.</p>}
        </div>
        <div className="flex flex-col pb-4 max-lg:border-t">
          <h3 className="flex items-center gap-2 px-6 pt-3 pb-2 text-xs text-muted-foreground">
            <Package aria-hidden className="size-3.5" /> Stock
          </h3>
          {stock.length ? rows(stock) : <p className="px-6 py-3 text-sm text-muted-foreground">Nothing waiting on stock.</p>}
        </div>
      </div>
      {/* The steps at their one standard size (Dec 10), across the card's foot. */}
      <div className="border-t px-6 py-4">
        <StepStrip page="overview" jobs={st} />
      </div>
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
      label="Stock on hand"
      value={stockPeso(s.value)}
      delta={null}
      sub="at selling price, latest counts"
      cue="Inventory"
      aria={`Stock on hand: ${stockPeso(s.value)} at selling price, ${s.lowCount} products running low. Open Inventory`}
      pill={
        s.lowCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums" style={{color: 'color-mix(in oklab, var(--status-warn) 85%, var(--foreground))', background: 'color-mix(in oklab, var(--status-warn) 14%, transparent)'}} title={`${stockPeso(s.runningLow)} of stock is running low`}>
            <span aria-hidden className="size-1.5 rounded-full bg-current" />
            {s.lowCount} running low
          </span>
        ) : undefined
      }
    />
  );
}
/** The stock tile's frame while its figure loads (same size as a KPI tile). */
function StockTileShell() {
  return (
    <Link href="/stock" className={cn(GL_CARD_LINK, 'flex min-w-0 flex-col gap-1.5 rounded-xl border bg-card px-5 py-4 max-sm:px-4')}>
      <span className="text-sm text-muted-foreground">Stock on hand</span>
      <span className="skel-bone h-9 w-32 rounded-md" aria-hidden />
      <span className="skel-bone h-3 w-44 rounded-md" aria-hidden />
    </Link>
  );
}

/** A KPI as the mockup draws it (Dec 9): the label with its change pill on the right, the big value, and one
 *  line saying what it's compared with and where a click goes ("vs ₱21.7M in August · By store ›"). */
function KpiTile({href, label, value, delta, sub, cue = 'By store', aria, pill}: {href: string; label: string; value: string; delta: number | null; sub: string; cue?: string; aria?: string; pill?: React.ReactNode}) {
  const up = delta != null && delta >= 0;
  const tone = up ? 'var(--status-good)' : 'var(--status-crit)';
  return (
    <Link href={href} aria-label={aria ?? `${label}: ${value}. See sales by store`} className={cn(GL_CARD_LINK, 'flex min-w-0 flex-col gap-1.5 rounded-xl border bg-card px-5 py-4 max-sm:px-4')}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{label}</span>
        {pill ??
          (delta != null && (
            <span className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums" style={{color: tone, background: `color-mix(in oklab, ${tone} 14%, transparent)`}}>
              {up ? <ArrowUpRight aria-hidden className="size-3.5" /> : <ArrowDownRight aria-hidden className="size-3.5" />}
              {up ? '+' : ''}
              {delta}%
            </span>
          ))}
      </div>
      <p className="font-heading text-3xl font-semibold tracking-tight tabular-nums max-sm:text-2xl">{value}</p>
      <p className="text-xs text-muted-foreground">
        {sub} ·{' '}
        <span className="inline-flex items-center font-medium text-foreground">
          {cue}
          <ChevronRight className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/card:translate-x-0.5" aria-hidden />
        </span>
      </p>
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
          Peak {MONTHS[Number(peak.month.slice(5, 7)) - 1]} {whole(peak.units)} · average {whole(avg)}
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
        <p className="text-xs text-muted-foreground">Click a month to see its stores.</p>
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
      className="group/pill inline-flex h-8 items-center gap-2 self-start rounded-full border bg-card px-3.5 text-xs tabular-nums shadow-[var(--elev-1)] outline-none transition-[border-color,background-color,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-foreground/25 active:scale-[0.97] active:duration-100 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:active:scale-100 sm:self-auto"
    >
      <span aria-hidden className="size-2 rounded-full" style={{background: live ? 'var(--status-good)' : 'var(--muted-foreground)'}} />
      {live ? (
        <span>
          <b className="font-semibold">{count}</b> <span className="text-muted-foreground">{count === 1 ? 'store live' : 'stores live'}</span>
        </span>
      ) : (
        <span className="text-muted-foreground">No stores live yet</span>
      )}
      <ChevronRight className="-mr-1 size-3.5 text-muted-foreground transition-[translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/pill:translate-x-0.5 motion-reduce:group-hover/pill:translate-x-0" aria-hidden />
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
