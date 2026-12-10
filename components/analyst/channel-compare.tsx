'use client';

// The Sales week view (SALES-WEEK-01, the owner's v9 mock): filter bar → sync strip → KPI tiles → Compare channels (full width) → the
// lower row. Every number comes from one 5-week series (src/sales-week.ts). A single channel also shows its own detail at the end.
import {useState} from 'react';
import Link from 'next/link';
import {Store} from 'lucide-react';
import type {DigestArchiveRow} from '../../src/types';
import type {AnalystBrief} from '../../src/salesSignals';
import {Card, CardContent} from '@/components/ui/card';
import {ShopeeSyncStrip} from './shopee-sync-strip';
import {useShopeeSyncStatus} from './use-shopee-sync-status';
import {behindTag, cardVisible} from '../../src/shopee-sync/card-model';
import type {ShopeeSyncStatus} from '../../src/shopee-sync/status';
import {fmtRange, hasNoSalesData} from '../../src/week';
import {channelsFor, choiceFor, type ChannelChoice, type WeekOption} from '../../src/sales-week-nav';
import {SalesWeekBar} from './sales-week-bar';
import {SalesPendingArea} from './sales-nav-pending';
import {SalesWeekTiles} from './sales-week-tiles';
import {SalesWeekCompare} from './sales-week-compare';
import {SalesWeekLower} from './sales-week-lower';
import {CHANNEL_META} from './sales-channel-meta';
import type {WeekSlot} from '../../src/sales-week-totals';
import {ShopeeSection, LazadaSection, SalesSection, CustomersSection, ConversationsSection} from './sections';

export type Channel = 'shopee' | 'lazada' | 'website' | 'offline';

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
export function ChannelOverview({row, initialChannels, weeks, series, shopeeSync, shopeeNote = null, bounds}: {brief: AnalystBrief; /** First day with data and today, for the Period menu's "Custom range…" calendar. */ bounds?: {min: string; max: string}; /** Shopee's daily report vs the published digest, when they differ: a muted note under Compare channels. */ shopeeNote?: string | null; row: DigestArchiveRow; /** The archived weeks for the Week menu, newest first. */ weeks: WeekOption[]; /** The selected week and the 4 before it, oldest first (src/sales-week.ts): one source for the tiles and the chart. */ series: WeekSlot[]; initialChannels: Channel[]; shopeeSync?: {status: ShopeeSyncStatus | null; at: string}}) {
  const sync = useShopeeSyncStatus(shopeeSync?.status ?? null, shopeeSync?.at ?? new Date(0).toISOString());
  // The card is about the data as a whole (every missing day), not the week on screen.
  const syncView = sync.status;
  const [selected, setSelected] = useState<Channel[]>(initialChannels.length ? initialChannels : ['shopee', 'lazada', 'website']);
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
      bounds={bounds}
    />
  );

  const single = selected.length === 1 ? selected[0] : null;

  // An empty week keeps the bar, so ‹ › and the Week menu still lead out of it.
  if (hasNoSalesData(row)) {
    return (
      <div className="w-full px-6 py-8 md:px-10 lg:px-12 max-md:px-4 max-md:py-6">
        {weekBar}
        <SalesPendingArea>
          <p className="text-muted-foreground">No data for this window — check the batch job.</p>
        </SalesPendingArea>
      </div>
    );
  }

  return (
    <div className="w-full px-6 py-8 md:px-10 lg:px-12 max-md:px-4 max-md:py-6">
      {/* sticky filter bar — ‹ Week › · one channel (SALES-WEEK-01 W1); it names the week, so the old heading and back arrow went */}
      {weekBar}

      <SalesPendingArea>
      {/* one-line Shopee sync strip: loaded through · steps · Sync now (SALES-WEEK-01 W2) */}
      {selected.includes('shopee') && syncView && cardVisible(syncView, sync.now) && <ShopeeSyncStrip status={syncView} now={sync.now} refresh={sync.refresh} />}

      {/* Net revenue · Orders · Avg order value: value, change vs the week before, 5 weekly bars (SALES-WEEK-01 W3) */}
      <SalesWeekTiles series={series} channels={selected} channelLabel={single ? CHANNEL_META[single].label : null} />

      {/* Compare channels, full width under the tiles: a vertical bar chart, other channels dimmed (SALES-WEEK-01 W4) */}
      <SalesWeekCompare series={series} selected={selected} notes={shopeeNote && selected.includes('shopee') ? [shopeeNote] : []} />

      {/* Sales per ₱1 of ads · Top products · Actions (SALES-WEEK-01 W5) */}
      <SalesWeekLower row={row} series={series} selected={selected} />

      {/* one channel: its own detail at the end */}
      {single && (
        <div className="mt-6">
          <ChannelDetail channel={single} row={row} />
        </div>
      )}
      </SalesPendingArea>
    </div>
  );
}
