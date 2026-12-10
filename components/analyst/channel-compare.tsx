'use client';

// The Sales week view (SALES-WEEK-01, the owner's v9 mock): filter bar → sync strip → KPI tiles → Compare channels (full width) → the
// lower row. Every number comes from one 5-week series (src/sales-week.ts). A single channel also shows its own detail at the end.
import {useMemo, useState} from 'react';
import Link from 'next/link';
import {Check, Globe, Search, Store} from 'lucide-react';
import type {DigestArchiveRow, DigestRec} from '../../src/types';
import type {AnalystBrief} from '../../src/salesSignals';
import {cn} from '@/lib/utils';
import {Card, CardContent} from '@/components/ui/card';
import {Sparkles} from 'lucide-react';
import {ShopeeIcon, LazadaIcon} from './brand-icons';
import {ShopeeSyncStrip} from './shopee-sync-strip';
import {useShopeeSyncStatus} from './use-shopee-sync-status';
import {behindTag, cardVisible} from '../../src/shopee-sync/card-model';
import type {ShopeeSyncStatus} from '../../src/shopee-sync/status';
import {usePlaybook, usePlaybookProgress, recAction, recSteps, recIsComplete} from './playbook';
import {InfoTip} from './info-tip';
import {fmtRange, hasNoSalesData} from '../../src/week';
import {channelsFor, choiceFor, type ChannelChoice, type WeekOption} from '../../src/sales-week-nav';
import {SalesWeekBar} from './sales-week-bar';
import {SalesWeekTiles} from './sales-week-tiles';
import {SalesWeekCompare} from './sales-week-compare';
import type {WeekSlot} from '../../src/sales-week-totals';
import {ShopeeSection, LazadaSection, SalesSection, CustomersSection, ConversationsSection} from './sections';

export type Channel = 'shopee' | 'lazada' | 'website' | 'offline';
const CHANNELS: {key: Channel; label: string; icon: React.ComponentType<{className?: string; style?: React.CSSProperties}>; accent: string}[] = [
  {key: 'shopee', label: 'Shopee', icon: ShopeeIcon, accent: '#ee4d2d'},
  {key: 'lazada', label: 'Lazada', icon: LazadaIcon, accent: '#2f6bd4'},
  {key: 'website', label: 'Website', icon: Globe, accent: 'var(--primary)'},
  {key: 'offline', label: 'Offline', icon: Store, accent: '#c9873f'},
];
const CH = Object.fromEntries(CHANNELS.map((c) => [c.key, c])) as Record<Channel, (typeof CHANNELS)[number]>;

// A minus before the ₱ (BHR-15: Offline net after event costs can be below zero).
const money = (n: number) => `${n < 0 ? '−' : ''}₱${Math.abs(n).toLocaleString(undefined, {maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0})}`;


// ── merged, channel-tagged recommendations (left column) ─────────────────────────
function collectRecs(row: DigestArchiveRow, channels: Channel[]): {channel: Channel; rec: DigestRec}[] {
  const d = row.digest;
  const out: {channel: Channel; rec: DigestRec}[] = [];
  const add = (channel: Channel, recs?: DigestRec[]) => (recs ?? []).forEach((rec) => out.push({channel, rec}));
  if (channels.includes('shopee')) for (const f of ['sales', 'ads', 'traffic', 'products'] as const) add('shopee', d.shopee?.[f]?.recommendations);
  if (channels.includes('lazada')) for (const f of ['sales', 'finance', 'inventory', 'ads'] as const) add('lazada', d.lazada?.[f]?.recommendations);
  if (channels.includes('website')) {
    add('website', d.sales?.recommendations);
    add('website', d.customers?.recommendations);
    add('website', d.recommendations);
  }
  return out;
}

function MergedActionCard({channel, rec}: {channel: Channel; rec: DigestRec}) {
  const {open} = usePlaybook();
  const meta = CH[channel];
  const Icon = meta.icon;
  const action = recAction(rec);
  const steps = recSteps(rec);
  const clickable = steps.length > 0;
  const {done, complete} = usePlaybookProgress(action, steps.length);

  const badge = complete ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-primary">
      <Check className="size-3" /> Done
    </span>
  ) : (
    <span className="shrink-0 text-[10.5px] font-medium text-primary">
      {done > 0 ? `${done}/${steps.length} done` : `${steps.length} steps`} →
    </span>
  );

  const body = (
    <CardContent className="px-3.5 py-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
          <Icon className="size-3" style={{color: meta.accent}} /> {meta.label}
        </span>
        {clickable && badge}
      </div>
      <p className="line-clamp-2 text-[13.5px] leading-snug text-foreground/90">{action}</p>
    </CardContent>
  );

  if (!clickable) return <Card className="h-full py-0">{body}</Card>;
  return (
    <Card className="h-full cursor-pointer py-0 transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-2 hover:ring-primary">
      <button type="button" onClick={() => open({action, steps, label: meta.label})} className="block h-full w-full text-left">
        {body}
      </button>
    </Card>
  );
}

function MergedActions({items}: {items: {channel: Channel; rec: DigestRec}[]}) {
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {items.map(({channel, rec}, i) => (
        <MergedActionCard key={i} channel={channel} rec={rec} />
      ))}
    </div>
  );
}

// ── top products by revenue — one ranked list per channel, in a tabbed card ───────
type SkuRow = {title: string; revenue: number; units?: number};

/** Per-SKU ranking for a channel, or [] when that channel has no per-product data. */
function productsFor(row: DigestArchiveRow, c: Channel): SkuRow[] {
  if (c === 'offline') return []; // offline's top products live on the Offline Sales page, not the digest
  const d = row.digest;
  const raw =
    c === 'shopee'
      ? d.shopee?.sales?.topProducts ?? d.shopee?.products?.topProducts
      : c === 'lazada'
        ? d.lazada?.sales?.topProducts
        : d.sales?.topProducts;
  return [...(raw ?? [])].sort((a, b) => b.revenue - a.revenue).slice(0, 6);
}

function TopProducts({row, channels}: {row: DigestArchiveRow; channels: Channel[]}) {
  const sources = channels.map((c) => ({channel: c, meta: CH[c], items: productsFor(row, c)})).filter((s) => s.items.length);
  const [tab, setTab] = useState<Channel | null>(null);
  if (!sources.length) return null;
  const active = sources.find((s) => s.channel === tab) ?? sources[0];
  const max = Math.max(1, ...active.items.map((p) => p.revenue));
  // channels selected but without any per-SKU feed yet (e.g. Shopee before its export).
  // Offline is excluded — its per-SKU breakdown lives on the Offline Sales page, not here.
  const missing = channels.filter((c) => c !== 'offline' && !sources.some((s) => s.channel === c));

  return (
    <Card className="py-0">
      <CardContent className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-foreground/80">
            Top products by revenue <InfoTip text="Best-selling SKUs by revenue for the selected channel this period. Per-SKU data comes from each channel's product export/API." />
          </div>
          {sources.length > 1 && (
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
              {sources.map((s) => {
                const on = s.channel === active.channel;
                const Icon = s.meta.icon;
                return (
                  <button
                    key={s.channel}
                    onClick={() => setTab(s.channel)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                      on ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="size-3.5" style={{color: on ? undefined : s.meta.accent}} /> {s.meta.label}
                  </button>
                );
              })}
            </div>
          )}
          {sources.length === 1 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
              <active.meta.icon className="size-3" style={{color: active.meta.accent}} /> {active.meta.label}
            </span>
          )}
        </div>

        <ol className="space-y-4">
          {active.items.map((p, i) => (
            <li key={p.title} className="flex gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold tabular-nums text-primary-foreground">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                {/* full title on its own line — wraps, never truncated */}
                <p className="mb-1.5 text-[13px] font-medium leading-snug text-foreground">{p.title}</p>
                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full transition-all" style={{width: `${(p.revenue / max) * 100}%`, backgroundColor: active.meta.accent}} />
                  </div>
                  <span className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">
                    {money(p.revenue)}
                    {p.units ? <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">· {p.units.toLocaleString()} units</span> : null}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>

        {missing.length > 0 && (
          <p className="mt-3.5 text-[11px] text-muted-foreground">
            No per-SKU feed yet for {missing.map((c) => CH[c].label).join(', ')}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ── single-channel drill-down detail ─────────────────────────────────────────────
function ChannelDetail({channel, row}: {channel: Channel; row: DigestArchiveRow}) {
  if (channel === 'shopee') return <ShopeeSection row={row} />;
  if (channel === 'lazada') return <LazadaSection row={row} />;
  if (channel === 'offline') {
    // Offline has no digest sections (it's not part of the weekly digest). Point
    // to its own page for the full breakdown.
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-2 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Store className="size-4" style={{color: '#c9873f'}} /> Offline · Bazaar
          </div>
          <p className="text-sm text-muted-foreground">
            Bazaar sales synced from the POS. The full breakdown (sales over time, top products, recent orders, stock alerts) lives on its own page.
          </p>
          <Link href="/offline-sales" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Open Offline Sales &rarr;
          </Link>
        </CardContent>
      </Card>
    );
  }
  return (
    <>
      <SalesSection row={row} />
      <CustomersSection row={row} />
      <ConversationsSection row={row} />
    </>
  );
}

// ── the unified overview ─────────────────────────────────────────────────────────
export function ChannelOverview({row, initialChannels, weeks, series, shopeeSync}: {brief: AnalystBrief; row: DigestArchiveRow; /** The archived weeks for the Week menu, newest first. */ weeks: WeekOption[]; /** The selected week and the 4 before it, oldest first (src/sales-week.ts): one source for the tiles and the chart. */ series: WeekSlot[]; initialChannels: Channel[]; shopeeSync?: {status: ShopeeSyncStatus | null; at: string}}) {
  const sync = useShopeeSyncStatus(shopeeSync?.status ?? null, shopeeSync?.at ?? new Date(0).toISOString());
  // The card is about the data as a whole (every missing day), not the week on screen.
  const syncView = sync.status;
  const [selected, setSelected] = useState<Channel[]>(initialChannels.length ? initialChannels : ['shopee', 'lazada', 'website']);
  const recs = useMemo(() => collectRecs(row, selected), [row, selected]);
  // Action toolbar: text filter · channel narrow · hide-completed.
  const [recQuery, setRecQuery] = useState('');
  const [recChannel, setRecChannel] = useState<Channel | 'all'>('all');
  const [hideDone, setHideDone] = useState(false);
  const filteredRecs = useMemo(() => {
    const q = recQuery.trim().toLowerCase();
    const chanFilter = recChannel !== 'all' && selected.includes(recChannel) ? recChannel : null;
    return recs.filter(({channel, rec}) => {
      if (chanFilter && channel !== chanFilter) return false;
      if (q && !recAction(rec).toLowerCase().includes(q)) return false;
      if (hideDone && recIsComplete(recAction(rec), recSteps(rec).length)) return false;
      return true;
    });
  }, [recs, recQuery, recChannel, hideDone, selected]);

  // One channel or all (the W1 select-one control). The link follows with replaceState: no server round trip, and the week arrows,
  // a reload or a shared link keep the channel.
  const chooseChannel = (c: ChannelChoice) => {
    setSelected(channelsFor(c));
    const params = new URLSearchParams(window.location.search);
    params.set('channel', c);
    window.history.replaceState(null, '', `?${params.toString()}`);
  };

  const weekBar = (
    <SalesWeekBar
      weeks={weeks}
      current={row.window_from}
      currentLabel={fmtRange(row.window_from, row.window_to, row.digest.window.label)}
      channel={choiceFor(selected)}
      onChannel={chooseChannel}
      shopeeBehind={Boolean(behindTag(syncView))}
    />
  );

  const single = selected.length === 1 ? selected[0] : null;

  // An empty week keeps the bar, so ‹ › and the Week menu still lead out of it.
  if (hasNoSalesData(row)) {
    return (
      <div className="w-full px-6 py-8 md:px-10 lg:px-12 max-md:px-4 max-md:py-6">
        {weekBar}
        <p className="text-muted-foreground">No data for this window — check the batch job.</p>
      </div>
    );
  }

  return (
    <div className="w-full px-6 py-8 md:px-10 lg:px-12 max-md:px-4 max-md:py-6">
      {/* sticky filter bar — ‹ Week › · one channel (SALES-WEEK-01 W1); it names the week, so the old heading and back arrow went */}
      {weekBar}

      {/* one-line Shopee sync strip: loaded through · steps · Sync now (SALES-WEEK-01 W2) */}
      {selected.includes('shopee') && syncView && cardVisible(syncView, sync.now) && <ShopeeSyncStrip status={syncView} now={sync.now} refresh={sync.refresh} />}

      {/* Net revenue · Orders · Avg order value: value, change vs the week before, 5 weekly bars (SALES-WEEK-01 W3) */}
      <SalesWeekTiles series={series} channels={selected} channelLabel={single ? CH[single].label : null} />

      {/* Compare channels, full width under the tiles: a vertical bar chart, other channels dimmed (SALES-WEEK-01 W4) */}
      <SalesWeekCompare series={series} selected={selected} />

      {single ? (
        /* single channel: its own detail under the chart */
        <ChannelDetail channel={single} row={row} />
      ) : (
        /* every channel: merged recs beside the top products */
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <section className="flex min-w-0 flex-col">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/80">
              <Sparkles className="size-3.5 text-primary" /> Recommended actions
              <InfoTip text="AI-generated actions from this period's digest, grounded in the numbers." />
              <span className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10.5px] tabular-nums text-muted-foreground">{filteredRecs.length}</span>
            </div>

            {/* filter toolbar */}
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[140px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={recQuery}
                  onChange={(e) => setRecQuery(e.target.value)}
                  placeholder="Filter actions…"
                  aria-label="Filter actions"
                  className="w-full rounded-full border border-border bg-card py-1.5 pl-8 pr-3 text-[12.5px] text-foreground outline-none transition-colors focus:border-primary/50"
                />
              </div>
              {selected.length > 1 && (
                <div className="inline-flex rounded-full border border-border bg-muted/40 p-0.5">
                  {(['all', ...selected] as const).map((c) => {
                    const on = recChannel === c;
                    return (
                      <button
                        key={c}
                        onClick={() => setRecChannel(c)}
                        className={cn('rounded-full px-2.5 py-1 text-[11.5px] font-medium capitalize transition-colors', on ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
                      >
                        {c === 'all' ? 'All' : CH[c].label}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                onClick={() => setHideDone((v) => !v)}
                aria-pressed={hideDone}
                className={cn('rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors', hideDone ? 'border-primary/40 bg-primary/[0.1] text-primary' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
              >
                Hide done
              </button>
            </div>

            {/* fills the column height and scrolls; px/py + matching -mx give the
                card borders, shadows and hover-lift room so overflow doesn't crop them */}
            <div>
              {filteredRecs.length ? (
                <MergedActions items={filteredRecs} />
              ) : (
                <p className="px-1 py-6 text-center text-[13px] text-muted-foreground">No actions match your filter.</p>
              )}
            </div>
          </section>

          <div className="min-w-0">
            <TopProducts row={row} channels={selected} />
          </div>
        </div>
      )}
    </div>
  );
}
