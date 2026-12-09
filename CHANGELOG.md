# Changelog — Coop Dashboard

Notable changes to the Coop / BrandOS dashboard (`zoomy-observability-dashboard`).
The POS app has its own changelog in `../zoomy-pos/CHANGELOG.md`.

Conventions: work flows `feature → develop → staging` (never `main` without
sign-off); Conventional Commits; commits carry `Co-Authored-By: Claude` +
a `Claude-Session` trailer. Reads the shared Coop Supabase (Staging on the
`*-staging` deploy; PROD is the co-worker's project).

## Unreleased — Restock: By store first, a store's lines when you open it (Dec 9)

Owner 2026-12-09: on the first load of Restock, show only the summary and By store; clicking a store shows its
lines, with proper back navigation and a skeleton so it doesn't feel slow.

- **All stores** shows the header, the warning, the summary strip and By store. The 139-line table is gone from
  this view (it was every store's lines at once).
- **Opening a store** (the whole row, or its Review N chip) is a real step (`router.push`), so the browser's Back
  returns to By store. The store view has an "All stores" link above the summary (ReturnLink: it steps back when
  the list is the previous entry, so one press is one step). Coming back restores the list's scroll and marks the
  store you opened (`leaveList` / `useReturnTrip`, list key `restock-stores`; the run remounts per store).
- **Skeletons**: while a store (or All stores) loads, the view under the header shows its skeleton at once
  (`RestockViewSkeleton`), so the tabs and picker never move; the first-load skeleton now draws By store instead
  of a lines table. The store picker and run date stay filters (replace), now with the same skeleton.
- By store rows: hover fill, chevron that slides, press feedback; the chip keeps its hint.
## Unreleased — Product page redesign: the answer first (Dec 9)

Owner 2026-12-09 approved the "Product page redesign" plan (Top of the page, Chart, Phone, Motion and hover,
Dark mode) and approved Tables and All stores with edits: keep today's tables in their layout and place ("they
are already used to this"), stack each date under its label, turn the two table subtitles into an ⓘ, and show
why the order is that size on the button's hover. Goldline product page only; the POS product page keeps its chart.

- **The answer comes first** (Hick, Von Restorff). Four tiles become one card: "Order 8 for DS Sta Rosa 2", tinted
  in the status colour only when it needs the reader (amber Reorder, red Out), with when it was last counted and
  "ran out around Oct 21" in words. Three facts under it: On the shelf, Sold in <month> (opens its working),
  Now/Cover ("Likely out, since about Oct 21, estimated" once the run-out date has passed). All stores names the
  stores that need it ("Gaisano-Davao 2 is out, and DS Sta Rosa 2 needs 8") and the ones that left it off a count.
- **Open Restock to approve 8** (Fitts): a 48px button next to the number replaces the 12px "Restock view" link;
  "Brings the shelf to 10, about a month at the recent pace." shows on hover and focus, and under the button on a
  phone. With no order it is a quiet "Open in Restock".
- **One chart, one pieces axis** (Miller, Jakob, Proximity): bars for sold (dashed forecast), a line for on the shelf
  (dotted if nothing is ordered), the run-out marked on the line, the axis stopping at the next round number (12,
  not 20), legend in the header, "This year | vs last year" as a sliding toggle. Drawn at the card's width: fits a
  358px phone card with no sideways scroll. Hover, focus or tap a month: the column lights, other bars fade, one
  tooltip glides between months, and "How many sold" lights the same month (hovering its row lights the chart).
- **Title**: the product name leads ("Glamour Lashes 84469"); line, code and price sit small under it.
- **Tables stay as they were, in the same place**: dates under their label ("Oct A" / "Oct 15", "Oct 2026" / "so
  far"); "straight from the count sheets" and "Inventory counts vs Watsons sales…" move into an ⓘ; only the unusual
  months keep a pill (Watsons: none recorded, Delivery may not be counted yet); "From counts" and "Watsons not in
  yet" live in the number's hover and the cell.
- **By store** (Table fix 3 and 4): Status and Order become one To do chip (Ship now red, Order 8 amber, opening
  Restock for that store); covered stores stay quiet; the whole row opens the store with hover, arrow and press.
- Removed: the amber "Runs out" line and the "Sold from" line under the chart (both now on the chart and in its
  tooltip); green on Suggested order. Skeleton redrawn to the new layout. A new store's figures fade in (180ms).
- Tests: `src/goldline-product-verdict.test.ts` (every status's wording, all-stores naming, the axis scale).
- All stores: the card's button is a quiet "Open in Restock" with no number (owner pick): the 8 was one store's order, and each store's Ship now / Order N chip is on its row.
- Review pass: "today" is the Manila date (`manilaDate`), not UTC, so "likely out" and "7 weeks ago" are right before 8 am; the two table ⓘ use the themed InfoPop card, not the cream InfoTip bubble; the year toggle's pill slides on transform only. Skeleton checked against the page by size (answer card 19.5rem, chart card 26rem).

## Unreleased — Product page: Inventory says vs Watsons says, with the math (Dec 9)

Owner 2026-12-09, from the Flags/Reconcile evaluation: 19 pairs showed 0 sold on Reconcile but 1 to 11 on the
product page. Audit: not SKU linking (all linked correctly). Reconcile showed Watsons faithfully (no Sep row = 0);
the product page filled months with no Watsons row from count arithmetic (last on hand + delivered − this on hand)
but labelled the whole card "sales report". Owner kept the computation and asked that the source be shown:

- **How many sold** is now three columns: Month · **Inventory says** · **Watsons says**. Hover or tap a number:
  the counts number opens its worked sum per stretch ("Sep 15 count 48 · delivered nothing · Sep 30 count 37 ·
  48 + 0 − 37 = 11 pieces gone"); the Watsons number says what that month's file holds ("The file is in. It has no
  sale of … (SKU …) at …"). An amber dot marks **any** difference (owner pick).
- **Pills per month:** From counts · Watsons · Watsons: none recorded · Watsons not in yet · Not linked ·
  **Delivery may not be counted yet** (a stretch counted pieces gone right after a delivery, then the next count rose
  with nothing delivered: Malibu at 473, Sep 5 "sold", back to 10 on Oct 15).
- A missing Watsons row reads **0 only when that month's whole file is in** (forecast_months), else "not in yet";
  a product with no SKU says "not linked", never 0. Watsons units are whole-month rows only, the same rule as
  Reconcile, so the two pages now match.
- **Chart and Sold last month keep the mix** (Watsons where it has a row, counts otherwise; owner pick) but are
  labelled per month: bar tooltips name the source, the tile says "Sep 2026 · from counts", and **Sold from** reads
  "Watsons · Aug · counts · Sep".
- **All stores:** the counts hover lists the 5 stores with the biggest gap, each with its sum, then "and N more".
- **Reconcile:** hovering "0 sold" on a counted product reads that store's counts (server action, read-only,
  store-scope fenced) and shows "Inventory says 11 pieces left the shelf" with the same math.
- **Chart ⓘ** is now a themed legend card (one line per mark, swatches drawn like the chart) instead of a cream
  paragraph bubble. Only this ⓘ; the shared InfoTip is unchanged (owner pick). InfoPop gained a `delay` prop.

Code: `countCycles` / `monthCycleMath` / `deliveryLagAfter` in `src/goldline-product.ts` (countedSoldByMonth now
adds up the cycles, unchanged result), `SoldRow` rows from `buildProductPage(…, loaded)`, `getCountMath` +
`loadedSalesMonths` in `src/goldline-product-data.ts`, `components/analyst/sold-math.tsx`,
`app/stock/(reconcile)/audit/count-math-action.ts`. Tests: the real cases (Chill Pill 854, BB Cream 2166,
Malibu 473) as fixtures. No SQL.

## Unreleased — P&L Marketplace GMV on Gross; Shopee/Lazada split in the Marketplace breakdown (Dec 9)

**Decision (owner 2026-12-09): the P&L is on Gross.** The Health Report's Marketplace GMV summed each channel's `revenue`; the backend's
digests from Dec 14 keep Lazada `revenue` = Net (price − Zoomy's seller voucher), so Marketplace GMV would have quietly dropped to Net.
`marketplaceCells` now sums each channel's `gross ?? revenue` (the rollup's gross = Σ day.gross ?? day.revenue), so past months, whose
gross equals their revenue, do not move. Partial / gap rules are unchanged.

Owner ask: "pwede din ba sa breakdown na ito mapakita ung lazada and shopee na initial values lang?" The Marketplace CM panel (a
Marketplace month box or a See all months row) now shows two muted, indented rows under GMV, **Shopee** and **Lazada** (₱'000, % of
GMV): the GMV split only, not the cost lines. **The split shows only when Shopee + Lazada equals the GMV on screen within ₱1**: a closed
month's frozen snapshot or an owner override can differ from the live split, and then no split is better than one that doesn't add up.
Same month buckets as the GMV (`marketplaceSplit`, no extra read), returned beside the GMV by `getGmvActualsSynced` / `getPlanReport`
as `mpSplit` and passed page → `HealthReportView` → `ChannelCmPanel` like `webNet`. Code: `src/plan-gmv.ts`, `src/plan-data.ts`,
`src/plan-cm3.ts` (`splitThatAddsUp`), `components/analyst/channel-cm-panel.tsx`, `components/analyst/health-report-view.tsx`,
`app/health-report/page.tsx`; tests in `test/plan-gmv.test.ts`, `test/channel-cm-panel-render.test.tsx`.

## Unreleased — Lazada bar shows how its revenue is worked out (Dec 9)

Owner 2026-12-09, pointing at the Lazada bar in Compare channels: "dito dapat may tooltip". An ⓘ beside Lazada's value (Revenue, both
the date-range and weekly views, Gross or Net) now opens the working: Gross (order price before vouchers) − Zoomy's vouchers & LazCoins =
Net (Lazada Seller Center's Revenue), the row on screen in bold. Same pattern as Offline's event-cost breakdown (`OfflineNetTip`). Older
weekly digests with no voucher split say Gross and Net are the same. Code: `components/analyst/lazada-revenue-breakdown.tsx`.

## Unreleased — Weekly view: Lazada Gross from the digest's per-day gross (Dec 9)

Companion to the backend release of coop-pipeline #54/#55 (owner "go backend", 2026-12-09): weekly digests built from now on keep Lazada
revenue as **Net** (price − Zoomy's own vouchers and LazCoins, Seller Center's Revenue) and add a per-day `gross` (price before vouchers).
Without this, the WEEKLY view's Lazada "Gross" would have shown the Net figure, because it took the digest's revenue as gross. Now
`channelMetrics` sums `digest.daily.lazada[].gross` (`dailyGross`, falling back to revenue for older digests, whose revenue is already
price), and `NET_HINT_WEEK` says Lazada Net is after Zoomy's vouchers for weeks built from Dec 2026. Code: `src/custom-range.ts`
(`dailyGross`, tested), `components/analyst/channel-compare.tsx`, `components/analyst/revenue-basis-switch.tsx`.

## Unreleased — Lazada Gross vs Net; compare uses live for both spans (Dec 9)

After Lazada went live (entry below), its Gross and Net were the same number (Σ price − voucher_seller). **Owner decision (2026-12-09,
option A): Lazada Gross = Σ `price` (item price before any voucher, the old formula); Net = Σ (`price` − `voucher_seller`)**, i.e. after
Zoomy-funded vouchers including LazCoins, equal to Lazada Seller Center's "Revenue". Platform vouchers are NOT taken off. Evidence from
the Lazada finance API (Nov 2026, read-only): Lazada credits the full item price (Item Price Credit ₱41,949) and does not charge platform
vouchers back; Zoomy's own vouchers are charged (LazCoins Discount ₱1,469 + Promotional Charges Vouchers ₱1,400). Nov 1-30 2026:
Gross ₱41,902.77, Net ₱39,187.78. Payout after all fees (≈ ₱18,698) is a separate Health Report / P&L item, parked.
- Live day rows carry an optional `gross` (`DaySales`, the `DigestDocument.daily` mirror; additive). The rollup sums `day.gross ?? day.revenue`
  over covered days (digest days have no gross, and their revenue is already Σ price), so By channel and every Over time bar get their own
  days' gross. Orders, units and AOV stay on Net. The live cache key moved to `lazada-live-orders-v2` so no v1 entry without gross is read.
- Compare fix: the live fetch now covers the span before as well (`readWindow` in `src/sales-range.ts`: the dates shown plus `previousSpan`),
  so "Compare with the span before" no longer compares live Lazada with the older digest basis. Still one fetch; All time has no span before,
  so it fetches nothing extra.
- Net ⓘ (owner: "lagyan mo ng tooltip ung net"): Compare channels' ⓘ shows `NET_HINT` on Revenue · Net, per channel in plain words
  (Offline after discounts minus event costs; Website what customers paid; Lazada after Zoomy's own vouchers and LazCoins; Shopee has no
  voucher split, so Net equals Gross). The weekly view says Shopee and Lazada Net equal Gross there (the digest has no voucher split).

## Unreleased — Lazada live on the Sales range view, matching Seller Center (Dec 9)

Two gaps: Lazada only arrived with the weekly digest (the open week, Dec 7-13, was empty), and Coop's Lazada revenue was Σ `order.price`
including Zoomy's own seller vouchers (Nov 2026: Coop ₱41,903 vs Seller Center ₱39,343). **Decision: read Lazada on demand, not a stored
table.** The dashboard server now calls Lazada `/orders/get` for the dates shown (up to today), with `LAZADA_APP_KEY` / `LAZADA_APP_SECRET`
(server-only) and the access token READ from `marketplace_tokens` (the backend keeps rotating it; the dashboard never refreshes or writes
it). No new table, no worker change: the result is one synthetic per-day run created now, so the existing rollup lets it win over the
digests day by day. **Formula = Seller Center's "Revenue":** per PH day of `created_at`, over orders not canceled/returned/failed,
revenue = Σ (`price` − `voucher_seller`), orders = count, units = Σ `items_count` (fixture of the Nov audit: ₱39,187.78; the ₱155 left vs
Seller Center is one canceled order Lazada still counts, accepted). On the range view Lazada's Gross and Net both show this figure (the
rollup's marketplace gross = revenue). Only numeric/status/date fields are read; buyer fields are dropped at the fetch. Cached 10 min per
date range; env unset, token missing/expired, 429 or any API error falls back to the stored digests (a failure is not cached). Not in
scope: the weekly picker's digest cards, Ask Coop's Lazada numbers. Plan: `knowledge/tasks/2026-12-09-lazada-live-sales-plan.md`.
Code: `src/lazada-live.ts` (pure, `test/lazada-live.test.ts`), `src/lazada-live-data.ts`, `src/sales-range-load.ts`.
## Unreleased — Stock tables: Restock, PO form, Inventory (Dec 9)

Owner asked for a table-fixes audit of the Nichido stock pages (Inventory, Restock, Orders) with today's screen beside
a mockup of each fix ("Nichido stock tables audit" artifact, Dec 9). Six of seven tables approved; Orders · Dates and
stores was not and is unchanged. The owner's notes on the mockups are built in: the lead figure in a cell is semibold
with its parts quieter under it, codes under a name are a step quieter, and the PO keeps its printed header. The three
open calls went the recommended way (checkbox on hover, Inventory grouped by job, By store above the lines).
Display only: nothing changes in what is saved or how the run is computed.

- **Restock · Run lines.** Two visible controls a line (Approve and ⋯): the checkbox shows on hover or focus (always
  on touch, and on every line once one is ticked) and Approve selected appears only with a selection. The name opens
  Coop's working (chevron dropped); the repeated product line goes quiet, the shade keeps the ink, the code drops to
  its own line. Last year leads with its total ("19", "6 · 2 · 11" under it); On hand says "+5 on the way" instead of
  an unlabelled "+ 5". A lone "·" for no value is now "—". On a phone each line is a card with Send next to its button
  (the table was 871px in a 358px box with Send and Approve off screen).
- **Restock · By store** moved above the lines (it answers "which store first?" but sat under 20 lines and a pager).
  Lines to send carries "43 to decide" or "all decided" under it (To decide repeated it on 4 of 5 stores); a blue
  Review N opens that store's run, a green Decided marks a done store; most to decide first; Check data first in plain
  ink (it was amber on every row).
- **Restock · Inputs.** Sentence case headers and the same store names as Run (they were capitals); Ready reads
  "180 of 267" with a bar (Lines column folded in); opens sorted by Check data first, most first; out-of-scope stores
  in their own group at the end.
- **Inventory · Products.** The To do sort now groups by job (Ship now with an amount to send, the same 34 as its
  tile; then out of stock with no amount worked out yet, whose To do also reads Ship now; then Ship by a date; then
  nothing to ship; status as before within each), each under one header with its count and reason; the row Ship now chips go quiet (page 1
  was 20 filled red buttons under 20 red lines). On hand reads "back 80 · shelf —" (the split was unlabelled and
  explained only in the footnote); Sold leads with the 3-month figure and its bars, the two months under it. The
  store count says what it counts ("1 of 2 stores need stock", which includes stores to reorder). Phone cards keep
  three numbers: On hand, Sold over 3 months, Warehouse.
- **Inventory · On the way** is one row per shipment (a store and its send date) that opens to its lines: on staging
  82 rows became 3. A shipment that arrived over half a month ago with no count since says so in amber ("Arrived 34
  days ago, no count since"); a normal wait is a quiet line. Paged at 20 shipments; Cancel stays on lines not yet
  arrived.
- **Orders · PO form.** The printed header is unchanged. A strip under it holds one **Received on** date for the order
  (Coop's calendar, not 12 browser date boxes) and **Mark all N arrived** (fills each Received with what was ordered;
  nothing saves until Save received). A line that came another day sets its own date from ⋯. The Line column shows
  only when a line was edited or rejected (it said "Approved" on all 12) and Remarks only when there is one. On a
  phone each line is a card with Ordered beside Received. Each line still saves its own date, as before.
- **Shared:** `Figure` and `CODE` in `table-parts.tsx`; `DateField` takes a `min` date.
- **Drawer:** the floating Ask coop button no longer covers Settings at the bottom of the rail (the rail keeps the
  button's room clear).

## Unreleased — Shopee gross too, and Gross is the default (Dec 7)

Owner 2026-12-07: "bakit naging net ung data ng shopee, gross ung naeexport natin" and "gawin mo din default ang gross". Shopee's stored
revenue is the Product Overview export's "Sales (Confirmed Order)", Shopee's own sales total before its fees, so like Lazada it is its own
gross; no channel reads "—" in Gross for a lack of source any more. The Gross | Net switch now opens on **Gross** (weekly view and range
view). Net is unchanged and one click away; Offline's net-after-event-costs note still shows only on Net. Open point: whether Shopee's
"Sales" is before or after vouchers is not stated in the export.

## Unreleased — Lazada shows its Gross on Compare channels (Dec 7)

Owner 2026-12-07: "it's coming from the Lazada API, I don't see why we can't get Lazada gross". Right: every Lazada figure Coop stores
(digest `netRevenue`, the per-day series, `marketplace_daily_sales`) is Σ Lazada `order.price` of live orders, which is the item price
**before vouchers** (C1 finding, `knowledge/tasks/2026-12-04-bhr-12-gross-net-margin.md`). Owner option A (2026-12-04): Lazada gross = that
figure. So Gross now shows it (weekly view, By channel and Over time on the range view); only Shopee reads "—". Lazada's Net still shows the
same figure until the true net (after seller vouchers) lands with the backend's per-day stamping (backend PR #42). No SQL, no new read.

## Unreleased — Website shows its Gross on the weekly Sales view (Dec 7)

Owner 2026-12-07: Sales → Compare channels → Revenue → Gross showed "—" for Website on a week ("not in the weekly digest; pick dates to see it").
The stamped digest has no gross, so the week view now reads the week's CRM orders (the same source and rule as the date-range view:
`websiteRangeMetrics`, Σ line price × quantity before discounts) and passes it in as `websiteGross`. Fail-soft: a CRM read error keeps "—"
with "could not read the week's website orders". Net, totals and the other channels are unchanged.

## Unreleased — "Drivers" is now "Transport" (BHR-15 follow-up, Dec 7)

Owner 2026-12-07: Syl's "drivers" means getting stock and the booth to events, so the 4th Event costs line reads **Transport** (driver fees, gas, toll) on the worksheet, the breakdown modal, the Events card tip, the Sales Offline breakdown and Ask Coop. Label only: the saved line keeps its id `event_drivers`, so no SQL and no data change.

## Unreleased — Event costs broken into 4 lines, Offline net after event costs (BHR-15)

Syl 2026-12-04 (ask 5 of `knowledge/tasks/2026-12-04-syl-5-asks-plan.md`): "Offline net after rent, Ditas, drivers, samples" ("Makita natin yung
net"), said on the Sales Gross / Net screen. Story `knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-15-event-costs-breakdown-offline-net.md`,
plan `knowledge/tasks/2026-12-07-bhr-15-plan.md`, approved mockup (owner "ok").

- **Decision: Event costs stays a stored, typed line; the SQL rolls the 4 new lines up into it.** New typed lines `event_rent` (booth / venue
  rent), `event_manpower` (Ditas & manpower), `event_drivers`, `event_samples` (₱). `plan_set_actual` (supabase/plan_report.sql), after a save
  of one of them, in the same transaction: all 4 stored = `event_costs` is their sum; some = `event_costs` is cleared (waiting); none =
  `event_costs` is left as typed. Both roll-up writes are logged (reason "Sum of the 4 event cost lines" / "Waiting for all 4 event cost lines").
  Why not a computed total (withTotals): it overwrites a stored parent, so every month typed as one total before would have gone blank. This way
  CM2 / CM3 / EBITDA / cash, Close month (still the 21 lines), the channel cards and `get_plan_pnl` read `event_costs` unchanged, and a month
  nobody splits changes nowhere. A month with any of the 4 lines refuses `event_costs` typed directly (`event_costs_split`).
  `rollUpEventCosts` / `setLine` (src/plan-compute.ts) are the same rule for the page, so the grid and the breakdown modal move at once.
- **Worksheet:** the 4 lines sit under row 61 as sheet rows 61.1 to 61.4 (`actualOnly`: no target, never a workbook row number; the loader and
  every target path skip them via `holdsTarget`). Row 61's ACTUAL is worked out ("= 4 lines below"); a month typed as one total shows
  "one total · Split" (the cell opens the breakdown modal on the 4 lines; typing one is the Split), a part-typed month shows "waiting". The
  breakdown modal on Event costs lists the 4 lines, each editable, and says why the total waits; its Result can't be typed until all 4 are in
  (one line alone never lands a total). Undo of a split puts the one total back. History offers no Revert on an Event costs entry while its
  month has any of the 4 lines ("Follows its 4 lines: change those.") and keeps it when there are none (the way back to a one-number total).
  A line value Coop works out for a typed result is saved in whole centavos.
  Fill in walks the 4 lines in Event costs' place. Row 61's target (# events × cost per event) is unchanged.
- **Health Report Events card:** net = Events GMV − Event costs, labelled "net after event costs" ("net waiting, fill Event costs" when the
  month has none); margin = (net − Events COGS) ÷ net; its tip lists the 4 lines (src/plan-channel-margin.ts). CM numbers unchanged.
- **Sales → Compare channels → Net → Offline** (weekly view, and By channel and every Over time bar on the range view, each bar its own days,
  so one card never shows two Offline nets): POS net − the event costs of the dates shown
  (src/offline-event-costs.ts): a whole month takes its Event costs (its 4 lines when it is the only month), part of a month takes its share
  by Manila days, a month with no Event costs yet is named in a note ("… event costs are not in yet, so this net is high for those days"),
  days before the plan are not taken out; 3 or more such months read as one span ("Aug 1 – Nov 30 … (4 months)"). An Over time bar with a
  month not in yet is partial and says why. An ⓘ beside the Offline value lists the breakdown and says the totals at the top use POS net.
  Gross, totals, orders and AOV unchanged. Read by
  `getEventCostRows` (src/plan-data.ts, cached under PLAN_TAG; a line save now expires PLAN_TAG); mock mode or a failed read = POS net, no note.
- **SQL to apply by hand:** only `plan_set_actual` changes (create or replace, same signature): `knowledge/tasks/2026-12-07-staging-bhr15.sql`,
  then `2026-12-07-prod-bhr15.sql` with the co-worker's OK. Data catalog updated (tables.md `plan_actuals`, pages.md `/` and `/health-report`).

## Unreleased — Every event has its own stock (Dec 6)

Two booths can sell on the same day, but stock sat in one shared Event pool, so both booths sold from one count
and nobody could tell what was on each table. The database side (`zoomy-pos/supabase/per_event_stock_2026-12-06.sql`)
gives every event its own pool (location `event-<event_id>`); this is the Coop side. Plan: "Per-Event Stock Plan"
artifact (Nov 12), decisions D1 to D15 confirmed with the owner Dec 5 to 6. Built and checked locally against the
**Pro Staging** project (`aufeohbqrxpvylfdvsps`); the shared staging site still reads the old Staging until the Pro
cutover.

- **Inventory: Event is the total, each event one click away** (D1, D6, D7). The header reads "731 in Office ·
  144 at Events · 82 Ayala · 53 SM Aura · 9 Event X" (an ended event still holding stock in amber, a short one in
  red). The Location filter lists In Office, In Event · all events, then each event with a state dot and one line
  (Running · Dec 6 to Dec 7, Starts Dec 10, Ended Nov 7). Picking one event renames the Event column to it and
  shows its own pool; Status, Lasts and Suggested stay on the all-events total so the forecast doesn't jump.
- **A count can be short** (D10, D14). When a booth sells more than it was sent, its count goes negative and reads
  "short 3" in red; Edit stock on that event clears it to the typed count.
- **One place picker for every stock tool** (D8). Move stock goes any to any (Office to an event, back, or one
  event straight to another), with each side's count for the picked product. Add stock, Edit stock and Log a free
  taste pick the place the same way. Every action now sends its place explicitly: the database treats a missing
  place as Office, so the old "Event" default would have edited Office.
- **Event page: Stock at this event** (D2, D9). Sent here, Sold or sampled, Moved away and Left, plus what's left
  by product. Once the event has ended (closed or past its end date) with units left, an amber prompt offers
  Return N to Office or Move there (a running or upcoming event), in one move, logged. Nothing moves on its own.
  The Events list marks such an event with "9 left".
- **Ask Coop keeps meaning all events.** Its stock reader folds every event pool back into one Event figure, and
  the explore catalog explains the new location codes to the model.
- **`coop-env` knows the Pro projects** (`aufeohbqrxpvylfdvsps` = Staging, `sdwspafqbalwzwiutrow` = Production),
  so a deploy on the Pro database labels and guards itself correctly instead of failing closed to Production.

## Unreleased — Ask Coop answers P&L questions with the Health Report's numbers (BHR-14)

Syl 2026-12-04 (ask 4 of `knowledge/tasks/2026-12-04-syl-5-asks-plan.md`): ask Ask Coop "what was Marketplace CM3 in November?" or "how far
off target was net income in October?" and get the /health-report numbers without opening the worksheet. Story
`knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-14-ask-coop-pnl.md`, plan
`knowledge/tasks/2026-12-07-bhr-14-implementation-plan.md`.

- **Decision: the chat reuses the page's own loaders and compute, through a seam.** New `getPlanReport` (`src/plan-data.ts`) is the one read
  of what the page shows (synced GMV, typed lines, closes, closed months judged against their own plan version); `app/health-report/page.tsx`
  now calls it, and so does the new chat seam `app/api/chat/plan-seam.ts` (lazy-imported by the route, like `leads-seam.ts`; service-role reads,
  no new database role, no SQL). `src/plan-pnl.ts` `planPnl` runs the page's steps (resolveActuals → sheetActuals → sheetStatus per row, cmMonths
  per channel), so with no data change every figure Ask Coop quotes equals the page (pinned by `test/chat-plan-pnl.test.ts`).
- **Tool `get_plan_pnl`** (`src/chat/plan-pnl-tool.ts`, sent whenever live): optional `months` (YYYY-MM, up to 12; default every month up to the
  current one) and `lines` (narrow to named lines, e.g. "Marketplace CM3", so render_chart gets one line by month). Per month: closed flag,
  phase, and every worksheet row with a value plus each channel's CM1 / CM2 / CM3 in ₱ and % of GMV, actual and target. ₱ whole pesos, % one
  decimal; status met / missed / waiting / partial / in progress / not judged. A waiting cell is null with what it waits for, never 0. An
  unreadable plan is a plain error the model repeats. The result is stored with an id for render_table / render_chart / render_kpi.
- **Grammar cap:** the tool is not strict and validates its own input (unknown keys, bad months and unknown line names are refused with the
  allowed values); strict schema bytes unchanged at 8,099 with everything on (`knowledge/lessons/strict-tool-grammar-cap.md`). Tool total with
  everything on is now 25 (our own ceiling, raised from 24).
- **Prompt:** the per-turn preamble of every live request names get_plan_pnl for P&L, plan, target, CM, EBITDA and cash questions; the cached
  prompt is at its token budget, so the detail (net income = EBITDA, statuses, waiting never 0) is in the tool description. No prompt text denies
  P&L data; digest-only mode (no tools) never mentions it (`knowledge/lessons/prompt-must-not-contradict-the-tools.md`).
- **Review 1 fixes:** the lines that said Website ad spend / Website figures / Meta ads are unavailable now say what is still true (live Meta
  campaign data is not connected) and name the exception (monthly P&L lines: get_plan_pnl), from one shared constant, in place, so the cached
  prompt stays within its budget. render_table never adds P&L lines into a "Total" (actual and target are derived); a result with several lines
  is not chartable (one line by month still is); a demo or empty plan is one short message; stored rows keep their `why`.

## Unreleased — CM1, CM2 and CM3 per channel on the cards, click a month for its breakdown (BHR-13)

Syl 2026-12-04: "CM3 ng website, CM3 ng marketplace, CM3 ng events", to see which channel makes cash negative, and "gawin mong CM1, CM2,
CM3" for the all-months table. Story `knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-13-channel-cm-breakdown.md`,
plan `knowledge/tasks/2026-12-04-bhr-13-implementation-plan.md`.

- **Decision: the per-channel CM numbers live on the channel cards, not in the worksheet.** The BHR-10 Slice C "By channel" toggle,
  the CM3 · Marketplace / Events / Website rows, their caption and their ⓘ text are removed from the All months worksheet (it matches
  the workbook's own rows again); the toggle's remembered state (`coop.health-report.cm3-by-channel`) is no longer read or written.
- **Cards:** each past-month box on the Events / Website / Marketplace cards keeps its lines and adds "CM3 ₱x · y% · target ₱z"
  (red below zero; "partial" / "waiting" like the margin line, never ₱0). The whole box is a button that opens the month's CM panel.
- **Panel (read-only, viewers too):** "<Channel> · <Mon ’YY>": GMV − product cost = CM1 − delivery (Events: events cost; Marketplace and
  Website: their share of platform fees + fulfilment by GMV) = CM2 − own ad spend − share of Content & Socials + Other (by GMV) = CM3,
  in ₱'000 and % of GMV, plus the CM3 target. A missing line says "waiting, fill …". "Open in the P&L ›" closes it and scrolls to the
  worksheet's CM3 actual for that month (lit up and focused). Same overlay as the BHR-11 modal (`DialogShell`, shared): bottom sheet
  under 600px, focus trapped, Esc returns focus.
- **See all months:** Month · GMV (target under it) · CM1 · CM2 · CM3 (CM3 target under it), each CM as ₱ and %. Net revenue and Product
  cost left the table (owner OK 2026-12-04: net stays on the card, product cost is inside CM1). Five columns fit a 390px phone. Every row
  (the current month "so far" too) opens the same panel.
- **One computation:** `src/plan-cm3.ts` `cmWaterfall` over the worksheet's own lines (`sheetActuals`) feeds cards, table and panel;
  per-channel CM1, CM2 and CM3 add up to the worksheet's rows 56, 62 and 72 (any residual goes to Events, as before). `cm3ByChannel`
  now reads from it. No number already on the page changed.
- **Review fixes (same day):** a sub-centavo residual is float noise, not a residual, so a month with no events shows exactly 0
  (never "−₱0k" in red); fees with no Marketplace or Website GMV to split them by show on Events as "events cost (+ unsplit fees)".
  The Website panel labels GMV "Shopify gross, before discounts" and says CM lines start from GMV like the P&L while the card's net
  and margin start from net revenue; the card's CM3 % reads "of GMV". The shared dialog takes focus when it opens (BHR-11's own field
  focus is kept).

## Unreleased — every P&L field editable through its breakdown (BHR-11)

Owner and Syl 2026-12-04: "whatever the user edits, the workbook still works" / every number in the P&L should be editable.
Story `knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-11-every-pnl-field-editable.md`, spec
`knowledge/tasks/2026-12-04-bhr-11-every-target-editable.md`, plan `knowledge/tasks/2026-12-04-bhr-11-implementation-plan.md`.

- **Decision: replaces BHR-10's "computed = not editable".** On `/health-report` every number (target, actual, setting,
  computed or typed) opens one breakdown modal. Formulas are never broken: a save writes INPUTS only (the driver or typed line
  that has to change), and the server works every formula target out again with the workbook's formulas
  (`src/plan-save.ts` → `recomputeTargets`), never trusting a number from the browser. The old "Computed · can't be typed over"
  popover, the BHR-10 override/target warning popovers and the inline target input are gone.
- **What each cell does:**
  - Input target / setting: the line itself is the input ("An input: every line built from it is worked out again"), with the
    lines that change shown live.
  - Single-driver target (e.g. Marketplace GMV): type a result, the modal says "Coop changes growth …: a → b".
  - Multi-driver target (e.g. CM1): type a result, pick which line should change (radio list, first working one preselected,
    "Not possible: …" reasons, "closest" for inexact results, "show in grid" per option).
  - Computed actual (CM1 actual etc.): type a result, pick which typed input line changes (actual lines only, never plan drivers).
  - Cash actual: shows its parts (opening cash, EBITDA, stock purchases, bridge funding, liability settlement, one-time freight)
    and the typed ones can be edited.
  - Synced GMV actual: typing over it stops Refresh changing it; emptying it goes back to the synced value.
  - Viewers and closed months see the same modal read-only ("Month closed"). A cell never changes size (the modal is an
    overlay; bottom sheet under 600px). INPUTS is open by default.
- **Save = "Save as new plan version"** (targets: ONE `editTargetsAction` with the inputs, a setting writes every open month;
  actuals: `savePlanLineAction` per part). A typed result is stored as `meta` on the version / log row so History can say what
  you typed and what Coop changed. Undo toast after a save; History lists each version once with "Coop changed …" and Revert
  puts every input of that entry back as a new version.
  A save that moves nothing (the same values, or a setting when every month is closed) writes no version and says "Nothing
  changed" (no Undo). While a save is in flight the modal cannot be closed (Cancel and ✕ disabled, Escape and the scrim ignored,
  "Saving…" shown), so a failure is always shown in the modal; a late answer closes only the modal that started the save.
- **Closed months:** never written. The recompute chains through the closed months' own values; a setting edit writes every open
  month of the new version.
- **Rulings:** target edits are allowed in past open months too (BHR-10 only allowed current + future; one-line rule change if the
  owner wants past targets frozen); a plan-setting edit writes every open month.
- **Rebased on BHR-12 / SALES-GN-01:** the channel cards' net and margin and the See all months table are read-only figures
  beside the actuals, not P&L grid cells, so they do not open the breakdown modal; both share the page's one toast.
- **Known limits:** the solver's worst option takes about 0.65 s on the real workbook; the 10k restock plug means some results come
  back as "closest" rather than exact; `PLUG_MONTHS` / `STEPPED_FROM` are tied to the vSept26 workbook layout, with no runtime
  guard; Save label is "Save as new plan version"; no reason field any more (an
  automatic reason is logged; typed results go in `meta`); CM3-by-channel cells open CM3's breakdown; the red-cell "See why"
  drilldown was removed.
- **BHR-11 follow-up (2026-12-04): a target edit changes that month's own drivers first.** Owner on staging: CM1 target
  Jan'27 offered "Marketplace COGS %, Aug'26" first, which moved every month Aug'26 on. Now the stepped drivers (ROAS, paid share,
  COGS %, fulfilment %: `STEPPED_FROM`) can be typed in any open month, like typing over the cell in the workbook: that month takes
  the value, later months keep stepping from it, earlier months never move (a saved version reloads exactly as saved). The options
  list the cell's own month first (e.g. "Marketplace COGS %, Jan'27"), other months after, and the preselected one is a
  same-month part. Month m−1's forward coverage (row 84) still moves: it reads next month's COGS, as the workbook's does.
  A typed month stays typed, as in Excel: each version keeps its typed-over months in `plan_versions.meta.pins` (worked out by
  the server from the edits, carried to every later version), so typing an earlier month later never moves it; a Revert or Undo
  that puts it back on its step drops the pin. Versions without pins (imports, earlier saves) behave as before. History names a
  stepped edit by its typed month; Revert writes every month of it back. BHR-10 versions that changed a stepped driver's later
  month are revertible again (those months are inputs now). No SQL change (`p_meta` is stored as given).
- **SQL re-apply needed (staging, then PROD, BEFORE deploying this code):** `supabase/plan_report.sql` as ONE script, wrapped in
  `begin; … commit;` so it applies all or nothing (no moment where a function is dropped or a new one is executable by PUBLIC). It adds
  `meta jsonb` to `plan_versions` and `plan_actuals_log`, drops and recreates `plan_edit_targets` and `plan_set_actual` with
  `p_meta default null` (the deployed pre-BHR-11 app keeps working against it), and the view `plan_target_changes` gains `meta`.
  Without it History reads fail (History hidden) and formula-target writes are refused.

### Health Report: Lazada's part of Marketplace net is before vouchers (BHR-12 follow-up, 2026-12-04)
- A read-only check of 25 real Lazada orders showed Lazada's `order.price` (what Coop counts) equals the item prices before seller and platform vouchers (₱9,420 vs ₱7,203 paid). The Marketplace net tip and the data catalog now say so instead of "already net". Numbers unchanged. Owner picked option A (2026-12-04): a later slice makes Lazada net = before vouchers minus seller vouchers.

## Unreleased — Sales › Compare channels: Gross | Net switch on Revenue (SALES-GN-01, BHR-12 Slice B)

Owner 2026-12-04 approved the mockup. Story
`knowledge/product_docs/domain-features/sales-performance-feature-brief/stories/SALES-GN-01-gross-net-switch.md`, plan
`knowledge/tasks/2026-12-04-bhr-12-gross-net-margin.md`.

- **What:** the 6 metric pills stay. With Revenue picked, a Gross | Net switch (44px tap height) shows under the pills, in the
  range view (By channel and Over time) and in a picked week. **Net is the default and is today's number exactly.** In Gross,
  Offline = Σ POS `subtotal` (non-voided) and Website = Σ line price × quantity; Shopee and Lazada keep their column but read "—",
  with a muted note "Shopee and Lazada gross: not connected yet." The KPI totals and the span comparison stay net.
- **Decisions:**
  - **Gross is an optional field on the existing types** (`ChannelPeriod.gross`, `RangeMetrics.gross`, `offlineCompareMetrics().gross`),
    computed next to revenue, never in place of it: `revenueFor(c, 'net')` returns `revenue` untouched (negative equality tests in
    `test/period-rollup.test.ts` and `test/sales-range.test.ts`). No digest/`DigestDocument` change.
  - **Website gross is unknown, not smaller, when an order has no readable line items:** that bucket's gross is null ("—", and a
    partial bar in Over time with the reason), never a silent 0. Website gross excludes shipping and tax while net (`totalPrice`)
    includes them, so Website gross can sit below net; the ⓘ tip says what each basis is.
  - **Week view:** the stamped digest comparison has no gross and the page reads no CRM orders for a week, so only Offline shows a
    gross there; Website says "not in the weekly digest; pick dates to see it" (no extra read added).
  - Switch state lives in the component like the metric pill (no URL param), and survives switching pills.
- **Where:** `src/pos-sales-compute.ts` (`computeGross`), `src/custom-range.ts`, `src/period-rollup.ts` (`gross`, `revenueFor`,
  `grossGapNotes`), `components/analyst/revenue-basis-switch.tsx`, `sales-range-view.tsx`, `channel-compare.tsx`,
  `segmented-control.tsx` (`touch` size). Data catalog `/` row updated.

## Unreleased — Health Report: net revenue and gross margin per channel, See all months (BHR-12, Slice A)

Owner 2026-12-04 approved the mockup ("ok lets start na build na yan"). Story
`knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-12-channel-net-and-margin.md`, plan
`knowledge/tasks/2026-12-04-bhr-12-gross-net-margin.md`.

- **What:** under Total GMV › Show channels, each channel card's past-month box keeps GMV, target and ±% and adds that month's
  **net** revenue and **gross margin** (plain labelled text, no tint). A "See all months" button (44px) on each card opens one table
  under the cards: Month · GMV (gross) · Target · Net revenue · Product cost · Gross margin, newest first, current month "so far",
  partial months marked. Missing net or product cost reads "waiting", never 0; a channel with no figures at all shows Retry.
- **Decisions:**
  - **Product cost = the P&L's typed COGS line per channel** (`marketplace_cogs`, `website_cogs`, `events_cogs`), no new table: a
    per-product cost would only matter to split Shopee from Lazada, which no screen shows yet.
  - **Net:** Events and Marketplace GMV are already net (POS totals after discounts, voids out; Shopee confirmed + Lazada net of
    cancelled/returned), so net = their effective GMV cell, overrides and closed snapshots included. Website GMV is Shopify gross,
    so its net is Σ order `totalPrice` (after discounts, **including shipping and tax, refunds not subtracted**), taken from the same
    CRM read (no extra fetch). It is **not snapshotted at close**, so a closed month's Website net is read live; the table tip says so.
  - **Gross margin = (net − product cost) ÷ net.** It is computed beside `resolveActuals`, not inside it, so no card value, grid cell
    or close gate moves (negative test in `test/plan-channel-margin.test.ts`).
  - No loading skeleton: the table renders from data already on the page (the page is server-rendered), so there is nothing to wait
    for client-side. Retry = `router.refresh()` (a failed CRM read is not cached).
- **Where:** `src/plan-channel-margin.ts`, `src/plan-gmv.ts` (`websiteNetCells`), `src/plan-data.ts` (`webNet`),
  `components/analyst/channel-months.tsx`, `components/analyst/health-report-view.tsx`. Data catalog `/health-report` row updated
  (and its stale Website GMV wording fixed: every order counts, at Shopify gross).

## Unreleased — P&L: the synced GMV channels can be typed over, computed lines explain themselves (BHR-10)

Owner 2026-12-03: "make all fields sa P&L editable", one item at a time, this one first. Story
`knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-10-pnl-all-editable.md`, plan
`knowledge/tasks/2026-12-03-bhr-10-pnl-all-editable.md`.

- **What:** on `/health-report`, an admin can type over the three synced GMV channel actuals (rows 48-50, never negative) of an
  open month, after a warning. A click on one opens "You are typing over a synced number"
  (source: Shopee + Lazada / Shopify gross sales (CRM) / POS events; Refresh will not change it until reset; Sales pages and
  Ask Coop still show the synced number; amber, logged, revertible) with "Type over it" / "Cancel"; only then does the cell
  become an input. An edited cell is amber; a click shows the synced value it replaced with Change and Reset.
  Final review fixes: a failed Reset now says why; if the closed months' plan versions cannot be read the page shows the notice and
  disables edits (instead of showing the newest version); workbook-import versions are not listed in History; the Undo toast pauses
  while hovered or focused and Undo cannot be pressed twice.
  **Computed (ƒ) lines are never typed over** (owner, same day: the earlier build that let COGS, CM1-CM3, ad spend,
  overhead, EBITDA and Total GMV be overridden was removed, Total GMV is computed and adds the three channels). A click on
  a computed cell (actual, computed target, % / ratio / check rows) opens "Computed · can't be typed over": the formula in
  words, "It changes when they change, so the report always adds up.", and buttons for the editable lines that feed it;
  a button scrolls to that cell (opening INPUTS when needed) and starts its edit flow. A closed month, a month ahead and a
  viewer get no input (a viewer still reads the formula; a feed button is hidden when its month is closed). A missed Total GMV or cash cell's popover also holds "See why" (the existing drilldown). All popovers are overlays: a cell never changes size.
- **CM3 by channel (Slice C):** under CM3 a "By channel" toggle (open by default, remembered per viewer in the browser, convenience
  only) shows CM3 for Marketplace (Shopee + Lazada), Events and Website: a target line and an actual line each, value in the
  grid's ₱'000 and "x% of GMV" under it, plus one caption. Each channel = its GMV − its COGS − its delivery cost (Events: events
  cost; Marketplace / Website: platform fees + fulfilment split by their GMV) − its own ad spend − its share of Content & Socials
  and Other (by GMV). Any rounding residual goes to Events so the three add up to CM3. The channel rows show exactly when CM3
  shows: until the typed lines are in they wait like CM3 (with the same "fill ..." hint), never a made-up number. Cells are computed: a click opens the computed popover with the channel formula and buttons for the
  lines it uses. Pure code in `src/plan-cm3.ts` (display rows, not sheet rows: ids `cm3_marketplace` / `cm3_events` / `cm3_website`).
- **History and Revert (Slice B):** a "History (n)" button in the header opens a right-hand drawer (overlay, focus trapped, Esc closes
  and returns focus): every logged change newest first, grouped by day, with initials, name (the part of the email before @), time (Manila), the line as the sheet names it and the month, the old value struck then the new one, an "over synced" badge for the three GMV channels, the reason when there is one, "Show in grid" (closes the drawer, scrolls to the cell and marks it for about 2 s) and "Revert". Revert writes the old value back through the same `plan_set_actual` save, expecting the value the cell holds now, so it is a new log entry (nothing is deleted) and a change made meanwhile is refused as stale. A closed month shows "Month closed" instead of Revert; a viewer sees History without Revert. An amber (typed-over) cell's popover now also shows who, when and the value before, plus "Revert to X" and "History (n)" (the drawer filtered to that cell, a chip with a cross clears it). After every save one polite status line appears with "Undo" (the old value written back as a new save); it replaces the old screen-reader-only note. Reads `getPlanLog` in the page's data flow (null when unreadable: no History button, never a wrong log). A typed (pencil) cell whose latest logged entry changed or cleared an existing value (a first fill is normal and unmarked) stays an input but turns amber and carries a small corner marker button ("Changed by NAME: see history") that opens the same popover (who, when, before, Revert to X, History). Only the newest entry per cell offers Revert; older ones say "Superseded", so a revert never silently overwrites a later edit. Target and plan-setting entries and their badges come with Slice D. Pure data in `src/plan-history.ts`, drawer in `components/analyst/plan-history.tsx`.
- **Targets, drivers and settings as plan versions (Slice D):** the TARGET cells of the sheet's input rows (INPUTS drivers 8-46,
  the itemised input lines, stock bought, funding, one-time payments) and the one-value settings (rows 44, 45, 118-120 and the
  market-sizing inputs 98-102, 105, 106, 109) are editable by an admin: a click opens "You are editing a target" / "You are
  editing a plan setting" (changes the plan, not what happened; saves as a new plan version; green and red judged against it /
  one value for every month; targets built from it don't follow yet; closed months keep the version they closed under; revert
  from History) with an optional "Why" (200 characters), then "Edit target" puts the input ON the cell (it never grows). The
  save is `editTargetsAction` → `plan_edit_targets`, one change per cell, the reason typed or an automatic "Edited <line> for
  <month> on the grid". The header tag shows the new version at once; the toast offers Undo. A changed target is amber and
  opens who / before / workbook value / Revert / History. Computed target rows keep the "Computed" popover.
  History lists target and setting edits with the badges `target · plan vN` / `plan setting · vN`; Revert is a new version with
  the old value back (newest entry per cell only, never a closed month or a month already over).
- **Decision: the engine, widened, not a second write path.** `plan_edit_targets` now allows exactly the sheet's input target ids
  (`input_ids` in the SQL = `INPUT_TARGET_IDS` in `src/plan-compute.ts`, a test keeps them equal) instead of the five BHR-05 ids;
  the channel GMV and overhead targets are formula rows on the sheet, so they are now `derived_target`, and the Total GMV
  re-sum is gone. A monthly target is still the current month on and never closed; a setting (`setting_ids`) is written to
  every month of the new version (closed months keep reading their own version through `plan_month_closes`). `targetLock`
  opens exactly those ids. The grid shows a setting's CURRENT month value; everything a setting feeds is read per month
  (`valueNear`: the customer roll's AOV and repeat rate, the coverage band and check, the market-sizing ratios), so a closed
  month keeps judging and computing with the version it closed under and an edit never rewrites it. The warning popover now
  focuses Cancel after a real click (it focused nothing while still hidden), and a setting's popover anchors to its button.
- **Decision: History from the versions, no new log table.** A version IS the change (who, when, why), so the new read-only view
  `plan_target_changes` (security_invoker, service role only) lists each version's cells that differ from the version before;
  `getPlanTargetChanges` reads it and `targetHistoryItems` turns it into entries (a setting's months collapse into one).
- **Decision: an override, not a new kind of line.** Stored in `plan_actuals` under the line's own id (no extra column,
  `plan-sql-single-file.test.ts` still pins that), through the same `plan_set_actual` (month lock, compare-and-set, log row
  in the same transaction; null = Reset, logged `clear`). The RPC whitelist is `gmv_marketplace`, `gmv_website`, `gmv_events` (any other computed id is `invalid_line`); never negative.
- **Decision: one resolve step.** `resolveActuals` (`src/plan-compute.ts`) is now the only place the page assembles its
  actuals: snapshot → channel overrides → Total GMV re-summed from the channels → margins, cash, stock, customers, CAC. With no override every number is what it was (tests compare against the old pipeline).
- **Kept:** Close month still needs only the 21 typed lines, and close gating reads the synced GMV, never an override.
  A GMV override applies on top of a closed month's snapshot. (Targets: see Slice D above.)
- **No layout shift (owner):** the entry cell fills the existing cell, focus is an inset outline, Saving is an opacity
  change, and an error shows in an overlay under the cell (also in the input's title), never as a new line.
- **SQL re-apply needed (owner step at release, not done by the build)** on staging (`syxwixxzmytvhwhkwdvw`) and on PROD:
  `supabase/plan_report.sql` (`create or replace function plan_set_actual` and `plan_edit_targets`, `create or replace view
  plan_target_changes`; idempotent). Until it is applied, saving an override is refused as "Unknown line.", a target edit as
  "That target is calculated by the workbook…" and History lists no target edits.

## Unreleased — Scan review: the table's column headings stay pinned while you scroll (Dec 3)

Client ask (via the owner): freeze the columns like Excel, so deep in a long page you can still tell a 5 sits
under Drawer. The review table's heading row (Item, Delivery, Stockroom, Drawer, Selling area, Ending, Conf.) now
pins at the top while rows scroll under it, flush under the pinned confidence bar when that shows (the bar
publishes its height as `--review-pin`), else under the app header. The table's box clips instead of scrolling
sideways, and its card clips instead of hiding overflow, since either a scroll box or a hidden box would trap the
pinned row. The Decision column's heading is a real cell now (its label screen-reader only), so the pinned row
spans the whole table. Phones keep the card list (no columns to freeze).

## Unreleased — Orders: the empty page draws the trip an order takes (Dec 3)

Owner asked to make the "No purchase orders yet" card more aesthetic, with graphics if needed, keeping Go to
Restock. The icon and plain numbered list became three small pictures in Coop's own UI language, joined by a
dashed path: a Restock run card with two lines approved, the white purchase order those two lines become
(fixed inks, like every document in Coop), and the parcel counted as received. Each keeps its numbered step and
the same copy underneath; a faint dot grid and a soft green glow sit behind (as on sign-in). Illustrative only,
no tenant data. Static on arrival. Phones stack the three steps. `components/analyst/orders-empty.tsx`.

## Unreleased — Sign-in button shows it is working (Dec 3)

Owner asked for a loading animation on "Continue with Google". The server action and the hop to Google
take a second or more, and a still button reads as a missed click. On press the label becomes
"Opening Google…", a thin ring turns around the G, and the button locks so a second press sends nothing
(`app/signin/google-button.tsx`, `useFormStatus`). It gives itself back if the action returns without
leaving, and on Back from Google (bfcache `pageshow`), so it never sticks on "Opening Google…". Reduced
motion: the ring fades in and out instead of turning. Screen readers hear "Opening Google sign-in".

## Unreleased — Nichido UI/UX laws pass (Dec 3)

Owner asked to apply the nine UI/UX laws (Hick, Miller, Von Restorff, Fitts, Jakob, Proximity, Doherty,
Peak-end, Aesthetic) across Nichido; a side-by-side audit (artifact 8sN4EVF3MLAstZYZ3T5pbR) ranked 14 fixes and
the owner ticked 9. Not built (not ticked): Uploads drop bar, Reconcile chip row, Flags side stripes, PO form drop
zone, Review page numbers.

- **SKU linking: written-in products are a tile, not a list on top** (false floor, Dec 3 owner ask). The full
  "Written on forms, not in our catalog" list sat above the page's tiles and filled a 1440×900 screen, so the page
  read as only that list and the Watsons SKU work went unseen. It is now a fifth tile, "Written on forms" (amber,
  waiting count), whose list opens below the tiles like the others; the page opens on it only when no Watsons SKU
  is waiting. The tiles now add up to the drawer count, and the subtitle points at the tiles.
- **Overview leads with "Needs you"** (Von Restorff, Miller): the three queues, named with the drawer's own
  counts (flags that block a commit, pages to review, products to link) and one job each. Only the blocking one
  is tinted. With nothing waiting it is one quiet line.
- **Needs you cards hover as a whole** (owner ask, Dec 3; Fitts): hovering anywhere on a card lifts it 2px,
  deepens its border and fill in the job's colour and lights its chip as if hovered; pressing settles it. The
  whole card opens the job (a pointer-only cover link); the chip stays the one focusable link, and keyboard focus
  on it gives the card the same state. Touch devices skip the hover; reduced motion drops the lift.
- **Restock run** (Von Restorff, Fitts, Peak-end): a row's Approve is now a quiet outline; a line that needs a
  look (capped by the warehouse, not counted, no sales last year) gets a filled Check that opens Coop's working,
  with its reason under the name and Approve in its ⋯ menu. Each store's header row approves its ordinary lines at
  once ("Approve 26"). Deciding the last line lands on an end card with the units and stores ready, and Make
  purchase orders. This changes the same-day ask (filled Approve on every row); the owner approved it in the audit.
  "A big jump" was proposed as a reason too but isn't computable from the run, so it is left out.
- **Inventory** (Miller, Von Restorff, Proximity): the scans banner is half a line under the title with one
  amber phrase; the sample-values notice moved into the title's ?; "At selling price" sits under the figure it
  qualifies. The first product row starts about 110px higher.
- **All forms** (Von Restorff): the Needs a store group says why once; cards drop the repeated pink badge. A
  card with a read store gets a quiet Confirm store; one with no store read, or a real second problem (Dates
  disagree, duplicates), gets the filled Pick the store. FYI flags (Year auto-corrected) don't count.
- **Store health** (Von Restorff): the tinted card names the stores that sent no form, with Upload forms; the
  score is an ordinary card that says how many stores it covers; "Forms on time" dropped; the scoring rule moved
  into the ?.
- **Same frame on every page** (Jakob, Aesthetic): Store health, Restock (Run, Inputs, Hit or miss), Orders, a
  PO and the product page use `GL_PAGE`, so the title starts at the same place as the rest of Nichido; sentence
  case headers and stat labels (`Metric sentenceCase`); the odd "Restock Inventory" / "Orders Restock" subtitles
  and the gradient rule are gone. The PO paper form keeps its printed capitals.
- **Product page** (Proximity): the chart names its marks (Pieces sold, Stock on hand, if nothing is ordered);
  the paragraph explaining it moved into the ?.
- **Scan page list** (Jakob): pages show the same Review job and green Committed as the Uploads list
  (`UploadTodo`, now shared).
- **Skeletons** (Doherty): own `loading.tsx` for All forms, Orders, a PO and SKU activity (they flashed a parent
  page's skeleton), and a Store health skeleton drawn from the page; Overview, Inventory, Restock and Product
  skeletons follow their new layouts.
- `TodoChip` gains `quiet` (outline in the job's ink) for a job that repeats on most rows.

## Unreleased — Nichido tables say less, and only what's unusual (Dec 3)

Owner asked for a UI/UX audit of the Nichido tables with the table-fixes skill (gadirlabs/table-fixes, installed with a Coop overlay). The audit artifact (Bvc6GrW7BfkjCmYmGsnJxH) ranked 12 tables; the owner ticked 10 to build (Scan review rows and Reconcile by store were left out). Decision: change how each table shows its data, never the data. The common fault was the same chip, score or button on every row.
- **Shared pieces** (`components/analyst/table-parts.tsx`): `TableScroll` (named, keyboard-scrollable box), `TodoChip` (a verb-first job with a dot and a hint), `Exception` (the unusual thing, once, under the name), `RowMenu` (the ⋯ menu; destructive items last and red only inside it; the trigger names the row). Headers get `scope`, each record's name is the row header, headers are sentence case.
- **Inventory:** 13 columns to 7. Status and Lasts (which said "Out" twice) become one line under the name, only when out, low, not selling or uncounted; Oct, Sep, 3 mo and Trend merge into one Sold cell; Ship by "Now" becomes a **Ship now** chip in To do (opens Record shipment); Need's "+5 by Dec 4" moves under the name.
- **Uploads · All files:** the file-type badge and Type column merge into the File cell; Uploaded and By merge; "Needs review" is a **Review** chip, Committed a quiet word; the trash on every row moves into ⋯ (same confirm dialog, still no Undo, per the earlier owner decision); rows are real links, not `tr role=button`.
- **Action feed (Table):** item and reason share one cell, the job is the chip at the end, "Urgent" is a small word; 20 a page with PagerBar and a search (was 133 rows on one page).
- **Restock run:** a store header row replaces the Store column on every line; Approve stays, Change the number and Reject move into ⋯; the Send number itself opens the change dialog; the year-of-sales icon shows on hover or focus (always on touch).
- **Stores:** Region (empty for 321 of 326) and Restock ("On · Follow sales" on 301) columns go; a paused or hand-set store gets one line under its name; the restock setting moves into ⋯.
- **Flags list:** the "Pick the price" chip no longer repeats on rows under a list that already says it; the list is a table to screen readers (ARIA roles, so the leave and fold motion still works); the page shows without the long scan name (in the hover title).
- **Reconcile by product:** the PO column ("Active" on every row) goes; only a product not on the PO is marked.
- **Store health:** a store with no count says so once and leaves its cells blank; Missing becomes an **Upload form** job; Late moves under the name.
- **Hit or miss:** product lines that hit every time fold into one line with Show them; units off shows only where Coop missed.
- **BA scorecard:** the tag shows only for At risk or Delinquent; no "No flags" line; names in name case.
- **Jobs are filled buttons, coloured by job** (owner, Dec 3: "make the whole button have a color, not just a small dot", Von Restorff). Every To do chip and Flags to-do pill is now solid in its job's colour with text in the page background colour (over 4.5:1 in both themes): Action feed Upload red, Order amber, Review blue, Plan grey; Ship now and Upload form red; Uploads Review amber; Restock Approve green (was an outline button); Flags keep their kind colours. Flags' Handled stays a quiet green tint, since it is done, not a job.
- **Job buttons answer the pointer** (owner: "change color on hover, label slightly bolder, aesthetic and smooth"). On hover or keyboard focus the fill moves a step toward the text colour (deeper on light, brighter on dark), a soft halo in the same hue grows around it, and the label goes medium to semibold. Inter is loaded at fixed weights, so the two weights cross-fade in one grid cell (staggered 70ms so the text never dims mid-way) and the button is always the semibold width: nothing shifts. One 220ms strong ease-out; touch skips the hover and keeps the press scale.
- **Uploads · All files, owner follow-up:** Committed is a green tinted pill again (the quiet grey word read as nothing), and the PDF / XLS tag is back beside each file name (the merge had dropped it; it tells a scan from a sales file at a glance).
- Not built (owner did not tick): Scan review rows, Reconcile by store. Phone widths were not rendered (checked in code only).

## Unreleased — PawSport photo + pet card (RET-20)

Owner 2026-12-03: Syl should recognise the customer's pet without opening Shopify. Story
`knowledge/product_docs/domain-features/customers-feature-brief/stories/RET-20-pawsport-photo-modal.md`, plan
`knowledge/tasks/2026-12-03-ret20-pawsport-photo-modal.md`.

- **What:** a small round pet photo (paw icon on sage when there is none, or it fails to load) beside every PawSport: the
  Website CRM cell (the whole cell is now a button), the customer profile header (photo + the line + a **View PawSport**
  button) and the Event leads chip (now a button). All three open one pet card (`components/analyst/pawsport-dialog.tsx`):
  photo, name, type · breed · "one word", birthday, fur parent, Instagram link, joined via + date; empty fields "—".
  Unknown / Unavailable cells are unchanged and not clickable.
- **No new read:** the PawSport query already fetched the whole `custom.pet_passport` JSON; `src/pawsport.ts` now keeps
  `photoUrl`, `breed`, `oneWord`, `birthday`, `furparent`, `socialMedia` (as `instagram`, no leading @).
- **Decisions:** a simple card, not the storefront's passport art (owner's pick, ~½ day instead of canvas + art files).
  The photo is a plain `<img loading="lazy" referrerPolicy="no-referrer">`, not `next/image` (28px thumbnails need no
  optimizer or `remotePatterns`). CSP `img-src` allows exactly `https://cdn.shopify.com` (no wildcard), and the parser
  drops any photo URL on another host, so the browser never even requests one. Inside the profile drawer the card pauses
  the drawer's Escape and Tab trap (same as Log contact), so Escape closes the card first.
- **Ask Coop unchanged:** chat rows still carry only the number + "name (type)" line; a test pins that no photo URL,
  birthday, breed, one word, fur parent or Instagram reaches the model.

## Unreleased — Production builds on our GitLab runner too (Dec 3)

GitHub is being retired, and main was still built by Vercel's GitHub integration (main had no `.gitlab-ci.yml`).
- **`deploy:production` deploys prebuilt from Lance's Mac**, same as staging since Dec 3: `npm ci` -> `vercel pull --environment=production` -> `vercel build --prod` -> natives swap -> `vercel deploy --prebuilt --prod`, then the `/api/health` check. Pinned to `lance-macbook-stratty`; a release waits if that Mac is offline. Own `.next/cache` (`next-cache-production`).
- **Main's `vercel.json` turns Vercel's git deploys off** (`"deploymentEnabled": false`, as staging already does), so a merge to main no longer builds on Vercel. Main now ships through GitLab only: push main to GitLab, the pipeline deploys `coop-cedar.vercel.app`.
- `VERCEL_ENV` names the environment for `vercel pull` (it has no `--prod`); `DEPLOY_ARGS` stays the build and deploy target.
- Saves the remaining Vercel build time (~9 production builds a day, ~$10/mo).

## Unreleased — Staging builds on our GitLab runner, not on Vercel (Dec 2)

Cloud Cost Audit follow-up: Vercel bills build time per core-minute (~$0.036 per build), and staging was ~15 builds a day.
- **`deploy:staging` now deploys prebuilt** (`PREBUILT: '1'`): `npm ci` -> `vercel pull --environment=staging` -> `vercel build` -> `vercel deploy --prebuilt`. Vercel only receives `.vercel/output`, so staging stops using Vercel build time (~$16/mo). `.next/cache` is cached between staging jobs. `main` is unchanged (still built by Vercel) until staging has run this way for a while.
- **The `coop` runner is a macOS arm64 shell runner** (`image: node:24` is ignored), so a plain prebuilt deploy would ship darwin binaries on arm64 functions. `scripts/ci/add-linux-natives.mjs` adds the linux x64 builds of the runtime natives (`@napi-rs/canvas` for the PDF renderer, both versions; `sharp`) from the lock's tarballs with integrity checks, and `--finalize` sets every function to `x86_64`, drops the darwin binaries and fails the job if any function would ship a native package without its linux build. Rehearsed locally: 180 functions x86_64, linux canvas in every renderer function, no darwin binaries left.
- `rm -rf .vercel` in `after_script` (pulled env secrets never stay on the runner) and `.vercel/` in `.gitignore`.
- **First run failed safely (#968):** `vercel build` reinstalls dependencies itself, which removed the linux packages added before it; `--finalize` caught it and stopped the deploy (staging kept the old build). The linux swap now runs after `vercel build` and maps the linux package files into each function's `filePathMap` in place of the darwin ones.
- **Second run never built (#969, pipeline 75357):** the job went to the other `coop` runner, a Docker runner (`wookie-admin`, linux in `node:24`), during a DNS outage, and failed at `git fetch` (could not resolve gitlab.stratpoint.dev). That runner would also have broken the swap, which only knew the darwin builds. The script now detects the host (`darwin-arm64`, `linux-arm64`, or `linux-x64` where nothing needs swapping) and swaps that build for linux x64, so either runner can take the job. Simulated for all three hosts plus a missing linux build (fails the job).
- **Pinned to Lance's Mac (Dec 3):** GitLab showed three runners tagged `coop` (Lance MacBook M4, Rick's M4, Dave M5). #75370 (7042f04) went to Rick's M4 and failed before checkout (`Cannot connect to the Docker daemon`). `deploy:staging` now uses the Mac runner's own tag `lance-macbook-stratty`; the job waits if that Mac is offline.
- **Check after the first run:** `/api/health` on staging reports the commit (the job checks it), then upload a scan on staging and search the logs for "Cannot find module". If anything is off, set `PREBUILT: '0'` to go back to Vercel builds.

## Unreleased — Flags fixes before QA: one blocking rule, one To do count, BA links, reopening a price (Dec 1)

Found while writing the Reconcile / Flags / Review user stories for QA; each was checked against the code and Nichido Staging data before fixing.
- **Only an unanswered band price blocks a commit** (owner decision). "Can't read the number" no longer counts as blocking on Flags, which matches the review page and Commit all (Syl's rule: leave the cell blank and flag it). Its tile is no longer red, and the "N flags block a commit" line and the "Nothing blocks a commit" note can't contradict each other any more (the note now reads the same count as the header, not "no price tiles").
- **To do leaves out Worth knowing** (owner decision): the To do pill now shows the same number as the drawer badge. On Staging the pill counted 982 notes (931 BA notes, 46 written-in products, 5 columns changed) that need nothing. Worth knowing keeps its own count in its folded section.
- **BA list links open the BA scorecard**: `/bas` linked to `/flags?open=…` without `view=ba`, so with the hub on it landed on All flags and the form never opened.
- **Reopen on an answered price flag takes the pick back**: it used to reopen the flag but keep the picked price, so the flag counted as blocking while the page wasn't blocked and Flags offered only Clear. Now Reopen clears the band's price (as Change on the page does), and Use / Keep come back. Its tooltip says so.
- "Back to to do" reads "Back to To do".
- Not changed (checked, not bugs): PO form Discard and Adjustments delete work as built (no confirm by design); Run checks can't change the To do badge because Coop's checks sit on committed pages, in Handled.

## Unreleased — RET-19 Event leads outreach: bulk log, Liked / Wrong IG, fix handle, add lead, Website CRM bulk (Dec 1)

What Syl gets: she logs a whole batch of DMs in one go, records what came back (liked the post, wrong / can't-find IG, replied), fixes a lead's Instagram handle, adds a lead she met by hand, and asks Ask Coop about all of it ("Liked but no reply", "Wrong IG leads"). Nothing sends from Coop; it only records what the team did.
- **One Result field** in Log contact replaces the "They replied" tick: No reply yet, Liked (no reply), Replied, Wrong / can't find IG. `customer_contacts.outcome` stores it (null = no reply yet); `replied` stays as `outcome = 'replied'`. **Best result wins** when a person has several logs: replied > liked > wrong IG > contacted > not contacted. Status chips Liked and Wrong IG with counts on Event leads.
- **Fix Instagram handle**: the fix is kept beside the original (`spin_wheel_leads.instagram_fixed`, `fixed_by`, `fixed_at`), never over it. Contacts match both handles, and a wrong-IG log on the old handle stops counting once fixed.
- **Add a lead by hand** lives in Event leads (`added_by` set, prize "None", campaign `added-by-hand` unless an event is picked, no voucher), with an Added by hand chip and a Source filter and a duplicate warning.
- **Bulk log contact** on both the Event leads table and the Website CRM Customers table: max 500 rows per save, one all-or-nothing insert, deduped by email / Instagram, rows with no key skipped and counted.
- **Ask Coop** reads all of it: contact_status gains liked and invalid_handle with a `result` column; list_leads shows the handle in use, `was` (the original when fixed) and `source` (booth / added by hand), matching leads exactly like the Event leads page; Explore SQL gets `instagram_fixed`, `fixed_by`, `fixed_at`, `added_by` (example E19; the handle is `coalesce(l.instagram_fixed, l.instagram)`); two quick chips. Data catalog (`knowledge/data-catalog/tables.md`, `pages.md`) updated.
- **Wrong IG filter and one-click tag (Task 9):** a "Wrong IG (N)" toggle beside "Not contacted yet" (same count as the Status filter), a small "Wrong IG" button on rows that have a handle, and "Mark wrong IG" in the Event leads bulk bar. One `logContacts` call logs Instagram + invalid_handle with no dialog, then the usual "N logged · Undo" toast; leads without a handle are skipped and counted; a database without the Result column answers "not set up yet ... Nothing was saved."
- **Wrong IG needs a handle (fix wave):** the server refuses it on a person with no Instagram (it would sit on their email and strike through nobody's handle); bulk skips and counts them ("K skipped: no Instagram"); the Result choice is hidden in the Log dialog and Add lead without a handle, and on the Website CRM entirely.
- **Hand-added leads** no longer block the booth import of the same person (the Update button leaves them out of the "already have it" set) and no longer count as booth leads of an event running that day (event analytics, Ask Coop), unless an event was picked for them.
- **Undo stays until dismissed** (a toast with an action no longer auto-dismisses). After a handle fix, the old Wrong IG log stays in the lead's history marked "(old handle)" and only drops out of the status. The "not set up yet" message names the SQL file of the column that is really missing; the Log dialog now traps focus, closes on Escape and returns focus to its opener; the bulk dialog title says customers on the Website CRM; Add lead errors are tied to the inputs.
- **Rollout, per environment (Staging first):** `supabase/customer_contacts_outcome.sql` + `supabase/spin_wheel_leads_fixes.sql` -> re-run `supabase/coop_chat_explore.sql` (the Explore view copies its column list when built) -> `select coop_explore_admin.reapply_all();` -> deploy. Until the SQL runs the dashboard still loads and writes that need the new columns say "not set up yet ... Nothing was saved."
- Event leads with no lead yet (or no lead in the chosen dates) still show the leads toolbar, so "+ Add lead" is always reachable.

## Unreleased — Reconcile: headline counts checked lines; "Can't tell yet" reasons restyled and explained on hover (Dec 1)

Owner QA (Dec 1, prod, All stores · Sep 2026): "What does pairs mean? Why is it 33k+?" The headline read "179 of 33,867 pairs need a step", as if 33k lines were checked. Prod breakdown: 4 of 299 stores have a scanned form (4 × 286 products = 1,144 pairs); the other 295 stores only list what they sold (32,723 pairs), all "Can't tell yet". Only 568 pairs could be checked (179 need a step, 389 Keep).
- **Headline is out of checked lines**: "179 of 568 checked pairs need a step" (one store: "52 of 175 checked products"). Checked = Watsons sales, form count and PO form all known (`total − unknown`).
- **Hover card on the headline**: what a pair is, what "checked" means, a to-scale bar and legend (Need a step · Keep · Can't tell yet · all pairs), and "Only 4 of 299 stores have a scanned form" when that's why. By product gets its own card ("a product counts when at least one store's line needs a step").
- **Reason chips redesigned**: each reason is one rounded group (icon, name, count badge, then its fix behind a hairline with an ↗ that nudges on hover); the lead "Can't tell yet" has a count badge. Every chip and fix explains itself on hover (what the reason means, how many lines, what the fix opens), one provider per row so moving along swaps cards at once. Labels truncate on a phone so the fix stays visible.

## Unreleased — Duplicate check: pages 2 to 5 follow their form's page 1 (Dec 1)

Follow-up to #923, owner decision Dec 1: a store-less page 2 to 5 had no duplicate check at all after the false-match fix.
- `duplicateMatchFor`: a page with no store key finds its physical form (the scan drop's run of rising page numbers, `formRunOf`), takes the form's page that has a store key (page 1, else the lowest; `formAnchor`), finds the latest other upload of that page, and matches the same page number of THAT upload's form. The banner says it was "matched through page 1 of this form, which has the store".
- No guessing: a form whose pages read two different stores matches nothing; a re-upload under the same scan name is its own drop (batch family), so the two copies never merge into one form. Pages with their own store key keep the direct match.
- Checked on Nichido Staging: 300 store-less pages, 47 matched (all re-uploads of the same scan, same page number, identical counts), none cross-page or self. Prod has no re-uploaded page 1 yet, so no banner appears there until one comes in.
- No SQL.

## Unreleased — Products written in that aren't in the catalog: kept, valued, and linked on SKU Linking; "Pulled out" mark (Dec 1)

Owner QA (Nov 30, Nov 20 scan, Gaisano Capital Luna 1759): "Liquid Eyebrow Duo" (93 pieces, "for pull out, won't be included for the next cut off", ₱27,632) couldn't be added, "still it's important inventory and revenue data". Found: the commit dropped every row without an item code, so every written-in product the reader found (Caramel, Sugar Rush, ...) never reached Inventory and nothing recorded it.
- **Add product** offers "Add “…” as a product not in the catalog" when nothing (or not the right thing) matches, with the price written beside it (optional). The row says "Not in the catalog · ₱298 written · goes to SKU Linking on commit". Drafts keep it.
- **Kept on commit** (single page, form, Commit all): code-less rows go to `written_in_counts` (p13, additive; saved before the commit so a failed commit can't lose them). Earlier decisions survive a reopen and re-commit (a linked one goes back into the counts).
- **SKU Linking: "Written on forms, not in our catalog"** (Waiting · Linked · Not a product, with hints): store, period, page, BA, counts and value per entry. **Link** to a product moves its count into Inventory for that store and period; if the product already has a count there it asks "Add 27 to it, or keep 12?" (decided Nov 30). **Not a product** for a note read as a row; Back to waiting. Roles that see every store, like SKU links.
- **Pulled out** (decided Nov 30): a toggle on any review row (on hover, like Flag). Stored as `inventory.extra.pulled_out`; still counted and valued; Inventory shows a "Pull out" badge (tooltip names the stores); the Restock run treats it as leaving (on hand 0 for its suggestion).
- **Totals check** values a written-in row at its written price (93 × ₱298 = ₱27,714 joins "Coop counted").
- **Recovered** (p13b): written-in rows dropped by earlier commits, from committed pages' saved reads (2 on staging: Raspberry Float, PRESSED POWDER AMBER, store 2166, Sep 1 to 15). Counts are the read's.
- Verified on Nichido Staging: add + price + pull out + totals on the Nov 20 page 15 (not committed); SKU Linking Not a product, Back to waiting, Link new (Inventory row created) and Link with an existing count (asked, Keep); all test changes undone.
- SQL: p13 + p13b applied on Nichido Staging; prod needs both before this ships. 10 new tests. coop-design skill: rule + correction.

## Unreleased — Scan: the paper-TOTAL pointer says so, and a product row always takes over from it (Dec 1)

Owner QA (Nov 30): a pointer on the TOTAL line under the last row looked like a wrong product pointer. Hovering the Totals check (or typing the paper TOTAL) points the scan at the paper's TOTAL, by design since Nov 29; nothing said so, and it could stay on while a product row was pointed at by keyboard. Now the scan toolbar reads "Pointing at the paper TOTAL" while it shows, and pointing at any row (hover or focus) turns it off. Checked on the Nov 20 page 15: TOTAL field focused → TOTAL line with the note; a Caramel Swirl cell focused → Caramel Swirl.

## Unreleased — Fix: scan pointers never jump to another row (Nov 30)

Owner QA (Nov 30, v1.34.12 on the Nov 20 scan, pages 32 and 33): Honey Waffle pointed at Caramel Swirl, Tweezer at Twissor, Black at its heading. "A user might make mistakes because of this bad pointer."
- **Cause:** on scans whose row rules are faint and broken, the trace misses many lines, and snapping then guessed rows by spacing; where the reader's box sat half a row high (or straddled two rows), it snapped a full row off.
- **Fix (`rowBand`):** the reader's box keeps its place. The pointer snaps to the printed lines only when they agree with it (one row tall, the box's middle near the row's middle); otherwise it is the box's own top and bottom, bent like the lines around it. A pointer may tighten onto its row, never move to another (checked on pages 32, 33, 28 and the Oct 30 page 14: largest move 28% of a row). The missed-rule split is removed.
- **Still open:** on some pages the reader's own row boxes drift upward down the page (page 33: Tweezer's box sits mostly on Twissor), which also misplaced the old straight pointer. Plan: correct boxes against the heading bars, which trace reliably.
- Tests: the invariant over every box position; a two-row box keeps its extent. coop-design skill: rule and correction.

## Unreleased — Scan pointers follow the paper's printed lines (arcs too); handwritten rows sit where they're written (Nov 30)

Owner QA (Nov 30): an added handwritten row ("Caramel", written under Electric Pink) pointed at the bottom of the page, and pointers didn't line up on curled scans: "those are straight diagonals, these ones are arcs".
- **Pointers follow the printed lines.** The scan's printed horizontal lines are traced across the table and smoothed locally, so a sag, a curl or a knee is followed (`src/goldline-ruled-lines.ts`). A row snaps to the two printed lines around it and the pointer is drawn as the curved band between them, from the item code to the Ending column; the mouse guide bends with the nearest lines too. A missed rule is split at the page's row pitch; with no clean pair the band is one row tall around the row's middle, bent like its neighbours. Each page calibrates where its row positions were measured (`measuredAt`), since on a hard bend the same height is a row apart at the two ends.
- **Traced on demand, cached.** `/api/goldline/page-lines` renders the stored scan once, turns it upright, traces it and caches the result (`TRACE_VERSION` in the key), so pages read before this get it too, with no AI cost. The review fetches it after the page shows; until then, the straight pointer.
- **Handwritten rows (write-ins).** The reader now says which printed row each write-in is written under (`after`), and Coop places it there (`placeWriteIns`), so it's listed inside its family and its pointer lands on its line. Verified with a real read of the Oct 30 page 14: Caramel under Electric Pink, Sugar Rush under Malibu. A write-in Coop can't place gets no pointer and the scan toolbar says "Handwritten row: its spot on the page isn't known" (no more guess at the bottom of the page).
- **Measured on the 12 most skewed staging sheets (629 rows):** the old straight pointer sat on a different row at the Ending column than at the item code for 131 rows (21%; page 25's slant was -1.79 degrees on a straight sheet); the new pointer is one printed row tall for 623 (99%).
- No SQL, no flag, no added AI cost (one small field per write-in on the read). New tests: tracing a synthetic arced form, snapping, missed rules, calibration, write-in placement through the reader mapping. The `coop-design` skill gains the rule ("follow the paper's lines; never point at a guess") and the corrections.

## Unreleased — Page review: leaving asks only after real edits; answered band prices stay in Needs review (Nov 30)

Owner QA (Nov 30): "Leave without committing?" should show only when the reviewer has changed the page and tries to leave it, and a band price answered with "Use ₱150" disappeared from Needs review; it should stay so the page's flags are still visible.
- **Leave guard:** it asks only when something exists only in this browser: a count that differs from the read, an added product, or a store, period or BA the reviewer changed (`pageEdited` in `src/review-draft.ts`). Picking a band price (saved on the server at once) or ticking "Looks right" (kept in the draft) no longer counts as a change. Reload or closing the tab still gets the browser's prompt under the same rule.
- **Answered band flags stay listed:** Needs review lists every band flag, answered or not (`bandFlagRows(…, {answered: true})`, `flaggedRowIndexes(…, {answered: true})`). A priced band shows resolved, with its "This band is valued at ₱X on this form · Change" line, on the page and batch reviews, including on a later visit (`answeredBandRows`). Counts elsewhere (Uploads "N flagged", Flags To do) still count open flags only.
- Verified on Nichido Staging (Oct 30 scan, page 44; the pick was undone afterwards): Needs review 7 stays 7 after the pick (1 of 7 resolved), leaving after a pick or a tick goes straight through, and editing a count still asks.
- Logged in the `coop-design` skill (two rules plus corrections).

## Unreleased — Fix: false "This page was already uploaded" on pages 2 to 5 (Nov 30)

Owner QA (Nov 30): a Metro Alabang page 2 and an SM San Fernando page 2 both said "already uploaded" with 54 / 58 items differing, though they were different stores.
- Cause: the duplicate key is store · half-month · version · page. Pages 2 to 5 never print the store, so every store-less page got `unknown-store|…|pN` and matched every other store's same page. On Nichido prod all 12 duplicate warnings were this; no page with a real store was flagged.
- Decision: no store means we can't tell, not "same store". The read no longer saves a duplicate key for a store-less page (`duplicateCheckKey`), and the review banner ignores the `unknown-store|` keys older reads saved (`isMatchablePageKey`), so existing false banners clear with no re-read or data change.
- Unchanged: page 1 (store printed) re-uploads still warn with the count diff; the triage board's in-memory grouping (`formKey` / `pageKey`) is untouched. Trade-off: a re-scan of pages 2 to 5 isn't flagged until duplicates use the store inherited from page 1 (follow-up). A second commit still replaces the first's counts, so nothing double-counts.
- No SQL.

## Unreleased — Scan progress strip: every page is a link, and the strip magnifies like the Mac dock (Nov 30)

Owner QA (Nov 30): the page indicators under "Page n of N" should be clickable and take you to that page, and hovering should enlarge the tile under the cursor, smoothly, with its neighbours a bit enlarged too, like the Mac dock.
- **Each tile opens its page** (same list filter, `replace` like the ‹ › arrows; prefetched when hovered). The current page stays a non-link ink tick. Each link is the strip's full height with no gaps, so a 2px page is easy to hit and moving along never drops the hover.
- **Dock magnification** (`.dock` in `globals.css`, pure CSS): the hovered tile grows to about 3x wide and 18px tall, its neighbours to 2x and 13px, the next ones a touch, with the bar a step brighter. 260ms strong ease-out on flex-grow and height, so it follows the pointer and retargets mid-move. Keyboard focus magnifies too. Pointer devices only; reduced motion changes sizes without the glide. The strip keeps its old footprint (no layout shift).
- **Styled tooltip** instead of the browser's: a state dot, "Page 46 · Committed"; moving along the strip swaps it at once.
- Logged in the `coop-design` skill (rule plus correction).

## Unreleased — `coop-design` skill: the house UI rules from owner QA, shared with the team (Nov 30)

Owner: turn the UI/UX and design work so far into a skill so future UI follows it, alongside the general design skills (Emil Kowalski, Impeccable), and note where the owner had to prompt so it isn't repeated.
- `.claude/skills/coop-design/SKILL.md`: rules the owner had to ask for (explain and colour every choice, clickable things look clickable, never the browser's own controls, chrome that doesn't move across sibling views, a working state then a landing, lists, back trips, readable data, both themes and sizes, copy), a table of the shared components to reuse with paths, the motion values in use, ZoomyPOS rules, and a pre-ship checklist.
- `references/owner-corrections.md`: nine patterns behind the misses, then a dated log (what shipped, what the owner flagged, the rule). Append to it whenever the owner corrects a UI.
- Docs only; no app change. A copy also lives in the owner's `~/.claude/skills/coop-design/` (covers zoomy-pos); the two are kept identical.

## Unreleased — PO form: a Clean view that reads like a product list (Nov 30)

Owner QA (Nov 30): the PO form is an Excel sheet laid out for print, so drawn as printed it looked scattered (keywords in side columns, shades indented with spaces, lash codes printed as '86619).
- The form panel now opens on **Clean**: the same read lines grouped into product families, a card each. The family name has its abbreviations spelled out (TWC → Two Way Cake, TCC → True Colors, TSP, E/S, L/S, w/); the printed heading shows on hover. Shades are chips, long names a list, and one-line products printed together (the eyeshadow palettes) share a card. Selling notes are left out. Each card says how much of it is on ("3 of 5 on", "1 no match").
- Same marks and the same picking both ways: a chip picks its product in the list, and "Show on form" scrolls to its chip. **As printed** is one click away (the zoom controls live there), and the choice is remembered per viewer.
- Grouping is a pure function (`src/goldline-po-form-families.ts`), tested on the real form: shades under their family, a bare heading ("Icy Pout Serum Lip Stain") collecting the flavours under it, every marked line shown once. The paper data now carries each line's heading and shade (cache key bumped, no schema change).
- Fix: with a product picked, turning to the other page snapped back to the product's page. The form now only follows a pick, not a page turn.

## Unreleased — PO form: rows that point at the form say so on hover (Nov 30)

Owner QA (Nov 30): nothing showed that a product row could be clicked.
- A row printed on the form lifts to a soft fill on hover, its page pin underlines, and a "← Show on form" chip slides in from the right (200ms, strong ease-out), pointing at the form beside it. A slight press on click. Keyboard focus shows the same chip.
- Hovering the switch doesn't light the row (that's a different action). Rows not printed stay still. Touch devices keep the green pin as the cue; reduced motion: no slide.
- The rows drop their bottom rules: with rounded hover fills, the rules curved at the ends.

## Unreleased — PO form: View PO form, and a side-by-side review (Nov 30)

Owner QA (Nov 30): let reviewers see the actual PO form, and review its products side by side with it (like the inventory form review), keeping the filters and search.
- **The form as printed.** The stored workbook is drawn page by page the way it prints: its own column widths, row heights, bold headings, the two QTY / DESCRIPTION pairs, text spilling over empty cells. It stays white in dark mode (it's a document). Page tabs, zoom (fit to width, 60% to 250%) and a link to download the original file. A PDF form shows the PDF itself (no line marks: a PDF is read by the model, not by cell).
- **Every read line is marked:** green when its product is on the form, struck through in red when it was switched off, amber when nothing in the catalog matched.
- **Side by side:** the tile grid is replaced by the form (left, sticky) and the product list (right). Pick a highlighted line and its product opens and scrolls into view in the list, with a bar under the form showing it and its switch. Pick a product's "Page 1" pin and the form turns to that page and brings the line to the middle (it rings once). A line with two products cycles through them. Filters (now the colour-coded control with hints) and search are kept; picking a line hidden by a filter clears it.
- **View PO form** on the Current PO form card opens the form large in a dialog.
- **How lines point at products:** phrases now carry the column and row they were read from (`PoPhrase.column/row`, pure). On view, the stored file is re-read (cached per form, the file never changes) and each line is tied to the product stored for it (its source text), else the matcher's pick, so a line whose product was switched off still points at it. Products added by hand show "Added by hand"; ones not printed show "Not printed". No schema change.
- Test: every line read from the real sample lands on a drawn description cell, and the paper reader returns the same cells as the upload.

## Unreleased — Reconcile keeps one header; the view switcher slides (Nov 30)

Owner QA (Nov 30): the By store / By product / PO form switcher sat lower on the PO form, and each switch flickered and seemed to reload the whole page.
- **Cause:** the three views are separate routes and each drew its own header (the PO form had a taller one with an eyebrow and a paragraph), so the whole page, switcher included, was replaced on every switch. Going to the PO form even showed the Inventory skeleton, since it had no loading state of its own and fell back to /stock's.
- **Fix:** a route group `app/stock/(reconcile)/` with one layout (`ReconFrame`) that keeps the title, its ? explainer (per view) and the switcher mounted across all three. URLs are unchanged. Only the view below changes, fading up, with its own skeleton (new By product and PO form skeletons; the By store one no longer draws a header).
- **Switcher:** one highlight pill that slides (transform + width, 320ms strong ease-out) to the picked tab the moment you click, before the view loads. A CSS transition, so a second click mid-slide retargets from where it is; a quick By product then PO form doesn't bounce back. The month carries between By store and By product as before. Reduced motion: no slide.
- The PO form's description moved into the ? next to the title, like the other two views.

## Unreleased — Inventory filter colour-coded with explanations; Stores page refreshed (Nov 30)

Owner QA (Nov 30): the Inventory status filter was plain text, users didn't know what each filter showed, and the Stores restock note was too long to read.
- **Shared `SegmentedControl`** takes optional `dot` (status colour), `count` (tabular, separate from the label) and `hint` (a tooltip on hover or focus; after the first, moving along the row swaps them at once). Existing call sites are unchanged.
- **Inventory status filter**: Needs action amber, Out red, Healthy green, Not enough data grey, each with a one-line hint (e.g. Needs action = "Out of stock, under 10 days of stock left, or due to ship now. Start here.").
- **Stores**: the 3-line restock paragraph is now one line inside the leaderboard ("Coop restocks stores with a sale in the last 3 months (Jul to Sep 2026). The rest are paused. Override any store in the Restock column."; the override sentence only for admins). Its counts moved into the Stores tile as an on/paused bar.
- **Stores tiles** match Overview: icon chip, compact headline (₱382.8M; exact value on hover and for screen readers) and a sub-line (per-store average, % of gross).
- **Leaderboard**: restock filter is the colour-coded segmented control with hints, rounded search field (full width on phones), top-3 ranks get a badge. Skeleton updated to the new tiles.
- Decision: the tooltip hints live in the shared control, not per page, so any filter row can explain itself the same way.

## Unreleased — Light mode balanced with dark: readable secondary text, AA status inks, cards that lift (Nov 30)

Owner QA (Nov 30): light mode looked off next to dark. Measured both palettes (WCAG contrast, the bar the owner's dark/light guide sets: 4.5:1 for text). Dark mode was fine; light mode was not:
- **Secondary text** (labels, hints, sub-lines) was 3.1 to 3.7:1 in light vs 6.3 to 7.3:1 in dark: the washed-out look. `--muted-foreground` #8A857A → **#67625A**: 5.4:1 on the canvas, 6.0:1 on cards, 5.1:1 on muted fills.
- **Status inks as text**: amber 3.4 to 3.7:1 (failed AA) → **#8F5E0B** (5.0 to 5.6:1); green → **#336C4F** (5.5 to 6.2:1); red → **#A8412B** (5.5 to 6.1:1, also `--destructive`). Same hues, darker. Amber note text `--amber-fg` → #7F6420 (5.2:1 on its tint).
- **Elevation**: dark mode lifts surfaces with lighter fills; light mode had white cards on a near-white canvas (1.09) with a faint hairline (1.19). Canvas → **#F6F2EC** (a touch deeper), hairline `--border` → **#DAD2C5** (1.5:1 on cards), and a soft shadow (`--elev-1`) on the shared Card and every `border bg-card` surface, light mode only (dark sets it to an empty shadow). In the base layer and through `--tw-shadow`, so card rings, hover lifts and the return ring still work.
- Dark mode is unchanged.

## Unreleased — Every dropdown is Coop's own, not the browser's (Nov 30)

Owner QA (Nov 30): the Stores month picker opened the browser's own menu; every dropdown should use the styled one.
- **`NativeSelect` is now the app's styled select** (Base UI) with the same API as a `<select>` (`value`, `onChange(e)` with `e.target.value`, `<option>` children), so all its call sites switched at once: Stores month and the restock column, Restock store pickers (Run, Inputs, a product), Hit or miss filters, BAs month, the BA scorecard filters and forms, Orders month, a scan's Type / Status / Version, flag filters, user admin. The list is Coop's popover (scales in from the field, check on the chosen row, tabular numbers, scrolls when long), with keyboard and typeahead. The field keeps the width of its longest option, so it doesn't resize as the choice changes.
- **Every raw `<select>` moved to it too** (Zoomy: cohort builder, contacts, CRM, health report unlock, inventory line, Lazada city, spin leads, POS order editing, product controls, preferences, the admin filter select).
- No `<select>` is left in the app. Checked on Nichido Staging: Stores, Restock (Run, Inputs, Hit or miss), BAs, BA scorecard, Orders, Inventory, a scan board have no native select and no page errors; picking a month on Stores updates the page and the field keeps its width.

## Unreleased — Tabs glide: one tab bar for Restock, Flags and BAs, with a sliding indicator and a soft fade (Nov 30)

Owner QA (Nov 30): make the tabs more modern, and animate them so switching doesn't snap.
- **`UnderlineTabs`** (`components/analyst/underline-tabs.tsx`): one bar for a page's views. A single green indicator glides to the tab you pick (300ms, strong ease-out), at once on click, before a linked view has loaded, and it carries on from where it was when the new view mounts (kept a few seconds per bar), so it never jumps. A soft pill marks the tab under the pointer; every tab keeps the same weight, so labels don't shift; counts sit in tabular chips, tinted on the current tab.
- **Content fades up** a touch on each switch (`TabPanel` / `.tab-page`, 280ms; opacity only under reduced motion).
- **Restock:** Run, Inputs and Hit or miss now share one container and header (title size, spacing, tab bar position), so switching no longer shifts the title or the tabs (measured: the title stays at the same spot on all three).
- **Flags** (All flags, BA scorecard) and **BAs** (Scorecard, BA list) use the same bar.

## Unreleased — One pagination bar everywhere: page numbers on the right, a per-page picker, tabular numbers (Nov 30)

Owner QA (Nov 30): pagers sat left, centre or right depending on the page; every list should page the same way, with a 10 / 20 per page option (the Uploads tiles keep 12); numbers tabular so nothing jumps.
- **`PagerBar`** (`components/analyst/pager-bar.tsx`): on the left what you're seeing ("1 to 20 of 148 flags") and Per page (10, 20, 50, 100; 20 by default, remembered per list in this browser via `usePageSize`); on the right the page numbers (the segmented pager), always in the same place. Replaces Reconcile's own `Pager`, two private per-page pickers, and every loose `Pagination` + "Showing x to y" pair.
- **Nichido:** Flags, Inventory, Reconcile (By store and By product), Restock (Run, Inputs), Stores, BAs, SKU linking, a scan's pages. Reconcile's All stores view pages on the server, so it now reads `?size=` (10/20/50/100, 20 by default; was a fixed 25).
- **Zoomy:** BoxMe, Contacts, CRM, Inventory, Lazada, spin leads, lead contacts, events, rankings. Transactions pages on the server without a size parameter, so it gets the same bar without the picker.
- **Tiles keep their own size, no picker:** the Uploads tiles (12), the BA scorecard tiles (12), and the drop zone's page and store tiles. The Uploads list view is a table, so it takes the picker.
- **Tabular numbers:** the bar's numbers are tabular, and so is every table (`table { font-variant-numeric: tabular-nums }`), so columns don't shift as values change.

## Unreleased — Flags rows work, then slide away; the tile you came back to is marked with a rounded ring (Nov 30)

Owner QA (Nov 30): picking a price (or clearing a flag) cut the row off at once and the rows below jumped up; it should show it's processing, then slide up smoothly.
- **Process, then leave** (shared `useLeaving`): an action on a row first shows it working (`begin`): the row dims, its controls lock, a thin sweep runs along its foot (`RowProgress`), until the server answers, at least 450ms so a fast answer still reads as done. Then it leaves: it fades (180ms) and its height folds a beat later (300ms from 100ms), so the rows below glide up into the space. A failed action just stops working; nothing jumps. The refresh waits until the row has gone, so it can't cut the fold short.
- **Where:** Flags rows (Use / Keep a price, Clear, Clear all) and SKU linking rows (any decision that takes a row away).
- **Fix:** coming back from a tile on Flags marked it with the square row tint; the tile now carries `data-kept-tile` and its card radius, so it gets the rounded ring that settles around the card.

## Unreleased — Flags confirmations float on screen, bottom right (Nov 30)

Owner QA (Nov 30): picking a price or clearing a flag near the top of a long list said so at the very bottom of the page, out of sight. The Flags hub's toast was `fixed` but rendered inside the animated page wrapper, which turns fixed into "bottom of the page". It is now portalled to the body and floats bottom right on desktop (bottom centre above the phone tab bar), in the same place and look as every other toast (ToastStack): check icon, text, Undo, dismiss, 6s. Every other toast in the app already used ToastStack.

## Unreleased — Skeletons match their pages, sweep instead of blink, and never flash (Nov 30)

Owner QA (Nov 30): "most of our skeleton loaders don't align with the look of their actual pages"; "they flicker; give them a wipe so it feels premium".
- **One skeleton per page**, each drawn from the page's real layout (same container, header, columns, card heights), checked side by side against screenshots of the real page: Home/Overview, Uploads, a scan's board (new), page review, Flags hub, Inventory, Reconcile (new; it borrowed Inventory's), Restock (new; same), a product, Stores, BAs, SKU linking (`components/analyst/skeletons.tsx`). The old one-size skeleton was max-w-7xl on pages that are max-w-[112rem], so even the outline jumped.
- **A wipe, not a blink:** every bone shares one light gradient fixed to the viewport, so a single sweep crosses the whole layout every 1.8s (`.skel-bone`), soft in dark mode. Replaces `animate-pulse`.
- **No flash on fast pages:** the skeleton waits ~180ms, then fades in (`.skel-shell`; measured 0 at 150ms, 0.86 at 250ms, 1 by 330ms), so a quick navigation goes straight to the page.
- Reduced motion: no sweep; the delayed fade stays (opacity only). The generic skeleton (Zoomy pages) and the batch review skeleton use the same sweep and fade; the batch review one now has its page's width (max-w-[140rem]).
## Unreleased — Reconcile: no empty band under the filters, Back from a product returns to Reconcile as you left it; Restock's run date on Coop's calendar (Nov 30)

Owner QA (Nov 30).
- **Reconcile layout.** The "179 of 33,867 pairs need a step" figure was an item in the filters' wrapping row, so on most widths it fell to a line of its own, right-aligned over a wide empty gap. Controls and figure are now two columns: the pickers and recommendation pills wrap on the left, the figure sits beside them, centred. On a phone the figure is a full-width summary bar (figure first, arrow right). Both views (By store, By product).
- **Back from a product.** Opening a product from Reconcile now remembers the view (store, month, box, search, page) and the row; the product page's Back reads "Reconcile" and returns there with the scroll restored and the row marked (the same return trip Uploads and Flags use). From Inventory it is "Inventory" as before. By product kept its box, search, open product and page in memory only, so they now live in the URL (replaceState, never a Back step) and come back too.
- **Restock run date.** The browser's date box opened an unstyled system popup. Run, Inputs and a product's restock page now use a `DateField` on the app's own calendar (same look as the review's Period field): a tap on a day sets it and closes, with "Today" one tap away.

## Unreleased — "Month counted" and "How did this scan go?" on the Scan filed card (Nov 30)

P4 of the peak-end plan (same flag, `GOLDLINE_END_MOMENTS_COMPANIES`).
- **Month counted.** Owner rule (Nov 30, revised after a prod check): a month is counted when every store that had a BA assigned during it (`store_bas`) has a committed form for that month. Watsons sales cover ~300 stores (Aug 302, Sep 301 on prod) but only the ~4 BA stores send forms, so sales would have made it "4 of 302" forever. The Scan filed card shows the scan's main month: complete is a filled green band, "October is counted · Every store with a BA sent its form (4 of 4).", rising in after the tally (the rare, biggest moment); otherwise "October: 3 of 4 stores counted · Still to come: Robinsons Malolos." Checked on Nichido Staging: October 2 of 5 (473 and 5300 in; 2166, 854, 88 to come), September 4 of 4, matching SQL.
- **How did this scan go?** Smooth · Okay · Rough, one tap, under the tally. Saved per reviewer per scan (`scan_pulse`, p12, applied to Nichido Staging; prod in the release pass); a second tap changes it. The only direct measure of how a scan felt. Upsert checked on staging with a test reviewer, then removed.
- The card scrolls inside itself on short phones.
## Unreleased — Sign-in screen redesigned (Nov 30)

Owner: modernize Coop's login. Wide screens get two panes: the brand (wordmark, "The Brand Operating System", one line on what Coop does, and three small cards drawn in Coop's own style: units sold, stock by store, a price flag; illustrative only, no tenant's names or figures) and the sign-in (heading, the Google button as the one dark primary action, an invitation note). Phones get the sign-in column alone. Auth errors already land on /signin; they now say why ("That Google account doesn't have access to Coop yet…") instead of a silent bounce. Staggered rise on load; reduced motion skips it. Light and dark.

## Unreleased — Inventory: store and product line pickers are the searchable combobox (Nov 30)

Owner: the native store dropdown was a 325-row scroll. The shared `StorePicker` (Inventory, its product page, Actions) and the Inventory board's product line filter now use `SearchableSelect`: type a code or a name to narrow, same trigger height as the filters beside it.

## Unreleased — Start reviewing while a scan reads; a calm card for pages that didn't read; credits errors no longer hide as blanks (Nov 30)

P3 of the peak-end plan: take the worst moments out (the wait, and "couldn't read").
- **Start reviewing mid-read** (flag `GOLDLINE_END_MOMENTS_COMPANIES`): the Uploads reading card and the floating reading card get "Start reviewing" as soon as one page is read ("4 pages are read already. Start on them; the rest keep arriving."). It opens the earliest read page in the one-page review, which commits one page at a time, so it's safe while the rest reads (the later split into store forms moves committed pages along with their form). Committing the last read page while more are still reading says so ("3 more pages are still being read; reload this page to see them as they land."). The strip shows those pages as still reading.
- **Recovery card** (same flag): a page that didn't read shows a calm amber card instead of red: what happened in plain words, "Nothing is lost: the scan is saved, and nothing from this page was committed.", **Read it again**, and **Skip to the next page**. Out of credits reads "Coop can't read pages right now … Ask an admin to top it up; then re-read this page here."
- **Fix (not flagged): classify swallowed account errors.** `classifyPage` turned every error into an "unknown" page, so an out-of-credits or revoked key set real forms aside as if blank, with no word of why. Account-level errors (`isKeyLevelError`) now fail the read instead, so the page says "Automatic reading is paused (the AI account is out of credits)…" and can be re-read once topped up. Ordinary bad reads still degrade to "unknown" as before.

## Unreleased — Progress strip, "Halfway there", and "(Ready)" in the tab title (Nov 30)

P2 of the peak-end plan (same flag, `GOLDLINE_END_MOMENTS_COMPANIES`). The peaks along the way: the finish line in view, one marked milestone, and word when a scan is ready while you're elsewhere.
- **Progress strip** under "Page n of N" in the one-page review: one cell per page of the scan (or the store/BA scope), whatever the list filter. Committed pages are green, pages to review grey, set-aside pages faint, unreadable ones red, this page a taller ink tick; "12 of 52 done · 40 to go" beside it. Hover a cell for its page and state. No motion: it changes on every commit.
- **Handoff card:** "Commit and go to next page" now says "13 of 52 done · opening the next page", and its title reads "Page 26 of 98 committed. Halfway there" on the one commit that crosses halfway (scans of 4+ pages). The last page still ends on "Scan filed".
- **Scan ready in the background:** when a scan finishes reading while the tab is hidden, the tab title gets "(Ready)" until you come back. On the Uploads card while a scan reads, "Notify me when it's ready" asks the browser once (opt-in, owner decision Nov 30) and sends a notice when it's ready; the choice is kept in this browser. Hidden when the browser has notices blocked.

## Unreleased — Commit all can end on "Scan filed"; Flags has a cleared state (Nov 30)

P1 of the peak-end plan, continued (same flag, `GOLDLINE_END_MOMENTS_COMPANIES`).
- **Commit all:** most scans finish here, not page by page. When a run commits every form it tried and nothing in the scan is left to review, the dialog hands over to the same "Scan filed" card (new `scanFiledAction`, read-only, batch-level `scanFiledForBatch`). A run with a failed form keeps today's receipt, so the problem stays in view.
- **Flags, nothing to do:** the grey "Nothing to do. Every flag is handled." becomes a cleared state: a ticked clipboard (same paper drawing as the drop zone and "Scan filed"), "Nothing needs you", See handled (N) and Go to uploads. Filters on, or the Handled view, keep today's text.
- **Flags, a group emptied:** "All done here." becomes "{Group}: all clear" when you clear its last flag ("You handled every flag in this group. They are in Handled if you need them again."), or "All clear here" if you open it already empty.
- **Only your moment moves:** the card rises and the three ticks draw (about 0.6s) only when To do, or the open group, goes from something to nothing while the page is open. Arriving at an empty list shows it still. Static under reduced motion.

## Unreleased — Flags rows: colored prices, tooltips on every action, Open page jumps to the product (Nov 30)

Owner: more color so the next step is obvious, a hover explanation of what each button does, and Open page should guide to the product instead of only opening the page.
- A flag's reason has its numbers in full ink; on a band price flag the BA's price wears the green of "Use ₱X" and the printed price the outline of "Keep ₱Y", so the sentence points at the button that answers it.
- Tooltips on Use, Keep, Clear, Remark, Reopen and the open arrow say what happens before it's pressed ("Values this band at ₱180 a piece on this form… you can still change it on the page before you commit").
- Open page carries the product (`?item=CODE&row=N`, the mark's `row_index` now read); the review page scrolls to that row once, outlined, with the scan pointed at it, switching to All rows when the row isn't flagged. The form-batch redirect passes it on.

## Unreleased — "Scan filed": the last page of a scan ends on a moment, not a line of text (Nov 30)

P1 of the peak-end plan (owner decisions Nov 30: warm tone, real figures only, no "time saved" claim; Nichido only behind a flag). The end of a scan is what a reviewer remembers, and it used to be "Committed N inventory rows." under the commit button.
- When the page just committed was the scan's last one to review, `commitReview` returns the scan's tally (`scanFiled`) and the review shows a card instead of opening another page: the sheets drop into a tray, a "Counted" stamp presses down, and the figures count up: pages, committed, rows, stores, plus "You fixed N readings on this scan" (from `review_corrections`, this reviewer only) and how many pages were set aside or couldn't be read. Buttons: Open Reconcile (on the scan's main month) and Back to uploads.
- "The scan" is the whole drop: the batch the page came in plus batches split from it by store sorting. It's filed when no page is waiting for review or still being read (a re-read of a failed page counts as open) and at least one page was committed; an older open copy of a page that was committed since doesn't hold it up.
- Seen about once per scan, so it can take ~1.2s: transform and opacity only, a click on the card skips to the end, Escape or the backdrop closes it, reduced motion shows it finished. The host sits in the /uploads layout next to the commit handoff, so it survives the review remounting after the commit.
- Flag: `GOLDLINE_END_MOMENTS_COMPANIES=goldline` (on for staging, off for prod). Off = no extra reads after a commit and today's behaviour.
- Checked on Nichido Staging, read-only: a fully committed 5-page form gives 263 rows and 1 store (matches SQL); a piece of the 98-page drop gives no card (24 pages of that drop still open). 6 new tests.
## Unreleased — Flags: hover a tile to see what it means, with a real example (Nov 30)

Owner: Justin and his dad should know what each flag means at a glance. Hovering a tile (350 ms) opens a small card: one plain sentence on what the flag means (`KIND_MEANING`), then one real flag from their own forms (product, what Coop or the reviewer saw, store · page · BA; `sampleLine` prefers one with a reason and a known product), then the count and where it is. Clicking the tile still opens its list. Replaces the bare browser tooltip.

## Unreleased — Page review opens faster: next page preloaded, no whole-table rebuild after a commit (Nov 30)

P0 of the peak-end / Doherty plan (owner decisions Nov 30: speed first, judge by Vercel server timings, no Speed Insights yet). Prod baseline Nov 23 to 30: `/uploads/[id]` p95 1,406ms (p75 112ms), so the problem is the tail.
- **Cause of the tail:** the one-page review took its ‹ › neighbours and page picker from `listUploads`, the whole company's uploads table (2,266 rows on staging). Every commit expires that cache on purpose, so "Commit and go to next page" rebuilt the full list (about 3s cold, measured locally) to find two neighbours. New `listScanFiles(company, source)` reads only this scan's files with the six columns the stepper uses; always fresh, no cache. Same 25 links as before on a 30-page scan (diffed).
- **Waterfall:** the page ran ~10 reads one after another. The upload and its read now load together, and the duplicate check, review flags, addable products, committed snapshot, catalog/stores and the stepper inputs all start at once. Local A/B against Nichido Staging (median of 9): Per file review 0.99s to 0.76s, a page opened on its own 1.61s to 1.04s.
- **Next page preloaded:** once the review is idle it fetches the next page in full (`router.prefetch(next, {kind: 'full'})`); the arrow links alone only prefetch the loading skeleton. In a local production build › opens the next page with no server request; without it the click waits on a ~0.6s render. A commit still clears the router cache, so "Commit and go to next page" renders fresh (and now skips the table rebuild above).
- **Buttons answer the press:** `Button` scales to 0.97 on press (was a 1px nudge) and transitions only color, background, border, shadow, opacity and transform (was `transition: all`), 150ms ease-out; no scale under reduced motion. App-wide.
## Unreleased — Overview: "View all" categories no longer stretches the units chart (Nov 30)

Owner QA (prod): opening "View all 52" on Top categories made the shared grid row as tall as the full list, so the "Units sold, last 12 months" bars stretched down the page. Side by side (xl), the card now holds its height and the list scrolls inside it (faded last row); stacked below xl it grows as before. "Show top 5" scrolls back to the top.

## Unreleased — Flags: To do and Handled, in categories named for the job (Nov 30)

Owner: the Flags page mixed handled and unhandled flags. To do opens first (Hick's law); Handled is one switch away. Decision: once a page is reviewed and committed, its flags count as handled (review answers too); Coop's checks are raised on committed counts, so they live in Handled and still count on the BA scorecard (unchanged). Worked out on every read, no SQL; a reopen brings a page's flags back. Plan: `knowledge/tasks/2026-11-30-flags-todo-handled.md`.
- Categories: Prices to pick (blocks commit, the only tinted one), Counts don't add up, Stock vs POS sales, Hard to read, Damage and other, Worth knowing (collapsed in To do). Rows of a color rail, name, count and hint beside square tiles.
- Handled rows say how: Page committed, Price picked, Cleared, Resolved, Withdrawn by reopen.
- Drawer Flags count is To do without notes; a `gl-flags` cache tag refreshes it when a flag changes.
- Fix: Export CSV from the hub sent no status and left out closed flags; it now follows the view and adds a "Handled" column.

## Unreleased — A period that ends before it starts uses the form's half-month (Nov 29)

Owner QA (prod, Nov 20 scan page 7): the BA wrote "October-16-2026 to October-01-2026" and the review showed "Oct 16 to 1, 2026". A Nichido form covers the 1st to the 15th or the 16th to the month's end, so `fixInvertedPeriod` (inside `isoPeriod`) uses the start's cut-off: a start on the 16th or later runs to the month's end, a start on the 1st to the 15th; any other backwards pair is swapped. The review says so in amber: "Written as Oct 16 to Oct 1, which ends before it starts; using Oct 16 to 31 (a form covers the 1st to the 15th, or the 16th to the month's end)." No re-read needed: uncommitted pages get it on open. Batch and scan pages (which use `isoPeriod`) too.
- The header's "October-16-2026" / "Oct-01-26" shape (month name with hyphens) is now read too.
- 3 new tests. Verified on Nichido Staging on copies of the same page.

## Unreleased — Drawer in sections with live counts; jump to any page from "Page n of N" (Nov 29)

Owner decisions (Nov 29):
- **Drawer (company view)** in sections that follow the daily loop: Overview, then **WORK** (Uploads, Inventory, Restock, Orders) and **CHECK** (Flags, Reconcile: the forecast and insights pages, out of More). More holds SKU linking, BAs, Stores, Actions and Health; Settings is pinned to the bottom. The expanded rail shows small section labels; the collapsed rail shows thin dividers.
- **Live counts:** Uploads shows pages waiting for review; Flags shows open flags to act on (the hub's Needs you and Open tiers), red when any need you, with a tooltip ("12 open flags, 3 need you"). They load after the page shows (`/api/goldline/nav-badges`, cached a minute and dropped when uploads change) and refresh on navigation. The collapsed rail and phone bar show up to "9+".
- **Phone bar:** Uploads, Inventory, Flags, Reconcile, More (Overview, Restock, Orders and the rest are in the More sheet).
- **Page picker:** "Page 97 of 98" in the page review opens a picker: a "Go to page" box (Enter jumps; a page this list skips goes to the nearest) and a grid of every page in the same filter and store or BA scope as the arrows, colored by status (to review, committed, sales or blank), with counts. Jumps are links, so the unsaved-changes guard still asks first. `filePages` in `scan-file-nav.ts`.
- Verified on Nichido Staging (headless): the expanded and collapsed rail with counts, and on the 30-page Nov 20 scan, typing 5 + Enter jumped from page 29 to page 5.

## Unreleased — Review corrections log: every value a reviewer changed, kept for per-BA learning (Nov 29)

Owner ask: are review changes (handwritten numbers, price, date, store code, BA) logged, so Coop can later learn each BA's handwriting? They weren't: only the read and the committed result, with no who or when, and a reopen overwrote the read. Plan: `knowledge/tasks/2026-11-29-review-corrections-log.md`.
- **`review_corrections`** (Nichido, `p11`, additive, service role only): one row per change at commit (single page and batch), with the item, the field (the 5 count cells, `added_row`, `store_code`, `period_start`, `period_end`, `consultant`, `band_price`), what the reader saw, what was committed, the reader's confidence and alternative reading, the BA, store, period, page, form version, reviewer and time. A recommit replaces the page's rows; a reopen clears them; logging never fails a commit.
- **The first read is never lost:** reopen keeps it as `read_original` on the page's read, and corrections compare against it (`baselineOf`).
- **Header fields count only when the page read one** (pages 2 to 5 don't print the store or BA, so filling a blank isn't a misread). A blank count cell filled in counts (a missed number).
- **Backfill** (`p11b`): pages committed before this that still hold their first read. Staging: 57 pages → 1 cell (drawer 52 → 82), 3 store codes (654 → 854, 851 → 854, 2146 → 2166) and 28 BA spellings.
- Verified on Nichido Staging, p26: edit + commit logged HSGCC delivery (empty → 1, confidence 0.9, BA, store, period, page 2, V2); reopen kept `read_original` and cleared the rows; a recommit with no edits logged the same correction against the first read (not doubled, not lost); the page was restored afterwards. 5 tests.
- Not in this build (the plan's next step): the learning itself (per-BA digit confusion, a per-BA hint for the reader), once enough corrections are collected.
## Unreleased — Page review: point at the paper TOTAL, "Sept 16 to 31" is Sept 30, drafts + leave warning, floating commit bar, closest stores (Nov 29)

Owner QA, prod Oct 30 scan.
- **Point at the TOTAL:** hovering "Coop counted" or the paper TOTAL box draws the scan pointer on the form's TOTAL, estimated just under the last printed row (`totalBoxEstimate`; dashed, since it's an estimate).
- **Period past the month end:** "Sept 16 to 31" now reads as Sep 16 to 30 with an amber "Written as Sep 31; using the 30th, the month's last day." Before, the impossible 2026-09-31 passed the format check and the year snap turned it into the 28th. `isoPeriod` clamps an END past the month's last day (`endDayRead` keeps the written day); `firstIsoDate` only takes real dates; `snapPeriodYear` clamps to the month's last day instead of the 28th. Batch and scan pages get the clamp too. 3 new tests.
- **Drafts + leave warning:** every change (cells, resolved flags, added rows, and store, period or BA the reviewer changes) is kept as a draft in this browser (`gl-page-draft:<upload>`, the tested `review-draft` pack/unpack, tied to the reading). Coming back shows "Restored your changes from 9:29 PM, not committed yet · Discard them". With edits, leaving asks first: links and the Back arrow open "Leave without committing?" (Stay and finish / Leave page); a reload or closing the tab gets the browser's own prompt; the ← / → keys ask too. Commit drops the draft and lets the move to the next page through.
- **Floating commit bar:** while the commit bar is below the fold, a small bar floats at the bottom ("1 flagged row to resolve · Next flag · Commit and go to next page") and slides away once the real bar is in view.
- **Closest stores:** the store picker leads with known codes one digit off (or two digits swapped) when the code on the field isn't a known store ("87" → 88, 89, 82 · closest match), and with the store whose name matches what the form wrote; typing a code or name offers the same (`closestStoreCodes`, 3 tests).
- Verified on Nichido Staging (local state only): the pointer box at 71.7% on p29, the Other 87 store list, a draft saved → leave modal → reload restores the 7 → discard clears it, and the floating bar hides at the bottom.

## Unreleased — BA picker: every recorded BA, and no closest match across first names (Nov 29)

Owner QA (prod, Oct 30 page 82): typing "Vanessa Diumampo" offered "Marilyn Dumampo · closest match" (a misread that had been saved to the roster) and not Vanessa herself.
- **Every recorded BA is pickable:** `getCurrentBas` gains `roster` (every `bas` name, assigned to a store or not); the page review picker and the batch review list use it. `names` (BAs ever assigned to a store) still feeds the reader's hint, unchanged. Vanessa had no store assignment then, so she wasn't offered.
- **Closest match:** a name whose first name is unrelated (under 30% alike: Vanessa against Marilyn is about 14%) is never suggested, however alike the surname; same or near-same first names rank first; a misread first name ("Cirra" for "Carmie", about 33%, same surname) is still offered after them. 2 new tests.
- **Prod data (owner OK):** store 854's Jul 16 to 31 assignment moved from "Marilyn Dumampo" to "Vanessa Diumampo" (the forms for that period say Vanessa), and "Marilyn Dumampo" removed from the roster (no counts, flags or other assignments used it). Left as is: Aug 1 to 15 is assigned to Alexiana Balase while that period's forms (pp. 76 to 79) say Vanessa Diumampo.

## Unreleased — Inventory page shows a form's picked price, flagged, beside the catalog price (Nov 29)

Owner QA: a band price picked on the page review ("Use ₱150") was saved on the committed counts but the Inventory page still valued and showed the catalog price, so Justin and his dad couldn't see it.
- **Price column** (table and phone cards): when a store's latest count was committed at a picked price that differs from the catalog, the cell flags it in amber. One store: the form's price leads ("₱150", "Form price" tag, "catalog ₱368" under it). All stores: the catalog price leads, with "Form ₱150 · 1 store" (or "Form price · 3 stores" when they differ). The tooltip names each store and its price. Items without a pick show the catalog price as before.
- **Stock on hand / Delivered:** each store's stock is valued at its form price when it has one, else the catalog price. The summary adds an amber "N items at a form price" tag.
- Data: the board reads `inventory.extra` (`unit_price` is stamped at commit by `stampPickedPrices`); `BoardRow.formPrices`, `stockValue`, `deliveredValue`; `BoardSummary.formPriced`. 2 new tests.
- Prod today: 34 items at 1 store carry a picked price (e.g. USMLLC01 to 10 at ₱180, catalog ₱225).
- Verified on Nichido Staging with one temporary ₱150 pick on store 854 (restored to its original JSON null afterwards).

## Unreleased — Page review: compact top so the rows show on first open; paper TOTAL looks editable; version pill; no Flag n / N (Nov 29)

Owner QA: the paper TOTAL tile didn't read as editable, the Document card was so tall a first-time reviewer never saw the rows table, the version wasn't shown, and the "Flag – / 3" stepper made no sense.
- **Totals check** is one strip: "Totals check · Coop counted ₱6,648" (plain, read-only) and a real input for the paper TOTAL (border, pencil, "Type the paper TOTAL", dashed while empty, "✓ Saved" inside it), then one colored pill ("Not checked" / "✓ Matches" / "≠ ₱185 more"). The gap panel (cause, exact fixes, flagged note) appears only when the totals differ.
- **Confidence card** (page and batch review): score at 4xl instead of 6xl, a thinner bar, tighter padding, and the "reader's own estimate" sentence in the info icon's tooltip ("Reader's estimate"). Card gaps 7 → 5, and a doubled gap under the card removed.
- **Result:** at 1440×900 the first row starts at 788px (on screen); at 1280×800 the Rows heading is at 723px.
- **Colored notes:** "Year read as 2016; using 2026…" in amber with a calendar icon (Coop corrected something), the BA "This page reads …" note in blue with an info icon.
- **Version:** "Inventory form · V2 · page 5 of 5", with the version as a pill in its triage color ("V2?" when Coop couldn't confirm it).
- **Removed** the Flag n / N stepper from the Rows header (page and batch review); "N of M resolved" and "Review N flagged rows" stay.

## Unreleased — Totals check redesigned; a page whose paper TOTAL doesn't match is flagged (Nov 29)

Owner QA: "Off by ₱556: the page reads higher than the form" next to two unlabelled numbers was confusing.
- **Totals check** (page review): a titled section ("Does Coop's count add up to the TOTAL written on the form?") with two tiles, **Coop counted** (each count × its price) and **Paper TOTAL** (typed in place, "Saved with the page"), an = / ≠ between them, and one status pill: "Not checked yet", "✓ Matches the paper" or "₱556 more than the paper". When they differ, a panel says which way ("Coop counted ₱556 more than the BA's total"), the usual causes, and **the count changes that would close the gap exactly** (`gapFixes`: one row changed by up to 3, else two rows by up to 2; exact to the centavo; one per price, naming the other rows at that price, e.g. "TWC01151 (or TWC01152, TWC01153 +1) one fewer · ₱185"). Clicking one opens All rows and jumps to it.
- **Flag:** a committed page whose paper TOTAL is more than ₱1 from Coop's value of its committed counts (the committed price, else the catalog price) gets one page-level review mark, **"Paper total doesn't match"** (`kind 'total'`, reason "Paper TOTAL ₱129,870, Coop counted ₱130,426 (₱556 more than the paper)."), in the Flags hub ("Find the gap", Σ icon). Coop re-syncs it when the total is saved, on commit (single and batch) and on reopen; a match, a cleared total or a page back in review removes it. A review mark never counts against the BA.
- **SQL:** `p10_review_marks_total.sql` widens `review_marks.kind` with `'total'` (additive). Applied on Nichido Staging; prod needs it before this ships.
- Pure helpers in `src/goldline-total-check.ts` (tested); the sync is `src/goldline-total-mark.ts`.
- Verified on Nichido Staging, committed Oct 30 p98: an off total → pill, panel and an open mark in `review_marks`; a ₱185 gap → one fix chip that jumps to TWC01151; a matching total → "Matches the paper" and the mark removed; cleared afterwards (no `total` marks or `form_total` left).

## Unreleased — The total written on the form is saved with the page (Nov 29)

Owner QA (prod, Oct 30 scan page 79): the total typed into "Total written on the form" was gone after commit. It was only a live check in the browser and never saved anywhere, so every total typed before this release is lost (nothing to recover).
- **Saved now:** `form_total` on the page's read (`extractions.rows`, no schema change). It saves when the field loses focus or on Enter ("Saved with the page"), and again just before a commit. It can be filled in on a committed page too, since it's a reference beside Coop's ending value, not a count. Clearing the field removes it. A re-read keeps it; a reopen keeps it.
- **Unchanged:** the ending value is still counts × price; the written total only drives "✓ Reconciled" / "Off by ₱…". Counts, store, period, BA and band price picks were already saved.
- `setFormTotalAction`, `setExtractionFormTotal`, `parseWrittenTotal` (tested).
- Verified on Nichido Staging (in-review p29, committed p98): type, Enter, "Saved with the page", reload keeps "129,870"; cleared afterwards.

## Unreleased — BA picker suggests the closest recorded name (Nov 29)

Owner QA: when a reviewer doubts a BA's spelling, the picker should put the closest recorded name on top.
- **`closestBas(written, roster)`** (`src/goldline-ba.ts`, unit-tested): ranks only the recorded roster names by likeness on `baSlug` (case, dots, middle initials and "Ma." ignored), with a bonus for a matching surname and a prefix score for a partly typed name. At least 0.6 alike, at most 3, and never the same name back.
- **On open:** when the field's name isn't a recorded spelling (the reader's "Cirra M. Caridad"), the closest recorded names lead the list ("Carmie M. Caridad · closest · this store"), then this store's BA, then the roster.
- **While typing:** close matches the text filter would miss come first ("Leonisa Ramis" → "Leonisa Ramos · closest match"), then plain matches, then "Use “…” · new name". With no close match, "Use “…”" is first, as before.
- `SearchableSelect` gains an optional `suggest(query)`.

## Unreleased — BA is a real picker; store list stays readable; pickers focus their search (Nov 29)

Owner QA: the BA field's ▼ looked like a dropdown but was Chrome's datalist (an unstyled popup that only listed names matching what was already typed, so a filled field showed just itself). On pages like 71 (store not in the list, "Other" + code box) the store list was squeezed to the trigger's ~90px ("1 · CU…").
- **BA on the form:** the same searchable picker as Store. It opens with this store's BA first ("this store"), then the roster; typing filters; a name that isn't listed is offered as "Use “…” · new name" (Enter uses it). Clear selection empties it.
- **Pickers (`SearchableSelect`, used by Store, BA and the stock, supply, order and prize dialogs):** the panel is at least 20rem wide (kept on screen), the list is a little taller, and the search box now really gets focus on open. It was focused while the panel was still hidden for positioning, so typing went nowhere until you clicked into it. The store picker's "Other store code…" reads "Other" on its button.
- The BA wrapper is a div, not a label (a label hands focus back to the trigger on click).
- Verified on Nichido Staging (local state only): the Other-mode trigger is 90px and the panel 320px; the store search focuses and "megam" gives 3 stores; the BA list leads with "Carmie M. Caridad · this store"; typing a new name then Enter sets it.

## Unreleased — A committed page shows its flags as resolved (Nov 29)

Owner QA (prod, Oct 30 scan page 77): a committed page's Rows card still read "0 of 4 resolved", with "Needs review 4" and every flagged row tinted red, as if the page still needed work. Commit only goes through once every flag is answered, so a committed page now starts with all its flags resolved: the counter reads "✓ All 4 resolved", the tab reads "Flagged 4", flagged rows lose the red tint, and each shows a green "Resolved" next to its Flag button (read-only pages have no "Looks right" column). "All N resolved" also shows on a page in review once the last flag is answered. A reopened page still starts from its reviewed rows.

## Unreleased — Page review: "Reopening" shows progress, the calendar jumps to a month or year, and a commit says it landed (Nov 29)

Owner QA: after confirming Reopen nothing seemed to happen for a few seconds; reaching an older year in the Period calendar took a run of chevron clicks; "Commit and go to next page" flickered to a skeleton with no sign the commit had landed.
- **Reopen:** the dialog's button reads "Reopening…" while the server works. Once it closes, the green committed banner becomes **"Reopening for review…"** (spinner, "Taking its counts out of Inventory and bringing the read back.", a thin sweep along its bottom edge) until the page reloads in review.
- **Calendar (all five pickers that share it):** the month and the year in the header are buttons. The month opens a 3 x 4 month grid; the year opens a 12-year grid ending on this year (chevrons page by 12). Months or years wholly outside the allowed range are disabled. Picking a year keeps the month (or the nearest open one) and returns to the days.
- **Commit:** the button turns to **"Committed"** with a check. With a next page, a card covers the screen: a check that draws itself with one soft ring, "Page 26 of 30 committed", "58 rows into Store 88", then "Opening the next page" over a sweep. It stays across the navigation (new `/uploads` layout holding `CommitHandoffHost`) until the next page's review mounts (at least 0.9s so the check finishes), then fades. It also goes if the reviewer lands anywhere else, with a 15s fallback. A 6s fallback was tried first and was too short: a page took 6 to 9s locally, which brought the flicker back.
- Reduced motion: no draw, ring or sweep (static bar); fades only.
- Verified on Nichido Staging: committed and reopened pages 25 and 26 of the Nov 20 scan (both back in review, 0 inventory rows; they now show the "Reopened for review" note); the year grid reads 2015 to 2026 with 2026 selected; picking 2025 then March gives "Mar 1 to 15 / Mar 16 to 31".

## Unreleased — Uploads and the scan board: cards glide to their new spot (View Transitions) (Nov 27)

P2 of the row-removal plan (decided: View Transitions for multi-column grids, no new dependency).
- **Uploads:** after a scan or file is deleted (the confirm dialog stays; no Undo, decided), its tile or row fades and the tiles or rows after it glide into place right away. The refresh then confirms it from the server. It used to vanish on refresh and the 3-column grid jumped.
- **Scan board:** filing a store (inline picker or "Edit store" for a group) moves the form card out of "Needs a store". The board now keeps its layout until the refresh lands, then swaps inside a View Transition, so the card travels to its store's section and the others close the gap. Other refreshes swap at once as before.
- `leaving.ts` gains `viewTransition` (instant where unsupported or with reduced motion), `vtName` (a CSS-safe `view-transition-name` from any key) and `useHeldData` (hold data until an armed refresh, then swap it in a transition). Timing in `globals.css`: groups 260ms, fades 180ms, strong ease-out; none with reduced motion.
- Checked with a local test page and a fake refresh: the move starts as the data lands (~640ms after the click with a 600ms fake refresh) and ends ~300ms later; a deleted card fades; no transition runs with reduced motion. Not exercised on real staging data (filing re-splits batches and deletes are permanent).

## Unreleased — SKU links and the upload list: decided rows fade out, the rest slide up, Undo in a toast (Nov 27)

P1 of the row-removal plan.
- **SKU links:** approve, reject, link, unlink, decommission, bring back, and Undo from a row's history each move the row to another list. It used to vanish when the page reloaded. Now the "Approved" chip shows, then the row fades and folds (200ms) and the rows below slide up. The page reloads once the row is gone, and a toast repeats the confirmation with **Undo** (6s, `undoDecisionAction` on the logged decision; no dialog, since the decision was just made). Saving a remark or a note doesn't move the row, so it keeps the line above the list. "No units sold" rows stay put (they don't change list).
- **Upload list:** "Remove from the list" on a file row fades and folds the row, and focus moves to the next row's first control. No Undo (it only drops a finished, failed or cancelled entry from the list).
- **Batch review commit:** dropped from the plan. Committed pages stay as tabs with a check mark, so nothing jumps.
- Rows fold with `leaveRow` from `leaving.ts`; the padded content sits one level inside the folding wrapper so the height can reach zero, and `overflow-hidden` applies only while leaving, so pickers inside a row aren't clipped.

## Unreleased — Page review: removing an added row fades, slides and offers Undo (Nov 27)

From a UI tip the owner shared (The Glide Studio reel: "Fade the row, slide the rest up, offer undo."). Removing a product the reviewer had added made the row vanish and the rows below jump up, with no way back.
- **Now:** the row fades (150ms), the rows below glide up into its place (220ms, strong ease-out), focus moves to the next row, and a toast says "Removed 24HRTEEP" with **Undo** for 6 seconds. Undo puts the row back where it was, with its "Product written in" flag. Reduced motion: the row goes at once; Undo is still offered.
- **Shared code:** `components/analyst/leaving.ts`, taken from the Flags hub, which already did this: `useLeaving` (fading / hidden keys, now used by the Flags hub with no visual change), `leaveRow` (folds a block list item's height), and `useSlideUp` (a table row's height can't fold, so it measures the rows just before the change and glides each one from where it was; only when armed, so search and cell edits never animate).
- **Decided (row-removal plan, Nov 27):** Uploads deletes keep their confirm dialog and get no Undo (they are permanent, and the dialog lists any committed data they remove); multi-column grids (Uploads tiles, Triage cards) will use View Transitions; the Undo window is the standard 6s toast. Next: SKU link approve/reject, the upload queue, batch review commit, then the grids.

## Unreleased — BA names: your typed spelling wins, Fix spelling on the BAs page, scan-wide spelling; committed pages show what was committed (Nov 29)

Owner QA on the Oct 30 scan, store 854: one BA ("Vanessa Diomampo") read 17 ways over 25 pages (Diampo, Dumampo, Diamampo, Dumaog, ...). The BA is read from the same 300 dpi header crops as the store and period, plus the roster hint, so resolution is not the gap. Three causes:
- **The first committed spelling locked in.** The roster learned "Vanessa Diampo" from one Nov 27 commit; learning never replaces a spelling (`baId`), and at commit a typed name that is the same person was swapped back to the roster's (`resolveFormBa`). A reviewer's correction could not stick. **Decided: the typed name wins.** The review sends `baTyped` when the BA field was changed; `adoptTypedBa` saves it as typed and, when exactly one roster BA is the same person under another spelling (`typedBaPlan`), renames that BA everywhere (roles that see every store; a store-scoped role's spelling is saved on its form only). The commit note says "BA list updated: Vanessa Diampo is now Vanessa Diomampo, on every saved form."
- **No way to fix a spelling.** **Decided: Fix spelling on the BAs page** (beside Change): renames the BA on the list, every saved count and Coop's checks, one transaction (`rename_ba`, `p9_rename_ba.sql`); refuses a name another BA already has. Roles that see every store only.
- **One form's 5 pages chose the spelling.** **Decided: the scan-wide common spelling.** `formConsultants` now votes the winner's spelling over every reading of that person across the store's pages in the scan (Diomampo 6 of 25), not just the form's.
- **A committed page showed the read, not what was committed** (a corrected BA looked unsaved). **Decided: every committed field shows** what was saved: store, period and BA from its Inventory rows (`committedSnapshotFor` + consultant) and each row's committed counts over the read (the Reopen restore, read-only).
- Prod data fixed by hand Nov 29 (owner OK): roster "Vanessa Diampo" renamed to "Vanessa Diomampo" with her 241 counts and 87 checks. Still to check: a July store 854 page committed under "Marilyn Dumampo", and one under store "8554" (71 counts).
- SQL: `p9_rename_ba.sql` applied on Nichido Staging (dry run rolled back: 545 counts and 1 check renamed, a duplicate name refused). Prod with the release.

## Unreleased — Page review: the year follows the scan; Period is one field with Coop's own calendar (Nov 27)

Owner QA: most reviewed pages read the period year wrong ("July 16 to 31, 2026" read as 07/16/2024). Prod: 39 of 112 dated pages (Oct 30 21/67, Nov 20 Part 1 12/25, Part 2 6/20) read 2016, 2020, 2021, 2022, 2024 or 2025; month and day were right. The header is already read from 300 dpi crops (#835), so resolution was not the gap: the scan board snapped those years to the scan's main year (`reconcileYears`) but the page review prefilled the raw read.
- **Decided: use the scan's year and say so.** `scanPeriodYear` (the year most pages of the page's drop read) + `snapPeriodYear` move a misread year in the review prefill, with "Year read as 2024; using 2026 like the rest of this scan." under Period. Applies at once to every uncommitted page; no re-read. A reopened page keeps its committed period.
- **Decided: one Period field with the app's range calendar** instead of two browser date boxes (Chrome's popup can't be styled). The field reads "Sep 16 to 30, 2026" (`periodLabel`), opens the same calendar the Transactions filter uses, and offers the month's two cut-offs ("Sep 1 to 15", "Sep 16 to 30", `halfMonths`) one tap away; a finished pick sets both dates and closes. `Calendar` reports the month on screen (`onMonthChange`, optional).
- Layout: Store | Period | BA in one row from ~42rem of card, two columns from ~32rem, one below.
- Already committed with a wrong year on prod: 5 forms (366 counts, mostly store 2166; one under store code "W. Gaisano"). **Decided: the owner reopens them in Coop** (Reopen for review) and corrects them.

## Unreleased — Page review: a calmer Store / period / BA block; "Looks right" keeps your place (Nov 27)

Owner QA on the page review:
- **Store, period and BA** sat in one bottom-aligned row: the BA hint pushed its label above the others, the fields kept their content widths, and a narrow card wrapped them unevenly. Now a grid sized by the card (container query), not the window: one column when narrow, **Store | BA over Period start | Period end** from about 32rem, every label top-aligned, fields full-width at 40px, the hint under its own field. The grey "Coop read Store …" line sits under the heading; the amber store warning stays under the fields and stacks text over its button when narrow. The store picker gets a `fill` mode for grid cells (other uses unchanged).
- **"Looks right" sent you back to the top** when a band price flag was open above: the next flag was the first open one on the page, and a price flag is only answered by picking a price. Now it is the next open flag below the row you answered (`nextOpenFlag`), wrapping to the top only when none is left below.

## Unreleased — Reopen a committed page for review (Nov 27)

A committed page was read-only; the only way back was to delete it (losing the read, the price picks and the store/BA fixes, and paying for a new read), and Coop's checks from that commit stayed on the BA as "resolved". Now the committed banner has **Reopen for review**.
- **Who (decided):** anyone who can commit, within their stores, **behind a confirmation dialog** that says what changes, read from the server: how many counts leave Inventory, for which store and period, how many of Coop's checks close, and any counts that now come from another page (those stay).
- **What comes back (decided):** commit writes the reviewed counts to `inventory` only, so the reopen first restores the read from them (`restoreCommitted`): each row gets its committed cells (Legacy's own counts too), a product the reviewer added comes back as an added row, and the header takes the committed store, period and BA. Price picks and marks ride along. Committed rows are marked `reviewed` and start answered. No new read. The page shows "Reopened for review by … on …".
- **One transaction** (`reopen_upload`, `p8_reopen.sql`): the page must still be committed (row lock); its counts leave Inventory; the read takes the restored page; both go back to review.
- **Checks (decided):** a check from the reopened page that stops firing closes as **`withdrawn`** (new status), which the BA scorecard and the BA drill-down skip; the Flags hub lists it under Cleared with why. Other checks that stop firing still resolve and still count. Re-committing re-runs the checks, so a real problem opens again (a withdrawn check reopens like a resolved one).
- Re-commit from the page's own review. A page from a form already committed with "Commit all" stays out of Commit all (that form's batch is closed).
- SQL: `p8_reopen.sql` applied on **Nichido Staging** Nov 27 (dry run in a rolled-back transaction: 43 counts out, page and read back in review, a second reopen refused). Prod with the release.
- Plan: `knowledge/tasks/2026-11-27-reopen-flare-band-wording.md` (W3).

## Unreleased — Band price buttons say they price the whole band (Nov 27)

QA on the prod Oct 30 scan: "Use ₱180 / Keep ₱225 · For this form only" sits on the band's first row (USMLLC01), so it read as a choice for that one cell. The pick prices every row of the band (`pickedPrices` covers `band.codes`).
- **Decided (owner): say "whole band".** The button reads "Use ₱180 for all 10" ("for both" for two rows, plain for one) and the line beside it "Applies to the whole band, this form only." (`pickPaperPriceLabel`, `BAND_PICK_SCOPE`).
- Also decided the same day: a band kept at the printed price **never puts a point on the BA** (it stays a review mark). The BA's sums were right at their own price (36 × ₱180 = ₱6,480; 57 × ₱199 = ₱11,343); revisit only if Nichido says such prices are not allowed.
- Plan: `knowledge/tasks/2026-11-27-reopen-flare-band-wording.md` (W2).

## Unreleased — Individual Flare is a printed row on V1 page 5 (Nov 27)

On the prod Oct 30 scan, page 21 (store 5300) showed "Individual Flare 3125 Black" as "Handwritten row not on the template · Product written in", blocking commit. It is printed: some V1 page 5 prints carry an `INDIVIDUAL FLARE` band (₱238, `ELIF3125B · 3125 (black)`, O/S printed) between Elise Lashes and Feather Lite. The V1 reference copy, and so the template, did not.
- **Decided (owner): add it to the template**, rather than a general backstop for rows printed on another version's page. Seen on stores 5300 and 296 (Oct 30 p21, p32, p40; Nov 20 Part 1 p28); not on other V1 copies (2166 and others) or any V2 copy, so it is an **optional** row: a "PRINTED ON: some copies" marker in `INV_FORM_V1_PAGE5.xlsx`, `"optional": true` in the generated template.
- The anchored read (both prompts) marks it "(SOME COPIES ONLY)": report it only when printed. `fitOptionalRows` (in `mapAnchoredOutput`) drops an optional row the read did not report, so copies without it get no blank "kept blank for review" row, and moves an extra naming it (by code or printed name) onto the printed row, so copies with it get no "Product written in".
- `printed-os`: `ELIF3125B` is printed O/S on V1 page 5 too, so its O/S stays a quiet note.
- Real write-ins stay flagged: Oct 30 p50, p56, p62 ("Raspberry Float" handwritten under Pink Champagne).
- Plan: `knowledge/tasks/2026-11-27-reopen-flare-band-wording.md` (W1 of 3; band wording and Reopen for review follow).

## Unreleased — Uploads tiles count "need a store" the way the board files pages; one period per form (Nov 26)

After v1.30.0 on prod the Uploads tile for "[PART 2] … Nov 20 scan" said 13 pages need a store while the scan board had filed 8 of them under the store their own form read: the tile (and Commit all's "what's missing") checked each page alone.
- `storesFromForm` rebuilds each scan's physical forms (same `inheritFormStores`, batches kept apart so a re-upload is its own scan) and `pageNeed` treats a page that takes its form's store as having one.
- **One period per form:** a page that read no period takes the one most of its form's pages read (a tie fills nothing). Without it, pages that gained a store moved from "need a store" to "need a date"; on the board they also land in the right form instead of a "No period read" one.
- Staging, the two Nov 20 scans: Part 1 18 store + 1 date → 8 store + 0 date; Part 2 12 store → 0 and 0. The 8 left are forms with no code written on any page.

## Unreleased — BA roster learns without duplicates, and feeds the reader (flagged, Nov 26)

Coop's BA roster comes only from the forms (decided Oct 27): a reviewer's saved or committed BA name joins it (`learnFormBa`), never a raw read. Two gaps:
- **Duplicates:** a name counted as known only on an exact match (case and dots aside), so each spelling became a new BA. Staging's roster holds 8 names for 4 people (Leonisa Ramos / RAMOR, Rhea Mae P. Bermil / RHEA MAE BERMIL / Hrea Mae Bernil, Ma. Sofia / Jofia C. Lucero). `sameBaPerson`: the same once case, dots and middle initials are ignored, or the same first name with a small slip in the rest (the board's rule). Used when matching a written name (`matchBa`), adding to the roster (`baId`) and recording a store's BA. **Decided: the first name must match exactly**, so "Maria Santos" and "Marie Santos" stay two people; first-name misreads (Jofia/Sofia, Hrea/Rhea) still need a reviewer.
- **The roster never reached the reader.** Behind `GOLDLINE_BA_HINT_COMPANIES`, the classify call gets the roster (one spelling per person, `distinctBas`, at most 200) as a dictionary for the handwritten BA name: use the exact spelling when the handwriting clearly is that person, else transcribe what is written. Each committed form makes later reads better. Read logs record `baHint` (names sent).

## Unreleased — One BA name per form (Nov 26)

The header crops (#835) already read the BA from the sharp 300 dpi header: on the Nov 26 test, BA names missing fell from 9 pages to 3 and Pulilan's "Elaiza Mae V. Caleon" went from 0 to 4 of 5 exact. Handwriting still reads one person differently per page ("Cherry Mae P. Baluco / Balisco / Bacoo / Dimusco / Dalusco"), so each page's review showed its own spelling and forms split under several BA names.
- `formConsultants`: within each physical form (the same `formRuns` as the store fill), names cluster as on the board (`reconcileBaNames`, first-name fold) and the cluster most pages read wins. Its spelling: the registry's when known, else the normalized name most pages wrote, a tie going to the reading closest to the others (`agreedSpelling`; never just the longest, which picked "Nanette Vadpacagia" over "Saladaga").
- Pages in that cluster, pages with no BA, and pages whose "BA" is a word of the form's store registry name (a field read into the wrong slot, "Walter Plaridel") take the agreed name. A page naming someone else keeps its own; two pages must agree before anything changes.
- **Decided: compare against the store's registry name, not the read store name** (the reader swapped the two fields on one page). Applied on the scan board, the form split and the page review, where the BA field notes what the page itself read.
- Test run: 30 pages changed; every form's pages now read one name (Elaiza Mae V. Caleon, Flordeliza G. Tipay, Chen T. Alesna, Ortega, Connilyn, Cherry Mae P. Baluco, ...). Ties without a registry entry stay a judgment call (Saralaga vs Saladaga).

## Unreleased — Pages take the store from their own form (Nov 26)

"Lee Plaza Dipolog" wrote its code (1325) on page 1 only. Pages 2 to 5 read no code, and the name check, with only "Dipolog" to go on (the registry calls it LEE PLAZA CITY CENTR), suggested the wrong store, 2596 CITY MALL DIPOLOG. The registry has location data for 5 of 326 stores, so the fix uses the scan instead.
- `inheritFormStores`: in scan position order, a run of one scan's pages whose printed page number keeps rising on the same version is one physical form. When exactly one sure code (exact, corrected, confirmed) appears in it, pages with no code, an unmatched code, or a code whose written name points at that same store take it (status `from_form`, "Store from the form", undoable on the page review).
- **Decided: the form's code beats a guess from the name; a real code is never overwritten;** two different sure codes in one form fill nothing and flag "Stores differ in one form".
- Applied on the scan board, the per-page review and the form split that feeds Commit all, all live, so pages already read get it.
- On the "Header crops test Nov 26" run (65 pages): 23 pages filled, every one the right store (Lee Plaza 4, Malolos 4, Plaridel 4, San Fernando 4, Gaisano Surigao 3, Maria Cristina 2, Lanang 1, Veranza 1), no conflicts.

## Unreleased — Sharp header crops for the store code (flagged, Nov 26)

The classifier reads the handwritten header (store code, store name, period, BA) off a ~90 dpi page, so codes came back misread or blank (2414 as 2494/2419, 481 as 81, 1216 as 121, 317 blank). Behind `GOLDLINE_HEADER_CROP_COMPANIES`, the classify call also gets 300 dpi crops of the page's top and bottom edges (the bottom turned upright, since many scans are upside down) and is told to read the header from them.
- **Measured before building** (55 inventory pages of the Nov 26 staging run, same prompt with and without crops): store code right on **24 vs 15** pages (Pulilan 5/5 vs 2/5, Lanang 5/5 vs 2/5, Tarlac 5/5 vs 4/5), at **~6.4k more input tokens per page** (+0.35M input, −9.5k output over 55 pages), estimated **+$1.6 per 98-page scan**. Pages with no code written (SM San Fernando) still rely on the name match.
- **Decided (owner):** ship flagged, turn on for staging, and measure the real cost on a re-upload before any prod decision. Each read log records `headerCrops: true|false` for the comparison.

## Unreleased — Upload panel keeps every scan of a multi-scan upload (Nov 26)

Dropping two scans showed only the second ("Scan2026-11-20_115129.pdf, 30 pages") once it started: each scan's server batch replaced the panel's list, while the first kept reading unseen. The panel now keeps a compact row per earlier scan ("Scan 1 of 2 · 30 of 35 read · 5 set aside", Open), polled until it settles; the heading says "2 scans" and the status line names the scan the full row is for.

## Unreleased — Store name matching tolerates handwriting (65-page staging run, Nov 26)

The 65-page run after #831 showed the name check needs exact whole words: "Rob Malolos" got ROB PLACE SANTIAGO (wrong; 1334 ROBINSONS PLACE MALO), and code 1296 (a real store) beside "Ma. Christina Rocitas" (296 MARIA CRISTINA ROSIT) went unflagged.
- `suggestStore` now matches a registry name cut at 20 characters by the start of the written word ("MALO" starts "Malolos"), expands abbreviations the same way on both sides ("Rob", "Ma.", "Sta."), and lets a 5+ letter word pass within one typo (two on 8+).
- **Decided: rarity is counted on the written word** (how many stores it matches), not the registry string; a cut fragment like "SANT" is unique as text but "Santa" matches many. Branch numbers ("PABLO2") match exactly only, cut fragments need 4+ letters, only a name's true last word counts as cut, and Santa/Santo are filler.
- Checked on every store name read on Staging (463 names, 326 stores): 35 new suggestions (Malolos, Maria Cristina, Veranza ... right), 21 dropped (mostly old guesses that were wrong or ties, e.g. "SM Sta Maria" → Maria Cristina), 27 automatic corrections of which 26 are right and 1 can't be confirmed (2146 "W. Gaisano Mall Dipolog" → 2596; the old matcher did the same). The 1296/296 case is now flagged.

## Unreleased — QA Nov 26: store code by name, version check, relabelled columns flagged

Plan `knowledge/tasks/2026-11-26-qa-store-version-relabel-fixes.md`. Staging only; prod on ask.
- **Store code checked against the store name.** 2414 (SM Center Pulilan) was read as 2944, 2410, 2494 and 2140, each time beside a correctly read name, and the code-only snap left it "ambiguous" with nothing shown. `snapStoreWithName`: a code that isn't a store snaps to the store the written name points at when it is at most 2 edits away (auto-corrected, flagged, undoable); a real code is never overridden, and a nearby store the name disagrees with is `name_mismatch` (flagged). Used by the read, the board's regrouping and the page review (re-checked live, so pages read before this get it with no backfill). **Decided (user):** auto-correct and flag, not suggest only.
- **Store doubt is visible.** The page review shows an amber note beside Store ("Coop read 2944 … so Coop used that", Undo) instead of "Coop read Store 2944", and the doubt is a page "Take a look" mark in the Flags hub.
- **Form version check fixed (p30 V1/V2 flip).** The Delivery-column locator had `max_tokens: 500` and the model's thinking used all of it on faint pages (QA p30, 4 of 4: no answer), so the page fell back to the classifier's 0.6 guess. Cap now 4000 (billed on use); the locator also reads the printed column numbers (V1 numbers six data columns, V2 five with Delivery apart), which stay legible when the header words don't, and wins over a misread Delivery header. Validated on 8 staging pages (both p30 copies now V2, 6 known V1/V2 unchanged). One retry when empty, the locator's answer is in the read log, and a page nothing proves is flagged "Form version unsure" (note + mark).
- **No locator retry on Legacy pages** (follow-up): the first staging re-read showed every Legacy page retrying, since Legacy never gives a V1/V2 answer.
- **Relabelled columns flagged on Legacy (FYI).** "Columns changed" was only asked of the anchored V1/V2 read. The Legacy and free V1/V2 reads now ask for `headers_written_over`, and a Legacy page whose sums show Stockroom / Drawer / Selling use is flagged even if the handwriting isn't caught. Review shows the printed header under each Legacy column ("Printed: Beginning Inventory"). **Decided (user):** relabelled headers only, FYI tone.
## 2026-11-27 — Ask Coop logs which Anthropic key and workspace it sends

PROD chat failed after moving to an org-scoped key, and nobody could see what reached the SDK: Vercel had
`COOP_ANTHROPIC_WORKSPACE_ID`, a name no code reads (the route reads `ANTHROPIC_API_KEY` + `ANTHROPIC_WORKSPACE_ID`).
The chat route now logs one `chat_anthropic_config` line per request: a key fingerprint (first 10 + last 6 chars,
never the key), its length, and the `anthropic-workspace-id` it sends (or null). The workspace id is not a secret.

## Unreleased — PawSport filter on Event leads (RET-18 P1b)

Owner 2026-11-26 ("i think dapat meron"): Event leads showed a PawSport chip but could not list who has one. Plan `knowledge/tasks/2026-11-25-pawsport-data-in-coop.md`, slice P1b.
- **Filter PawSport: All / Has · n / None · n / Can't tell · n** beside Status on `/customers/leads`. It combines with every other filter, resets the page, and the CSV and Copy buttons follow it; Status and PawSport each count over the other's choice.
- **Decided: Can't tell, never None, when we can't know.** Shopify unread or cut off, or a lead with no usable email or mobile (Instagram-only, most booth leads) reads Can't tell. None = has an email or mobile, Shopify read in full, no holder matches. When Shopify is unread the filter is disabled ("Unavailable") and counts as All, like the Website CRM.
- **Reuse:** the Website CRM's helpers in `src/pawsport.ts` gain an optional `matchable` argument on `pawsportState`, `pawsportMatchable` and `countPawsportStates` (the CRM view now uses it too); the page passes the read status as the Website CRM page does.
## 2026-11-26 — Uploads: each tile says what the file is (Inventory form, Watsons sales, Sales export, Mixed), and the Type filter uses the same words

- **Owner ask:** "show here if the file is a csv, a pdf, or mix; better wordings could be Inventory Form, Watsons Sales", then "add those kind of filters too".
- **Tile:** every Uploads tile now leads its tag row with the drop's type: the same color-coded format badge the drop zone uses (PDF violet, XLS red, CSV green) plus the name in words. A drop holding more than one kind of file reads **Mixed**, with a badge per format. Unfilled, so it never competes with the status tags.
- **Filter:** the Type filter options are now Inventory form, Watsons sales, Sales export and **Mixed** (new). In Grouped view the type is matched per drop, so a mixed drop shows whole under Mixed and under each kind it holds. In All files, Mixed lists the files of mixed drops. The flat list's type column uses the same words.
- **Code:** `UploadGroup.kinds`, `dropTypeOf`, `dropMatchesType`, `DROP_TYPE_LABEL` in `src/goldline-upload-groups.ts` (pure, tested); `DropTypeChip` in `components/analyst/uploads-view.tsx`.

## 2026-11-26 — Flags hub: Back from a flagged page returns to Flags, named; flags colored by what to do

Owner QA on staging (#826): opening a flag's page showed "Back to uploads" and went to Uploads. It should go back to the Flags view it came from, with a dynamic label, and the same for the other ways out. And color, so it is easier to see what a flag is about and what needs doing.

- **Back returns to the flags view you left.** "Open page" from a flags list now goes to `/uploads/<id>?from=flags` and remembers the list's URL (tile and page), scroll, the row and the tile's name (`leaveList` takes an optional label; `ReturnEntry.label`, parsed and capped at 80, tested). The page's back link reads **"Back to Price written"** (or whichever tile), lands on the same tile, page and scroll with the row marked, and steps back through history when the list is right behind (`NamedReturnLink`, built on `ReturnLink`). The browser's own Back does the same.
- **Other ways out keep the trip:** the page strip (pages 1 to 5) and "the whole batch" link carry `?from=flags`, and a needs-review form page that redirects to its batch review passes it on; the batch review's breadcrumb then says "Back to <tile>" instead of the scan. Opened any other way, both pages keep "Back to uploads" / the scan, as before. A new tab with `?from=flags` but no remembered list says "Back to Flags" and goes to `/flags`.
- Verified in a browser: open "Count at 0 or below", page 3, Open page shows "Back to Count at 0 or below"; the link and the browser's Back both land on page 3 at the same scroll.
- **One color per kind of flag, with what to do** (`kindMeta` / `lineMeta` in `src/goldline-flag-hub.ts`, tested). Checks use the BA scorecard's cause colors (Padding red, Incorrect total amber, Messy handwriting blue); Needs you is red; Damage amber; notes, written-in products and relabelled columns neutral; Cleared green. Each tile's icon takes the color and shows a "what to do" pill (Pick the price, Confirm it sold out, Fix the total, Log the damage, Read the note, ...); the list header repeats it with the scorecard cause; every row leads with its own pill. A sales gap is split by direction: POS sold more than the counts show is red "Check the ending" (padding), the other way amber "Find where it went". A dot carries the color and the words carry the meaning, so color is never the only cue. Info is a slate blue (`--flag-info`), so it never reads as the brand green.
- Tiles no longer print stores and pages (that moved to the list header and the tile's tooltip), so the pill fits.

## 2026-11-26 — Flags hub: square tiles first, a tile opens its flags in place, paged

Owner QA on staging (P0, #822): the All flags list was too long, and the Needs you rows were heavy (four stacked lines each, the store and "Price written" repeated on every row). Asked for square tiles first, one per category; clicking one shows its flags on the same page, with Back working properly, pagination on long lists, and a more modern, aesthetic row.

- **Tiles first.** One square tile per kind of flag within its tier (`hubTiles` in `src/goldline-flag-hub.ts`, tested): icon, one big number, the kind, and how many stores and pages. Needs you, Open, For your information and Cleared sit side by side and wrap, so the whole overview fits about one screen. Needs you tiles are the only tinted ones; For your information and Cleared are quieter (no fill, softer number). Cleared is one tile for every kind. The kind chips and collapsed sections are gone.
- **A tile opens in place.** Same page, a real Back step: `?kind=<tier>.<kind>` is pushed with the existing `useDrillIn`, so the browser's Back (or "All flags") returns to the tiles with the tile you came from marked. Opening lands at the top.
- **Paged, 25 a page,** with the shared segmented pager. The page sits in the URL (`?p=`, replaced, not pushed), so "Open page" then Back lands on the same page, a deep link to page 3 opens page 3, and a new filter starts at page 1. Verified: open, page 2, Back, Forward; deep link p=3, Open page, Back.
- **One compact row per flag:** product with the reason under it (a check's own sentence, or the reader's or reviewer's note), store in title case with page and scan, BA with month, then actions in a fixed column so every row lines up. Use and Keep a band price are one segmented control; Open page is an icon button. Phones stack the same row.
- **No Clear all on Needs you:** clearing an unanswered price would skip the decision it asks for. Other tiles keep Clear all with an inline confirm and Undo.

## 2026-11-26 — Flags hub P0: every flag in one place, what needs you first (behind GOLDLINE_FLAGS_HUB)

Owner (Nov 26): "This Flags page only shows flags against BAs. We want a page to see all the flags Nichido-wide (flags from review, from OCR, from BAs, etc.)", and it should feel premium: aesthetic-usability, Hick's law, Von Restorff, room to breathe. Plan with the decisions: `knowledge/tasks/2026-11-26-nichido-flags-hub.md`. This is P0 of five: checks and review flags only, no schema.

- **`/flags` becomes a hub with two tabs** when `GOLDLINE_FLAGS_HUB=1`: **All flags** (opens first) and **BA scorecard** (`?view=ba`, today's tiles, unchanged, Run checks moves to the hub header). Each tab reads only what it shows, so All flags no longer pays for the scorecard's form vs. sales coverage. `/flags/review` redirects to All flags with its filters. Switch off = both pages exactly as before.
- **Four tiers, one line each flag** (`src/goldline-flag-hub.ts`, tested): **Needs you**, the only tinted surface, holds an unanswered band price or a "can't read" mark on a page still in review; **Open**, grouped by kind (Count at 0 or below, Row doesn't add up, Damage written, ...), five lines a group until Show all; **For your information** (notes, relabelled columns, products written in) and **Cleared and resolved**, both collapsed. A check is never in Needs you and never clearable: it always counts against the BA (Oct 26).
- **Answer in place:** Use or Keep a band's price (same two prices as the review page), Clear a review flag with a 5 s Undo, Clear all on a kind (confirm inline, Undo restores all), Reopen a cleared one, and a Remark on a check inline (it still counts). Every line keeps Open page. New actions `reopenMarkAction` and `setMarksAction` (bulk, every page scope-checked) in `app/uploads/review-marks-actions.ts`.
- **Grouped lines lead with the reason:** a check says what Coop saw ("Drawer 10 + selling area 5 = 15, but the ending says 5"), reusing the scorecard's `explain`; a mark shows the reader's or reviewer's note. `flagLines` now also returns the mark or check id, its kind, the page's status, a check's details and, for an open price flag on a page in review, the band.
- **Hick's law:** month, store and Raised by as pills plus search; kind chips show the top five, the rest behind "+N more" (a chosen kind always stays visible); at most one contextual action per line plus Open page. Filters sit in the URL via `replaceState` (no server round trip per keystroke), and Export CSV takes the same filters.
- **Motion:** a cleared line fades and collapses in 200 ms (strong ease-out), the remark editor opens with `grid-template-rows`, the toast rises 8 px; tabs switch instantly. Reduced motion drops the movement.
- Checked on Nichido Staging: 394 open (53 band prices in Needs you, 170 open, 171 for your information); Clear then Undo round-trips in the database; 1440, 390 (no sideways scroll) and dark mode.

## Unreleased — Ask Coop reads PawSport and the team's contact status (RET-18 P2)

Ask Coop could not answer "which PawSport holders haven't we contacted?" or "who replied this week?": the contact log (RET-17) and PawSport (P1) were page-only. Plan `knowledge/tasks/2026-11-25-pawsport-data-in-coop.md`, slice P2.
- **One read, two tools:** a new server seam `app/api/chat/people-seam.ts` reuses the Website CRM page's reads (contact log, Same person links, PawSport holders; the log's note and author never leave it). `src/chat/contacts/status.ts` turns them into the same four columns everywhere: `contact_status`, `team_last_contacted` (PH day), `replied`, `pawsport` (yes / no / unknown).
- **`list_crm_customers`** gains `contact_status`, `has_pawsport`, `contacted_since` filters and the columns; the **`contacts`** tool gains **mode people** (everyone, or one source: website / booth / lazada) with the same filters, and its list_leads / find / overlap rows carry the columns too.
- **Decided: "contacted" = logged by the team** (RET-17 D1). Automated emails (cart reminder, Leave a review email, …) never count; they stay in the existing `last_contacted` / `emails_sent` columns. The log keeps no reply time, so "replied this week" = a replied contact logged this week (`contacted_since`).
- **Unknown is never "never":** an unreadable (or pre-SQL, for someone without an email) log reads `unknown`, never `not_contacted`; Shopify unread or a cut-off list reads PawSport `unknown`, never `no`; an unknown person matches only the "unknown" filter.
- **D3 identity rule:** the yes/no and the holder total ("Shopify has N PawSport holders in all") are for everyone; the passport number and pet (`pawsport_detail`) only for viewers on `EXPLORE_ALLOWED_EMAILS` (the contacts tool is allowlist-only; `list_crm_customers` adds the column only for them).
- **Review fixes:** a draft after a filtered list takes the same filters, so per_lead row numbers and template recipients are that list's (the filter now lives in `selectLeads`); unread Same person links turn every would-be "not contacted" into unknown (contacted / replied stay); Ask Coop's PawSport read starts beside the CRM reads and has its own 12 s budget, then reads unknown with a note (the pages are unchanged); with `contacted_since`, "contacted" includes those who replied; `contacted_since` must be a real day and is refused with not_contacted / unknown; a no-match answer names every unread source.
- **Drawer chips:** "Not contacted yet" and "PawSport holders not contacted yet". Skill topic `contacts.md`: PawSport = pet passport = raffle entry, status words, unknown is not never. Prompt budgets re-recorded (explore skill 7,724 tokens, cached Explore prompt 14,556).

## 2026-11-26 — Reconcile: Reco pills say what they are, with a hover card

Owner: the A to D pills were bare letters, so you couldn't tell what they meant.

- Each pill is now a coloured dot, 1 to 3 words and the count: **Retire**, **Accounting**, **Watsons audit**, **Add to form** (was A, B, C, D). Same on the pinned bar.
- Hover or focus a pill (250 ms wait) for a card: the Reco letter and who acts (so Syl's A to D still reads), the full name, the step, and how many lines are in it. Moving along the row swaps cards at once with no re-animation; it scales in from the pill and fades out faster. Reduced motion drops the scale.
- To fit the row on one line at 1440: the store picker is 17rem (was 20rem) and the count reads "of 33,961 pairs need a step".

## 2026-11-26 — Reconcile: the table is above the fold (Hick's Law + Von Restorff on the page top)

Owner: too much stood between the pickers and the table, which is the point of the page. Kept the Recommendations grid as is; everything above it is now one control row and one quiet line.

- **Header**: "Reconcile" plus a ? that holds the explainer (was eyebrow, a long title and a two-line description). Tabs unchanged.
- **Control row**: store and month pickers (no labels above them, their icons say it), Syl's Reco A to D as small letter pills (label and owner on hover; was four big cards that repeated the grid), and the count that needs a step. That count is the only coloured figure up top (Von Restorff); pressing it scrolls to the table.
- **Context line**: PO form and its product count with Update, "Forms from 4 of 299 stores", unlinked SKU units with Link SKUs, and a "33,194 can't tell yet" toggle. The reason chips and their fixes open under it on demand (and stay open while the table shows Can't tell yet). Was a banner plus a separate chip row. A missing PO form keeps its warning banner.
- **Spacing**: 32px between sections (was 24px), 16px inside the top block.
- By product gets the same top. `RecoStrip` and `CoverageNote` are gone; `RecoPills`, `NeedsStepStat`, `ReconHeader` and `ReconContext` live in `audit-shared.tsx`, and the pinned bar uses `RecoPills` too.
- Measured at 1440 wide: the table starts at 674px from the top (was 965px), so its first rows show without scrolling.

## 2026-11-26 — PawSport on the Website CRM and Event leads (RET-18 P1)

PawSports live only in Shopify (customer metafield `custom.pet_passport` + tags), so Coop could not say who holds one. Plan `knowledge/tasks/2026-11-25-pawsport-data-in-coop.md`.
- **Decided (D1 = A): read Shopify through the CRM's existing read-only door** (`POST /api/shopify/query`, the read token, server-side), reusing Ask Coop's `postShopify` client: no new Shopify app, no new secret, no copy of the data. One fixed query walks ALL customers (no tag search, so a holder whose tag is missing is still found), 100 a page, at most 10 pages (~209 on PROD = 3); a cut-off list (page cap, or more pages but no cursor) marks misses Unknown and the filter shows their count. Cached 10 minutes, refreshed by the page's Refresh; a failed read is not cached.
- **Decided (D2): a holder is a metafield with a number;** the tag is the fallback (tagged but no or unreadable metafield = holder with no number, plus a warning; bad JSON never breaks the page). Route: `pawsport-qr` = QR, `join-now` = Form, neither = Account.
- **Website CRM:** a **PawSport** column (number, pet, QR / Form / Account chip), a **PawSport: All / Has / None** filter with counts, and a profile line "PawSport ZMY26-… · Mimi (cat) · joined via QR, Nov 12". Matched on the server by Shopify id, then email, then mobile (RET-17 rules: one phone with two different emails is two people).
- **Event leads:** a **PawSport** chip on a lead who is the same person as a holder (RET-17 `samePerson`).
- **Unknown is never "None":** when Shopify can't be read the column says "Unavailable", the filter is disabled (and a filter chosen earlier stops applying) and the profile says "PawSport unavailable". Only each person's passport reaches the browser, never the holders' emails or phones.
- Not in this change: Ask Coop reading PawSport (P2).
## 2026-11-26 — Uploads filters: themed dropdowns, one date-range pill, a Filters button that animates

Ask: the Uploads filter dropdowns looked dated (the OS-drawn select menu and two mm/dd/yyyy boxes), and the Filters button just snapped the row in and out.

- **`components/ui/filter-select.tsx`** (new, Base UI Select): a pill trigger that tints when it holds anything but "All …", a popup that scales in from the trigger, a check on the picked option, colored dots for status (needs review amber, committed green, failed red…). Reusable for other list filters.
- **`components/analyst/date-range-filter.tsx`** (new): one "Any date" pill in place of From/To boxes. Opens the existing range calendar with Today, Last 7 days, Last 30 days and This month; picking the last day applies it, "Just Nov 25" applies a single day; an × clears it. Reads as "Nov 20 to Nov 25, 2026".
- **Filters button**: pressed look while open, the icon turns and goes green, a count badge pops in when filters are on, press scales slightly. The row slides open to its real height (grid rows 0fr to 1fr) and the controls rise in one after another; it stays mounted but inert when shut. Before, any active filter kept the row stuck open; now the button always toggles it and the badge shows what's on. "Clear all" resets every filter. Reduced motion drops the movement.
- **Phone fix** (already broken on staging): the Files toolbar didn't wrap, so the Grouped / All files switch sat off-screen at 390px; the card header's grid column also stretched to its widest row. Both wrap now.

## 2026-11-25 — Overview trend: each month is its own link, Stores gets a month filter

Ask: the Units sold bars should react one at a time on hover, and each bar should open Stores already filtered to that month. Before, the whole card was one link to all-time Stores, and Stores had no month filter at all (its "current period" was every month on file).

- **Trend bars** (`app/overview/page.tsx`): each loaded month is a link to `/stores?month=YYYY-MM&sort=units`. Hover or focus a bar and it fills in, its figure rises in, its month label lights up, and the other months fade back (pointer devices only, so touch never sticks). Press scales the bar a touch; reduced motion drops the movement. Months not loaded stay dashed and aren't links. The card itself is no longer one link (links can't nest); its footer keeps "Units by store, all months" and a "Pick a month to see its stores." hint.
- **Stores month filter** (`app/stores/page.tsx`, `goldline-stores-view.tsx`): a Month picker (All months + each month with sales) in the header; `?month=` drives it. The subtitle names the month; the tiles and leaderboard show that month's totals. The restock rule's 3-month window still reads from the latest loaded month, not the picked one. An unknown month falls back to all months.
- **SQL** `supabase/nichido/f2h_sales_by_store_month.sql` (additive, two read functions): `sales_by_store(company, start, end)` sums the s5 per-store totals (~300 rows decrypted, ~0.45 s, cached per sales version) with SKU counts from plain columns; `sales_store_months(company)` lists months with sales, nothing decrypted. **Applied to Nichido Staging; not on Prod yet.** Without it the picker hides and Stores shows all months, so the app is safe to ship ahead of the SQL. Checked: June 2026 totals 236,832 units, the same as the trend bar.
## 2026-11-25 — "O/S" printed on the form is a note, not a count; band price flags tuned; one click for every paper price on a page

A full 98-page staging upload ("Oct scan · band prices + O/S") was audited against the scans after #808 and #809.

- **O/S is printed by Nichido, not written by BAs.** Every "O/S" on the Oct scan is typeset on the form, on the same rows of every store's copy (Legacy p.3 24HRMESGDE, 24HRMESGM, LEL091; V1/V2 p.4 six accessories; and so on). #809 read 116 of them as 0 and flagged them, and store 5300 counted 11 under one. Now a printed O/S leaves the row as the BA filled it, is never flagged, drops the reader's O/S remark, and shows a quiet "O/S printed on the form". Printed rows come from a fixed list per form version and page (`src/printed-os.ts`), so it doesn't rely on the reader telling print from handwriting. An O/S on any other row (one a BA wrote) still reads as 0 in its cell, as decided.
- **Band price flags tuned.**
  - A total that is a whole number of pieces at the printed price no longer offers a new price. That's a count misread: Elise Lashes ₱4,522 = 19 x ₱238, read as 17 pieces, was offered "₱266".
  - A band with nothing on hand is never flagged, because there's nothing to value.
  - Prices with centavos show two places (₱158.40, ₱213.75).
  - On V1/V2, the older "Family total on paper …" note no longer repeats on a band that reconciles at the paper's price.
- **"Use the paper prices on all N"**: stores 473 and 5300 write about 20% off on most bands (up to 9 flags a page). When two or more bands on a page are open, a bar above the rows lists them and one click picks the paper's price for all of them, for this form only (`setBandPricesAction`, one write). Each band can still be changed on its own.
- The condensed confidence bar now shows the same flagged count as Needs review.

## 2026-11-25 — Event leads: log a contact for any lead, status first (RET-17)

Syl's list: see who we have / haven't contacted or who replied, log a contact by hand, edit "when I last talked to them". 604 of 744 booth leads gave only an Instagram handle, so the email-only contact log couldn't record them.
- **Contact log takes email, Instagram or mobile, plus "They replied" and a "When" day** (default today, never future). SQL `supabase/customer_contacts_lead_keys.sql` (applied on Staging 2026-11-25; PROD pending). Until it runs, email logging still works and Instagram / mobile logging says "not set up".
- **Decided: "Contacted" means logged by the team.** Automated emails (cart reminder, Leave a review email, …) never set the status.
- **One person, one status:** same email, same Instagram handle, a Same person link, or the same mobile, but a mobile never joins two people with different emails (household phones), and a contact logged only by mobile never attaches to someone who has an email.
- **Unknown is never "Not contacted":** an unreadable log, or the pre-SQL log for someone without an email, reads Unknown.
- **Event leads page:** Status chip first, Log right after the name on every row with a key, Status filter with counts, **Not contacted yet (N)**, copy IG handles / emails / mobiles, CSV with status, last contacted and replied.
- **Website CRM:** clicking **Last contacted** opens the Log dialog for that person on a chosen day (Syl: "can I edit when I last talked to them"). A wrong entry is fixed by deleting your own entry and logging again; automated emails stay read-only.
- Not in this change: the merged timeline (lead contacts on the Website CRM profile), the "auto" label on Last contacted, Ask Coop status.

## 2026-11-25 — "O/S" on the form is read as 0 in its cell, and an O/S-only row is flagged once

QA (SM San Pablo, Legacy page 3): 24HRMESGDE, 24HRMESGM and LEL091 have "O/S" (out of stock) written in the Drawer column. Coop only said so in the reader's note, left the counts blank (so Reconcile said "Can't tell yet"), and the rows sat at 90%, out of Needs review. They were only flagged before by accident: the codes weren't on the reader's list for that page, so it marked them 50%.

Decided Nov 25: O/S makes **that cell 0**, tagged O/S, and the row's other counts stand (Drawer O/S + Stockroom 5 ends at 5). A row with O/S and nothing else **ends at 0**. O/S and a number in one cell: the **number wins** and the row is flagged. A row whose only entry is O/S goes to **Needs review once**.

- Where O/S was written comes from the reader's note on Legacy and free reads ("O/S written in Delivery", "delivery cell O/S", "O/S written, no counts"), mapped by the page's column use: on a Legacy page filled as Stockroom / Drawer / Selling, printed Delivery is Drawer. Template (V1/V2) reads get per-cell flags `os_stockroom` to `os_ending` in the reader's optional flags (with the reader-notes switch, on for staging). The Legacy prompt now asks for "O/S in <column>". Logic in `src/out-of-stock.ts`, tested on the notes the reader actually wrote.
- The review shows **O/S** inside the cell while it holds that 0. At commit, rows still at 0 in their O/S cells keep `inventory.extra.out_of_stock = 1`.
- O/S rows count wherever rows to check are counted. The confidence card now says the same number as Needs review (it counted low confidence only, so band, O/S and history flags were missing from "Review N flagged rows").
- A test locks the five QA names to the printed Legacy page 3 (Double Espresso, Macchiato, TO1 - Black (Quick dry), LIQUID EYELINER SMALL (Black), EASY GLIDE LIQUID EYELINER 3ml (black)). Those were already fixed by #685, #686 and #694.
- Older pages only get this when re-read.

## 2026-11-25 — A band priced differently on the paper gets one flag, and the reviewer picks the price

QA (SM San Pablo, Legacy page 2): the ULTRA STAY MATTE LIQUID LIP COLOR band prints ₱225, the BA wrote 180 beside it and totalled the band at ₱6,480 (36 pcs x 180). Coop valued it at ₱8,100 and said nothing. The reader already returned the band totals and written prices, but the band check only spoke on a mismatch, and here the numbers agree at the written price (or, when the 180 wasn't read, 6,480 isn't whole pieces at ₱225, so the band was skipped). Band totals weren't saved, and V1/V2 written prices only reached the read log.

- **Every read saves its bands** (`extractions.rows.bands`): each heading band's paper total, written price, printed price and pieces. A band is flagged when a written price differs from the printed one, or when no price was read but the paper total only works at another whole price within 0.25x to 2x of the printed one (`src/band-prices.ts`, Legacy and V1/V2 anchored reads).
- **One flag per band**, on its first row: one item in Needs review, rows untouched. It also writes a reader mark of the new kind **Price written** (`review_marks`, migration `supabase/nichido/p7_review_marks_price.sql`, applied on Nichido Staging), so it shows in Every flag and the per-store CSV. It runs on every read, not behind the reader-notes switch.
- **The reviewer picks the price for this form**: "Use ₱180" or "Keep ₱225" on the band's first row, with the paper total against Coop's. Only those two prices are accepted (`setBandPriceAction`); the catalog never changes. The pick is saved on the page's read, clears the mark, and Change takes it back. A picked band shows "₱180 · printed ₱225" and "Paper ₱6,480" on its heading, and the page's ending value uses it.
- **At commit** a picked price is stamped on the band's rows (`inventory.extra.unit_price`), single-page and batch commits alike. Unanswered, the form commits at the printed price and the flag stays open; Commit all lists it with the other rows nobody has checked.
- Older pages only get this when re-read (their band totals were never saved).

## 2026-11-25 — "Review request" is now called "Leave a review email"

Owner: "Leave a Review email hindi review request". It is the automatic email the website sends after an order is fulfilled, asking the customer to leave a review; nobody on the team sends it. Renamed everywhere it shows (Website CRM columns and CSV, customer profile and timeline, "Last contacted" kind, Ask Coop's column labels and tool text). Data keys (`review_request`, `reviewRequestSentAt`) are unchanged.

## 2026-11-25 — Scan page list and Reconcile: a condensed header and filters follow the scroll

Owner QA on staging: deep in a scan's Per file list, the scan's name and the Type / Status / Version filters scroll away. Now, once the full filters pass under the app header, a slim bar pins below it with the scan's name, the page count, the same three filters as compact selects (with counts) and Top. It is zero height in the flow (nothing shifts when it appears), out of the tab order while hidden, fades in 150ms, and uses the same URL-backed filters as the chips, so both always agree. Per store and Per BA views unchanged.

Same on **Reconcile** (owner ask): once the Reco tiles and grid pass under the header, the bar shows the store and month, the Reco A to D letters with counts (they filter like the tiles), what the table shows with its count, and Top. One shared component, `components/analyst/sticky-bar.tsx` (`StickyBar`, `useStuckSentinel`, `TopButton`).

## 2026-11-25 — Review: the Flag button shows only when it can be wanted

Owner QA on staging: a Flag button on every row of the review grid is noise (Hick's law). A row's Flag button now shows only on hover, keyboard focus in the row, the row pointed at on the scan, or a phone row being edited, and always on a row that already has a flag (tinted). Hidden buttons keep their space, so the count columns don't shift. Flag page in the header is unchanged.

## 2026-11-25 — Every flag with its page and row, and a per-store flag CSV (NICH-43 §3, §4)

Syl (Nov 25): "if there's a flag, can I see the page and row where it was flagged and why, which store, which BA", and "export all SKUs that need flagging per store". Built as one list for both kinds of flag: the BA scorecard's checks and the review flags (reader and reviewer, #799/#801).

- **`/flags/review` "Every flag, page and row"**, linked from the Flags header. One line per flag: the scan page ("Page 11 of 98" and the scan's name), the row (product and item code, or Whole page), why, who raised it (Coop check, Reader, Reviewer) with the reviewer's note, store, BA and month, and a link to open the page. Filters: store, month, source, open or closed, and search; kept in the URL.
- **CSV** with the same filters (`/api/goldline/flag-lines-export`): pick a store for that store's file, or every store sorted by store.
- Store, period and BA are joined live from the page's form and read header (a page's store is often set after it was flagged). A store-limited role sees only its stores, and never a review flag whose store isn't known yet.
- Staging: 166 flags listed (the existing checks), CSV matches.

## 2026-11-25 — Reader sets review flags: notes, Damage, relabelled columns, written-in rows (NICH-36, flagged off)

Syl (Nov 25): flag BA notes and revisions, "Damage" written in a count, and relabelled columns with the file, page and row, without capturing the note's text. Decided with the user: the reader detects them and reviewers can add or clear flags by hand (#799). Behind `GOLDLINE_READ_MARKS=1`; **off by default, byte-identical read when off**.

- **P1 anchored read (V1/V2) and Legacy read:** one optional per-row `flags` list (`note`, `damage`). It is left out on a clean row, so it costs no output there. A Damage cell is left blank, never a guessed number. In the anchored schema, `flags` comes after the counts (the row is read, then judged). The anchored read also returns a required page-level `headers_written_over`. A flagged row goes to review (confidence capped at 0.6, or 0.5 for Damage) with a plain note ("“Damage” written in a count, left blank").
- **After a read is saved** (inline, batch poller, or a reused earlier read), the page's reader flags are replaced: Note or revision and Damage per row; Product written in for each off-template hand-written row the read already returns as `extras`; Columns changed for the page when headers were written over. Reviewer flags are never touched. A failure only logs; it never fails the read.
- **Not covered:** the original non-P1 anchored read and the free V1/V2 read (unresolved version) are unchanged. Legacy pages are not auto-flagged Columns changed: about 96% of Legacy rows are filled as Stockroom/Drawer/Selling and #685 already files them by arithmetic, so the flag would be on nearly every Legacy page.
- Tests pin the switch (off = no field, no prompt lines) and the schema budget (24 optional / 16 union params) for P1 + unsure + marks and for Legacy + marks.

## 2026-11-25 — Add product row on the inventory review (NICH-42)

Syl (Nov 25): BAs hand-write products onto the form between the printed rows (e.g. "P.Glow" under Creamy Glow), and the review had no way to count them. Decided with the user: build Add product row now.

- **"Add product"** beside the row search on both review screens (one page and the batch stepper), while the page can still be committed. A picker lists the catalog (visible, not retired), opening on the product lines already on the page; search by code or name. The new row joins the page with blank counts under its printed heading, the view switches to All and focuses its first cell.
- **Guards:** a product already on the page can't be added twice. One printed on another page of the same form version shows "Printed on page N" and a warning, because inventory is one count per store, product and period, so committing both replaces one.
- Each added row is flagged **"Product written in"** (a review flag, `added_row`), so the reports list it with its page and row. Removing an added row clears that flag. Added rows commit with the page like printed rows; Commit all from the scan board commits what the reader read, so an added row needs the page's own Commit.
- The batch review's saved draft now keeps added rows (`added` on a draft page); older drafts restore as before.

## 2026-11-25 — Review flags: flag a row or a page on the inventory review (NICH-42)

Syl (Nov 25): BAs write notes and revisions on the form, write "Damage" in Ending, relabel the printed columns, and some numbers can't be read. "Flag" them with the file, page and row, never capture the note text, and for an unreadable number flag instead of guessing. Decided with the user: these are **review flags, separate from the BA scorecard** (public.flags); they never add BA points.

- **New `review_marks` table** (Nichido, `supabase/nichido/p6_review_marks.sql`, applied on Staging): one mark per page (upload), row (item code, or none for the whole page), kind and source. Kinds: Can't read the number, Note or revision, Damage written, Columns changed (page), Product written in (for Add row, later), Other. Source is the reviewer now, the reader later (NICH-36). Clearing keeps who and when; flagging again reopens. Keyed by page, not batch or store, because batches re-split and stores are set after reading; reports join them live.
- **Flag button on every row and "Flag page"** on both review screens (one page and the batch stepper), with the flags as amber pills under the row. One dialog: pick what to look at, optional note (required for Other), clear existing flags. A flag never changes a count, never blocks commit, and works on a committed page.
- The batch review keeps every page's flags in one provider, so stepping between pages keeps them without a reload.
- No new "rows flagged" count on the header: this screen already uses "flag" for low-confidence rows (the navigator), so the review flags show only as the button and the pills.

## 2026-11-25 — Commit all asks only for what Coop can't know

QA: after Commit all, "Nov 24 Test Run" still had 24 pages and the tile said they "need a store". Checked on Staging: most had a store, but either a misread year or no store form to commit through. Sorting only peels off forms of two or more pages, so a lone page (including one whose store was just picked in Commit all) stayed in the upload's leftover pile and never committed.

- **Strays are filed automatically.** A form whose registry store was read and that has a date (the board's year correction applied, as on the cards) but isn't in a store form gets one of its own on commit (`fileFormPages` / `fileFormAction`), then commits with the rest. The confirm lists them under "Sorted into store forms on commit", noting a corrected year.
- **Picked stores use the same path,** so a one-page form with a picked store now commits too (before, it stayed in the leftover pile).
- **Set aside** on each Needs a store row, for a page with nothing to file (a nearly blank sheet): it leaves the review queue (`setAsidePages`). A row with no date read offers only Set aside.
- **Needs a date** lists forms with a store but no date, to set from the board.
- **Tiles say what is missing:** "15 pages need a store · 2 need a date" (`pageNeed`: no registry store to snap to, or no date; a page Commit all can file needs nothing).

On "Nov 24 Test Run" (Staging, 24 pages left): 6 filed automatically, 15 need a store, 2 need a date, 1 mixed with another form.
## 2026-11-25 — Reconcile: Reco A to D tiles and a by-SKU Reco C report (NICH-43 §1, §2)

Syl asked (Nov 25) to see how many lines need Reco A (retire, sell through), B (flag for accounting), C (Watsons to audit) and D (update the Nichido inventory form), and for a report of every SKU under Reco C. Decided with the user: A = Retire, sell through; B = Send to accounting; **C = both Watsons-owned boxes** (Watsons to audit + Report to Watsons, on the PO form or not); D = Add to form. Check delivery, Flag to retire and Keep stay as boxes only.

- **Four Reco tiles above the notebook grid** (`RecoStrip`), each a filter like a box (`?reco=A..D`); picking C lights both Watsons boxes. A letter follows the line's own recommendation, so a sold-out line ("Restock", "Flag to retire") is in no letter (`recoLetterOf`, `summary.letters`).
- **By SKU download** next to CSV on the every-store view: one line per product with its recommendations, store count, store codes and totals (`skuLines`, `?by=sku` on `/api/goldline/audit-export`). With Reco C picked, that is Syl's Reco C report.
- Staging Sept 2026, every store: A 1 · B 2 · C 207 · D 0; the Reco C by-SKU file lists 114 SKUs.
- Plan for the rest (review marks, manual flag, Add row, flag drill-down, per-store flag export): `knowledge/tasks/2026-11-25-review-marks-and-reco-reports.md`.

## 2026-11-25 — Commit all means all: pick stores in the confirm, whole-upload plan, tiles say why

QA: after Commit all, "Nov 24 Test Run" still read Partly committed. Expected: Commit all commits every form, reviewed or not. Checked on Staging: 39 of the 43 pages left had **no store** (none read, or a code not in the store list) and 4 were San Pablo Sep 16 to 30, whose page 9 was read as **2020**, so the board split it off its batch and Commit all never offered it. The 28 "issues" are sales sheets and blank backs, set aside on purpose.

- **Needs a store, inside Commit all.** Every store-less form is listed with a store search. A store is pre-filled only when the name read off the form clearly points at one registry store (rare words only, ties suggest nothing; `src/store-suggest.ts`, tested on real registry names), tagged "Suggested". Left empty, the form stays for later. On commit the picked stores are saved first (same path as Confirm store), the upload is re-read, and the new store forms commit in the same pass.
- **The plan covers the whole upload,** found by its batches (`batchFamily`), not by how the board grouped pages, so a misread year no longer drops a form. Already-committed batches are left out of the confirm.
- **Unchecked rows are included by default** (the box starts ticked; untick to leave them for review).
- **Tiles say why:** "Partly committed · 39 pages need a store". A page needs a store when it is still to review in a batch with no store (`needs_store` from `listUploads`, `needsStore` per tile).

## 2026-11-25 — Ask Coop: a list of people with a date shows as a table, not a trend chart

Owner asked "Who are the latest linked match on website and event leads customers?" and got an area chart of "Links by Linked on" (5, 5, 5 over "Nov 25" ×5). The rows were one per person, and the view picker treated the linked-on time as a period to plot. Decided: when a text column has a different value on every row (a name, email or handle per row), the rows are people or records, so a time column beside it is *when*, not a trend, and the answer is the table (`isEntityListing` in `src/chat/recommend-view.ts`). Checked on staging, the same bug showed as a bar per receipt id for "latest offline sales" (the time came back as text), so the rule also counts two columns that differ on every row (an id and a time, a name and an email). A time series split by a repeating category (week × channel) still draws, and an explicit chart ask is still honoured. The table is titled by its columns ("Order id, Sold at and Total"), not "explore". A date the SQL typed as text ("2026-11-03 16:32") counts as a date, so an id plus a sale time is a list even when several sales share a minute.

## 2026-11-25 — Commit all: a success screen you can see, and committed tiles

QA: after Commit all on "Nov 24 Test Run" (7 forms, 27 pages went in) it "didn't feel committed". Cause: the page refresh after the last form unmounted the button (nothing left to commit) and with it the dialog, and the refresh also reset the dialog to its confirm step. So the success step never showed.

- **The dialog stays mounted** (it hides only its button when nothing is left) and reads its forms when it opens, not on every refresh. Its success step lists each committed form with its rows, with **Open Reconcile** (on the month most of them count) and **Done**. Closing leaves a toast: "Committed 7 forms · N rows. Inventory and Reconcile have them now." with Open Reconcile.
- **Uploads tiles show it.** Once any page of a drop is committed, the tile's icon becomes a ring filling with the committed share of its pages (a solid check when every page is in) and the date line says **Partly committed** or **Committed**. The count pills stay as they were.
## 2026-11-25 — Website CRM: "Has Instagram" filter, Log contact next to the name, Instagram on the profile

Owner: "dapat meron din akong filter nung has instagram", "log contact … sa una banda", and Karla Sy's profile showed no Instagram even though she was linked.
- **Instagram filter** (All / Has Instagram · N / No Instagram). A customer whose booth leads or links haven't loaded yet is "unknown" and stays out of both lists, so a failed read never shows as "No Instagram" (`instagramState` in `src/customer-links.ts`, tested).
- **Log contact** is now the column right after Name, as a labelled button, not an icon at the far right.
- **Profile drawer** shows the clickable `@handle`, the booth sign-up (event · prize · pet) and whether it came from a Same person link or the same email or mobile.

## 2026-11-25 — Commit all moves to the upload's header

Feedback: Commit all should sit in the header, beside Delete scan, whatever the view. It was only on the Per store view. It now shows on Per file, Per store and Per BA, and always covers the whole upload: it reads the unfiltered board, so a BA or form-version filter never changes what it commits. The board's own summary is back to just the counts.

## 2026-11-25 — Instagram handles are clickable: open the profile to message them

Owner: "walang contact in IG?" Every `@handle` in Ask Coop's tables (leads, overlap, matches) and in the Website CRM Instagram column now opens `instagram.com/<handle>` in a new tab, where the team messages them. Nothing is sent from Coop. `instagramUrl` (`src/instagram.ts`) only links a real handle (letters, digits, "." and "_", up to 30), so customer-typed text can never become another link.


## 2026-11-25 — Grouped uploads: Commit all, with a confirmation

Request: a way to commit every form of a grouped upload at once, behind a confirm. There was none (each store form committed from its own review page).

- **Commit all** on a grouped upload's Per store view. The confirm lists every form it can take, by store (registry name), period, pages and rows, before anything is written:
  - **Ready**: committed as read, with the store and period the form's own review page would open with.
  - **Rows nobody has checked**: forms with low-confidence rows. The single-form commit makes you resolve those first, so they are left out unless you tick "Also commit these forms without checking their N low-confidence rows" (off by default).
  - **Skipped**, with the reason: anything a single commit refuses (no store or a store not in the registry, still reading, a page uploaded twice, pages that read different stores, nothing left to commit), plus a form with edits saved in this browser, so a bulk commit never discards someone's fixes.
  - A note counts the forms it can't take (no store yet, or pages mixed with another form): open those from the board.
- Forms commit **one at a time** through the same `commitBatchAction` as a single form (same access, store scope, validation, BA learning and checks), so the progress bar is real and one failure doesn't stop or undo the others. The plan is re-read on the server for every form, never trusted from the browser.
- `bulkVerdict` (src/upload-batch.ts) is the rule, unit-tested; `planCommitAllAction` / `commitAllAction` in app/uploads/actions.ts.
## 2026-11-25 — Scan viewer: zoom controls moved off the page

Feedback: the floating zoom bar (enlarge, rotate, zoom out, %, zoom in) sat on the bottom-right of the scan and covered handwriting there (totals, the page number). It is now a slim strip above the page, inside the viewer's frame, so nothing on the paper is ever covered. Same controls, same pinch/drag/click behaviour; applies to the review side pane and the enlarged view (`components/analyst/scan-page-viewer.tsx`).

## 2026-11-25 · GitLab staging deploys use a Vercel "staging" environment

The first GitLab deploy of `staging` built fine but failed at `vercel alias set` ("User not found": `COOP_VERCEL_TOKEN` is a team token and the alias command looks up a personal user). Testing that build showed a bigger problem: sign-in failed with `MissingSecret`. Vercel doesn't apply branch-scoped Preview vars to CLI deploys, even when the deploy records `gitCommitRef: staging`, so `AUTH_SECRET` and the other 20 `staging`-scoped vars were missing. The alias failure kept that build off the staging domain.

- **Decided: a Vercel custom environment named `staging`** (`env_ADpm…`), not branch-scoped Preview vars. It holds the 37 Preview vars, with the `staging` branch value where both existed. `coop-cedar-staging.vercel.app` is attached to it, so `vercel deploy --environment=staging` moves the domain by itself and the alias step is gone. Applied by hand on 2026-11-25 and checked with a test deploy (sign-in config OK); live staging now serves that build.
- **Still to add by hand:** `SHOPEE_SYNC_WAKE_TOKEN` and `SHOPEE_SYNC_WORKER_TOKEN` in the `staging` environment. Vercel marks them sensitive and never returns their values, so they couldn't be copied. Until then the Shopee sync routes on staging answer 503 (fail closed).
- **Commit on CLI deploys.** Vercel fills `VERCEL_GIT_*` only for Git-integration builds. The job now passes `DEPLOY_COMMIT_SHA` / `DEPLOY_COMMIT_REF` with `--env`, and `/api/health` falls back to them. The smoke check requires the commit and branch to match the job, which also proves the domain moved to the new build.
- The old branch-scoped Preview vars stay in place for now; remove them once GitLab deploys are settled.

## 2026-11-25 · Vercel deploys move from GitHub to GitLab CI

Staging and production now deploy from a GitLab pipeline (`.gitlab-ci.yml`) instead of Vercel's GitHub integration. Same Vercel project (`coop-observability-dashboard`), same domains: `main` → **coop-cedar.vercel.app** (Production), `staging` → **coop-cedar-staging.vercel.app** (a Preview build, aliased on every deploy).

- **GitHub stays the source of truth.** PRs and merges happen on GitHub. `mirror-gitlab.yml` pushes to `gitlab.stratpoint.dev`, and that push starts the pipeline. Don't commit on GitLab, because the mirror force-pushes over it.
- **Vercel CLI, remote build.** Vercel's native GitLab integration doesn't cover self-managed GitLab outside Enterprise. The job checks out the real branch name before deploying, because many Preview env vars (AUTH_*, NICHIDO_URL, GOLDLINE_*) are scoped to the `staging` branch and depend on the deploy's git metadata.
- **Only staging and main build.** Feature-branch and PR previews are gone. Every push used to build, and the last `main` deploy failed with `function_creation_throttled`. `vercel.json` sets `git.deploymentEnabled: false`, so the GitHub link stays but no longer builds.
- **Smoke check.** After each deploy the job reads the domain's `/api/health` and fails unless it is up, its database answers, and it reports the expected environment (and the branch/commit when Vercel fills them in).
- **Notifications.** The Google Chat "Deployed to Staging/Production" message moved into the GitLab job (it also posts on failure). `deploy-gchat-notify.yml` stays for now as a fallback. It fires on Vercel's GitHub deployment statuses, which should stop once GitHub builds are off. Remove it once the first GitLab deploy is checked; if both post, each deploy shows up twice in Chat until then. PR notices stay on GitHub.
- **Setup (GitLab, by hand):** CI/CD variables `COOP_VERCEL_TOKEN` (masked, protected), `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `GCHAT_WEBHOOK_URL` (masked). Protect `staging` and `main`.
- **Missed deploy:** GitLab skips push pipelines when one push moves more than 4 refs. Run the pipeline on the branch from Build > Pipelines.
- **Rollback:** remove `git` from `vercel.json`, and GitHub auto-deploys resume on the next push.

## 2026-11-25 — Per store board: the page row says what it is

Owner asked what the 1 to 5 numbers on a form card mean. They are the five pages of the inventory form (green = in this scan, faded = missing, red ring = scanned twice), but only a hover said so. A small caption now sits above the row: "Pages received" with "2 of 5", plus "· 1 scanned twice" when a page came through twice. The row's screen-reader label matches.

## 2026-11-25 — Reconcile: new Store and Month pickers, All stores by default

Feedback: the two native dropdowns looked plain, and the month list was a long run of "(no forms)". Hick's law: fewer, clearer choices first.

- **Store** is a searchable picker. All stores sits pinned on top and is now the **default** (user request; was the first store with a form). Next come the stores with a form this month, the ones that can be fully checked. Stores with sales only are folded behind "Show N stores with sales only" until you search, and search covers every store by name or code. A store-limited role still only sees its own stores; an unknown or out-of-scope code in the URL opens All stores.
- **Month** is a year-at-a-glance grid with one dot per month: sales and forms, forms with no sales yet, or sales with no forms. Months with no data are shown but can't be picked. When no month has both, the picker says so. Arrow keys move across months.
- Both views use the same month picker. `AuditResult.stores` now carries `counted`.

On Staging today, no month has both: October has forms for 2 stores but no POS sales, and November 2025 to September 2026 have sales but no committed forms (about 1,377 scanned pages wait in Needs review).
## 2026-11-25 — "Same person" links: Instagram + Booth on the Website CRM table, not a merge (RET-15 Slice B)

Owner: link a website customer to a booth lead from Ask Coop's matches table, and see the booth's Instagram and event beside the customer. **Decision: extra metadata, not a total merge.** The website row keeps its own name, email, orders, spend and vouchers (the CRM stays the source), so orders, spend, cohorts and repeat rate never change, and **Unlink** removes only the extra metadata. Only the person who linked can unlink (same delete-own rule as the contact log).
- **Matches table**: website CRM x event lead rows get a **Same person** button (saves a link, then "Linked ✓"); a row that already shares an email or mobile says "Already matched". Judged on the row's own fields, not its tier: a name plus Instagram can score "confirmed" with no shared email or mobile.
- **Website CRM Customers tab**: new **Instagram** and **Booth** columns after Vouchers used (and on the mobile card and the CSV). Exact matches (same email, or same mobile by last 10 digits) show with no link and win over a saved link. Linked ones carry a link icon and, for their author, Unlink.
- **Unknown is never "never"**: when the leads or the links cannot be read, the cells say "unknown", not "—". `getSpinLeads()` swallows a failed read into `[]`, so no leads at all is also treated as unread.
- The booth leads are matched on the server, so their contact data never reaches the browser; only the matched Instagram, campaign, prize and pet do.
- New table `customer_links` (`supabase/customer_links.sql`, RLS on, no policies); **not applied anywhere yet: the owner applies it**, staging first. Until then Same person says it is not set up. Data catalog updated.

## 2026-11-25 — Ask Coop matches table: name first, sides named by source

Owner: the matches table read "A: name … B: Instagram". It now leads with **Name** (the website or Lazada name first, then the booth's typed name, then the handle), then **Match**, **Score**, **Why**, and each side is labelled by where it came from: **Website CRM: name / email / mobile** and **Event leads: name / Instagram / email / mobile / event** (Lazada: name / mobile). The internal "Signals" and "seen in" columns are gone from the table (the model still gets the signals). Tables whose sides are not fixed (one person, one event) say "Record 1 / Record 2" with a "from" column.


## 2026-11-25 — Per store board: one store picker at a time; confirmations stay on screen

QA (Nov 25): opening "Confirm store" on a second card left the first card's picker open too, so two search boxes showed at once. The board now keeps one open picker; opening another closes the first. Also, the store-confirm confirmation landed at the very bottom of a long scan board instead of on screen: an animated (transformed) page wrapper turns `position: fixed` into "bottom of the page". `ToastStack` now renders into `<body>` through a portal, so it stays at the bottom right of the visible screen however far down the reviewer is. The Uploads page had its own copy of the same stack and now uses the shared one, so its confirmations get the same fix.

## 2026-11-25 — Event lead contacts: "Collected" is a From–To range

Owner: the Collected filter picked one day only. It is now **Collected from … to …** (PH days, inclusive), with the same day list (only days that have leads); "First day" / "Last day" leave a side open, and the "to" list only offers days on or after "from". Pure `inDayRange` in `src/spin-leads-types.ts`, tested in `test/spin-leads-search.test.ts`.


## 2026-11-25 — Voucher families: "*300" covers every ₱300-off code; Ask Coop runs matches without asking

Owner asked for "the other 300 off vouchers, not just GRAND300" against booth leads and their IG. `voucher` took one exact code, so Ask Coop fell back to a general overlap and only offered name/IG matching. `voucherMatch` (one rule for the Website CRM page and Ask Coop) now takes a family with `*` ("*300" = every code ending in 300: GRAND300, ZOOMY300, WEB300, EAST300, ZMY300, STRAT300 and the one-off ones) or a comma list; regex characters stay literal. The contacts topic tells Ask Coop to run overlap AND matches in the same turn for IG questions, never ask first. Measured on PROD: 10 codes end in 300, 121 customers used one; 604 of 744 booth leads gave only an Instagram handle, so name/IG matching is the main way to link them. Tests in `test/crm-voucher-filter.test.ts`.


## 2026-11-25 — Per store board: confirming a store says it worked

Confirming a store on a "Needs a store" card moved the card away with no word, so it looked like nothing happened. A confirmation now appears ("Store 473 · SM CITY-SAN PABLO 1 set for Gaisano Mall Digos (Sep 16 to 30, 2026)") with a Show button that filters the board to where the form went (its store, or One-off stores when it is that store's only form). The Uploads page's confirmation is now a shared `ToastStack` with an optional action.

## 2026-11-25 — Ask Coop: our own hedging rules removed (owner decision)

Owner: Ask Coop's own caution got in the way ("exploratory, not a registered metric", "I won't retype them", "I checked only 20", "I don't match on similar names", consent reminders on every answer). These were Coop's prompt rules, not the model's. Removed:
- THINK-07 / EXP-03: no "Exploratory" opener and no "Basis" paragraph (the app already labels and shows the SQL); a gap is one short line at the end, not first.
- THINK-04 / THINK-06: answer first; a caveat only when it changes what the owner should do, one line, no boilerplate.
- The visible footnote "Note: some figures here could not be matched to the query rows" (still logged, never shown).
- Consent / "honour unsubscribes" notes on leads, drafts, overlap tables and CRM identity results.
- Contacts topic: code users vs booth leads (and their IG) go to `contacts` overlap + matches with `voucher`, never `run_query` or a batch of 20; "same email or mobile only" replaced by matches (name, email and IG patterns).
**Kept on purpose** (security and accuracy, not hedging): read-only database role, secret columns hidden, GET-only CRM, contact details only for the allowlisted emails, customer-typed text treated as data, numbers from tools and never summed in prose (EXP-04, a real wrong-total bug). Prompt stays within its cached budget.


## 2026-11-25 · Restock run: decisions on the right edge, roomier numbers

Review: the run table had empty space right of the Approve / Edit / Reject buttons while the data columns felt cramped. The Decision column now hugs its content and sits flush right (actions right-aligned), and the spare width goes to the product name and the gaps between the number columns. The "Warehouse short" chip on lines still to decide moved out of the Decision cell: a warning icon now sits before the Send number it explains (tooltip: Coop's number before the cap), so every row has the same compact actions. Covered lines keep a single chip ("Covered" or "Warehouse short"), with the detail in its tooltip. "Check data first" reasons still wrap, capped at 18rem. Checked at 1440px (longest product names fit except the very longest) and 390px.
## 2026-11-25 — Uploads: one tile per upload, even after its forms are sorted

Picking a store sorts an upload into one batch per store form, and the Uploads page showed one tile per batch, so the 98-page "Nov 24 Test Run" became 10 tiles with the same name, each badged Duplicate. A batch split off now records the upload it came from (`upload_batches.parent_batch_id`, migration `supabase/nichido/batch_parent.sql`, applied to Nichido Staging; the 9 existing split groups linked to their upload). The Uploads page groups by the original upload, and its scan page, Per store view, delete and delete preview cover every group split off it. Checked on staging data: one tile, 98 pages (70 to review, 28 issues).

## 2026-11-25 — Ask Coop matches: Instagram columns, and one piece of evidence scores once

The matches table now shows **A: Instagram** and **B: Instagram** next to email and mobile. A name inside a handle is no longer added on top of the same handle match (Karla Sy / karlasy60@ / @karla.sy scored 40 + 30 for one fact; now 40, plus any other clue such as the same pet).

## 2026-11-25 — Ask Coop matches people by name, email and IG patterns (RET-14)

Owner: "match by name and IG words or letters, or in the email". `contacts` mode matches gains two pattern clues: **same letters in an email or IG handle** (40: `karlasy60@gmail.com` and `@karla.sy` both read `karlasy`) and **a name written inside the other's email or handle** (30: "Karla Sy" in `karlasy60@`). Booth leads now bring their typed **name** into matching (it was ignored). Rules kept: only same email or mobile is "confirmed"; a clue never counts twice with an exact email or IG; handles under 5 letters and one-word or 2-letter names never match; new blocks are capped like the others. `voucher` now also scopes matches (website side = that code's users). Weights are starting points (`WEIGHTS` in `src/chat/contacts/match.ts`) for the owner to tune on labelled pairs. Tests `test/chat-contacts-match-handles.test.ts`.

## 2026-11-25 — Ask Coop: which code users are also booth leads, with their Instagram (RET-14)

Owner asked "are the GRAND300 customers also in the event leads, and can we merge their IG?". Ask Coop answered with the overlap of ALL website customers and booth leads (10 people) and could not show any Instagram: the `contacts` overlap had no code filter and its table had no Instagram column. Now `contacts` mode overlap takes `voucher` (website side = customers who used that code on any order, the same `voucherMatch` as the Website CRM page), and the people table carries **Instagram (booth)**, the handle the lead typed (`UnifiedContact.instagram`, booth only). "Merge" stays read-only: the handle shows next to the website record; nothing is written. Also confirmed: GRAND300 orders total ₱0.00 (the ₱300 covers the whole order), so "Spent ₱0" on those buyers is right, not a gap. Tests `test/chat-contacts-voucher-overlap.test.ts`.


## 2026-11-25 — Picking a store no longer fails on an impossible period date

Picking a store on the per-store board failed with "upload_batches update failed: date/time field value out of range: 2026-09-31". Picking a store re-sorts every form in the upload and saves each one's period; a BA who wrote "Sept 16 to 31" gives an end of September 31, which the database refuses, so the whole step stopped (39 pages under review on staging carry such an end date). Batch periods are now stored safely (`storableDate`): an end day past the month's last becomes the last day (Sept 31 -> Sept 30), anything else unusable is left blank for the reviewer.

## 2026-11-25 — Ask Coop tables page 10 rows at a time

Owner: 67 GRAND300 customers in one chat table is too much to read. A chat table over 10 rows now shows 10 per page with **Prev / Next** and "11–20 of 67" (`TABLE_PAGE_ROWS` in `components/analyst/chat-blocks.tsx`). Copy emails, Copy mobiles and Download CSV still take every row; the total row stays on every page because it sums all rows. Saved reports render tables the same way.

## 2026-11-25 — Ask Coop reads website orders again: CRM response cap 4 MB → 16 MB

PROD `/api/orders` reached 4,026,463 bytes on 2026-11-25 (every order carries its raw Shopify payload), over Ask Coop's 4,000,000-byte cap per CRM response (`CRM_LIMITS.maxResponseBytes`). Every answer that reads website orders failed with "the website CRM sent more data than Ask Coop reads at once": customer lists (GRAND300 buyers), order lists, the Website row of the channel report. The Website CRM page was unaffected (its reader has no cap). Cap raised to 16 MB (about 4x headroom, the read takes about 1.2 s). **Decision:** raise now; when orders near the new cap, page `/api/orders` with `cursor` + `fields` the way the Business Health Report already does, instead of raising it again.

## 2026-11-25 — Ask Coop lists the customers who used a discount code (RET-14)

Owner asked "who are the customers who ordered and used the voucher GRAND300" and Ask Coop answered with counts only: `crm_query` counts discount uses but returns no customers, and `list_crm_customers` had no code filter. `list_crm_customers` now takes `voucher` (a code used on ANY order, `any`, `none`, or `""`), the same `voucherMatch` as the Website CRM page's Voucher filter, so the answer is the customer list with name and email. No new tool (the count stays at the ceiling); the tool text routes "customers who used a code" to it. Tests `test/chat-crm-voucher.test.ts`.

## 2026-11-25 · Overview (Nichido): every card opens its detail

Owner asked for the Overview's components to be clickable and lead to the right page, with hover behavior. Destinations:

- **Net sales, Units sold, Gross sales** open **Stores** ranked by that figure (`/stores?sort=net|units|gross`; Stores now accepts `?sort=`). Each tile shows a muted "By store ›" cue at rest so touch users can tell it opens.
- **Units sold, last 12 months** opens Stores ranked by units ("Units by store ›").
- **Stores live** pill opens Stores.
- **Top categories:** each line opens the **Inventory** board filtered to that product line (`/stock?line=`). Uncategorized and the "N SKUs aren't mapped" note ("Link SKUs") open **SKU linking**, where the fix is.

Hover (`GL_CARD_LINK` / `GL_CARD_CUE` in `src/goldline-ui.ts`): kept small because it's seen many times a day. The border warms to the accent, the card tints 4% and lifts 2px with a soft shadow, and the cue turns accent with its chevron sliding 2px; press scales to 0.99. 200ms on a strong ease-out (100ms on press). Category rows tint, brighten their bar and slide their chevron. Reduced motion keeps the color changes and drops the lift, slide and scale; Tailwind v4 only applies hover on devices that can hover. Checked in dark at 1440px and 390px, and that each destination lands filtered or sorted.
## 2026-11-25 — Reconcile: the notebook grid, what's missing, and a notice for a month without sales

Built from the mock the owner picked (`MobilePOS/Reconcile_Grid_Mock.html`). On By store and By product:
- **The eight recommendations sit in Justin's notebook layout:** a 2 × 4 grid, rows On the PO / Not on the PO, columns Sold + counted · Sold, not counted · Counted, no sale · Neither. Each box shows its count, recommendation and who acts; boxes that need a step are tinted, empty ones fade but stay clickable, hover or focus explains a box. It replaces the tiles and chips and is the page's only filter.
- **W I P letters** (green yes, struck grey no, dashed not known) label the columns, so no legend line is needed; the legend and the YYX tip moved into a "How to read this" (?) popover.
- **"Can't tell yet" is broken down by what's missing** ("Blank on the form 12 · Open the scan", "Page not uploaded 6 · Upload the page", "No Watsons SKU linked · Link SKUs"). A reason filters the lines (`why=` in the URL and the CSV); on By product it opens those lines across All stores. Counts come from the summary over every line, so All stores' paging doesn't change them.
- **A month without Watsons sales** shows "Nothing to recommend for Oct 2026 yet" with Upload POS sales and the nearest month that can be judged, instead of a grid of zeros.

## 2026-11-25 · Orders and Restock: shorter copy, more room to breathe

Review: Orders opened with a four-line paragraph, the Restock run with a long sentence, and both felt cramped and dated. Goal: say less, space it out, lower eye strain (aesthetic-usability). Decisions:

- **Orders.** One-line lede ("Purchase orders by the day they were made, one per store."); the how-it-works detail moved behind an ⓘ. The month picker moved into the page header, and the card's own heading is now the month with a summary line (POs · approved total · lines received). Rows are taller with no tinted header band; Received shows a thin progress bar; the restock run is a chip; a chevron shows the row opens. The year was dropped from each date (the month heading carries it).
- **Orders empty state.** Instead of a paragraph: three numbered steps (approve lines, make purchase orders, fill in what arrives) and a **Go to Restock** button. Numbers are used because the order is real.
- **Restock run.** Header is title + actions, then tabs, then a two-line run summary ("Covers Dec 2026 to Feb 2027 · Second half of November run, from last year's…" / "Made … by ricketson.palacio") beside the store and run-date filters. The decorative gradient rule under the header is gone. The four tall KPI cards became one stats strip with hairline dividers and shorter subs; the floating "Not in this run" line folded into the Stores stat ("299 waiting on a form · 17 paused", full sentence in its tooltip). Store names show in title case (Cubao, not CUBAO). Each row keeps one labeled action (Approve); Edit and Reject became icon buttons with labels for screen readers. Selected rows tint with the accent.
- **Shared.** Page padding and section gaps grew (gap 8, py 8 to 10, px up to 10); table cells use px 6 and py 3.5 to 4; Restock tabs are spaced a little wider (all three tabs). Orders day page got the same spacing for consistency.

Checked in dark and light at 1440px and 390px (no sideways page scroll), with real Staging data and a forced empty state.

## 2026-11-25 — Website CRM: Voucher filter and voucher search on the Customers tab (RET-14)

Owner asked to find customers by voucher right on the table. The Customers tab gets a **Voucher** filter next to Tier and Bought: **All**, **Used a voucher**, **Bought, no voucher**, then every code with buyers and its buyer count (`GRAND300 · 63`), most buyers first. A code matches on **any** order, not just the first (the RET-12 `codesUsed` keys), so a customer who used GRAND300 on a second order shows up. The search box now also matches voucher codes ("Search name, email or code"). Rules kept: a customer whose orders were not read, or who never ordered, is never "no voucher" (unknown is never "never"); birthday codes stay folded into "birthday voucher" and never reach the browser. The CSV header names the Voucher filter. Pure logic in `src/crm-compute.ts` (`voucherMatch`, `voucherOptions`; `codesUsedList` now reuses `voucherOptions`), tests `test/crm-voucher-filter.test.ts`. Verified locally against a fake CRM.

## 2026-11-25 — Uploads: search in the header, by upload name too

Search was hidden inside the Filters panel and only matched the file name, while a tile shows the name given at upload ("SM SAN PABLO [QA TEST] RERUN NOV24"), so typing what you saw could miss it. The search box now sits in the Files header next to the count, always visible, and matches the upload name or the file name. The count reads "17 of 100 uploads" while narrowed; × or Escape clears it, and an empty result says what was searched with a Clear search link. Filters keeps the dates, status and type. Works in Grouped, All files and inside a group.

## 2026-11-25 — PO form page: product lines as tiles, products in a side panel

Review: the line list looked plain, and full-width rows left a wide empty gap between each line's name and its count. The overview is now a grid of compact tiles, one per product line: a ring with the share on the form (and its %), "45 of 53 on the form", and a chip for what needs a look ("8 not on it", "Not on the form", "All on the form", "3 changed" in a draft). Lines with something to decide still come first; the 47 fully on the form stay folded behind one row. A tile opens its products in a side panel (slides in from the right; Escape, the backdrop or × closes it, focus returns), products not on the form listed first. A search or filter still shows the open line list, so matches appear at once.

## 2026-11-25 · Nichido on prod: v1.25.0 and v1.25.1 (release notes)

Nichido shipped to prod on Nov 24 as two releases on `main`. Production is now **coop-cedar.vercel.app** (our Vercel Pro project); `coop-brand-os` stays on v1.23.0 until the co-worker redirects it.

- **v1.25.0** (PR #696, `8ac8238`): everything Nichido on `staging` through #694 and #695. Customers, vouchers, the Zoomy inventory header, Shopee labels, Ask Coop changes and the l7-spike test route stayed out on purpose. v1.24.0 is left to the customers release (#657).
- **v1.25.1** (PR #701, `e14c9b5`): the page check's 2,000-token room (#700) plus #697, #698 and #699. No SQL.

**Nichido prod database (Nov 24):** backup `backup_20261124` first, then `docs/nichido-prod-cutover.md` steps 20 to 34 (all but `s2`). After `s3` and `s5`, all 472,604 sales rows kept their figures and six readers matched the backup; totals drift 0; revenue ₱382,845,653. Also: the 23 Sept scan items (no links), staging's PO form activated (EXT193 by hand, 42 items held), reader flags as on Staging, pump wired to coop-cedar, upload size limit raised so a 114 MB scan uploads.

**First real scans on prod (Nov 24):** three scans, 163 pages, 125 read, 38 set aside (blanks and sales sheets), 0 failed. A 4-page test read the same as Staging, number for number.

**Still open:** `s2` (drop the plain sales columns and the backup) about a week after the redirect; Shopee keys and worker on coop-cedar; the coop-brand-os redirect; stock email links.

## 2026-11-24 · v1.25.0 Nichido on prod: restock and orders, reconcile, the scan pipeline

Nichido-only release cut from `staging` at 6de4524 (through #694 and #695). v1.24.0 is left to the customers release (PR #657), which this doesn't include or wait for.

**Ships:** Restock recommendations, Orders, receiving and hit or miss (F11, F12); encrypted sales units and totals kept per period; Reconcile with the PO form; Uploads by card, Per store / Per BA / Per file, sorting board, duplicates; scan beside the numbers with row boxes; server-side scan upload; fixed-template and batch reads, all behind flags; the company menu by workflow; Back keeps your place. Entries with the decisions are on `staging`, by date.

**Decisions (2026-11-24):**
- Production is `coop-cedar.vercel.app`. `coop-brand-os` can't build the 600 s reader and redirects there.
- Prod reader flags equal Staging's, after one test scan. The history check stays off.
- The 23 items from the Sept scan go in without links; Coop links strong matches itself.
- Staging's PO form is activated on prod, with EXT193 by hand. HFMBLS stays off until Justin confirms.
- Two app-wide settings ship: the 30 s client page cache and functions in Singapore.

**Left out on purpose:** customers, vouchers, Zoomy inventory header, Shopee labels, Ask Coop changes, the l7-spike test route.

**Before this deploys:** `docs/nichido-prod-cutover.md` 20 to 34 on Nichido prod, sales uploads paused. The app needs `sales_units()` and `po_forms`.

## 2026-11-25 — PO form page: product lines fold, and the page breathes

The product list showed every product of all 66 lines in a two-column grid, so a one-product line stood as tall as Accessories (53) beside it, and the page was a long scroll. Now (Hick's law):
- **One row per product line**: how many of its products are on the form (with a small bar) and what needs a look ("8 not on it", "3 changed" in a draft). A line opens in place; its products sit in two columns, the first 8 shown with "Show all 53".
- **Lines with something to decide come first.** Lines fully on the form fold into one row, "47 lines are fully on the form · Show them".
- **A search or a filter** (On the form, Not on it, Changes) lists every matching line already open.
- "Read from …" moved into a tooltip on the product code; "Added by hand" stays visible.
- **More whitespace**: the page is four bands 40px apart (header, current form and upload, notices, products), with roomier cards and rows.

## 2026-11-24 · Page check: room for a longer answer

On prod's first real scans (Nov 24), 2 of 163 pages were set aside as "doesn't look like a Nichido inventory form page" although they were normal V2 form pages; staging had read both. The page check (`classifyPage`) answers within 800 tokens, and both answers stopped at exactly 800: the cut-off reply couldn't be parsed, so the page fell back to "unknown". The limit is now 2,000. Only the rare long answer uses it, and output is billed as used. Pages set aside before this need **Re-read this page**.

## 2026-11-24 — Page 4 can be committed: accessories save under their own product codes

The form prints accessories under shared price codes (five "ACCS 288", three "ACCS 150", four "ACCS 125"), and inventory keeps one count per item code, so committing a page 4 read against the printed form failed ("ON CONFLICT DO UPDATE command cannot affect row a second time"; a store batch with page 4 was refused). At commit, page and batch, each printed accessory line now saves under the product code named in it ("Stippling Brush #185" -> ACCS185; Belt Bag -> ACCSBELTBAG), paired in printed order: 19 of 19 on every form version, prices agree. Everything else keeps its code. If two rows would still share a code, the commit stops with a message naming the rows. The review still shows the printed code. Verified with a throwaway copy of a V1 page 4 committed through the app to a made-up store: 68 rows saved, 19 accessories under their own codes; test data removed.
## 2026-11-24 — Back keeps your place: a ring instead of the left rail

- The row or tile you come back to is no longer marked with a 3px accent rail on its left
  edge (read as a template tell). Tiles (Uploads groups, scan board cards, Flags BAs) now get a
  ring that settles around the whole card: a soft halo contracts onto a 1px primary ring in
  320ms, holds, then fades over 900ms. Table and list rows get a light tint and a hairline
  inset ring, kept inside the row so a clipped list never cuts it.
- Reduced motion drops the settle; the mark just appears and fades.
- The Uploads group tile shows its focus ring only for keyboard focus, so the focus the return
  trip puts on the tile's link no longer leaves a second ring behind.

## 2026-11-24 — Uploads: the Form pages strip only shows for one store's form

The Form pages (1 to 5) strip is for a single store's form. A big scan read its pages out of order, so until a page number restart turned up it showed a partial "1 ✓ … 5 ✓" strip. It is now decided by size up front: shown only when the upload is one scan of at most 10 pages (5 printed pages, or 10 scanned two-sided) with no restart (`isSingleFormUpload`). The forms board still covers multi-store scans.

## 2026-11-24 · Nichido prod release prep: the missing SQL, a lock, and Production is coop-cedar

Preparing v1.25.0 (Nichido only) showed four gaps between the `staging` branch and what Nichido Staging actually runs.

- **`s3_sales_units_encryption.sql` (and the s2 that checks units) were only on `develop`**, while this branch's app already calls `sales_units()`. Both are here now, so Prod can be built from this branch.
- **`p0b_upload_batch_kind_name.sql`** (new): `upload_batches.kind` and `uploads.batch_name` had no file of their own.
- **`server_upload_lock.sql`** (new): the three pump functions were callable with the public API key (Supabase's default grants; they read the Vault and start paid reads). Only pg_cron needs them. Apply on Staging too.
- **`server_upload_read_window.sql`** said "not applied" although Staging runs it; its header now says when to use it.

Decision (2026-11-24): **Production is `coop-cedar.vercel.app`** (our Vercel Pro project). `coop-brand-os` can't build the 600 s reader. The environment switcher links follow (`src/coop-env.ts`); which environment a deployment is still comes from its database. Apply order and the local rehearsal: `docs/nichido-prod-cutover.md`.

## 2026-11-24 — Review: every row shows its own product name

Since #686 names were looked up by printed code. On page 4 several accessories share a code (five "ACCS 288"), so they all showed one brush's name, and older Legacy reads with codes like ACCS185 showed only the code. Names now come per row (`src/row-names.ts`): the Nth row with a code takes the Nth printed line with it, then the shared list for that page, then the other pages (for a misread page number), then the name printed on the paper. Long names wrap, so the table no longer runs wider than its pane. The Legacy band-total check had the same shared-code mistake and now counts each accessory once.

Known, not changed: the commit path keys counts by item code, so a page 4 with shared codes cannot be committed as it is.

## 2026-11-24 — Scan review: every row points at the scan; a line follows the mouse

- **Rows without a located position get an estimated pointer**, drawn dashed. On older Legacy reads those were exactly the flagged rows (not on the list sent for positions), so Needs review showed no pointer. `estimateRowBoxes` counts printed lines, heading bars included, between located neighbours and gives up when they are too few or oddly spaced. Checked by hiding located rows one at a time on 114 stored reads (many are repeats of the same pages): 99.9% within half a row; 85 of 5,953 got no estimate. A page read with no positions at all still has no pointer.
- **A line under the mouse on the scan**, leaning with the page's slant, as on the answer key (page pane and enlarged view, mouse only).
- Reader notes no longer show a leftover "printed but".
## 2026-11-24 — Follow-ups to the QA fixes: handwritten prices, no forcing of sums, history check off, reuse signature

- **Band totals use the price the consultant wrote.** The Legacy reader returns each band's `written_price` when one is handwritten, and the check uses it instead of the printed price. The hand-checked key for San Pablo p.7 reconciles four bands that way (₱14,910 = 70 × 213, ₱9,353 = 47 × 199, ₱3,861 = 39 × 99, ₱7,110 = 45 × 158), so IPSLS08 read 5 (key: 15) is now caught. It can still flag right rows: the Brow Master band on that page matches the key on every row but its written total does not.
- **The Legacy reader no longer bends digits to make sums work.** Sums only say where to look again. The old instruction had the same push, so this is not a regression fix. Measured on the 7 Legacy answer-key pages, twice each ($1.40): 30 wrong rows of 810 with either instruction, a tie. The written-price field read all five handwritten prices on San Pablo p.7.
- **History check off by default** (`GOLDLINE_HISTORY_CHECK_COMPANIES`): offline it flagged 32 right rows for 4 wrong ones.
- **Reuse signature is stamped at submit**, not when the batch poller ingests the read, so a newer deploy cannot claim an older deploy's read.

## 2026-11-24 — Scan page: filter numbers follow the other filters

On the Per file list each chip counted the whole scan, so Blank page read 14 while Status was Needs review and the list was empty. Every chip (and each All) now shows how many pages it would list with the other two filters kept as they are (`facetCounts` in `src/scan-file-nav.ts`). A chip that would list nothing is dimmed and not clickable, except the chosen one; an empty combination (reachable from a link) offers Clear filters. Which chips exist still follows the whole scan, so they don't jump around.

## 2026-11-24 — Reconciliation: honest marks, a recommendation on every line, all stores

Review feedback: every SKU should show its recommendation at once, and "how do we find all YYX across stores". Checking the data first found the marks were wrong, so those came first.

**Marks fixed.**
- **On hand ignored the shelf counts.** The page read only the form's Ending column. It now uses the app's one rule (`onHandOf`: ending, else stockroom + drawer + selling area), as the product page does. Store 1 in October has 133 counted products, not 7.
- **Missing data read as a no.** October Watsons sales aren't loaded on Staging, so every product said "no sale". A third mark, **not known (?)**, covers: sales month not loaded, store not in the file, no SKU link, no count, page not uploaded, blank row, no PO form. Any ? means **Can't tell yet** with the reason, and with one mark missing the two recommendations it is between. It is never counted as a step.
- **"Not on the form" means not printed on that store's form version** (`goldline-audit-form.ts`, from the printed templates). Shelf codes shared by accessories ("ACCS 288") and the two Stylo pens are mapped to catalog codes and pinned by a test.
- **EXT193 was off the PO form by a matching miss** ("Extractor ( Stainless Steel )"). The matcher now takes an accessory named by a word no other product has; also switched on by hand on Staging's active form. One printed line is still unmatched ("Refresh All Day Soothes & Protect From Digital Radiation"; possibly HFMBLS, to confirm).
- **Reconcile ignored a role's store limit.** Both views and the CSV now read only the caller's stores; a role with no stores sees nothing.

**Recommendation on every line**, sortable, also in search: Keep · Add to form · Watsons to audit · Check delivery · **Retire, sell through** (YYX, was "no action"; now a step) · Send to accounting · Report to Watsons · Flag to retire. A counted zero that sold is refined: Restock (on the PO) or Flag to retire (off it). **Recommendation only: nothing is retired here**; an admin retires once stock is zero at every store (user decision).

**All stores**: first choice in the Store picker, with a Store column, server-side sort and pages of 25, and a CSV of every match. Typing a pattern opens it: `YYX` is its tile, `Y?X` the lines still missing a count. The URL carries the whole view. At a store with no form only products that sold are listed. By product no longer sends every store to the browser.

**Blank** rows are not known (the app's existing "a blank form row is not zero"). Months now include any with a full month of sales.

Schema: `supabase/nichido/p5_audit_counts.sql` (two read-only functions), on Nichido Staging; must be applied before this ships to prod.

## 2026-11-24 — Same page, same result: an identical re-upload reuses its read

QA fix 9 (San Pablo reruns). Uploading one page twice gave different results: 89% vs 92% confidence on p.1, and on p.7 identical counts but confidence moving ~5 points on 46 rows and some notes rewritten. The reader model (Sonnet 5.5) takes no temperature setting, so its self-rated confidence and wording drift run to run. A read now records the page file's SHA-256 and the reader that read it (model + deployed commit; new columns `uploads.content_sha256`, `uploads.reader_sig`, migration `supabase/nichido/read_fingerprint.sql`, applied to Nichido Staging). A new upload (or the pump's read) of an identical file read by the same deploy copies that read (classification + rows) instead of reading again: same result, ~2 s, no read cost. "Re-read" and the batch fallback always read fresh, a new deploy always reads fresh (so a reader change is measured, not served from an old read), and local dev never reuses. Verified locally: two uploads of San Pablo p.7 under different names, the second copied the first in 2 s with identical rows, confidence and flags.
## 2026-11-24 — Flag wrong counts that still add up: written band totals (Legacy) and the store's last count

QA fix 8 (San Pablo reruns). Misreads that still add up within their row went unflagged (QA listed BMEPP02, MPEPH, BPDB01, IPSLS03 against an AI reference; the paper values are unconfirmed), so a reviewer checking only flagged rows could commit them. Two checks, both flags only:
- **Written band totals on Legacy pages.** V1/V2 reads already compared each band's handwritten "Total Amount of Ending Inventory" with sum(ending) × price; Legacy had no such check (14 of the 33 wrong rows in our hand-checked sample were Legacy). The Legacy reader now lists rows under their printed [heading ₱price] and transcribes each band's written total; a band whose rows don't come to it gets its counted rows flagged ("Written total for this band is ₱16,275; these rows add up to ₱24,500"). Only a written total that is a whole number of units at the printed price is trusted: on a fresh read of San Pablo p.7 the unfiltered check flagged 21 rows in 6 bands; with the filter, the Brow Master band only (4 rows). Known gap: totals written at a handwritten price (₱14,910 = 70 × 213, ₱9,353 = 47 × 199, ₱3,861 = 39 × 99) are skipped by the filter, which can hide a real misread (IPSLS08 read 5, likely 15).
- **History check in the page review.** A row is flagged when the same store's last committed count can't explain it: Ending above the last count plus Delivery, or (Legacy on the printed model) Beginning ≠ last Ending. Silent today for the QA pages (store 473 has no committed counts on staging); it switches on as stores' forms are committed. Page review only; the store batch review doesn't run it yet. Offline it flagged 32 right rows for 4 wrong ones, and re-filed Legacy rows carry no Delivery, so restocked items there are flagged too.

## 2026-11-24 — Review shows names, headings and prices as printed on the form

QA fixes 1 to 4 (San Pablo reruns, Nov 23/24). The review took product names from the shared page list and headings and prices from the catalog, so it drifted from the paper: headings lost printed text ("MINERAL KOHL - ONYX (2 in 1 Eyeliner & Under Eyeliner)", "EASY GLIDE LIQUID EYELINER 3ml (black)", "NICHIDO EYEBROW GEL (CLEAR MASCARA)"), the Make-Up Collection price lines (BESP, LSESP, CPC001) were missing so those totals came to ₱0, name tags were dropped ("#9717 Naturally Beautiful", "#G0II3-A Bare Basic Palette") and "&" showed as "and" (LCMS01). The review (page and store batch) now takes names, headings and prices from the printed list for the page's form version (`src/goldline-printed-page.ts`; Legacy, V1 and V2 each have their own), falling back to the shared list and catalog when the version is unknown. Rows under a heading with mixed prices show their own price, and each heading shows its total amount (on hand × printed price) on the right, like the bracketed totals written on the paper. The page's ending value now uses the printed prices too.

## 2026-11-24 — Legacy forms filed the way consultants fill them; full column names; plain reader notes

From the QA rerun of SM San Pablo (Nov 23/24). Consultants fill the Legacy form as a three-location count: they write "Stockroom / Drawer / Selling" over the printed Beginning / Delivery / Beginning + Delivery headers, and the first three columns add up to Ending. On the 104 staging pages re-filed, 3,984 of 4,137 counted rows (96.3%) add up that way; they are 32 distinct reads, nearly all store 473. Not one row with the inputs fits the printed identities. Coop read the digits mostly right but filed them by the printed headers: drawer counts landed in Delivery, selling counts only in a grey "+Delivery N" line, Stockroom/Drawer/Selling stayed empty, and QA's arithmetic check failed on every row.

- **Legacy layout per page.** The reader still returns each cell by column position; the page's own arithmetic then decides (`legacyPageLayout`): at least 80% of counted rows (min 3) with col1 + col2 + col3 = Ending → filed as Stockroom / Drawer / Selling area / Ending; otherwise the printed deducted model. The 104 Legacy pages under review on staging were re-filed (backup kept; committed pages untouched). The row check after commit uses the location sum for these rows.
- **Legacy reading instructions** no longer push digits toward the printed identities only (they state both uses) and now list the Legacy form's own printed rows, so Double Espresso, Macchiato, 24HRTEEP and LEL091 read against the list instead of being marked "not in reference list". Names and row boxes on Legacy pages use the same list.
- **Full column names:** Stockroom, Drawer, Selling area, Delivery, Ending (was Stk, Drw, Sell, Dlv, End). A Legacy page with no deliveries drops the always-empty Delivery column, so the grid matches the paper.
- **Plain reader notes:** the reader is told to write notes for the reviewer (column names, no "col3", no "off_manifest"); notes already stored are cleaned on display ("col3" → the column's name, field names spelled out, a stale "not in reference list" dropped when the row is on the page list) and lose the "Maybe:" prefix. The Legacy context line reads "Beginning + Delivery", not "+Delivery".

Not fixed here: wrong values that still add up in their own row.

## 2026-11-24 — Reconciliation: the tiles are the only filter

Review on staging found the page confusing: three controls filtered the same list (the tiles, the Active/Inactive tabs, the "Only products that need a step" checkbox) and they fought, e.g. clicking a tab silently dropped the picked tile. **Decision: one filter, the tiles.** Exactly one tile or chip is always selected (no toggling off) and the table lists only that state; the page opens on the most urgent step. The Active/Inactive tabs and the checkbox are gone (Active/Inactive is on every tile and chip). The table header now says what it shows: the state, who acts and the step. Search is the one exception: it looks across every state, shows each match's state, and clears the tile highlight while it is in use; picking a tile clears the search. Same on By product. Changing store or month opens on that selection's own most urgent state.

## 2026-11-24 — Reconciliation: every combo shows its marks, and each state explains itself

Review on staging read the four tiles as "missing the other combos". They were there, as chips at 0 in the "Everything else" row, but only as words. Now each chip carries the same Watsons · Inventory · PO marks as the tiles, so all eight combinations read as one matrix at a glance. Every tile and chip also has a tooltip (hover after a short pause, or keyboard focus at once): the state, Active or Inactive, the three marks in words ("No Watsons sale this month", "Not on the form, or counted zero", "On the PO form, so still delivered"), then who acts and the step. The tile tooltip matches the tile's width so it never runs off screen.

## 2026-11-24 — Reconciliation: cleaner tiles, every state reachable, Active/Inactive tabs and pages

- **Tiles without the side stripe.** The coloured bar on the left of each tile (and each table row) read as template filler. A tile now leads with its count, the state under it with a small tone dot, and "Active · Nichido" (status and who acts) top right. When picked it gets a soft ring and tint in its tone.
- **Hick's law, without hiding anything.** The primary tiles stay limited to states that need a step and have products, most urgent first. Every other state (the no-action ones and anything at 0) is a small chip in one "Everything else" row, Active then Inactive, still clickable, so the full eight-state matrix is always one click away at little attention cost. Picking an empty state says so ("No products are at Phasing out at this store.").
- **Active / Inactive are tabs** with their counts on the By store table, so Inactive is one click instead of a long scroll; picking a state opens its tab.
- **Pages.** Each state group on By store shows 10 rows with a pager (`‹ 1 2 … 24 › · 1 to 10 of 236`) instead of "Show all"; By product pages 25 products at a time with the same pager.
- **Row link fix.** The whole-row link drew its click area over the table, so hovering one row could open another (the 84711 tooltip over Pink Lemonade). Rows now handle the click themselves; the product name stays the real link for keyboard and new tab.

## 2026-11-24 — Review: period boxes no longer come up empty

The period date boxes on the page review (and the store batch review) were blank whenever they fell back to the reader's own text. The reader stores the period as written on the form ("10/16/2026", "09/15", "SEPTEMBER 16, 2026"; 1,210 of 1,311 stored reads on staging), but a date box accepts only YYYY-MM-DD and blanks anything else. That fallback ran for a page opened on its own (a direct or "earlier copy" link) and for the ~109 pages whose page sort found no date. Each end now takes the page sort's year-checked date first, else converts the written date (`src/period-date.ts`: numeric month-first, written months, two-digit years; impossible days like Sep 31 rejected), borrowing the year from the other end when one is missing. A period with no year on either end stays empty rather than guessed. Example: page 1 of Scan2026-11-20_114605 opened directly now shows Oct 16 to Oct 31, 2024 (the reader's text said 2026).

## 2026-11-24 — Reconcile: Store and Month pickers get the inset chevron

The Store and Month pickers on Reconcile (matrix and By product) were plain `<select>`s, so the browser drew its own arrow pressed against the right edge, unlike every other Coop picker. They now use `NativeSelect` (drawn, inset, muted chevron), kept at Reconcile's taller, rounder field size. Changing the store or month now replaces history instead of pushing (same rule as the Back work: a filter is not a Back step), so Back leaves Reconcile in one press.

## 2026-11-24 — Reconciliation: fewer, ranked choices (Hick's law) and rows open the product page

The eight equal state tiles made every visit start with eight choices, most of them empty or "no action". Now only the states that **need a step and have products** get a tile, ranked most urgent first (critical, then warning, then retire candidates; ties by count), each with its Watsons · Inventory · PO dots, an Active/Inactive tag and who acts (Nichido, Watsons, Accounting, You). "No action" states with products ("All good", "Phasing out") sit in one quiet clickable line, and empty states are listed as "At 0". The By store table orders its state groups the same way. With nothing to do the row reads "Nothing needs a step."

**Each product row on By store opens that product's inventory page for the store** (`/stock/<item>?store=<store>`, the whole row is the link, chevron on the right). On By product, an expanded product has "Open the product page (all stores)".

## 2026-11-24 — Scan review: the breadcrumb back to the scan keeps your place too

Follow-up to "Back keeps your place": on the scan page's Per file list, opening a page from list page 2 (say, Needs review at 10 per page) and returning by the review's breadcrumb (the scan name) landed on page 1 with nothing marked. Only the small ← arrow used the new return trip; the breadcrumb was a fixed link without the list page. The nearest breadcrumb now returns to the list exactly as it was left (stepping back through history when the list is right behind, else replacing as before), and the ← fallback after a reload does the same. The return also waits a few frames for the row: the per-viewer page size is read from storage after the list first renders, so the row could be missing on the first frame. Verified locally on the Oct 16 to 31 part 2 scan: breadcrumb, ←, and reload then breadcrumb all land on page 2 with the page marked (the same replay on the old code lands on page 1).

## 2026-11-24 — Nichido: Back keeps your place (lists, drill-ins, dialogs)

Based on a "Back goes back" UX reel (Glide): Back should keep your place, leave the way it came, and take one step. On the Nichido side, Back used to be a fixed breadcrumb link (because every filter click was a history entry, so a history Back only walked back through filters). That stopped the filter loop but dropped your place: opening a product from page 3 of a filtered Inventory and pressing Back landed on page 1, All, top of the page.

- **Filters live in the URL, written with `replaceState`** (new `useListParams`): a filter, sort, search or page click is never a Back step, and a reload or shared link keeps it. Moved for Inventory (status, summary tile, product line, search, hidden, sort, page), Restock run (filter, page), Orders (day's status + search), Uploads (search, status, type, dates, view, page). The month, store and preview-date pickers (Orders, Restock, shared `StorePicker`) now **replace instead of push**; the store picker keeps the page's other params.
- **The list remembers where you were** (per browser tab, `sessionStorage`): opening a row saves the list's URL, scroll and row. Coming back (our "‹ List" link or the browser's own Back) restores the scroll and marks the row with a brief accent rail + tint that fades in about 2 s (color only, so it stays under reduced motion); keyboard focus lands on it. Inventory → product, Restock → item, Orders → day → PO, Uploads → scan → page review. Page review keeps the mark on the page you were last on as the ‹ › stepper moves.
- **One press, one step:** the "‹ List" link steps back through history when the list is exactly the previous entry (Navigation API), so the browser's Back afterwards leaves the list instead of returning to the detail. From a deep link it is the old fixed link. Page review's ← now checks the previous entry is in Uploads (it used `history.length > 1`, which left Coop on a deep link in a tab with other history).
- **Flags:** opening a BA's form is now a Back step (`?open=`, new `useDrillIn`): the browser's Back returns to the tiles with the tile marked; "All BAs" does the same.
- **Dialogs:** the shared `Modal` (Inventory ship / warehouse / price / settings, Restock decision and settings) owns one history entry while open (`useBackToClose`), so the browser's Back, a mouse back button or a trackpad swipe closes the dialog instead of leaving the page. Not applied to dialogs that navigate as they close (the scan delete confirmations), where a step back could race the navigation.
- Not built: "the page leaves the way it came" (a shared-element transition from row to page). Rule 1 does most of the work; a View Transitions spike would come first.

Verified in a local browser (Playwright, staging data): same URL, exact scroll and marked + focused row on return for Inventory, Restock, Orders, Uploads, scan board (incl. stepping pages), Flags; the next Back leaves the page each time; dialogs close on Back; phone-width cards. Code: `src/back-nav.ts` (pure, unit-tested in `test/back-nav.test.ts`), `components/analyst/back-nav.tsx`, `[data-kept]` styles in `app/globals.css`.
## 2026-11-24 — Scan review: the page no longer drops to the upside-down browser viewer

The scan pane gave up on its own page view after a fixed 10 seconds and fell back to the browser's PDF viewer, which shows the stored file as scanned (often upside down) with no row box. A split scan page is about 2.7 MB, plus a 1.3 MB page renderer on first open, so ordinary connections crossed 10 s (reproduced at ~2 Mbps: fallback at 38 s). It now falls back only if the download stops making progress for 20 s, shows "Loading the scan · N%" while it comes in, cancels a half-drawn page when the reviewer steps to the next one (so two pages never draw on one canvas), and if it does fall back says so with a Try again button. Also: the 3px bar on the hovered row no longer sits on the first letters of the item code (the item column gets a fixed left padding).

## 2026-11-24 — Scan page: cards in a row are the same size

Per BA and Per store cards no longer size to their own content. The grids had `items-start`, so a card with fewer pills or no Change BA footer (e.g. "No BA on the form") came out shorter than its neighbours. Cards now stretch to the tallest in their row, with the bottom action (Change BA, Confirm store, Review) pinned to the bottom so it lines up across the row.

## 2026-11-24 — Scan page: Per store and Per BA cards match the Per file list

The store and BA cards now speak the same visual language as the refreshed Per file list. Card titles use the sans face (the serif stays on the page title only), and period and BA sit on one quiet line with small icons instead of a mono date. Page coverage (pages 1 to 5) sits in the same tray as the view tabs and pager, and the form version uses the coloured Legacy / V1 / V2 pill. Store section headings drop the rule and serif for a sans title with a count pill. "Confirm store" is a calmer 36px button with press feedback, and the hover-only "Review →" becomes an always-visible "Review ›". BA cards get the rounded initials tile from the Per file rows, a chevron to show they open, "no store yet" instead of "0 stores", and Change BA in a footer only when it applies (no empty strip on "No BA on the form").

## 2026-11-23 — Scan page: refreshed Per file list and pager

The Per file list on the scan page now leads with the page number: each row has a numbered tile, "Page 7 of 30" with the total quieter, and the page's type ("Inventory form", "Sales report", "Blank page") instead of the generic "Inventory scan". The scan-name pill on every row is gone unless the list mixes scans (the header already names the scan). Delete shows on hover on mouse devices (always on touch), and a chevron marks each row as opening its review. The range, per-page switch and pager now sit in a footer inside the list card, styled as the same segmented trays as the view tabs: the current page is raised in the tray instead of a filled green square. The shared `Pagination` component gains this as an opt-in `variant="segmented"`; its other 19 uses keep the boxed look.

## 2026-11-23 — Scan page: refreshed header; Per file is the default view

The scan page header is redesigned: the scan's name is a proper title (file name in mono beneath) with Delete scan beside it; the form-version cards become one panel of segments with a thin bar showing the scan's version mix; the view switch is a segmented control whose highlight slides to the chosen tab on click. Per file is now the first tab and the default view (plain scan links land on it); Per store and Per BA are a tab away, and links that name a view keep it.

## 2026-11-23 — Scan review: no tag over the handwriting; the page fills wide screens

The code tag drawn beside the pointed row on the scan is removed. On pages with almost no left margin it moved past the row's right end and covered the handwritten numbers, and on narrow margins it was truncated to "EDNH..."; the tinted row in the list already names the item, so the scan shows only the tilted box. The review screens also stopped shrinking to their content: the centred wrapper had no `w-full`, so with the left drawer collapsed the page sat in a ~1,400px column with empty bands either side. It now fills the main column up to 140rem, and the scan pane widens to 45% on 2xl screens (at a 2,000px window the scan goes from about 600px to 820px wide).

## 2026-11-23 — Scan review: the hovered row is highlighted in the list too; "Show in scan" retired

The row the reviewer points at is now tinted in the rows list as well (the same primary tint as its box on the scan, plus a left bar), so the pair reads at a glance. The per-row "Show in scan" crosshair is removed: hovering or focusing a row now boxes it on the always-visible scan, which does the same job without opening the enlarged view. Existing uploads from today (the Oct 16 to 31 scans) were backfilled with row boxes and page slant on Nichido Staging (53 pages, 2,558 rows, $0.87 at normal price) so they get the box too.

## 2026-11-23 — Scan review: the row box tilts with slanted pages, follows the flag navigator, and carries the reader's note

Step 4 of the scan-review plan (polish). Scans are often slightly slanted (up to about 1.4° on the October scan), so a straight box drifts off its row toward the far edge. The page's slant is now measured on the server from the same 1000 px image the row-box request uses (`src/goldline-slant.ts`: neighbouring narrow strips across the ruled table, each shift refined to a fraction of a pixel; within about 0.2° of the hand measurements on six answer-key pages), carried in the box request's batch id, and stored on the page (`slant` on the extraction document, no schema change) when its boxes are set. Review tilts the box around the ITEM# column. The box also follows the flag navigator (jumping to the next flagged row points the scan at it), turns with the page when the reviewer used Rotate 180°, and carries a tag with the item code and the reader's "could be" note, placed in the page's left margin so it never covers the neighbouring rows. Pages read before this keep a straight box.

## 2026-11-23 — Scan review: hover a row to box it on the scan (row boxes from the read batch, flagged)

Step 3 of the scan-review plan, modelled on the answer-key checking page. With `GOLDLINE_READ_BOXES_COMPANIES` listing a company (needs batch mode and the sharper page images), each page's batch carries a second, small request beside the read: the upright page at 1000 px plus the printed product rows in order (template item rows, or for Legacy the manifest the reader is given), asking where each row sits. The poller turns that into page fractions on the extracted rows' existing `box` field (no schema change), matching rows by code and occurrence; a box outside the page, taller than 6% of it, or an answer with more than a tenth of its rows out of order is dropped, so review falls back to the template band. The read itself is untouched and a failed box request never holds up a page; its tokens are added to the page's read-log usage. In review, hovering or focusing a row draws a light box on the scan beside the rows and scrolls the scan only when the row is out of view. Checked on two real Legacy pages: every manifest row boxed, median 0.05 of a row from the hand-checked positions, about $0.0085 a page at batch price (about $0.60 per 98-page scan).

## 2026-11-23 — Reconciliation: the PO leg (NICH-17), the PO form, and a per-product view

Justin's notebook matrix is now the reconciliation: **Watsons · Inventory · PO**, a check or an x each, eight rows in two groups. Active (on the PO form): all good · not on the form (Nichido updates the form) · no Watsons sales (Watsons to audit) · **check delivery** (on the PO, not counted, not selling; new row, user's pick). Inactive (not on the PO form): phasing out (no action, track until it runs out) · for accounting · Watsons audit · retire candidate (flag only, never auto-retire). The Audit tab is now **Reconcile** with three views: **By store** (rows grouped under one header per state that carries who acts and the step), **By product** (every counted store in a month, one stacked bar per product, expand for the stores), and **PO form**.

**Decisions (Nov 23).**
- **The PO leg is Nichido's paper PURCHASE ORDER FORM, not Coop's F12 orders.** F12 purchase orders come out of the restock run, which already skips non-PO products, so using them would be circular. The form is catalog-wide: a product printed on it is active.
- **The latest activated PO form wins, in full.** No lookback window. An upload (xlsx, or pdf read by the Goldline Claude reader) becomes a **draft**; the admin sees what was read, what changes against the current form (added / dropped), printed lines that matched no product, and can switch any product on or off by hand before **Make this the PO form**. Older forms are kept as "Replaced".
- **Reading the form is deterministic.** The form is free text (family headings, shades under them, selling notes and Tagalog keywords in the same cells), so `src/goldline-po-form.ts` splits it into heading/shade phrases, drops notes, and matches each phrase to one catalog product (family + shade, the form's abbreviations like "I. Glow", "TWC", "TCC E/S", numbered shades, lash codes). A PDF is only transcribed by the model; it never picks products. On the real sample: 242 of 286 products on the form, 2 printed lines unmatched (pinned in `test/goldline-po-form.test.ts`).
- **Inventory is a yes only with stock on hand**: a counted zero (or a blank) is a no.
- **Which rows show:** every product on the PO, plus any product on this month's form or sold this month. An inactive product with nothing anywhere only shows while it is still printed on the store's form (the "stock hit zero" signal).
- **Restock holds products not on the PO form** (new hold reason "Not on the PO form"), only once a PO form is active. Before that, every product that isn't retired counts as active and the pages say so.
- Audit only (the MVP): nothing is written to flags, nothing is retired.

Schema: `supabase/nichido/p4_po_form.sql` (`po_forms`, `po_form_items`, `activate_po_form`), applied to Nichido Staging; prod after review.

## 2026-11-23 — Uploads: "Keep this page open" leads the upload status until every scan is up

Follow-up to the several-PDFs fix. The card header still said "you can leave this page or refresh" while the status below said to keep it open; and even a single scan is not safe to leave while its PDF is uploading (the file goes up from the browser; only the reading is on the server). Now the upload status opens with a banner in the warning colour, "Keep this page open", for as long as any PDF is still uploading, then turns to a calm "All scans uploaded" (or "Scan uploaded") once leaving is safe. Several PDFs get a numbered list (uploaded ✓ / N% / waiting) above the current progress bar, the header reads "Uploading 2 scans" with "Scan 1 of 2 is N% uploaded", and the browser asks before leaving while an upload is in flight (it never did on the server path).

## 2026-11-23 — Event lead contacts: spin voucher winners with no website order (RET-13B, Stage 9D)

`/customers/leads` gains a filter **Won a voucher, no website order since (N)**, so Syl can bump booth winners who never came to the website. While it is on the table adds Website order since spin (No / PH date / Unknown), Last logged contact and a **Log contact** button per email lead (the existing `ContactLogDialog`), plus **Download CSV**; Copy emails works on the filtered rows. A summary line counts voucher winners, those who ordered since, and Instagram-only leads. A note says public codes like GRAND300 have no recipient list: Coop can only show who used them (Website CRM, Used code (any order)).

**Decisions.**
- **Vouchers are the four discount prizes by label** (`VOUCHER_PRIZES`: ₱300 Off, 30% Off, 35% Off, Free Shipping); item prizes and unknown raw prize ids are not vouchers.
- **Any counted (non-test) website order by the lead's email at or after the spin means "used".** The lead row carries no code and the data cannot tell a website code from a booth discount. A winner who ordered without the voucher drops off the list; accepted until the storefront exposes per-prize codes.
- **Unknown is never "not used".** CRM orders unread gives Unknown; an Instagram-only lead (no email) is counted apart and never listed.
- **Computed on the server** (`spinVoucherState` in `src/spin-voucher.ts`): the CRM orders list stays off the browser, only state and first order date per lead ship. The event page's lead block does not pass the new props, so it is unchanged. Page only, no Ask Coop.
- The CSV has no voucher code and no recovery link; nothing sends.

## 2026-11-23 — Website CRM: "Birthday voucher not used" (RET-13A, Stage 9D)

Syl's priority B(b), birthday half: a bump list of customers who were sent this year's birthday voucher and have not used it. **Decision: it is a cohort field plus one built-in, not a new page.** These are CRM customers, so the Customers table already gives CSV, Log contact, Last contacted, the profile and Ask Coop. New cohort field **Birthday voucher (this year)** (`bday`, is / is not: Sent, not used · Sent, expired unused · Sent and used · Not sent this year) and the built-in cohort **Birthday voucher not used** (`bday is unused`), listed through `matchesCohort` under "Built in". While it is selected the table adds a Birthday voucher column (Sent, not used · expires Dec 3 / Expired / Used) and the CSV adds the same column.
Decisions (owner defaults): only this PH year's newest voucher counts (earlier years read "Not sent this year", even if used); "used" = a counted (non-test) order of theirs with a `BDAY-` code at or after the send (orders keep only the `BDAY-` prefix, so which voucher is not knowable); an expired unused voucher is its own value and is **left out of the bump list** (it can no longer be used), a saved cohort can still pick it; no expiry known counts as unused; a date-only expiry lasts to the end of that PH day. The ledger or the orders list unread = unknown on every row, so nobody is listed as "not used" (Ask Coop adds a partial_coverage note). `projectBirthdayVoucher` now keeps `expiresAt` (not secret); the code and amount are still never projected, shown or exported. One helper, `withVoucherFacts`, sets the codes-used and birthday facts for the page and Ask Coop, so the preview count equals the page count. Ask Coop drafts it from "got a birthday voucher and didn't use it". Nothing sends. The spin-wheel half (RET-13B) ships separately.

## 2026-11-23 — Website CRM: cohort field "Used code (any order)" (RET-12, Stage 9C)

Syl's priority A and B(a): pick customers by any code they ever used (GRAND300 on a later order), not only the first order's code, and find buyers who never used any code. Cohort rules gain one field, **Used code (any order)** (`anycode`, is / is not), next to First-order code. `enrichCustomers` now keeps `codesUsed` per customer (every code key on any counted order, through `firstOrderCode([code])`, so `BDAY-` is the birthday voucher and `BUNDLE-` collapses; test orders count nowhere), so the page, the builder preview and Ask Coop's list/draft tools get it with no new wiring. Sentences: "Used code X on any order", "Never used code X", value "no code" = "Never used any code" / "Used a code on some order". The builder suggests every code with buyers (`codesUsedList`); `propose_crm_cohort`'s description maps "used X on any order" and "never used any code" onto it (no new tool, no SQL).
Decisions (owner defaults): it is a set field, so "is not X" includes code-less buyers; a customer with no counted order is unknown, never "never used any code" (use Orders exactly 0); a birthday code counts as "used a code" (exclude it with "Never used a birthday voucher"). With "exactly 1 order", any-order equals first-order, so the new people come from rules like "last order 60+ days ago". Known limit: orders read capped at 1,000, older code use can be missed (existing cap warning).

## 2026-11-23 — Website CRM: Vouchers used in the Customers table and on the profile (RET-11, Stage 8D)

The owner asked to see which vouchers each customer actually used, in the table ("nasa table sana"), next to the vouchers we sent. The Customers table on `/customers/website-crm` gains a **Vouchers used** column right after Orders: one chip per redeemed discount code (labels deduplicated, ×N when a code was used more than once), each use's order, PH date and amount saved on hover, "—" when none. It sorts by uses through the existing header sort, most first on the first click. The CSV gains a "Vouchers used" column (labels joined with "; "). The profile drawer's stat strip gains a **Vouchers used** tile: the count, then one line per use, newest first ("RETURN30 · order #1140 · Jul 19, 2026 · ₱30.00 saved"); "No discount code on any order" when there is none.

At the same time the **Tier**, **To Platinum** and **Spend (year)** columns come off the Customers table (and the tier label, To Platinum bar and Spend (yr) off the phone card). **Decision:** owner, 2026-11-23: "kahit wala na to muna", "pati to kahit nakahide", "hide din ito". They are hidden *for now*, not dropped: the CSV keeps all three columns, the Tier filter stays, and the profile still shows the tier, spend this membership year and the To Platinum bar.

**Decisions.**
- **The discount amount is now projected.** `projectOrder` keeps `raw.discount_codes[].amount` as `discountAmounts`, a parallel array index for index with `discountCodes`. A parallel array is the smallest change: every existing consumer of `discountCodes` (RET-06 cohorts, the timeline, Ask Coop) is untouched. The `BDAY-` cut still applies, so a birthday code never reaches the page, and it reads "Birthday voucher" (`voucherLabel`, built on `firstOrderCode`, so `BUNDLE-` codes collapse to "BUNDLE (auto)" here too).
- **One pure function**, `customerVouchers(row, orders)` in `src/crm-compute.ts`, matches orders exactly like `customerOrders` / the timeline: one entry per code per counted order, newest first, test orders excluded. Orders not read → `null` → "unknown", never 0. No new fetch. Test: `test/crm-vouchers-used.test.ts`.
- **Ask Coop is unchanged.** It still withholds voucher codes; "who used RETURN30?" and a cohort rule "ever used code X" are later (RET-11 story, "Later").

## 2026-11-23 — Event lead contacts: search box

The contact list on `/customers/leads` (and each event page's lead block, same component) gains a search box: name, email, Instagram handle (with or without "@"), pet, or mobile (spaces and dashes ignored). It narrows the list, the "n of N" count and the Copy emails button together, alongside the Prize and Collected filters. **Decision:** client-side, over the leads the page already holds (no new read), with the matcher as one pure function, `matchesLeadSearch` (`src/spin-leads-types.ts`, `test/spin-leads-search.test.ts`).
## 2026-11-23 — Uploads: several scan PDFs in one drop each go to the server as their own scan

Reported on staging: dropping two whole-scan PDFs together (the Oct 16 to 31 forms) silently fell back to the client-driven path. It still read through the same server pipeline, but the browser had to split and send all 65 pages (the tab had to stay open), the typed upload name was dropped, and all pages were grouped as one store's form. Now, when server-driven reading is on and every file in the drop is a PDF, each PDF is uploaded as its own server-read scan, one after another; a typed name is kept on each with " · part 1", " · part 2". The upload status shows "Scan 1 of 2" and asks to keep the page open until the last scan has uploaded (reading continues on the server after that). The confirm dialog says so before starting. Drops that include a CSV/XLSX keep the client path. The rule lives in `components/analyst/server-scan-plan.ts` with tests.
## 2026-11-23 — Scan review: the scan sits beside the numbers, with pinch zoom and click to enlarge

Step 2 of the scan-review plan (modelled on the answer-key checking page). The small, non-interactive PDF preview is replaced by the page renderer itself, always on screen: a pane about 40% wide beside the rows on desktop (sticky, viewport height), stacked above the rows on phones (45% of the screen) instead of the "View the scan" link. Zoom by the buttons, a trackpad pinch (ctrl+wheel; Safari gesture events) or a two-finger pinch on touch screens, always around the point under the pointer; drag to pan with a mouse; a click or tap that doesn't move opens the enlarged view, which now fits the whole page to the screen and is rendered at the top of the document (it used to sit inside a container that broke `position: fixed`, so it was sized to the content and offset by the sidebar). The page re-fits when the pane is resized. Rotate 180° moved into the scan toolbar next to Enlarge and zoom. Both review screens. Step 3 (exact row box on hover) can reuse the existing per-row `box` field the review already draws; no reader today fills it.

## 2026-11-23 — Scan review: upside-down pages show upright, with a Rotate 180° button

Step 1 of the scan-review plan (side by side with a row pointer, like the answer-key checking page). The reader turns an upside-down page only in memory while it reads; the stored file keeps the scanner's orientation, so review showed those pages upside down (28 of 98 on the October scan). Review now turns each page by the orientation the classifier saved (`uploads.orientation`, now selected with the upload row): the page renderer in the enlarged view rotates the page itself (pdf.js viewport rotation, so the approximate row band, which is in upright coordinates, still lands right), and the small preview is turned with CSS with the browser PDF toolbar hidden while turned. A Rotate 180° button (next to Open, and in the enlarged view's toolbar) flips any page the detection got wrong; the flip is remembered per upload in that browser only. "Open in new tab" still serves the raw file. Both review screens (one page at a time, and a single upload). Note for prod promotion: Nichido prod's `uploads` has no `orientation` column yet.

## 2026-11-23 — Upload form: the "ready to upload" list comes into view when files are added

Reported on staging: after typing a name in "Name this upload" and then dropping a scan, nothing seemed to happen, so it looked like the file could not be uploaded. The staged list always rendered, but below the tall drop zone; the name field pushes it further down, off the first screen. Now, whenever files are added the list scrolls into view (`block: 'nearest'`, instant under reduced motion), its count is announced politely to screen readers, and while files are staged the drop zone shrinks to a one-line "Drop more files here or browse" (no illustration or file-type legend) so the list sits right under it. Upload flow, confirm dialog and naming are unchanged.

## 2026-11-20 — Goldline OCR: the reader names the numbers it is unsure of (flagged)

Measured on the hand-checked answer key, the read's confidence did not point at its mistakes: with sharper images on, rows at confidence <= 0.6 held only 26% of the wrong rows on the V1/V2 key pages (the model's single per-row score, the paper family-total check and row math together). With `GOLDLINE_READ_UNSURE=1` (needs `GOLDLINE_READ_P1=1`), each row may also list the cells the reader is genuinely unsure of and its second reading (`unsure: [{col, alt}]`, alt -1 = blank). The mapper drops those rows to confidence <= 0.45 and writes the second reading into the existing `alt` note ("ending on hand could be 39"); values are never changed. A/B on 7 V1/V2 key pages, 2 reads each, with bands: wrong rows caught at <= 0.6 went 11/42 (26%) to 30/42 (71%), rows flagged 89 to 131 of 714, accuracy unchanged (96.9%), output tokens unchanged. Several of the remaining misses are answer-key rows whose numbers do not add up, now sent back for re-check.

## 2026-11-20 — Goldline OCR: ship the page renderer's files with the read routes (bands actually render on Vercel)

The first staging run with `GOLDLINE_READ_BANDS_COMPANIES` on (#651) read every page from the PDF: on Vercel each render failed with `Cannot find module 'pdfjs-dist/package.json'` and fell back silently. `pdf-to-img` finds its own nested `pdfjs-dist` with `require.resolve('pdfjs-dist/package.json')` and loads fonts, cmaps and wasm by path, and the crop code loads `@napi-rs/canvas`'s native binary; the file trace follows none of that. `outputFileTracingIncludes` now ships `pdf-to-img/**` and `@napi-rs/**` with `/api/goldline/*` (verified in the `read-page`, `upload` and `batch-poll` `.nft.json` traces). This also means the earlier L6 downscale lever, which renders through the same library, could never have run on Vercel.

## 2026-11-20 — Goldline OCR: sharper page images (300 dpi bands) and batched Legacy reads (both flagged, staging)

Measured against the hand-checked answer key (plan `knowledge/tasks/2026-11-19-handwriting-read-accuracy.md`).

- **Sharper page images (`GOLDLINE_READ_BANDS_COMPANIES`, off by default; off = the PDF as today).** Sent as a PDF, a scan page reaches the model at roughly 90 dpi (~1,600 tokens), so dense handwriting blurs. A whole page sent as one 300 dpi image is shrunk by the API to ~180 dpi, but horizontal bands of the page are kept at full 300 dpi. The read now gets a 1600 px page image (layout, row alignment) plus ~5 overlapping full-width 300 dpi bands (digits), rendered server-side with `pdf-to-img` + `@napi-rs/canvas` (`src/goldline-page-bands.ts`, ~5 s per page). Render failure falls back to the PDF. On the four hardest answer-key pages: filled cells read right 82.6% (PDF) to 94.1%, rows with an error 21.5% to 9.6%; ~+18k input tokens and slightly fewer output tokens per page (~+$1 to $1.50 per 98-page scan in batch mode).
- **Batched Legacy reads (`GOLDLINE_BATCH_LEGACY_COMPANIES`, needs `GOLDLINE_BATCH_READ_COMPANIES`).** L7 batched only the template read, so ~10 Legacy pages per scan still read inline at full price. They can now go through the Message Batches API too; the poller maps them with the shared `mapInventoryRead`. Saves roughly $0.30 to $0.40 per scan.
- `extractInventoryPage` split into `buildInventoryReadParams` + `mapInventoryRead` (same behaviour) so the Legacy body can be batched.

## 2026-11-20 — Goldline OCR: V2 pages stop losing their count columns; flagged P1 read places numbers on the right row

Measured against a hand-checked answer key (11 scan pages of the Oct 30 98-page scan; plan `knowledge/tasks/2026-11-19-handwriting-read-accuracy.md`).

- **V2 fix (always on).** The template read's structured output listed each row's fields in V1's printed order (stockroom, drawer, selling, delivery, ending). Structured outputs emit properties in schema order, and on V2 the paper prints Delivery first, so the model wrote `delivery` first and was then locked out of Stockroom / Drawer / Selling: V2 pages came back with only Delivery + Ending (48 to 116 numbers lost per page on staging). `anchoredSchemaFor` now orders the fields by each version's printed columns. V2 filled cells read right: 45% to 92% on the answer key. V1 is unchanged (same order as before).
- **P1 read (flag `GOLDLINE_READ_P1=1`, off by default; off = today's read).** Rows are keyed by the printed ITEM# read on the same line as the handwriting instead of a counted index; the writer's consistent per-family offset decides numbers that straddle a ruled line; the reader re-checks row math and the handwritten per-family peso total before answering (still reports only what is written), and the mapper lowers `confidence` where those checks still fail. V1: 78% to 87% of filled cells right, rows with an error 27% to 16%, numbers on the wrong row 10.2 to 5.4 per page. V2 (with the fix): 92% to 94%, wrong-row numbers 1.8 to 0. Cost: about 65% more output tokens on the anchored read (it checks its work).
- Same `ExtractedPage` output and fields; no review-UI or schema changes. The batch poller maps either output shape (`mapAnchoredOutput`), so a batch submitted before a flag flip still ingests.

## 2026-11-19 — Uploads: Per BA drill-down keeps the scan scoped to its upload drop

Following #639/#643's `?batch=` scope: on the scan detail, the version cards, view toggle, and per-file Back all preserved the batch, but the **BA cards** (Per BA view) did not. Clicking a BA linked to `/uploads/scan/[source]?view=store&ba=...` with no `batch`, so the store view re-merged every re-upload of the filename (the "337 forms" inflation). `BaCards` now takes `batchId` and appends `&batch=${batchId}` to the drill-down link, so Per BA → a BA stays on the one drop. Navigation only; no data change.

## 2026-11-19 — Uploads: drop the "Set aside" page-number list from the scan detail

The scan detail (Per store view) ended with a **Set aside** card listing every sales-report, blank and needs-placing page as a page-number chip. On a 98-page scan re-uploaded several times that became hundreds of repeated chips (377 on the Oct 30 scan) and the owner found no value in it: the chips weren't clickable and the counts already show on the Uploads card. Removed the section (and its `PARKED_GROUPS` / `parkedPageNo` helpers) from `components/analyst/triage-board.tsx`. `data.parked` is still loaded, so the empty-state copy and anything else reading it are unaffected. UI only; no data change.

## 2026-11-19 — Goldline review: "Paper reads" hint ignores a dropped family prefix

The review grid shows `Paper reads: "..."` when a row's transcribed name differs from the catalog name, to catch a misread code or a stale label. But catalog names carry a family/type prefix the paper omits (catalog "Lip Stain Caramel Swirl" vs paper "Caramel Swirl"), so the hint fired on nearly every row as noise. `printedNameConflict` now treats a pure whole-word prefix/suffix difference (and a `(Bestseller)` tag) as the same product, so the hint stays quiet for those and still flags a genuine mismatch like "BB 03 Beige" vs "BB 04 Beige". Display heuristic only; tests added.

## 2026-11-19 — Goldline: load form_version with the upload so the per-version column order actually applies

The review grid's version-aware column order (the two entries below) was a no-op in practice: neither query that feeds a review surface selected `form_version`. `getUpload` (per-file review) and `getBatchPages` (batch review) both left it off their `select(...)`, so `upload.form_version` was `undefined` and `colsForVersion(undefined)` always returned the default order, a V2 page still showed `Stk · Drw · Sell · Dlv · End`. Both selects now include `form_version`, so the grid orders columns by the page's real version (V2 leads with Delivery). Data/query change only; no schema change.

## 2026-11-19 — Uploads: per-file review Back keeps the scan scoped to its upload drop

Going into a page's per-file review and hitting **Back** (or the breadcrumb) landed on the scan detail **without** the `?batch=` scope, so it re-merged every re-upload of the same filename (e.g. "337 forms" across all drops instead of this drop's pages). `app/uploads/[id]` built its `scanHref` / `backHref` / `scopeHref` from `/uploads/scan/[source]` with no batch param, even though `upload.batch_id` is on hand. Now those links carry `batch=${upload.batch_id}`, so Back returns to the same single-drop scan view the reviewer came from (PR #639's scope, preserved through the round trip). Navigation only; no data change.

## 2026-11-19 — Goldline review grid: apply the version column order to the per-file review too

Follow-up: the column reorder was wired into the batch review but not the **per-file one-page review** (`UploadReview`, `app/uploads/[id]`), the surface a reviewer lands on from a scan tile. So a V2 page still showed `Stk · Drw · Sell · Dlv · End` there. `UploadReview` now passes `version={upload.form_version}` to `ReviewRows` as well, so both review surfaces order columns by the form version (V2 leads with Delivery). Display only; no data change.

## 2026-11-19 — Goldline review grid: count columns follow the form version's printed order

The scan review grid (`ReviewRows`, the "form grid") always painted its five count columns in one fixed order, `Stk · Drw · Sell · Dlv · End` (V1's layout), for every version. On a **V2** form that doesn't match the paper, which prints **Delivery first** (`Dlv · Stk · Drw · Sell · End`). This was **display only**: the reads were correct (each count is stored by field, not by column position), so totals, commit, and the saved data were never affected, the columns were just drawn in the wrong left-to-right order for V2.

Now the grid orders its columns by the page's detected `form_version`: V2 leads with Delivery, V1 and Legacy keep the default (V1 already matches; Legacy's deducted model doesn't map to these three-location columns). Column order logic moved to a pure, tested `components/analyst/review-grid-cols.ts` (`colsForVersion`); `review-rows.tsx` re-exports `COLS`/`ColKey` unchanged and takes a new optional `version` prop, passed from `batch-review` as `cur.upload.form_version`. No value moves; cells stay keyed by field. Tests cover the V2 reorder, the V1/Legacy default, and that the column set is only reordered (never added to or dropped from).

## 2026-11-19 — Goldline OCR: version-faithful form templates (the reader anchors per version, not per page)

The template-anchored read pinned each page to a **page-only** manifest (`MANIFESTS[page]`), shared across every form version. But the three form layouts (Legacy, V1, V2) carry the same catalog **paginated differently** (e.g. Trulashes De Luxe is on V1 page 4 but V2 page 5; Tinted Brow Gel / Clear Mascara / Length & Curl are on V1 page 3 but V2 page 4; V2 trimmed the eyeshadow shade list V1/Legacy keep full), so a page-only template made the reader flag real printed rows (De Luxe) as "handwritten".

- **Source of truth:** `docs/form-templates/{Legacy,V1,V2}/INV_FORM_*.xlsx` — one workbook per (version, page), transcribed cell-for-cell from the `public/form-versions` reference scans (real `ITEM # / PRODUCT / PRICE` + the version's count columns, section bands, merged per-family totals, `PAGE #/TOTAL` footer). 808 rows across 15 pages.
- **Generated module:** `scripts/gen-form-templates.py` emits `src/goldline-form-templates.generated.ts` (each version's printed row list with its family band + printed price). Regenerate with `python3 scripts/gen-form-templates.py`.
- **Wiring:** `getFormTemplate(companyId, version, page)` now builds from the generated per-version rows when `templateReadEnabled(companyId)` is on, reusing `buildFormTemplate` (grouping + price come straight from the form, so a code the catalog is missing still carries its printed band + price, no catalog join). **Flag-off, or any version/page with no generated data, falls through to the original `MANIFESTS` + catalog path byte-identically.** Legacy still reads via its own path; the generated V1/V2 rows are what the anchored reader now anchors to.

Staging only (gated by `GOLDLINE_TEMPLATE_READ_COMPANIES`). Typecheck clean on the changed files; new tests cover the De Luxe placement, the trimmed-vs-full eyeshadow list, Legacy-only SKUs, and the page-1 row count.

## 2026-11-19 — Uploads: scan detail is one upload drop, not every re-upload of the filename

The scan detail page (`/uploads/scan/[source]`) grouped by the file's **name**, so re-uploading the same scan (e.g. the OCR A/B runs) piled every upload into one view — the version summary cards showed, say, "315 forms" across 13 uploads while the page below showed the single upload's 98 pages. Now the Uploads list tiles link with the drop's `batch_id` (`?batch=`), and the scan page scopes its board, version cards, file list, name, and delete to that one upload when the param is present. `triageBoard` takes an optional `batchId`; `loadTriageBoard` filters to it (and the DB read narrows by `batch_id`). **Back-compatible:** without `?batch` (old links/bookmarks), the page keeps its legacy by-filename behavior. Known follow-up: the per-file review ‹ › stepper (`scanScopeIds`) still steps by source, not batch. Typecheck clean; full suite green.

## 2026-11-19 — Goldline OCR L7: fix the upload progress freezing on the batched tail

With L7 batch mode on, the live upload progress ("N of 98 read") froze near the end (e.g. "85 of 98 · 13 waiting") even though the server finished every page, because the new `queued_batch` status fell through the three status helpers that drive progress: `isSettledStatus` treated it as settled (so the uploader stopped polling), `summarizeScanRows` counted it as neither done nor in-flight (so it showed as "waiting" via total − done), and `latestActiveScan` looked only for `queued`/`processing` (so the refresh-surviving indicator stopped). Now `queued_batch` is handled everywhere as **in flight** (shown as "Processing"): the uploader keeps polling until the batch poller ingests each page and it reaches a terminal state. Cosmetic only, no data was ever lost (the DB always completed); a refresh already showed the true state. Tests added for the `queued_batch` path.

## 2026-11-20 — Ask Coop drafts, suggests and reads customer cohorts (RET-10, Stage 9B)

The owner describes a cohort and does not build it. A new Ask Coop tool, **`propose_crm_cohort`**, turns a sentence like "Make a cohort: Circuit Makati buyers who haven't reordered" into a group, a name and a rule over the same closed field list as the 9A builder. Code then validates the draft with the builder's own validator and counts the preview with the page's evaluator (`cohortPreview` = `matchesCohort` over `customerRows`: count, repeat rate, up to five first names). Ask Coop draws the draft as a block with **Save cohort** and **Adjust the rule**. `{suggest: true}` drafts the first-order codes with buyers that no saved cohort covers yet (`cohortSuggestions` over RET-06 `codeCohorts`), for "what cohorts should we track?". `list_crm_customers` now reads saved cohorts:
- `cohort` filters by one cohort's label ("Event · Circuit Makati");
- `group_by cohort_group` + `cohort_group` compares every cohort in a group ("repeat rate by event"; only 5+ buyers are ranked, smaller ones are flagged and kept out of the chart);
- `not_contacted_days` (0/7/14/30/60/90/180) answers "who from Circuit Makati haven't we contacted in 30 days".

An unknown cohort or group is refused with the valid labels before any CRM read. On the Website CRM page, a **Describe a cohort… ✦ Ask Coop** box sends the sentence to Ask Coop. One-click chips for uncovered codes open the same draft card in place (rename the group and name, then Save). Adjust opens the 9A builder pre-filled. A draft in the drawer reaches it through `?cohort_draft=`, and "Open in the Website CRM" after a save uses `?cohort=<id>`; both are read once and removed from the address.

**Decisions.**
- **Ask Coop drafts, a person saves** (`knowledge/best-practices/chat-proposed-writes.md`). The tool has no write path. Saved cohorts reach the chat read-only through a route seam (`app/api/chat/cohorts-seam.ts` → `getCustomerCohorts`); the chat tree never imports the cohort actions (architecture test). Save is a click that calls 9A's `createCohort(input, 'ask_coop')` as the signed-in user, which re-validates everything and logs `cohort_saved` with origin `ask_coop` (the Adjust path keeps that origin too). The model is told in every result that the draft is not saved. `save_cohort` / `create_cohort` are in the negative suite as unknown tools.
- **Not strict, unlike the best-practice doc's rule 2.** The strict schema is pinned at 8,099 bytes, because a larger compiled grammar broke PROD (`knowledge/lessons/strict-tool-grammar-cap.md`). So `propose_crm_cohort` is non-strict like the other CRM tools: code refuses unknown keys and runs `readCohortInput`. The total tool count is now 24, exactly at our own sanity ceiling. The next tool needs a decision.
- **First names stay off the model's side.** They are in the block only (the owner's screen), never in the tool result the model reads.
- **The page box hands off to the drawer** instead of calling the model from a new server action. It is the same tool, route, guards and rate limit, with no second model call site (YAGNI).
- **`not_contacted_days` is an addition to the plan**, which named only `cohort` and `group_by`. Without it, golden question 3 would make the model filter dates itself. It is evaluated by the same `lcdays` condition.
- **No skill text.** A one-line crm-tools topic addition pushed the topic to 571 estimated tokens (budget 500), so it was dropped instead of raising the budget. The tool description and every result's `say` carry the rule.

Tests: `test/chat-crm-cohorts.test.ts` and `test/customer-cohorts-9b.test.ts` (invalid drafts refused in plain words with no CRM read, preview = page evaluator incl. contact conditions, duplicate label refused, no-write-path loop with an obedient model, Save writes `created_by` = viewer with origin `ask_coop`, cohort / group / not-contacted reads, unknown labels refused, drawer storage keeps a valid draft and drops a malformed one); allowlist, tool-def, loop and architecture lists updated. Checked locally (Docker Supabase, fake CRM, a scripted fake Messages API: no live model run) through the UI: the three golden questions, the Save → Cohort menu path, the suggestion card and Adjust.

## 2026-11-20 — Website CRM: rule-based customer cohorts (RET-10, Stage 9A)

The Customers tab's Repeat promo / Win-back buttons become a **Cohort menu**. Built in: All customers, Repeat promo, Win-back (still listed through `inAudience`, so those lists are exactly what they were). Below them, saved cohorts grouped by their group with live counts, e.g. **Event · Circuit Makati**. **+ New cohort** opens a builder: a group (≤ 24) and a name (≤ 48), then conditions that must all hold, over a closed field list shown by plain labels (first-order code, first order date, orders, days since last order, lifetime spend, membership-year spend, tier, days since last contacted, times contacted, email consent). The builder previews the rule as a sentence ("First order used code CIRCUIT10, and has exactly 1 order"), the count and the repeat buyer rate against the 25% target. Choosing a cohort shows a bar with the rule, the count, the rate vs target and who saved it. A **Cohorts** column (desktop and phone cards) and the profile drawer show each customer's labels, with the matching rule on hover. New table `customer_cohorts` (`supabase/customer_cohorts.sql`, run by hand, staging first); until it runs, saved cohorts read "Unavailable here" and the built-ins keep working.

**Decisions.** A cohort is a label plus a rule, never a member list: members recompute on every render and nobody tags a customer by hand (owner, 2026-11-12: "the concept of tags, not actual tags"). The `key:value` idea stays under the hood as `group_name` + `name` columns (unique case-insensitively); users never see codes or field names, only "Group · Name" and sentences (owner: `event:circuit-makati` is "too cody"). Rules are AND-only for now, stored as `{all: [...]}` so OR groups can be added later without rewriting rows. ONE validator (`readCohortRule`) and ONE evaluator (`matchesCohort`) live in `src/crm-compute.ts` next to `inAudience`, so the builder preview, the page and Stage 9B's Ask Coop tool cannot disagree; a test pins the built-ins' rule form to `inAudience`. Null-safe: a never-ordered customer matches no order-based condition (neither "used code X" nor "did not use code X"); never contacted counts as "not contacted in N+ days" for any N; an unread contact source matches no contact condition (unknown, never "never"). The server re-validates every save, and a stored rule that no longer validates is skipped on read (matches nobody, never everybody). `createCohort` is the one save path for the builder and 9B's chat Save button, built to `knowledge/best-practices/chat-proposed-writes.md`: the author is the session email, never the payload; a duplicate label (23505) with the same rule and author returns "Already saved" with the existing id (a double click or retry), anything else is "A cohort named … already exists", never an overwrite. Only the creator edits or deletes (filtered by id AND `created_by`). `customerRows` gains `daysSinceLastContact` for the evaluator. Plan: `knowledge/tasks/2026-11-12-customer-cohorts-stage9.md`.

## 2026-11-19 — CI: one-way mirror to GitLab

Adds `.github/workflows/mirror-gitlab.yml`, which pushes every branch and tag to `gitlab.stratpoint.dev/cedar-tree-brands/coop-observability-dashboard` on each push or delete, hourly via cron (`:17`) as a safety net, and on manual dispatch. A failed run posts to Google Chat (`GCHAT_WEBHOOK_URL`).

**Decisions.** GitLab Free has no pull mirroring, so GitHub pushes. The mirror is strict and one-way: GitHub is the source of truth, `--force` overwrites GitLab and `--prune` deletes refs removed here, so nobody should commit on GitLab. Only `refs/heads/*` and `refs/tags/*` are pushed (`refs/pull/*` is skipped). The credential is a GitLab project access token (Maintainer, `write_repository`) in the repo secret `GITLAB_MIRROR_TOKEN`, with the target URL in the repo variable `GITLAB_MIRROR_URL`. The token expires, so rotate it before then. GitLab's protected branches must let Maintainers push and allow force push. Before the first sync, a preflight confirmed the earlier GitLab import had no refs or commits missing from GitHub (it was only behind).

## 2026-11-18 — Uploads: one tile per drop, re-uploads badged "Duplicate"

- The Uploads list grouped files by scan-name + upload day, so re-uploading the same scan on
  the same day (e.g. the OCR cost A/B runs) collapsed into one tile. Now each upload **batch**
  is its own tile — `groupUploads` keys on `batch_id` when present, falling back to `source|day`
  for legacy / un-batched rows.
- A re-upload of a scan already uploaded is badged **"Duplicate"** and names the first /
  canonical drop (`UploadGroup.duplicateOf`, resolved per source by earliest `firstAt`).
- Delete is batch-scoped for a duplicate tile: new `deleteBatch` / `scanBatchSummary`, and
  `deleteScanGroupAction` / `scanGroupSummaryAction` take an optional `batchId`, so removing a
  re-upload leaves the original drop (and any other re-uploads) intact. `listUploads` now
  selects `batch_id`.
- The scan review subsystem (`/uploads/scan/[source]`, triage, batch-review) is unchanged, still
  file-keyed, so clicking a duplicate opens the shared scan board as before.
- Decision context: the merge surfaced while A/B-testing OCR read cost; plan in
  `knowledge/tasks/2026-11-18-uploads-card-per-batch.md`.

## 2026-11-19 — Goldline OCR L7: batch mode in the upload pipeline (flag-gated, default off)

Makes the real upload flow cost-cut: when `GOLDLINE_BATCH_READ_COMPANIES` lists a company, the pump's read-page call runs the fast classify + locate inline (so the page classifies and the triage board populates right away), then submits the expensive anchored number-read to the Anthropic **Message Batches API** (50% off) instead of reading it inline, leaving the page in a new **`queued_batch`** status. A short-interval `pg_cron` poller (`goldline_poll_batches` → `/api/goldline/batch-poll`) ingests each batch when it ends, mapping the numbers-only output back through the same template and advancing the page to `needs_review` exactly like the sync path; a slot that errors/expires, or a batch past the 24h SLA, **falls back to a synchronous read** so no page strands. The anchored read's (now 50%-off) tokens are still logged for cost tracking. The tradeoff is latency: reads come back minutes to ~24h later, shown as "Processing" in the review UI, instead of near-instantly.

Additive and fail-safe: `queued_batch` is a new `UploadStatus` (no DB constraint to change), `uploads.anthropic_batch_id` is a new nullable column, and the stall reaper ignores `queued_batch` (the poller owns its lifecycle). **Flag-off is byte-identical to the synchronous read** — only the template (anchored) path ever batches. New: `goldline-batch-read.ts` (ingest), `app/api/goldline/batch-poll/route.ts` (poller, pump-secret guarded), `batchReadEnabled` flag, `submitAnchoredBatch`/`fetchAnchoredBatch`/`buildAnchoredParams` (promoted from the L7 spike), and `supabase/nichido/server_upload_l7_batch_poll.sql`. Plan: `knowledge/tasks/2026-11-18-l7-batch-mode-scope.md`.

## 2026-11-18 — Goldline OCR L7: batch-mode cost spike (temporary, staging only, removable)

A one-off measurement to confirm on our data that the Anthropic **Message Batches API** (50% off, async) halves the anchored-read cost with output inside the reader's noise floor, before deciding whether to build the full batch pipeline. NOT wired into the pump. New `app/api/goldline/l7-spike/route.ts` takes an explicit list of a known scan's anchored inventory pages, submits their anchored reads (the same request body the live read sends, factored out as `buildAnchoredParams`) as one Message Batch, and reads results back. Guarded by `GOLDLINE_L7_SPIKE_SECRET`: with that env unset the route is a 404, so it is inert on deploy until the secret is set. Added `submitAnchoredBatch` / `fetchAnchoredBatch` to `goldline-extract-run.ts`. **To be removed once the number is recorded** (the real feature, if adopted, is a queued status + pg_cron poller + per-request fallback, scoped in `knowledge/tasks/2026-11-18-l7-batch-mode-scope.md`).

## 2026-11-18 — Goldline OCR L6: downscale the cheap vision calls (flag-gated, default off)

Cost lever on the Goldline read. The classifier and the Delivery-column locator only need to *see* the page, not read handwriting, so they can run on a smaller image. New `GOLDLINE_CHEAP_READ_DOWNSCALE` env (a render scale, e.g. `1.4`; unset or `<=0`/`>4` disables): when set, `classifyPage` and `locateDeliveryColumn` render the page to a downscaled PNG with `pdf-to-img` and send that instead of the full PDF, trimming their input tokens. The anchored number-read is untouched (still the full PDF), so no accuracy change there. Fail-safe: any render error falls back to the full PDF, so flag-off and flag-on-with-a-render-failure are both byte-identical to today's read. Added `pdf-to-img` (+ `pdfjs-dist`, `@napi-rs/canvas`) to `serverExternalPackages`. A/B against the frozen baseline before deciding to keep it; results go in the §07 matrix.

## 2026-11-12 — Goldline template-anchored extraction (promoted from develop, flag-gated)

Reads V1/V2 inventory forms by FILLING A FIXED TEMPLATE instead of re-transcribing every row, which kills the dropped and invented rows the QA found and cuts cost (numbers-only output). Promoted from develop as one change; behind `GOLDLINE_TEMPLATE_READ_COMPANIES` (fail-closed), so flag-off is byte-identical to today. New modules: `goldline-form-template.ts` (+ `-data`) build the per-page structural template (per-version column layout, family-header bands + printed prices derived from `MANIFESTS` + the products catalog); `goldline-anchored-extract.ts` (anchored prompt, numbers-only schema, map back to `ExtractedPage` with every template row present by construction, write-ins + price overrides surfaced, version-confidence gate, set-aside-retry gate); `goldline-anchored-flag.ts`. `extractInventoryPageAnchored` (goldline-extract-run.ts) runs the Vision call; `runInventoryRead` branches to it only for a confidently classified V1/V2 with a loaded template, and re-reads a low-confidence sales/blank once before setting it aside. Classifier prompt hardened to decide V1 vs V2 by the Delivery-column position only. Plan: `knowledge/tasks/2026-11-12-template-anchored-extraction.md`.
## 2026-11-12 — Website CRM: everything the storefront admin's CRM page does (RET-09, slice 8A)

The owner wants the team to use one place, so Coop's Website CRM page now does everything Vince's `zoomyforpets.com/admin/crm` does (read from its `origin/main`), with Coop's rules where they differ. Plan: `knowledge/tasks/2026-11-12-customer-profile-stage8.md` (8A); story RET-09.

- **Decision: one view, with tabs (owner).** Customers · Abandoned checkouts · Orders · Pet birthdays, each with its count; Customers opens first. "Cart recovery" is now "Abandoned checkouts", and that tab carries its own cart-recovery tiles, filters, schedule line and table.
- **Parity, every table:** sortable column headers (`aria-sort`, nulls last whichever way, Vince's first-click direction), 10 / 25 / 50 rows per page, Clear filters, and a CSV that starts with Vince's summary header (as-of PH time, the active filters, counts). An ⓘ hint on every stat tile (`Metric` gains `hint`), Vince's copy reworded where Coop differs.
- **Abandoned checkouts:** Items (the line-item count, projected from the Worker's `lineItems`; no item detail leaves the server), a 3-dot Email → Shipping → Payment stepper, reminders "n of N" + last sent, RETURN30, popovers explaining Progress and Status, and **Copy link on every cart that has a recovery link**, converted too, as Vince does. Default order: newest abandoned first.
- **Schedule lines from the CRM, never invented.** `projectMetrics` keeps `reminderStepCount`, `reminderSteps`, `remindersEnabled`, `reviewAfterMinutes`, `reviewEmailsEnabled` when the Worker sends them. "Reminder: sent 1 hour after abandonment · paused" and "Review email: sent 7 days after fulfillment" read them; a field the Worker does not send hides its line, and "n of N" falls back to the plain count (Vince defaults N to 3; PROD's real N is 1, so a default would be wrong). The profile drawer's checkouts read "n of N" too.
- **Orders:** Fulfilled, Review sent and Reviewed columns; default newest placed first. **Customers:** Member since and To Platinum (bar + pesos left for Gold, Qualified for Platinum; sorted Gold by spend, then Platinum, guests last), a tier explainer.
- **Decision: one sort model on Customers.** The header sort is the order; 7A's Sort select is a shortcut that writes the same state ("Haven't contacted longest" = Last contacted ascending, "Most contacted" = times contacted descending, both proven equal to 7A's comparators in tests). A header click shows "By column" in the select; Default restores the list order (an audience preset's own order).
- **Pet birthdays tab:** one row per customer with a pet, birthday, next birthday in PH days, this year's voucher Sent / Upcoming / Passed (`petBirthdayStatus`, the profile's rule) with the send time on hover, a status filter and an explainer. **Not ported:** Vince's "primary" tag (Coop's projection carries one pet per customer, not `pet_profiles`), the voucher code on hover (the code never reaches the page, by RET-03 design), and his Due / Scheduled split (it needs the CRM's `birthdayLeadDays`, not projected).
- **Coop's rules over Vince's:** the Orders CSV's paid revenue excludes Shopify test orders and says how many are listed (Vince's counts them). No CSV carries a recovery link or a voucher code; Ask Coop never sees either.
- Pure parts in `src/crm-table.ts` (`test/crm-table.test.ts`, 20 tests) and the projection tests in `test/crm-project.test.ts`. Vince's `/admin/crm` is untouched.
- **Not yet:** sorting on phones (the cards have no headers), Vince's 5-rows option.

## 2026-11-12 — Customers: CRM membership emails count as contacts (RET-07, slice 7C)

Membership emails (tier welcome, upgrade and the like) are sent by the CRM but were not in "emails sent" or "last contacted". Plan: `knowledge/tasks/2026-11-11-customer-last-contacted-stage7.md` (section 7C, rule R3).

- **Read:** the CRM's new `GET /api/membership-events` (read token allowed; `{membershipEvents: [{id, email, shopifyCustomerId, tier, event, sentAt}]}`, newest first, at most 2,000). `projectMembershipEvent` keeps email, tier, event and sentAt. Page: `getCrmMembershipEvents` (`src/crm-data.ts`, cached like the voucher ledger); Ask Coop: client allowlist id `membershipEvents` (a customer list now makes 6 GETs, still under the per-turn cap of 8).
- **Count:** `contactTally` adds `membership` (1 per email, its `sentAt` can be Last contacted · "Membership email"), inside emails sent. The profile timeline lists each one under Emails with its tier and event, so the timeline still sums to Times contacted. Ask Coop's `emails_sent` method names five kinds; audience lists add a `membership_emails` column.
- **Decision: a 404 is "not live yet", not "unknown".** The route ships in the CRM repo separately. Under R3 alone, an old CRM answering 404 would blank emails sent and last contacted for every customer until the CRM deploy. So `readMembershipEvents` (`src/crm-project.ts`) returns a typed result: `{live: true, events}`; `{live: false}` on a 404 = membership emails left out of the counts, everything else stays known, with the note "Membership emails are not counted yet: the CRM route is not live." (Ask Coop result note; profile timeline line; `membership_emails` blank, not 0); `null` on any other failure (5xx, 401, network, a body with no list) = unknown per R3. Pinned by `test/crm-membership-emails.test.ts`.
- **Rollout:** merge only after the CRM route is live on PROD. The 404 handling keeps an earlier merge safe, but until then the counts quietly leave membership emails out, which the owner should not have to remember.
- **Not yet:** the Customers table itself shows no "not counted yet" note (it lives in the profile and Ask Coop) to keep this slice off the table code 8A is changing.

## 2026-11-12 — Website CRM: customer profile drawer and communication timeline (RET-08, slices 8B + 8C)

The owner wanted to pick one customer and see their details, orders and every contact we made with them, as in Klaviyo, without opening four tables.

- **Decision: a drawer over the page, not a new page.** The list, search and filters stay where they were. `?customer=<Shopify customer id>` is written with the native History API (Next 16 syncs it with `useSearchParams`, no server round trip), so a refresh reopens the profile and Back, Escape or × closes it. Full screen on phones.
- **Opens from:** a name or email on Customers, an email on Cart recovery (opens on Abandoned checkouts), an order number or email on Orders (opens on Orders with that order expanded). A cart or order with no matching customer stays plain text.
- **Decision: no new fetch, one compute.** The profile is built in the browser from the lists the page already reads. Its header and stat strip are the Customers tab row (`customerRows`), the audience chips are `inAudience` (the presets' and Ask Coop's rule), and a source that did not answer reads "unknown", never 0 or "never".
- **Timeline (`customerTimeline`, `src/crm-compute.ts`):** account created, orders placed and fulfilled, review requests and reviews, abandoned checkouts (value, progress, Active / Recovered / Converted), cart reminders, win-back, birthday vouchers and manual contacts, newest first, with filter chips All · Orders · Abandoned checkouts · Emails · Manual. **Its contact events use 7A's `ContactKind` and `contactTally`'s matching**, so the newest contact is Last contacted and the contact counts add up to Times contacted (pinned by `test/crm-customer-timeline.test.ts`).
- **Limits shown, never hidden:** cart reminders are one event "Cart reminder ×N" with the last date only, because the CRM keeps only that date. A test order is listed with a "test" tag and counted nowhere, its review request included.
- **Copy recovery link** comes to Coop on the page only, and only while a checkout is open (never in Ask Coop or a CSV). Log contact reuses the existing dialog; the new contact appears at the top of the timeline after the refresh. Nothing sends.
- **Not yet:** the checkout list carries no line items, so abandoned checkouts show value and progress but no item list; reminders read "n sent" until 8A brings the reminder step count ("n of N"). Pet birthdays tab, sortable headers and Member since / To Platinum on the list stay in 8A.
## 2026-11-12 — Customers: Instagram, Facebook and Viber are their own contact channels (RET-07, slice 7B)

Instagram, Facebook and Viber messages were all logged as "DM", so "last contacted" could not say which app the team used. Plan: `knowledge/tasks/2026-11-11-customer-last-contacted-stage7.md` (section 7B, rule R6).

- **Decision: new channels, keep `dm` (R6).** `CONTACT_CHANNELS` (`src/customer-contacts.ts`) is now `instagram`, `facebook`, `viber` (listed first in the Log contact dialog: the most used), then `dm`, `sms`, `call`, `email`, `other`. `dm` stays, relabelled "DM (other app)", so rows logged before 7B stay valid and read fine. `tiktok` or any other unknown channel is still refused. The 7A tally keeps each new channel as its own last-contact kind (Last contacted · Instagram), not "other". The dialog renders from the list, so it needed no change.
- **DB check:** `supabase/customer_contacts.sql` has the wider check for fresh installs plus an idempotent drop/re-add of `customer_contacts_channel_check` (the name Postgres gives an inline column check: `<table>_<column>_check`). The same ALTER is standalone in `supabase/customer_contacts_channels_7b.sql`.
- **Rollout order: SQL first.** Run `supabase/customer_contacts_channels_7b.sql` on Staging, then PROD, BEFORE deploying this code. Deployed without it, picking Instagram fails the old check (Postgres 23514 on `customer_contacts_channel_check`); the action then says "This channel isn't enabled in the database yet — run the Stage 7B SQL (supabase/customer_contacts_channels_7b.sql)" instead of a generic failure, and saves nothing.
- **Ask Coop:** the `manual_contacts` method text lists the new channels. Data catalog `customer_contacts` channel values updated.
- Tests: `test/customer-contacts.test.ts` (S7B: accept the three, refuse `tiktok`, labels, old `dm` rows, tally kinds, the 23514 message, the two SQL files).

## 2026-11-12 — Ask Coop: works with an org-scoped Anthropic key (ANTHROPIC_WORKSPACE_ID)

The owner's new Anthropic key was created at organization level, not inside a workspace. Anthropic answers every call made with such a key with 400 "This API key is not scoped to a workspace" unless the request names the workspace. Ask Coop sent only the key, so the chat failed with it.

- **Decision:** keep the key and name the workspace, rather than ask for a workspace-scoped key. New optional env var `ANTHROPIC_WORKSPACE_ID`; when set, Ask Coop's Claude client sends it as the `anthropic-workspace-id` header (`src/chat/anthropic-client.ts`). It's the same rule Goldline already uses (`GOLDLINE_ANTHROPIC_WORKSPACE_ID`). Unset changes nothing, so a workspace-scoped key keeps working as before.
- `/api/chat/health` reports whether it is set, never its value. `.env.example` now documents `ANTHROPIC_API_KEY` and `ANTHROPIC_WORKSPACE_ID`.
- **To roll out:** set `ANTHROPIC_WORKSPACE_ID` next to the key in Vercel (Staging, then Production) and redeploy.

## 2026-11-12 — Customers: last contacted per customer, on the page and in Ask Coop (RET-07, slice 7A)

Syl asked (2026-11-10) to see when each customer was last contacted, and the staging check (2026-11-11) found Ask Coop could not answer "who did we contact most" or "who haven't we talked to longest": the contact columns were only on the repeat-promo and win-back lists, and the tally kept no dates. Plan: `knowledge/tasks/2026-11-11-customer-last-contacted-stage7.md` (rules R1 to R7).

- **Decision: one code path.** `contactTally` (`src/crm-compute.ts`) now keeps the newest dated contact per email (`lastAt`, `lastKind`: cart reminder, win-back, review request, birthday voucher, or the manual log's channel), and `customerRows` turns it into `lastContactedAt` / `lastContactKind` / `lastContactKnown`. The Customers tab and `list_crm_customers` both read it, and share the sort comparators (`compareLastContacted`, `compareTimesContacted`).
- **Decision: unknown is not never (R3).** If a CRM list (checkouts, birthday vouchers) or the contact log was not read, last contacted is "unknown" for every row, never "never". "Never" (R2) only shows when every source was read and there is no contact. A test-order review request never counts (R4), and a date that does not parse still counts the contact but never dates it.
- **Ask Coop:** every customer list (`group_by none`) now carries `emails_sent`, `manual_contacts`, `times_contacted`, `last_contacted` (PH day) and `last_contact_kind` ("never" / "unknown" spelled out), not only audiences. That costs two more CRM GETs (checkouts, birthday vouchers; 5 in total, under the cap of 8). Group counts still read 3. New sorts: `contacted_desc` and `last_contacted_asc` (R5: never contacted first, then the oldest contact; unknown rows last). Audiences keep their forced last-order order. The per-source breakdown (reminders, win-back, …) stays on audiences only, so the plain list does not get too wide.
- **The chat seam for the manual log** (`getManualContactEmails`) now passes each contact's `channel` and `contactedAt`. It still never passes the note or the author.
- **Customers tab:** a Last contacted column (PH date, kind underneath), a Sort control (Default / Haven't contacted longest / Most contacted), a Last contacted line on the mobile card, and "Last contacted (PH)" + "Last contact kind" in the CSV.
- **Trade-off:** membership emails are not counted yet (slice 7C needs a CRM route). Instagram, Facebook and Viber are still logged as "DM" until slice 7B.
- Tests: `test/crm-last-contacted.test.ts` (tally, never vs unknown, the two sorts, the chat columns). The pinned expectations in `crm-outreach-lists`, `chat-crm-tools`, `chat-crm-tools-attack` and `customer-contacts` were updated on purpose (plain lists now read the tally).

## 2026-11-12 — Inventory: Hick's-law header + filter bar (cosmetic)

The Offline Inventory page showed ~25 simultaneous choices above the table (4 equal-weight header buttons, channel switch, boxed tabs, venue select, then 13 filter pills across Line / Status / Location rows). Cosmetic distill, no behaviour or data change:

- **Shared `InventoryHeader`** for both channels (Stratpoint offline and BoxMe online), so flipping the channel no longer jumps the layout. Dropped the "OFFLINE INVENTORY" eyebrow (the channel switch already says it). The switch is now a soft segmented control (card on muted) so the only filled-primary element is **Add stock**. Office / Event totals read as quiet text ("274 in Office · 311 at Events"); the demo-data flag became a small amber pill. BoxMe's sync status / SKU count / warehouse moved into the same meta line.
- **One primary action.** Add stock (primary) + Move stock (secondary) stay visible; **Log a free taste** and **New product** moved into a `⋯` More menu (Base UI Menu). Decision: these are the rarer back-office actions; if Free taste turns out to be daily, promote it back next to Move stock.
- **Underline tabs** (All products / Bundles / Summary) instead of a second boxed segmented control, so tabs no longer compete with the channel switch.
- **Filter bar** reuses the Transactions pattern: search + Venue / Line / (Type, only when Line = Freeze Dried) / Status / Location dropdown triggers in one row, with the "Show out of stock" switch on the right, and applied filters read back as removable pills + Clear all. Line and Status menus show per-option counts so they double as a readout. Venue moved from its own row into the bar (still a URL param, still refetches server-side).
- Extracted the filter primitives (`POPUP`, `triggerClass`, `TriggerContent`) from `transaction-filters.tsx` into a new `filter-menu.tsx` (plus callback-driven `FilterMenu` / `AppliedFilters`) so Transactions and Inventory share one source. Transactions renders unchanged.
- Copy: "Showing 1–12 of N" now reads "Showing 1 to 12 of N" (no en dashes in UI).

## 2026-11-11 — Goldline reader: raise extract max_tokens to 64000 for the very densest pages

The full 98-page re-read on the new pilot left exactly one failure: page 23, whose token log showed output = 32105, i.e. it hit the `max_tokens: 32000` cap dead-on and truncated ("Vision output was truncated"). Raised the cap to **64000** (still half the model's 128K output ceiling). This is purely a ceiling: every other page generates far fewer tokens and is byte-for-byte unchanged (same output, same cost); only a page that would otherwise truncate is affected, and it only pays for the extra tokens it actually generates. Streaming (from the earlier fix) is what makes a cap this high usable at all.

## 2026-11-11 — Goldline reader: record Claude token usage per page (so a run's API cost is in the DB)

There was no per-read record of Claude token usage anywhere: `read_logs.detail` carried only the classifier output, and the Anthropic console only aggregates a whole workspace by day, so comparing the API cost of two scan runs meant eyeballing a noisy console delta. Now every page read records its tokens. `createMessageWithFallback` (the single Anthropic call site) folds each call's `usage` (input / output / cache-read / cache-create / call count) into a per-page tally held in an `AsyncLocalStorage` (not a module global, because Fluid Compute reuses one instance across concurrent reads, which would otherwise mix two pages' tokens). The read pipeline opens the tally with `withReadUsage` and snapshots it onto every `read_logs` row (success, set-aside, and failure alike) under `detail.usage`. Purely additive, no migration, no behavior change to the read itself. A run's Claude cost is now `sum` over `detail->'usage'` with current Sonnet pricing.

## 2026-11-11 — Goldline reader: stream the extract call (removes the 10-minute non-streaming limit)

Raising `max_tokens` to 32000 was enough that Anthropic now rejects the extract request up front with "Streaming is required for operations that may take longer than 10 minutes": a non-streaming `messages.create` is not allowed once `max_tokens` is high enough to potentially exceed ten minutes, and the densest pages were failing instantly with that, read_attempts 0. Switched `createMessageWithFallback` from `client.messages.create(...)` to `client.messages.stream(...).finalMessage()`. The final message is identical in shape (content + stop_reason), so the truncation detection and the fallback-key path are unchanged; the route's 600s maxDuration still bounds the whole read. This is what actually lets pages 33 and 57 finish.

## 2026-11-11 — Ask Coop: the customer answer line is written by code, and outreach lists come whole

A real-data test (staging code against the PROD CRM, read-only) asked Ask Coop the five customer questions like a user. The numbers were right, but two answers were hard to use:
- "What is our repeat rate vs the 25% target?" drew the chart but **never said "14.5%"**; the rate sat only in the collapsed Notes.
- "Who should get a repeat promo?" listed **25 of 30** and asked to load the rest.

- **Decision: the headline is code, not prose.** A result can now carry `meta.headline`, which every block bound from it shows under its title (`bind.ts` → `BlockBase.headline` → `chat-blocks.tsx`). So the answer line no longer depends on what the model writes.
  - `list_crm_customers` by `orders_bucket` sets "Repeat buyer rate: 21 of 145 buyers (14.5%). Target 25%, a plan target, not an actual." (or "No buyers yet…").
  - By `first_order_code` it names the best 3 rates among cohorts of 5+ buyers, plus how many cohorts were too small. It never names an event.
- **An outreach audience (repeat_promo / win_back) is listed whole** up to 100 rows, whatever page size the model asked for.
- Tests: headline cases in `test/crm-customer-reads.test.ts` and `test/crm-code-cohorts.test.ts`; block carry in `test/chat-bind.test.ts`; a 30-person audience at limit 10 in `test/crm-outreach-lists.test.ts`.
- Checked in the browser on PROD data, light and dark: the rate line shows on the chart and the table, the repeat promo list has all 30, and the cohort line reads "no code 8 of 14 (57.1%), ZOOMY300 5 of 21 (23.8%), …".

## 2026-11-11 — Goldline reader: more token headroom for the densest pages, explicit truncation error

Once the 600s window let the densest V1 pages (e.g. 33, 57) read to completion, they failed not on time but on content: the extractor emits one JSON object per row, and these pages ran past the `max_tokens: 16000` cap, so the JSON came back truncated and `JSON.parse` failed with a generic "did not return valid JSON" that the retry loop then repeated pointlessly. Raised the extract `max_tokens` to **32000** (well under the model's output cap) to give those outputs real headroom, and `parseJsonContent` now checks `stop_reason`: a parse failure with `stop_reason === 'max_tokens'` is reported as a distinct, non-transient **"output was truncated (page too dense)"** error instead of being retried. (The separate "no text content" empties stay transient/retried as before.)

## 2026-11-11 — Website customers: test orders are named, so "No buyers yet" next to 58 orders is explained

Found on Staging after the customer retention release (#585): every staging order is a Shopify test checkout (`raw.test = true`, 58 of 58), so the owner rule (test orders count nowhere) gives no buyers while the CRM's own Orders tile says 58. The numbers were right, but Ask Coop told the owner the two CRM readings "disagree", because nothing said why.

- **Ask Coop:** `list_crm_customers` adds a `test_orders` check (new `CheckCode`) whenever any captured order is a test order: "N of M captured website orders are Shopify test orders and count nowhere here … the CRM's own order total includes them". It carries the values `{test_orders, orders}`; there is no note when there are no test orders. On PROD this reads 2 of 179.
- **Website CRM page:** the Repeat buyers footnote names the count ("58 of 58 orders here are Shopify test orders; the Orders tile counts them").
- **Decision: explain, don't change the rule.** Test orders still count nowhere; this only names them.
- Test: `test/crm-customer-reads.test.ts`, three cases: some test orders, all test orders (0 buyers plus the note), none (no note).

## 2026-11-11 — Business Health Report: Website sales sync on Refresh, not on every reload (BHR-09)

The owner asked (2026-11-11) that the report stop re-fetching Shopify gross sales on every page load and get a manual Refresh instead. Website GMV came from the CRM Worker through `getCrmOrdersForPlan`, cached for 60 seconds, so the Worker was paged (500 orders a page) up to once a minute while people used the page.

- **Decision:** the report's Website read (`getCrmOrdersForPlan`, `src/crm-data.ts`) is now cached with no time limit (`revalidate: false`) under its own tag `plan-gmv-web` (`PLAN_WEB_TAG`, `src/crm-cache.ts`), and carries `syncedAt`, the time the Worker was actually read. A reload serves the same numbers and the same time; nothing re-reads the Worker until someone presses Refresh.
- **Refresh:** a `RefreshControl` in the report header calls the new server action `syncHealthReport()` (`src/plan-actions.ts`), gated like the other report actions (`planEditor`: Coop Admin or Zoomy admin). It `updateTag`s `plan-gmv-web`, the POS orders and events tags and `digest-archive`, so the click shows every channel as of now (not stale-while-revalidate). View-only users see the time without the button. The PH time and what Refresh does sit in an info tooltip (`PLAN_HELP.sync`).
- **A failure is not cached:** the read throws inside the cache on a failed page, and `unstable_cache` only stores results, so a CRM outage shows "Not updated: no answer" with "waiting" cells and the next load tries again, instead of pinning the gap until someone presses Refresh.
- **Trade-offs:** POS and Marketplace keep their short timers (cheap Supabase reads); typed lines and closes stay uncached. The Website CRM page and its readers are unchanged. The cache key changed with the reader, so the first load after this deploy reads the Worker once; a later deploy that changes the reader does the same. **Close month reads the Worker fresh** (`getGmvActuals(..., {fresh: true})`), so a frozen snapshot never holds Website numbers older than the close. No snapshot table, cron or direct Shopify Admin call (YAGNI).
- Plan: `knowledge/tasks/2026-11-11-bhr-manual-sync.md`; story: `BHR-09-manual-sync.md`.

## 2026-11-11 — Business Health Report: GMV card charts drop the solid actual line (BHR-08 follow-up)

- **Decision (owner, 2026-11-11):** on the GMV key cards the vertical bars already show each month's actual, so the solid actual line on top of them was double ink. The chart now shows **bars + the dashed target line** only. The dots on the bar tops stay (status colour, and red dots still open "Why?"); the current month keeps its dashed bar outline and hollow dot, without the dotted connector.
- Charts without bars (Cash, Rough runway) keep their actual line. Change: `Spark` in `components/analyst/health-report-view.tsx` draws the actual line only when `bars` is off.
## 2026-11-11 — Batch review: modernised the Form pages chips

Now that batch-review is only for a genuine single store's form, gave its "Form pages" section a visual pass. Each of the five form pages is a numbered marker + label row; a page with no sheet reads as a quiet dashed "Not in this batch" slot so the five pages line up as one consistent column instead of a sparse list. The sheet chips (P.90, P.89…) are larger and calmer: the scan-page number leads in mono, an amber count pill shows how many rows still need a glance (a green check when there is nothing to check or it is committed), and the selected sheet gets an ochre tint + ring. Press feedback (scale on active) and subtle hover kept. Behaviour unchanged; visual only.

## 2026-11-11 — Fix: batch-review's "← Scan" back link goes to the scan, not back through filters

Same fix as the scan board's breadcrumb, applied to the batch-review page: its "← Scan…" control used `window.history.back()`, so on the filter-heavy scan board it retraced the view tabs / version cards / store chips you had clicked. It is a breadcrumb to the scan, so it now links straight to the scan board.

## 2026-11-11 — Fix: "‹ Uploads" goes to the uploads list, not back through filters

The scan board (and the "All forms" inbox) "‹ Uploads" breadcrumb stepped back through history (`router.back()`), so on these filter-heavy boards it just walked back through every view tab / version card / store chip / BA filter you had clicked instead of leaving for the uploads list. It is a breadcrumb to a fixed place now: a direct link to `/uploads`. (Trade-off: it no longer restores a filter/scroll on the uploads list you came from; reaching Uploads reliably matters more.)

## 2026-11-11 — Fix: breadcrumb no longer loops with the scan board's Back

The new per-file breadcrumb pushed a history entry when you clicked an ancestor (e.g. the store name), so the scan board's own "‹ Uploads" Back (which steps through history) then returned to the review page instead of the uploads list, a loop you could only escape via the side nav. The breadcrumb crumbs now navigate with **replace** (a breadcrumb goes up the hierarchy, it doesn't stack), so going up removes the review from the back path and "‹ Uploads" reaches the uploads list again.

## 2026-11-11 — Uploads: the per-file review keeps the store / BA you filtered to

Opening a page from a chosen store (or BA) on the scan triage board used to drop the context: the ‹ › navigator stepped page-by-page across the whole scan, Back landed on the default (unfiltered) board, and nothing on the page named the store. Now the per-file review **stays inside the filter you chose**:

- **Breadcrumb up top.** A clickable trail replaces the bare back line: `Scan2026-10-30_171554 › SM CITY-SAN PABLO 1 › (page)`. The scan and store (or BA) segments link back to the board; the ← button does a browser-style Back. Per BA shows the BA; the plain Per file list shows just the scan.
- **Scoped ‹ › navigator.** The arrows step through only that store's pages (all its forms) or that BA's pages, in scan order, instead of all 98. The scope travels in the page URL so the next page stays scoped too.
- **Back restores the filter.** The triage board's store filter now lives in the URL (`?store=`), so Back (or a shared link) returns to the same filtered view instead of the default.

A page opened from a card carries its store (or, when drilled into a BA, that BA) as the scope. New `scanScopeIds` reuses the cached triage grouping so the stepper matches exactly what the board showed. Touches `triage-board` (URL-driven store filter + scoped card links), `scan-file-nav` (scope in the review query), the per-file page (`app/uploads/[id]`), and `upload-review` (breadcrumb).

## 2026-11-11 — Uploads: scans no longer open the whole-batch review

A server-ingested scan is **one open batch** of many pages across many stores, so opening any of its pages used to funnel into `batch-review` (`/uploads/batch/[id]`), which then declared "this batch is not one store's form" and showed an overwhelming `P.X` sheet grid. That whole-batch screen was built for the old model (one batch = one store's form) and is superseded for scans by the triage board + the per-file review.

Now batches carry a **kind**: `scan` (server-ingested whole scan) or `form` (one store's multi-page form). New additive `upload_batches.kind` column (Nichido Staging; existing scans backfilled by page count). Routing:

- `/uploads/[id]` only redirects into `batch-review` when the page's batch is a **`form`** batch. A **`scan`** page stays in the **per-file review** (one page at a time, store suggestion, prev/next stepper, back to the scan board).
- Triage **per-store** cards link a `form` batch to `batch-review` and a `scan` form to the per-file review.
- Direct hits on `/uploads/batch/[scanId]` (old links) **bounce to the scan's triage board** instead of rendering the batch screen or trying to split it.

`batch-review` (and its `P.X` grid) is unchanged and still used for genuine single-store `form` batches, where it is only a handful of pages. Touches `upload_batches.kind` (+ `createBatch` / `ingestScanPdf` / `getBatch`), the two uploads routes, and `triageBoard` (new `batchKind` on each form).## 2026-11-10 — Ask Coop reads website customers right, answers the repeat target, and lists who to contact; the Customers tab shows the same and logs manual contacts; cohorts by first-order code (RET-00 Stage 1, RET-02 Stage 2, RET-03 Stage 3, RET-04 Stage 4, RET-05 Stage 5, RET-06 Stage 6)

The live read check (`knowledge/tasks/2026-11-09-customer-foundation-audit.md`) found that `list_crm_customers` counted Shopify test orders (repeat came out as 21 where the true figure is 20). It also had no first or last order date and no way to group by first-order month. The `crm_query` "2+ orders" identity drill-down returned 0 people, because the CRM's `customers.ordersCount` is null on every row.

- **Decision (owner rules, locked 2026-11-09):** an order counts in any payment status (voided, cancelled and refunded included) but **a test order counts nowhere**. Spent = paid orders only. A customer is acquired in the **PH month of their first order**. Repeat = **2 or more counted orders, all time**. Consent that was never set reads `"unknown"` and is never a filter. The rules live in one constant (`CUSTOMER_RULES`, `src/chat/crm/tools.ts`), which feeds both the result note and the tool description.
- `projectOrder` now carries `test` (read from the order's `raw.test`, the only thing read from `raw`; raw itself is still never projected). `enrichCustomers` skips test orders for both count and spend, and adds `firstOrderAt` and `lastOrderAt`. **The Customers page shares `enrichCustomers`, so it now shows fewer orders for customers who had test orders. That is intended.**
- `list_crm_customers` gains:
  - groups `first_order_month` (PH; non-buyers fall under `no orders`) and `orders_bucket` (0/1/2/3/4+);
  - a `min_orders` filter (closed enum 0–5; 2 = repeat buyers);
  - sorts `last_order_desc` and `last_order_asc` (customers with no orders go last);
  - columns for first order, last order and days since the last order.
  The tool is still non-strict, so the strict grammar size is unchanged.
- **Decision: route repeat buyers and orders per customer to `list_crm_customers`, not `crm_query`,** until the CRM identity fix (zoomy-crm RET-01) is deployed. The `crm_query` and `shopify_query` descriptions and the crm-tools skill topic now say so. The topic was tightened to stay under its 500-token budget.
- A `partial_coverage` warning appears when a CRM customers or orders list read returns exactly 1,000 rows, because the Worker stops there silently (`list_crm_customers` and `list_crm_orders`).
- Test: `test/crm-customer-reads.test.ts` is a 12-customer reconciliation fixture whose answers were written by hand first. It runs through the real executors and covers the test-order negative case, voided/cancelled orders, and the 23:30-PH month boundary. Plan: `knowledge/tasks/2026-11-10-customer-read-foundation-stage1.md`.

**Stage 2 (RET-02): the repeat buyer rate and two default charts.**
- `list_crm_customers` with `group_by: orders_bucket` now carries a `repeat_rate` check written by code: values `repeat`, `buyers`, `rate_pct` (one decimal) and `target_pct`. Its text reads "Repeat buyer rate (owner rule): X of Y buyers (Z%). Target 25% (plan target, not an actual)." With no buyers it says "no buyers" and gives no percentage. **Decision:** the 25 lives in one constant (`REPEAT_TARGET_PCT`, `src/chat/crm/tools.ts`, sourced from the retention brief and the plan workbook's C118 note). It is always labelled as a target, never shown as an actual (lesson `plan-workbook-is-targets-only`). The model quotes the check and never computes the rate.
- **Decision: charts by default through the existing path, with no new chart component.** A result can now set `meta.chart_view` (`{key, omit, note}`):
  - `recommendView` keeps the row order, never folds the rows into "Other", draws columns, and leaves the `omit` rows out of the chart only. The table twin keeps every row, and a block note says what was left out.
  - The loop's backstop (`autoRender`) draws such a result when the model drew nothing.
  - `orders_bucket` (bars for 1/2/3/4+) and `first_order_month` (monthly bars in calendar order) set it, and the `0` / `no orders` row is omitted.
- The tool description and the crm-tools topic route "repeat rate / retention / target" to `orders_bucket` and "new / acquired customers" to `first_order_month`. The topic stays under its 500-token budget.
- Tests: the RET-02 blocks in `test/crm-customer-reads.test.ts` cover the hand answer (4 of 9, 44.4%), the live shape (20 of 140, 14.3%), no buyers, the target never being an actual, and both default charts drawn through the real executors and loop. Plan: `knowledge/tasks/2026-11-10-customer-retention-stage2.md`.

**Stage 3 (RET-03): outreach lists, copy and CSV only.**
- `list_crm_customers` gains a closed `audience`: `all` (default, unchanged), `repeat_promo` or `win_back`. **Decision (owner rules):** repeat promo = **exactly 1 counted order, last order 30+ PH days ago**; win-back = **2+ counted orders, last order 60+ PH days ago**; test orders never count. Each rule is one constant (`AUDIENCE_RULES`, words in `AUDIENCE_TEXT`, feeding both the result note and the tool description). An audience list is always sorted by last order, oldest first.
- An audience list adds `emails_sent` plus `reminders` (summed `checkouts.remindersSent`), `winback` (1 per cart with `winbackSentAt`), `review_requests` (1 per order with `reviewRequestSentAt`, test orders excluded) and `birthday_vouchers` (1 per ledger row), matched by lower-cased email. They all come from one pure tally, `contactTally` in `src/crm-compute.ts`, which Stages 4 and 5 will reuse. **Decision:** a source that cannot be read leaves its column and `emails_sent` blank, with a warning. It never reads as 0, because a low count would invite double-contacting.
- **Decision: consent is shown, never a filter.** The result note tells the owner to respect it. **Nothing can send:** no new POST. The table block's existing CSV is the only way out.
- New client allowlist entry `birthdayVouchers` (`GET /api/birthday-vouchers`, no parameters) with `projectBirthdayVoucher` (email, year, tier, sentAt; **the code and discount node are never projected**). The tally is read only for audience lists, so a plain list still makes 3 GETs and an audience list makes 5, under the per-turn cap of 8. The cap is unchanged; two client tests that GET every allowlisted endpoint once now lift it to the allowlist length (9).
- The crm-tools topic routes "repeat promo / win back / who to contact" to `audience` and stays under its 500-token budget. The tool is still non-strict, so the strict grammar is unchanged.
- Test: `test/crm-outreach-lists.test.ts` has hand-written answers for the 29/30 and 59/60 PH-day boundaries (00:10 PH, which is still the previous day in UTC), each email source, test orders, the voucher code never appearing, a source that cannot be read, no send path, and 5 GETs through the real client. Plan: `knowledge/tasks/2026-11-10-customer-outreach-stage3.md`.

**Stage 4 (RET-04): the Website CRM Customers tab shows what Ask Coop answers.**
- **Decision: one implementation, not a page copy.** The audience rules (`AUDIENCE_RULES`, `inAudience`, `audienceRows`), PH days since (`phDaysSince`), `repeatRate` + `REPEAT_TARGET_PCT`, `ordersBucket`, `compareLastOrder`, `buyersByOrders`, `newBuyersByMonth` and `customerRows` moved into `src/crm-compute.ts`. `src/chat/crm/tools.ts` now imports them (and re-exports the constants), so chat behaviour and its tests are unchanged.
- The Customers tab gains orders (test excluded), first and last order, days since last order, emails sent (unknown when a source did not answer) and consent ("unknown" when unset); a repeat buyer rate tile ("X of Y buyers (Z%)", 25% labelled as a plan target, never an actual); new buyers per first-order month and buyers by orders (1/2/3/4+) charts drawn with Ask Coop's own `ChartView`; All / Repeat promo / Win-back presets (longest-lapsed first, the chat's order) and the extra columns in the existing CSV. Nothing on the page can send.
- **Audit fix: unavailable, never 0.** `getCrmCustomers` / `getCrmOrders` / `getCrmCheckouts` / `getCrmBirthdayVouchers` return null when the CRM is not configured or the read failed (`/customers/all` writes `?? []`). Tiles and tables then say Unavailable, and `RefreshControl` takes `fetchedAt: null` so "Updated just now" only shows when the CRM answered.
- **Fix: no voucher code reaches the browser.** The voucher ledger is projected on the server (`projectBirthdayVoucher`) before it reaches the page; the cache key changed so an old cached copy is not served.
- **Fix: spend this membership year** on this page now uses `membershipWindowStart` (Jan 1 or the programme start), as the chat does, instead of the raw programme start.
- Test: `test/crm-customers-page.test.ts` passes one fixture through the page compute and through `list_crm_customers` and checks they match: repeat rate, both chart groupings, both audience lists in order, and per-customer orders, days, emails sent and consent. Plan: `knowledge/tasks/2026-11-10-customer-page-stage4.md`.

**Stage 5 (RET-05): the manual contact log (`customer_contacts`).** Tested with the table present on a throwaway local Postgres + PostgREST (log, refusals, delete-own, anon denied, tally). That run found that PostgREST 12.2 answers an insert into a missing table with 404 and an empty body; `writeError()` (`src/supabase-errors.ts`) now maps that to "not set up" instead of "saving failed".
- **New table, written but NOT applied:** `supabase/customer_contacts.sql` (`id`, `customer_email` lower-cased, `channel` in dm/sms/call/email/other, `note` at most 500 characters, `contacted_at`, `created_by`, `created_at`; RLS on, no policies, service role only). The owner applies it by hand on Staging after approval. **Until then nothing breaks:** the Manual column and Ask Coop's `manual_contacts` read Unavailable / blank, never 0, and "Log contact" says the log is not set up.
- **Decision: the rules are pure and injected.** `src/customer-contacts.ts` validates (a real email, the closed channel list, the note limit) and stamps `created_by` from the session, never from the input. There is no shared "coop" author: no session means refused. The `'use server'` actions (`src/customer-contacts-actions.ts`, `logContact` / `deleteContact`) only wire `reportsViewerEmail()` and the service-role client, then `updateTag` the log so the writer sees the change at once.
- **Decision: delete-own in one statement.** The delete filters by id AND `created_by = <caller>` and counts the rows it removed; 0 rows means "you can only delete a contact you logged". The dialog shows Delete only on the viewer's own rows, but the action is the boundary.
- `contactTally` gains `manual` (1 per logged contact) and `automated` (the four CRM emails); `total` = automated + manual. `customerRows` takes which parts were read (`{automated, manual}`), so a missing CRM list and a missing log are each unknown on their own, never 0. `isMissingTable` moved to `src/supabase-errors.ts` (re-exported from `src/reports-client.ts`) so the log's read and write share it.
- **Customers tab:** a Manual column next to Emails sent, a Log contact button per row (and per mobile card), and a dialog with a channel choice, an optional note with a counter, and the customer's logged contacts (newest first, the author's own rows deletable with a two-step confirm). Built within the style guide, from the existing free-item dialog pattern. Nothing on it sends. The CSV gains Manual contacts and Times contacted.
- **Ask Coop:** audience lists keep `emails_sent` automated-only and add `manual_contacts` and `times_contacted`. **Decision: the chat gets counts through a server seam, not a Supabase client.** `app/api/chat/contacts-log-seam.ts` reuses the page's read and hands the chat one `{email}` per contact (no note, no author); the CRM client stays GET-only and src/chat gains no data-layer import (architecture test pinned). The seam is wired only when the CRM tools are on. A missing log adds a warning and leaves both columns blank. The crm-tools topic was left as is (already at its 500-token budget); the tool description and the measure methods say what the columns mean.
- Tests: `test/customer-contacts.test.ts` (validation, delete-own refused for another user, missing table null, tally with manual, page rows, no send path, the DDL's RLS/no-policy/checks) and an S5.3 block in `test/crm-outreach-lists.test.ts` (7 automated + 2 manual = 9, missing or failing log blank with a warning, audience all never reads the log). Plan: `knowledge/tasks/2026-11-10-customer-contact-log-stage5.md`.

**Stage 6 (RET-06): cohorts by first-order discount code (the event-promo proxy).**
- Orders carry no event tag or UTM, but every order keeps `raw.discount_codes`. `projectOrder` now also carries `discountCodes` (codes only, trimmed and upper-cased; amounts and types dropped). **Decision: a `BDAY-` code is cut to its prefix at the projection,** because a single-use birthday voucher names one customer; the live code is never held by the page or the chat.
- **Decision (owner rules):** a customer's cohort is the code on their **first counted order** (test orders skipped), the first listed when there are several, `no code` without one. `BDAY-` reads `birthday voucher` and is never a key; `BUNDLE-` codes collapse to `BUNDLE (auto)`. One shared core in `src/crm-compute.ts`: `firstOrderCode` (the key, set by `enrichCustomers` as `firstOrderCode`) and `codeCohorts` (buyers, repeat buyers, `repeatRate` per cohort, biggest first). Cohort buyers sum to all buyers.
- `list_crm_customers` gains `group_by: first_order_code` (closed enum, the tool stays non-strict): rows `group`, `buyers`, `repeat`, `rate_pct`. A `reconciles` check gives the buyer total, says the event-to-code mapping is the owner's (never guessed) and states the 25% as a target. **Decision: cohorts under 5 buyers are a small group:** a `small_sample` warning says not to rank by them, and `meta.chart_view.omit` keeps them out of the default bar chart of the rate (they stay in the table twin).
- Routing lives in the tool description (cohort / which promo brings repeat buyers / event promo → `first_order_code`; ask the owner which code was which event) and in `crm_query`'s pointer back to `list_crm_customers`. The crm-tools topic was left unchanged: it is at its 500-token budget. Chat only this stage; the Customers tab does not show cohorts yet. Data catalog: `GET /api/orders` row now names what is kept from `raw`.
- Tests: `test/crm-code-cohorts.test.ts` (14: projection and BDAY cut, the key, first order not a later one, test-order first order skipped, rates and the small-group flag, chat parity with the shared compute, no `BDAY` anywhere in the result, default bar chart through the real loop, closed grammar). Plan: `knowledge/tasks/2026-11-10-customer-code-cohorts-stage6.md`.

## 2026-11-10 — Uploads: name a group upload

A group (whole-PDF) upload can now carry an **optional name** the user types before uploading ("Name this upload", e.g. "October Watsons batch"). It's stored on **every split page** (new additive `uploads.batch_name` column on Nichido Staging), so it survives the server-side split and the source-grouped views read it directly. Where it shows: the **scan tile** on Uploads and the **scan-detail header** both lead with the name, with the file name kept as a quiet mono subtitle. Blank name falls back to the file name exactly as before. The field only appears on the **server-driven path** (the only path that persists it) and is capped at 120 chars. Touches `createUpload` / `ingestScanPdf` / the ingest route / `signAndIngestScan` / the upload-queue provider / `batch-uploader`, and `groupUploads` + the two views.

## 2026-11-10 — Uploads: the re-reading bar is a real progress bar, synced to the read

The re-reading bar was a fixed, always-full animation. It's now a **determinate bar that fills 0 → 100**, driven by the read's **actual stages** streamed back from the upload route (detect → read → save) plus the **12s heartbeat** that ticks while the long read runs. So it creeps forward as the read progresses, fills to 100% on success, and **freezes where it stalled** on a failed read (then the row flips to its status). Per-page progress, so several re-reads track independently.

## 2026-11-10 — Uploads: preview what each form version looks like

On the scan-detail page, each version summary card (Legacy / V1 / V2) now has a small **Preview** (eye) button that opens a full-screen modal showing that version's **reference form, all five pages labeled** with their product sections, each clickable to enlarge (arrow-key paging). The images are the clean reference examples from the form-audit artifact (`docs/form-audit-hq.html`), extracted to `public/form-versions/` and served locally, so there's no remote image and the CSP stays tight (rendered via `background-image` to keep the no-`<img>` security tripwire green). New `src/goldline-form-versions.ts` manifest + `components/analyst/version-preview.tsx`.

## 2026-11-10 — Uploads: the "re-reading" bar is now a full bar

Follow-up: the first re-reading bar used a semi-transparent gradient sweep, so only its bright middle showed and it read as a partial sliver. `.gl-reading-bar` is now a **full ochre track** with a soft highlight gliding across it (transform-only sheen, like the determinate progress bars), so an in-progress read shows a filled, working bar end to end. Reduced motion keeps the full fill and drops the sheen.

## 2026-11-10 — Uploads: a calmer, modern "re-reading" bar in the Per-file list

The in-place re-read loading bar (Per-file list) used a hard 40% chunk sliding across an empty rail, which read as jumpy. Replaced it with a soft ochre gradient that glides smoothly across the whole track (new `.gl-reading-bar`, a background-position sweep, so no layout work; reduced-motion parks it as a steady tint), a touch taller, and gave the "Re-reading the page…" label a little more weight.

## 2026-11-10 — Review page: a "Re-read this page" button on the couldn't-read state

A page that failed to read ("Coop couldn't read this page. The read stalled...") told the reviewer to "re-read this page" but gave no way to do it from this screen. Added a **Re-read this page** button in the failed state (`upload-review.tsx`, editors only): it re-reads the stored file in place via `sendReread` (synchronous, heartbeat-kept-alive), shows a spinner while it runs, then refreshes to pick up the new status, so if it reads, the review workbench appears right there without leaving the page.

## 2026-11-10 — Review page: the "locate on scan" crosshair now works on the single-page review

The per-row Crosshair ("show this item on the scan") existed only in the batch "commit all pages" review. The single-page review (`upload-review.tsx`) now wires it too: each row's crosshair opens the scan in the lightbox, rendered to a **canvas** (`ScanPageViewer`) with the item's approximate row band drawn in the page's own coordinate space, exact box when the reader captured one, else the page template's band via `rowBandFor`, labelled with the item and "approximate". The plain-iframe lightbox was swapped for the canvas viewer so the band stays locked on while zooming/panning (same mechanism the batch review uses).

## 2026-11-10 — Review page: full-width layout, breathable Document block, sticky confidence bar

Per-page review (`upload-review.tsx`) polish, on feedback:
- **Uses the whole screen.** The page cap went from `max-w-6xl` (1152px) to `max-w-[108rem]` (with a wider xl gutter), so the scan preview + review columns use the available width, the rows table especially.
- **Breathable, modern Document block.** More padding and whitespace in the confidence summary (`p-4`→`p-5`, `rounded-xl`→`rounded-2xl`, bigger score, roomier gaps), the store/period/BA fieldset, and the Document card content gap.
- **Sticky condensed confidence bar.** Once the full confidence summary scrolls up under the header, a compact echo (score % · verdict · guidance · page · "N flagged") pins at the top so the headline stays in view down a long rows table (new `ConfidenceSticky`, IntersectionObserver-driven, hidden until it would pin, reduced-motion safe).

Not changed here: the row "locate on scan" crosshair (`onLocate`) is wired only in the batch "commit all pages" review; the single-page review's scan is a non-annotatable PDF iframe, so a true locator here is a separate feature (noted for follow-up).

## 2026-11-10 — Uploads: form cards show the full store name; modern store picker

Triage forms board polish, on feedback:
- **Store name no longer truncates.** The card title (and its period) wrapped/cut off at the old 4-up width (`SM STA ROSA D…`). The grid is now **max 3 cards across** (`sm:2`, `xl:3`) with more gap, the title wraps instead of truncating, and cards get more padding (`p-4` → `p-5`, `rounded-xl` → `rounded-2xl`, `gap-4`). The full read store name is always visible.
- **Store picker modernized.** The inline "Confirm store" search dropdown gets a larger search field with a focus ring, roomier rounded rows each led by a `MapPin`, the store name in medium weight with the code right-aligned in mono, a clear hover highlight, a taller list, and a tidier Cancel.

No logic change; presentational only.

## 2026-11-10 — SKU linking: 24 Watsons SKUs linked from the September form scan (Nichido Staging)

The 98-page Sept 2026 inventory scan (`Scan2026-10-30_171554`) showed the legacy form still prints items that were never in our catalog (mostly O/S or crossed out), yet Watsons sold most of them all year. Matched by item code in the Watsons name, printed name and price (Watsons' average price equals the form price for most), and confirmed by eye on the scan pages.
- **Added 23 items to the catalog and linked each to its Watsons SKU** (`sku_linked_by = admin`), e.g. 24 Hr Tattoo Effect Eyeliner Pen (39003347), Eyelash Defining Mascara Blue (38006187), Glam Face & Eye Palette 317-A (38006221 "PROMO PACK #317-A"), Liquid Eyeliner Small, Hydration Facial Mist, Final Powder So Natural, Matte Lipstick Sugar Rush / Georgia, Juicy Lips, Body Glimmer, Elise Futuristic Lashes. The three Futuristic SKUs had wrong suggestions (ELI8089, ELF8058, ELN4455); linking cleared them.
- **ELDF03 (Brown) linked to 38006188** by elimination: Black is 38006186, Blue is ELDF02.
- **Rejected EDNH4312 on 38006001** (Diva "NATURAL HAIR X"): it prints as N4312, and only X4289 and XL5127 start with X. The matcher's next pick, EDNH4526 (an L code), is also wrong and is left for Justin.
- Linked units on the page: **89.3% → 90.0%** (+19,115 units). Done with `scripts/nichido/apply-scan-sku-links.ts`, which goes through the page's own `linkSku` / `saveReview` / `recordDecision`, so all 25 decisions show in the activity panel with Undo (actor "Sept 2026 form scan"), the top cards and "How the numbers fit" follow from the data, and the checks re-ran. Prod was checked first and was identical to Staging (no SKU decisions since Oct 29), so nothing needed syncing; Prod is untouched.
- Not linked (no Watsons SKU): Juicy Lips Apple Cider and Hawaiian Punch, Liquid Foundation Honey Beige, Futuristic P1904, Individual Flare 3125. The new items have no "Page · row" since they aren't on the current form template.

## 2026-11-10 — Uploads: dense-page 600s read window DEFERRED to the Vercel Pro migration

Some dense V1 pages read for ~250-300s and a few tip over the read-page function's 300s limit and stall. The fix is a longer read window (300s → 600s), but the pilot's Vercel project (`coop-brand-os`) caps functions at 300s on its current plan, so a 600s build fails there (`coop-observability-dashboard`, a different plan, builds it fine). Holding the change until that project moves to **Vercel Pro + Fluid Compute** (functions up to 800s), expected soon. The full recipe is captured in `supabase/nichido/server_upload_read_window.sql` (apply the two functions) plus app `maxDuration` 300 → 600 and `STALE_READ_MIN` 10 → 15, keeping the invariant `maxDuration (600s) < reaper (12m) < backstop (15m)`. Staging stays on the 300s config (`server_upload_resilience.sql`) for now. Separate follow-up worth doing regardless: a single ~250-300s vision read is abnormal, so fixing the slowness itself may remove the need for 600s.

## 2026-11-10 — Business Health Report: GMV cards lead with this month so far (BHR-08)

Syl's feedback, backed by the owner: the report should also work as a tracking tool. Every key card led with the last finished month (October on 10 Nov), so the month in progress only showed as the MTD column deep in the grid.

- **Decision (owner, option B): the Total, Events, Website and Marketplace GMV cards lead with the current month so far**: `₱172k so far`, chip `29% of target`, sub `Nov 1–10 · target ₱600k for the month` (+ `· partial`). The Aug/Sep/Oct boxes are unchanged, so October keeps its final result (and its Why?) there. The Cash card is unchanged: cash is typed at month end, so it still leads with the last ended month.
- **Decision (owner): plain progress, no pace marker.** A bar of actual ÷ the full month's target (primary fill, capped at 100% wide), with `₱172k of ₱600k` and `₱428k to go · 20 days left` or `Target reached`. No "expected by today" tick and no ahead/behind call ("progress bar lang talaga ng overall target"). `role="progressbar"` with value, min, max and a text value.
- **The current month is never red or green** (the existing `metricStatus` rule): neutral chip, muted top rule, primary bar. Gap → `—`, `waiting`, no bar; no target → `no target`, no bar; partial → value and bar with `partial`, and the tip names what is missing (Total names the channels).
- **Chart:** a vertical bar per month for the actual, from 0 so lengths are honest, tinted by status (green/red at low opacity, grey when not judged), under the dashed target line and the solid actual line. The current month is a dashed outline bar and a hollow grey point joined by a dotted segment; its tooltip says "so far". Red dots (keyboard) and red bars (pointer) still open Why?. The Cash and Rough runway cards keep their old line-only chart (`bars={false}`).
- Pure `monthProgress()` in `src/plan-compute.ts` (PH day; today counts as done, so Nov 10 leaves 20 days), tested for day 1, last day, 28/30/31-day months, over target, no target, no actual. Copy in `src/plan-help.ts`. Plan: `knowledge/tasks/2026-11-10-bhr-current-month-progress.md`.

## 2026-11-10 — Uploads: hide the single-form "Form pages 1-5" coverage on multi-store scans

The uploader's "Form pages" coverage (and its "Page X uploaded twice. Remove one." warning) tallied pages 1 to 5 across the whole batch, which assumes a batch is one store's 5-page form (the old per-store upload model). A whole multi-store scan on the server-driven path holds ~50 forms, so the tally counted ~50 of each page and false-flagged "Page 1, 2, 3, 4, 5 uploaded twice." The widget now shows only when the batch is a single form (`groupForms` yields one group); a multi-store scan hides it, and per-form coverage on the scan's forms board is the right place for those. Single-store duplicate detection is unchanged.

## 2026-11-10 — Uploads: server-read reliability (pump burst down + auto-retry stalls)

After the first real 98-page server run, 5 reads stalled. `pg_net`'s HTTP log showed the full 300s budget spent on DNS resolution (DNS time == timeout) under the 36-wide burst, so those requests never reached the read-page function and the pages sat in `processing` until the reaper failed them, stranding real inventory until a manual re-read. Two Nichido-Staging DB changes (`supabase/nichido/server_upload_resilience.sql`, applied via MCP):
- **Pump burst turned down:** `max_inflight 36 → 12`, `k 6 → 4`. Far fewer simultaneous DNS lookups (throughput still ~5-6 min for 98 pages). The per-call timeout stays 300s (== read-page `maxDuration`): a shorter timeout made `pg_net` disconnect before a slow dense-page read finished, and Vercel Fluid Compute can cancel a function on client disconnect, so the read was lost.
- **Auto-retry stalls:** a new `pg_cron` reaper (`goldline_reap_stalls`, every minute) re-queues a read stuck past the 5-minute function window up to 2 times (counted in a new additive `uploads.read_attempts`) before failing, so a transient DNS timeout self-heals instead of silently dropping a page. The 7-minute stall threshold stays above the function's max duration, so a still-running read is never re-queued (no double-read).

The app's on-page-load reaper (`reconcileStaleReads`) is unchanged: it clocks from `claimed_at` (which each retry resets), so it never prematurely fails a retrying page, it is now a 10-minute backstop behind the DB reaper. Manual re-read is synchronous and unaffected. No app code change.

## 2026-11-10 — Uploads: tidy the scan-detail "Set aside" list, loosen the form-card grid

Two small triage-board polish items on the scan-detail page (`/uploads/scan/[source]`):
- **Set aside** no longer prints one near-identical filename per page. It groups the parked pages by reason (Sales reports · out of scope, Blank pages, Needs placing) and shows each as a row of compact page-number chips, so a 98-page scan's tail reads as "14 sales reports, 14 blanks" at a glance instead of a wall of `Scan… (page N of 98).pdf` rows (Hick's Law: fewer things to scan). Page numbers parsed from the filename; each chip is labelled "Page N" for screen readers.
- **Form cards** get a little more room: the grid gap went from `gap-3` to `gap-x-4 gap-y-5` (a touch more between columns, a bit more between rows).

## 2026-11-10 — Uploads: a refresh-proof "still reading" indicator for server-driven scans (flagged off)

While the server reads a scan (P0–P2), the browser now shows a live, refresh-surviving "still reading" status, so a store manager never loses track after a refresh or acts on a scan-detail page before its pages are all read. A new `ScanReadingProvider` (in the shell) polls DB state (`activeScanProgressAction` → `latestActiveScan`) for the company's most recent in-flight scan, so the indicator reappears on any page and after a refresh, unlike the in-memory upload queue it complements. One source, three surfaces:
- the floating pill off the Uploads page (stands aside for the in-session uploader so only one ever shows);
- a card on the Uploads inbox;
- a scan-scoped banner on the scan-detail page (`/uploads/scan/[source]`), shown only for the scan actually being read (matched by `uploadSource`), so an old scan never shows a false "reading" state.

Labor-illusion UI (same principles as P2): a live "Reading N of M" count, the ochre `gl-progress-fill` sheen bar, and honest rotating stage labels (Reading handwriting · Checking the store · Matching SKUs · Saving counts). Idle-polls slowly (15s), speeds to 3s only while a scan is in flight, parks on a hidden tab, and is inert for tenants off the flag (the action returns null). Pure core unit-tested (`src/scan-reading.ts`). Flagged off with the rest of the server-driven path.

Also fixed here: `getBatchPages` capped at 50 rows (built for ≤20-file batches), which undercounted a ~98-page whole-scan batch and could make the in-session P2 poll (`serverBatchProgressAction`, which reuses it) report "settled" after only the first 50 pages. Raised the page cap to 300 and chunked the extractions lookup (100 ids per request) so a 250-page batch reads completely; `latestActiveScan` stays a lighter status-only read.

## 2026-11-09 — Uploads: server-driven ingest, P2 — client upload + live polling (flagged off)

Third slice (plan: `knowledge/tasks/2026-11-09-server-driven-upload.md`): the client side, so a flagged company uploads a whole scan once and watches the pages read in place without the in-memory queue that today dies on refresh. Behind the same per-company flag, so nothing changes for anyone off it. The existing client-driven path is untouched (byte-identical when the flag is off): server mode is a gated parallel path in the same provider.

- **`signAndIngestScan` (`src/upload-transport.ts`)** asks for a signed upload URL, PUTs the whole scan PDF to the bucket (real byte progress), then POSTs one ingest request. No in-browser split.
- **`serverBatchProgressAction` (`app/uploads/actions.ts`)** returns a batch's live per-page progress (status, page, version, flagged). Flag-gated, reads straight from the DB so each poll is fresh.
- **`src/server-upload-progress.ts`** — pure status to item-state mapping (`rejected` = set aside, a calm done), unit-tested.
- **Upload queue provider server mode.** A lone scan PDF on a flagged company uploads once and is read server-side; the per-page rows are **synthesized from polling** so the existing uploader list renders them exactly like client-driven ones (progress bands, pills, review link). The client scheduler / form-split / `beforeunload` warning stand down in server mode (leaving is safe now). Retry = a server re-read; cancel / remove are no-ops (the server owns the lifecycle).
- **Uploader UI.** `ServerUploadStatus` shows the upload then split progress with the "you can leave or refresh" reassurance; server rows hide cancel/remove; the multi-store split UI is suppressed (the batch page handles splitting). The flag is threaded `layout → DashboardShell → UploadQueueProvider` via `serverUploadEnabled`.
- Not yet browser-verified end to end (needs the flag + the pump's vault secrets wired on staging). Next: **P3** (cutover / widen the flag).

## 2026-11-09 — Uploads: server-driven ingest, P1 — the pump + read-page (flagged off)

Second slice of the server-driven upload (plan: `knowledge/tasks/2026-11-09-server-driven-upload.md`): the part that actually reads the queued pages server-side, so a refresh / navigation / slow page can't interrupt the work. Still inert until the P0 flag and the pump's two vault secrets are set, so nothing changes yet.

- **`POST /api/goldline/read-page`** reads one already-claimed page through the same `runInventoryRead` pipeline a fresh upload and a re-read use (so the three can't drift). No user session: the pump is the sole caller, so a shared secret (`GOLDLINE_PUMP_SECRET`, constant-time `pumpSecretOk`) guards it. Idempotent: it only reads a row still in the claimed `processing` state, so a duplicate dispatch can't double-count stock. `maxDuration=300`.
- **The pump (`supabase/nichido/server_upload_p1_pump.sql`, applied to Staging).** A `pg_cron` job (every 30s) calls `goldline_pump_reads()`: it CLAIMS up to 6 queued inventory pages (flip `queued` → `processing` + stamp a new `claimed_at`, atomically with `for update skip locked`) and fires one async `pg_net` POST per page to read-page. The status flip *is* the claim, so no page is ever dispatched twice; a `max_inflight` ceiling caps concurrent Vision calls. Idles (returns 0) until the two vault secrets (`goldline_read_page_url`, `goldline_pump_secret`) are set.
- **Reaper now clocks from `claimed_at`.** `reconcileStaleReads` measures staleness from when a read *started* (`claimed_at` for a pumped page, else `created_at`), and never touches a `queued` page, so a page waiting in the queue isn't mistaken for a stuck one.
- **Wiring (once read-page is deployed on staging):** set `GOLDLINE_PUMP_SECRET` on Vercel, the two matching vault secrets on Nichido Staging, and `GOLDLINE_SERVER_UPLOAD_COMPANIES` to Nichido's id. Client signed-URL upload + progress polling are P2.

## 2026-11-09 — Uploads: server-driven ingest, P0 (flagged off, no behavior change)

First slice of the server-driven upload (plan: `knowledge/tasks/2026-11-09-server-driven-upload.md`) — the foundation so a scan is read server-side and a browser refresh can't cut it. Entirely behind a per-company flag that is off for everyone, so nothing changes yet.

- **Per-company flag (`src/goldline-server-upload.ts`, tested).** `serverUploadEnabled(companyId)` reads an allow-list from `GOLDLINE_SERVER_UPLOAD_COMPANIES` (comma-separated company ids). Fail-closed: unset = no one. Lets us pilot Nichido before widening.
- **New `queued` upload status.** The server-driven path's pre-read state; the pump (P1) claims it to `processing` before reading, so a `queued` row is never mid-read and the stale-processing reaper is unaffected. Plain text column, no migration.
- **`POST /api/goldline/upload/sign`** returns a Supabase signed upload URL so the browser can PUT the whole PDF straight to the private bucket (bypassing the Next.js body limit). Company-scoped + flag-gated.
- **`POST /api/goldline/ingest`** downloads that PDF, splits it into one PDF per page on the server (`pdf-lib`, same `(page N of M)` naming), and opens a `queued` row per page under one batch (`ingestScanPdf`). Tenant-isolated: refuses a storage path outside the caller's company prefix. `maxDuration=300`.
- Reuses `createUpload` (new optional `status`) and `createBatch`; the pump + client polling land in P1/P2. CSV / single-file uploads are untouched.

The uploader's per-scan file filter still used the old single "Show" row that mixed page kind with lifecycle (Read, Couldn't read, Waiting, Processing, Sales report, Blank page all in one line), while the scan-detail view had already moved to three clean facets. Made them consistent.

- **`components/analyst/batch-uploader.tsx` + `upload-queue-format.ts`.** The filter is now three orthogonal rows: **Type** (Inventory form / Sales report / Blank page), **Status** (Waiting / Processing / Needs review / Couldn't read / Set aside / Cancelled, with status-colored dots; the live Waiting/Processing appear only while a scan is still reading), and **Version** (Legacy / V1 / V2). Each row shows only when it has two or more values, and the three combine with AND.
- New pure mappers `uploadType` / `uploadStatus` carry the split; "Set aside" is the one home for a parked sales/blank/non-inventory page, distinct from a real "Couldn't read". Same `FilterChip` and palette as the scan-detail filter.

Opening a blank or sales page in the Per file review showed a broken layout: the full-height review scaffold with a tall, narrow scan column and a stray one-line message, since there were no rows to review. Gave the no-review case its own layout.

- **`components/analyst/upload-review.tsx`.** A scanned page with no extraction (a blank back, a sales sheet, or one Coop couldn't read) now shows a modest scan preview beside a plain explainer: a status pill (Set aside / Couldn't read), a heading, and a line saying what it is and that it won't be committed (which is expected), plus a nudge to use the ‹ › arrows. The tall sticky preview is only used when there are rows to review.
- Sales CSV / POS exports keep their own "commits straight to sales" summary. The preview still enlarges on click.

A page read can't outlive the upload route's 300s `maxDuration`, but if its function is hard-killed (a deploy mid-read, or a platform timeout) before the in-code catch runs, the upload is frozen at `processing` with no one to mark it — a dead function can't. We found pages stuck on the spinner for 14 to 100+ hours, which also blocked their form from committing. Added a reaper so this self-heals.

- **`reconcileStaleReads(companyId, {batchId} | {source})` (`src/goldline-data.ts`).** Flips any inventory page still `processing` past a 10-minute window (comfortably beyond `maxDuration`, so it never catches a live read) to `failed` with a re-read reason. A cheap, bounded write, scoped to one batch or one scan.
- **Runs when the page is opened** (`app/uploads/batch/[id]/page.tsx`, `app/uploads/scan/[source]/page.tsx`), for editors, before the pages render. No background job. So a stalled page shows up as "Couldn't read" with its re-read button, retryable, rather than a spinner that never resolves, and it no longer blocks its batch from splitting or committing.
- Does not change why a read stalls (a slow vision call, a deploy mid-upload); it guarantees the page never stays stuck. A genuinely unreadable page (no text) still ends `failed` for manual review, as before.

## 2026-11-09 — Uploads: surface when the paper's product name disagrees with the catalog
## 2026-11-09 — Nav: reorder the company rail by workflow and collapse the tail under "More"

The Goldline/company left rail listed 12 tabs flat, so the daily scan→inventory tabs were buried (Uploads sat second from the bottom). Reordered it by the actual workflow and applied Hick's Law so the default rail is a short, scannable list: Overview, Uploads, Inventory, Restock, Orders, SKU linking, BAs, then a single "More" disclosure for the less-used Stores, Audit, Flags, Actions, Health, with Settings pinned at the bottom. "More" mirrors Zoomy's existing Overview group (an accordion in the expanded rail, a flyout in the collapsed rail) and defaults closed, auto-opening when the current page lives inside it. Nav is high-frequency, so there's no entrance motion, only the chevron rotates and colors transition. The mobile model was realigned to match: bottom bar is Overview/Uploads/Inventory/Restock, and the "More" sheet carries the rest (now including Audit, which was previously missing on mobile). Zoomy and the Coop Admin console are unchanged.

The review name is resolved from the item code via the reference manifest, so a row whose printed name differed from the catalog name for that code (e.g. code BB03B printed as "BB 04 Beige", shown as the catalog's "BB 03 Beige") was silently resolved with no signal, at the OCR's own confidence and no flag. The resolved/stored identity stays correct (the code is the key, and the odd printed label is usually a stale template, not a real product), but the discrepancy is now visible. The extractor transcribes the printed product name into a new `printed_name` field (cross-check only, never changes the code or counts), and when it disagrees with the manifest name the review row shows a soft "Paper reads: ..." hint. It is advisory, not a blocking flag, so the common stale-label case doesn't add noise; it only shows on pages extracted after this (older scans have no `printed_name`, so they stay quiet). `printedNameConflict` (case/space/punctuation-insensitive) is unit-tested.
## 2026-11-09 — Business Health Report: Website GMV is Shopify gross sales

Owner ask: the Website row was not Shopify's gross sales. It summed each order's `totalPrice` (Shopify `total_price`: after discounts, plus shipping and tax) and left out refunded, voided and expired orders, which matches neither Shopify "Gross sales" nor "Net sales".

- **Decision: Website GMV = Shopify "Gross sales"** = the sum of line price × quantity, before discounts, returns, shipping and tax (the same definition as the CRM's `/api/sales/summary` `gross`). Pure `orderGross` in `src/plan-gmv.ts`; `websiteCells` sums it instead of `totalPrice`.
- **Owner decision: every order counts, like Shopify**, whatever its financial status (refunded, voided and cancelled included). Shopify takes returns out later, in net sales, not out of gross. `WEBSITE_STATUS_RULES`, `websiteOrderCounts` and the partial-refund "may overstate" note are removed (nothing else used them). Supersedes the 2026-11-05 status rule below.
- **Read:** `getCrmOrdersForPlan` adds `lines=1` to the paged `/api/orders` read (paging, legacy and failure rules unchanged). `projectOrder` keeps only each line's `price` and `quantity` (string or number on the wire), never titles, SKUs or buyer data. No CRM change.
- **Never silently low:** an order with no lines, or a line without a usable price or quantity (the Worker sends quantity 0 when missing), makes its month partial (grey) with a note. An old Worker that ignores `lines=1` (no order has lines) makes every month a gap with a note, since there is no gross figure at all and a gap is never PHP 0.
- Labels: the sheet's row 49 source tip and the page help now say Shopify gross sales (price × quantity, before discounts, shipping and tax).
- Not verified: the line keys (`price`, `quantity`) on a stored order (zoomy-crm marks them UNCONFIRMED), and a live month against Shopify Analytics → Sales over time → Gross sales (owner check after staging). Plan: `knowledge/tasks/2026-11-09-bhr-website-gmv-gross-sales.md`.

## 2026-11-09 — Uploads: Per file reviews one page at a time (Coop suggests the store, ‹ › arrows)

The batch review's "Form pages" chip grid (every sheet of a shuffled pile, grouped by form page) was too much for reviewers stepping through a scan, and on a mixed pile it couldn't commit at all. Decided with the user: **opening a file from a scan's Per file list now reviews that one page on its own**; Per store keeps the whole-form batch review for clean forms.

- **One-page view (`app/uploads/[id]/page.tsx`, `components/analyst/upload-review.tsx`).** `?from=file` skips the redirect into the batch. Store, period and BA are prefilled from what Coop read on *that page* (`getPageSuggestion` reads the Phase 0 classification: snapped store, period, consultant), then the page's own header. The batch's store is used only when the page's period is unread or matches the batch's, because in a shuffled pile the batch carries one form's store and a page dated another period is another form; a wrong store is worse than an honest blank. A line under the fields says where the store came from ("Coop read Store 2166 on this page…", "Suggested from this scan's batch…", or "Coop couldn't read a store…").
- **Commit per page, then move on.** "Commit and go to next page" commits this page alone (`commitReview`; the inventory upsert is keyed per store/period/item, so pages of one form committed separately add up to the same Inventory count) and opens the next page. The committed header is carried (sessionStorage, per scan) into the next page *only* for fields that page didn't read itself, since pages 2 to 5 rarely print a store; a one-line "Page 50 of 98 committed…" note shows on arrival.
- **Page stepper, upper right.** "Page N of M" pill (label back to **Page**, from "Sheet"; `scanPageLabel`) with ‹ › arrows, shown only when there is a page that way (the empty slot keeps the other arrow from jumping). ← / → keys step too, except while typing in a field. Arrows follow the **same filtered order as the Per file list** (`src/scan-file-nav.ts`, shared with the list, tested): filtered to Inventory form + Needs review + V1, they skip blanks, sales, committed pages and other layouts. Page switches are instant, no slide, since they repeat many times a session.
- **Back is browser-style and lands where you left.** Arrows navigate with `replace`, so one Back returns to the screen that opened the review. The Per file list's Type / Status / Version filters (#548) and list page now live in the URL (`type`, `status`, `fv`, `lp`, via `history.replaceState`), so that Back restores the exact filter and page instead of resetting to All / page 1 (the reported bug). A fresh tab with nothing to go back to opens the list.
- **Not changed:** Per store / Per BA still open the batch review; a batch whose pages were all committed one by one stays `open` with nothing left to commit (harmless; a follow-up could close it automatically).
## 2026-11-09 — Uploads: scan-detail filters become three clean facets (Type · Status · Version)

The scan-detail page (`components/analyst/scan-views.tsx`) filtered by a "Show" row that mixed page kind with workflow status, so "Set aside" and "Couldn't read" each appeared as both a kind and a status. Reworked into three orthogonal facets, each chip meaning exactly one thing, no overlap:

- **Type** (what the page is): Inventory form · Sales report · Blank page. A page Coop couldn't read has no settled type, so it has no Type chip (found under Status), never duplicated.
- **Status** (where it sits in review): Needs review · Processing · Failed · Set aside · Committed, each with a status-colored dot. "Set aside" is now the single home for every parked page (a rejected form, or any sales/blank sheet), which also matches the "N set aside" summary line.
- **Version** (inventory layout): Legacy · V1 · V2, a sub-filter of inventory forms.

Each row shows only when it has two or more values, and the three combine with AND (e.g. Type: Inventory + Status: Needs review = forms still awaiting review). Same `FilterChip`, same warm ochre + semantic-status palette. The outcome summary ("67 of 98 read · 31 set aside") now reads straight from review status.

## 2026-11-09 — Uploads: lone/unreadable pages go to a "needs sorting" lane, not a batch each

Defect #2 from the batch-segmentation trace, paired with #1 below so a scan with a stuck page splits *and* splits usefully. The splitter gave every grouped "form" its own batch, so a shuffled pile produced dozens of one-page batches. Now it peels off only real forms and keeps the rest together to sort.

- **`isRealForm` (`src/goldline-segment.ts`, tested on real data).** A grouped form is real, and worth its own review batch, when at least two of its template pages are present. A lone page is almost always a stray in a shuffled scan, so lone pages (and sales / blanks / unplaceable) stay together. Store confidence is deliberately not required: a multi-page form whose printed store couldn't be read is still a real form (the reviewer picks the store).
- **`splitBatchIntoForms` (`src/goldline-data.ts`) peels real forms only.** Each real form gets its own pre-filled batch; everything else stays in the origin batch as the "needs sorting" lane (the origin is never re-stamped, so a reviewer's own store/period edit is never overwritten). On the real `e896d60b` pile, that is 1 real form (the two-page 854 group) peeled off and ~30 lone pages left to sort, instead of ~32 tiny batches.
- **Uploader shows it honestly (`components/analyst/batch-uploader.tsx`).** The forms panel lists real forms only; the leftover is surfaced as "N pages could not be placed into a form (lone or unreadable pages). They stay in the batch to sort by hand." The "N forms in this scan" count excludes the sorting lane.

## 2026-11-09 — Uploads: a stuck "processing" page no longer freezes a whole batch from splitting

Defect #1 from the batch-segmentation trace. The auto-split on opening a batch (`app/uploads/batch/[id]/page.tsx`) was gated on *no* page being `processing`, to avoid splitting mid-read. But an orphaned `processing` page (a reader that died without writing its status back) would then freeze the entire scan from ever separating into per-store forms. That is why batch `e896d60b` stayed a 61-sheet pile: one page (scan sheet 57) is stuck `processing`.

- **`isLiveProcessing` (`src/upload-batch.ts`, tested).** A page counts as actively reading only while it is `processing` *and* created within the last 30 minutes (the closest "processing since" signal the row carries; an unparseable timestamp is treated as live, so the gate is never relaxed by mistake). The split gate now waits only on live reads, so one stale/orphaned page no longer blocks the split.
- **Consequence to expect:** once this is live, opening a pile like `e896d60b` will finally split, but into *many* small batches, because the grouping still manufactures one-sheet "forms" from unreadable data (defect #2, not fixed here). The "needs sorting" lane for unreadable/lone pages is the right next step so the split produces something useful rather than 30 tiny batches.

## 2026-11-09 — Uploads: a mixed batch stops calling itself "this store's form"

Traced why one batch of `Scan2026-10-30_171554` opened as a confusing 61-sheet "store's form". It is a shuffled pile: 36 store names, 4 form versions, many periods, only a handful of real registry stores (854 Gaisano Davao, 473 SM San Pablo). Root cause, pinned by a real-data characterization test (`test/goldline-split-regression.test.ts`, fixture `test/fixtures/batch-e896d60b.json`): fed through the splitter's own grouping, these 61 sheets become 14 sales + 14 blanks + 33 inventory that shatter into ~32 one-sheet "forms" (printed stores mostly unreadable, versions and periods disagree), none a complete 1-to-5 form. Two backend reasons it never separated in the first place are noted below as follow-ups, not fixed here.

- **Review screen reframes a non-single-form batch (`components/analyst/batch-review.tsx`).** When several stores were read (store-change guard) or most form pages carry more than one sheet, the heading now reads "This batch is not one store's form" with a line pointing at sorting in Uploads, instead of "Review this store's form" and a confident read count. Commit was already blocked in this state; the screen now says so honestly instead of implying it's one commitable form. A clean single-store batch is unchanged.
- **Not fixed here (needs the segmentation owner):** (1) the auto-split is gated on no page being `processing`, so one stuck/orphaned `processing` sheet freezes a whole batch from ever splitting; (2) even when it runs, the grouping manufactures dozens of one-sheet "forms" from unreadable data rather than routing them to a "needs sorting" lane; (3) `reconcileYears` collapsed these periods to 2020, though the data starts in 2025. Each is a segmentation-policy change with real blast radius, left for a scoped follow-up.

## 2026-11-09 — Uploads: review sheets are not copies; label each by its scan page (P.52)

Corrects the "pick the good copy / drop the others" model added earlier the same day. That model was wrong: when a form page shows several sheets, they are **not interchangeable copies** to thin down to one. They are distinct, valuable inventory pages (often different stores' page 1, which the store-change guard already flags), and "Drop the others" risked discarding real data. Reverted the keeper/collapse/drop UI and the `setSheetDroppedAction` server action.

- **Each chip names its real scan page.** A chip now leads with "P.52" (its position in the source scan, via new `scanPageNumber`) instead of a meaningless local 1/2/3 ordinal, so every sheet stays identifiable back to the physical page. The "Form pages" rows show every sheet again, no collapsing.
- **Removed:** auto-nomination (`nominateKeeper`), the keep/override radios, "Drop the N others", the reversible "Dropped" strip, and `setSheetDroppedAction`. No sheet can be set aside from this screen anymore.
- **Duplicate note reworded:** when a form page has more than one sheet, the warning now says to split the batch by store or remove extras from Uploads, rather than "pick the good copy". Commit still requires one sheet per page (unchanged gating).
- Kept from the earlier change: "Sheet N of 98" vs form "Page 1 to 5" wording, the "Form pages" heading, "No page number (N)", and the commit confirmation dialog.
- Tests updated (`scanPageNumber`); typecheck green; design detector clean.

## 2026-11-09 — Uploads: review screen says "Sheet" vs "Page", and you pick the good copy in place

A design critique of the batch-review screen (one store's inventory form, assembled from a shuffled 98-page scan) found three real frictions: the word "Page" named two different things, a duplicate pile of 50-ish scanned sheets was overwhelming, and the core job (keep one good copy per form page, drop the rest) had no affordance on the screen. Fixed all three, plus a commit confirmation. Additive only; no schema change (the drop reuses the existing `rejected` status).

- **"Page" disambiguated (`src/upload-batch.ts`, `components/analyst/batch-review.tsx`).** `scanPageLabel` now reads "Sheet 50 of 98" for a scanned sheet's position in the raw bundle; "Page" is reserved for the form's template pages 1 to 5. The tab strip gained a "Form pages" heading, the sheet-count fallbacks read "sheets", and the "Unknown" bucket is now "No page number (N)".
- **Pick the good copy, in place, with auto-nominate (`src/upload-batch.ts` `nominateKeeper`, `app/uploads/actions.ts` `setSheetDroppedAction`, `batch-review.tsx`).** A duplicated form page collapses to its auto-picked best copy (highest document confidence, then fewest flagged rows, then most rows read) plus a "N copies" opener and a one-click "Drop the others". Opening it reveals every copy and lets you override which to keep. Dropped sheets move to a reversible "Dropped (N)" strip with Restore. A "Pick the good copy: X of Y duplicated pages done" counter names the job. Dropping sets a sheet to `rejected` (reversible), which removes it from the commit set, so commit unblocks on this screen instead of sending you to Uploads. `coverage` now reads live sheets only, so the duplicate warning clears as you resolve.
- **Commit confirmation (`batch-review.tsx`).** "Commit all" opens an AlertDialog summarizing the write (counts, pages, store, period) before the irreversible commit.
- **Tests:** `nominateKeeper` and `scanPageLabel` covered in `test/upload-batch-forms.test.ts`. Design detector clean on the component; typecheck green. Unverified: on-device visual QA of the new controls (do this on staging). Pre-existing and unrelated: `src/goldline-triage-data.ts:154` still fails the pagination guard on develop (see below).

## 2026-11-09 — Uploads: Per store gets a store filter / jump pill bar

The Per store view of a scan stacks a "Needs a store" section, one section per grouped store, and "One-off stores" vertically, so a scan with many stores made you scroll a long way with no sense of what was below. Added a wrapping pill bar above the board (shown when there is more than one section): "All" plus one pill per section in the order they appear, each with its form count, and the "Needs a store" pill tinted red. Tapping a pill shows only that store's forms right under the bar; tapping it again, or "All", clears. The filter is ephemeral client state (no URL change, so it does not touch Back), self-clears if the underlying data changes, and the "Set aside" list is unaffected. Verified on the staging DB against Scan2026-10-30_171554 (51 forms across 6 stores).
## 2026-11-09 — Uploads: batch review Back returns to the scan again

The Back chevron on a store's batch review ("‹ Scan... · Page N of M") stopped returning to the scan once you clicked between the form's pages. The page switcher updates the address with `window.history.replaceState` (so a shared link or refresh reopens the same page), and Next's `router.back()` misbehaves after that: instead of popping to the scan it stayed on the batch and grew the history stack. Switched the Back button to `window.history.back()`, which pops correctly to the scan; the deep-link fallback (push the scan URL when there is no history to pop) is unchanged. Reproduced and confirmed against Scan2026-10-30_171554 on the staging DB. Also added `replace` to the single-page review's "Pages in this count" strip, so paging through a form there no longer stacks a browser-history entry per page.

## 2026-11-09 — Load time, round 2: functions in Singapore, fewer repeat reads

This follows the 2026-11-05 sales totals work. The plan and its measurements are in a Claude artifact: https://claude.ai/artifact/9fJHdqRKUjnr2rNC2EgBZZ

- **Functions pinned to Singapore** (`vercel.json`, `regions: ["sin1"]`). A preview deploy answered `x-vercel-id: sin1::iad1`: the request entered at Singapore and the page ran in US East, while Nichido is in Singapore and the archive (sign-in, memberships) in Mumbai. Every query a page awaited crossed the Pacific twice (about 200 ms or more each, several in sequence per page). Check after deploy: a dynamic route's `x-vercel-id` should read `sin1::sin1`.
- **`sales_units` cached** (`src/goldline-sales-units.ts`). The inventory board, product page, audit and flags decrypted sales on every load. It now goes through `cachedSalesView` (under the committed sales files, expired by sales writes), stored gzipped. A result over 1.5 MB packed is read fresh instead, because the data cache caps entries at 2 MB. Staging, dev server, first → repeat load: inventory board 2.3 s → 0.42 s, product page 0.7 s → 0.23 s. Repeat loads made no `sales_units` calls.
- **Sales version read once per request** (React `cache`). Each cached sales read looked up the committed sales files again, 2 to 4 times per page.
- **One session read per request.** The root layout called `auth()` beside the nav's shared `sessionOnce`. On a request whose memberships were over 5 minutes old, that meant an extra membership fetch from Mumbai.
- **Chat Markdown loads with the first answer.** `react-markdown` + `remark-gfm` (a 141 KB chunk, uncompressed) were in every page's bundle through the always-mounted chat drawer. They're now a `next/dynamic` import.

Still to do (see the artifact): `s5` on Nichido prod (needs a go-ahead), then removing the `sales_rollup` workarounds; the waterfall and streaming items; and the "grows with history" reads before inventory scans scale up. Not changed here: `src/goldline-triage-data.ts:154` already fails the pagination guard on develop.

## 2026-11-09 — Uploads: scan-detail Back returns to Uploads, not through the filters

Fixed the scan-detail back chevron ("< Uploads · Scan…"). The page keeps its version filter, view toggle, and BA filter in the URL, and each of those controls was a `next/link` that pushed a new history entry. The Back button calls `router.back()`, so choosing Legacy then V1 made Back walk the filter history (V1 → Legacy → All versions) before reaching Uploads. The whole scan-detail view is meant to be one history stop, so the same-route controls (version cards, view toggle, Clear BA, and the BA-card drill-in) now navigate with `replace` instead of pushing. Changing a filter no longer stacks history, so Back returns straight to the Uploads list. Genuine forward links (a page row opening `/uploads/[id]`) still push as before.

## 2026-11-09 — Uploads: filter by live progress (Processing / Waiting), shown only while reading

The uploader queue's Show row can now filter by the two live states a page passes through, Processing and Waiting, in addition to the terminal outcomes (Read / Sales report / Blank page / Couldn't read). Applying Hick's Law, these chips appear only while the scan is still being read and disappear once every page is done, so a finished scan isn't cluttered with empty controls. "Done" is not a chip, it's just the terminal outcomes. If the active live filter catches up to zero mid-read, it falls back to All so the list never reads as empty. The chips sit first in the row (All, Processing, Waiting, then outcomes); Sales report and Blank page stay as separate chips.

## 2026-11-08 — Uploads: form-version filter + a calmer, roomier page list

Added a **Version** filter (Legacy / V1 / V2) to both per-page lists (uploader queue and scan detail "All files"), on its own labeled chip row beneath "Show". Version is a sub-axis of "Read" (only read inventory pages carry one), so the two filters combine with AND. Each version chip carries a small dot in its form color.

Restyled the rows for more air and clearer hierarchy, following the design skills: more row padding, the page number ("Page N of 98") now leads larger and semibold, the form version shows as a small colored pill (Legacy plum, V1 blue, V2 ochre) via a shared `VersionPill`, the rest of the meta reads quiet and muted, and amber is reserved for the one thing that needs attention, "N to check". New `components/analyst/version-pill.tsx`; the version text prefix was removed from `itemLabel` and the scan-detail meta line in favor of the pill.

## 2026-11-08 — Uploads: lead the page rows with "Page N of M", not the filename

In the per-page lists (the uploader queue and the scan detail "All files" view) every row led with the full filename ("Scan…(page 1 of 98).pdf"), which repeats down the whole list and buries the one thing that differs: the page. Rows now lead with "Page N of M" (the page's place in the scan) and carry the source scan name as a quiet grey pill beside it. Pages that finished reading as an inventory page also show the detected form version (Legacy / V1 / V2) in the status sub-line, so "V2 · Form page 2 · nothing flagged" (the uploader queue) and "V2 · Inventory form · <when>" (scan detail). The queue's detected printed page is relabeled "Form page N" to keep it distinct from the scan position in the title. The form version was already produced by the read pipeline; it's now carried through `UploadResult` and `QueueItem` to the row (no backend change).

## 2026-11-08 — Uploads: confirm before starting a batch upload

The "Upload N files" button sits directly under the staging tray, so a stray click could kick off reading a 100-page scan. It now opens a small confirmation modal first (the same dialog pattern as Delete scan) that names the file count and total size, notes a multi-page PDF is split into pages and read in the background, and offers Cancel or Upload. The staged selection is untouched on Cancel, so nothing is lost. The tray itself still lets the user add or remove files before they ever reach this step.

## 2026-11-08 — Uploads: scan tiles count pages, not upload rows (and dedupe the status pills)

A scan tile showed its raw upload-row count ("114 files") when the scan was really 98 pages, the gap being re-uploads: the same page fed again after a read failure (page 23 of that scan was retried 6 times, all failing) each added a row. That reads as phantom pages and confused the page vs file count. Scan tiles now show the true distinct page count ("98 pages"): re-uploads of the same "(page N of M)" position collapse to one, and a lone file (CSV/XLSX/one-page PDF) still reads "1 file". Added `distinctPages()` and a `pages` field on `UploadGroup` (`groupUploads`), reused server-side in `ScanGroupSummary` so the delete confirmation and its toast report pages too.

The status pills ("to review", "committed", "issues", "reading") had the same inflation: they counted rows, so each failed retry added to "issues". They are now counted per page at the page's furthest-along outcome (`committed > needs_review > processing > rejected > failed`), via a new `pagesByStatus()` that `groupUploads` and `ScanGroupSummary` share. So a page that failed a read but succeeded on a retry counts once, under its good status, not as an issue; only a page whose every copy failed is an issue. `byStatus` now sums to `pages`. On the test scan this takes the badge from "46 issues" to the real "30 issues" (68 to review unchanged, 68 + 30 = 98 pages).

The raw row count is kept internally for the actual delete, and the "All files" list view still shows every row (so a failed retry remains findable and deletable).

## 2026-11-07 — Scan board: read only the one scan's pages at the DB

Follow-up to the caching work: `triageBoard` no longer reads the company's whole set of classified pages and filters to one scan in memory. On a cache miss it now scopes the query with a prefix `LIKE` on the filename ("<source> (page%"), so opening a scan reads just its own pages. It can only ever over-match (a name sharing the prefix), never under-match, and the exact `uploadSource` filter still narrows it, so the result is unchanged (verified: still 51 forms across 6 stores on the test scan). This keeps the read bounded as a company accumulates scans, instead of growing with every scan ever uploaded.

## 2026-11-07 — Uploads: cache the heavy readers + client-cache dynamic pages (faster navigation)

The Uploads section felt slow and the slowness was in the code, not the infra: the DB has sound indexes and only a few hundred rows. The scan page re-ran its heaviest readers on every navigation, including Back, because only `listUploads` was cached. Now the three uncached ones are cached the same way (`unstable_cache`, busted by the `glTags.uploads` / `glTags.stores` tags that every write already revalidates, with a short revalidate window):

- **`triageBoard`** (the big one: it reads the scan's classified pages and segments them) is cached per company + scan.
- **`getCurrentBas`** and **`knownStoreCodes`** are cached (`listStores` already was, via `getGlStores`).

Repeat server renders of a scan dropped from ~316ms to ~140ms in dev (no re-read + re-segment). Separately, **`experimental.staleTimes.dynamic = 30`** keeps dynamic pages in the client router cache for 30s, so Back and repeat visits are instant (served from the client, no server round-trip) instead of refetching from scratch; a mutation still calls `router.refresh()`, so edits show immediately. Noted follow-up: scope `triageBoard`'s read to one scan at the DB (today it reads the company's classified pages and filters in memory) for better scaling as scans accumulate.

## 2026-11-07 — Re-read updates the row in realtime (streamed, heartbeat-kept-alive)

A re-read done through a plain server action left the row spinning until a manual refresh: the read runs 20 to 150s silently, so a proxy would cut the connection before the response arrived (the row had actually finished on the server). Re-read now goes through the **same streamed upload route as a fresh scan**, whose 12s heartbeat keeps the connection open, so the client gets the real result and the row flips to Read (or its new reason) the moment the read finishes, no refresh. The route grew a `reread_upload_id` branch that loads the stored file and runs the shared `runInventoryRead`; the transport grew `sendReread` (sharing the fresh-upload stream reader). The one-shot `rereadUploadAction` server action is removed in favour of this.

## 2026-11-07 — Re-read: the labor-illusion progress bar, so a re-read doesn't feel stuck

A re-read runs the same 20 to 150s read as a fresh upload, so the bare "Re-reading the page…" spinner could look frozen. The failed row now shows the same living progress bar as the uploader (the ochre fill with its sweeping sheen), as an indeterminate travelling bar since a single read has no real percent. Reuses the existing `gl-progress-fill` look with a new `gl-progress-slide` keyframe; reduced motion parks it as a static partial fill and the spinner keeps turning.

## 2026-11-07 — Re-read a failed page in place, no re-upload (one shared read pipeline)

A page that failed (a transient hiccup, say) could only be retried by re-uploading it, which the persistent Per-file view couldn't do. Now a failed page has a **Re-read** button there: it re-runs the reader on the file already in the bucket and updates the row in place, with a "Re-reading the page…" spinner while it works.

To make this safe, the per-page read pipeline (classify, snap the store to the registry, flag duplicates, rotate if upside-down, extract, save, set status, log) moved out of the upload route into one shared `runInventoryRead` in `src/goldline-read-pipeline.ts`. **Both** a fresh upload and a Re-read call it, so the two can never drift. The route is otherwise unchanged (byte-for-byte behaviour; the full test suite passes). The new pieces are thin: `downloadUpload` (fetch the stored PDF, company-scoped) and `rereadUploadAction` (auth, run the pipeline, revalidate). Paired with the transient-retry fix above, a failed page now usually reads on one click. Edit role required; a failed read updates the row's reason as before.

## 2026-11-07 — Reader: retry a transient empty response instead of failing a readable page

`read_logs` showed four "couldn't read" pages in the 98-page scan (23, 33, 57, 79) that all hold legitimate inventory data. The cause was not the pages: the extract call intermittently returned a fast 200 with an empty or non-JSON text block ("Vision returned no text content" / "did not return valid JSON"), and the reader failed the page on the spot, with no server-side retry. The same pages read fine on other passes, confirming a transient model hiccup rather than a bad scan. The classify, detect and extract calls now go through one `visionJson` helper that retries **only** that transient miss a couple of times (short backoff) before giving up; a real error (key, content, timeout, wrong shape) still fails fast. Those empty responses come back in seconds, so retrying them stays well within the route's duration budget even ahead of a dense 150s read. Fixes the four pages going forward (re-read them to clear the existing failures). Pure `isTransientJsonMiss` discriminator unit-tested.

## 2026-11-07 — Per file view: scan outcome summary and "Show" filter chips (the uploader results, made permanent)

The rich results view the uploader shows right after a scan (how many pages read, set aside, or failed, with filter chips) used to vanish once you navigated away. That same experience now lives on the persistent **Per file** view, reachable any time from Uploads: a summary line ("66 of 98 read · 28 set aside · 4 failed") and a **Show** chip row (All, Read, Couldn't read, Sales report, Blank page, each with its count), matching the uploader's buckets and tinting the failures chip. Clicking a chip filters the page list below; a failed page shows its reason inline. Counts are over the deduped best attempt per page, and the chips compose with the version filter and per-file pagination. So there is now one results view, always reachable, instead of a transient one (Hick's Law: one place, clear filters). Server-side "Re-read" for a failed page is a planned follow-up; for now a failed page is deleted and re-uploaded.

## 2026-11-07 — Scan: form-version summary cards that filter the view

A scan mixes inventory-form layouts (Legacy, V1, V2), and there was no way to see how many of each it held or to look at just one. A row of **summary cards sits above the Per store / Per BA / Per file toggle**: "All versions" plus one card per layout present, each showing its form count in the version's own colour (Legacy plum, V1 steel, V2 ochre). Clicking a card **filters every view below to that version** (`?version=` in the URL, so it is shareable and survives a view switch); clicking it again, or "All versions", clears it. The filter narrows the store and BA boards by form version and the Per-file list by page version, and composes with the BA filter and the per-file pagination. Counts come from the scan's forms, read in every view.

## 2026-11-07 — Per BA view: fold small same-first-name look-alikes into the dominant card

A scan reads one BA's surname many ways in handwriting ("Vanessa Dimaampao", "Vanessa Dran", "Vanessa Olompo"), so the conservative spelling match left a long tail of one-off cards for one person. The Per-BA grouping now has a second, opt-in pass (`foldFirstName`, on only for this view): within a first name, the card with the most forms leads and absorbs the small look-alikes (2 forms or fewer), so "Vanessa Dimaampao" picks up the one-off "Vanessa …" reads. Two substantial same-first-name cards (more than 2 forms each) stay apart, so two real BAs who share a first name aren't merged by accident, and different first names are never merged (so "Rina Mae Bernal" stays separate from "Rhea Mae P. Bermil"). The fold is display-only (it rewrites the card label and the view's own BA filter, not saved data) and reversible with Change BA. On the real 98-page scan this collapsed about 20 BA cards to 13.

## 2026-11-07 — Per BA view: confirm a BA for a whole card at once

The Per-BA view already folds near-identical spellings of one name into a single card (via name reconciliation), but a scan can read one person so many ways ("Vanessa Dimaampao", "Vanessa Dran", "Vanessa Olompo") that the look-alikes can't be auto-merged safely, so they sit as separate cards. Each named BA card now has a **Change BA** control (the same idea as the per-store "Confirm store"): it opens a dialog to point the card's forms at one person. Coop suggests the registry match for the card's name; the picker also lists every other BA already read in this scan, so a one-form look-alike can be folded into the person who already holds most of the forms. You can also type a name that is new to the registry. Each form is listed with a tick (all on) and a "looks different" flag when its read name shares no word with the chosen BA, so an odd one can be left out. Applying stamps the chosen name on those forms, so they regroup under one card. Needs the edit role; the "No BA on the form" card has no control.

## 2026-11-07 — Per file view: paginated, with a 5 / 10 / 20 / 50 page size

A 98-page scan listed all its pages at once in the Per-file view, so the page scrolled a long way. It now paginates: a footer shows "1 to 20 of 98 pages", a **Per page** selector (5, 10, 20, 50; default 20, remembered per browser), and the shared numbered pager. Same one-row-per-page dedupe as before; the "earlier attempts" toggles and delete flow are unchanged.

## 2026-11-06 — Forms board: confirm a store for a whole group at once

A store group is built from the store code the scan read, so its heading showed whatever name one form happened to read ("SM Sta Rosa DS") rather than the registry's real name, and there was no way to fix a code for several forms together. The group heading now shows the **registry's canonical name** for the code (e.g. "DS STA ROSA 2") when the code is a known store, with the code beside it. A new **Confirm store / Change store** control on the heading opens a dialog that **suggests the registry store for the code**; you keep it or pick another, then it points the forms in the group to that store in one go (reusing the per-form assign, applied in bulk).

Because a scan can misread a code and lump a different store into the group, the dialog lists every form with its read name and a tick, all on by default, and flags any whose name shares no word with the chosen store as "looks different", so an odd one (e.g. "SM Sta Maria" under 5300) can be unticked instead of mis-stamped. A code already matched to a registry store reads as linked (quiet "Change store"); an unknown code prompts in the accent colour.

## 2026-11-06 — Per file: one row per page, earlier attempts folded away

Each retry and each re-upload of a scan makes a fresh `uploads` row per page, and the failed ones aren't removed, so the Per-file view piled up the same page many times (one 98-page scan had grown to 244 rows across a day of testing). It now shows **one row per page** — the current, best attempt (a committed or read page beats one processing, which beats a set-aside, which beats a failure; newest breaks a tie) — with the older tries folded behind an "N earlier attempts" toggle. Expanding lists them with their status and a delete button, so stale attempts can be cleared with the normal delete flow. No data is removed automatically; "Delete scan" still clears the whole drop.

## 2026-11-06 — Review: the "Page N of M" reads as a pill

On the review page the "Page 21 of 98" sat as faint breadcrumb text next to the scan name and was easy to miss. It's now a small accent pill (tinted background, border, semibold tabular figures), so which page you're reviewing reads at a glance.

## 2026-11-06 — Health report SQL: one file, final schema only

- **Decision: ship the final schema, not the local iterations.** No hosted database ever had the plan tables (staging checked: `to_regclass('public.plan_actuals')` is NULL; PROD is never touched), so there is nothing to migrate and nothing to drop. `supabase/plan_report.sql` is now the only plan SQL file: the five tables, the four RPCs, RLS on with no policies, anon and authenticated revoked. RPC behaviour is unchanged.
- **Removed:** the `plan_dated_entries` drop block, the `plan_seed_actual` drop, the vestigial `plan_actuals.source` column (and `plan_set_actual` no longer writes it), and the cleanup files `plan_actuals_drop_derived.sql`, `plan_actuals_remove_workbook_prefill.sql`, `plan_actual_parts.sql`, `plan_actuals_itemise.sql`, `plan_part_targets.sql` with the tests that only exercised them. `scripts/local-supabase/up.sh` applies `plan_report.sql` only; the local stack is rebuilt from scratch. A source test (`test/plan-sql-single-file.test.ts`) keeps it one file with no plan drop and no `source` column. Data catalog: `plan_actual_parts` and `plan_part_targets` rows removed.
- Apply on staging: `supabase/plan_report.sql` only. Lesson: `knowledge/lessons/no-migrations-for-unshipped-iterations.md`.

## 2026-11-06 — Health report SQL: no removal without a trace (migration review)

A migration review of the five hand-applied plan files (run on throwaway local databases: fresh, re-applied, populated, and upgraded from older schemas) found two statements that could remove data with no record. Decision: a cleanup never deletes silently; it logs or keeps.

- **`plan_report.sql`** drops the retired `plan_dated_entries` ledger only when it is empty. If it holds rows it is kept and named in a NOTICE (export, then drop by hand).
- **`plan_actuals_drop_derived.sql`** now follows the prefill cleanup's pattern: per-month lock, each removed cash / CAC / customers / coverage row logged in `plan_actuals_log` (`clear`, actor `cleanup`, old value), a closed month kept with a NOTICE. Idempotent.
- The file is now in the documented apply order (plan_report.sql header, `scripts/local-supabase/up.sh`, the apply note below, `test/plan-sql-apply-order.test.ts`). Tests: `test/plan-sql-safety-local.integration.test.ts`.

## 2026-11-06 — Health report: the All months grid IS the Business Plan sheet (targets only, itemised rows typed in place)

The grid used to show a subset of rows in Coop's own order, three workbook values (opening stock, opening customers, the Sep'26 bridge funding) had been loaded as actuals, and overhead, COGS and content and other were one typed cell each behind a breakdown modal. The owner and a business-accountant review (2026-11-06) corrected all three. Decisions:

- **The workbook holds targets only.** Every value in the Business Plan sheet is a plan figure (target, assumption, plug or formula output), including the "opening" and "@ Aug 1" values. The private loader now loads a target for every value row of rows 4 to 125 (`r<row>` ids beside the page's existing ids) and writes no actual. The prefill RPC `plan_seed_actual` is dropped, and `supabase/plan_actuals_remove_workbook_prefill.sql` (one-off, idempotent) deletes the rows it wrote (tagged `workbook` or `owner`), logging each. A closed month keeps its row and names it in a NOTICE. Lesson: `knowledge/lessons/plan-workbook-is-targets-only.md`.
- **Mirror the sheet as is.** The grid lists rows 5 to 125 in sheet order with the sheet's labels, section headers, label-only rows and spacers. Row 4 is the month header, and scratch rows 148 to 152 are left out. The row map is `src/plan-sheet.json` (labels, units and directions only, no figure). The INPUTS — DRIVERS block (rows 5 to 46) is collapsed by default and opens with an `aria-expanded` toggle. Settings and market sizing show their one value across the months, with market sizing greyed.
- **Target line, then actual line.** Every value row shows its target line. An actual line sits under each row that can have an actual. For a typed row it is the entry cell, saved through the same `plan_set_actual` RPC (compare-and-set, close lock, change log). For a formula row it is the value computed by the sheet's own formula on the actuals (`sheetActuals`). Rows with no actual (sections, labels, spacers, settings, market sizing, the row-82 plug) show the target line only. Opening cash has no sheet cell (the sheet starts from 0), so it is typed once under row 90. The separate typed block at the top is gone.
- **Itemise like the sheet.** Overhead is typed as rows 33 to 38, COGS by channel as rows 52 to 54, and content and other as rows 69 and 70, each with its own target. Totals (row 39 overhead, row 55 COGS, row 71 ad spend) are the sum of their rows and are never typed: `plan_set_actual` rejects them. A blank row leaves the total waiting, never 0. Close month now needs the 21 itemised lines, and Fill in and Enter walk them in sheet order, opening the INPUTS block when needed. The breakdown modal, `plan_set_actual_parts`, the parts reader and the part targets are retired. `supabase/plan_actuals_itemise.sql` (one-off, idempotent) splits each old total with a complete breakdown into its rows. A total typed without a breakdown is kept but no longer read, and is named in a NOTICE so an admin types its rows.
- **Green or red only where met or missed makes accounting sense** (`judge` in `src/plan-sheet.ts`):
  - Higher is better: GMV, profit, margins, cash, customers, ROAS headroom.
  - Lower is better: overhead rows, CAC, break-even ROAS, COGS %, take %.
  - Variable costs are judged as their share of the base that drives them in the sheet's own formula (review fix, story AC6): actual cost ÷ actual base against target cost ÷ target base. Rows 52 and 66 use Marketplace GMV (row 48), 53 and 67 Website GMV (49), 54 Events GMV (50), and 59 and 60 Marketplace + Website GMV. Rows 61 and 68 are per event (row 16), so they wait until Coop has an actual event count (it has none today). The totals 55 and 71 use Total GMV. Rows 69 and 70 are fixed budgets: lower is better, in pesos. A partial or missing base waits. The first build divided every cost by Total GMV, which let a channel overspend hide behind another channel's growth.
  - Modelled rows are shown but never coloured (review fix, story AC5): CAC (96) and the customer rows (113, 114, 121 to 124) come from plan assumptions (AOV, repeat rate), so they read "Modelled" like the tiles.
  - An actual equal to its target is met, with no float noise (relative epsilon). The first build showed some equal cells red.
  - Row 77 (break-even ROAS) shows the negative value when CM2 is negative, as the sheet does, in red because no ROAS can break even. It waits only on a divide by zero.
  - Stock on hand and forward coverage are green within ±25% of the coverage target (row 45), because too much stock is not green.
  - Row 74 (overhead, stored negative) is red when more is spent.
  - Never coloured: plugs, budget inputs, financing and one-offs, settings, memo rows, the pass/fail checks (85, 91, 125, shown as OK or the sheet's failing word) and market sizing.
  - A month with no actual waits and is never red.
- **Numbers look like the sheet** (review fix). Each value row carries the sheet's Excel number format (`fmt` in `src/plan-sheet.json`, checked against the workbook by the gated test). Money is in the sheet's thousands with one decimal, forward coverage has two decimals ("0.00 mo"), percents have the sheet's decimals, and so on. Row 46 keeps the sheet's own mix: months in the first column, a percent after. Two deliberate differences from the sheet: a negative shows Coop's minus sign rather than parentheses, and a zero shows 0.0 rather than a dash, so a real 0 never looks like an empty cell. The coverage check (row 85) compares with the same tolerance, so it never says LOW beside a coverage that equals its target. Rows 47 and 80 repeat the month headings like the sheet. On a phone, a long label is clamped to two lines. The full sheet text stays in the DOM (its accessible name) and in the title.
- **Proof.** Workbook-gated tests (`PLAN_WORKBOOK`) check that the row map's labels and order equal the sheet, that the loader's targets equal every value cell, that the derived actual rows equal the workbook's formulas, and that no distinctive workbook figure appears in a tracked plan file. Ungated tests cover every direction rule, row 74, % of GMV, the band, no colour on never-judged rows, waiting-not-red, and a render of the real rows (a target line per value row, an actual line only where one can exist, inputs on rows 33 to 38, row 39 a computed sum).

Apply on staging by hand: `supabase/plan_report.sql` only (one file, the final schema; see the 2026-11-06 entry "Health report SQL: one file, final schema only"). Then run the private loader (`--apply --allow-hosted-staging` with `PLAN_LOADER_ALLOW_HOSTED=staging`). It fills `vSept26` and, when a newer target-edit version exists, adds that version's missing sheet-row targets too (the page reads the newest version). It never overwrites a value. Dry run first, which prints the counts.

## 2026-11-06 — Health report: Website GMV covers every plan month (paged CRM read)

The Website row of the Business Health Report read the Worker's unfiltered `/api/orders`, which only returns the newest 1,000 orders, so months older than that window stayed a gap. Decision: page the Worker's filtered mode instead (`from`, `limit=500`, `fields`, `cursor`, which returns `{orders, next_cursor, total_matching}`). No CRM change is needed. The read is a pure `collectOrderPages` (`src/plan-gmv.ts`): it follows `next_cursor` until null, stops at 40 pages and then reports truncated, and a failed page makes the whole read a gap, never a partial (understated) sum. An old Worker that ignores the filter (no `next_cursor` field) behaves as before: newest 1,000 and the existing cap rule with the `/api/metrics` order count. The status rules and `websiteCells` are unchanged. Not verified: a live call to the staging Worker; the Checklist's live check is still open.
## 2026-11-06 - Business Health Report: no plan figure in the public repo, a private loader instead

- **Decision (owner): the repo is public, so business and plan figures never reach the remote, not even in history.** Removed `src/plan-seed.ts`, `supabase/plan_report_seed.sql`, `supabase/plan_actuals_prefill.sql`, `test/fixtures/business-plan-audit.json` and the generator `scripts/seed-plan-targets.mjs`; the branch history was rebuilt so no commit holds them.
- **Replaced by code only:** `scripts/seed-plan-from-workbook.mjs "<workbook.xlsx>"` reads the workbook file (parser `scripts/plan-workbook.mjs`), is a dry run unless `--apply`, refuses a non-local URL unless `--allow-hosted-staging` and `PLAN_LOADER_ALLOW_HOSTED=staging`, prints counts and never a figure. It loads the version `vSept26`, the targets, the per-part targets (new table `plan_part_targets`, `supabase/plan_part_targets.sql`), the customer roll's scalar inputs (plan targets `repeat_rate` and `aov`) and the three known prefills through `plan_seed_actual` (opening stock, opening customers, Sep'26 funding tagged owner). Re-runs change nothing and never overwrite an admin edit.
- **Behaviour change:** the page no longer falls back to built-in numbers. Mock mode and an empty database show the 17 plan months with empty targets and a banner; stock on hand and active customers wait until the opening values are loaded or typed (as cash already did).
- **Tests need no figures:** unit tests use made-up numbers; the workbook equality and reader tests run only when `PLAN_WORKBOOK` points at the file (python3 with openpyxl for the audit dump). The local integration tests run on a synthetic plan (`scripts/local-supabase/seed-plan-synthetic.sql`, applied by `up.sh`).
- Data catalog updated (`plan_part_targets`, `repeat_rate`, `aov`, loader as the writer).

## 2026-11-05 - Business Health Report: click a consolidated cell to enter its breakdown

- Fixed overhead, COGS and Content and other are now buttons in the All months grid (parts icon, dotted underline, tooltip). Click or Enter opens a modal with one input per workbook sub-row (overhead 6, COGS 3, content and other 2), typed in PHP '000 like the grid, the workbook plan value in grey beside each, a live total against the line's plan, Save / Cancel, Escape, focus trap (base-ui Dialog), focus back on the cell, Enter moves to the next part, full-screen at phone width. Closed months and non-admins open it read-only (closed months offer Unlock).
- **Decision: the cell stores the SUM, the parts are an extra.** New table `plan_actual_parts` + RPC `plan_set_actual_parts` (`supabase/plan_actual_parts.sql`, idempotent, apply after `plan_report.sql`): one transaction validates the parts, upserts the parent total in `plan_actuals`, replaces the parts and logs it. Every derived number, the close gate, the cash chain and the workbook-equality test read the total unchanged. Same compare-and-set, admin-only, closed-month lock and no-negative rules as `plan_set_actual`.
- **Decision: stale parts are ignored, not deleted.** A total typed directly (or "Total only", for an unknown split) leaves old parts in place, but they only count while they still sum to the total (`consistentParts`), so the modal never shows parts that do not add up. Clearing the cell deletes its parts (FK cascade).
- **Decision: every part needs a value.** A blank part is an inline error ("Type 0 if there is none."), never a silent 0.
- Per-part plan values live in `plan_part_targets` (`supabase/plan_part_targets.sql`, loaded privately from the workbook), shown only while they add up to the line's current target. Platform fees, fulfilment, event costs and the ad lines stay single cells.
- Tests: pure compute, actions, and a local-DB integration file; data catalog updated.

## 2026-11-05 - Business Health Report: channel cards hidden by default, target + result on every month tile, close banner says what to act on

- Channel GMV cards collapsed by default again (Show/Hide channels toggle kept).
- Past-month tiles show actual, "target X" and a signed % vs target (partial and waiting show no red).
- Close banner: months with 0 lines left read "ready to close" (button to jump to the close), months that need data read "N lines left"; headline summarises both; "N days ago" is tied to the month it refers to.

## 2026-11-05 - Business Health Report: every missed close listed, closes go oldest first, past-3-months on every card

- The "close is waiting" banner lists EVERY ended-but-unclosed month with its own lines-left count, oldest first (`closeQueue`). It no longer names only the latest month.
- Decision: cash chains month to month, so months close oldest first. The header Close button starts at the oldest unclosed month; Fill in and the amber ring start at the oldest unclosed month that still has empty lines (a complete month needs closing, not filling). Closing out of order is blocked in the grid (tooltip: "Close Aug'26 first...") and in `plan_close_month` (`earlier_month_open`, one idempotent `exists` check in `supabase/plan_report.sql`; re-run the file by hand on staging, nothing else changes).
- Every key card (Total GMV, Cash, Runway, and the three channel cards) shows the last three ended months, each with its label, value and status chip (met / missed / partial / waiting, never 0 for no data) (`lastPastMonths`). The sparkline stays.
- Decision: the three channel GMV cards are open by default; "Hide channels / Show channels" still toggles them.

## 2026-11-05 - Business Health Report: known opening values prefilled from the workbook (tagged, editable)

- **Decision: actual data only.** Only what is known is prefilled, by the private loader: opening stock (workbook row 44), opening active customers (row 120), and the bridge funding in **Sep'26** (row 87), which the owner confirmed was received. Opening cash, liability settlement, freight and Aug/Oct funding stay empty (unknown); cash keeps waiting for the typed opening cash (now labelled "bank balance at Aug 1").
- **Smallest design:** no new table. `plan_actuals` gets a nullable `source` column (`workbook` | `owner`; null = typed by an admin) and two new first-month-only typed measures, `opening_inventory` and `opening_customers`, stored beside `opening_cash`. Stock on hand and the customer roll use the typed opening, else the workbook constant (so `plan-workbook-equality` is unchanged). They never gate Close month; Sep funding counts as a typed line for Sep only.
- **Idempotent seed RPC:** `plan_seed_actual` (in `supabase/plan_report.sql`, service-role only) never overwrites a value, never revives a cell an admin cleared (any log row blocks it) and skips closed months; logs action `seed`. Any admin save through `plan_set_actual` clears the tag. Called by `scripts/seed-plan-from-workbook.mjs`.
- **UI:** prefilled cells carry a small tag in the grid (`workbook`, or `owner` with tooltip "per owner, from workbook"), stay editable by admins and read-only for others; a new "Opening balances" group holds the three opening rows. An untouched opening stock/customers cell shows the workbook default grey.
- Tests: `test/plan-prefill.test.ts` (pure), `test/plan-prefill-local.integration.test.ts` (seed idempotence, no overwrite, closed month, non-admin cannot call it); `plan-report-local` now expects exactly the three prefilled rows.

## 2026-11-05 - Business Health Report: info tooltips, one contextual close button, Edit targets removed

- Explanatory text is now an info (i) tooltip (`components/analyst/info-tip.tsx`: hover, focus, tap, Escape, portalled and fixed so the grid never clips it); copy in one map, `src/plan-help.ts`. State and safety text (close banner and Fill in, blockers, errors, lock notes, status words) stays visible.
- Decision: removed the Edit targets button (header and All months) and `plan-drawer.tsx`: every target is derived and locked, so it edited nothing. Left in place: `editTargetsAction`, the `plan_edit_targets` RPC, `plan_versions`/`plan_targets`, `targetEditable`/`targetLock` and their tests (the server rules and a future plan engine still use them). The Target badge tooltip shows the current version.
- The standalone "Show all GMV details" pill is now a quiet "Show channels" text toggle with a chevron inside the Total GMV card (same `gmv-toggle` / `gmv-cards` test ids). The page uses `help-tip.tsx` (tap, Escape, aria-describedby); the older `info-tip.tsx` is untouched.
- Decision: "Monthly close" replaced by one button named for the waiting month ("Close Oct'26", `closeAction`): primary when ready, quiet with the reason in a tooltip when blocked, hidden when nothing waits or for read-only users.


## 2026-11-05 — Health Report layout and UX aligned to the approved artifact (v24)
Owner complaint: the workbook layout did not match the approved artifact. Presentation only, no calculation or data-model change. Decisions: (1) the key cards lead with the last CLOSED month (figure, target, status chip with the % gap, then the actual-against-target line), the in-progress month stays in the chart and the grid MTD column; the legend row is gone (colour is always paired with text); the info toggle is an accent text link under the close banner; cards are 3-up, 2-up under 1000px, a snap carousel under 560px. (2) The All months grid now follows the artifact's typed-line order and group names (overhead, feeds CM1/CM2/CM3, cash flow items with opening cash first; ROAS stays an optional group), wording ("Event costs", "Stock bought (inventory purchases paid)"), lowercase `target` sub-rows with the % variance inline (the peso gap is in its tooltip), a `Close` group with centred pill buttons and the blocker kept visible under them, 84px month columns, 30px rows, no wrapper border, bold label + sub-label on metric rows, sticky winbar and header under the app bar on phones (page scroll, 3-month window). `LINE_GROUPS` order changed in `src/plan-compute.ts` so Enter and "Next:" follow what is on screen (tests updated). (3) Charts highlight the last closed month, serif titles, axes in k/M. (4) Edit targets drawer: 780px sheet, 500ms ease, borderless cells that show their border on hover/focus, pill actions. (5) New `--bhr-warn` token so amber banner and blocker text clears 4.5:1. Left as is: Coop's Overhead/EBITDA-margin rows, typed ROAS and opening-cash behaviour, unlock log, "Close month" button also in the grid only (artifact has it in the grid too, plus a banner button), no Reminders note (not built), no "Example figures" pill (real data).

## 2026-11-05 — Health Report scoped down: fixed targets, typed opening cash, close gate, cost-line plans
Owner decision: the page stays a plan-vs-actual page against FIXED targets (the workbook's values as seeded). No plan engine, driver recompute, scenario toggles, break-even ROAS or market-size block. Five small fixes, each its own commit:
- **Opening cash.** The workbook has no opening-cash cell (cash row 90 starts from 0), so derived cash could never match the bank. One typed `opening_cash` value in the first plan month (same `plan_set_actual` RPC, lock, log and compare-and-set; the only value that may be negative; editor-only; first month only). Derived cash starts from it and every month waits until it is typed. 'Check against your bank' hint on the cash row and card. The equality test seeds opening cash 0 explicitly.
- **Runway.** Cash divided by the average net cash burn of the last 3 months (the fall in derived cash); 'not burning' when it did not fall; needs 3 months; information only, no target, no red or green.
- **Customers and CAC are 'modelled'** (they come from AOV and repeat-rate assumptions): 'modelled from plan assumptions' note, never red or green. **Derived targets are locked** in the Targets tab (CM, EBITDA, cash, coverage, customers, CAC, Total GMV). An input target (channel GMV, overhead, ROAS) is locked while changing it would leave derived targets silently stale, because Coop does not recalculate the plan; the reason is shown on the row, `editTargetsAction` refuses it and `plan_edit_targets` rejects derived targets (`derived_target`). Net effect today: no target is editable until a plan engine exists (decision for the owner).
- **Close gate.** A month closes only after it ended in Manila time (the last day still counts as the month) and Events, Website and Marketplace GMV are all complete (no gap, no partial). The button says what blocks it ('Marketplace data for Oct'26 is still partial.'). Enforced in the server action and in `plan_close_month` (`month_not_over`, `gmv_incomplete`), with negative tests. The 'close is waiting' banner now starts the day after month end.
- **Cost-line plan targets.** The loader also reads workbook rows 55, 59, 60, 61, 66, 67, 68, 69+70, 87, 88, 89 (overhead 39 and stock bought 41 existed); the grid shows a Plan row under each typed line with a variance: costs lower-is-better, funding, settlement, freight and stock bought never judged. The workbook equality test (PLAN_WORKBOOK) covers all 13 line targets, 17 months.
- Public repo: no plan figure is stored in it (see the 2026-11-06 entry above); the loader reads the workbook file privately.

## 2026-11-05 — Health Report: only workbook inputs are typed, everything else is derived (cash included)
- Owner: "check every value against the workbook; cash balance must be derived, it is not a manual input." `scripts/extract-workbook-audit.py` dumps every row (formula and Excel's cached value) from the workbook at test time. `test/plan-workbook-equality.test.ts` (runs when PLAN_WORKBOOK is set) re-evaluates all workbook formulas from the input cells (the workbook is internally consistent) and asserts Coop's CM1 to EBITDA and margins, cash, stock on hand, coverage, active customers and CAC equal the workbook in every month to 1e-6 relative. Map with a "verified by test" column: `knowledge/architecture/business-health-report-workbook-map.md`.
- **Cash is derived**, never typed: last cash + EBITDA + COGS − stock bought + funding − settlement − freight (rows 86 and 90). The workbook has no opening-cash cell (C90 is `=C87+C86-C88-C89`), so the plan starts from 0: a constant (`WORKBOOK_START.cash`), not an input. A month waits (never a guess) until every input behind it, this month and every earlier month, is typed; a partial GMV gives a partial, grey cash. The typed `cash` line, its RPC id, validation, close gating, the "Cash per workbook formula" reconciliation row and its tests are removed.
- **Also derived now:** inventory coverage (stock on hand ÷ next month's planned COGS, rows 83/84), active customers (the row 121-124 roll) and CAC (row 96). Typed `cac`, `customers`, `coverage` removed. ROAS stays typed (row 9 is an input). The customer roll's constants (opening stock and customers, repeat rate, AOV) are read from the workbook by the private loader and pinned to its cells by the PLAN_WORKBOOK test.
- **Decision, close gate:** Close month needs the 13 typed INPUT lines (the 9 cost lines plus bridge funding, liability settlement, freight and stock bought), because cash cannot derive without the four. Banner, chips and Close text now read "N of 13". Runway kept (derivable from cash and EBITDA), flagged: it is not a workbook row.
- **SQL:** re-apply `supabase/plan_report.sql` (the RPC refuses the derived ids and `plan_close_month` counts 13), then run `supabase/plan_actuals_drop_derived.sql` (idempotent delete of the old typed cash/cac/customers/coverage rows; nothing had shipped). Data catalog updated and rebuilt.

## 2026-11-05 — Health Report: fill-in follows the artifact, laptop density, dev admin
- **Fill-in port.** The close banner names the next empty line ("Oct'26 close is waiting. Next: <line> · N of 10 left · X days since month end") and the green button reads "Fill in <line>". It scrolls to that cell (moves the phone window), rings and pulses it with a "Type <line> for <Month>" tag, and focuses it; ring and tag clear on blur. Missing required cells of the closing month get an amber outline. Enter saves and jumps to the next EMPTY required cell of that month (wrapping). Pure helpers `nextEmptyLine` and `daysSinceMonthEnd` in `src/plan-compute.ts` (tested). The four optional measures never count toward the ten. Motion respects reduced-motion.
- **Read-only viewers** see the banner plus "Ask a Coop Admin to fill in the Oct'26 lines." so the page never looks like a missing button.
- **Laptop density (sm and up only).** Smaller headline numbers (19px), tighter rows and card padding, a shorter sparkline (about 65px), and the legend, view-only line and info toggle on one line. Card row at 1280 and 1440: 355 px to 274 px; the cards now start at 178 px instead of 248 px, and "Show all GMV details" ends at 498 px instead of 653 px.
- **Local dev.** `scripts/local-supabase/seed-dev-admin.sql` (idempotent, run by `up.sh`) makes `dev@localhost` a Coop Admin and a Zoomy company admin, so the dev bypass can always edit. The edit gate reads `company_users`, not the session.


## 2026-11-05 — Business Health Report: aligned to the workbook (dated entries out, cash-flow rows in)
- Owner: "focus on the things that are in the workbook only, since it has formulas that are connected." Read every row's formula (`knowledge/architecture/business-health-report-workbook-map.md`) and removed what the workbook does not have.
- **Removed:** the Dated entries tab and its actions, `getDatedEntries`, `entryTotals`, and the table `plan_dated_entries` (idempotent `drop table if exists` in `supabase/plan_report.sql`; no real data). The drawer is now **Edit targets** only.
- **Added:** four optional typed lines under cash in the grid, in thousands of pesos like the workbook: **Bridge funding in** (row 87), **Liability settlement** (88), **Large shipping / freight** (89) and **Inventory purchases paid** (the stock bought, rows 41 / 82). Same `plan_set_actual` RPC (allowed ids widened, never negative, compare-and-set, lock, log).
- **Decision, Close month:** still needs only the ten lines. Typed cash is what a close needs; the new rows only feed the check below, so requiring them would block a close for no reason. A close locks them.
- **Decision, inventory purchases is typed:** workbook row 41 is typed in 8 months and a plug formula in 9, and row 86 deducts it from cash, so the cash formula cannot close without the stock actually bought.
- **Added:** read-only row **Cash per workbook formula** = last typed cash + EBITDA + COGS − stock bought + funding − settlement − freight (workbook rows 86 and 90; the first month has no opening cash), with the gap to typed cash. It never overrides typed cash and is never coloured; empty when any input is missing or EBITDA is partial. Unit-tested against the workbook's cached Aug and Sep 2026 cash.
- Flagged, not changed: the Runway card and editing targets of formula rows are not workbook rows.
- Re-apply `supabase/plan_report.sql` by hand per environment (drops the ledger table, widens the RPC). Data catalog updated and rebuilt.

## 2026-11-05 — Business Health Report: ROAS, CAC, active customers and inventory coverage can be typed
- The four plan rows with no data source in Coop now have a manual actual, in a new `Actuals · customers and efficiency` grid group, saved through the same `plan_set_actual` RPC (compare-and-set, log, closed-month lock, Coop Admin / Zoomy admin only). Stored exactly in their own unit (ROAS multiple, CAC pesos, customers count, coverage months); the ten original lines stay thousands in the grid. Negatives and non-numbers are rejected in the action and the RPC.
- **Decision:** Close month still needs only the original ten; the four are optional but a close locks them and an unlock logs them. ROAS and customers are higher-is-better, CAC lower-is-better; coverage is informational (its workbook row is one 1.8-month constant, more is not better), so never red or green. The "no source yet" tag is replaced by "type it in the open cell" until a value exists.
- Apply the updated `supabase/plan_report.sql` by hand per environment (create or replace, idempotent). `npm run test:plan-local` now loads `scripts/local-supabase/.local-env` itself (it silently skipped 41 integration tests before).

## 2026-11-05 — Business Health Report: the All months grid now follows the approved prototype
- The owner liked the six cards but the workbook grid did not match `knowledge/design/mockups/business-health-report-prototype.html`. Rebuilt it: corner `₱'000 / MONTH`, `MTD` / `PLAN` under the month headers, then the **ten typed lines first**, one row each, grouped `Actuals · cash and overhead / feeds CM1 / feeds CM2 / feeds CM3` (grey and locked for closed months, amber where a past month is still missing, blank for future months), then **Key metrics** and the other metric groups as a bold plan row plus one indented small-caps `ACTUAL` row (green or red against plan, italic while the month is in progress). Lock note `Aug, Sep closed and locked.` with `Unlock to edit` (a month picker in the unlock panel when several are closed). Enter saves and moves down to the next line of the same month. The 390px 3-month window, sticky header and first column are kept, and the table now fits the phone with no inner scroll.
- Page header gets **Monthly close** and **Edit targets** (admins only; the old Targets and entries button is gone, the Dated entries tab is still in the drawer). Monthly close and the green **Fill in now** open the grid and put the cursor in the open month's first empty cell.
- Two charts above the grid: **Cash: plan vs actual** (dashed plan, solid actual, a point only for a month with typed cash) and **Stock purchases needed to hold 1.8 months of cover** (bars from the workbook's inventory purchases row 41; the 1.8 is read from the plan's coverage row, not typed). Neither invents a number.
- **Decision, new plan row `inv_purchases`:** added to `scripts/plan-workbook.mjs` and the loader. It is a plan target that feeds a chart only, so it is not in METRICS (no grid row) but `assemblePlan` keeps it. Plan versions saved later copy the row forward.
- Kept as is: compare-and-set saves, read-only mode (no inputs, no buttons), waiting is empty (screen readers get "waiting") never 0, closed-month GMV snapshot, version-aware targets. Pure helpers in `src/plan-compute.ts` (`LINE_GROUPS`, `GRID_LINE_LABEL`, `GRID_METRIC_GROUPS`, `stockOrderSeries`), tests in `test/plan-grid.test.ts`.

## 2026-11-05 — Business Health Report, slice BHR-05: targets as plan versions, and the dated-entries drawer
- A **Targets and entries** button (Coop Admin and Zoomy company admin only) opens a drawer with two tabs, like the approved prototype. **Targets**: type over the current or a future month, give a reason, **Save as new plan version**. One RPC, `plan_edit_targets`, copies the newest version's targets into a new `plan_versions` row (who, when, reason), applies the changes and re-sums Total GMV from its three channels. Old versions and their targets are never touched, so the history list in the drawer is real.
- **Decision, closed months:** a closed month is judged against the plan version it closed under (`plan_month_closes.plan_version`). The page now reads that version's targets for closed months (`getClosedTargets` + pure `overlayClosedTargets`) instead of the newest. Editing a closed month's target, a month before the current one, Total GMV (calculated), an unknown cell, or anything without a reason is rejected by the RPC and again by the server action. A save must name the version the editor saw (`p_expected_version`), so two editors cannot overwrite each other (`stale_version`); a global advisory lock serialises them.
- **Decision, why a new version per save and not per cell:** a closed month needs one stable thing to point at; a snapshot per save is that, and it keeps the 17 months by 18 metrics read to one query. Cached plan read is expired with `updateTag` after a save so the next load shows the new version.
- **Dated entries** tab: funding, one-time payments and stock paid, each with a date, note and amount (thousands of pesos), add and remove, a total per month and kind. New table `plan_dated_entries` (RLS on, no policies, anon and authenticated revoked). It is a ledger only: it never changes typed month-end cash. Entries are allowed in closed months on purpose (nothing judged reads them).
- Drawer is portalled to `<body>` (the shell header would otherwise paint over it), full screen at 390px, the target grid scrolls inside its own box. Read-only users see no button and no inputs.
- Data catalog (tables, pages) updated and rebuilt. Apply `supabase/plan_report.sql` to each hosted project by hand (idempotent), then check Staging.

## 2026-11-05 — Business Health Report, slice BHR-04: close month, lock, unlock with a reason, change log
- A **Close month** button per month in the grid (from the month's last day, and only when all ten lines hold a value; a typed 0 counts). One RPC, `plan_close_month`, writes `plan_month_closes` (closed_by, closed_at, the plan version current at that moment) with a **snapshot of that month's GMV actuals** (events, website, marketplace, total; taken on the server at close) and the month's lines lock (`plan_set_actual` rejects a closed month). A closed month reads its GMV from the snapshot, never live (`applySnapshots`), so a late void, refund or digest rerun cannot change its colour.
- **Unlock needs a reason** (`plan_unlock_month`): the reason and the unlock are logged in `plan_actuals_log` in the same transaction, so a failed log write leaves the month closed. Closing again takes a fresh snapshot and the then-current plan version. A banner "[Month] close is waiting" with Fill in now shows from the last day of a month until it is closed.
- Decision: edits to a closed month are not allowed with a reason; the path is unlock (reason, logged) then edit then close again. Close, unlock and edit take one per-month advisory lock, so two admins cannot produce a log row with a stale old value. The FK from closes to plan versions stays ON DELETE RESTRICT (tested through the RPC).
- Re-apply `supabase/plan_report.sql` on Staging by hand. Tests: `test/plan-close-rpc-local.integration.test.ts`, additions in `test/plan-lines.test.ts` and `test/plan-actions.test.ts`.

## 2026-11-05 — Business Health Report, slice BHR-03: typed monthly lines and the CM ladder
- The workbook grid on `/health-report` now has editable cells for the ten monthly lines (cash, fixed overhead, COGS, platform fees, fulfilment, event costs, marketplace ad spend, website ad spend, event marketing, content/socials/other), in thousands of pesos like the workbook; past and current months only. Empty = not entered ("waiting"), a typed 0 = a real 0. CM1, CM2, CM3 and EBITDA (and their % of GMV) calculate from Total GMV plus the lines (`marginCells`, one shared `cmLadder`, workbook rows 56/62/72/75); a missing line leaves that level and the ones below empty, never a guess; a partial Total GMV gives partial (grey) margins.
- Decision: saves go through ONE SECURITY DEFINER RPC, `plan_set_actual` (service role only). It compares the value the person last saw (`p_expected`, null = was empty) under a per-month advisory lock, so a stale write is rejected and a log row can never carry a stale old value; it writes the `plan_actuals_log` row in the same transaction. Costs cannot be negative, cash can.
- Decision: who may edit is one pure `canEditPlan(memberships)` in `src/company.ts` = Coop Admin or Zoomy company admin (NOT store_manager, which `canEditData` admits), next to `isActiveCoopAdmin`, which `requireCoopAdmin` now reuses. The action (`savePlanLineAction`, `src/plan-actions.ts`) re-reads memberships from the database through `src/plan-auth.ts`, never the session token; read-only users see the numbers with no inputs.
- Apply `supabase/plan_report.sql` again on Staging by hand (it now also creates the function). Tests: `test/plan-lines.test.ts`, `test/plan-actions.test.ts` (store manager, viewer, signed out, suspended write nothing), `test/plan-actuals-rpc-local.integration.test.ts`.

## 2026-11-05 — Business Health Report, slice BHR-02: real GMV actuals
- `/health-report` now shows real GMV actuals by Manila month (UTC+8; 31 Aug 23:59 is August, 1 Sep 00:00 is September), computed at read time by `src/plan-gmv.ts` and read through `getGmvActuals` in `src/plan-data.ts`. Events = non-voided `pos_orders` with a stored or `effectiveEventId` event (non-event orders, free tastes and prizes add nothing). Website = CRM orders whose `financialStatus` is paid or partially_refunded (explicit status table `WEBSITE_STATUS_RULES`; refunded, voided, pending, authorized, partially_paid and unknown are out). Marketplace = Shopee + Lazada per PH day through the same `rollupChannels` + `marketplace_daily_sales` merge the Sales page uses. Total = sum only when no channel is a gap or partial, else partial and grey.
- Decision: a month with no data is a gap (empty cell, "waiting"), never PHP 0 and never red. PHP 0 is a real zero only after the source's first record. A partial month shows its value in grey and is never judged. Mock mode shows no actuals at all.
- Decision: the CRM Worker returns only its newest 1000 orders and ignores `limit`/`offset`, so `getCrmOrdersForPlan` (new; failure returns null, not `[]`) flags truncation (1000 rows, or `/api/metrics` `orders` above the rows returned) and months up to the oldest returned order become gaps.
- Restored the prototype's sparklines (actual solid, plan dashed, status dots) and the red-month "Why?" drilldown (Total by channel, a channel by itself).
- Tests: `plan-gmv` (boundary, status table, gap, truncation, Total rules) and `plan-gmv-local.integration` (real local `pos_*` tables); browser check at 1280 and 390 against the local stack (`scripts/local-supabase/plan-gmv-fixture.sql`). Catalog (pages, apis) updated.

## 2026-11-05 — Business Health Report, slice BHR-01: read-only plan page (`/health-report`)
- New page beside Business Health: the Cedar Tree workbook plan (version `vSept26`, Aug 2026 to Dec 2027, loaded privately) month by month. Six key cards (Total, Events, Website, Marketplace GMV, Cash, Rough runway) show the last two calendar months and the month to date; "View all months" opens a workbook-style grid (mobile: a 3-month window with prev/next and swipe). Every actual is grey "waiting" (no actual source is connected yet, nothing is invented); ROAS, CAC, active customers and inventory coverage carry "no source yet".
- Decision: access is its own guard, `requireHealthReportAccess` (Zoomy data viewer or Coop Admin). `requireZoomyData` bounces the data-blind Coop Admin and stays as is for every other Zoomy page; the read seam uses the service role directly and does not depend on `getDataContext`. A Goldline view is redirected home.
- Decision: plan targets live in `plan_versions` / `plan_targets` (append-only versions, RLS on, no policies; `supabase/plan_report.sql`, listed in `scripts/local-supabase/up.sh`), plus empty `plan_actuals`, `plan_month_closes`, `plan_actuals_log` for BHR-03/04. The targets are loaded from the workbook file by the private loader `scripts/seed-plan-from-workbook.mjs`; mock mode (and an unapplied or empty database) renders the page with empty targets and a banner. Money in pesos, overhead stored positive, coverage is the workbook's single constant.
- Fix: the sidebar highlighted Business Health on `/health-report` (plain `startsWith`). `leafActive` moved to `src/nav-active.ts` and matches on path boundaries; the period-bar rule and Ask Coop `APP_PATHS` know the new route; the item is in the desktop rail, the mobile More sheet and the Coop Admin nav.
- Tests: `plan-compute`, `plan-seed` (loader pure parts, plus the workbook reader cell for cell when PLAN_WORKBOOK is set), `nav-active`, `healthReportAccess`, and local-Supabase integration tests (anon blocked by RLS, FK restrict) run against a synthetic plan (`scripts/local-supabase/seed-plan-synthetic.sql`). The catalog json was regenerated, which also caught up pre-existing drift (38 to 43 pages), so `chat-catalog*` expectations and the Explore prompt snapshot were updated.

## 2026-11-06 — Retry: show "Retrying…" in place instead of the row vanishing

Hitting the retry icon on a failed page used to make the row pop out of the "Couldn't read" filter the instant it was clicked (it was no longer a failure, so the filter dropped it), with no sign anything happened. Now a just-retried page stays in view while it re-reads: the row shows a spinner and "Retrying… reading the page" with a soft tint and the live progress bar, so the click lands as clear feedback. It leaves only once it's genuinely read, and if it fails again it stays put as a failure. Spinner respects reduced motion.

## 2026-11-06 — Reader: more time for dense pages; clearer scan filter pills

Two things from the first clean run (read_logs made the first one obvious):

- **Dense pages were timing out.** The read_logs timings showed the accessories page (page 4) taking ~85s to read, right at the old 85s cap, so pages 23 and 33 (both page-4 forms with real data) failed with "couldn't read". Raised the read budget to 150s and the route's maxDuration to 300s, so a dense page has room to finish instead of tripping the wall. Classify stays 20s; 20 + 150 is well under 300.
- **The scan filter pills are easier to spot.** The per-scan filter row now leads with a "SHOW" label, the chips are a touch larger, the failures chip ("Couldn't read") is tinted red so it doesn't blend in with the calm set-aside buckets, and a separator line plus padding sits between the chips and the first page row.

## 2026-11-06 — Upload: an inline staging tray instead of a confirm modal

The earlier confirm step was a modal that popped the instant a file was picked, which read like a one-shot "upload this one file". Replaced with an inline staging tray: picking or dropping files now lists them on screen (name, size, remove), the dropzone stays open above to add more, and a persistent "Upload N files" button at the bottom right confirms. Nothing reads until Upload is pressed; Clear discards. Files de-dupe by name+size, so dropping the same one twice doesn't double it.

## 2026-11-06 — Reader: fallback Anthropic key when the primary fails

The primary Goldline key can be temporary (expires) or hit its credit limit mid-batch. A single call now tries the primary key first and, only on a KEY-level error (expired, revoked, out of credits, or a workspace-scope problem), retries the same call on `GOLDLINE_ANTHROPIC_API_KEY_FALLBACK` (with its own optional `GOLDLINE_ANTHROPIC_WORKSPACE_ID_FALLBACK`). Transient errors (429/529/timeout) and content errors (our own page_mismatch) stay on the same key, so a real reading problem isn't masked and the fallback's budget isn't burned. `extractionConfigured` is true if either key is set. Unit-tested; the fallback is off unless its env var is set.

## 2026-11-06 — Reader: support an org-scoped Anthropic key (workspace-id header)

An Anthropic API key created at the org level (not inside a workspace) must name the workspace to run and bill in, via an `anthropic-workspace-id` header, or every request 400s. The Goldline reader now sends that header when `GOLDLINE_ANTHROPIC_WORKSPACE_ID` is set, and omits it cleanly for a workspace-scoped key (no behaviour change there). Verified live against the key: with the workspace header, `/v1/models` and a `claude-sonnet-5-5` message both return 200. Set both `GOLDLINE_ANTHROPIC_API_KEY` and `GOLDLINE_ANTHROPIC_WORKSPACE_ID` in Vercel for an org-scoped key.

## 2026-11-06 — Upload progress: a living bar so a long scan doesn't feel stuck

Reading a big scan can sit for minutes on one page, and a flat fill bar made that look frozen. The upload progress bars now have a subtle glossy gradient fill and a sheen that keeps gliding across the filled portion, so an in-flight read reads as "still working" (a labor illusion) instead of stalled. The fill width is still the real progress; the sheen is transform-only and purposeful (a minutes-long, occasional wait, not a decorative pulse), matching the house "Ask coop" shine. The main bar is a touch taller for presence. Collapses to a static fill under reduced motion via the app-wide rule. Built with the motion skill (Jakub polish, Emil restraint, a touch of Jhey for the requested fun).

## 2026-11-06 — Observability: a read_logs table for the scan-read pipeline

To debug and harden the reader, every page the uploader reads (and every store-assign attempt) now writes one durable row to a new Nichido `read_logs` table: the identity (company, scan source, upload, filename, page, size), the classifier/extract summary (page kind, form version, orientation, snapped vs raw store, row count, doc confidence, flagged, off-manifest), **timings** (how long classify and the read each took, so the slow dense pages are visible), and the **final outcome** including the real error and the stage it died in. The full extraction rows stay in `extractions`; `read_logs` keeps a lean summary plus a `detail` jsonb with the raw classifier output.

Now a failed or mis-read page is a SQL query away instead of a re-upload: "which form version fails most", "read-time p95 by page", "every failure in the last hour and why". Written best-effort by the server (service role) so it never blocks an upload; RLS-fenced like every other table; a `private.purge_read_logs(days)` function (auto-scheduled nightly when pg_cron is present) caps growth at 90 days. Applied to Nichido Staging (`o1_read_logs.sql`); promote to prod with the other reviewed SQL.

## 2026-11-06 — Uploads: confirm before processing, Confirm-store hover, surface the assign error

- **Confirm before a scan starts reading.** Choosing or dropping a file used to begin processing immediately. It now holds the files and asks first, in a small modal that lists what was picked (and notes a multi-page PDF is split into pages), so a 98-page scan only starts on a deliberate "Upload".
- **"Confirm store" looks clickable.** The needs-a-store button now lifts with a shadow on hover, presses on click, and nudges its pin icon, with a focus ring and reduced-motion fallback, so it reads as the action it is.
- **Surface the real reason a store assignment fails.** "Couldn't assign the store" was a dead end. It now appends the actual error detail (the pages are still saved), so a Staging failure is diagnosable instead of silent. (We couldn't reproduce the reported failure from the logs; this makes the next attempt tell us what's wrong.)

## 2026-11-06 — Classifier: read duplex blank back-sides as "Blank page"

These forms are scanned duplex (auto-flip), so roughly half of every scan is a blank back side. A faint blank sometimes classified as "unknown" and read as "Not an inventory page" rather than a clean "Blank page". The classifier prompt now tells the reader that blanks are common and expected, that faint scanner noise / a smudge / a crease / light bleed-through still counts as blank, and to prefer "blank" over "unknown" on a near-empty page (and never use "unknown" for an empty page). Both outcomes were already set aside calmly; this just gives the right label. Needs a Staging re-run to confirm against real scans.

## 2026-11-06 — Scan upload: stop pages failing with a blank "(200)"

QA saw legit inventory pages fail with "Upload failed (200)" on a 98-page scan. Root cause: reading a page takes 60 to 85 seconds and the server went silent the whole time, so a proxy's idle-read timeout cut the streaming connection before the final result line. The browser got a bare 200 with no answer and showed the raw code, and nothing retried it. The densest pages (page 4, the accessories list) are the slowest, so they got cut most.

Three fixes:

- **Heartbeat the long reads.** The server now re-emits its progress every 12 seconds while the two slow AI calls (classify, read) run, so the connection never goes idle long enough to be cut and the real result (success or a clean failure) actually comes back.
- **Auto-retry transient failures.** A page that fails from a cut stream, a timeout, or an overload is retried automatically up to twice with backoff before it's ever shown as failed. Pages set aside (sales / blank / not an inventory page) and other permanent outcomes don't retry.
- **No raw status codes.** The remaining "Upload failed (200)" wording (a transport fallback the earlier change missed) is now "We couldn't finish reading this page. Please try again."

Not in this change: the separate page-number gate (a legit form whose printed "PAGE # N" footer is unreadable is still rejected as "not an inventory page") — a follow-up. Needs a Staging re-run of the 98-page scan to confirm against real data.

## 2026-11-05 — Goldline pages: sales totals kept per period, forecast reads cached

Goldline pages (Restock, Stores, Overview, SKU linking/activity) spent seconds in the database on each load. Measured on Nichido Staging, neither Supabase in general nor the network was the problem (~45 ms a round trip, small tables in 50 to 300 ms). The time went to five sales functions that added up all 472k sales rows on every call: `sales_rollup` 2.9 s, `forecast_history` 5 s, `forecast_months` 2.2 s, `store_scope` 1.7 s, `sku_months` 2.6 s. The forecast ones weren't cached at all. Decrypting is not the main cost (all rows decrypt in ~0.7 s). The rest is aggregation spilling to disk on a small instance: Staging is Supabase's smallest compute size (256 MB shared buffers) and Prod is one size up. Rewriting the functions was tried and bought nothing, so the fix reads fewer rows instead.

- **`s5_sales_period_totals.sql`** (Nichido): three small tables hold the sales already added up (per SKU per period ~3.5k, per store per period ~3.7k, per store per SKU ~65k), with figures still encrypted in the s1/s3 format. Statement triggers on `sales` add each change, so `upsert_sales`, the delete of a sales file, scripts and the SQL editor all keep them current. `sales_rollup`, `store_scope`, `forecast_months`, `sku_months` and `sales_by_sku` read them, with the same signatures and output (checked equal against the old functions, including split non-month periods): 2.9 s → 52 ms, 1.7 s → 6 ms, 2.2 s → 20 ms, 2.6 s → 26 ms. `private.sales_totals_drift(company)` checks the totals against a fresh pass (all zeros = in step), and `private.rebuild_sales_totals(company)` repairs them.
- **Forecast reads cached:** `forecast_months` / `forecast_history` / `forecast_item_history` now go through `cachedSalesView` (keyed to the committed sales files, expired by sales writes and SKU linking). `forecast_history` is ~2.7 MB, over the data cache's 2 MB an entry, so it's stored gzipped (~270 KB). `forecast_history` stays on the raw rows (it needs store × item × month), so the Restock forecast tab's first load after an upload is still ~4 s.

Staging, dev server, app time cold → warm: Stores 1.3 s → 0.15 s, Overview 1.1 s → 0.14 s, SKU linking 0.8 s → 0.3 s, Restock forecast tab 4.2 s → 0.9 s (was 6+ s every load), Restock item 0.8 s → 0.3 s.

Applied to Nichido Staging only. Prod: apply `s5` (it backfills), run the drift check, then deploy. After that, the `sales_rollup` workarounds in `src/goldline-ref-data.ts` (in-flight sharing, in-memory copy) and the 30 s `service_role` timeout from `f2g` can go.

## 2026-11-05 — Scan upload: friendly pills, no error codes, and a page filter

Making the per-page list of a big scan readable for non-technical users:

- **Calm pills for the pages that aren't read.** A sales report, a blank back-side, or a page that isn't an inventory form are normal parts of a mixed scan, not failures. Each now shows a muted pill ("Sales report", "Blank page", "Not an inventory page") with "set aside, not counted", instead of a red error line. Blank pages are detected and set aside like the sales report, rather than lumped in with "doesn't look like a form".
- **No raw error codes.** "Upload failed (200). Please try again." becomes "Couldn't read" + "We couldn't read this page. Please try again." No HTTP status in front of the user.
- **A filter on the expanded scan.** The per-page list gained filter chips (All, Read, Couldn't read, Sales report, Blank page, Not an inventory page) with counts, defaulting to All, so a 98-page scan is easy to sort. Chips show only the buckets that are present, and only when there's more than one.
- **Honest counts.** The "N read · … failed" header (and the corner indicator) now separates "set aside" from genuine "failed", so benign pages no longer inflate the failure count.

## 2026-11-05 — Uploads: paginate the "confirm store" read

`setUploadsStore` (the guided "which store?" step) read the `uploads` table with a plain `.select()`, which PostgREST silently caps at 1000 rows. It was bounded in practice (the id list was small), but it tripped the pagination guard and left the read one refactor away from quiet truncation. It now uses the shared `fetchAllRows` paginator with a stable order, matching the other `uploads` reads in this module. No behaviour change; the pagination-guard test is green again.

## 2026-11-05 — OCR (NICH-36): read the page, not the catalog

Carlos's Nov 5 QA found the reader both dropping real rows and inventing rows that aren't on the scan. Root cause: the extraction prompt told the model to "emit one object for every item code in the provided manifest", so the manifest (a per-page catalog) became the list of rows. When a store's page printed an item the manifest didn't list, it had no slot and was dropped (MUSE, NGFEP, Sugar Rush, Georgia, Individual Flare — all confirmed missing from the manifest). When the manifest listed items the page didn't print, the model emitted them anyway, in catalog order, which also re-sorted items under the wrong group (the Watsons "9 invented rows" and Raisin Wine landing under True Color Eye Shadow).

Fix: **the page is the source of truth, the manifest is a dictionary.** The reader now transcribes only the rows actually printed on the page, in the page's printed order (no sorting by code), and uses the manifest only to recognise and correct a printed code. A printed item not in the manifest is still emitted, flagged `off_manifest` and low-confidence, so it is reviewed rather than lost. Out-of-stock and blank-count rows are kept, not dropped. As an immediate stopgap the five SKUs the QA found missing were added to the manifest.

Not in this change: the separate "many pages failed" ingestion issue (likely rate-limit/timeout on a 98-page scan), and surfacing the `off_manifest` flag as a review badge. Needs a Staging re-run of the QA scans to confirm against real data.

## 2026-11-05 — Scan upload: page through the per-page rows

Expanding a multi-page scan in the uploader unrolled every page at once (98 rows for a 98-page scan). The expanded per-page list now pages twelve rows at a time, with a "Showing 1 to 12 of 98" line, so a big scan stays navigable instead of a long scroll.

## 2026-11-05 — Scan header: colour-code read vs failed

The "32 of 98 read · 66 failed" line under a scan's heading was one flat grey string. The two halves now carry meaning at a glance: what came through reads in green, what failed reads in red. Neutral when nothing read yet, so "0 of 98 read" doesn't look like success.

## 2026-11-05 — After a big scan: group the split forms by store and page through them

A 98-page scan splits into dozens of forms, and the post-upload "N forms in this scan" list showed them as one long flat wall, the same store's periods repeating as near-identical rows ("SM CITY-SAN PABLO 1" five times over). Now that list **groups by store** (the name once, its periods under it), **reconciles the BA spelling** so one person reads the same on every row (no more "LEONISA RAMOS" next to "Leonisa Ramo"), and **pages six stores at a time**. Forms with no store read on page 1 sit first, so the ones that need a store picked are the first thing you see. Fewer things to choose between at a glance (Hick's Law), and a long scan is navigable store by store.

## 2026-11-05 — Forms: group a store's periods, canonical BA on every card, real Back, delete from a tile

Four follow-ups on the review flow:

- **Same-store forms group under one store.** A store scanned every period showed up as a row of look-alike tiles ("Watsons SM San Pablo" three times) that read like duplicates. The forms board now groups cards by store (same store code = same store; different codes stay apart as the different branches they are): a store heading shows the name once and how many forms sit under it, with each period still its own card. Forms that have no readable store yet stay pinned on top as individual cards (they're the urgent ones), and single-form stores collect under "One-off stores".
- **Canonical BA on every card, not just Per-BA.** The Per-BA reconciliation now also rewrites the BA label on the store cards, so the same person reads identically everywhere ("Rhea Mae Bermil" on every card, never "RHEA MAE BERMIL" on one and "Rhea Mae P. Bermil" on the next). `withCanonicalBa`, pure and unit-tested.
- **Back goes back.** The "‹ Uploads" breadcrumbs stepped to the Uploads landing and threw away where you were (a Per-BA view, a filter). They now step back through history to the actual previous page, falling back to a fixed destination only on a fresh deep link.
- **Delete a scan from its tile.** The grouped Uploads tiles gained a trash button, like the file list has. It opens the same confirmation (what goes: pages, stores, BAs, committed counts) and the same "removing" progress pass, then stays on Uploads with a toast instead of redirecting.

## 2026-11-05 — Per BA: reconcile the same person written many ways into one

A scan reads one beauty advisor's name several ways, "Rhea Mae Bernil", "Rhea Mae P. Bermil", "RHEA MAE BERMIL", which scattered one person's forms across three tiles that each had to be reviewed. The Per-BA view now **reconciles near-identical names into a single BA** (case, punctuation, middle initials and a leading "Ma."/"Mrs." ignored; a one-character slip like Bernil/Bermil still matches). When a matching name already exists in the BA registry, that spelling wins as the source of truth; otherwise the fullest written form stands in. Opening a reconciled BA still gathers all their forms (the store-view filter reconciles the same way). Pure and unit-tested; genuinely different people stay apart.

## 2026-11-05 — Uploads: delete a whole scan drop, with a confirmation that shows what goes

A scan drop (one PDF, often 100+ pages) could only be cleared file by file. A **Delete scan** button on the scan page now removes the whole drop and everything it produced (the pages, their readings, and any committed counts) in one go. It confirms first, in a modal that spells out exactly what will go: how many pages, across how many stores, which BAs, and a warning when committed pages (and their Inventory counts) are among them. On confirm it shows a short, honest "removing the pages" progress pass before returning to Uploads, so a 109-page drop vanishing doesn't read as a glitch. Editors only; irreversible by design, which is why it asks first.

## 2026-11-05 — Forms cards: drop the top stripe, modernize

The coloured 3px stripe across the top of every store/BA card read as a template costume (and the craft floor flags a coloured top border as a default to avoid). Removed it; status now lives entirely in a refined **dot pill** (a tinted dot + label), which already carried the state. Also: the store name is a touch larger, the BA line gets a person glyph, BA cards get an **initials avatar** (a contact-card feel), cards lift slightly on hover, and the "Confirm store" button is a **tinted outline** instead of a solid-red fill, so a scan with 30 "needs a store" forms no longer reads as a wall of red. Same information, calmer and more inviting.

## 2026-11-05 — Scan pointer, phase 6b: exact row boxes from the reader

Makes the "show in scan" highlight pixel-accurate instead of a template estimate. The extraction now asks the reader for each row's `box` ({y_top, y_bottom} as page fractions on THIS scan's actual layout), additively, and the prompt is explicit that the box "must not change any count" (it carries into the extraction JSONB with no schema migration, since rows are JSON). When a row has a box, "show in scan" draws that exact band (no "approximate" tag); rows without one, every scan read before this, fall back to the computed template band as before. Cosmetic only: the counts are untouched.

## 2026-11-05 — Scan pointer, phase 6a: a canvas viewer whose highlight tracks zoom

The "show in scan" highlight used to be an HTML band laid over an `<iframe>` PDF, so when you zoomed the enlarged view the browser's PDF viewer zoomed independently and the band drifted off the row. The enlarged view now renders the page to a **canvas** with `pdfjs-dist` and draws the band in the **page's own coordinate space**, so it stays locked on while you zoom (there's a zoom control) and pan. It falls back to the browser PDF viewer if the page can't render (a 10s timeout guards against ever spinning forever), so the worst case is exactly today's behaviour. The band is still the computed approximation; phase 6b (exact per-item boxes captured at OCR time) makes it pixel-accurate.

Note: `pdfjs-dist`'s worker is vendored at `public/pdf.worker.min.mjs`; re-copy it from `node_modules/pdfjs-dist/build/` when bumping pdfjs.



## 2026-11-05 — Review: confidence framing + a breadcrumb that remembers the scan

Two changes to the store-form review, from the critique (a nervous reviewer read "50 pages · 46 flagged rows" as "I broke it") and the user's own notes:

- **Lead with confidence, not accusation.** The header now reads "Read 142 of 146 rows confidently · 4 to glance at" instead of a bare flagged-row count. Same data, opposite feeling: what the machine got right is the headline; the few to check are the aside.
- **A breadcrumb that shows where you are and takes you back there.** Above the title: the scan drop this form came from (a link), then the page you opened ("Page 10 of 98"). Back now returns to that scan's drill-in, not the default Uploads screen, so you keep your place (the user's lost-place complaint).

The page-coverage grid is unchanged; with forms now split per store it reads as one chip per page, the confusing stacks of copies were a symptom of unsplit multi-store piles, which the earlier split fix resolves.

## 2026-11-05 — Uploads: one "All forms" view, and a calmer landing

Continues the design-led rework. The standalone Scan triage page is gone; the company-wide "forms to review" view it held now lives at `/uploads/forms` as **All forms** (breadcrumb, same cards), reached from a header link in its own words instead of the "Scan triage" button. And the landing is calmer: the eight-control filter bar (search, two dates, two selects) now hides behind a **Filters** disclosure, so arrival leads with the drops, not a wall of controls, which also fixes the filter bar clipping off the right edge on a phone (critique P2 + the browser-pass bug). Filters auto-open when any filter is active.

## 2026-11-05 — A scan drop is now a real page: Per store · Per BA · Per file

The redesign's structural move (critique P1s: the authored store-form view was hidden behind a jargon button, and the drill-in was React state so Back lost your place). Clicking a scan in Uploads now opens `/uploads/scan/[source]` — a real route with a breadcrumb (Uploads · scan name) and a `Per store · Per BA · Per file` toggle:

- **Per store** (default) — the store-form cards, scoped to this scan.
- **Per BA** — one card per Beauty Assistant (how many forms and stores are theirs, what still needs doing), opening that BA's forms.
- **Per file** — the scan's pages as a plain list, each reading "Page 10 of 98" (raw filename a quiet sub-line), in page order, opening its review.

Because it's a route, Back returns to the scan (and the view is shareable). The standalone Scan triage page and the landing clean-up come next. `TriageBoard` gained an `embedded` mode so the scan page can put the breadcrumb and toggle above it.

## 2026-11-05 — Uploads: files read as "Page 10 of 98", not a raw scan filename

First step of a design-led Uploads rework (after a dual-agent critique that scored the surface 21/40, the headline problem being that it speaks in files and filenames while the user thinks in stores and pages). A page split from a multi-page scan now shows as **"Page 10 of 98"** in the file list, with the raw `Scan2026-10-30_171554 (page 10 of 98).pdf` kept only as a quiet mono sub-line and tooltip. A whole form or a sales export keeps its own already-human name. Small change, directly addresses the "technical filenames, I don't know which is my store's page" complaint; the larger restructure (scan drill-in as a real route with Per store / Per BA / Per file, review always one clean store-form, accurate pointer) follows.

## 2026-11-05 — Guided "which store?": file an unreadable form in one tap

The last big piece of the review redesign. A "needs a store" card (a form whose store the scan couldn't read) now carries a **Confirm store** button instead of just linking away. It opens an inline picker, search the store registry, tap one, and the whole form is filed: the chosen store is stamped onto its pages (`setUploadsStore`, merged into each page's classification, committed inventory untouched) so the card leaves "needs a store", and the form's batch is made commit-ready under that store (`assignFormStoreAction` re-splits a multi-store batch or sets the store on a single-form batch). Safe because the earlier scan-run grouping means each "needs a store" card is one physical form, so a tap can't mislabel several stores at once. The forms view (inbox and per-scan) now passes the store list and edit permission; readable forms still just open to review. This completes mockup sections 02 to 05.

## 2026-11-05 — Split unreadable-store pages into one form per scan run

Groundwork for the guided "which store?" step. When a scan has pages whose store the OCR couldn't read, they used to collapse into a single "needs a store" group keyed only by period and version, so one card could mix several different stores that all read blank, which would make a one-tap store assignment mislabel them. Now store-less pages are cut into forms by **scan contiguity**: a physical form is five consecutive pages scanned together, so a new run starts whenever the page number resets or the version changes (`assignBlankFormRuns`, pure + unit-tested). Both grouping paths, the batch split and the triage/forms view, read pages in scan order (`created_at`) and apply it after the store re-snap. Each "needs a store" card is now one real form, which is what the upcoming store picker will assign to. Readable stores are untouched; they still group by store.

## 2026-11-05 — A "forms found in this scan" view, straight from the Uploads drop

Phase 3 (b): the per-scan forms view. Opening a scan drop from Uploads ("See forms in this scan") now shows that scan's pages sorted into store forms, the same redesigned cards as the triage inbox but scoped to one drop, led by "N forms across M stores in this scan, sorted so the ones that need you come first." New route `/uploads/scan/[source]`; `triageBoard(companyId, {source})` filters the company's classified pages to the scan by its source name (reuses `uploadSource`, no extra query); the board grew an optional `scan` prop for the per-scan header. This is the shared forms surface we unified on, now reachable two ways, company-wide inbox and per-scan. Next: auto-split on upload-complete and the guided "which store?" step for the unreadable cards.

## 2026-11-05 — Scan triage, redesigned: lead with a summary, sort by what needs you

First piece of the review-UX redesign (Phase 3). The triage board, the shared "forms to review" view, now opens with a plain sentence ("8 forms across 4 stores, sorted so the ones that need you come first") and a status breakdown (need a store · incomplete · ready), instead of a flat period-grouped grid. Each form is one calm card with a severity stripe and a single status: a store it couldn't read is **Needs a store** (red, sorted first), missing pages are **Incomplete** (amber), the rest are **Ready** (green), and committed sinks to the bottom. The store is now the card's primary line (BA secondary), and an unreadable store reads as "Store not readable" rather than a blank. Colour and order agree, so the cards that need a human float to the top. Same data and links as before, just a far calmer read; the per-scan "forms found" summary and the guided "which store?" step build on this next.

## 2026-11-05 — Split: re-snap store codes so a scan separates into the right forms

When a 98-page scan held ~20 stores, the auto-split left most of them piled in one batch (the UI warns "6 different stores read across these pages"). One cause: store codes the classifier left raw never got reconciled before grouping, so "DS 5300", a one-digit misread "5360", and the real "5300" each spun off their own form. Two fixes: `normalizeStoreCode` now strips a leading "DS" store-type prefix ("DS 5300" keys as "5300"), and both grouping paths (the batch split and the triage board) now re-snap every page's code against the current store registry before grouping. The snapper still trusts a code that is itself a registered store, so genuinely different stores (473 vs 472) stay apart. This tightens the split for readable-but-drifted codes; pages whose store was unreadable (null) are left for a guided "which store?" step in the review UI (next), since guessing their store from noise would risk merging different stores' counts.

## 2026-11-05 — Uploads: stop duplicate rows when a page is retried (idempotent ingest)

A real 98-page scan produced 109 upload rows: 11 pages were ingested twice. Cause: when a page's upload request timed out at the edge, the client marked it "failed" but the server kept running and still saved the row; the user's retry then re-sent the identical split-page file and `createUpload` inserted a *second* row (the old duplicate check only flagged copies after the fact, it never prevented them). Now `createUpload` is idempotent within a batch, before storing anything it reuses any existing non-failed row with the same (company, batch, filename), and the upload route short-circuits a reused page (returns its current state, no second row, no re-run of OCR). A genuinely failed first attempt is excluded, so a real retry-after-failure still creates the row. This prevents new duplicates; cleaning up already-duplicated rows and a unique-index backstop are a separate follow-up.

## 2026-11-04 — Goldline restock "Hit or miss" board
- **What it does:** a third Restock tab, **Hit or miss** (`/stock/restock?tab=hits`), shows how often the owner approves Coop's restock number as is.
  - **Hit:** approved as is. An edit back to Coop's own number is already stored as approved, so it counts as a hit.
  - **Miss:** edited or rejected.
  - Lines waiting for a decision (undone ones too), held or covered don't count.
  - The Run tab's "Approved as is" tile is now **Hit rate** and links to the board. It's the same number, for one run.
- **The board:**
  - Filters: last 6 runs, last 12 or all; store; product line; decided by (the plan has either Justin or the owner deciding).
  - Tiles: hit rate with the change in points vs the previous run, hits, misses (edited · rejected), and units changed.
  - A miss is **Coop too high** when rejected or edited down, **too low** when edited up. Units off = |final − Coop's number|.
  - A hit-rate-by-run line and a separate decisions-per-run stacked bar. Never a dual axis. A table view of both is one click away.
  - Product lines with a too-high / too-low diverging bar, stores lowest hit rate first (a click opens the store's run), the most missed items with their typical change and latest remark, and the owner's latest miss remarks.
- **Colors:** chart colors were validated with the dataviz palette checker (lightness, chroma, colour-blind separation, contrast) in both themes. They are `--hit` (#008673 / #1AA58C dark) and `--miss` (#C9601C / #D2733A).
  - The `--status-*` trio failed as a chart set (edited and rejected too close, the green reads gray), so it stays on the decision chips only.
  - Rejected is the miss color with a 45° hatch, always labelled.
- **Data:** `restock_decisions()` (`supabase/nichido/p3e_hit_rate.sql`, cutover step 19) returns the decided lines of the last N runs as one jsonb array, so the 1000-row cap doesn't apply. The math is pure and tested (`src/goldline-hit-rate.ts`). The board adds up in the browser, so store, line and person filters don't reload; changing the run range does.
- **Staging:** p3e applied. With the 10 approved lines there today, the board reads 100% (10 of 10).
  - Temporary decisions marked as a test were added to check the misses side, then reset: 2 approved, 2 edited and 1 rejected in 2026-10-b, plus 2 rejected in 2026-11-a.
  - The board read 71% (12 of 17), latest run 83%, up 43 pts, Coop too high 237 units and too low 4, which matched a hand count.
- **Open:** should a small edit (say within 10%) count as a near-hit? For now every edit is a miss, as asked; units off shows how far.

## 2026-11-04 — Batch review: a loading skeleton that matches the real page

The batch-review route already streamed a placeholder while the server read the batch, but it used the generic page skeleton (a chart block the page doesn't have, no page-tabs), so the content jumped when it arrived. Replaced it with a `BatchReviewSkeleton` that mirrors the actual layout, the header, the store / period / BA card, the grouped page-tab rows, and the review table, so the page paints instantly and settles without a jump. Static markup, no client JS; the real latency win was the caching above.

## 2026-11-04 — Nichido flow perf: route the hot pages through the existing cache

The uploads and batch-review pages felt slow because they re-read the same big / rarely-changing tables on every load, bypassing the `goldline-ref-data.ts` cache the rest of Goldline already uses. Three fixes, all reusing that cache (tag-invalidated, so edits still show on the next load):

- **`/uploads` home no longer rescans the whole `uploads` table every load.** `listUploads` is now cached under a new `gl-uploads` tag (30s), and the upload / commit / reject / split writes expire it. With multi-page scans the uploads table grows fast, so this was the biggest cost on that page.
- **The batch-review page stops re-reading stores and the catalog on every load.** `listStores` now serves from the cached `getGlStores`, and `catalogForCodes` filters the already-cached `getGlCatalog` in memory instead of querying `products` each time. Both were uncached while a cached twin already existed.
- **Left as-is on purpose:** `splitBatchIntoForms` still runs its (bounded, ≤20-row) re-segmentation check per open-batch load. It carries the no-loop redirect invariant, so it wasn't worth the risk to refactor here.

Net: the batch page drops ~2 Supabase round-trips per load and `/uploads` drops a full-table scan. tsc clean; Nichido env guard + goldline suites green (the orient-test timeout is the known pdf-lib flake, passes isolated).

## 2026-11-04 — Uploads: paginate the grouped tiles and let rows size (12/24/36, 10/20/50)

The grouped Uploads view showed every tile at once; with 41 uploads that is a long scroll. Added pagination to both views: **tiles paginate 12 / 24 / 36 per page**, **rows (All files, and a group's files) paginate 10 / 20 / 50**, with a per-page selector that switches label and options by view. Changing the page size or leaving a group's drill-in resets to page 1.

## 2026-11-04 — Review UX: grouped page tabs, calmer review rows, and a "show in scan" locator

Three Hick's-Law / eyestrain fixes to the batch review screen.

- **Page tabs grouped by page number** (`batch-review.tsx`): a big pile (many stores, unknown pages) was a wall of ~50 near-identical "Page N" pills. Now it reads as a few labelled rows — Page 1 to 5, each with compact copy chips that show only their status (the row header carries the number) — and the noisy "Unknown" pages collapse behind a disclosure.
- **Calmer review row** (`review-rows.tsx`): the ITEM cell stacked code, name, product line, "Maybe…", marks and the Legacy deducted line all at once. Now it's a clear hierarchy with real whitespace: code + name primary, a single combined reason line (marks + alt), then the Legacy context as a quiet tertiary line.
- **"Show in scan" locator** (new): a crosshair button per row opens the enlarged scan with an **approximate highlight band** over the item's row, animated in. The band is computed from the fixed template + the item's printed order (`rowBandFor` in `goldline-extract.ts`) — no pixel coordinates are captured, so it points at the right row-area, not a pixel-exact box (the lightbox labels it "approximate"). Pure `rowBandFor` is unit-tested.
- tsc + design detector clean; grouped tabs + modernized rows screenshot-verified (50-page pile → 5 rows + collapsed Unknown).

## 2026-11-04 — Uploads: a grouped view + date filter, so a 98-page drop is one tile not 98 rows

Uploading a multi-page scan filled the Files inbox with one row per page (a 98-page drop = 98 rows, 22 pages of pagination) and files from different drops mixed together. Added a **Grouped / All files** toggle to `/uploads`:

- **Grouped view (new default)**: one tile per drop — the source scan name + upload day + file count + a status breakdown (to review / committed / issues / reading). Clicking a tile drills into that drop's files (the flat list scoped to the group) with a "back to groups" breadcrumb. A group is keyed by **source + upload day**, so the same scan uploaded on two days are separate tiles; a lone CSV/XLSX is its own tile.
- **All files view**: the existing flat table, unchanged.
- **Date range filter** (From / To, on both views) alongside the existing search / status / type filters.
- Pure grouping in `src/goldline-upload-groups.ts` (`groupUploads` / `uploadGroupKey`, by the `(page N of M)` source), tests in `test/goldline-upload-groups.test.ts`. tsc + design detector clean, both views screenshot-verified.

## 2026-11-04 — Nichido Phase 4: the reconciliation audit matrix (per SKU per store)

The NICH-17 deliverable Justin acts on: a scannable yes/no (check / x) matrix. For one store and month, every SKU gets a check/x on the two legs we have — **counted in the inventory form** and **sold in Watsons** — with the action that follows. The purchase-order leg (the real source of truth) is not built yet, so this is the **inventory × Watsons subset** of the matrix (decided with Lance); PO drops in later as a third column.

- **`/stock/audit`** (`app/stock/audit/page.tsx` + `components/analyst/audit-matrix.tsx`): store + month pickers, summary pills (Not counted / No sales / Matched), a "show only mismatches" toggle (on by default), and a per-SKU table — In form ✓/✗, On hand, In Watsons ✓/✗, Units sold, a status pill, and a plain-language "what to do". Mismatches sort first. New **Audit** tab in the Goldline nav. It flags, it never retires a SKU.
- **Reader** `src/goldline-audit-data.ts` (`auditData`): cross-references committed `inventory` (form presence + ending on hand) with Watsons sales units (via the product SKU links) for the picked store/month; builds the pickable store/month universe from committed counts. Mock fallback renders a believable store with no DB.
- **Pure logic** `src/goldline-audit.ts` (`auditState` / `auditMatrix` / `auditSummary`): matched = in both; no_sales = counted but no Watsons sale (Watsons to audit); not_counted = sold in Watsons but not counted (flag for accounting). Tests in `test/goldline-audit.test.ts`. 153 goldline tests green, tsc + design detector clean, screenshot-verified.

With this, the NICH-17 phases 0 to 4 are complete end to end: upload → classify → version-aware extract → triage → review → version-tagged commit → reconciliation → the audit matrix.

## 2026-11-04 — Nichido Phase 3: version-aware reconciliation (Legacy row-math on committed counts)

The reconciliation engine (`runChecks` → `rowFindings` + `monthlyChecks`) already reads the committed `inventory`, so the scan's ending + delivery feed it directly, and the monthly form-vs-POS gap check works for every version (it uses ending + delivery, both populated). The one gap was the per-row math check: it only validated the V1/V2 three-location sum, so a committed **Legacy** form (whose counts live in `extra`) got no row-math validation.

- **`rowMathOff` is now version-aware** (`src/goldline-checks.ts`): a `legacy` row is checked against its deducted identity (`ending = begin_plus_delivery − deducted`, falling back to `beginning + delivery − deducted`); V1/V2 keep the three-location sum. Not enough deducted inputs → skipped (never mis-applies the three-location sum to a Legacy row). `CountRow` gains optional `form_version` / `extra`.
- **`loadInputs` reads `form_version` + `extra`** (`goldline-checks-data.ts`) so the check sees them. Backward-compatible: older rows with no `form_version` are treated as three-location.
- Tests for the Legacy row-math path (`goldline-checks.test.ts`). 156 goldline tests green, tsc clean. (The broader F-series reconciliation — flags, BA scorecards, monthly gap — predates this; Phase 3's scan-work contribution is making it version-aware and confirming the committed scan data flows in.)

## 2026-11-04 — Nichido: reconcile OCR year misreads so the triage board stops fragmenting

Root-cause fix for the fake-year forms (Sep 2016 / Aug 2018 / Jul 2019…) on the triage board. The handwritten **year** is the noisiest OCR field — on the real September scan only ~26 of 61 inventory pages read 2026; the rest scattered across 2016 / 2020 / 2024 / etc. Each wrong year spun its page off into its own one-page form.

- **`reconcileYears()` / `dominantYear()`** (`src/goldline-segment.ts`, pure): a scan uploaded together is one time period, so the year should agree. We take the single most common year (only when it's a clear plurality) and **snap each outlier page's year to it, keeping month/day**, recording `year_snapped` for the flag. No clear winner → no change.
- Applied in the triage reader (`goldline-triage-data.ts`) before grouping, so a misread year no longer fragments a form. The form carries a **"Year auto-corrected"** flag (info tone) so the reviewer sees and can undo it. Snap + flag only; nothing commits without review, the reviewer sets the real period on commit.
- Tests: `dominantYear`, `reconcileYears`, and a grouping case (`goldline-segment.test.ts`). 155 goldline tests green, tsc + design detector clean; triage screenshot-verified (a formerly "Sep 2020" fragment now sits under Sep 2026 with the flag). Store-code noise is already handled by the registry snap; this closes the year half.

## 2026-11-04 — Nichido scan UX: queue grouping, triage sort, lighter store-conflict notice

Real-data UX fixes after uploading the 98-page September scan. Nothing data-affecting; all additive / presentational.

- **Upload queue groups split pages** (`components/analyst/batch-uploader.tsx`, `upload-queue-format.ts`): a multi-page PDF no longer floods the list with one row per page. Pages split from one scan collapse into a **single summarized row** (source name, "N of M read", aggregate progress) that expands to the per-page rows. `groupQueueItems()` / `groupLabel()` do the grouping (by the `(page N of M)` split name).
- **Triage board sorts latest-first** (`components/analyst/triage-board.tsx`): most recent period at the top; a form whose period couldn't be read sinks to a "No period" section at the bottom instead of floating up. Forms within a period sort by store then version.
- **Store-change notice applies Hick's Law** (`components/analyst/batch-review.tsx`): instead of listing every page→store pair (a wall on a big mixed batch), it leads with the **store count + the distinct store chips**, and hides the full per-page breakdown behind a "Which page read which store" disclosure.
- Note (data quality, not a bug): on the real scan the handwritten **year** is the noisiest OCR field, only ~26 of 61 inventory pages read 2026; the rest scattered across 2016/2020/2024/etc. That fragments the triage board into many single-page fake-year forms. Sorting surfaces the real 2026 forms and sinks the fragments; nothing auto-commits, the reviewer sets the real period before commit. A tighter year-reconciliation is a follow-up. 16 goldline tests green, tsc + design detector clean.

## 2026-11-04 — Fix: large multi-page inventory scans were rejected before splitting

The real September scan is ~114 MB (98 pages in one PDF) and was refused with "… is over 25 MB" before it could be split. The 25 MB limit was checked on the whole file, but it's meant as a per-page safeguard. Now a PDF is **split into single pages first, then the 25 MB limit is applied per page** (`components/analyst/upload-queue.tsx`) — a whole multi-page scan can be much larger, and only a genuinely huge single page is skipped (with a clear message), while the rest of the scan goes through. CSV / XLSX (not split) keep the whole-file check. Uploader help text updated to "25 MB per page". This unblocks uploading the bundle the Phase 0–2 pipeline was built for.

## 2026-11-04 — Nichido Phase 2 (part 2b/2c): store-change guard + Legacy values in review

Finishing the Phase 2 review slices (see `../PLAN.md`, NICH-17). Both additive, no schema change.

- **Store-change guard** (`storeConflict` in `src/upload-batch.ts`): a batch is one store's form, so its pages should read one store. Phase 0 persists each page's detected/snapped store; `getBatchPages` now carries it, `batchReadiness` blocks "Commit all pages" when pages read different stores, and `batch-review.tsx` shows a clay banner listing the stores + a per-page store breakdown (so the stray page is obvious), pointing at split / remove. This complements the existing auto-split (`splitBatchIntoForms`) for shuffled scans the page-number heuristic can't cleanly separate. Tests + banner screenshot-verified.
- **Legacy values in review** (`review-rows.tsx`): a Legacy form's `extra` sidecar (beginning / begin+delivery / deducted-pcs, Phase 1) now shows as a read-only context line under the item code in both the table and phone card — "Beginning 20 · +Delivery 25 · Deducted 8" — only for Legacy rows. Purely additive display.
- Note on the rest: **partial commit / resume needs no new work** — drafts already persist and restore per batch (`src/review-draft.ts`), and an incomplete form already commits ("add the rest later"); cherry-picking a subset of uploaded pages is intentionally excluded by the per-form-atomic commit. 151 tests green, tsc + design detector clean.

## 2026-11-03 — Goldline purchase orders (F12): approved restock lines become a PO and ship, received stock counts as delivered
- **What it does:** the Restock run gets a "Make purchase orders" button that puts the owner's approved and edited lines on **one PO per store per restock run** and ships them (`record_shipment`: the warehouse goes down, the line is on the way). New Orders tab, `/stock/orders`. Each PO is laid out like Nichido's paper PURCHASE ORDER FORM (`PO FILE PAGE 1-2.xlsx`):
  - The header has No. (`PO-0042`), TO, and FROM (Beauty Consultant, Store, Code, Date, Module).
  - Lines are QTY | DESCRIPTION, grouped by product line with the shades under each.
  - The mockup's admin columns sit to the right on screen: item code, price, amount, Line, Remarks, received qty and date.
  - Printing gives the paper layout in two columns, with a received column and a signature row, without prices or rejected lines.
- **Orders page by date (Nov 4):** `/stock/orders` opens on one tile per date POs were made (newest first; each shows its stores, approved total, lines received and the restock run). Picking a tile (`?date=YYYY-MM-DD`) lists that day's POs, one per store, with a status filter (All, Shipped, Partly received, Received) and a store or PO number search. A PO's breadcrumb links back to its date. **One PO per store per day** (`purchase_orders.po_date`, Manila; was one per store per run): making POs on a new day starts a new PO for each store, and making them again the same day adds to that day's PO. On Staging, the 6 lines added Nov 4 to PO-0001 (Nov 3) were moved to a new PO-0002 dated Nov 4; their shipments are unchanged.
- **Dates and stores on separate pages (Nov 5):** `/stock/orders` is now a plain list of order dates for the month (date, stores, approved total, received, restock run), not tiles. A date opens its own page, `/stock/orders/date/YYYY-MM-DD`, with that day's POs per store and the status filter and store search. The PO's breadcrumb goes back to its date page; old `?date=` links redirect there; a day with no POs the role can see is a 404.
- **Orders page scales with time (Nov 4):** the date tiles are added up in the database (`po_dates()`, one row per order date) and the page reads only the picked day's POs, so a page load costs the same with five dates or five hundred (before, it read every PO and line ever made). Tiles show one month at a time (`?month=YYYY-MM`, a month picker with older / newer), opening on the newest month with POs; a date link opens its month.
- **Decided Nov 3: the owner decides once, on the Restock run (F11).** The plan's flow puts approve, edit and reject in F11 ("Either one approves or rejects from anywhere") and F12 has no decision step ("Approved lines become a purchase order. When stock arrives, they fill the received section"). The PO's Line and Remarks columns show the F11 decision and remark (Approved, Edited with the original number struck through). Lines rejected on the run show struck through with their remark, as in the mockup's CPFCD row, and are not ordered. A first build had approve and reject again on each PO line; that was dropped the same day as not what the plan says.
- **Shipping happens when the PO is made.** A short warehouse stops the whole call and nothing ships. Making POs again only adds lines approved since.
- **Changing a decision after the PO:** undo or edit on the Restock run takes a shipped line back off its PO and cancels its shipment (the units go back to the warehouse); the next "Make purchase orders" ships the new number. Refused once the stock is received (`already_received`) or due to have arrived (`already_arrived`).
- **Delivered: the receipt wins, the form is the fallback.**
  - In the form vs. sales check (F6), a store and item's PO receipts for a month replace the form's Delivery column.
  - On the Inventory board (F9), receipts inside a count's period replace that count's Delivery.
  - Both numbers are kept on the check row (`formDelivered`, `received`). Flag details carry `form_delivered` and `received` only when a receipt exists, so flags raised before F12 don't churn.
  - Saving a receipt re-runs the checks for those stores.
  - No new flag in v1 for a receipt that differs from the form.
- **Received shipments:** `shipments.status` gains `received` (with `received_qty`, `received_on`). A received shipment stays "on the way" only until the store's next count covers the received date, with the qty that actually arrived. A short receipt is kept as entered and the missing units are **not** put back in the warehouse (v1).
- **Fixed on the way:** re-making a restock run reserved the warehouse for every approved line, including lines already shipped, whose units `record_shipment` had already taken out. Lines on a PO are no longer reserved (`reservedByItem`).
- **Open questions:**
  - What the paper form's "Module" means. It's free text on the PO until Justin answers.
  - Whether short units go back to the warehouse.
  - Whether to print the whole catalog like the paper does. v1 prints ordered lines only.
- **SQL:** `supabase/nichido/p3d_purchase_orders.sql` (cutover step 18). **Applied on Nichido Staging Nov 3.** The whole flow was run there in rolled-back transactions:
  - Approve one line and reject one, then make POs: 1 PO; the rejected line isn't on it, and a second run adds none.
  - The shipped line is in transit, and the warehouse went 1000 to 954.
  - A short warehouse refuses with `not_enough_stock:0` and ships nothing.
  - Undo on the run cancels the shipment, and the warehouse is back to 1000.
  - Receiving more than was sent is refused (`over_qty`). A receipt of 45 of 46 is kept. Undo after that receipt is refused (`already_received`).
  - The PO page was also rendered against a temporary PO, which was then removed.
  - Staging has no POs or shipments left from testing. Not on prod.
## 2026-11-03 — Nichido Phase 2 (part 2a): duplicate / re-upload value diff

When a scanned page shares the Phase 0 `page_key` with an earlier upload (a re-upload, or a page scanned twice), the review page now shows WHAT differs so the reviewer can decide which copy to keep. Flag-only, never blocks. See `../PLAN.md`, NICH-17. Additive, no schema change.

- **Pure diff** `src/goldline-dup-diff.ts` (`diffExtractions`): compares the five count fields of two reads of the same page by item code, returning changed / added / removed items with from (prior) → to (current) per field, and an `identical` flag. Tests `test/goldline-dup-diff.test.ts` (4).
- **Reader** `duplicateMatchFor()` (`src/goldline-triage-data.ts`): finds the most recent prior upload with the same `page_key`, reads both extractions, and returns the match + diff.
- **UI** `components/analyst/duplicate-banner.tsx`: a banner on `/uploads/[id]` for a page still under review — "already committed / uploaded on <date>", an identical-copy note or "N items differ", a link to the earlier copy, and an expandable diff table (old value struck through, new value bold). Coop `--status-*` tones (green identical, amber differs). 142 goldline tests green, tsc + design detector clean; screenshot-verified.

## 2026-11-03 — Nichido Phase 2 (part 1): scan triage board

The store-day triage board that turns a shuffled, multi-store upload into reviewable forms (see `../PLAN.md`, NICH-17). Reads the Phase 0/1 classification already persisted on `uploads` and groups it with the shared, tested `segmentBundle`. New read-only surface; no schema change.

- **`/uploads/triage`** (`app/uploads/triage/page.tsx` + `components/analyst/triage-board.tsx`): cards grouped by period (half-month heading), one per store form, each showing the consultant/store, a colour-coded version pill (Legacy / V1 / V2), a 5-cell page-coverage strip (present / missing / duplicate shown with a red ring), and the segmentation flags as chips (missing pages, duplicate pages, store not matched / auto-corrected, dates disagree, partial cut-off). A "Set aside" section lists parked sales reports and blanks. Matches the Coop design system (shadcn cards, `--status-*` tokens); version colours are kept separate from the semantic status set. "Scan triage" link added to the Uploads header.
- **Reader** `src/goldline-triage-data.ts` (`triageBoard`): selects the classification columns, maps each upload to a `ClassifiedPage`, runs `segmentBundle`, and shapes forms + parked pages + totals. Mock fallback mirrors the real September bundle so the board renders populated with the Supabase env unset.
- **Pure format** `src/goldline-triage-format.ts`: version labels/colours, flag labels + severity tone, and period text using "to" (house copy rule, no dashes). Tests `test/goldline-triage-format.test.ts` (7). 138 goldline tests green, tsc + design detector clean.
- Verified with headless screenshots (desktop + mobile) against the mock bundle; mobile shell behaviour matches the existing `/uploads` page. Next (Phase 2 part 2): wire the store-change guard + per-page reassign, surface the duplicate value-diff, and thread the Legacy `extra` sidecar through review.

## 2026-11-03 — Nichido Phase 1 (part 1): version-aware extraction (V1 / V2 / Legacy)

Builds on Phase 0 (page classification). The extractor was hardcoded to the three-location layout; it now reads against the DETECTED form version. See `../PLAN.md` (NICH-17). Staging scope, additive.

- **V1 / V2** share the same five fields and row-math (`ending = stockroom + drawer + selling`); only the printed Delivery-column position differs (V1 col 4, V2 first). `buildManifestPrompt(page, version)` states the right order so a V2 delivery-first scan isn't mis-slotted; the returned field names are unchanged. The prompt also tells the reader to map by the printed column meaning, not any handwritten sub-label.
- **Legacy** (the 7-column "deducted" form) gets its own path (`src/goldline-legacy-extract.ts`, pure): `buildLegacyManifestPrompt` + `LEGACY_EXTRACTION_SCHEMA` read beginning / delivery / begin+delivery / deducted-pcs / ending; `legacyRowToCore()` maps each row to the common core `{delivery, ending_on_hand}` (the three location counts are null) with the deducted fields kept in a per-row `extra` sidecar; `legacyRowMathOff()` validates the form's own printed identities (`col3 = col1 + col2`, `col6 = col3 − col4`) so Legacy is checkable despite having no three-location sum. It only checks an identity when all its inputs are present (no blank-vs-zero false flags).
- **Runner** (`src/goldline-extract-run.ts`): `extractInventoryPage(pdf, page, profile, version)` dispatches by version (unknown → v1 fallback); `ExtractedRow.extra` carries the Legacy sidecar into the extraction jsonb. **Route** passes `cls.version` from the Phase 0 classifier.
- **Validated on the real scan**: Legacy page (store 473, Sep 1–15) extracted 43 rows with correct item codes and a clean self-check (0 false mismatches). Dev harness `scripts/nichido-legacy-check.ts` (no DB).
- Tests: `test/goldline-legacy-extract.test.ts` (9). 133 goldline tests green, tsc clean.

### Part 2 — version + sidecar through to inventory

- **Migration** `supabase/nichido/p1_inventory_version.sql` (applied to Staging): additive `inventory.form_version` + `inventory.extra` (jsonb Legacy sidecar), backfilled the 569 existing rows to `v1`. `commit_batch` keeps its **unchanged 7-arg signature** (grant preserved) but now derives the form version from the batch's own uploads (`uploads.form_version`, written in Phase 0; all a batch's pages share one version), stamps every `inventory` row + the `upload_batches` row with it, and writes each row's optional `extra` to `inventory.extra`.
- **TS** (`src/goldline-data.ts`): `ReviewedInventoryRow.extra` (optional) threaded through `commitBatch`'s payload (null for v1/v2). Version tagging works end-to-end now; the sidecar is ready for the Phase 2 review UI to populate for Legacy. 136 goldline tests green, tsc clean.

## 2026-11-03 — Nichido Phase 0 (part 1): shuffled-scan page classifier + form segmentation

Groundwork for ingesting the real handwritten inventory scans, which arrive as one big multi-store, multi-period, multi-version PDF with pages shuffled and about half upside-down (see `../PLAN.md`, task NICH-17). This part adds the pure, tested building blocks; it does not yet change the upload route, and the extractor is untouched (still the V1/V2 three-location shape — version-aware extraction is Phase 1). Staging scope, additive only.

- **Classifier prompt + schema** (`src/goldline-extract.ts`): `buildPageClassifyPrompt()` / `PAGE_CLASSIFY_SCHEMA` read ONE page and return its printed page number, kind (inventory / sales / blank), orientation (0 or 180), form version (legacy / v1 / v2 / unknown, read from the PRINTED column headers not the handwriting), and the per-page handwritten header (store, period, consultant). New `FORM_VERSIONS` / `PAGE_KINDS` constants. The old `buildPageDetectPrompt` stays for now.
- **Segmentation** (`src/goldline-segment.ts`, pure): `groupIntoForms()` sorts shuffled classified pages into `{store · period · version · page}` form groups, surfacing present/missing inventory pages, duplicate pages, parked page-6 sales reports, dropped blanks, and anomaly flags (duplicate-pages, incomplete, unknown-store/version, and period flags). Period handling keeps a partial cut-off (e.g. "9–15") distinct and flags "Sept 16–31"-style invalid days rather than collapsing or silently fixing. `duplicatePages()` gives the flat intra-bundle duplicate list.
- **Orientation** (`src/goldline-orient.ts`): `rotatePdf180()` / `applyOrientation()` rotate an upside-down page upright before extraction (pdf-lib, adds 180° so existing rotation is preserved).
- **Live call** (`src/goldline-extract-run.ts`): `classifyPage()` wraps the classifier call (20s budget, never throws on a bad read — coerces to unknown/null so the page still groups and gets flagged).
- Tests: `test/goldline-segment.test.ts`, `test/goldline-orient.test.ts` (18 cases).
- **Validated on the real 98-page scan** via a dev harness (`scripts/nichido-classify-check.ts`, no DB, not in the app): version / kind / orientation detection is reliable; handwritten store codes and exact dates are misread often enough to over-split a form (e.g. "473"→"472" at 0.90 confidence). Fixes from that: `segmentBundle()` partitions sales/blank/unplaceable pages out so they can't form a junk "unknown" group; forms key on a coarse **half-month period bucket** (`periodBucket`) so a one-day date slip co-groups, with actual dates preserved and a `period-mismatch` flag; `classifyPage` degrades a malformed/truncated response to "unknown" + flag instead of throwing.

### Part 2 — store snapping, migration, and the live upload route

- **Store-code snapping** (`src/goldline-segment.ts`): `snapStoreCode()` reconciles a read code against the known `stores` registry — an exact code is trusted as written (never overridden), a non-registry code within edit distance 1 of a unique known code is auto-corrected (473 recovered from 472/173), ambiguous/unknown are left raw with candidates for the reviewer. `applyStoreRegistry()` resolves a page set; `store-corrected` / `store-unmatched` form flags. Reader `knownStoreCodes()` (`src/goldline-store-registry.ts`). Verified against Staging: 326 stores, "473" exists, "472"/"173" do not.
- **Migration** `supabase/nichido/p0_page_classification.sql` (applied to Staging): additive nullable columns on `uploads` (`page_no`, `page_kind`, `orientation`, `form_version`, `classification` jsonb, `page_key`, `classified_at`) + a `(company_id, page_key)` index, and `form_version` on `upload_batches`. Idempotent, nothing existing altered.
- **Upload route wired** (`app/api/goldline/upload/route.ts`): the inventory PDF path now CLASSIFIES each page (replacing `detectPage`), snaps the store code, persists the classification + a semantic `page_key`, flags duplicates / re-uploads against prior uploads (`findDuplicatePageKey`, flag-only), rotates an upside-down page upright before extraction, and sets aside page-6 sales / blank pages. Extraction itself is unchanged (still the V1/V2 three-location shape; version-aware extraction is Phase 1). New data helpers `saveClassification()` / `findDuplicatePageKey()`. 122 goldline tests green, tsc clean.

## 2026-11-03 — Faster navigation: cache the slow Goldline page reads, add loading skeletons

Navigating between pages took 4 to 5 seconds. Profiled against the real databases: two page readers decrypt tens of thousands of sales rows on every load with no caching. The Overview (home) reader measured ~2.9 s and the SKU linking page's Watsons month-by-month breakdown kept /stock/skus at ~2.9 s. By contrast the Stores page, which already caches its decrypted totals, was ~0.1 s, proving the fix.

**Cache the decrypting reads.** Added `cachedSalesView()` in `goldline-ref-data.ts`, mirroring the sales-totals cache: it keeps a reader's result per company, keyed to the committed sales files, so a sales upload refreshes it at once, and tagged so a catalog, store or upload edit expires it too. Wrapped the Overview reader (sales + catalog + store tags, since it shows product-line groupings and the live-store count) and the Watsons month-by-month read (sales tag only, so a catalog edit or a SKU linking decision does not needlessly drop it). Both now return in about 0.1 to 0.2 seconds on repeat navigation, a 25 to 30x drop. Only sales-derived reads that never touch the inventory counts are cached; the product page, action feed and inventory board read counts that change on a scan upload and need an inventory-version key first (tracked as a follow-up).

**Instant skeletons.** Added loading placeholders to the pages that lacked one (Business Health, Inventory, Flags, Offline Sales, Contacts, Reports, Repricer, Traffic, Settings, Lazada, Sales, Products, Website CRM, Admin, SKU linking), reusing the existing page skeleton. A navigation now shows an immediate placeholder, prefetched as the link comes into view, instead of the old page freezing while the server renders.

## 2026-11-03 — Branded error pages replace the bare Vercel fallback

A crashed page used to fall through to Next's default global-error screen (black canvas, "This page couldn't load"), since the app carried no error boundaries. Added three on-brand screens in the Coop identity (bone canvas, forest-green accent, Inter wordmark + Newsreader serif): `app/error.tsx` catches page-level render/data errors and renders inside the dashboard shell so the nav stays usable; `app/not-found.tsx` is the 404; `app/global-error.tsx` replaces the root layout when it is the layout itself that fails, so it is fully self-contained (inlined styles, light/dark via `prefers-color-scheme`, system serif fallback) and no longer depends on `globals.css` or the fonts the dead layout would have loaded. Both boundaries use Next 16's `retry` prop (not the older `reset`) and surface the error digest in a subtle mono line.

## 2026-10-30 — Goldline sales units encrypted at rest too (Nichido), phase 2 of Oct 27
- **What changed:** `sales.units` joins the peso figures in the one per-row ciphertext: `sales.amounts_enc` now holds `gross|net|units` (same Vault key `goldline_sales_key`, same AES-256-CBC, random IV per row). Store/SKU codes and periods stay plain. Decided now because units were the last sales figure left readable; the Oct 27 entry had deferred them because so much SQL reads them.
- **One ciphertext, not a second column:** a reader decrypts each row once and splits it, so `sales_rollup` and `sales_by_sku` cost the same as before. Readers that used only plain units now pay one decrypt per row they touch: measured on Staging, decrypting all 472,604 rows takes ~1.0 s, so `store_scope` goes from ~0.65 s to roughly 1.7 s. The forecast functions decrypt only the requested months' rows.
- **Every reader of units moved to the s1 pattern** (key read once in a materialized CTE, rows filtered before decrypt, one decrypt per row) and became `SECURITY DEFINER`, since API roles can't use the `private` schema: `sales_rollup`, `sales_by_sku`, `store_scope`, `forecast_months`, `forecast_history`, `forecast_item_history` (F11) and `sku_months` (f2f, SKU linking's Watsons-files-by-month view). `sales_months` reads periods only and is unchanged.
- **New `sales_units()`** for the three app reads that selected `sales.units` directly (Checks, Board, product page; `src/goldline-sales-units.ts`): one jsonb array of rows, like `forecast_history`, so the 1000-row cap and a re-decrypt per page don't apply. Row shapes are unchanged, so the logic after each read is untouched.
- **Re-seal keeps the money from the ciphertext, not the plain columns.** 80,369 Staging rows uploaded through `upsert_sales` since s1 hold their gross/net only in `amounts_enc` (plain columns empty); re-sealing from the plain columns would have wiped them. Units come from the plain column.
- **Fixed on the way:** s1's legacy trigger re-sealed a row's stale plain gross/net over the new ciphertext whenever `upsert_sales` updated an existing row (a re-uploaded month would have kept its old money). It now seals only on insert or when a plain figure actually changes. No Staging rows were affected (the only re-upload predates s1).
- **Rollout:** `supabase/nichido/s3_sales_units_encryption.sql` → deploy this build → `s2_sales_drop_plaintext.sql` (now also drops `units` and refuses any row not on the 3-part format) → `vacuum full public.sales`. Apply s3 and deploy together: from s3 on, `upsert_sales` leaves plain units empty, which an older build would read as 0. Re-running `f2_store_scope.sql` or `p3_forecast.sql` after s3 puts the plain readers back, so `f2f_sku_months.sql` likewise. PROD already has s1 (v1.17.0) with plain units: there it is s3 → deploy → s2 → `vacuum full`. Expect the units-only readers to slow on prod as `sales_rollup` did (4.8 s there vs 2.9 s on Staging); `f2g` already gives service_role a 30 s timeout.
- **Applied on Nichido Staging (Oct 30):** all 472,604 rows re-sealed; per-row gross/net fingerprint identical before and after, units in the ciphertext equal the plain column on every row, none left on the 2-part format. `store_scope`, `forecast_months`, `forecast_history` (all stores and store-scoped), `forecast_item_history`, `sku_months`, `sales_by_sku` and `sales_units` return byte-identical output to the plain-units versions; `sales_rollup` matches per store (325) and per SKU (315), only its array order differs. Timings: `store_scope` 1.7 s, `forecast_months` (12 months) 2.3 s, `forecast_history` (3 months) 2.2 s, `sales_rollup` 2.9 s, all under the 8 s API timeout. anon / authenticated can't execute any of them, use `private`, or select `sales.units`.
- **s2 run on Nichido Staging (Oct 30), ahead of the deploy, by the owner's call:** plain `gross_retail`, `net_of_vat` and `units` dropped and the legacy trigger removed, then `vacuum full public.sales` (106 MB after). `sales` now holds only codes, periods and `amounts_enc`; every reader above returns the same figures from the ciphertext alone. Until this build is deployed to Staging, the old build's Checks, Board and product pages error ("column units does not exist").

## 2026-10-29 — Sales opens on All time, and the Shopee sync card shows there
Found on staging: Sales opened on the newest digest week (Jul 13 to Aug 12) while Shopee was missing Oct 19 to 28, so the Sync card and button were hidden. Owner decisions: (1) the week is optional, so `/?channel=…` with no week, dates or span now opens on All time (the header and the Custom dates picker show it selected); picking a week or dates still narrows it, and Home links that carry `&week=` stay weekly. (2) The card is never scoped to a viewed week: it always covers every missing day, and it now also renders on the All time / custom-dates view. `scopeToWindow` and its "other weeks" note are removed. (3) The Sync button is never hidden or refused for being "up to date": with nothing missing it reads "Sync latest data" and re-exports the latest closed day, and the existing import compares it (unchanged or changed) like any other day. Ceiling: one day refreshed per press; the Monday import still settles older days. No database change.

## v1.19.2 (2026-10-29): sales totals cache hardened (prod fix)
Ships the hardening (below) to prod: cached sales totals follow the committed sales files, refresh after a failed upload or delete, and stay put through SKU linking decisions. Code only; no database change. SKU linking's decision trail was re-checked end to end on Staging.

## 2026-10-29 — Sales totals cache: hardened after a regression review
A review of the cache (v1.19.1) found no regression in SKU linking's trail: the decision log, decisions, notes and activity are still read live, and Approve, Reject, remark only and Undo all showed in Recent activity and on /stock/skus/activity right after each action (tested on Staging, then put back to exactly how it was). It found gaps in *when the totals refresh*, now closed. **Keyed to the sales files:** the cached totals are stored under a short key of the committed sales uploads, so a new, re-loaded or deleted sales file always gets fresh totals on every server, even when a slow refresh that began before the change finishes after it. **Failed uploads expire too:** a sales upload or delete that fails partway (rows may have changed) now drops the cached totals. **Fresh means fresh:** the re-match right after a Watsons upload no longer joins a sum already running from before the upload. **Decisions keep the cache:** every SKU linking action refreshes the /stock pages, which in Next also drops data cached while rendering them, so each decision made the next load add the totals up again (~5 s); a 10-minute copy on each server, keyed to the same sales files, keeps them (Staging: reject, undo and three reloads made no `sales_rollup` call). Sales changed outside the app (scripts, SQL) still show within the hour. Also confirmed by design, not a regression: only a SKU's latest decision can be undone, so once it is undone, the decision before it stays (v1.18.0 rule).

## v1.19.1 (2026-10-29): SKU linking and Stores load reliably (prod fix)
Ships the sales totals cache (below) to prod, after SKU linking failed on most loads with a database timeout. The 30 s service role timeout (`f2g_service_role_timeout.sql`, cutover step 15) was applied on Nichido prod first. Code plus that role setting; no table changes.

## 2026-10-29 — SKU linking and Stores: sales totals cached, longer database timeout (prod fix)
SKU linking on prod failed on most loads ("This page couldn't load"); prod's database logs showed `canceling statement due to statement timeout` on `sales_rollup`. Adding up the sales decrypts every sales row (472,604 on prod, 4.8 s with nothing else running; summing units alone takes 0.18 s), so two or three overlapping loads (a reload, a second person, the Stores page) went past PostgREST's 8 s limit, and each failure invited another reload. Decided with the user: fix it now in two ways, and leave the lasting fix (sales totals kept up to date in the database on upload, so reads never decrypt) for Rick, since it touches the encryption design. **(A)** The totals are cached per company (`getSalesRollup`, tag `gl-sales`, an hour, served stale while a refresh runs, the last good totals kept if a refresh fails) and shared by SKU linking, Stores and SKU re-matching; loads that arrive while a sum runs share it rather than starting their own. A sales commit (Watsons file or CSV) or deleting a sales upload expires the cache, and the re-match right after a Watsons upload reads fresh totals. Tested on Staging: nine loads, six at once, made one `sales_rollup` call. **(C)** `f2g_service_role_timeout.sql`: the service role (the dashboard's only API role) gets 30 s; anon and authenticated keep theirs. Applied on Nichido Staging and prod (cutover step 15) and checked through the API (`service_role 30s`).

## v1.19.0 (2026-10-29): SKU linking Watsons SKUs month by month, with totals (prod release)
Ships the months view (below) to prod: a pointer on every Watsons SKU ("In 9 of 12 months", "Only in Dec 2025"), the month tabs showing each Watsons file, and the foldable "Watsons files by month" panel, now with a Total row on first time seen and on files per SKU (both 315). `f2f_sku_months.sql` was applied on Nichido prod (`pfwrkqsjmetibslltmok`) first and returns the same numbers as Staging; cutover step 14 is applied.

## 2026-10-29 — SKU linking: Watsons SKUs month by month
Which monthly Watsons files each SKU is in, on the page (decided with the user: a panel under the numbers table, month tabs listing every SKU in that file, a pointer on every SKU). Every Watsons SKU now shows a pointer under its code: "In 9 of 12 months", or "Only in Dec 2025" in amber for one-month SKUs. It opens the Watsons sales file for the latest month the SKU is in, like the inventory form view: month tabs (Oct 2025 to Sep 2026, a dot on each month the SKU is in), every SKU in that month's file biggest sellers first (Watsons code, name, units, stores, our item if linked; "only this month" on one-month SKUs), this SKU outlined and scrolled into view, and a note when it isn't in the month showing. A foldable **Watsons files by month** panel under "How the numbers fit" sums the files: SKUs per file (Dec 2025 has the most, 299), how many were seen for the first and the last time, and how many files each SKU is in (260 in all 12, 27 in 9 to 11, 14 in 2 to 8, 14 in only 1); clicking a month opens that file. Data from a new `sku_months()` (`f2f_sku_months.sql`, one jsonb value so it isn't cut at the row cap; units only, no money; about 0.8 s), applied on Nichido Staging, cutover step 14. Pure summary logic in `src/goldline-sku-months.ts` (4 tests). Both tables end in a **Total** row (asked for after the first look): first time seen and files per SKU each add up to the 315 Watsons SKUs, since every SKU is first seen in exactly one file and sits in exactly one group. SKUs in the file and last time seen get no total (a SKU is counted in many files, and the latest file's count isn't a drop-off).

## v1.18.2 (2026-10-29): SKU linking activity beside the cards, full trail page (prod release)
Ships the layout change and the activity page (below) to prod: Recent activity in a right-hand column, and "See all" opening /stock/skus/activity with a way back. Code only; no database change.

## 2026-10-29 — SKU linking: Recent activity beside the cards; the full trail is its own page
Recent activity moves to a right-hand column (25%) next to the cards and "How the numbers fit" (75%) on wide screens; it stacks under them on smaller ones. "See all" now opens its own page, **/stock/skus/activity**, instead of a dialog: a "← SKU linking" link back, the whole trail grouped by day, search by product, code or person, and the count of changes. Clicking an entry there goes back to SKU linking with that SKU or item found (`?find=sku:CODE` or `item:CODE`, dropped from the address once used); `?company=` is kept on every link. The page reads only what activity needs (`getSkuActivity`, no sales rollup), so it loads fast.

## v1.18.1 (2026-10-29): SKU linking Linked card and Recent activity (prod release)
Ships the Linked card and Recent activity with the full trail (below) to prod. Code only: the activity reads tables already on Nichido prod (decision log, decisions, notes, decommissions).

## 2026-10-29 — SKU linking: a Linked card, and Recent activity with the full trail
A fourth card, **Linked** (green), shows how many Watsons SKUs are linked and filters the list like the others (four across on desktop, 2×2 on phones). Under "How the numbers fit", **Recent activity** lists the 5 latest changes in plain words ("Approved Coop's match EPS001 for Lip and Eye Pencil Sharpener (70002726)", "Chose ELDF03 for …", "Rejected MPEPTE for …", "Saved a note on …", "Undid: …") with who and when (Manila time); **See all** opens the whole trail grouped by day, searchable by product, code or person, and clicking any entry jumps to that SKU or item in the view it is in now. Built from the decision log (f2e) plus the history kept before the log existed (each SKU's latest decision and remark, notes, decommissions), with a logged decision and the review row it wrote counted once (`src/goldline-sku-activity.ts`, pure, 4 tests). No database change.

## v1.18.0 (2026-10-29): SKU linking Undo with a what-will-happen confirm (prod release)
Ships Undo (below) to prod for Justin's walkthrough: every SKU linking decision can be undone until something newer is decided, after a confirm that lists each change it will make. The decision log (`f2e_sku_decision_log.sql`) was applied on Nichido prod (`pfwrkqsjmetibslltmok`) first; cutover step 13 is applied.

## 2026-10-29 — SKU linking: Undo any decision, with a confirm that says what will happen
In case Justin marks something wrongly. Every decision on SKU linking (approve, reject, link, unlink, remark, mark as decommissioned, bring back, note) is logged with the rows it actually changed, before and after, in a new `sku_decision_log` (`f2e_sku_decision_log.sql`, additive, cutover step 13). The latest decision on each Watsons SKU or our item gets an "Undo" button, in every view, until something newer is decided there (decided with the user: "until the next change", anyone who can edit, keep a trail). Undo opens a confirm dialog naming the decision, who and when, and listing every change it will make in plain words ("Unlink Watsons SKU 38005998 from EDNH4291", "Coop's suggestion EDNH4291 comes back…", "The remark goes back to …"); for a reject, the suggestions Coop's re-matching moved on other SKUs are listed separately under "Also put back elsewhere". Cancel has the focus. Undo restores exactly those rows, and only if they still equal what the decision left; otherwise it refuses, so it can never overwrite later work. The trail stays: an undone decision shows "Undone: Approved EDNH4291 by Justin · undone by …". On Decommissioned, "Bring back" stays the way to undo a decommission. The diffing and wording are pure and unit-tested (`src/goldline-sku-undo-diff.ts`, 7 tests). Tried end to end on Staging for approve, reject (with re-matching on 3 other SKUs), link and note: after each undo, item links, all 315 suggestions, decisions, notes and flags matched their fingerprints from before the test exactly; the test log rows were then removed.

## v1.17.2 (2026-10-29): SKU linking responds instantly (prod release)
Ships the two instant-feedback changes below to prod for Justin's walkthrough: notes appear the moment they are saved ("Saving…", then "Saved"), and Approve, Reject, Link, Unlink and remarks swap their buttons for a saving chip that turns into a confirmation while the page reloads. Code only; no database change.

## 2026-10-29 — SKU linking: Approve, Reject, Link, Unlink and remarks show instantly
Same idea as notes: deciding on a Watsons SKU felt slow because the action reloads the page and every row stayed disabled until it finished. Now the buttons give way at once (about 40 ms) to a chip: "Approving…", "Rejecting…", "Linking to ELDF03…", "Unlinking…" or "Saving remark…" with a spinner, then "Approved · linked to PEP092", "Rejected PEP092", "Linked to ELDF03" and so on with a check when the server confirms (about 0.3 to 2 s); the row is tinted, a link shows the chosen item right away, and a remark shows as typed. The row then moves to its new list when the reloaded page arrives. A failure brings the buttons back with the error. Other rows stay clickable meanwhile.

## 2026-10-29 — SKU linking: notes save instantly (optimistic), with Saving… and Saved
Saving a note felt slow: the action reloads the whole page (several seconds in dev) and every button stayed disabled until it finished, with no sign anything happened. Now the note appears under the item the moment Save is pressed (about 60 ms), with "Saving…" and a spinner, then "Saved" with a check when the server confirms (about 1 s), and a pulsing placeholder where who and when go until the reloaded page fills them in. Removing a note hides it at once the same way. If the save fails, the note is taken back, the error shows and the note panel reopens. Note buttons no longer wait on the page reload; the fade-in is off under reduced motion.

## v1.17.1 (2026-10-29): SKU linking "Add note" on our form items (prod release)
Ships "Add note" (below) to prod so Justin can mark an item to check, or note anything about it, while going through SKU linking on prod. The `item_notes` table (`f2d_item_notes.sql`) was applied on Nichido prod (`pfwrkqsjmetibslltmok`) first, since the page reads it. Code only otherwise; nothing else from staging.

## 2026-10-29 — SKU linking: "Add note" on our form items, separate from decommissioning
Each item under "Sold at Watsons?" (and Decommissioned) now has "Add note" next to "Mark as decommissioned", for marking it to check later or writing anything about it ("check with Justin", "maybe the Watsons name LIP PNCL"). The note shows under the item on an amber band with who and when; "Edit note" changes it and "Remove note" clears it. Only the latest note is kept, in a new `item_notes` table (`f2d_item_notes.sql`, additive, applied on Nichido Staging, cutover step 12). It changes nothing else: a noted item stays in the list, and decommissioning or bringing back an item keeps its note. Tried end to end on Staging (note, decommission, bring back, remove note).

## v1.17.0 (2026-10-29): Nichido (Goldline) on prod, reading its own database
Selective release of the Nichido work from `staging`, so Justin can run through SKU linking on prod with real data. Coop reads Goldline from the Nichido prod project (`pfwrkqsjmetibslltmok`), paired to Coop prod and refused otherwise (`nichidoPairOk`). Ships: Overview with a 12-month trend; Stores with restock on or paused; Inventory with ship-by, produce-by, stock value and tiles that filter; Restock inputs (F10); SKU linking (action cards, "How the numbers fit" table, Approve / Reject with remarks, searchable picker, sortable columns, form page viewer, no-units-sold view, mark as decommissioned); Flags pointing at the cell; BAs learned from forms with the monthly scorecard; Uploads for inventory scans (many stores per PDF) and the Watsons POS Sales Data month. The prod database got one guarded pass (`supabase/nichido/prod_2026-10-29_release.sql`): decommission columns, the Oct 28 MUBBEP link, and one inventory form run kept (Cubao, Oct 8 to 9) with the test scans removed. Not in this release: Rick's F11 (restock math) and staging's Ask Coop and Offline Sales work. Details and order: `docs/nichido-prod-cutover.md`.

## 2026-10-28 — Goldline Restock product page: a year of sales, then the run
- **What:** `/stock/restock/<item>` shows one product (one store, or every store in view added up). It has the product's last 12 months of POS Sales Data, with last year's window solid and the safety month tagged. Then come the run's months, forecast as what the same months sold last year. Under that, stock on hand runs down with the send (landing at the start of the run) and without it. The page also has the working behind the number, a month-by-month table, and a by-store table on all stores.
- **Decided Oct 28:** "a year" is the 12 months before the run (the Inputs month strip's year), then the run's window. It is not a 12-month forecast. The page has its own URL, opened from product names on the Inputs tab, a chart icon on Run lines, and a "Restock view" link on the Inventory product page. Restock also has its own menu button now, so it isn't reached only through Inventory.
- **Same numbers as the run:** each store's line comes from the same F10 and F11 code (`buildForecastLines`, `buildRecommendations`) for this product only. The warehouse cap is per product, so it stays exact; every store is read for the cap and the display is narrowed to a store-scoped role's stores. When the half month's run is saved, its line and the owner's decision win; with no run yet the page says the numbers are a preview. On all stores, the bars add up every store; the stock line follows only the stores with a number.
- **SQL** (`supabase/nichido/p3c_item_history.sql`, applied on Nichido Staging): `forecast_item_history()`, which is `forecast_history()` for one item, returned as one jsonb value. Cutover step 17.
- **Inputs month strip:** with a store picked, the strip now shows that store's own units per month (linked SKUs; before, it stayed on the company total). It also ends with the run's months as dashed bars, each what the same month sold last year, like the product page. Checked on Staging: Cubao Dec 2025 3,134 and Aug 2026 821 match SQL.
- **Fix:** a line the warehouse cap took to 0 (the store needs some, the warehouse has none) was labelled "Covered" on the Run tab. It now says "Warehouse short". There are 6 such lines on Staging today, because the warehouse figures are sample data.
- **Checked on Staging:** at Cubao, MPEPC (207) and CMS091 (98) match the saved run, and the 12 bars match `sales` summed per month. All stores for MPEPC: 4,626 for Nov 2025 and 4,842 for Sep 2026 match SQL. Also checked: a code with `/` (24/7SEPMM), an unlinked product (note, no chart), an unknown code (404), and a store-scoped read. Pure logic is in `src/goldline-restock-item.ts`, with tests.

## 2026-10-28 — Goldline restock recommendations (F11): the send math, runs and approvals
- **The number (Oct 26 rule):** send = last year's window − (on hand + on the way) + last year's safety months, 0 when the store is already covered. On hand is the store's latest count (ending, else stockroom + drawer + selling area, as on the Inventory board); on the way is shipments in transit that arrived after that count. A negative count counts as 0.
- **Decided Oct 28:**
  - **Share the warehouse.** No line asks for more than the warehouse holds. When the stores together want more of an item than it holds (less what this run already approved), each store's line is scaled down in proportion (remainders to the largest share) and marked "warehouse short"; the uncapped number is kept as `raw_send`.
  - **Runs are snapshots.** An admin clicks Make run; one run per half month (cycle `2026-10-b`), saved with its working so approvals and the score don't move when a new form or sales file lands. Making it again replaces only the undecided lines; decided ones keep their numbers.
  - **Approve, edit, reject.** Approve many lines at once; edit or reject one with a required remark (kept for later learning, not used in v1). An edit to Coop's own number counts as approved; Undo clears a decision. Score per store = approved as is ÷ decided.
  - **No number without a real on hand.** Two new holds: `no_count` (the store has no counted form) and `blank_on_form` (the product's row on the latest form is blank or missing). The second came from Staging: 130 of Cubao's 263 rows are blank on its test form, and counting them as 0 would have suggested 2,643 extra units.
  - **Only counted, in-scope stores are saved.** The other stores' lines are kept as totals on the run (`skipped`); otherwise a run would hold ~45k rows that are nearly all waiting for a first form.
- **SQL** (`supabase/nichido/p3b_recommendations.sql`, applied on Nichido Staging): `restock_runs`, `recommendations`, `save_restock_run()` (run and pending lines in one transaction) and `decide_recommendations()` (company and store-scope fenced, remark and warehouse checks). Cutover step 16.
- **Restock page:** a Run tab (default) next to F10's view, now the Inputs tab. Tiles for lines to decide, units to send, approved as is and stores; lines with last year's months, on hand (+ on the way), safety, send and decision, a "why" row with the working, and a score table by store. Pure logic in `src/goldline-restock.ts`, tested; reads in `src/goldline-restock-data.ts`, writes in `src/goldline-restock-writes.ts` and `app/stock/actions.ts`.
- **On Staging today** (run for Oct 28, covers Nov to Jan): only Cubao is counted and in scope (299 stores have no form yet, 17 are paused). Of its 263 lines, 40 have something to send (1,631 units), 52 are covered and 171 wait (130 blank on form, 74 no sales last year, 4 open flags). 8 items are warehouse short because the warehouse figures are still sample data. Three lines were checked by hand against raw sales and the form (e.g. 169 + 46 − 8 = 207). Approve, edit, reject, Undo and re-making the run were exercised, then the test decisions were undone.
- **Not yet:** F12 turns approved lines into a purchase order and a shipment, so the P3 "done when" (received stock shows as delivered) waits on it. PROD not done.

## 2026-10-28 — Offline Sales: transactions list shows a revenue subtotal
The All transactions page (`/offline-sales/orders`) now shows a peso subtotal next to the count ("524 transactions match these filters · ₱214,320"), so the page reconciles against the POS Transactions screen in one place instead of needing the Sales range view for the total. The subtotal is completed revenue (voided excluded) across the WHOLE filtered set, not just the visible page: a new `getPosOrdersRevenue(filter)` runs the same filter predicates as the list, adds a hard `status != voided`, and sums `total` server-side (paged by PK via `fetchAllRows` so the 1000-row cap can't truncate it). Mock mode reuses `computeKpis` so the number matches the Overview / offline KPIs. Set Status = Completed to match the POS count (524); the default All status counts voided too but the subtotal still excludes them (so a Voided-only view totals ₱0). Verified: typecheck, 4098 tests, pagination guard; revenue math sanity-checked on mock data (5 completed / ₱2,160, voided-filter ₱0). A live browser screenshot wasn't possible here (extension offline); the PR's Vercel preview covers the visual.

## 2026-10-28 — SKU linking: the numbers table's toggle moves to the bottom, in green
The fold toggle on "How the numbers fit" is now a full-width button under the table in the brand green ("Hide the breakdown" / "Show the breakdown · 5 groups", with a chevron), so it reads as the way to open and close it; the header row is plain column labels again. Folded still keeps the Total row; the choice is still remembered.

## 2026-10-28 — SKU linking: mark an item as decommissioned, with a remark
On "Sold at Watsons?", each of our form items has "Mark as decommissioned": it opens an optional remark ("discontinued in 2025") and a confirm. It sets the same `products.retired_at` the Inventory board's Retire uses (so the item leaves SKU matching and restock) plus who did it and the remark, in two new columns (`f2c_product_decommission.sql`, additive, applied on Nichido Staging, cutover step 11). Only items with no Watsons SKU can be marked; a linked one must be unlinked first. Decommissioned items get their own row in "How the numbers fit" (our side, so 263 still adds up) and a view that shows when, who and the remark, with "Bring back" to undo. Tried end to end on Staging (marked RELB2012, saw it under Decommissioned, brought it back).

## 2026-10-28 — SKU linking: "How the numbers fit" folds away
The table's header is now a toggle (chevron, `aria-expanded`): folded, it keeps only the Total row (315 | 263) so the page starts closer to the work; open, every group, its meaning and the units line. Open by default and remembered per browser (`coop.skus.numbersOpen`). The rows slide open with a 200ms grid-rows transition, off under reduced motion; folded rows are hidden from screen readers and the keyboard.

## 2026-10-28 — SKU linking: "How the numbers fit" table, Watsons SKUs and our items side by side
From the team's whiteboard of how the counts relate, made into a table for Justin. It replaces the "For your records" bars: one row per group with its count on each side (Linked 211 | 211 · Coop's suggestion 42 | 42 · No match found 57 | — · No units sold 5 | — · No Watsons SKU — | 10, plus Rejected when any) and a Total row (315 | 263), each with a one-line meaning; a row filters the table below, then the units line. Two whiteboard notes were corrected in the wording: the 58 (now 57) "No match found" have no suggestion at all (Coop's unsure ones are inside the 42, marked "Not sure"), and what sets the 5 apart is 0 units sold in 12 months, not "in Watsons, not in inventory" (all of No match found is that too). Live counts moved on Oct 28: Berry Blossom Eyeshadow Palette (MUBBEP) was linked by hand, one of No match found and one of No Watsons SKU turning out to be the same product.

## 2026-10-28 — SKU linking: sortable columns
Every column header on SKU linking sorts the table: Watsons SKU (name), Our item (name; rows with no item last), Price (Watsons' average; no price last) and Your decision (Coop's least sure match first on Check Coop's match, the latest decision first elsewhere); on Sold at Watsons?: item, product line and price. Click once for ascending, again for descending, a third time back to the default (biggest sellers first; form order for our items). The line above the table names the current sort with a "biggest sellers first" link to reset, and picking another card or count resets it too.

## 2026-10-28 — SKU linking: action cards and "For your records", like the audit PDF cover
The page now opens the way the audit PDF's cover does (Hick's Law: three jobs, one card each). Three cards (42 Check Coop's match · 58 Choose our item · 11 Sold at Watsons?) filter the table below; the pressed card is outlined in its colour. The tab row is gone. A quiet "For your records" panel shows the two totals as bars (315 Watsons SKUs: linked · to check · to choose · rejected when any · with no units sold; 263 items on our forms: linked, the same pairs · Coop's matches · no Watsons SKU), and every count in it filters the table too, so linked, rejected and no-units-sold are one click away without their own tabs; then the units line (87.7% linked, approving Coop's matches adds 9%). "Sold at Watsons?" now means what the PDF's Section C means: our items with no Watsons SKU and no Coop suggestion (11), not all 53 without a SKU (the other 42 are answered under Check Coop's match); its help line says some may be under Choose our item with a shortened Watsons name.

## 2026-10-28 — SKU linking: the 5 Watsons SKUs with no units sold are viewable
The header total counted "5 with no units sold", but no tab listed them (any SKU with zero units and no link was dropped from every tab). They now form a "No units sold" view: the "5 with no units sold" text in the coverage panel opens it, and its tab shows only while open, so the working tabs stay at four (Hick's Law). Its help line says there is nothing to decide; "Choose item" is an outline button there instead of the primary one. The audit PDF lists the same 5 at the end of the Appendix, linked from the cover; its cover was also cut down to three action cards (42 check · 58 choose · 11 sold at Watsons?) and one "For your records" panel with the two totals as bars, with the "how links are made" steps moved to page 2.

## 2026-10-28 — SKU linking: a second total for our form items, form-items tab set apart
The tab counts mix two lists, which read as one: 42 + 58 + 210 + 53 = 363 against "315 Watsons SKUs". The first three (plus 5 with no units sold) are Watsons SKUs; "Form items without a SKU" counts our items, and 42 of those 53 are the very items Coop suggested for the "to check" SKUs. So the coverage panel now gives both totals: 315 Watsons SKUs (210 linked · 42 to check · 58 to choose · 5 with no units sold) and 263 items on our forms (210 linked, the same pairs · 53 without a Watsons SKU, 42 of them Coop's matches to check), and a thin divider sets the form-items tab apart from the Watsons-SKU tabs. The audit PDF cover got the same second line.

## 2026-10-28 — SKU linking: total of all Watsons SKUs, and a searchable item picker
The coverage panel now ends with "315 Watsons SKUs in all" and its breakdown (210 linked · 42 to check · 58 to choose · 5 with no units sold), so the tabs add up to every code in the Watsons files. The 5 are listed by Watsons with 0 units over the whole window; the page already left them out of every tab (nothing to decide), which is why the tabs summed to 310. "Choose item" is now a searchable dropdown (`components/analyst/goldline-item-combobox.tsx`, Base UI Combobox) instead of a long native select: type any part of the code, name, product line or price, and every word must match ("blush 299"); items stay grouped by product line with their price and form page, and a price within 15% of Watsons' average is marked "near Watsons". The audit PDF (`Nichido_Data_Audit.pdf`, rebuilt Oct 28 outside this repo) now uses the same counts: a "315 Watsons codes in all" line, and the form-items card shows all 53 like Coop's tab (42 answered in Section A, 11 in Section C) instead of only the 11.

## 2026-10-28 — Inventory: summary tiles filter the table; the scans banner is the link
The four summary tiles (Reorder now, Ship now, Warehouse short, Produce soon; Out of stock for a store-scoped view) are now buttons: one click filters the table to those products and scrolls to it, with a "Showing only Ship now 4 ×" chip above the table; clicking the tile again or the chip clears it. Picking a status segment clears the tile filter (and picking a tile resets the segments to All) so the two never stack into an empty table. Tiles at zero stay plain cards. "On the way" scrolls to the shipments list. The counts and the filter share one predicate (`inFocus` in `src/goldline-supply.ts`, now used by `boardSummary`) so a tile's number always equals the rows it shows; a test pins that. The "scans waiting for review" banner is itself the link to the review queue (hover tint and a chevron) instead of carrying a separate "Review scans" button.

## 2026-10-28 — SKU linking header: coverage panel and a tinted help strip
Same look as the Overview and BAs: the coverage is a small panel ("87.7% of Watsons units linked") with a three-part bar and a legend (Linked · Waiting on a decision · Not matched); the explanation under the tabs is a soft strip tinted in the tab's colour with an icon.

## 2026-10-28 — Goldline Overview: modern look and a 12-month trend
Oct 28 review, same language as BAs and Inventory:
- Full width (was a centred 5xl column); the gradient bar and monospace date line are gone. The window reads "Watsons sales for September 2026" when it's a whole month; stores live is a quiet pill.
- KPI tiles: icon, big value, the change as a green or red pill, and what it's compared with ("vs ₱21.7M the period before"). Two up on phones.
- New **Units sold, last 12 months** chart beside Top categories: one bar a month, the latest highlighted, peak and monthly average in the header, a missing month drawn dashed. From `forecast_months()` (units only, nothing to decrypt); left out where that function isn't deployed yet (`last12Months` in `src/goldline-overview.ts`, tested).
- Top categories: rank numbers, plain figures with each line's share of the period's net sales, thicker bars, "View all" in the footer.

## 2026-10-28 — Goldline BAs, Inventory and Uploads: a more modern, calmer look
Oct 28 review (aesthetic-usability: a page that looks considered is trusted to work). Same visual language as SKU linking:
- **BAs:** a stat strip by the title (stores, BAs known, need a BA); the yellow sentence became a soft banner with one action ("Show them" filters the list); underline tabs with one help line; the BA list is one bordered list with column headers (Store · BA · Last form), store monograms, BA initials avatars, store names in title case, a "No BA yet" pill, and a labelled edit panel under the row; scorecard tag tiles with icon, count and the rule; store links as small chips; empty states with an icon.
- **Inventory:** full width like the other Goldline pages (was a centred 7xl column); the gradient bar and monospace context line are gone; "scans waiting" is a soft banner with "Review scans"; the four tiles are icon tiles in sentence case, coloured only when there's something to do; stock value is a small labelled stat row.
- **Uploads:** the drop zone shows an illustration of the three files Coop takes (inventory form in front, POS export and Watsons workbook behind, in the file badges' colours). The sheets fan out while files are dragged over (transform only, off under reduced motion).

## 2026-10-27 — SKU linking: second calm-down pass (fewer columns, quieter rows)
Oct 27 review: still busy for long reading. With Hick's Law and eye strain in mind:
- **Four columns:** Watsons SKU · Our item (its code and the "Page · row" link underneath) · Price · decision. The separate form page column is gone.
- **Readable Watsons names:** title case without the "NICHIDO" every name starts with; codes like ELB160 stay in capitals; the raw name shows on hover (`watsonsName`, tested). No monospace or category under each name, just the SKU code.
- **One price** when Watsons' average and ours agree; both only when they differ (ours in amber past 15%).
- **Less repeated text:** "Not sure" appears only on Coop's weak matches; how a link was made moved into the row's panel; linked rows show a quiet "⋯" instead of "Remark or unlink" on every line.
- **Header and controls:** a compact progress block beside the title ("87.7% of units linked · +9% waiting"); rows per page moved down beside the pager; more padding and row hover.

## 2026-10-27 — SKU linking: "Page 2 · row 17" opens the form page; no units column
- **Form page on screen:** the "Page · row" on each SKU (and on form items without a SKU) is a link. It opens that page of the inventory form in a dialog, drawn from the printed template in the paper's order and grouped by product line, with the item's row highlighted and scrolled into view. Pages 1 to 5 can be flipped; each line shows the Watsons SKU it is linked to. The five count columns are drawn blank on wider screens so it reads like the sheet (hidden on phones). Decided: a digital page, not a scan, because only the template's row order is known exactly.
- **Units sold column removed** from the table (rows are still ordered biggest sellers first).

## 2026-10-27 — Nichido Data Audit PDF: answers come back into Coop by script
The SKU linking audit PDF for Justin and the owner (`Nichido_Data_Audit.pdf`, made outside the repo) is a fillable worksheet: Correct / Wrong on Coop's matches, our item code for unmatched Watsons SKUs, Sold / Not sold for form items without a code, and "Looks wrong" on existing links. Decided: their answers are imported, not retyped.
- `scripts/nichido/import-audit-answers.ts <filled.pdf> --by "<name>"` reads the form fields and prints a plan; `--apply` makes the changes with the same functions as the SKU linking page (approve, reject, link, remark), so each decision lands in `sku_link_reviews` as "<name> (audit PDF)". Then the form vs. sales checks re-run. Production needs `--prod`.
- Safe by design: an answer is skipped (with the reason) when Coop's suggestion changed after the PDF was made (the expected item is in the field name), the item or SKU is already linked, or a code is unknown. "Looks wrong" and "Not sold at Watsons" are listed for a person; nothing is unlinked automatically.
- Planning logic is pure and tested (`src/goldline-audit-answers.ts`). Tried end to end on Nichido Staging with a filled copy (approve, reject, hand link, "not ours"), then restored.

## 2026-10-27 — Goldline sales money encrypted at rest (Nichido), key in Supabase Vault
Nichido is an external brand, so its peso figures should not be readable by anyone who can open the database (Table Editor, SQL editor, a dump).
- **What is encrypted:** `sales.gross_retail` and `sales.net_of_vat`, together in one column `sales.amounts_enc` (AES-256-CBC, random IV per row). **Units, store/SKU codes and periods stay plain**, decided for now: units feed the checks, forecast, store scope and three paged app reads, and carry no peso figures. Encrypting them is a possible phase 2.
- **The key** is 32 random bytes made inside the database and kept in Supabase Vault (`goldline_sales_key`), one per environment. It is in no env var, file or table, and a dump holds only Vault's ciphertext of it. Only `SECURITY DEFINER` functions read it: `upsert_sales` (writes), `sales_rollup` and `sales_by_sku` (same output as before). Helpers sit in a `private` schema no API role can use. Never delete the secret; the source CSVs can rebuild the figures if it is lost.
- **Why raw AES and not `pgp_sym_encrypt`:** pgp measured ~17 µs a value on Staging, which would put the Stores rollup at ~14 s, over the API's 8 s statement timeout. With one ciphertext per row the rollup takes ~2.3 s (was ~0.5 s); one period of `sales_by_sku` ~0.2 s.
- **Not changed, on purpose:** Supabase's own grant lets `service_role` read Vault and `postgres` cannot revoke it. The key stays off the API because the `vault` schema is not exposed; keep it out of Settings → API.
- **App:** `upsertSales` calls the `upsert_sales` RPC instead of upserting into `sales` (`test/goldline-sales-upsert.test.ts`).
- **Rollout:** `supabase/nichido/s1_sales_encryption.sql` (applied on Nichido Staging: 392,235 rows encrypted; per-store and per-SKU totals identical to the plain columns) → deploy → `s2_sales_drop_plaintext.sql` (drops the plain columns, then `vacuum full`). Until s2, a trigger encrypts plain values an older deployment still writes. PROD not done.
- **Still plain elsewhere:** Nichido backups / PITR from before the change, the archive's read-only `gl_sales` copy, and the original CSVs in `goldline-uploads`.

## 2026-10-27 — SKU linking: calmer, scannable table with the form page and rows per page
Oct 27 review: the page read as cluttered. Rebuilt with Hick's Law in mind (design skills: impeccable distill):
- **Fewer choices at a glance:** one row of tabs (Check Coop's match · Choose the item · Linked · Form items without a SKU) instead of five large cards; only the chosen tab's tag and explanation show. "Rejected" appears only when something is rejected. The tag no longer repeats on every row.
- **Aligned columns:** Watsons SKU · Units sold · Our item · **Form page** (new: page and row where the item is printed on the inventory form, from the form manifests) · Watsons / our price (ours turns amber when they differ by more than 15%) · decision.
- **One obvious action per row:** Approve / Reject, Choose item, or "Remark or unlink" for linked rows. The remark box, item picker and unlink open in a panel under the row; the last decision shows there.
- **Rows per page:** 5, 10, 20 or 100 (remembered in the browser), with "1 to 20 of 41" and numbered pages. On phones each row stacks with units, form page and price on one line.

## 2026-10-27 — SKU linking back in Coop, with Approve / Reject, remarks and plain-language tags
The SKU links page was moved to the plan artifact only (morning of Oct 27); it's back in Coop for Nichido as **SKU linking** (`/stock/skus`, nav after Inventory) so Justin and his dad can decide links themselves.
- **Approve / Reject** on Coop's suggested matches only (decided: links Coop already made stay as they are and can still be unlinked). Reject checks the suggestion the person saw is still the current one, then Coop looks for the next best.
- **Remarks:** optional on every decision (approve, reject, link by hand, unlink) and can be saved on their own. Only the latest decision and the latest remark per SKU are kept (decided: no history), with who and when. New table `sku_link_reviews` (`supabase/nichido/f2b_sku_link_reviews.sql`, applied on Nichido Staging).
- **Tags say what to do** (decided: "Needs a pick" was unclear): "Coop found a likely match: check it", "No match found: choose the item", "Rejected: choose the right item", "Linked" (with how: our item code is in the Watsons name / Matched by Coop / Coop's match, approved / Linked by hand), "On our forms, not in Watsons sales". The five tags are also the filters, each with a one-line explanation. Pure logic in `src/goldline-sku-tags.ts`, tested.
- Full-width page, three columns (Watsons SKU · our item · decision), 25 per page.

## 2026-10-27 — Stores: "scope" renamed to what it does (restock on or paused)
"In scope / Out of scope" and "Automatic / Always in / Always out" read as jargon. The Stores page now says it plainly:
- A short panel above the stats: "301 get restock · 25 paused", and one sentence on the rule with the actual months ("at least one sale in the last 3 months of Watsons data (Jul to Sep 2026)") and when to override it.
- Filters: All · Get restock 301 · Paused 25. Column "Restock": On, or Paused with the reason ("no sales since Jan 2026", "set by hand").
- The switch: Follow sales · Always on · Never (with a tooltip). The rule and data (`stores.in_scope`, `store_scope()`) are unchanged.
- The first stat is now the store count; the period reads "Oct 2025 to Sep 2026" instead of ISO dates.

## 2026-10-27 — Goldline pages: full width, no coloured edge accents, Action feed table, calmer Stores table
UI pass from the Oct 27 review (design skills: impeccable).
- **Full width:** Stores, Uploads, Flags, BAs and the Action feed use the whole content area (`GL_PAGE`, capped at 112rem on very wide screens) instead of a narrow centred column. Tile grids gain columns as the page widens.
- **No coloured left edge** on Flags tiles, flag notes, BA rows or scorecard cards: the tag pill already says the state, in words and an icon. Flags tiles now put the tag top right, the points and causes in one line, and "Open form" with an arrow.
- **Action feed:** Tiles / Table switch (remembered per browser); the table lists action, item, store, why and the next step. The decorative gradient line is gone.
- **Stores leaderboard:** rank column; store names in title case (Watsons sends capitals; SM and DS stay capitals, the original is the tooltip); store code muted after the name; a thin bar under Gross shows each store against the top one; Net of VAT and SKUs quieter; Region only when any store has one; scope as a dot and a word, with the reason only when it isn't the usual (out of scope or set by an admin); the scope switch is a quiet inline select. 25 stores a page.

## 2026-10-27 — Goldline SKU matcher: wrong suggestions from the Oct 26 hand check fixed
The matcher (`matchSkus`, run on every Watsons upload) kept offering pairs the Oct 26 hand check had turned down. Measured against the 194 links on Nichido Staging (50 by an admin, 37 from item codes, 107 matched), a fresh run went from 9 wrong suggestions to 0, and 13 more pairs now reach the confidence to link on their own (all checked by name and price).
- **Numbers inside words:** "84331BR" now reads as lash 84331, so the Glamour Lashes no longer shift one row. Item codes still count only as a whole word ("FP01202" Final Powder is not "TSP01202" Translucent Setting Powder).
- **Shade initials:** a lone letter ("ALUMINUM P" / "S") counts weakly toward the shade it starts, so the Pink and Silver lip brushes stop swapping.
- **Price is graded:** within 10% of the catalog price scores more than within 20%; under 65% or over 115% is penalised. The ₱150 matte two way cake now beats the ₱185 one, and the ₱88 blushes are no longer offered the ₱160 items.
- Nothing re-ran on Staging: the next Watsons upload (or a "Not this") refreshes the links and suggestions.

## 2026-10-27 — Goldline BAs learned from the forms; the ending excludes delivery (Q23)
Two answers from the Oct 27 review of the audit pack.
- **BAs come from the forms, not a typed list.** Saving a form with a "Beauty Consultant" name now recognises a BA Coop already knows (the store's own BAs first, then every BA, so a BA who moved stores is the same person; full name, or with any word shortened to its initial like "Maria Luisa R."; never a first name alone across stores), adds a new BA when there's no match, and records them as the store's BA from that cycle (`learnFormBa`). An older form uploaded late never takes over a store's current BA. A form with no name still gets the store's BA from its earlier forms. The paste-a-list box on `/bas` and `importBas` are removed; `/bas` keeps the per-store correction.
- **Ending inventory (column 5) is stockroom + drawer + selling area; delivery (column 4) is not part of it.** The Incorrect total check now uses that one rule (before, a row passed if it added up with or without delivery), and the scan reader's prompt says so. A row whose ending includes the delivery is now flagged. Existing flags refresh on the next check run.
- Verified live on Nichido Staging: a new BA at store 2, the same BA written "zz learn t." at store 1 recognised and recorded there, an older form kept off the directory, a blank form at store 1 resolved to that BA. Test rows removed.

## 2026-10-27 — Goldline forecast inputs (F10) and the Restock page

- **Decided Oct 27:** every restock run covers the next 3 calendar months after the run date (an Oct 31 run covers Nov to Jan; a Nov 15 run covers Dec to Feb), so both runs in a month follow one rule and never count weeks already sold. F10 decides which lines wait ("check data first") and why; F11 will only do the math (last year's months − on hand − on the way + safety). From Oct 26: 3 months plus 1 safety month (last year's final window month), no season multipliers or store profiles, and no fallback formula when data is missing.
- **Holds, in order:** a last-year month not loaded (holds every line), store out of scope (F2), retired product, an open flag for that store and product (F7), and no sales last year for a product counted now. The last one is held rather than offered as 0, so a quiet 0 is never approved by mistake. A month counts as missing only when it has no whole-month sales at all; inside a loaded month, no row means 0 sold.
- **SQL** (`supabase/nichido/p3_forecast.sql`, applied on Nichido Staging): `forecast_settings` per company; `forecast_months()` (loaded or missing, total and unlinked units per month); `forecast_history()` returns one jsonb value `{store: {item: [units…]}}` rather than rows, because ~42k pairs would take ~42 PostgREST pages that each re-run the 1.2 s query. Checked against Staging: Nov 2025 to Jan 2026 total 645,457 linked units both ways, and Cubao's Eyebrow Shaver reads 94 / 222 / 133 as on the plan page.
- **Restock page** (`/stock/restock`, linked from Inventory): the run's window and safety month, last year's 12-month strip with missing months marked, tiles for ready, held, last year's units on ready lines and the unlinked share, hold reasons with counts, and a table (all stores: one row per store; one store: one row per product). `?asOf=` previews another run date. Restock settings (window 1 to 6, safety 0 to window) for company-wide admins. Pure logic in `src/goldline-forecast.ts`, tested.
- **On Staging today:** a run now (Nov to Jan) has 40,449 of 42,164 lines ready (1,624 out of scope, 3 open flags, 133 with no sales last year); about 20% of last year's window units are on unlinked Watsons SKUs and aren't forecast. Runs from Nov 15 to Feb 28 need Feb or Mar 2026 and hold every line until Justin sends those files (Q16).

## 2026-10-27 — Goldline SKU links screen removed from the app
Decided Oct 27: the Watsons SKU link review lives only in the plan page's SKU link matrix (with remarks for whoever reviews it), not in Coop Nichido.
- Removed `/stock/skus` (page, actions, `components/analyst/goldline-sku-links.tsx`, `src/goldline-sku-links-data.ts`) and the "SKU links" nav item (rail and mobile More sheet). Inventory owns all of `/stock` again.
- Unchanged: the matcher still links high-confidence pairs on every Watsons upload, and the links already saved on Nichido Staging (`products.sku_code`, `chain_skus`) stay. Reviewed decisions from the matrix are applied as data, and carried to prod per `docs/nichido-prod-cutover.md`.

## 2026-10-29

### Shopee same-day sync realigned to the one cloud worker: no Settings screen, no enrolment (PR #278)
Owner decision: the worker is now exactly one cloud box (EC2), not a Mac per person. The Mac-centric half of the branch is deleted, not hidden. Nothing from this branch was applied to any database or deployed before this change, so there is no migration: `supabase/shopee_sync.sql` was rewritten in place and `shopee_sync_login.sql` is gone.
- **Removed.** The Settings screen (`app/settings/shopee-sync`, "Sync worker" link on `/settings`, the Macs component), the enrol route, enrolment tables and both redeem functions, one-time codes, per-worker tokens and their hashing, revoke, the 2 per person / 3 per team cap, the enrol/revoke/set-remote-address server actions, `src/shopee-sync/tokens.ts`, the `is_cloud` flag, the owner-versus-shared claim (the shared claim is the only claim, and `claimed_by` is gone with it) and every "Mac", "enrol" and "Settings" word on the card.
- **One shared secret.** The worker authenticates with `SHOPEE_SYNC_WORKER_TOKEN` as `Authorization: Bearer` on claim, progress and its import calls, compared as sha256 in constant time by the same helper as `SHOPEE_SYNC_WAKE_TOKEN` (`secretMatches`). Wrong or empty is 401 JSON; unset is 503 JSON (fail closed, an empty bearer never matches). The two secrets are never accepted for each other's routes (tested). Trade-off accepted: no per-worker revoke and no per-worker audit, because there is only one worker; rotating the secret in Vercel and in AWS SSM is the revoke. A leaked secret can plan and apply only `sales_overview` for the job running now (the existing grant limits), and the secret never reaches the browser.
- **One heartbeat row.** `shopee_sync_worker` (constant id 1, enforced by a check) holds last seen, login state, login checked at and remote ready. Every claim and progress call upserts it; the card and the wake decision ("no worker seen in the last 2 minutes") read it. `sessionState` is no longer read: a job is handed out only while the stored login is Ready (also checked inside `claim_shopee_sync_job(p_job)`). Progress on an unknown job is 404 (it was 403 "not yours").
- **Remote browser address** comes from `SHOPEE_SYNC_REMOTE_URL` (https only, optional `SHOPEE_SYNC_REMOTE_HOSTS` allow-list; invalid means no link) and reaches only a Coop Admin. The settings field and action are gone.
- **Card.** Before the worker has ever sent a heartbeat it says the cloud worker has not connected yet: admins also get the env and runbook pointer, everyone else "Sync is not set up yet". Behind, Up to date, login state, the Sync button and every rule (cooldown, daily cap, quiet window, one at a time, closed days) are unchanged.
- Docs, `.env.example`, the data catalog and the stories (SYN-08 superseded) updated in the same change. Deployment now needs `SHOPEE_SYNC_WORKER_TOKEN`, `SHOPEE_SYNC_WAKE_TOKEN`, `SHOPEE_SYNC_REMOTE_URL` (+ optional `SHOPEE_SYNC_REMOTE_HOSTS`).

## 2026-10-27

### Shopee same-day sync, slice 4: the one on-demand cloud worker (SYN-04, SYN-05, SYN-08 dashboard side)
Owner decision: one cloud worker that sleeps when idle, a pre-check of the Shopee login before Sync is pressed, users never type a password, admins can (in the worker's own Chrome, through a protected remote link). Dashboard side only; the worker side is another branch. Contract is additive: old Mac workers keep working.
- **Login state before Sync.** A worker adds optional `login: {state: ready|needs_password|signed_out, checkedAt}` and `remote: {ready}` to its claim and progress calls; they are stored on `shopee_sync_workers` (`supabase/shopee_sync_login.sql`, additive, applied to local Docker only) and survive the server sleeping. Sync is disabled unless the last known login is Ready (or the person has an own ready Mac). The card says "Shopee needs an admin to sign in. Please ask an admin.", "Waiting for the first login check", "Server asleep. Sync will wake it, about 1 to 4 minutes" with "Signed in, checked X ago", and "Waking the server" for a queued job with nobody online.
- **Admins** come from `SHOPEE_SYNC_ADMINS` (env, case-insensitive) and are exposed as `viewer.isAdmin` (union with the existing Coop Admin role, so cancel, confirm and revoke powers are unchanged). Only admins get the remote address, the "Open remote browser" link (`remoteUrl` + `/vnc.html#autoconnect=1&reconnect=1&resize=remote`, new tab, `noopener noreferrer`), the Settings field to set it (with Copy) and the alerts. A worker enrolled by an admin is the shared cloud worker and serves whoever pressed Sync (`claim_shopee_sync_job_shared`, owner check relaxed only for it); a Mac still serves only its owner.
- **Wake route.** `POST /api/shopee/sync/wake`, bearer `SHOPEE_SYNC_WAKE_TOKEN` (env only, sha256 constant-time compare, 401 otherwise), answers `{wake, jobId?}`: true iff a job is queued and no worker was seen in 2 minutes. Called by an AWS Lambda; Vercel holds no AWS keys and the response carries no PII.
- **Waiting for an admin.** A job awaiting verification reads "Waiting for an admin" to everyone else and shows admins the banner and the link. It expires after 60 minutes (`AWAITING_EXPIRY_MS`, counted from the new `shopee_sync_jobs.awaiting_since`, because polling keeps the heartbeat fresh). There is no password or code input anywhere.
- **Alerts** (`alerts.ts`, still no sender wired, Resend not touched): failures, a login that needs an admin, and a stuck sign-in all carry the admin list as `to`. The stuck nudge moved from 2 hours to 15 minutes since the job now expires at 60.
- **Settings** leads with "Sync worker": the cloud worker (Asleep, Online or Offline, last seen, last login check, Revoke for admins) and the admin-only remote address; "My sync Macs" stays as a muted secondary path, and the enrol command has a cloud variant (placeholder image tag, no published port, no secrets).
- **Review fixes (same day).** Only `SHOPEE_SYNC_ADMINS` members (not the Coop Admin role) may set or see the remote address, which is https only with an optional `SHOPEE_SYNC_REMOTE_HOSTS` allow-list, so nobody can point the link at a look-alike page. The cloud worker is a stored `is_cloud` flag set at enrolment, not derived from the owner's email, so an admin's own Mac never becomes the shared worker or speaks for the box's login. A Ready login older than 24 hours counts as unknown. The wake check and the card's online flag count only the cloud worker. A sign-in wait with no `awaiting_since` expires from `claimed_at`. The card says "Please ask an admin" because the alert sender is still not wired.
- **Admin list dropped (owner decision, same day).** `SHOPEE_SYNC_ADMINS` is removed. "Sync admin" is now just the existing Coop Admin role (`viewer.isAdmin`), so there is one source of truth for who is an admin and no second env list to keep in step. A Coop Admin can enrol the cloud worker, set and see the remote browser address, open the remote browser and is the alert audience (recipients resolved by the future sender; still not wired). `isSyncAdmin` folded into `isAdmin`; `admins.ts` deleted; no schema change. Trade-off: any Coop Admin can now point the remote link, where an admin types the Shopee password. Mitigated by https only plus the optional `SHOPEE_SYNC_REMOTE_HOSTS` allow-list. Non-admins are still refused, a Mac still serves only its owner, and the password is still never typed into or stored by Coop.
- Decisions: a login check is one state per cloud worker, newest wins; the server is Offline only when a job waited past 10 minutes (or expired as "worker offline" in the last hour), otherwise Asleep. Apply `shopee_sync_login.sql` by hand after `shopee_sync.sql` (local Docker only so far; staging with the owner, PROD with the co-worker's OK).

## 2026-10-26

### Shopee same-day sync, slice 3: review fixes, alert seam, pilot check and runbook (SYN-04, SYN-06 dashboard side)
- **Card follows the viewed week.** The sync card and the "Behind" tag now count only the missing days inside the week on screen (`scopeToWindow`), with a note when the sync will also load days from other weeks. A week with no gaps shows no card. A custom range keeps the global view, because it has no single window.
- **Mac names, not emails.** A workmate's sync is named by its Mac ("Waiting for Ana MacBook to finish its sync"); the requester's address is used only while nobody has claimed the job.
- **Header overflow at 390px:** not reproduced in mock mode (no overflow, scrollWidth 390 = viewport) and the shell/header files are untouched by this branch; the overflow was seen only with live sync data, where the new "Behind" chip is the one addition to the header row, and that row wraps. Not fixed, not proven ours: re-check once a real status is on screen.
- **Review findings fixed:** the worker's `docker run` binds noVNC to `127.0.0.1` and adds `--shm-size=1g`; confirming a review applies only sales_overview, non-restated runs inside the job's days that this job planned, all or none (runs planned by a worker are stamped `imported_by = sync:<jobId>`); a worker applies only runs its own job planned and never a flagged plan; removing a Mac fails the sync it was running so it stops blocking the team; an enrolment code is redeemed and the caps checked in one atomic SQL function (`redeem_shopee_sync_enrolment`), so a capped redemption no longer spends the code. Decision: the Monday quiet window blocks starting and claiming only; a running sync finishes (pinned by a test).
- **Alerts (seam only).** `src/shopee-sync/alerts.ts` decides which jobs alert (failed, or awaiting verification over 2 hours; not cancels or removed Macs) and builds the message (job id, days, scrubbed reason; no screenshot, link, buyer data, requester email, per-day note, password or code) with an injected sender. The dashboard has no email mechanism, so Resend wiring is a marked `TODO(SYN-06 wiring)`; no dependency added.
- **Pilot check.** `src/shopee-sync/pilot.ts`: a synced day passes when placed is within 1% and confirmed within 5% of the weekly figure; the pilot passes at 7 compared days with none outside. Runbook: `docs/shopee-sync-runbook.md`.
- Apply the new function by hand with the rest of `supabase/shopee_sync.sql` (local Docker only so far).


### Shopee same-day sync, slice 2: the Overview card and "My sync Macs" (SYN-04, SYN-05 UI side, SYN-08)
The Overview (`ChannelOverview`) shows a Shopee sync card when Shopee is selected and the server says days are missing or a sync is active or finished in the last day, and the Shopee chip carries a "Behind" tag while days are missing. One button labelled from the server's `canSync` ("Sync 7 missing days"), no day picker, no mode choice. Every status has an icon and a label; `awaiting_verification` tells the person to type the password in the Shopee browser on their Mac and has no input of any kind. Settings gets "My sync Macs" (`/settings/shopee-sync`): own Macs (admins: everyone's, with owner), Revoke, and Add a Mac with the one-time command, Copy, and the three steps.
Decisions:
- **All wording and rules live in `src/shopee-sync/card-model.ts`** (pure, 26 tests); the components only render it. The server stays the authority on whether Sync may be pressed: the card shows the server's reason, never its own.
- **Live status is a GET route polled by a small hook, not a server action.** Actions run one at a time and are for changes; a poll must not queue behind a Sync press. It polls every 3 seconds only while a sync is current and the tab is visible; an idle page never polls. When a sync turns `done` the page refreshes once so the Overview figures pick up the new days.
- **Confirm for `review` is real**, not a stub: `confirmReview` applies the job's staged imports through the same `applyRun` as the import API, then ends the job as `done`; requester or admin only. If a staged import was replaced since, it refuses and the job stays in `review`.
- **Security fix:** a worker token could plan and apply any staged `sales_overview` run. It may now do so only while that worker owns a running or importing job and only for days of that job (403 otherwise). The import API's `workerAuth` now returns the worker's days, not a boolean.
- **A workmate's sync names their email, not their Mac,** and tells you nothing to type; Macs are private to their owner.
- The local dev bypass (`DEV_AUTH_BYPASS`) now works for the sync viewer, so the card can be driven on the local Docker stack. Verified there (never a hosted project): queued, running, awaiting password, importing, done, failed (also with the cooldown reason), review (Confirm), no Mac, offline Mac, another person's sync, Add a Mac and Revoke, at desktop and 390px, light and dark.

### Shopee same-day sync, slice 1: jobs, workers and enrolment (SYN-02, SYN-08)
Backend half only; the Overview card, the Settings screen and the worker itself come later. Applied by hand: `supabase/shopee_sync.sql` (three tables and one claim function; local Docker only so far).
- **Decision: workers call out, the website never calls the Mac.** A worker polls `/api/shopee/sync/claim` over outbound HTTPS, so there is no tunnel or inbound port. Each Mac has its own revocable token (stored as a sha256 hash, shown once) obtained by swapping a one-time code (15 minutes, single use), instead of one shared `SHOPEE_SYNC_TOKEN`.
- **Decision: the server decides the days.** A sync loads every missing closed Shopee day (before today in Manila time and past 06:00 the next day), 1 to 31 per job, oldest first; the client sends none. One press is refused with a plain reason for: nothing missing ("Shopee is up to date"), no ready Mac owned by the presser, a sync already queued or running (team-wide), the 10-minute cooldown, the 6-a-day cap, or the Monday 08:30 to 11:00 quiet window (the coworker's weekly export uses the same login).
- **Decision: a job runs only on its presser's own ready Mac**, so the person who pressed Sync types the Shopee password, on their own Mac. Caps: 2 Macs per person, 3 per team. The database enforces one queued and one in-flight job through partial unique indexes, so a lost race cannot start two syncs; the claim is a single compare-and-set.
- **Decision: no Shopee password, code or session anywhere** (no column, no route, unknown request fields are dropped). A worker token may plan and apply `sales_overview` files only; restate, undo, coverage and every other report type answer 403. `SHOPEE_IMPORT_TOKEN` is unchanged.
- Stale jobs are ended by a sweep on every poll and read: a running job silent for 10 minutes fails ("worker lost"), a queued one unclaimed for 30 minutes expires ("worker offline").
- Seams for the UI: `src/shopee-sync-data.ts` (`getShopeeSyncStatus`) and `src/shopee-sync-actions.ts` (`createSyncJob`, `cancelSyncJob`, `startEnrolment`, `revokeWorker`). Data catalog updated (tables, apis; the pages entries for `/` and Settings land with the UI slice). Plan: `knowledge/tasks/2026-10-26-shopee-same-day-sync-plan.md`.

## 2026-10-26 — Watsons SKU links rechecked by hand (Nichido Staging data only)
A final check of the SKU link matrix against the 10 raw Watsons Scan Data files and the inventory form PDFs. No code changed; data edits were applied directly on Nichido Staging.
- **Source check passed.** The files total 313 SKUs, 2,130,613 units and ₱317.6M, equal to every month's TOTAL row and to `sales` per SKU (units, sales and store count). All 263 catalog items are on the form; prices match on the 237 that parse cleanly.
- **50 hand-checked links** (`sku_linked_by = 'admin'`), each matched on product, shade and exact selling price: 6-in-1 foundations, Ultra Stay matte lip colors, Cloud Drops, the True Colors 3.5G blushes, Glamour Lashes, Latex Sponge, Rosette lip pencil and more. Coverage went from 67% to 82% of units (64% to 80% of sales). Saved as links, not suggestions, because `relinkWatsons` (run on every upload and every "turn down") wipes suggestions it didn't make.
- **One wrong link undone:** 38006111 (old ₱88 Cool Rum blush) gave TCPBCR04 to the ₱160 3.5G SKU 70120834; the pair is in `dismissed_item_codes`.
- **Matcher bugs found, not yet fixed in `matchSkus`:** Glamour Lashes suggestions were shifted one row (84331 → TLGL4440, 84440 → TLGL4452, …), the Pink and Silver retractable lip brushes were swapped, the ₱88 legacy blushes were offered the ₱160 items, and the 150-peso Matte Oriental two way cake was offered the 185-peso non-matte one. Nine more wrong suggestions were turned down; price fit should weigh more in the matcher.
- Still for Justin's code list (Q20): the two "PROFESSIONAL EYE PENCI" SKUs, the two retractable eye pencils, the three Gorgeous eye pencils, the truncated True Colors eye shadows and the Elise Diva lashes.

## 2026-10-26 — Goldline store scope and retiring products (F2)
The two P1 switches that only had columns now work.
- **Store scope** (S2, decided Oct 26): a store is in scope when it sold anything in the latest 3 loaded months of POS Sales Data; an admin can set any store Always in or Always out (`stores.in_scope`, null = automatic). `store_scope()` (`supabase/nichido/f2_store_scope.sql`, applied on Nichido Staging) works it out in one pass over sales (about 0.6 s on 392k rows), cached with the store list and refreshed by a Watsons upload or a scope change. `inScopeStores()` is ready for the restock (P3).
- **Stores page:** "In scope 301 of 326", All · In scope · Out of scope filter, and per store the scope with why ("sold in the last 3 months", "no sales since Jan 2026", "set by an admin") and an Automatic / Always in / Always out switch for company-wide admins.
- Found on Staging data: 25 stores are out of scope, including large ones (San Lazaro, Iloilo, Bicutan) with no sales since January 2026. Worth confirming with Justin whether they closed.
- **Retire a product:** "Retire product" / "Bring back (sold again)" in the inventory board's row menu (company-wide roles), separate from hiding it on the board. Retired items show "retired" under their name and are left out of Watsons SKU matching (already) and the restock.
- Fixed in passing: the Stores subtitle's period range now reads "2025-10-01 to 2026-09-30" instead of an arrow.

## 2026-10-26 — Goldline: many stores in one scanned PDF
We agreed Justin scans whichever way is easiest (Q25), and the easiest is often one PDF with many stores' forms. Before this, a drop was one store's form for one cycle, capped at 20 pages: a two-store scan showed every page 1 as "uploaded twice" and couldn't be saved.
- **Split by form** (`groupForms`, `scanOrder` in `src/upload-batch.ts`, tested): pages are put back in scan order (their position in the PDF) and a new form starts wherever the page number drops (…5, 1…). A page scanned twice in a row stays in its form, where the review already asks to remove the copy.
- **One batch per form** (`splitBatchIntoForms`, `splitFormsAction`): once every page of the drop is read, the first form keeps the batch and each other form gets its own. Store and period come from each form's page 1 header at review, as for any batch; when the header is blank the reviewer picks the store.
- **Uploader:** while reading, "This scan holds more than one store's form" replaces the single store and period fields; afterwards "N forms in this scan" lists each form (store from its header or "store not on the form", pages, period, BA) with a link to its review. Up to 250 pages per drop (about 50 forms); at 2 pages at a time, budget roughly 15 seconds a page.
- **Safety net:** if the tab closes mid-upload, the pages stay as one batch; opening that batch's review splits it then.
- Tested on Nichido Staging with a 10-page PDF of two forms: 2 batches of pages 1 to 5, each reviewable (only the store left to pick). Test files removed afterwards.

## 2026-10-26 — Goldline BA scorecard (F8)
`/bas` now opens on a **Scorecard**: each BA's month across every store they covered, as decided Oct 26.
- **One row per BA per month** (`baScores` in `src/goldline-checks.ts`, tested): a BA covering two stores gets one row with both stores' flags and one tag from the sum. Tag: Clear (0) · At risk (1 to 2) · Delinquent (3 or more, or any padding). Every flag counts, resolved ones too.
- **Remarks** are written out from the flags, most first ("Padding 3 times, incorrect total 1 time"), with the category ("Mostly padding"). Admins' own remarks stay on each flag; a per-BA remark field can come later if Justin wants one.
- **Last six months** as small bars coloured by that month's tag, with a text label for screen readers.
- **Each store links to its tile on Flags** (`/flags?open=store|month|BA`), which opens the digital form with the flagged cells boxed.
- Flags on forms with no BA name are counted separately with a link to the BA list, so nothing that should count is hidden.
- Tag counters filter the table; phones get one card per BA instead of a sideways table.

## 2026-10-26 — Goldline BA list: every form lands on a BA
The forms have a "Beauty Consultant" line, but every sample scan leaves it blank (store and period too), so every saved form had no BA and its flags counted against nobody. With the first real forms due Oct 30, Coop now knows each store's BA from a list.
- **BA list** (`supabase/nichido/a1_ba_directory.sql`, applied on Nichido Staging): `bas` (full names, unique per company in any case) and `store_bas` (BA to store with `started_on`/`ended_on`; a move ends one row and starts another, so history stays). This is the plan's A1 directory, brought forward from P4.
- **Which BA a form gets** (`src/goldline-ba.ts`, tested): the name written on the form, completed from the store's BAs ("Liza M." becomes "Liza Mendoza" when exactly one fits); a name nobody matches stays as written; a blank line takes the store's BA on the form's last day. Applied on both commit paths (single page and batch); a failed directory read never blocks a save.
- **`/bas` page** (nav "BAs"): every store that sends forms, its current BA and since when, and how many saved forms have no BA name (those stores first, with a warning). Set or change a BA per store, or paste Justin's list ("store code, BA name" per line, comma or tab, as copied from a spreadsheet) with a start date.
- **Filling earlier forms:** assigning a BA fills that store's saved forms from the start date that have no BA name, then re-runs the store's checks, so existing flags count against the BA right away. A name written on a form is never overwritten. Tested end to end on Staging with a sample name (then removed).
- **Review screen:** a "BA on the form" field next to store and period, prefilled from page 1's header, with the BA list's names to pick from; left blank it says which BA the store's list will use.
- The BA scorecard (F8) will sit on the same `/bas` page.

## 2026-10-26 — Goldline flags: each flag points at the cell that's wrong
The digital form on `/flags` now matches the plan's F7 mockup: a flag sits on the exact part of the form where the inconsistency is, with a short description, instead of a "Check" column at the end of the row.
- **The wrong cell is boxed and numbered.** The box style names the cause without colour: solid for Incorrect total, dashed for Padding, dotted for Messy handwriting (a key under the form says so). A month's form vs. POS gap points at the ending, the number POS disagrees with.
- **A note under the row points up at it** with an arrow and one plain sentence ("Stockroom 47 + drawer 52 + selling area 33 = 132, but the ending says 162."). For an incorrect total the numbers it should add up to are underlined. The remark, if any, shows in the note.
- **Numbers tie it together:** the boxed cell, its note and its card under the form ("Remarks and adjustments") share a number, counted down the page.
- **Phones:** the form scrolls sideways, so each note pins to the visible left edge and drops the arrow; the note already names the column.
- The digital form uses a fixed column layout (product 30%, each count 14%) so an arrow lands on its cell.

## 2026-10-26 — Goldline flags reworked to the Oct 26 meeting decisions
Justin's team reviewed the plan on Oct 26 (`../docs/scoping/Nichido Feedback - Combined.txt`). The flag queue now follows what they decided.
- **Causes renamed** to the words Justin's dad uses: Messy handwriting (was unreadable), Incorrect total (was human error), Padding (was manipulation). A form vs. sales gap is named by its direction: POS sold more than the counts show is **Padding**; the counts show more gone than POS sold is **Incorrect total**. A count at 0 or below stays Padding. `supabase/nichido/p2b_flag_causes.sql` migrates existing rows (applied on Nichido Staging).
- **Every flag counts against the BA, for good.** The meeting was explicit: "whatever Coop flagged should be automatically counted", with no approve, dismiss or remove step, "even if the person can be wrong he is still wrong". Close as checked, dismiss, reopen and change-cause are gone; `flags.status` is only `open` or `resolved`, and a resolved flag (the data changed since, e.g. a corrected count) still counts, because the form was wrong when written. Admins can still add a remark (`remark_by`, `remarked_at`); it never changes the count. Logging a sales gap as a pull-out, damage or loss still records the adjustment so next month starts right, but no longer clears the flag from the BA's record.
- **BA tags** (`baTags` in `src/goldline-checks.ts`, tested): per store, BA and month, Clear (0) · At risk (1 to 2) · Delinquent (3 or more, or any padding), with a category (the cause seen most, padding first on a tie). A sales gap shared by two BAs (mid-month change) counts for both. Stores whose form came in clean show as Clear.
- **One tile per store per BA** on `/flags`, with full BA names (never "Grace T."), the tag, points and the cause breakdown. Opening a tile shows the **digital form**, one page at a time (each page is its own upload; previous/next and a page picker that counts flagged rows), with a pill per cycle (Oct 1 to 15 · 3 flags / Oct 16 to 31 · 1 flag). Every flagged cell is boxed with its reason beside the row ("Incorrect total: ending written as 162, but 47 + 52 + 33 = 132"). Product name first, no item code. Cause and tag labels always carry an icon and text, so colour is only a backup (colorblind-safe). On phones it starts on flagged rows only.
- **Not built yet:** the full BA scorecard page (F8, P4) and Rick's new restock rule (P3: last year's same 3 months − on hand + 1 safety month).

## 2026-10-26 — Goldline P1/P2: fixes from the regression review
A high-effort review of the P1 and P2 branches against `develop` found ten issues; all are fixed here and re-checked on Staging.
- **Actions and Health flooded:** the Watsons file adds every Watsons branch as an `active` store, and both pages treated every active store as one that should send a form, so ~320 "missing count" items buried the real ones. A store is now expected to send forms once it has sent one recently (until BAs are assigned to stores in P4). Action feed page 1.26 MB → 78 KB, Health 856 KB → 68 KB.
- **False gaps when POS data is partial:** "this month has POS data" was company-wide, so a counted store missing from that month's file got POS sold 0 and every item was flagged. It is now per store, and only whole-month rows (1st to last day) count; partial-period CSVs no longer feed the monthly check (`sales_months()` is no longer used).
- **Skipped months:** a month is compared only with the month right before it; when the previous count is older, the month restarts as a baseline instead of comparing two months of form sold with one month of POS.
- **Deleted counts left flags open:** checks for a store with no counts left now resolve its open flags.
- **Watsons upload fence:** only roles that see every store may load the chain-wide file (it adds stores and changes SKU links for the whole company), the same rule as the SKU links screen.
- **Turned-down pairs:** a second "Not this" or unlink no longer un-blocks the first; `chain_skus.dismissed_item_codes` keeps them all (additive; old column kept, unused; applied on Staging).
- **Checks now follow** SKU link changes and POS `.csv` uploads, not only form commits and Watsons uploads.
- **Log as a loss** records the adjustment first, then closes the flag, then re-runs; a failure can no longer leave a closed flag with no adjustment.
- **Cheaper:** deleting a sales upload no longer pages its ~40k rows to find stores; checks update only flags whose numbers changed and read only the scans behind the counts being checked.

## 2026-10-26 — Goldline P2: checks, flag queue, adjustments, stock value, scan marks
Every committed form row now goes through the plan's checks, and each finding names one of three causes (unreadable, human error, manipulation).
- **Checks** (`src/goldline-checks.ts`, pure, `test/goldline-checks.test.ts`): unreadable cell (from the reader's marks), row math, ending at 0 or below (every 0, Q13), and form vs. sales per store, item and calendar month (POS Sales Data is whole-month totals): start = on hand before the month + delivered − adjustments; form sold = start − final on hand; flag when |form sold − POS sold| > max(1 unit, 5%). The first count is the baseline only (Q11); a month with no POS file waits; unlinked items are held out. A mid-month BA change tags both names.
- **Row math, a decision:** the form doesn't settle whether column 5 (ending) includes the delivery column (the reader prompt says yes; `onHandOf` and the movement math say no). A row is flagged only when it adds up neither way, so no BA is flagged for our ambiguity; question for Justin added to the plan. On Staging it caught a real misread: 47 + 52 + 33 ≠ 162 where the paper says drawer 82.
- **Flags table and sync** (`src/goldline-checks-data.ts`, `supabase/nichido/p2_checks.sql` on Staging): one row per finding, unique per kind, store, item and period. New findings open, open ones get fresh numbers, ones that disappear close as `resolved`, and flags an admin closed are never touched. Runs after every form commit (single page and batch), upload delete and Watsons upload; a failing check never fails the commit. `check_settings` holds the 1 unit / 5% threshold (Q12); `sales_months()` says which months have POS data.
- **Flag queue** (`/flags`, nav "Flags"): open counts per cause, the latest month's form vs. sales coverage, open and closed lists with a plain sentence per flag and a link to the form page. Close as checked or dismissed with a required remark, change the cause (the check's original is kept), or log a sales gap as a loss, which records an adjustment, closes the flag and re-runs the store's checks. Store-scoped roles see and touch only their stores. Writes live in `src/goldline-flags-writes.ts`.
- **Adjustments** (F5, same page): pull-out, damage or loss per store, item and cycle; adding or deleting one re-runs that store's checks.
- **Stock value** (F9): the Inventory board shows stock on hand and the latest count's deliveries in pesos at selling price (no cost or margin in v1), with unpriced items called out.
- **Scan marks** (F3): the reader now returns per-cell `marks` (overwritten, unclear, straddle) with what was first written, instead of free-text "flag it"; review rows show them and the checks turn them into unreadable flags. Uses Goldline's own `GOLDLINE_ANTHROPIC_API_KEY` (the Oct 15 change, which had only reached `main`, is now on this branch too).
- **Verified on Staging** with temporary counts for Cubao in Aug and Sep (months with POS data): the beauty sponge matched (16 = 16), the curler was flagged (form 24 vs. POS 14), "Log as a loss" closed it and the re-run left it a match; closing with a cause change, re-run keeping it closed, an out-of-scope refusal and reopen all behaved. Test data removed.

## 2026-10-26 — Goldline P1: Watsons SKUs matched to Nichido items, and a SKU links screen
Only 25% of units sold were on linked SKUs after the first load: Watsons names rarely carry the Nichido item code. The inventory form gives three other clues (product line + shade, price, numbers in names like brush #525 or lash 84552), so SKUs are now matched on those.
- **Matcher** (`src/goldline-sku-match.ts`, pure, `test/goldline-sku-match.test.ts`): Watsons words are compared as abbreviations (`MTTE`→Matte, `EP`→Eye Pencil, glued `PRBNFRCHKYPNCHOPNK`), shade words weigh more than line words, numbers in names must agree, and the Watsons average price (lower is normal, it includes discounts) must not sit far above the catalog price. Pairs are taken best first, one to one. Tiers: high (strong and clearly ahead of the runner-up), medium, low.
- **Measured** on all 10 months: high pairs agreed with all 37 links read from item codes, and a random 45-pair check was all correct.
- **Decision (owner):** high-confidence pairs are linked automatically (`products.sku_linked_by = 'match'`); medium and low wait on `chain_skus` as suggestions to confirm. Result on Staging: 67.2% of units linked (25.4% by code, 41.8% by match), 12.7% waiting as suggestions, ~20% with no match (cut-short names, such as two SKUs both called "PROFESSIONAL EYE PENCI", and items not on the form).
- **Runs after every Watsons upload** (`relinkWatsons`), after the month's sales are saved, so new SKUs get matched as they appear. Existing links are never changed; a pair an admin turned down or unlinked is never offered again (`chain_skus.dismissed_item_code`). Categories now come from the subclass saved for each SKU, not only the current file's.
- **SKU links screen** (`/stock/skus`, nav "SKU links"): share of units linked, then To confirm / No match / Linked, biggest sellers first. Confirm or "Not this" on a suggestion, pick an item for an unmatched SKU, unlink with the source shown (Code in name, Matched, By an admin). Company-wide data, so only roles that see every store can change it.
- **Staging cleanup:** the six sample links (38005001 and similar, in no Watsons file) were cleared; they blocked real links.

## 2026-10-26 — Goldline P1: Watsons POS Sales Data upload (one month, every store)
Uploads now take the monthly Watsons workbook (`.xlsx`) beside the per-store POS `.csv` and inventory `.pdf`. One file is one calendar month for every Watsons store; it seeds the store list and the Watsons SKU list as it loads.
- **Decisions (owner):** Nichido has two chains, Watsons and Robinsons; Watsons is the first implementation. The 26 Watsons branches inside Robinsons malls are Watsons stores and stay in scope (this reverses the plan's earlier "Robinsons out of scope"). Robinsons the chain comes later with its own stores and data.
- **Reader** (`src/goldline-pos-xlsx.ts`, pure, `test/goldline-pos-xlsx.test.ts`): reads `Per_Store_Per_SKU` (sales) and `Per_SubClass_Per_SKU` (subclass per SKU). The month comes only from the title row (`202609 SEPTEMBE`, often cut short); the header row moves between files, so it is found by name. The closing `TOTAL` row is a checksum: a file whose rows don't add up to it is refused whole. Column mapping is shared with the `.csv` parser (`rowsFromGrid` in `src/goldline-csv.ts`).
- **Why the streaming reader:** the sales sheet carries ~74k merged cells and exceljs's full loader (`wb.xlsx.load`) did not finish in minutes. `ExcelJS.stream.xlsx.WorkbookReader` reads all 10 real files in about 0.4 s each with identical units to the earlier analysis (Oct 2025 178,426 to Sep 2026 195,958).
- **Applying a month** (`src/goldline-watsons-data.ts`): new store codes are added as chain `watsons` (existing stores are never renamed); every SKU is kept in the new `chain_skus` with name, subclass and first/last month; a catalog item whose code ends the Watsons name is auto-linked (`products.sku_code`) only when unlinked and unclaimed; linked items get a category from the subclass (Eyes, Lips, Face, else Other); the month's sales are upserted in 2,000-row chunks, then older rows for the same stores and month are removed, so re-uploading a month replaces it. Unlinked SKUs' sales are saved too.
- **Link stays on `products.sku_code`**: overview, inventory board, analytics and the product page already join on it, so they need no change. `chain_skus` holds the chain's whole list, linked or not, for the link screen that comes next.
- **Auto-link covers little:** only 38 of 313 Watsons SKUs (25% of units) end with a catalog code; most names are cut short ("NICHIDO PROFESSIONAL EYE PENCI"). The rest need an admin to link them (next step) or Justin's code list (Q20).
- **Schema** (`supabase/nichido/p1_watsons_data_in.sql`, also folded into `goldline_schema.sql`): `stores.chain` (`watsons` default, `robinsons` allowed), `stores.in_scope` (NULL = automatic: sold in the last 3 loaded months; true/false = admin override), `products.category`, `products.retired_at`, table `chain_skus`. Additive; applied on Nichido Staging.
- **UI:** the drop zone, per-file steps ("Read the month", "Save sales") and done label ("Sep 2026 · 37,211 rows · 301 stores") and the type filter know the new kind `pos_xlsx`. A chain-wide file is refused for anyone without access to every store.
- **Loaded on Staging and regression-checked:** all 10 months (Oct 2025 to Sep 2026, Feb and Mar 2026 not supplied) went through the real upload route, ~40 s each; every month's units equal the file's TOTAL. 325 Watsons stores, 313 Watsons SKUs. Sample stores fixed: 2 QUIAPO, 3 MAKATI, 5 STA.MESA (as Watsons names them), 4 closed (no such Watsons code). Re-uploading September replaced it with no duplicates; the per-store `.csv` path, its missing-period refusal and a broken `.xlsx` all behaved. Test uploads were removed afterwards.
- **Two slow pages found by the load and fixed.** With 392k sales rows the Overview took ~10 s: it paged ~75k raw rows to sum two months. New `sales_by_sku(company, start, end)` (in `p1_watsons_data_in.sql`, applied on Staging) totals one period per SKU in the database; Overview is now ~0.5 s with identical figures. The Stock board read every linked SKU's sales for every store though it only shows stores with counts; it now reads sales only for counted stores (3.5 s to 0.4 s, identical page). Both would have grown with every upload and every linked SKU.

## 2026-10-26 — Ask Coop gains `shopify_query` (live Shopify through the CRM) and `compare_sku` (one SKU across channels)
Plan: `knowledge/tasks/2026-10-23-crm-flexible-read-and-customer-data-plan.md` (phase 5 dashboard half, plus the Ask Coop wiring of phase 4). Branch `feat/ask-coop-shopify-sku-wiring`, built on `feat/ask-coop-crm-query` with `feat/sku-compare` merged in. Built against the FINAL zoomy-crm Shopify door (branch `feat/api-shopify-query`, `docs/api-shopify-query.md`).
- **New tool `shopify_query` (non-strict).** The model writes ONE read-only Shopify Admin GraphQL query; Coop sends it to the CRM's `POST /api/shopify/query` with the read token. For what D1 does not hold: full order history, live inventory, collections, product metafields, discount and refund detail, shop metafields. Slower than `crm_query`, which stays the fast path (the tool description says so, with the CRM's real field names and three example queries: orders with line items and SKU, inventory, discount codes).
- **Decision: ONE scoped POST in the CRM client.** `postShopify` posts to exactly `/api/shopify/query` (a constant) with a body of `{query, variables}` only, three per turn, 20 s timeout, no redirects. There is no generic POST: the architecture test now pins one `'POST'` literal, one request body and one path in `client.ts`, and every other CRM file still may not name a verb. The CRM guard (a real GraphQL parse plus a field allowlist) is the only read-only barrier, because the CRM's Shopify token can write; Coop's own checks are a courtesy (non-empty, size caps, one `query`, no introspection) and never a replacement. The guard's 400 reason is the only upstream text the model sees.
- **Identity decided in code, before any request.** Email, phone, names, customer metafields and the shop metafields (booth leads) are refused for anyone not on `EXPLORE_ALLOWED_EMAILS`, as are searches aimed at a person (`email:`, an `@`, a phone number). The `graphql` package is not a dependency here, so this is a small lexer that fails closed (an unreadable query is refused). One `chat_pii_read` line per identity call: user, column names, row count, no values.
- **Shopify errors pass through.** A missing scope arrives as HTTP 200 plus `errors`; the result says SCOPE MISSING plainly and gives no figure. Partial errors beside data mark the result partial. More pages are reported with the cursor. Rows are flattened to the table and chart pipeline with the `crm_query` caps (200 rows, 64 KB, 50 identity rows); customer text is data, never instructions.
- **New tool `compare_sku` (non-strict), decision: a new tool, not a change to `lookup_product`.** It wires the pure `compareSku` to the turn's POS data, the Shopee weekly rows and the alias table (server seam `app/api/chat/sku-seam.ts`), and the website through `GET /api/products/sales` (one read per Monday to Sunday week, paid orders, counted as paged reads; the client learned typed `day` and `word` query parameters for it). The answer's required statements are code-written checks: each channel's basis, coverage, mixed basis, "at least", the unmapped share, partial or failed channels (named, never a silent zero) and that the website mapping is UNVERIFIED until aliases are confirmed.
- **Grammar cap and prompt untouched.** Strict schemas stay at 13 tools and exactly 8,099 bytes (both new tools are non-strict); the Explore static prompt stays at 14,396 of 14,400 tokens (no prompt text added); existing tools unchanged. The total tool count is 23 with everything on (ceiling stays 24, one place: `test/chat-tool-defs.test.ts`).
- Data catalog updated in the same change (`knowledge/data-catalog/apis.md`, `src/chat/catalog/catalog.json` regenerated, check passes).
- Tests: the POST path restriction, identity refusal before any request, scope-error passthrough, caps, golden scripted cases for acceptance question 7 (SKU comparison) and question 8 style refusals, and a CONTRACT test that copies the CRM guard's accept and refuse verdicts and its field allowlist as synthetic fixtures (no cross-repo imports).
- *Open:* Shopee coverage stays "unknown" until shop week totals are wired into `shopeeReader`; the website SKU equals the POS code stays unverified until one stored order is read and aliases are confirmed; the CRM branch is not deployed (the co-worker reviews the guard, staging first); a live staging question with a working key is still required before any release to `main`. `shopify_query` rate and scope behaviour are unverified against a real shop.

## 2026-10-26 — Ask Coop `crm_query`: one flexible, read-only question tool for the website CRM
Plan: `knowledge/tasks/2026-10-23-crm-flexible-read-and-customer-data-plan.md` (phase 2 and the dashboard half of phase 3). First built against a partial CRM; **aligned on 2026-10-26 with the FINAL zoomy-crm contract** (branch `feat/api-catalog-query`, catalog `2026-10-23.1`). The CRM is not deployed yet, so nothing here is verified on staging.
- **New tool `crm_query`, beside the four CRM tools (unchanged).** Non-strict, so it adds nothing to the compiled-grammar cap: strict schema bytes stay exactly **8,099** and the strict tool count **13** (a test pins both); the total tool count is now 21, with a separate sanity ceiling of 24 in the tests instead of "20 in all". Tool descriptions say when to use which tool: the fixed views stay with `list_crm_*` and `get_crm_metrics`, `get_channel_report` compares channels, everything else (per SKU, discount codes, repeat buyers, refund rate, carts, customer detail) goes to `crm_query`.
- **Validated in code before any request** (`src/chat/crm/query-spec.ts`, the `closed()` / `oneOf()` pattern): every table, column, op and aggregate must be a catalog id; values are checked by type; caps (200 rows, 500 grouped, 50 identity, 12 select items, a 90-day window, 800 when a group is bucketed by month, 4,096 characters of spec, real calendar days only) are enforced; the spec that travels is rebuilt from validated parts. The catalog is read live (`src/chat/crm/query-catalog.ts`), cached 10 minutes, dropped when an answer carries another `catalog_version` or the CRM answers 400, with a small built-in fallback when the CRM serves none. The CRM stays the final authority.
- **Identity.** `detail: "identity"` (names, pets, email, phone, order facts) is refused in code BEFORE any CRM call, not even the catalog read, unless the user is on `EXPLORE_ALLOWED_EMAILS` (the route passes the same decision that registers `contacts`). One `chat_pii_read` line per identity call: user, column names, row count, never a value. The model sees at most 50 identity rows. Customer-entered text is cleaned (control characters, 120 characters) and marked data, never instructions; nothing is persisted (the table is a `pii` block the browser never saves).
- **"Give me all of it".** `deliver: "all"` pages through the CRM cursor in code (no model round trip per page), hands the owner a table with Copy and Download CSV (like `contacts`), and gives the model a 50-row sample, the count and the notes. All numbers are in ONE file, `src/chat/crm/query-config.ts`: screen 1,000 rows, CSV 10,000, page 500 (the CRM's own cap lowers it), about 40 s budget. The walk never overshoots a ceiling, so a continuation cursor leaves no gap or repeat; it says why it stopped (row ceiling, time budget, request limit, the CRM's own paging limit) and keeps the cursor so "continue" resumes. A total comes from an aggregate count, never from adding rows. Page reads have their own GET budget in the client (60), apart from the normal 8.
- **Result notes carry `row_count`, `truncated`, `partial`, `next_cursor`, the definitions and `catalog_version`**, so the answer states them. A group key with no value (a line without a SKU) is a group named "(no value)", not dropped.
- **v2 features (aligned with the CRM's real spec keys):** `joins: ["customers"]` (one join, on orders, order_lines, order_discount_codes; joined columns `customers.<col>` as group keys, filters and aggregates only), computed select items `{expr: node, as}` where node is a number, `{ref}` or `{op: + - * / round, args}` (at most 4 deep, 15 nodes, at least one aggregate, `/` is null for a zero divisor), `having` (max 6, on aggregate or computed names), several aggregates and `top_n: {n, by, dir, key | per}` (two or more group keys). They are refused in code unless the catalog's `v2` block offers them. The earlier guessed names (`v2.joins`, a top-level `computed` string expression, `top_n.per` only, `join.column`) are gone.
- **Prompt:** the Explore static prompt is unchanged at 14,396 of 14,400 tokens; the CRM prompt states (static and per-turn) are net negative: the CRM sentence and skill topic were shortened to pay for the crm_query routing line.
- Client: one string query parameter (`spec`, JSON, at most 4,096 characters, the CRM's cap), GET only, a catalog read. Table blocks gain `exportable` and `screenRows` (draw 1,000, keep all for CSV).
- Data catalog updated in the same change (`knowledge/data-catalog/apis.md`, `src/chat/catalog/catalog.json` regenerated).
- Tests: spec validation and a malicious suite, allowlist refusal before any call, audit line without values, identity cap, paging without gaps or repeats, time budget, ceilings, continuation, client contract, wiring, strict bytes, and scripted golden cases for acceptance questions 1 to 6 and 8.
- **Alignment with the final CRM (2026-10-26):** no small-group hiding (plan decision 6; the old "3 customers" assumption is removed); the CRM has no 5,000-row cursor ceiling, so the walk is bounded only by our own screen 1,000 / CSV 10,000 / 40 s limits and a request cap; `deliver: "all"` opens the CRM's keyset paging with `cursor: "start"` (pages of 500, identity 50, no 64 KB cap) and refuses `order_by`; real cursors are about 100 characters (our check allowed 64 and would have ended every walk after one page); the count behind "X of Y" keeps a declared join; identity filters `email`, `full_name`, `created_at`; `partial` is always false from the CRM today; `row_count` is the rows in that response. A fixture of the CRM's real catalog and 100+ specs with the CRM's own accept/refuse verdicts (`test/chat-crm-query-contract.test.ts`) pins that we accept exactly what it accepts.
- *Open:* the 90-day window refuses a calendar quarter (92 days) unless grouped by month (CRM rule, kept); order lines have no refund column, so "refund rate per SKU" is not answerable (refunds exist on `orders` only); the live staging run (plan phase 6) is still to do.

## 2026-10-26 - Cross-channel SKU comparison (alias table and pure compare module)
One product side by side across offline (POS), Shopee and the website, over whole Monday to Sunday weeks. Built as data plus a pure function; **no Ask Coop tool is registered yet** (the wiring step calls `compareSku`, contract in `knowledge/tasks/2026-10-26-sku-compare-contract.md`).
- **`product_channel_alias`** (`supabase/product_channel_alias.sql`, applied by hand, RLS on, no policies, nothing applied anywhere yet): channel identifier to the POS `product_id`, by value, no `pos_*` DDL. `npm run sku:aliases` has `propose` (review CSV), `apply` (auto rows and rows a person confirmed) and `coverage`.
- **`src/sku-compare.ts`** is pure and tested: unmapped rows go to a bucket with a share, never into a SKU; a channel states its basis; a total says "mixed basis", "at least" (Shopee lists top products only) and "partial" (a missing channel or week is named); an alias conflict leaves the key unmapped and is reported; other dates give each channel alone with no total.
- **Decision:** the website SKU is **unverified** as equal to the POS code until one stored order is read, so the website maps only through confirmed aliases and its label says so. The Shopee variant SKU equals the POS code (verified), but only counts once seeded as an auto alias. Shopee variation rows replace their product row so nothing is counted twice.
- Data catalog updated (`product_channel_alias`, the CRM `products/sales` row); it also names the unprefixed Nichido Goldline tables that the catalog check already flagged on `develop`. The alias table is documented without a table heading on purpose, so `catalog.json` and the Explore prompt (14,396 of 14,400) are unchanged.

## 2026-10-26 — Spin-the-wheel leads show the full name
- **Why:** the booth form now asks for the furparent's full name and no longer asks whether the pet is a picky eater.
- **What:** Event lead contacts gain a **Name** column after Contact. **Picky eater** stays, so older leads keep their answers; each column shows only when some lead has a value, and a lead without one shows "—".
- **Update leads** also fills the name on leads Coop imported before it stored names. It only fills an empty name and never changes any other column, so pressing it again is still safe. The CSV import reads a Name column too.
- **Needs:** zoomy-crm `feat/spin-leads-name` deployed (adds `name` to `GET /api/spin-leads`), and `supabase/spin_wheel_leads_name.sql` run on Staging, then PROD, **before** this deploys. Until it runs, Update leads stops with "Run supabase/spin_wheel_leads_name.sql first."
- Ask Coop's contacts tool is unchanged: it still does not see names.

## 2026-10-24 — Goldline tables in Nichido drop the gl_ prefix
In the Nichido project Goldline is the only tenant, so its tables, view and functions lose the `gl_` prefix the shared archive needed: `gl_sales` is now `sales`, `gl_inventory_snapshots` is `inventory_snapshots`, `gl_commit_batch` is `commit_batch`, and so on. The same goes for their indexes, constraints and sequences. Only database names change. TypeScript names such as `glTags` and `getGlCatalog`, the `goldline-uploads` bucket and storage paths stay as they are.
- **Decision:** the archive's old copy keeps its `gl_*` names. It is kept indefinitely, Ask Coop's explore blocklist still fences `gl_` there, and `archive_lock_goldline.sql` still targets those names. The copy script reads archive `gl_<name>` and writes Nichido `<name>`.
- **Schema:** `supabase/nichido/goldline_schema.sql` (source of truth) now uses the plain names. `supabase/nichido/rename_drop_gl_prefix.sql` converts a project built with the old names in one transaction. It renames constraints, indexes, sequences, the view and tables in place (keeping data, ids, RLS and grants), and drops and recreates the six functions, because their bodies name tables. Applied on Nichido Staging: no `gl_` object remains, row counts are unchanged, and the functions were re-tested in a rolled-back block.
- **Guard test** (`test/goldline-nichido-guard.test.ts`) now lists the Nichido table and function names. It also fails if any code still queries a `gl_` name.
- Checked locally as a Goldline admin: all six Goldline pages load, and Nichido's API logs show only the new names, all 200.
- *Not updated:* Ask Coop's `src/chat/catalog/catalog.json` still lists `gl_*` as the Goldline pages' data. It is generated from the knowledge base (`knowledge/data-catalog/`, not in this checkout), so the change belongs there. The text only describes the data sources (Goldline pages are fenced from Ask Coop), so nothing breaks.

## 2026-10-23 — Source line truth after a deploy, and why the CRM failed
Staging re-test of #254 found two things.
- **Per-channel source line still said "from digests"** for Shopee figures that come from the imported daily rows, although the header line was right. The tag that marks a synthetic per-day-rows digest (`source: 'daily_rows'`) is added by `dailyRowsToDigests`, but Ask Coop reads those digests through `unstable_cache`, and the data cache outlives a deploy: the first requests after the deploy were served the entry cached by the previous build, which has no tag. Fix at the cause: the cache key is now `chat-marketplace-daily-v2`, so an old-shape entry is never served. (A shape-based fallback was tried and dropped: it also matched old-format published digests in the existing tests.) Rule: when a cached value gains a field, change the cache key in the same change.
- **Staging CRM unreachable.** `/api/chat/health` (new in #254) showed `CRM_API_URL` with a trailing space or newline and both probes failing "answered with an error". The chat client already trims the env (`resolveCrmAccess`), so the whitespace was not what broke the chat; the pages reader (`src/crm-data.ts`) did not trim and now does. `describeCrmEnv` adds `trimmedByCode` so health still tells the owner to fix the value. The failure reason now carries the HTTP status: 401 or 403 says the token does not belong to this CRM worker, 404 says the URL is not the right worker, 5xx says the CRM has its own error. The health shows staging pointing at the `zoomy-crm-prod` worker host: check that on purpose and that `CRM_API_READ_TOKEN` is that worker's token. No prompt text and no tool schema changed.

## 2026-10-23 — Staging live test follow-ups: partial totals state their revenue, per-day sources are labelled truthfully, CRM failure reason
Found by asking Ask Coop six questions on staging after #250 and #252 (all passed; these were the small gaps):
- **A partial total now carries its revenue in the note.** The channel report's total said "Partial total of Shopee and Offline only" but the figure (₱76,866) only showed in a table, so the model answered with units and AOV and never stated it. `totalOf` now writes "Partial total of Shopee and Offline: ₱76,866 revenue from 135 orders. Left out: ..." (and the same revenue statement on a complete total), so the model quotes it.
- **Source labels say what is true.** Figures from the saved per-day rows (`marketplace_daily_sales`, the imported Shopee exports and Lazada API) were labelled "per-day sales from digests". Those digests are now flagged `source: 'daily_rows'` and the note says "saved daily rows (imported from the Shopee exports | the Lazada API)"; a published digest still says digests; a mix gets both lines. Rule: a label never claims a source that is not true for that row.
- **The Website row says why the CRM read failed**, as a safe class only (answered with an error, over the size cap, timed out, could not be reached, not JSON), never a URL, token or upstream text; an unknown error says "an unknown error". `/api/chat/health` (signed in) gains a `crm` section: URL host and token length only, plus one read of `/api/metrics` and one of `/api/orders` with `ok`, `ms`, `bytes` or the reason. The CRM env is still named only in `src/chat/crm/config.ts` (a security test pins that).
Decision: all of it is in code (tool-result notes, labels, health), none in the prompt. The explore prompt is 14,396 of a 14,400 token budget, so it was not touched; no tool input schema changed. Not yet re-verified on staging: re-ask the total and the share questions after deploy.

## 2026-10-23 — Ask Coop no longer says Shopee and Lazada come only from the digest
The staging live test of #250 found it: "What were Shopee sales from 21 Sep to 18 Oct 2026?" got "I can't give you Shopee sales ... Shopee figures only come from the stored digests" and a pointer to the Sales page, although `get_channel_report` returns ₱54,636 for those dates (checked by running the real tool path against the staging database with no model). Cause: three prompt texts still denied the tool: the guardrail line (`config.ts`: "Shopee and Lazada figures come only from the digest"), the per-turn preamble (`preamble.ts`: "Shopee/Lazada sales (stored digests only)" under "Not available:") and the coverage list (`coverage.ts`: "Only in the stored digests; not queryable yet"). `get_channel_report` has read the saved per-day Shopee and Lazada rows since v1.12.0, but the text was never updated. Fix: one shared sentence (`SHOPEE_LAZADA_SOURCE`): Shopee and Lazada come from `get_digest` (one window) or `get_channel_report` (any dates), and when dates are named the model calls it and never sends the owner to a page; the preamble drops its denial; the coverage list names both tools. Digest-only mode (no tools are sent) keeps the old wording, because there it is true. Prompt +37 tokens (explore 14,359 to 14,396; budget 14,400, only 4 tokens of headroom left). No tool schema changed. A test now fails if any static prompt variant, the preamble or describe_data says digest-only for Shopee or Lazada while the tool exists. Not yet verified with a live model: re-ask the staging question after deploy.

## 2026-10-22 — Goldline data moves to its own Nichido Supabase project
Goldline's `gl_*` tables and the `goldline-uploads` bucket move out of the shared Coop archive into the dedicated Nichido project. Every Goldline module now goes through one client, `src/nichido-client.ts` (`NICHIDO_URL`, `NICHIDO_SERVICE_ROLE_KEY`), in place of the nine copies that each read the archive env.
- **Decisions (owner):** sign-in, memberships and the company registry stay in the archive; Nichido only gets a one-row `companies` mirror (`goldline`) so the `gl_*` foreign keys and the overview's company name keep working. The archive's `gl_*` copy is kept indefinitely, made read-only after cutover. Staging first; prod only on an explicit go-ahead.
- **No fallback:** with the Nichido env unset, Goldline pages are empty and writes refuse. `nichidoPairOk` (`src/coop-env.ts`) also requires the Nichido project to match the archive's environment (Staging `jcql…hcns`, prod `pfwr…tmok`), so a Staging deploy can never write Goldline data into prod.
- **Schema:** `supabase/nichido/goldline_schema.sql` is now the source of truth for Nichido. It brings together the goldline SQL files plus the hand-added `gl_uploads.error_detail` column (live on the archive, in no file). `gl_sales.id` / `gl_inventory.id` are `generated by default` so the copy keeps ids. The bucket is created there too. Applied on Nichido Staging; columns, constraints, indexes, RLS and grants were compared against the archive and match.
- **Copy:** `scripts/nichido/migrate-goldline.ts` (plan by default, `--apply`, `--verify`) upserts rows on their primary keys in FK order and copies files to the same paths. Re-running it is safe, and it never deletes on either side. After `--apply`, run `supabase/nichido/goldline_post_copy.sql` to move the id sequences past the copied ids. Staging: 1,246 rows in 13 tables and 44 files (18.1 MB) copied, and `--verify` matches every table by row hash and every file by path and size.
- **Checked on Staging (local dev as a Goldline admin):** overview, stores, store health, action feed, stock and uploads render from Nichido (confirmed in its API logs). Shipment record and cancel, set price, sales rollup and count sources all ran on Nichido inside a rolled-back block. Zoomy pages and Ask Coop are untouched; chat already blocks `gl_` names.
- **Release steps (Staging):** set `NICHIDO_URL` / `NICHIDO_SERVICE_ROLE_KEY` in the Staging deployment *before* this ships (without them Goldline pages go empty). Then deploy, run the copy `--apply` once more, `--verify`, and apply `supabase/nichido/archive_lock_goldline.sql` on the archive. That file revokes writes on the old `gl_*` tables and functions and closes the old bucket to new files.
- Tests: `test/goldline-nichido-guard.test.ts` (no Goldline module may read the archive env or build its own client) and pairing cases in `src/coop-env.test.ts`.

## 2026-10-22 — Ask Coop can add and compare figures, honestly
A teammate asked "give me the total" after a September channel chart and Ask Coop refused ("I'm not allowed to add figures myself") because the old rule said never calculate and no tool returned a total. Three changes, cheapest first:
- **Totals in code.** `get_channel_report` now returns `meta.totals`: an "Online total" (Shopee, Lazada, Website) and "All channels" (adds Offline) computed in whole centavos, with AOV as total revenue over total orders (never an average of AOVs). A channel that is not complete is named as left out with its reason and makes the total `partial`; ad spend and ROAS are not totalled (no ad revenue to recompute ROAS from). The totals sit in `meta`, not in `rows`, so the auto-drawn chart cannot double-count. Only at granularity `total`. The tool's input schema did not change (strict-tool grammar budget).
- **Guardrail loosened, not removed.** The model may add, subtract, divide or average figures that are in this turn's tool results, must show the working in one line and say "calculated", prefers a tool's total, never mixes time bases or a partial channel into a total shown as complete, and still never estimates, forecasts or prorates. Rule THINK-03 and the config line were rewritten; the prompt grew by about 145 tokens (budget test 14,300 to 14,400).
- **Verifier.** `number-check` still only logs and never blocks, but a figure is now classed `derived` (not unmatched) only when **the working is in the answer**: the result and every operand sit in one sentence that has an arithmetic operator or the word "calculated". It must equal a sum, difference, average, ratio, share or percent change of figures that are in the tool results. Decision: a first version accepted any coincidental combination and, replayed on random wrong answers, blessed about 20% of wrong counts and 16% of wrong percents; the working-line rule brought both to 0% (lesson `verifier-must-see-the-working`). Averages are only for pesos and counts, never AOV, ROAS, ACOS or percentages (the prompt says so too). A wrong sum stays unmatched. Caps: 12 operands (a repeated figure counts once), subsets of 2 to 6, two rounds. Known limit: "₱100 + ₱100 = ₱200" is not verified because a repeated figure counts once; it is only logged. The Website total's note says its figures are live CRM orders while Shopee and Lazada come from saved rows and digests, so it is not like for like.
Defaults used for the two open questions, easy to change: "total" means all channels with complete figures, naming them; "calculated, with the working shown" is enough (no UI badge). Not yet checked with a live model (the local Anthropic key is capped until 2026-11-01): scripted golden cases only; a live staging question and a strict-bytes re-measure are required before any release to `main`.

## 2026-10-22 — Weekly Shopee import written as an instruction for an LLM agent
New skill `.claude/skills/shopee-weekly-import/SKILL.md` (tracked, like `pr-description`) and a section in `docs/shopee-import.md`: the Monday routine as steps an agent can follow with the import API or the developer command (coverage, plan, read, apply, verify, report). Decision: the routine is documented as an instruction, not built as another command, because the existing plan, apply, undo and coverage already do the work and the judgement (read the plan, stop on a flagged or frozen day, never force a rejected file) is what needs writing down. Hard rules in it: shop-total exports only (a per-order export is never opened or imported), the token and keys are never printed or committed, one environment per run with PROD only on the co-worker's OK, restate only with the owner's written reason, and undo instead of SQL. Documentation only; no code or data changed.

## 2026-10-22 — Weekly Shopee reports: ads, SKU, traffic and product funnel
The importer now takes all five weekly Shopee exports. Decision: for these four reports one file is one snapshot of its period, so there is no day-by-day merge; the app reads the newest accepted import per week (ads, SKU) or per day (traffic, funnel) through views, `apply` is one status flip and `undo` flips back, the same append-only rule as the sales figures. Ad spend, ROAS and Shopee top products on the Sales range page now come from the imported weeks: each week is shaped as a digest window and goes through the existing whole-window readers (a week counts only when it sits whole inside the chosen dates; the newest run wins over an overlapping digest). They do not touch the revenue totals, which stay on the daily sales. Traffic and the product funnel are stored and in the data catalog but no page shows them yet. The SKU export lists only the top performing products, so each product list says how much of the week's sales it covers and a ranking is treated as a lower bound, never the whole week. The original files (shop totals only, never a per-order export) are kept in the private bucket `shopee-imports`; if the bucket is missing the import carries on without the stored original and says so. New SQL: `supabase/shopee_weekly_reports.sql`, applied after `shopee_import.sql`.

## 2026-10-22 — Import API health check and a clearer 503
`GET /api/shopee/import/health` (signed in, like `/api/chat/health`) reports whether `SHOPEE_IMPORT_TOKEN` is set, whether the archive database is configured, and counts of accepted imports and loaded days; booleans and counts only. The import routes' 503 used to say "import API is not configured" for two different causes (no token, or mock mode with no archive database), which sent the first staging check down the wrong path. The route 503 now says the archive database is not configured; the missing-token 503 keeps its own message.

## 2026-10-22 — Weekly Sales page uses the imported Shopee facts (digest rewiring R2)
The weekly channel view (`/?channel=...`) now takes Shopee revenue, orders, units and AOV from the imported daily facts when every day of the selected period has one, so it agrees with the date-range view. A period with any missing day keeps the digest's own figures, so a partial week never under-reports. Ads spend and ROAS stay as published (no daily source). When the two totals differ, one line under the header shows both. Decision: the stored digest is not rewritten; only the view overlays it (`src/shopee-facts-overlay.ts`). Backend digest reading the facts (R3) is a separate step.

## 2026-10-22 — Shopee import API (stacked on the import command)
`POST /api/shopee/import/plan` (multipart files), `POST .../apply` (`importIds`), `POST .../undo` (`importId`, `reason`) and `GET .../coverage`, over the same pipeline as `npm run shopee:import`; handlers in `src/shopee-import/api.ts`, thin route files in `app/api/shopee/import/`. Decision (owner): bearer token only (`SHOPEE_IMPORT_TOKEN`); with no token every call answers 503, a wrong or missing one 401. Outside the page sign-in on purpose (like the chat route, the handler authorizes itself). Limits: 30 files of 5 MB per request, only known Shopee file names are read, files are never echoed back. This is the door for the Mac's weekly run (digest rewiring step R3) and a later upload page. Verified over real HTTP on the local stack with real weekly files (plan, apply, coverage, same file again = "already loaded").

## 2026-10-22 — Shopee weekly import: exact daily sales, safe to repeat (`npm run shopee:import`)
New pipeline in this repo (`src/shopee-import/`, `scripts/shopee-import.ts`, `supabase/shopee_import.sql`, runbook `docs/shopee-import.md`). It loads the Sales Overview export into append-only tables (`import_runs`, `marketplace_daily_observations`); what the app reads is the view `marketplace_daily_sales`, the newest accepted import per day. Decisions (owner, 2026-10-22): the pipeline lives here, not in the backend; the API will use a bearer token only; days freeze after 28 days; confirmed sales are the basis; raw files go to a private bucket (later step).
- **Safe by construction:** `plan` is a dry run that writes only inert staged rows; `apply` is one status flip; `undo` flips it back and the view falls back by itself; nothing is ever updated or deleted by an import. A file that fails a check (dates, one row per day, daily sums equal the file's totals) is rejected whole and recorded. The same file twice does nothing. Today and later are never loaded. A plan is refused at apply if the figures it was made against moved.
- **The weekly run is unchanged:** the Mac's digest run, its folder and its five files are not touched; the importer is one more reader of the same files (flat folder or per-week sub-folders), and `digest.daily` inside the digests stays.
- **Replaces** the never-filled table `marketplace_daily_sales` with a view of the same name and columns, so the Sales page and Ask Coop readers shipped in v1.12.0 work unchanged. The SQL refuses to drop that table if it has rows. The backend's table writer (coop-pipeline #47) is no longer needed.
- **Real-data test (local database, 15 weeks, 105 days):** the loaded sums equal the digests exactly (Aug 1 to 31 ₱86,324; Sep 1 to 30 ₱59,228; Sep 1 to 27 ₱51,989; Oct 1 to 4 ₱5,469); Jul 6 to Aug 4 is ₱123,768 (the old July digest said ₱117,564 for a window that also includes Jul 5).
- **A rule I got wrong and the real files caught:** confirmed sales can exceed placed sales on a day (13 Aug, 18 Aug), so that is not a check. Lesson `knowledge/lessons/check-the-assumption-on-every-row.md`.
- `reconcile` (digest rewiring step R1, plan section "Digest rewiring"): lists each stored digest's Shopee revenue against the sum of the imported daily confirmed sales for the same days (placed by Shopee's own export dates when the digest has them), with the gap. It reads `digest_archive.digest` only (never `bundle`) and changes nothing; run it on staging after the backfill to measure how far old digests are off.
- Not yet: product (SKU), ads, traffic and product-overview importers; API endpoints; raw file storage; the coverage banner. `tsx` added as a dev dependency to run the command.

## 2026-10-21 — v1.12.1: hotfix, Ask Coop answers again (prod release)
Patch bump (SemVer): bug fix only. v1.12.0 made every Ask Coop question fail on PROD with the provider's 400 "The compiled grammar is too large": the fields added to the strict tools `get_digest` and `lookup_product` pushed the strict set over the API's compiled-grammar cap. Both tools are now non-strict (like `list_crm_*` and `ask_owner`); their executors already validate every field (`shapeDigest`, `lookupProduct`), and `request-shape.ts` allows them. Strict schema bytes: v1.11.0 9,887 (worked), v1.12.0 10,375 (broke), this fix 8,099. No behaviour change otherwise. Lesson: `knowledge/lessons/strict-tool-grammar-cap.md`.

## 2026-10-21 — v1.12.0: Ask Coop answers a product's offline sales with bundles, ranks website products, and Shopee and Lazada can be summed from per-day rows (prod release)
Minor bump (SemVer): new, backward-compatible features. Selective release by cherry-pick from `develop`, on top of v1.11.0: PRs #232, #233 and #234 ship.

- **Offline product in one answer:** `lookup_product` `show: "sales"` gives direct orders, units and revenue, the units picked inside bundles with the bundle's price shared out (equal share per unit, the list-price share beside it) and the combined total, for the owner's dates.
- **Website products for any dates:** `list_crm_orders` `group_by: "product"` ranks the products sold on the website; the live prompt tells Ask Coop to call the tool that holds the figure instead of offering to look.
- **Per-day Shopee and Lazada rows:** the Sales range view and Ask Coop's `get_channel_report` also sum from the backend's `marketplace_daily_sales` table (the view `coop_chat_marketplace_daily` for Ask Coop). Both are soft: with no table or no rows they behave exactly as in v1.11.0.
- *Manual SQL (optional, not needed to release):* the table (`supabase/marketplace_daily_sales.sql` in `zoomy-observability`, PR #47, needs #42) and then `supabase/coop_chat_marketplace_daily.sql` here. Nothing fills the table until the backend writer is deployed.
- *Catalog:* only the `marketplace_daily_sales` entry was added to `src/chat/catalog/catalog.json` (digest domain); the knowledge base is ahead of `main`, so a full regeneration would describe things `main` does not have.
- Per-change detail is in the entries below.

## 2026-10-21 — Ask Coop: an API spend cap says "account needs attention", not "try again"
When the provider refuses with a usage-limit 400 ("You have reached your specified API usage limits"), Ask Coop now shows the same account message as a low credit balance instead of the generic "Coop hit a problem answering that. Please try again." Found when two identical questions failed with the generic text and the cause could not be told apart from a code fault. No provider text is shown to the user.

## 2026-10-21 — Ask Coop: get_channel_report reads the saved per-day Shopee and Lazada sales
Ask Coop's channel report now merges the backend's `marketplace_daily_sales` rows with the stored digests' per-day figures, the same way the Sales range view does, so both give the same totals for the same dates. The read follows the digest pattern: its own one-relation guarded client (`chatDailyClient`, `src/chat/read/daily.ts`), the view `coop_chat_marketplace_daily` (`supabase/coop_chat_marketplace_daily.sql`, applied by hand, `coop_chat_ro` select only) in `ro_role` mode, the table with an explicit column list in `guarded_service` mode. Soft: a missing table or a failed read gives no rows and the report uses the digests alone. Decision: the table is never granted to the read role; only the view. Verified on the local Docker stack in both read modes.

## 2026-10-21 — Sales range: totals can come from the backend's per-day rows
`src/marketplace-daily-data.ts` reads `marketplace_daily_sales` (one row per PH day per Shopee or Lazada channel, written by every digest run; backend PR #47) and `src/daily-sales-digests.ts` shapes the rows, grouped by the run window that wrote them, as digests carrying `daily`. The Sales range view's rollup merges them with the stored digests unchanged (newest run wins per day, a day inside a run's window with no row is a zero), so a custom span is summed from rows where they exist. Ad spend, ROAS and top products still read whole digest windows. Soft by design: mock mode, a missing table or a failed read gives no rows and the page behaves exactly as before. Decision: Ask Coop does not read the table yet; its read guard only allows registry views, so that needs a `coop_chat_*` view and a hand-applied grant (parked). Verified against the local Docker Postgres, not a hosted project.

## 2026-10-21 — Ask Coop: one product's offline sales in one answer, bundles shared out
`lookup_product` takes `show: "sales"` with the owner's dates (`""` and `""` for all data): direct orders, units and revenue, units picked inside bundles with the bundle's price shared out, and the combined total, in one registered result instead of free SQL. Decision (owner rule, assumed until said otherwise): the bundle share is an **equal share per unit** (the bundle's price divided by all units in it, times this product's units); the list-price weighted share (the dashboard's `bundle_picks`) sits beside it in its own column. The older-sales caveat (bundle revenue with no pick detail) is kept. Clarify-first still applies to a misspelled product.

## 2026-10-21 — Ask Coop: website products for any dates
`list_crm_orders` takes `group_by: "product"`: the products sold on the website in the owner's dates, ranked by net line revenue (quantity x price minus the line discount), with distinct orders and units. Orders with no readable line items are counted and named, never guessed. The live system prompt now says to answer a sales question by calling the tool that holds the figure (offline `query_metric`, website `list_crm_orders`, Shopee and Lazada all-time `get_digest` window `all`) instead of offering to look. No new tool (20-tool limit unchanged), no database or env step.

## 2026-10-21 — Ask Coop: one product on Shopee or Lazada across all stored digests
`get_digest` takes `window: "all"` plus a `product`. Ask Coop now answers "how many X did we sell on Shopee, all time" in one turn instead of offering to look at older windows. Each stored digest keeps only its own top 5 products per channel, so the answer is a labelled lower bound ("at least", span and windows named), never a total. Decision: the full per-day, per-SKU history needs data the digests do not hold (July to Sep 27 digests have no `daily` and no Shopee block in `bundle`); backfill is parked. No new tool (20-tool limit unchanged); the lookup reuses `spanTopProducts`.

## 2026-10-21 — Sales range: change versus the span before, an Over time view, and a quick chat
All of this appears only when custom dates or "All time" are picked; the weekly Sales view is unchanged (its server-rendered page matches `develop` line for line).
- **Change versus the span before.** Each total shows its change against the span of the same length directly before it, with those dates named ("vs Sep 21 to Oct 4, 2026"). A change is shown only when the two spans can be compared fairly: the same channels have complete figures in both, and ad figures fully cover both. Otherwise there is no number and a plain reason says why. Ad spend change is grey (spending more is not good or bad by itself). This brings back the change-versus-before that the weekly view already shows and a custom span lacked. A toggle turns it off; it follows the channel chips.
- **Over time, inside Compare channels.** A "By channel / Over time" switch plots revenue, orders or AOV per week or month. Bars for a week or month your dates cut short, or where a channel has no complete figures, are hatched and marked "partial". Ad figures are not plotted over time: they come per export window, not per week. More than 27 weeks falls back to months.
- **Quick chat.** A question box and four chips (the Ask Coop panel beside the graph) open the existing Ask Coop drawer with the question. No new AI endpoint and nothing runs until someone asks; answers, number check and rate limit are Ask Coop's own.
- **Fix: the chat drawer named the wrong period.** While dates were picked it said "Answering about" the selected week. It now names the span (or all time), and the chat's page context says plainly that the Sales page is showing that span, not one week.
- **Layout:** the five totals spread across the full width; Top products sits under the bar graph; the Ask Coop panel sits to the right. The "recommended actions are written per week" note is gone (there are no actions for a span).
- **Decision (owner):** no "What stood out" commentary and no AI summary for a span. If a line is not surely accurate it is a risk, so it stays off the page. The AI summary design is parked in `knowledge/best-practices/ai-summary-on-demand.md`.
- Tests: `test/sales-range-compare.test.ts` (14), more cases in `test/sales-range.test.ts` and `test/chat-pages.test.ts`.

## 2026-10-20 — One Sales page: any dates or all time, no separate Sales range page
- **The Sales page now takes any dates.** The top bar's "Custom dates" button is no longer limited to the selected week: pick any days with data up to today, or "All time", and the same page (`/?channel=all&from=…&to=…` or `&span=all`) shows that span. "Snap to whole weeks" appears when your dates cut a Monday to Sunday week and only moves them on a click. With no dates picked the page is the selected week, exactly as before (checked: the server-rendered page differs from before only by the removed nav item).
  - *Why:* the owner tried the separate `/sales-range` page (previous entry) and decided one Sales page is clearer than two. The calculation, tags and tests from that page are unchanged; only where they live moved.
- **Range view on the Sales page:** totals per channel, plus Ad spend and ROAS beside them, Compare channels, Top products, an amber banner for real gaps and a quiet "where these numbers come from" list.
- **Recommended actions** are written per week, so in range mode that column says so and links to the latest weeks.
- **Period switcher** reads "Custom span" or "All time" while dates are picked; choosing a week clears them. The clear (x) on the date button returns to the selected week.
- **`/sales-range` is now a redirect** to the Sales page and keeps its dates, so shared links still work. The "Sales range" sidebar item is gone.
- **Replaced:** the old clamped custom-dates path on the Sales page (`resolveCustomRange` there, the per-channel `custom` props) is no longer reached. The leftover props in `channel-compare.tsx` are harmless and are left for a separate cleanup so this diff stays reviewable.
- **Data catalog:** `/` row updated (new params and sources), `/sales-range` listed as a redirect; `catalog.json` regenerated.
- Tests: `test/sales-range.test.ts` gains the link-detection and recent-weeks cases (27 in total).

## 2026-10-20 — Sales range: sales over any dates, or all time (new page `/sales-range`)
- **New page, sidebar "Sales range".** Pick any dates across weeks, or "All time", and see revenue, orders, units, AOV, ad spend, ROAS and top products for that span. The weekly Sales page (`/?channel=all`) is unchanged.
  - *Why:* the weekly page clamps custom dates inside the selected week, so a month or the whole history could not be viewed. The owner chose a separate page over changing the existing one.
- **Sales, orders, units and AOV are exact for the days picked.** They reuse the rollup Ask Coop already uses (`src/period-rollup.ts`): Shopee and Lazada from the digests' per-day sales, Website from live CRM orders, Offline from completed POS orders. AOV is total revenue / total orders, never an average.
- **Ad spend, ROAS and top products use whole windows only.** Those figures exist once per export window, not per day, so a window counts only when it sits entirely inside the dates. ROAS is total ad revenue / total spend (`roas x spend` per window). Overlapping windows are never summed: the newest wins and the rest are named. Every ad number carries a tag ("4 full windows"), and a span with no full window says "No data" instead of 0.
  - *Decision (found on staging, 2026-10-20):* a digest's Shopee ad figure belongs to the ads export's own dates, not the digest week. Three July digests carried ads windows of 31, 32 and 14 days that overlap, so weekly-digest summing would have double counted. Windows are therefore placed by `digest.shopee.ads.window` (Lazada: its facet window, else the digest window).
  - *Inside means every day it touches:* a window that starts at 08:00 PH on a Monday is not inside a span that starts Tuesday. A Shopee figure with no export dates of its own is never placed by the digest week; it is skipped and named. Lazada's facets share the digest's query window, so it falls back to that.
  - Shopee/Lazada top products are tagged "Approximate" when several windows are merged: the backend keeps only each digest's top 5. Website top products are exact, from live orders.
- **"Snap to whole weeks"** (never automatic) moves dates that cut a Monday to Sunday week out to whole weeks; the end stops at the last finished Sunday. **No dates in the link** shows the last 4 finished weeks. Dates are clamped to the first stored digest and today (PH time); reversed dates are swapped.
- **Coverage is shown, not hidden.** An amber banner lists real gaps (partial, not combinable, not connected); where the numbers came from sits in a quiet list below.
- **Shared pieces touched:** `Calendar` gets an optional `weekStartsOn` (default Sunday, so every other caller is unchanged); the shell gets the "Sales range" nav item (desktop rail and mobile More) and hides the weekly period switcher on this page.
- **Data catalog:** `/sales-range` added to `knowledge/data-catalog/pages.md`; `catalog.json` regenerated.
- Tests: `test/span-windows.test.ts` (19) and `test/sales-range.test.ts` (22), including the real staging windows.

## 2026-10-20 — Ask Coop: confidence matches, "might these be the same person?" (P4 of 4)
- **Asked:** same customer across platforms by same phone, email, pet name, with a confidence.
- **What changed:** `contacts` gets mode `matches` (scope: one person by query, an event's leads, or two sources; `min_tier` narrows). Every link has a score, a tier (confirmed 100, likely 60 to 99, possible 30 to 59, weak below 30), the reasons and a signals key, best first, top 50. Points (owner-agreed starting weights, in `WEIGHTS` in `src/chat/contacts/match.ts`): email 100, mobile 100, Instagram handle 60, same name 40, similar name 20, same pet name 20, capped at 100.
- **Decisions:** (1) a mobile under 3 or more different names is a shared line and scores 20, not 100; (2) pairs are independent, no grouping, so one wrong link cannot chain; (3) candidate pairs come from shared blocking keys, and a key shared by too many records (40 for names and pets, 100 for exact keys) is skipped and said, so a very common pet name cannot blow up the work; (4) the "booth-to-order 30" signal from the plan is dropped: a till order carries no identity that could link to the website or Lazada, so it could never add evidence across platforms; (5) only "confirmed" may be called the same person.
- **Not yet done:** tuning. The owner labels about 20 pairs (signals pattern and verdict) and the weights and cut-offs are re-set; target at "likely and up": 9 of 10 right.
- **Tests:** tiers, each signal, shared phone, common-name cap, no chaining, the three anchors, output and notes, executor and audit. Live model check and staging test are for a person.

## 2026-10-19 — Ask Coop: find one customer across the website, booth and Lazada (P3 of 4)
- **Asked:** "find Anna Reyes (or a phone or email)" with every source, orders and spend, and "which website customers also bought on Lazada?".
- **What changed:** `contacts` gets modes `find` (a name, email, mobile or pet name; up to 10 people, row-numbered) and `overlap` (people in two sources). They use the Customers hub's own merge (`mergeContacts`: same normalised email OR same last-10-digit mobile), so the groups equal `/customers/all`. The website side is read through the chat's existing GET-only CRM client (one `chat_crm_call` line per read, never `crm-data`); Lazada comes through the seam; booth leads as before. One `chat_pii_read` line per call, never the query.
- **Honest degradation:** a source that could not be read is named in the answer, and an overlap involving it is refused instead of reported as empty. A misspelt name is not guessed. A Lazada buyer with a masked or missing phone is not linked (only a mobile links them).
- **Also:** `mergeContacts` gains additive fields (`pets`, `campaigns`, `names`, `emails`, `mobiles`) so a person is found by any of their identities and shows every pet and booth event; the Customers page is unchanged. The CRM customer enrichment is extracted once (`crmEnrichedCustomers`) and shared with `list_crm_customers`.
- **Decision:** no scores or "probably the same person" yet: that is P4. Exact keys only keeps the answer identical to the Customers page and nothing to tune.
- **Tests:** merge additions, find/overlap module (key spellings, caps, masked phone, source down, parity with the hub), executor with the fake CRM client and audit. Live model check and staging test are for a person.

## 2026-10-19 — Ask Coop: draft messages for an event's leads (P2 of 4)
- **Asked:** "write a thank-you with the promo for those leads", and a personal one for a few.
- **What changed:** `contacts` gets mode `draft` (same allowlist, seam and audit line as P1). Big list: the model writes ONE template and the app fills `{{pet}}`, `{{prize}}`, `{{event}}`, `{{treats}}`, `{{collected_date}}` for each lead in a single pass; unknown placeholders are refused. Small batch (up to 25): the model writes each message itself, addressed by the row numbers of the list. Channel is email, SMS text or Instagram DM text; a lead without that contact is skipped and counted. The owner gets a Drafts table with Copy all messages and Download CSV. The model only sees counts and 5 sample drafts, never the full list. **Nothing is sent.**
- **Also:** the leads table now has a row number and a "Bought at the till" column (the leads page's own time-based order match; an unsure match is labelled). The seam loads orders for it and fails soft, like the leads page.
- **Decision:** values a customer typed are stripped of markup, links and braces, and merged once, so a pet field holding `{{prize}}` or a link cannot expand or be sent along. Messages stay copy-out only (owner decision 2026-10-19). Identical drafts are all kept when copying.
- **Tests:** draft module (placeholders, one-pass merge, cleaning, per-lead, channel skips), tool wiring and audit, Copy all; Explore prompt snapshot + contacts topic text. Live model check and staging test are for a person.

## 2026-10-19 — Ask Coop: the leads of an event, with contacts (P1 of 4)
- **Asked:** "give me all the leads from this event with emails, mobiles, Instagram and pets". Plan `knowledge/tasks/2026-10-19-ask-coop-customer-leads-plan.md`; practice note `knowledge/best-practices/chat-customer-data-access.md`.
- **What changed:** a new `contacts` tool (mode `list_leads`) for the people on the SQL explorer's allowlist only (same gate: no explore, no tool). The app draws the table itself (email, mobile, Instagram, pet as typed, estimated species, picky, prize, collected date, first sign-up consent date) with Copy emails, Copy mobiles and Download CSV. The model gets the counts and the first 50 rows and the notes, never a tool to write or send anything. An unclear event name asks "Which event?" first (same matcher as products).
- **Decisions (owner, 2026-10-19):** the model sees the full contact values; no consent filter (any lead with a contact is listed), shown instead as a consent column and a count of leads with no consent date, plus a standing "first sign-up only, honour unsubscribes" note; the SQL explorer is left as it is; copy and CSV only, nothing is sent.
- **Isolation:** the route injects `ctx.leads` from `app/api/chat/leads-seam.ts`, which reuses the `/customers/leads` loaders (`getSpinLeads`, `getPosEvents`), so the chat sees exactly what a signed-in owner sees there and no database role or view is added. `src/chat` still imports no data layer; the seam is the one named door in the architecture test, and a test pins what it imports.
- **Safeguards:** customer-typed text is stripped of markup and capped; the tool is in the untrusted-text set; one `chat_pii_read` audit line per call (user, event id, row count, column names, never a value); contact turns are redacted before the chat is saved in the browser; the CSV writer is shared with the CRM page and defuses spreadsheet formulas (`src/csv.ts`).
- **Not in P1:** drafted messages (P2), one customer across platforms (P3), confidence matches (P4), and what each lead bought. Staging test and the live tool-size probe are for a person (the probe needs an API key); no SQL, no new env.
- **Tests:** csv, contacts pure module, tool wiring and audit line, request shape and tool cap (20), storage redaction, Explore prompt snapshot (+ the `contacts` topic; skill budget 7,210 to 7,610).

## 2026-10-19 — Fix: Ask Coop stock answers failed on staging (permission denied for table pos_products)
- **Symptom (staging):** "How many … yogurt cubes" confirmed the product, then "the stock lookup returned an error". Earlier, the same question timed out because the model fell back to its own SQL.
- **Cause:** `coop_chat_stock_by_location` selected from zoomy-pos's `pos_inventory_by_location`, which is `security_invoker=on` on staging. A security_invoker view checks its base tables against the caller (`coop_chat_ro`, no table grants by design), so the read failed and the stock data was null. The local fixture had a plain view, so tests and local runs passed.
- **Fix:** `supabase/coop_chat_stock.sql` now builds that view from the base tables (`pos_products` x `pos_locations` left join `pos_inventory_lots`, a hand-kept copy of the zoomy-pos body, same rows and a bigint `stock`), inside one transaction (drop and create, so a failure changes nothing). No `pos_*` object is touched and no grant is added. The local fixture now sets `security_invoker = on` like staging, and a test pins that the chat view never reads `pos_inventory_by_location`.
- **Verified:** reproduced locally (definer view over a security_invoker view: permission denied; straight over the table: works); with `security_invoker` on, the new view reads as `coop_chat_ro` with the same numbers (P1 12/60, P2 0/25), raw tables still denied, and the app in `CHAT_READ_MODE=ro_role` answers with the four tiles. 3196 tests, data catalog OK.
- **To apply (a person):** re-run `coop_chat_stock.sql` on staging (SQL only; no deploy). Lesson: `knowledge/lessons/definer-view-over-security-invoker-view.md`.

## 2026-10-19 — Ask Coop answers inventory: one product in one call, and BoxMe online stock
- **Why:** "How many inventory do we have for the yoghurt cubes" had no single-product stock tool (the model wrote its own SQL and timed out), and Ask Coop could not see BoxMe at all, although the Inventory page reads it.
- **One product:** `lookup_product` show `stock` returns ONE row (Event, Office, BoxMe available, Total), drawn as stat tiles; the app draws them when the model does not. BoxMe's reserved, incoming, damaged, per-warehouse split and next expiry are in the notes. A misspelled name is still confirmed first (previous entry). Live on the local Supabase: 2 steps, about 6 s.
- **Lists:** `stock_on_hand` dimensions `online`, `all_channels` (Event + Office + BoxMe = Total per product; products only one side stocks are named) and `expiring_online` (BoxMe lots inside their expiry window); `stock_cover` dimension `online`. Dimensions rather than a new metric id, so saved reports are unaffected.
- **How BoxMe gets here:** the backend's daily GitHub job (inventory only; staging only so far) writes `boxme_*`. The chat reads it through six definer views (`supabase/coop_chat_boxme.sql`, **apply by hand, staging first**) or the base tables in dev mode, with the page's own columns and mapping (`src/boxme-feed.ts`, now shared) and the page's compute (`buildBoxmeInventory`: rows of the last good sync only).
- **Honest freshness:** every BoxMe answer says "as of the last good sync, <PHT>". A sync older than a day, a failed or a partial sync is said first. BoxMe not connected or never synced is said, never shown as 0. BoxMe "sold per day" is an estimate from daily stock drops, never orders.
- **Decisions:** the views are not added to Explore's view allowlist (Explore reads the raw tables, so no second hand-applied change); the BoxMe tables join the `stock` catalog domain (no new `list_tables` value). Data catalog updated, `catalog.json` rebuilt, `check.mjs` OK. Grammar probe passes with the new dimension values.
- **Verified:** 3195 unit tests, typecheck, build; live on the local Supabase with synthetic BoxMe rows: "chiken jerky" → confirm → 92 units in 4 tiles; "chicken jerky" → tiles, no question; "which BoxMe lots are expiring soon?" → the one lot with its sync time. As `coop_chat_ro` the views read and the raw `boxme_stock` is denied.

## 2026-10-19 — Ask Coop asks before it guesses (product, dates, channel, comparison)
- **Why:** the owner asked "How many inventory do we have for the yoghurt cubes"; Ask Coop drew a chart from its own SQL, then ran out of time. A misspelled name matched nothing, and vague questions were answered with a guess. Owner rule: **always confirm a product that is not an exact match**; ask instead of guessing the other details too.
- **Products:** one word-by-word, typo-tolerant matcher (`src/chat/product-resolve.ts`) over the POS catalog plus sold lines, so products that never sold resolve too. A SKU, the exact name, or a name whose words all appear in exactly one product answers at once ("yogurt cubes"). A spelling match ("chiken jerky", "yoghurt cubes") or several matches end the turn with "Did you mean **Chicken Jerky**?" and a tap button per product.
- **Missing details:** a new `ask_owner` tool asks one fixed question with tap buttons when the question has no dates ("Which dates should I use?"), no channel for a sales question ("Which sales channel?": All channels, Offline, Shopee, Lazada, Website), or "compare" with no target. The model picks only the topic; the wording and choices are fixed in `src/chat/clarify.ts`.
- **How it ends the turn:** a tool returns `{clarify}`, and the chat loop writes the question itself and stops (`stopReason: clarify`), so the model cannot skip it. The buttons are the drawer's existing `<suggest>` chips (cap 3 → 5): a tap sends the choice as the next message. No new stream event or UI component.
- **Dates the data does not cover:** `query_metric` asks "The offline (POS) sales data covers <dates>, so there is nothing for <dates>. Use the dates the data covers?" instead of returning empty rows that read as ₱0.
- **Calendar months:** a period that is whole calendar months now compares with the previous whole months (September vs August 1 to 31, not Aug 2 to 31); uneven lengths are said. Offline revenue, orders and AOV gain a by-month series; a by-day series longer than 92 days is shown by week, said first.
- **Timeout after a chart:** "Here is what I found before time ran out." instead of the failure text when a chart is already drawn.
- `ask_owner` is sent non-strict like the `list_crm_*` tools (it adds nothing to the compiled grammar). Grammar probe (`test/chat-tools-grammar.integration.test.ts`): all three tool sets pass with the new `month` value.
- **Verified:** 3176 unit tests, typecheck, `next build`; live in the drawer against the local Supabase: "chiken jerky last month" → confirm → 24 units; "offline revenue" → dates question → ₱38,147 for September; "sales last week" on Overview → channel question → channel report.
- Plan: `../knowledge/tasks/2026-10-19-ask-coop-inventory-plan.md` (Phase A). Next: Phase B, inventory (one product's stock, BoxMe).

## 2026-10-15 — Ask Coop answers again on prod: the three CRM list tools are not strict
- **What broke:** on prod every Ask Coop question failed ("Coop hit a problem answering that"). The API answered 400 "the compiled grammar is too large" before any token: Explore and the four website CRM tools together put 18 strict tools in one request (the staging config sent 14 and worked). Found by logging the 400 message (#195).
- **Fix:** `list_crm_orders`, `list_crm_customers` and `list_crm_checkouts` are sent with `strict: false`; `get_crm_metrics` and every other tool stay strict. A key the model leaves out takes its default (limit 25, offset 0, filters "all", group_by "none"); the dates have no default; an unknown key (a url, a method) is still refused before any read; the CRM client is still GET-only.
- **Measured:** probes against the live API at `max_tokens: 1`: base 11 and Explore 14 pass, base plus the four CRM tools (15) and all 18 fail; with the three list tools non-strict all 18 pass. `test/chat-tools-grammar.integration.test.ts` repeats this (skipped without an API key): run it before a deploy that touches `metrics-registry.ts`, `tool-defs.ts` or `crm/tools.ts`, because a new metric or dimension grows `query_metric`'s enums and uses up the headroom.
- Also logged: `chat_error` carries the first 300 characters of a 400's message (#195).

## 2026-10-15 — Goldline reads its own Anthropic key (`GOLDLINE_ANTHROPIC_API_KEY`)
- Goldline PDF extraction now reads **`GOLDLINE_ANTHROPIC_API_KEY`**, not `ANTHROPIC_API_KEY` (Ask Coop's). **No fallback.** Without it, a PDF is stored for manual review instead of being read.
- *Why:* Ask Coop and Goldline are billed on separate Anthropic keys; reading the shared variable put Goldline usage on Ask Coop's key.
- *Action:* set `GOLDLINE_ANTHROPIC_API_KEY` on the **Staging** Vercel project (and prod, with the v1.7.0 release), or Staging PDF uploads stop being read once this lands.
- Same change shipped to prod in the v1.7.0 release (#200). Test: `src/goldline-extract-run.test.ts`.

## 2026-10-14 — Top products / Top bundles: labelled shares replace the relative bars
- Removed the thin bars under each ranked row. They showed each item relative to #1, which wasn't explained anywhere and read as confusing "progress bars".
- Each row now shows a plain share under its value: "11% of revenue" (Revenue), "18% of units" (Units), and for bundles "13% of revenue" or "82% of bundle orders". Revenue shares use the Revenue KPI (bundles included), so they line up with the top of the page; slivers read "<1%".

## 2026-10-14 — Free items won: show which event each prize was given at
- Each prize card on `/offline-sales` now names its **event**, linking to that event's page; prizes with no event read "No event".
  - *How:* the prize's order event tag (`pos_orders.event_id`), else the event covering the order's date, the same read-time fill the Events page uses (`resolveOrderEvents`). Read-only, no schema change.

## 2026-10-14 — Offline Sales lists: calmer, easier to scan
- **Less glare.** Shared toggles (`SegmentedControl`, e.g. Revenue/Units, Top/Bottom; used across the analytics pages) and the range tabs now mark the active option with a soft muted fill instead of solid bright green. Status colors are soft tinted chips instead of colored text and uppercase headings.
- **Top products / Top bundles:** each row leads with one number (the selected measure) and puts the other on a secondary line ("46 units · 11 in bundles"). A thin bar under each row shows its size relative to #1, so the gaps read at a glance. Bundle deals became a small summary box ("Items ₱35,242 + bundles ₱18,617 = ₱53,859 total revenue").
- **Recent orders:** rows lead with what sold ("Meaty Treats Chicken ×4 +2 more"), then time and payment method, with a dot in the method's chart color. Voided and oversold show as chips.
- **Stock:** status chips ("Out", "3 left"), and the old monospace "10 healthy · 18 low · 2 out" line is now a small health bar with a color legend.
- **Stock alerts:** three soft lanes (Out of stock, Running low, Near expiry) with sentence-case titles and count chips; an empty lane says "All clear" with a check instead of "None".
- **Layout:** on wide screens the lists sit in three content-sized columns (products | recent orders | bundles over stock) so short lists no longer leave big holes; stock alerts span the full width below.
- **Free items won:** a compact 3-across card grid (product first, then who and when) with an icon-only Undo, showing 6 with a "Show all" toggle. Add prize became a quieter outline button.

## 2026-10-14 — Offline Sales overview: more breathing room
- Wider spacing on `/offline-sales` after the full-width layout felt cramped: grid gaps 16 → 20px (24px from laptop up), a bigger gap under the range toolbar, roomier panel padding (24px on laptop+) and KPI cells, and a little more space between list rows.
- Top products names wrap to two lines instead of truncating, since the three-across row made columns narrower.

## 2026-10-14 — Offline Sales overview: full width, responsive grid
- **`/offline-sales` now uses the whole screen** (dropped the `max-w-5xl` cap, like Events and Transactions) and lays out on a 12-column grid that reflows by width:
  - **Wide (xl):** one hero row with event (3), daily goal (4) and KPIs (5); Sales over time (8) beside Pet mix (4); then Top products, Top bundles and Recent orders three across; Stock beside Stock alerts.
  - **Laptop (lg):** event + goal side by side, KPIs 4 across under them; chart and pet mix full width.
  - **Tablet (md):** lists two across. **Phone:** single column.
- **KPIs are one segmented card** (hairline dividers) instead of four boxes: less chrome, reads as one summary.
- **Range and payment option share one toolbar** under the title, since both scope every number below; Refresh sits top right.
- Panels in a row stretch to equal height with their "View all" footers pinned to the bottom. On wide screens the Pet mix legend turns into a row-per-pet list so it fills the space beside the chart, and the chart grows to 260px.
- The spin-the-wheel prizes panel follows the same full width.
- Copy: event dates read "Oct 10 to Oct 17" (was an en dash) and the Stock empty state drops its em dash.

## 2026-10-13 — Motion polish: dialogs animate in and out, reduced motion app-wide
Coop half of a POS + Coop motion audit (`design-motion-principles` skill, Emil primary / Jakub secondary). The user picked which findings to fix.
- **Seven hand-rolled dialogs now share `ModalShell`** (`components/analyst/modal-shell.tsx`): Add stock, Move stock, New product, Bundle, Undo free taste, Edit (price/target) and Edit stock. They used to snap in and out in one frame. Now the backdrop fades over 150ms and the panel fades + scales from 0.96 over 180ms (ease-out-quint), and closing fades both over 120ms with no scale (exits are subtler than enters).
  - *How:* the enter is pure CSS (`starting:` / @starting-style). The exit comes from `useModalExit(onClose)`. Each dialog shadows its `onClose` prop with the hook's animated `close`, so every existing close path (Escape, backdrop, X, Cancel) plays the exit without touching each call site. Parent `{open && …}` mounting is unchanged.
- **The batch/upload review lightboxes fade in** over 150ms. An exit would need a restructure (they're inline, not components), so that was left out.
- **Reduced motion is now app-wide:** one `prefers-reduced-motion: reduce` rule in `globals.css` collapses every transition and animation. Before, only 15 of ~80 animating components had their own guard. Loading spinners keep turning (functional, not decorative), and `useModalExit` closes immediately.
- **Kept as is (user call):** the Ask Coop shine, the "Happening now" ping and the channel chip hint. The Chat and Playbook drawer exits weren't chosen this round.
- Verified: typecheck, 2610 tests, and in the browser (Add stock open + Escape close, with and without reduced motion).

## 2026-10-13 — Transactions filters: fewer visible choices, removable filter pills
- **The filter bar on `/offline-sales/orders` now shows five category triggers (Method, Date, Price, Status, Event) instead of every option at once.** Each opens its own dropdown; picking an option applies it straight away.
  - *Why (Hick's law):* the old bar laid out about 14 choices inline (two segmented controls plus three popovers) and felt cramped. Fewer visible choices means a faster decision, and the full list is still one click away.
- **Applied filters read back as pills** ("Method Cash ×", "Price ₱100 to ₱500 ×") below the bar. Each pill removes just that filter, and **Clear all** resets everything. Triggers keep a fixed label with a dot when applied, so the bar never shifts width as filters change.
- **Date quick ranges:** Today, Yesterday, Last 7 days, Last 30 days apply in one click; the calendar stays for custom ranges. A matching range shows its preset name in the pill.
- Fixed en dashes in the date and price labels ("Sep 1 – Sep 9"): they now read "Sep 1 to Sep 9", per the no-dash UI copy rule.
- Dropdowns animate from their trigger (origin-aware scale + fade, 150ms ease-out), matching the env switcher.

## 2026-10-13 — Event lead contacts: an "Update leads" button replaces the CSV round trip
- **New "Update leads" button on `/customers/leads`.** It pulls every spin-the-wheel lead from the storefront and adds the ones Coop doesn't have yet, then shows how many were added.
  - *Why:* each event meant exporting a CSV from zoomyforpets.com/admin/spin-wheel and running `scripts/import-spin-leads.mjs` by hand.
  - *Where leads really live:* the booth form saves them in **Shopify**, in the shop's `custom.newsletter_subscribers` metafield (rows tagged `source: 'spin-win'`), not in a storefront Supabase table as the old comments said. Coop has no Shopify access, so it reads them through the CRM worker's new read-only `GET /api/spin-leads` (zoomy-crm `feat/api-spin-leads`), using the existing `CRM_API_URL` / `CRM_API_READ_TOKEN`. No new secrets.
  - **Insert-only.** Existing rows are never updated or removed, and pressing the button again is harmless.
  - *Decision:* a lead counts as new when its **contact** (email or Instagram handle) isn't in the table yet. The storefront allows one spin per contact, so this is safe. The table's own key (contact + time) can't be used: CSV-imported rows hold minute-rounded times and Shopify holds seconds, so every existing lead would have looked new.
  - *Decision:* a new lead's `collected_at` is its **consent time**, i.e. the spin itself. Shopify keeps a returning subscriber's original signup date, which is why a few CSV-imported leads show June/July dates. Existing rows are left as they are.
  - Prize ids (`peso300`, `toy-collar`, …) are mapped to the labels the table already uses (`src/spin-leads-sync.ts`). A prize Coop hasn't seen keeps its raw id until it is added there.
  - Fails loudly, never as "0 new": if the CRM worker or Shopify can't answer, the button says so and nothing is written.
- **New "Picky eater" field** (Oct 2026 booth form). It is saved by the button and by the CSV import, and shown as a column once any lead has it. Needs `supabase/spin_wheel_leads_picky.sql` (additive: one new column), **run on prod before the button is used**.
- The leads cache is now tagged, so new leads show up straight away instead of after the 30s cache window.
- Unchanged: unsubscribes. A lead removed from the Shopify list stays in Coop, because the button only adds.

## 2026-10-13 — Transactions page redesign
- **`/offline-sales/orders` uses the full width and groups sales by day.** Each day gets a header ("Sat, Oct 10, 2026 · 2 sales", or "Today" / "Yesterday"), and each row shows just the time, so the date isn't repeated on every sale.
  - Rows lead with what was bought, then the method, event, free-item, IG handle, edited/voided/oversold tags and a unit count. The total sits at the right.
  - Edit and Void are compact icon buttons beside the total (dimmed until you hover the row on a mouse, always shown on touch). Unvoid stays a labelled button on voided sales.
  - The running row number was dropped; it changed with every filter and page and didn't identify a sale.
- **Filters sit in one toolbar box.** On a phone the Method choices scroll sideways inside it instead of running off screen.
- **Count and pager:** "150 transactions" above the list and "Showing 1 to 10 of 150" with page numbers below (always visible). `PageInfo` now carries `total` (the filtered row count it already queried).

## 2026-10-13 — New/Edit event as a slide-over; persistent pager; colored statuses
- **Creating or editing an event opens a right-side panel** instead of an inline card that stretched across the full-width page. The list (or the event page) stays visible behind it.
  - Fields are grouped: Event (name, organizer), Where (venue, city), When, Cash, and Close out when editing.
  - **One date-range picker** replaces the two native date inputs: pick the first and last day on a calendar (future days allowed), see "Sun, Oct 18 to Tue, Oct 20, 2026 · 3 days". One pick makes a single-day event. The "runs alongside" note is unchanged.
  - Opening float has a ₱ prefix and quick picks (₱1,000 / ₱2,000 / ₱3,000 / ₱5,000). Errors show under the field they belong to.
  - Close out: Active / Closed toggle; "Counted at close" appears once Closed is picked.
  - Esc or the backdrop closes it; Cmd/Ctrl+Enter saves.
  - `Calendar` gained an `allowFuture` prop (default off, so the sales date pickers still block future days).
- **The Events pager is always visible**: "Showing 1 to 8 of 8 events", page numbers, and Per page 12 / 24 / 48 (multiples of 12 so tiles fill whole rows). `Pagination` gained `alwaysShow` (default off; other tables unchanged).
- **Status pills are color-coded** everywhere they appear (tiles, table, event page): Happening now green with a pulsing dot, Upcoming blue with a clock, Done neutral with a check.

## 2026-10-13 — Events pages use the full width
- **`/offline-sales/events` and each event page now span the whole content area** beside the sidebar (was a centered 896px column that left wide empty margins on desktop).
  - Tiles go up to 4 across on wide screens (`xl`), so a 12-event page always fills whole rows.
  - On wide screens the search box sits on the same row as the When/Sort filters instead of stretching across the page.

## 2026-10-13 — Events: Tiles / Table toggle
- **A Tiles / Table switch sits beside the event count on `/offline-sales/events`.** Table shows Event (name + place), Status, Dates, Orders and Revenue per row. Live events keep a green left edge. Clicking a row opens the event page, and the name is also a real link.
  - Search, When, Sort and pagination apply to both views, so switching keeps your place.
  - *Decision:* the chosen view is remembered per browser (`localStorage`, guarded) and defaults to Tiles. It's a viewing preference, not shared state, so it doesn't belong in the URL or the database.

## 2026-10-13 — Events page is a tile grid; each event has its own page
- **`/offline-sales/events` now lists events as a grid of tiles** (3 across on desktop, 2 on tablet, 1 on phone, 12 per page). Each tile shows the status pill, name, dates, place, revenue and order count, and the whole tile links to the event.
  - *Why:* every event was a full card with its cash box and analytics stacked inline (the live one expanded), so reaching older events meant scrolling past several screens of charts. Tiles keep the whole list scannable in one view.
  - Search, When/Sort filters, pagination, "New event", and pinning live events to the top (with the green ring) are unchanged.
- **New per-event page `/offline-sales/events/[eventId]`** holds what the card used to: header (status, dates, venue, organizer, revenue), Edit (inline form), cash reconciliation, and the full analytics panel, always expanded.
  - Orders use the same read-time event attribution as the list (`resolveOrderEvents`), so tile and page totals agree. Unknown ids 404.
  - The event-scoped "View all products" rankings page now goes back to that event instead of the list.
- Shared bits moved to `components/analyst/event-parts.tsx` (status pill, date range, cash reconciliation). Date ranges now read "Oct 10, 2026 to Oct 17, 2026" (no en dash, per the UI copy rule) and format in UTC so a date never shifts by a day.

## 2026-10-10 — One review view for a batch; unsaved edits are kept
- **A page in an open batch always opens in the batch review, on that page's tab.**
  - *Why:* clicking a file in a bulk upload opened the single-scan review, while "Review & commit N pages" opened the batch review: two different screens for the same pages, each with its own store and period fields, and edits made in one were not in the other.
  - The file rows in the uploader now link to `/uploads/batch/<batch>?page=<upload>`. `/uploads/<upload>` redirects there too when the scan is waiting for review inside an open batch, so the Files list and old links land in the same place. Committed, failed and single-file uploads keep the single-scan page.
  - The open tab is kept in the address (`?page=`), so Back, refresh and shared links return to the same page.
- **Edits made while reviewing are kept if you leave and come back.** Changed counts and flags marked as checked are saved in the browser per batch (`src/review-draft.ts`) and restored when the review opens again; they are cleared on commit.
  - *Decision:* drafts live in the browser, not in `gl_extractions`. That table must keep the reader's original values, because the writer profile learns from the difference between them and what the reviewer confirmed. Trade-off: a draft does not follow you to another device or browser. A draft is tied to the exact reading it was made on, so a page that is read again starts fresh.
- **Removed the "Scan reader" accuracy line from the Uploads page** (not wanted there). Each reading still records whether the writer profile was used, so accuracy can still be measured.

## 2026-10-09 — Scan reader learns the writer's handwriting from reviewed pages
- **Each scan is now read alongside an earlier copy of the same page that a person already reviewed, plus notes on the digits misread before.**
  - *Why:* in Phase 1 one person fills in the forms for both pilot stores. Claude can't be fine-tuned on one person's handwriting, but it learns a style well from examples sent with each request. In the Oct 9 test batch the reader got 1 of 210 handwritten numbers wrong: this writer's 8 was read as 5 (MPMLSCB03 drawer 82, read as 52).
  - **Reference page:** the newest committed copy of the same form page with at least 8 handwritten numbers. It prefers the batch's store when known, else any store (one writer). It is sent with its confirmed values and an instruction never to copy them. Near-blank pages (page 4) get no reference.
  - **Writer notes:** built from every cell a reviewer changed in the last 40 committed scans (the reader's value in `gl_extractions.rows` compared with the confirmed value in `gl_inventory` by `source_upload_id`). They name digit confusions ("this writer's 8 was misread as 5"), missed values and stray marks, with recent examples.
  - **Row totals settle doubtful digits:** the system prompt now says ending on hand is stockroom + drawer + selling + delivery (true for 13 of 14 Staging rows that have an ending). When a row doesn't add up, the reader re-reads the doubtful digit and records the other reading in the hint, or flags the row.
  - **Learned from the connected database, nothing hard-coded:** Staging learns from Staging reviews, prod from prod reviews. Prod starts with no profile and reads exactly as before until its first pages are reviewed. Any error building the profile falls back to the old read. `GL_WRITER_PROFILE=off` turns it off.
  - **Cost and speed:** a read with a reference sends one more page image (about 440 KB PDF for page 2). The system prompt is prompt-cached; the reference is not, because each form page gets a different reference so a cache write would never be reused. Building the profile gives up after 8 s (the upload then reads the old way), and the reviewed-scan reads are kept in memory for 60 s so a 5-page batch doesn't repeat them.
  - **Store scope:** a store-scoped user's reads only use references and corrections from their own stores, and their accuracy line counts only those stores.
  - Accuracy counts every value that was written or that the reader saw, so a stray mark read as a number counts against it. Digit notes only use single-digit misreads; swaps like 15 vs 51 count as other misreads instead of becoming noisy digit notes.
  - **Measured:** each staged extraction records whether a profile was used (`rows.reader`). The Uploads page shows "Scan reader · X of Y handwritten numbers read right in the last N reviewed pages", and once there are pages from both groups, the rate with and without the reference.
  - The review gate is unchanged: nothing is saved to inventory until a person confirms it. No schema change.

## 2026-10-08 — Ask Coop reads the whole database except secrets (Train 3)
- **Access.** `run_query` reads every `public` table and view by its own name. The view-per-table model hid every new table and column until someone re-ran SQL, and it narrowed the owner's "everything except passwords and credentials" without saying so.
- **The lock stays in the database.** The read-only login gets `SELECT` plus `BYPASSRLS`. One whole-word secret-name rule (password, token, secret, key, pin, hash, credential, with a reviewed `pos_settings.key` exception) and the Zoomy-only tenant fence (`gl_*`, `company_*`, `companies`) close tables and columns. The allowlist is 29 views.
- **Future objects.** An event trigger re-applies the rule on every DDL, and a 5-minute pg_cron job backs it, because Supabase skips user event triggers for superusers and reserved roles. A daily drift job shows up in `/api/chat/health`.
- **App layers.** A value scanner hides secret-shaped values that sit under innocent names, and fails closed past every bound. `list_tables` and `describe_table` read the live schema. A 66-case attack suite covers the parser and scanner. Two limits are accepted: string-function splitting of a secret, and X58 text in Postgres logs.
- **Owner decision.** `digest_archive.bundle` stays queryable (the UI still never selects it).
- **Catalog.** A runtime catalog generated from `knowledge/data-catalog/` drives the prompt, the page map and the go-links. The `tables.md` edits live outside git. `crm-tools.md` is deferred to Train 4.
- **Answers.** A new default view, `pos_orders_completed`, sits next to `pos_orders`; the status lint now fires only on raw `pos_orders` with no status filter. Event stock keeps its Train 1 view (`coop_explore_stock_event`). "Completed" means what the dashboard counts: every order that is not voided (`status is distinct from 'voided'`, a null status included), the same in `query_metric`, the view, the coverage line and the Offline Sales page; in practice status is only `completed` or `voided`. The `stock_on_hand` and `stock_cover` registry metrics arrived, and a code-written basis note is added.
- **Cost cap.** Each question has a cost cap in input-token equivalents: `CHAT_TURN_BUDGET` (default 300000); past it the turn stops with a "try a narrower question" line.
- **Go-links.** The chat can open 18 dashboard destinations (was 8), from the catalog's page map (`components/analyst/coop-chat.tsx` `APP_PATHS`).
- **Health.** `/api/chat/health` adds `drift` (the daily drift job's newest time and count) and `uncatalogued` (open tables missing from the catalog).
- **Website.** When the CRM is configured, the prompt says Website totals come from live orders through `get_channel_report`, and the gap line names what is still not readable (customers, carts, order lists).
- **Aliases.** The `coop_explore_*` views stay as aliases until a later PR.
- **Train 2 merged in.** Its final fix wave (one event-label rule, `min(min(btrim(e.name) collate "C")) over (partition by lower(btrim(e.name)))`, and a parser that accepts only `collate "C"`) now governs the base-table examples too: one label rule across the skill, E01-E18 and the tool descriptions.
- **Apply order.** By hand on staging: `coop_chat_explore_direct.sql`, then `coop_chat_default_views.sql`, then `coop_chat_stock.sql` (it needs the `coop_chat_ro` role from `coop_chat_readonly.sql`; the readonly checks (b) now expect ten grants). Check with `coop_chat_explore_direct_checks.sql`; `coop_chat_explore_checks.sql` is for the Train 1 state only. PROD waits for zoomy-pos to revoke public execute on its write RPCs.
- **Rollback.** Unset `EXPLORE_MODE` first (or deploy a pre-Train 3 app): the prompt names base tables the rolled-back login cannot read. Then `coop_chat_explore_direct_rollback.sql`, `coop_chat_explore.sql` and the Train 1 checks.

## 2026-10-07 — Ask Coop reads the website CRM (Train 4)
- **Four GET-only tools.** Website customers, orders and abandoned checkouts live only in the CRM Worker, so Ask Coop gets `get_crm_metrics`, `list_crm_orders`, `list_crm_customers` and `list_crm_checkouts`. Totals, groups and paging are computed in code; results chart and pass the number check.
- **Decision: the model never sees a URL, the token, a checkout link, a voucher code, the raw Shopify blob or free-text line-item properties.** The chat has its own guarded client (GET only, one base URL, endpoint and parameter allowlists, read-scoped token, 5 s / 4 MB / 8 GETs / 6 calls per turn). Both it and the pages share one field allowlist (`src/crm-project.ts`). This replaces the spec's "value scanner reused" for CRM data (owner sign-off in the PR).
- **`get_channel_report` (any period) reads through the same client.** Its Website row uses the new client; the temporary Train 2 exception for the old reader (`src/crm-data.ts`) is gone.
- **Decision (owner): customer contacts reach the model unmasked.** Email, phone and names from the CRM tools go to the model, the Anthropic API and the browser's localStorage chat history without masking. This departs from `knowledge/best-practices/pii-and-secrets.md` ("mask at the read seam"), by owner decision and on the same precedent as Explore. Still never returned: checkout links, voucher codes, the raw blob.
- **Decision: a field allowlist replaces the spec's "value scanner reused".** `src/crm-project.ts` copies only listed fields, so a field the Worker adds later is dropped until added on purpose; no scan of values is run.
- **Decision: customer text is untrusted.** It is cleaned, capped and marked in every result. An answer that used CRM or Explore text shows links as plain text. There is no send or write tool, so injected text has nowhere to go.
- **Three prompt states.** The prompt text depends on: no CRM env; CRM env set with `CHAT_CRM_TOOLS=off`; tools on. `get_digest` and `NOT_STORED` are true in all three, so the model never claims tools it does not have.
- **Env.** `CRM_API_URL`, `CRM_API_READ_TOKEN`; optional kill switch `CHAT_CRM_TOOLS=off` hides the tools without touching the Website CRM page.
- **Known limits.** Only the Worker enforces that the read token cannot open `/admin` (the dashboard never calls it, and a test pins that). Customer text can only be labelled untrusted, not stopped.
- Best practice: `knowledge/best-practices/chat-readonly-api-tools.md`.
- **Merged onto Train 3.** The CRM tools sit after `get_channel_report` next to Explore's `list_tables` / `describe_table` (15 tools with the CRM, 18 with Explore too; the strict limit is 20). The per-turn "Not available" line keeps the three CRM states and appends the catalog-built "Not in the database" line from the same flags (`DataFlags {website, crm}`).

## 2026-10-07 — Ask Coop digest periods and charts (Train 2)
- **Digests by date.** Ask Coop reads digests by date in Philippine days. `window_from` is a PH-midnight `timestamptz` and was read with `slice(0,10)`, which showed 27 Sep for a window starting 28 Sep. PROD holds mixed windows (weekly, about a month, rolling 30 days, re-runs), so every stored window is listed per turn (newest re-run only), and `get_digest` can pick the one covering a date.
- **Any period per channel.** New `get_channel_report`: Shopee and Lazada from the digests' per-day `daily` data (merged per channel and day, newest digest wins), Website from live CRM orders, Offline from POS. AOV is recomputed, never averaged. Old windows without `daily` are summed only when they tile exactly, and overlapping ones are refused as "not combinable". Website units are "unknown" when the CRM has no line items. The chat route now passes `getCrmOrders` to this one tool: a deliberate, temporary architecture exception (aggregates only, fence test updated) that Train 4's GET-only CRM tools replace.
- **`recent_weeks` removed.** It matched weeks by Monday and showed a month as a "week"; `get_channel_report` replaces it.
- **Two-dimension charts.** Event-by-pet results draw as grouped bars, 100% stacked or small multiples (one colour per series), with a code-written note for every group over 10% untagged and display spelling merged to the most frequent variant. No SQL to apply.
- **Framing rule (EXP-08).** Explore skill rule that a claim about a group must hold for every row (no "both venues" overclaims); golden A07 and a fixture trap pin it. Explore skill budget raised to 6,600 tokens (final measure about 6,494 after the fix wave below).
- **Not saved into reports.** `get_channel_report` charts, like `get_digest` charts, are not saved into reports.
- **Final review fixes.**
  - **One event-label rule.** EXP-04 and EXP-06 contradicted each other (and the few-shot taught `lower()`), so live A7 showed lower-case event names. Now one rule: group by `lower(btrim(e.name))`, label with `min(min(btrim(e.name) collate "C")) over (partition by lower(btrim(e.name))) as event` (one capitalised spelling per event, never split across pets). EXP-04 points to EXP-06. The Explore validator now allows `CollateClause` for collation `"C"` only (negative corpus row X17 uses `en_US`).
  - **Venue rule.** When the question names venues or malls the SQL selects the venue column too (venue, event, pet, measure), which feeds the venue-level untagged note.
  - **Channel reports draw themselves.** In live A8 the model typed a table and no chart appeared; the loop's backstop now auto-draws a `get_channel_report` result (chart first, table twin) when no render tool ran.
  - **Coverage notes name their sources.** Every Shopee or Lazada row now says which digests supplied the days ("per-day sales from digests Sep 1 to Sep 27, 2026; ... (every day covered)") so the model no longer says it did not check.
  - **CRM exception narrowed.** The architecture test pins the chat's `@/src/crm-data` imports to exactly `crmConfigured` and `getCrmOrders` (Train 4 replaces them with GET-only tools).
  - **Explicit x still pivots.** Live A7: the model called `render_chart` with kind `grouped_bar`, x `event`, y `revenue_php`; an explicit x skipped the two-dimension pivot and drew one plain bar chart. With a non-auto kind, an x naming a category column now picks the groups.
  - **`get_digest` covering** rejects impossible dates (2026-02-30), sharing `isRealDay` with `get_channel_report`.

## 2026-10-07 — Ask Coop fast path (Train 1)
- **Ask Coop fast path (Train 1).** The per-turn context no longer calls contacts, free-form questions or stock unavailable when Explore is on (it did on every turn in PROD). The chat now sends the open page, and dashboard links pasted in a question are described from a page map, so "this" means the page's data. Explore can read stock (5 views over 4 zoomy-pos sources; `coop_explore_stock_event` is the default) with sellable Event stock as the default basis, because two kinds of "stock" exist and the dashboard forecast uses Event. `pos_locations` was left out (it may not exist on staging or PROD), and `coop_chat_explore.sql` now stops in step 0 with a clear message if a stock source or `pos_inventory_by_location.location` is missing. Needs `supabase/coop_chat_explore.sql` re-applied on staging and PROD.

## 2026-10-08 — BoxMe (Online) inventory is live data, not a stub
- **What:** the BoxMe channel of `/inventory?channel=online` now shows real BoxMe warehouse stock and replaces the D13 stub. Per SKU it shows Available, Awaiting pick, Reserved, Incoming, Damaged, next expiry, the Stratpoint Offline count (Office + Event) and a "Lasts" estimate. Above the table:
  - a freshness pill
  - a four-total strip
  - status chips that also filter the table
  - Line pills and search
- **Below the table:**
  - an Expiring soon list
  - a Catalog match card listing POS products not at BoxMe and BoxMe SKUs unknown to POS
  - the existing marketplace analytics, under their own heading (D13 kept)
- **Product page:** `/inventory/[sku]` gets a BoxMe card with the per-warehouse split and a daily available-units trend. The KPI block is now labelled "Stratpoint (Offline)" instead of a hard-coded subtitle. Arriving from the BoxMe table shows the BoxMe card first, and Back returns to the BoxMe tab.
- **Decisions:**
  - **Separate `boxme_*` tables, not a `'boxme'` row in `pos_locations`.** BoxMe owns its numbers, so mirroring them into POS lots would collide with POS sales, FEFO and the stock RPCs.
  - **Writer is zoomy-observability.** Its `boxme-sync` job (GitHub Actions, daily 07:30 Manila, ahead of the 08:00 stock digest) owns `supabase/boxme_inventory.sql`. This app only reads.
  - **No fixed IP.** BoxMe's docs say an IP whitelist is mandatory, but our key works from unregistered IPs (VPN and local tests). A static-IP proxy (`BOXME_PROXY_URL`) is the fallback if BoxMe starts enforcing it.
  - **Join on `seller_sku = product_id`.** All 20 BoxMe SKUs match `pos_products` on Staging.
  - **Status:** Out at 0 available. Low at or under BoxMe `min_quantity` (or the POS threshold when that is unset), or under 14 days of cover.
  - **"Lasts":** uses day-over-day drops in stock (restocks ignored) once 7 days of daily snapshots exist. Until then it reads "Building history".
  - **Freshness:** stale after 26h, a banner on a failed or partial run, and a key-expiry warning inside 14 days.
- **Files:**
  - `src/boxme-inventory-{data,compute}.ts`, `src/boxme-format.ts`, `src/boxme-mock.ts` (demo data from a real BoxMe dry run)
  - `components/analyst/boxme-{inventory-view,inventory-table,sku-card}.tsx`
  - `src/inventory-status.ts`: the shared status pill styles, now importable by server components
  - new `POS_TAGS.boxme` tag
- **Database:** `boxme_*` applied to **Staging only**. Prod waits for sign-off.
- **Tests:** `test/boxme-inventory-compute.test.ts` (15).

## 2026-10-07 — Event tiles get "View all products" (event-scoped rankings)
- **Each event tile's Top sellers block now ends with "View all products →".** It opens Product rankings scoped to that event (`/offline-sales/rankings?event=<id>`), with the Products and Bundles tabs, sort, search and paging the overview's View all already has.
  - *Why:* the existing View all ranks every offline sale together; the team wanted the full list (including the "kulelat" bottom sellers) for one event.
  - **Carries the tile's state:** the active Day pill (`&day=`) and the Revenue/Units + Top/Bottom toggles (`&sort=`, `&dir=`), so the full list's first rows match the tile's top 5. Multi-day events show the same Day pills on the rankings page.
  - Same order set as the tile: read-time resolved event attribution (`resolveOrderEvents`), then the optional day filter. An unknown event id is a 404; a `day` outside the event's dates falls back to all days.
  - Header names the event and the back link returns to Events. No schema change.
- Rankings range label reads "1 to 10 of 42" instead of using an en dash (UI copy rule).

## 2026-10-07 — Upload review shows only this batch's pages; dark-mode date icons
- **"Pages uploaded with this one" no longer pulls in other uploads.**
  - *Why:* the strip predates batch uploads. For a scan not yet committed, it guessed the form's pages as "anything the same person uploaded within 12 hours". A batch of pages 2 and 3 therefore showed pages 1, 4 and 5 from earlier test uploads, which was confusing.
  - **Now a scan in an upload batch shows exactly that batch's pages,** labelled "Pages in this batch". Pages with no readable scan in the batch show as empty ("No readable scan of this page in this batch"), and a **Review the batch** link opens the batch review.
  - Committed scans still show the pages committed into the same store and period. The 12-hour guess remains only for older uploads that have no batch.
- **Calendar icons in dark mode:** native controls now follow the app theme (`color-scheme` on `:root` / `.dark`). The date pickers' calendar icon is visible on dark fields, and scrollbars and native select popups match too.

## 2026-10-07 — Goldline works on phones (desktop unchanged)
- **Checked every Goldline page at phone width (390 px) against Staging data.** Nothing scrolled sideways, but several screens were hard to use. Every fix applies **below the tablet breakpoint only**; desktop renders exactly as before (checked).
  - **Row editor (scan review and batch review):** each row is now a card with all five counts as labelled, larger fields (Stockroom · Drawer · Selling · Delivery · Ending), the reader's hint and **Looks right**. Before, only two columns fit and the rest needed side-scrolling. "Go to next flag" finds whichever layout is showing.
  - **Scan preview:** phones can't show a PDF inside a page (it rendered as a blank box), so it becomes a **View the scan** button that opens the phone's PDF viewer.
  - **Store health:** a card per store (score, form status, in stock, cover, dead stock, low · out) instead of a squeezed table.
  - **Uploads:** a card per file (name, type · time, status, delete).
  - **Inventory:** the status filter is one swipeable row instead of two-line labels.
  - **Summary tiles** are tighter across Overview, Stores, Inventory, product page and Store health. The Overview's three tiles sit two per row.
- **Review fixes:** the Inventory filter wrapper disappears from layout on desktop (`md:contents`), so the desktop filter row is pixel-identical. The phone lists carry `role="list"` for screen readers. Upload cards show a rejected file's reason as text, since touch screens never show tooltips.
- **No em/en dashes in UI copy.** About 60 user-facing strings were rewritten: error messages, page copy, date ranges ("Oct 6 to Oct 7"), "Showing 1 to 25 of 263", and split-file names ("cubao (page 2 of 5).pdf"). The rule is now in the workspace `CLAUDE.md` ("UI Copy"). The scan reader's own instructions are unchanged, since they aren't user-facing.
- **Local dev:** `DEV_AUTH_AS="goldline:company_admin,coop_admin"` gives the dev-bypass session memberships so tenant pages render locally. It has the same double gate as `DEV_AUTH_BYPASS`, so it's inert on any deployment. The layout's "Zoomy viewer" check now follows the session's view like a real one (unchanged without `DEV_AUTH_AS`).

## 2026-10-07 — Environment switcher (Staging ↔ Production) for Coop Admins
- **Who sees it:** anyone who **holds a Coop Admin role**, in whatever view they're using. A Coop Admin who's in the Goldline or Zoomy view still sees it. It's checked on the server from the person's memberships; people without that role never get it.
- **Header pill** ("Staging" / "Production", colour-coded blue / purple), styled after the reference console:
  - Its menu lists the two environments with a colour rail, marks the current one **Active**, and links the other to **the same page** on that site, keeping filters and anchor.
  - A **Manage environments** link sits at the bottom.
  - A thin colour strip along the top of the header (thicker in Production) shows Coop Admins where they are.
- **Only two environments:** the develop branch also deploys to Staging.
- **Decided: link between deployments, not switch the data source.** Each environment keeps its own database keys and sign-in, so the Staging site never holds a production key and Staging stays prod-free. That also works with prod and Staging being on different Supabase accounts.
- **No settings needed on either Vercel project.** The environment list lives in code (`src/coop-env.ts`).
- **Each site knows which environment it is from the database it's connected to,** not from the address it was reached on (a site can be served from deployment URLs, branch aliases or custom domains).
  - The **Production confirm fails closed:** only the Staging database counts as Staging, so anything else, including an unrecognised database, still asks for PRODUCTION.
  - *Why:* the regression review caught that an address-based check would treat the prod deployment as Staging when opened through a non-canonical URL, which would skip the confirm and mislabel the audit entry.
- **Manage environments (`/admin/environments`),** read-only, for Coop Admin role holders in any view. For each site it shows the address, whether it's up and connected to its database, the deployed branch and commit, and the database (ID partly hidden). It reads each site's new public **`/api/health`**, which returns only those facts; no data, no secrets.
- **Production safeguards:**
  - In Users & Roles on Production, **Suspend** and **Remove access** require typing **PRODUCTION**. This is checked in the server actions too, not only in the UI. Reactivating is unaffected.
  - Each access change records its **environment** in `company_user_audit.env`, via the additive `supabase/company_user_audit_env.sql`, applied to Staging. Until that's applied to prod, the audit write falls back to the old row, so no entry is ever lost.
- **To use it on Production:**
  - The prod site needs this code deployed; until then Manage environments shows prod as "running an older version".
  - You need a Coop Admin role in prod's own `company_users` (reviewed SQL), because each site checks its own database.
- **Other review fixes:**
  - `/api/health` reuses its database check for 20 s, so repeated hits can't load the database.
  - Manage environments distinguishes "behind Vercel protection" and "unexpected response" from "not reachable".
  - The switcher keeps the current #anchor (read at click time), and the Active row is readable by screen readers.
- **Tests:** database-based environment detection, the fail-closed guard, links and the confirm rule (`src/coop-env.test.ts`), plus the server-side Production guard (`test/admin-actions.test.ts`). Dev-only preview at `/dev/env-switcher`.

## 2026-10-07 — Goldline pages load faster (and stay fast at 300 stores)
- **Measured first** on Staging, from Manila, one run per request:

  | Page | Before | After |
  |---|---|---|
  | Inventory board | ~800–900 ms | ~170–310 ms |
  | Action Feed / Store health | ~240–290 ms | ~100–145 ms |
  | Overview | ~400–450 ms | ~125–200 ms |
  | Product page | ~140–200 ms | ~115–190 ms |
  | Stores | ~110 ms | ~90–150 ms, now bounded at scale |

  Every page also shows an **instant loading screen** on navigation.
- **Why it was slow:**
  - **Chains of sequential round trips.** The Overview made ~7 database reads one after another, and the Inventory board ran two loaders back to back.
  - **The session and company list were re-read several times per request.**
  - **Reads that grow with history:** the Stores page shipped every sales row ever uploaded to the app, and the old Counts loader read every count period.
  - **Missing indexes:** every read filters counts by period *end*, but the indexes led with period start, so those reads scanned the company's full history.
- **Database (additive; applied to Staging):** `supabase/goldline_perf_indexes.sql` adds:
  - period-end indexes on `gl_inventory` (company, company+store, company+item), `gl_sales`, open `gl_shipments` and `gl_uploads(status)`
  - **`gl_sales_rollup`**: the Stores page's per-store and per-SKU sums, computed in Postgres and verified against sample rows
  - **`gl_count_sources`**: the board's latest-count header (scans, pages, review count) in one call instead of three
- **App:**
  - **Reads that don't depend on each other run in parallel** (Overview, Inventory board + count header, Action Feed counts alongside the period lookup).
  - **Big reads (counts, sales) fetch pages in parallel.** `fetchAllRows` now takes `{concurrency}`, which requests several 1000-row pages at once and stops at the first short page. It returns the same rows in the same order (tested). At the 300-store ramp this turns hundreds of sequential page waits into a quarter as many.
  - **Cached reference data:** the catalog, store list and supply side (settings, lead times, warehouse) are cached per company for up to 10 minutes (`src/goldline-ref-data.ts`). Every save that changes them (price, hide, warehouse, shipments, supply settings) expires the cache immediately, so edits show on the next load.
  - **Per request:** the session and nav context are read once (React `cache`), and company names are cached for 5 minutes.
  - **Loading screens** (`loading.tsx`) for Overview, Stores, Inventory, the product page, Action Feed, Store health and Uploads.
  - Dev-only `/dev/perf` page that times each loader (timings only; 404 in production).
- **Review fixes:**
  - The Action Feed's early counts window is now ~25 days of lag (twice-monthly counts) instead of 60, so it doesn't over-read at scale.
  - Supply settings clears the cache even if the save fails partway.
  - Linked-sales lookups fetch 2 pages at a time.
  - Upload review screens get their own loading screen.
  - `/dev/perf` runs only in development.
- **Note:** catalog or store changes made directly in SQL (seeds, onboarding new stores or products) take up to 10 minutes to show, because they bypass the app's cache expiry.

## 2026-10-07 — Goldline Inventory board: counts + forecast in one view, plus the warehouse
- **Counts and Forecast are merged into one Inventory board** (`/stock`), built like Zoomy's Inventory page. The store picker includes **All stores (N)**. The old `/stock/forecast` redirects here and keeps its `?store=`.
- **Columns:** Product · Status · Price · On hand (back room = stockroom + drawer · on display) · Trend · this month · last month · 3 months · **Lasts** (days, or months for slow movers) · **Need** · **Warehouse** · **Ship by** · ⋯.
- **Controls:**
  - Sort any column; the default is most urgent first.
  - Filter by status (Needs action / Out / Healthy / Not enough data) and by product line, and search.
  - Show hidden products, paging, and cards on mobile.
  - Clicking a row opens the product page.
- **The supply side,** from the business's own sheet columns:
  - **Benta per month** is the pace.
  - **How many months will it last** is Lasts.
  - **Ilan ung need ng <store>** is Need: a top-up to two cycles of cover, less anything already on the way.
  - **Ilan pa ung nasa warehouse** is Warehouse.
  - **Gano katagal umabot sa store** is the per-store delivery time, which gives **Ship by** (run-out date − delivery time; "Now" once that's past). The header says when a send today would arrive.
  - **Gano katagal gumawa** is the per-product-line production time, which gives **Produce by**: when the warehouse, after covering every store's need, runs dry, minus production time. It shows "produce now" if needs already exceed stock.
- **Tiles:** Reorder now · Ship now · Warehouse short · Produce soon (within 2 weeks).
- **Actions (⋯ menu and header):**
  - View product page.
  - **Record shipment** (warehouse → store). It is atomic: it refuses more than the warehouse holds and shows "on the way" until the store's next count records the delivery. **On the way** lists shipments, each with Cancel, which returns the units.
  - **Edit warehouse stock**, **Change price** (logged to `gl_price_changes`), and **Hide product**.
  - **Supply settings:** company defaults, per-store delivery days and per-line production days.
  - Store-scoped roles can ship and set their own stores' delivery times, but not company-wide values.
- **Sample data:** the warehouse stock and lead times aren't gathered yet, so `supabase/goldline_supply.sql` seeds **sample values** (`is_sample`). A banner says so, and anything edited in Coop is saved as real. The seed:
  - production: lip ~30 days, lashes/accessories ~45, the rest ~21
  - delivery: Metro Manila 2 days, Visayas 6, Mindanao 8
  - warehouse: a deterministic 0–399 per item, a few at 0
- **Data (additive, applied to Staging):**
  - New tables `gl_supply_settings`, `gl_line_lead_times`, `gl_store_transit`, `gl_warehouse_stock`, `gl_shipments` and `gl_price_changes`; plus `gl_products.hidden`.
  - New RPCs `gl_record_shipment`, `gl_cancel_shipment` and `gl_set_price`, which are service-role only.
- **Regression-review fixes:**
  - **Dates:** they use Philippine time (the server's UTC date was a day behind before 8am Manila).
  - **Cancelling a shipment:** a shipment due to have arrived can't be cancelled, which would put stock back that's at the store; it shows "due · awaiting count".
  - **Writes check their targets:** they verify the product, store and product line exist in the company, and a store-scoped role with no stores is denied rather than treated as unrestricted.
  - **"Ship by":** it clears once what's on the way covers the need, so the "Needs action" filter matches the Ship now tile.
  - **Store-scoped roles:** they don't see warehouse-wide flags, which would be computed from their stores only.
  - **Shipping from "All stores":** it requires picking a store.
  - **Price changes:** an unchanged price isn't logged.
  - **Loader:** it appends instead of copying arrays, and linked-sales lookups are chunked.
  - **Verified in a browser:** the store and product pickers work inside the dialogs.
- **Shared logic and tests:**
  - Pure, tested `src/goldline-supply.ts` (13 tests). It builds on `storeMovement`, so statuses match the Action Feed and the product page.
  - The "sold per month from counts" logic is now `countedSoldByMonth`, shared with the product page.
  - Dev-only preview at `/dev/goldline-inventory` (404 in production).

## 2026-10-07 — Goldline product page: sales and stock, month by month
- **New page `/stock/[...item]`** for Goldline. It is the per-product view Zoomy already has, and that Nichido's POC sketched.
  - Header: the product name, item code, price and bestseller ★.
  - **Four headline numbers:** on the shelf now · status · sold last month · suggested order.
  - **The sales-and-stock chart:** 3 real and 3 forecast months, an optional vs-last-year comparison, the stock line with delivery ▲ markers, and "runs out".
  - **What the store counted:** every count with its A/B half, the latest 6 shown, with "Show all".
  - **How many sold:** a month-by-month table.
  - Reached by clicking a product on **Inventory** or **Stock forecast**, or an item card on the **Action Feed**. These are now full-row links to that store's view; the Action Feed button keeps its own action.
- **Decisions (plan §11):**
  - **Where "sold" comes from.** It's estimated from consecutive counts today (last on hand + delivered − this on hand, by the month each count ends in; a count that rose with no delivery is skipped, not read as zero). A product switches to the **sales report** automatically once its POS SKU is linked and that store has sales rows. The page always names its source, and a **register check** (counts vs register, within ±2 units or 10%) appears for linked products.
  - **Per store, plus "All stores".** The store picker includes "All stores (N)". The totals add up each store, carrying a store's last count forward through a month it missed. The suggested order is each store's own order added up, so an overstocked store can't hide one that's out. Store managers only see and total their own stores.
  - **Monthly bars.** The A/B half-month detail lives in the counts table.
- **The page agrees with the other stock pages.** Status, cover, stock-out date and suggested order come from the existing movement engine (`storeMovement`), so it matches Stock forecast and Action Feed. A store with nothing sold in 2 cycles reads "Not moving".
- **Empty and early states:** "Not counted yet" when no visible store has counted the product. "Not enough history yet" (the chart starts after a product's second count) while still showing on hand and the counts.
- **Shared chart:** `StockSalesChart` now treats a missing value as "no data" (no bar, no point) instead of 0, and says "last counted this week". Zoomy always passes numbers, so its page is unchanged.
- **Regression-review fixes:**
  - **Current month in the projection:** the projection now includes the rest of the current month. A store counted on the 15th still has half a month of selling ahead, so "runs out" was about half a month late and can now land on the current month.
  - **Missing from the latest count:** a product the store's latest count left out reads "not on the store's latest count" instead of showing stale figures.
  - **Deliveries:** a delivery on a count with no on-hand figure carries to the next count.
  - **Missed counts:** sold is spread over the days between counts by month, so a missed count doesn't pile two cycles into one month.
  - **Partly linked sales:** linked sales fill their months and the counts fill the gaps.
  - **Route:** it is a catch-all (`/stock/[...item]`), because real item codes contain "/" (e.g. `24/7SEPMM`), and a malformed address now gives a 404.
- **Built as:**
  - Pure, tested `src/goldline-product.ts` (22 tests), with `productView` shared by the page and a dev-only preview at `/dev/goldline-product` (synthetic data; 404 in production).
  - A company- and store-scoped loader that reads one item's ~15 months of counts plus linked sales, paged.
  - No schema change.
  - Status labels are now shared between Stock forecast and this page.

## 2026-10-07 — Uploads: tap a finished file to open its review
- In the batch file list, a page that has been read is now a **fully clickable row** that opens that page's review (`/uploads/[id]`). Previously you had to aim for a small "Open" text button.
  - The row highlights on hover and shows a chevron, and it is a single keyboard stop with an inset focus ring and a label such as "Review 2.pdf (page 2)".
  - Rows still uploading or failed keep their Retry, Cancel and Remove buttons, which sit above the row link.

## 2026-10-07 — Multi-file uploads: a store's whole form in one go, with progress that follows you
- **Batch uploads (one store's inventory form for one period).**
  - Drop or browse several files at once: a PDF per page, one PDF with every page, or both, plus a sales CSV if needed.
  - Multi-page PDFs are **split into pages in the browser** (pdf-lib, loaded on demand), so every page goes through the existing read → review pipeline with its own progress. This also fixes a gap: a 5-page PDF used to have only one page read. The upload route now refuses multi-page PDFs from any other caller with a clear message.
  - Up to 20 files, 25 MB each.
- **Store and period are entered once per batch.** They're prefilled from page 1's printed header (tagged "Read from page 1 — check it") and apply to every page, so pages 2–5 no longer need them re-typed and all pages land in one Inventory count.
  - **Store is now a searchable dropdown** of the company's stores ("1 · CUBAO"), with "Other store code…" for stores not listed yet. This applies on the batch uploader, the batch review and the single-scan review. `gl_stores` currently holds the 5 stores from the Nichido POS sample.
- **Reading queue.** Files are read 2 at a time.
  - Each row shows the file type, name, size, a live status ("Uploading 40%", "Finding the page…", "Reading page 3 · 60 items", "Page 3 · 2 to check") and its own bar.
  - Each row has Retry, Cancel and Remove.
  - The batch shows an overall bar with a time estimate, and a pages 1–5 strip marking pages that are in, missing or duplicated.
  - A CSV waits for the period.
  - A reload or tab close while uploading asks for confirmation first.
- **Progress follows you.** The queue lives in the app shell, which stays mounted across in-app navigation, so uploads keep running on other pages.
  - A compact indicator shows bottom-right on desktop and as a slim bar under the header on mobile ("Reading 3 of 5", bar, current file, View).
  - When done it turns into "5 pages ready to review → Review" and can be dismissed.
  - It's hidden on the Uploads pages, where the full panel is.
- **Batch review** (`/uploads/batch/[id]`).
  - Store + period once at the top.
  - **Page tabs** with each page's open-flag count (✓ when clear), plus duplicate and missing-page markers.
  - Each tab has the scan (click to enlarge), the confidence card and the rows with the flag navigator, the same tools as single-scan review.
  - A sticky bar always says what's left ("Resolve 2 flagged rows first", "Page 3 was uploaded twice…") and offers "Go to next flag", then **Commit all N pages**.
- **Atomic commit — one Postgres transaction (`gl_commit_batch`).** It locks the batch row, so two simultaneous "Commit all" clicks serialize and the second is refused.
  - It requires **exactly** the batch's pages awaiting review: none may be left behind, and none may still be reading.
  - It refuses a repeated item code, whether across pages (a page scanned twice) or within one page. The error names the code.
  - It upserts every count and closes the pages and the batch together, so a failure leaves nothing half-applied.
  - Same authorization, store scope and validation as a single-page commit. Service-role only; applied to Staging.
  - *Why a DB function:* the regression review showed that sequential client-side writes could double-commit under a race, or strand pages after a mid-way failure.
  - A page that's still reading blocks the commit inside the transaction. A page whose upload lands after the commit is marked failed with "Start a new batch to add it", so a page is never stranded in a closed batch.
  - **Deploy order:** the app now calls `gl_commit_batch`, so apply `supabase/goldline_upload_batches.sql` to an environment **before** its code ships there (Staging is done; prod goes in the additive promotion pass).
- **Data:** new additive `gl_upload_batches` + nullable `gl_uploads.batch_id` (`supabase/goldline_upload_batches.sql`; RLS on, API roles revoked; applied to Staging). Background processing for bulk multi-store uploads stays a later phase.
- **Review hardening:**
  - The batch review merges pages that finish reading while it's open (it never commits a page that was still empty), keeps your edits across refreshes, and keys tabs by upload.
  - Password-protected PDFs are refused with a clear message, in the browser and in the route.
  - Store and period typed before the first upload are saved once the batch exists. Saves are debounced and no longer run inside state updaters.
  - Cancel works while the batch is being created. Retry only applies to failed or cancelled files.
  - A CSV never joins a batch, and a batch's store is checked against your store access.
  - The page refreshes once per burst of finished files, not after every file.
- **The scan preview now follows you as you scroll** (single-scan and batch review, desktop). It pins just under the header, sized to the viewport.
  - *Root cause:* the shell's `<main>` was `overflow-y-auto` while the window does the scrolling, which silently disabled every `position: sticky` inside pages.
  - `<main>` now uses `overflow-x-clip`. This also brings back Channel Compare's sticky panels (offset below the header) and Health's condensing header (now listens to the window).
  - The batch commit bar is sticky inside the content column instead of `fixed`, so it no longer spans under the sidebar, and it sits above the mobile tab bar.
- Pure rules tested (`src/upload-batch.ts`). typecheck + full suite (2522) + pagination guard pass; impeccable detector: no findings.

## 2026-10-07 — Users & Roles: role chips color-coded by company
- Access chips now carry their company's color, the same hue as its badge in the header view switcher (`companyHue`): Goldline gold, Zoomy green, any other company its own stable hue. A company reads the same everywhere. Coop Admin chips are a neutral tint with a shield icon.
- The same colors appear in the "+ Add access" menu (color dot per company, shield for Coop Admin) and on the Invite panel's role tiles.
- Status is shown only when it's the exception: an amber dot plus "(invited)" for invited, dashed and faded with "(suspended)" for suspended. "Active" is the unmarked default, so a green status dot no longer competes with Zoomy's green. The legend now reads: chip color = company · Coop Admin · Invited · Suspended.
- Review (code-reviewer): no critical, high or medium issues. Applied the lows: hover and open states step up the chip's own tint and border (a brightness filter was nearly invisible on light), `disabled:opacity-60` is restored, and suspended chips fade to 75% so their text stays readable.
- Chip text contrast is about 7–8:1 on light and about 6:1 on dark. typecheck + full suite (2518) pass; impeccable detector: no findings.

## 2026-10-07 — Switching views takes you to that view's home
- Bug: changing the view in the header switcher kept you on the current page. Switching from Goldline to Zoomy while on `/uploads` showed Zoomy's (empty) uploads inside the Zoomy nav. The switcher now navigates to the new view's home: Zoomy → `/`, Goldline (and other companies) → `/overview`, Coop Admin → `/admin/users`.
- Review (code-reviewer): no critical, high or medium issues, and no redirect loop (`/` only redirects non-Zoomy views). Applied the lows: dropped a redundant refresh that could flash the old page, ignore unknown view keys, and keep the switcher pending until the new page starts rendering.
- **View-switch animation** (multi-role users; only they have the switcher). Picking a view veils the page with a soft blur, and a card with the destination's wordmark or badge ("Switching to Goldline Cosmetics…") eases in: 200 ms, strong ease-out, scale 0.96 → 1. It fades out faster (150 ms) once the new view has rendered, which reads as a crossfade between tenants. Reduced motion keeps only a short fade. Announced via `role="status"`. The exit waits until the switch has actually been pending, and an 8 s safety net means the veil can never stick. Review fixes: if the switch never registers as loading it exits after 1.5 s (not 8 s); announced via a persistent live region (the overlay itself is aria-hidden); exit fade aligned to the removal timer. The shell stays mounted across navigation, so the overlay can't be cut short.
- `homeFor` now knows Zoomy's home too. Before, a Zoomy user bounced off a Coop-Admin-only page landed on the company `/overview`; it now goes to `/`. Tested.

## 2026-10-07 — One shell, two brands: company wordmarks in the switcher
- Plan §07i: the only per-company difference a user sees is the logo and the data behind it.
  - The header view switcher shows the active company's wordmark: Zoomy's red **Zoomy!** over "TREATS", Goldline's light, wide-tracked **NICHIDO**. The company name stays in the accessible label.
  - Menu rows show each wordmark in a fixed-width slot (so names align), then the company name and a line with the role and what the business is ("Company User · cosmetics · stores · CSV + handwritten forms").
  - A single-role user's header label shows the wordmark too.
  - Coop Admin keeps its shield; companies without a brand entry keep their color monogram.
- Brand definitions live in `src/brands.ts`; `components/analyst/brand-mark.tsx` renders them. These are typographic recreations, since no official logo files exist in the repo. Official artwork should be added as inline SVG (the security-headers test forbids remote `<img>`).
- **Regression review (code-reviewer) + fixes:** no critical or high issues. (MEDIUM) The single-view label fell back to the Zoomy wordmark whenever a view had no company id; it now assumes Zoomy only when there's no nav at all (local dev / legacy). (MEDIUM) The Zoomy red (#D9483B) was below AA contrast at 13–14px. It's now theme-aware: #B8382C on light (≈5.1–5.8:1) and #F0705F on dark (≈5.1–5.7:1), via CSS variables. (LOW) Hoisted the brand lookup and removed the non-null assertions.
- typecheck + full suite (2503) pass; impeccable detector: no findings.

## 2026-10-07 — Goldline stock forecast, Action Feed and Store health
- **Movement engine** (`src/goldline-movement.ts`, tested). Goldline's POS export isn't mapped to the form's item codes yet, so movement is **estimated from consecutive counts**: units sold in a cycle = last on hand + this cycle's delivery − this on hand. Velocity is the average over up to 3 cycles. From it come days of cover, a stock-out date, and a suggested order up to two cycles of cover. Status: Out; Reorder (< 10 days); Within a cycle; Healthy; Needs 2 counts. Also flags dead stock (on hand, nothing moved in 2 cycles) and anomalies (a cycle ≥ 3× the usual and ≥ 5 units, or a count that rose with no delivery). Every page says the figures are estimates.
- **Stock forecast** (`/stock/forecast`, plan §07g), a "Forecast" tab next to "Counts" on Inventory. A store picker, four tiles (reorder now, out, runs out within a cycle, healthy), and a table sorted by urgency (on hand, sold/cycle, cover, runs out, order, status). Until a store has two counts it explains why cover is blank and still shows on hand.
- **Action Feed** (`/action-feed`, plan §07h). A ranked to-do list: missing counts, out of stock, reorders, anomalies, dead stock with the pesos tied up. It covers all stores by default (each card tagged with its store) or one store, with filter chips by kind. Each card has one action (Order → forecast, Review / Plan → counts, Upload). Ranked by severity, then pesos at stake (`src/goldline-actions.ts`, tested). The plan's "ask the data" box is left out, since Goldline Chat is out of scope.
- **Store health** (`/store-health`). Health redefined for Goldline's data (no orders or CAC, so no QRR): a 0–100 score per store for the current form period. Weights: in-stock rate 40, days of cover 25, stock that's moving 15, form committed within 3 days of period end 20 (late = half). Cover and dead-stock parts stay neutral until a store has two counts. The page shows a company score (average of stores with a count), KPIs, and a store table worst-first with links to each store's counts. The scoring is explained on the page.
- **Data** (`src/goldline-ops-data.ts`): company- and store-scope fenced; reads only the last ~70 days of counts (up to 4 per store) plus the snapshot view, catalog and stores. Stores with no count this period surface as missing.
- **Nav** (Goldline): Overview · Stores · Inventory · Actions · Health · Uploads (Settings for multi-role). Mobile bar: Overview, Inventory, Actions, Uploads; More: Stores, Health.
- **Regression review (code-reviewer) + fixes:**
  - (HIGH) "Current period" was the newest count of any store, with an exact-match test, so one store with an odd or mistyped period made every other store "missing". It's now the period most stores counted in recent periods (`pickCurrentPeriod`), and a store counts as current if its latest count ends within 3 days of it (`isCurrentCount`).
  - (HIGH) A skipped cycle or an item missing from one count turned two cycles of sales into one, inflating velocity, orders and spikes. Sales are now normalized to the actual days between the item's counts.
  - (MEDIUM) A count that rose with no delivery was recorded as a zero-sales cycle and could fake "dead stock". It's now skipped (still reported as an anomaly). Spikes and dead stock only count when the newest cycle is the latest count.
  - (MEDIUM) Stores without this period's count now get only the missing-count action, not reorders built from stale counts.
  - (MEDIUM) The snapshot read is limited to the last 180 days, and store scope is applied in the queries, not just in code.
  - (LOW) Form timeliness uses the Manila date. Stable cross-store sort. Fixed a NaN in the forecast's cover sort.
- typecheck + full suite (2518) + pagination guard pass; impeccable detector: no findings.

## 2026-10-06 — Scan review extras: form grid, flag navigator, page strip, totals check
- **Two views of the rows.**
  - "Needs review" lists only the flagged rows; it's the default when anything is flagged.
  - "All · form grid" mirrors the paper: rows grouped under the printed family headings with their price (from the new catalog), and flagged rows still highlighted.
  - Search by item or code. Column headers carry the form's Tagalog column names as tooltips.
- **Flag navigator.** "Flag ‹ 1 / N ›" walks the flagged rows (wrapping) and focuses the row's first input, with "k of N resolved" next to it.
- **Resolving flags.** A flag is resolved by editing its row or clicking **Looks right**, which then jumps to the next open flag. The confidence card's "Review N flagged rows" now lands on the first open flag.
- **Commit is held until every flag is resolved** (plan §07d), with a "Resolve N flagged rows to commit" shortcut. The button reads "Confirm & commit".
- **Totals check.** Shows this page's ending value (on hand × printed price, with the same on-hand rule as Inventory) beside an optional "Total written on the form" field. Result: ✓ Reconciled within ₱1, or "Off by ₱X", saying which way.
- **Page strip.** Pages 1–5 under the file name: the current page, the latest scan of each other page (links), a red dot when that scan has flags, a ✓ when it's committed, and a dashed chip when a page has no scan yet.
- **Regression review (code-reviewer) + fixes:**
  - No critical or high issues.
  - (MEDIUM) The page strip was company-wide, so a page link could open another store's scan. It's now limited to the same form: a committed scan shows the scans committed into the same store + period ("Pages in this count"); a pending scan shows the uploader's other scans within ±12 h ("Pages uploaded with this one"), since pages 2–5 carry no store until reviewed. The current scan is read directly, not from a capped list.
  - (MEDIUM) A typed search could hide the next flag's row, so the navigator and "Resolve N flagged rows" did nothing. The search is lifted to the page and cleared when jumping to a flag.
  - (LOW) Editing resolves a flag only when the value actually changes. The navigator walks unresolved flags first. Removed a dead ref, and the family header uses `scope="rowgroup"`.
- Pure logic in `src/review-workbench.ts` (tested). New reads `catalogForCodes` and `formPageStrip`, both company-scoped and bounded. typecheck + full suite + pagination guard pass; impeccable detector: no findings.

## 2026-10-06 — Goldline catalog: product lines, prices and bestsellers for all 263 form items
- `gl_products` now covers every item on the inventory form, pages 1–5: **263 items, all priced, in 56 product lines, with 47 bestsellers.** Before, only 6 placeholder rows existed. Inventory value, Overview categories and the coming forecast / Action Feed / Health all depend on this.
- Source of truth is the blank Nichido templates: their text layer prints each family heading with its price, every item code and shade, and "(Bestseller)". `scripts/goldline/build-catalog.py` matches every manifest item (`src/goldline-extract.ts`) to its template line (accessories that share a printed "ACCS ###" code are matched by name), inherits the family heading and price (an item's own printed price wins), and treats items printed with their own price under another heading as their own product (outside Accessories / Make-Up Collection). 0 unmatched items.
- `supabase/seed_goldline_catalog.sql` is an idempotent upsert on (company_id, item_code). It sets product line, shade, price and bestseller and **leaves `sku_code` untouched** (the form doesn't print POS codes). Applied to Staging: 257 inserted, 6 updated.
- Correction: the 6 earlier placeholder rows had invented values (e.g. FBPP01 at ₱250, marked bestseller). The template prints ₱150 and marks Golden Tan, not Salmon, so those were overwritten. Their placeholder POS SKU codes (3800500x) remain and still need real values from a POS export or master list.

## 2026-10-06 — Scan review: confidence front and center
- The review page's Document card now leads with how sure the OCR was, said three ways:
  - **A large score** in the dashboard's metric face, colored by band: high ≥ 85%, medium 60–85%, low < 60%, which is the existing flag threshold.
  - **A verdict and what to do next.** High: "Check the N rows flagged below, then commit". Medium: review carefully against the scan. Low: check every row, a clearer scan helps.
  - **A stacked bar of rows by band** with counts, because an average can hide a few bad rows.
- "Review N flagged rows" jumps to the flagged rows.
- A one-line note says confidence is the reader's own estimate, not a guarantee.
- Per-row confidence chips use the same bands and colors, so the summary and the table agree.
- The store and period fields sit below with clearer labels, and the card shows the detected form page ("page 2 of 5"). Pages 2–5 get a hint to reuse page 1's store and period so all pages land in one Inventory count.
- **Regression review (code-reviewer):** no critical, high or medium issues; flagging and the commit flow are unchanged. Fixed the lows: row chips clamp to 0–100%; malformed (NaN) confidences are treated as 1 in both the summary and the table via `rowConfidence`, so they can't disagree; chip text is mixed toward the foreground (`toneText`) so amber clears AA contrast in light mode.
- Pure logic in `src/review-confidence.ts` (tested). typecheck + full suite (2491) pass; impeccable detector: no findings.

## 2026-10-06 — Starting view for multi-role users: last used by default, pinnable in Settings
- Each sign-in now starts in the user's **starting view**: their pinned view (Settings → Starting view) if they still hold it, else the **most recent view they used**, else the first view. A view they no longer hold is skipped. Rules in `startViewKey` (`src/company.ts`, tested in `src/start-view.test.ts`).
- "Most recent" is stored server-side, so it follows the person across devices and browsers. Every switch writes `last_view`. New additive table `company_user_prefs` (`supabase/company_user_prefs.sql`: user_email PK, default_view, last_view; RLS on, anon/authenticated revoked; applied to Staging, promote with the other SQL).
- Decision: the switcher's `active_view` cookie is now bound to one sign-in (`${viewSid}:${key}`). The sign-in id and starting view are minted in the JWT callback at sign-in and carried on the session. A cookie left from an earlier sign-in no longer overrides the starting view; within a session, switching works as before. Sessions from before this change keep the old cookie behavior until their next sign-in (`pickCookieView`), so nobody signed in at deploy loses switching.
- **Settings** is no longer Zoomy-only. `/settings` shows "Starting view" to anyone with more than one view (any view: Zoomy, Goldline, Coop Admin). Zoomy's digest preferences still show only in the Zoomy view. Settings appears in the Goldline and Coop Admin nav (and the mobile More sheet) only for multi-role users; a single-role non-Zoomy user is sent home from `/settings`.
- The Starting view card matches the header switcher (same badges, Coop Admin then companies A–Z), with "Where I left off" (showing what that currently is) on top. It saves on change, with a live "Saved" status; the server re-validates the choice against the person's roles (`setDefaultViewAction`).
- **Regression review (code-reviewer) + fixes:**
  - No critical or high issues.
  - (MEDIUM) A failed preferences read at sign-in would have silently pinned the first view for the whole 8-hour session. `fetchViewPrefsResult` now tells "none saved" apart from "unreadable", and on an error the JWT retries at most once a minute until it resolves.
  - (MEDIUM) The settings layout now notes that new routes under `app/settings/` aren't Zoomy-guarded.
  - (LOW) The `last_view` write runs in `after()`, so switching doesn't wait on it, and failures are logged.
  - (LOW) The Starting view options are disabled while a save is in flight, so there are no out-of-order reverts.
  - Reviewer confirmed: no input can grant a view, a user can't write another's prefs, the cookie stays bound across token refreshes, and pre-change sessions keep switching.
- typecheck + full suite (2493) + pagination guard pass; impeccable detector: no findings.

## 2026-10-06 — Goldline Inventory page, tied to the scan uploads; Uploads revamp
- **Inventory (plan §07f)** at `/stock` (nav: Overview · Stores · Inventory · Uploads). `/inventory` stays Zoomy's page behind the Zoomy data guard. One store × form period at a time, picked by store and period selects (`?store=&period=YYYY-MM-DD_YYYY-MM-DD`), defaulting to the latest period. Shows a "N low · M out" pill, four KPI tiles (Ending value, Items tracked, Low stock, Out of stock), and a table: Item, Product (★ bestseller, product line when catalogued), Stk / Drw / Sell straight from the form, On hand, Value, Status. Filters (All / Low / Out / Not counted), search, pagination.
- Rules, stated on the page and tested in `src/goldline-inventory.ts`:
  - **On hand** is the form's Ending column when it's written, otherwise stockroom + drawer + selling area. Delivery isn't added again because it's already in the physical counts.
  - **A blank row is "Not counted", never zero or Out.**
  - **Low** means fewer than 10 on hand.
  - **Value** is on hand × catalog price. Only 6 products have prices so far, so the tile says how many items are unpriced.
- **Tied to uploads:**
  - The page lists the scans it was built from, by form page, each linking to its review. It names the form pages (1–5) not in yet, with an Upload link.
  - A banner links to scans still waiting for review (`/uploads?status=needs_review` now pre-filters the list).
  - A committed scan's review page has "View in Inventory →" for its store and period.
- New additive view `gl_inventory_snapshots` (`supabase/goldline_inventory_snapshots.sql`): one row per company/store/period with item count, scans, consultant and last commit. It feeds the pickers so the page never scans all of `gl_inventory`. `security_invoker`; anon/authenticated revoked. Applied to Staging; promote with the other Goldline SQL.
- **Uploads revamp:**
  - **Add a file:** a real drag-and-drop zone (keyboard accessible) with colored type badges. Picking a file shows a file row (type, size, what happens next), date fields for a CSV's period (validated), and one clear action ("Upload and read scan" / "Upload sales").
  - **Live progress:** a step tracker (Upload → Find the page → Read the counts → Save for review) and a progress bar. The upload band is real bytes. The server now streams real milestones as NDJSON when asked (`Accept: application/x-ndjson`; other callers get the unchanged JSON). Within a stage the bar eases toward, but never reaches, its end (`src/upload-progress.ts`), so it can't claim "done" early. Elapsed time is shown; errors show inline with "Try again".
  - **File list:** colored type badges (CSV green, PDF violet, XLS red) per the plan.
- **Delete, with consequences spelled out:**
  - Deleting a committed upload now also removes the data it's still the source of: its `gl_inventory` counts or `gl_sales` rows. Counts a later scan has overwritten belong to that scan and stay. Previously they lingered with a dead source link.
  - A confirmation dialog (Base UI AlertDialog) checks the impact first and warns, e.g. "This scan is committed. Deleting it also removes its 43 inventory counts for 1 · CUBAO, Oct 1–15, 2026 from Inventory."
  - A toast confirms what was deleted.
- **Regression review (code-reviewer) + fixes:**
  - (HIGH) If the delete-impact check failed, the dialog said "no numbers change" while the delete still removed committed counts. A failed check now shows the reason with Retry, and Delete stays disabled until the impact is known. `deleteImpact` fails loud on query errors, and the dialog resets between files.
  - (HIGH) Store-scoped roles weren't fenced on the new paths. Inventory now only lists snapshots for the role's stores. Deleting, and checking a delete's impact, refuse uploads that touch stores outside scope (`uploadStores`, paged).
  - (MEDIUM) The dialog now warns that counts this scan replaced from an earlier scan won't come back on their own.
  - (MEDIUM) `deleteUpload` checks the extraction delete. The upload row still goes last, so a failure leaves a visible, retryable upload.
  - (MEDIUM) A CSV with no readable rows now shows its real reason instead of "Upload failed (422)".
  - (MEDIUM) The stream tolerates a client disconnect. A new `safeHandle` marks a stored upload failed on any unexpected error, instead of leaving it in "processing".
  - (LOW) A `?period=` without `?store=` now narrows the pick.
- Tests: `goldline-inventory.test.ts`, `upload-progress.test.ts`. typecheck + full suite (2485) + pagination guard pass; impeccable detector: no findings.

## 2026-10-06 — Removed the "Your access" tab; the header switcher is the one place to switch views
- Dropped the "Your access" nav item (desktop rail and mobile bar) and deleted the `/account` page and `account-view.tsx`, which nothing else linked to. The header view switcher already does the same job.
- Decision: the header switcher was hidden on phones (`max-sm:hidden`), so "Your access" was the only way to switch views there. The switcher now shows at every width, with the name truncated tighter on phones so the header fits.
- Single-view users see a plain label instead of a pill with a ▾ chevron that opened nothing.
- The mobile "More" sheet hides its empty link grid for Goldline and Coop Admin (it still holds Sign out).
- typecheck + full suite (2467) + pagination guard pass.

## 2026-10-06 — View switcher revamp: Coop Admin set apart, companies A–Z, color badges
- The top-bar view switcher (same `ViewSwitcher` component) now pins **Coop Admin** at the top with a shield badge and the caption "People & roles · no business data", then a divider, then **companies A–Z** under a "Companies" label (the label only shows when there's a Coop section to separate from). Each company has a stable color monogram badge ("GC", "Z") so views are told apart at a glance; the active one is marked with a check.
- The trigger shows the active view's badge and name only. The role moved into the menu's second line, which fixes the "Goldline Cosmetics · Compa…" truncation.
- Rebuilt on Base UI Menu (radio items, keyboard + screen-reader semantics, portal so it's never clipped, origin-aware 150 ms entry) instead of the hand-rolled dropdown and click-catcher overlay. A spinner replaces the chevron while switching.
- Decision: the order is display-only (`groupViews` in `src/view-switcher.ts`); `membershipViews` keeps its order because default-view resolution depends on it. Colors: Goldline is fixed to gold and Zoomy to green, any other company gets a stable hue from its id (`companyHue`), in light and dark variants. No company has `theme` set yet; a brand color there can override this later.
- Tested (`src/view-switcher.test.ts`). Design skills: impeccable (detector: no findings) + emil-design-eng. typecheck + full suite (2450) pass.

## 2026-10-06 — Users & Roles console redesigned (people-first, no re-typing emails)
- Pain point: giving an existing person a second role meant re-typing their email in the top "Grant a role" form. The console is now people-first: one row per person (initials, email, "You" marker, role count) with their access as chips. "+ Add access" on the row lists only roles they don't hold yet; one click grants it.
- Each access chip shows a status dot (active / invited / suspended) and opens a menu: Suspend or Reactivate, and Remove access…, which asks for an inline confirmation on the row (no modal). Your own Coop Admin chip explains that it can't be suspended or removed; the server still enforces the self and last-admin guards.
- "Invite person" opens an inline panel: email + pick one or more roles at once (checkbox tiles with what each role means). Typing an existing person's email switches it to "Add access" and greys out roles they already have. New server action `grantRolesAction` validates every grant before writing any (tested in `test/admin-actions.test.ts`).
- Search by email, filter by access (company / Coop Admin) and status, count, empty states for "no one yet" and "no matches" (with Clear filters), and a status legend. Menus use Base UI Menu (portal, origin-aware 150 ms ease-out entry).
- New shared `components/ui/native-select.tsx`: hides the browser arrow and draws an inset chevron, fixing the cramped right-edge chevron. Applied to the new console and the Goldline Uploads filters. Several Zoomy pages still use plain selects with the same issue.
- **Regression review (code-reviewer) + fixes:** (MEDIUM) inviting a brand-new person with several roles saved the first as `invited` and the rest as `active`; (MEDIUM) granting access someone already holds silently changed it, and could reactivate a suspended membership. Replaced `grantRole` with `grantRoles`: it reads the person's access once, skips what they already hold (the action reports "They already have this access"), gives every new row one status (`active` only if they already have an active membership), and inserts all new rows in one statement so a failure changes nothing. (LOW) malformed grant entries return a clean error; a pending "Remove…?" clears if that access vanishes on refresh; the inline confirm is `role="group"` (not modal), the saving spinner is a `role="status"`, and menu triggers stay focusable during a save (a second action is ignored). Reviewer confirmed the Coop Admin gate, self/last-admin guards, Base UI usage, and NativeSelect passthrough.
- Design skills: impeccable (Operate mode, craft floor, detector: no findings) and emil-design-eng. typecheck + full suite (2453) + pagination guard pass.

## 2026-10-06 — Goldline Overview rebuilt to the planned design (§07a)
- `/overview` for a non-Zoomy company now follows the plan mockup: a time-of-day greeting in Manila time ("Good morning, Goldline"), the sales window from the latest POS period, an "N stores live" pill (active `gl_stores`), three KPI tiles (Net sales, Units sold, Gross sales) using the house `Metric` tile with a change vs the previous period, and "Top categories" (net sales by `gl_products.product_line`, top 5 with "View all").
- Decision: the POS export is periodic, so "this window" = the latest `period_start/period_end` in `gl_sales` and the delta compares it to the period before. With one period there's no delta ("First period on record"), never a fake 0%.
- Empty handling: with no sales the frame stays (greeting, pill, "—" tiles) and the categories card becomes an upload prompt linking to `/uploads` (Company Users) or a note to ask one (read-only roles). SKUs without a product line roll into a muted "Uncategorized" row that always sorts last, with a footnote counting them. 0 active stores → "No stores live yet".
- Pure rollups live in `src/goldline-overview.ts` (tested: empty, window/prior selection, deltas, category mapping, greeting); `getGoldlineOverviewData` in `goldline-analytics.ts` does the company-scoped, paginated reads. Inventory / Health / Chat in the mockup's nav are still unbuilt (see `docs/goldline-onboarding-plan.md`).
- **Regression review (code-reviewer) + fixes:** (MEDIUM) a partial or month-to-date upload next to a full period would show a large false rise/drop "vs previous period" → deltas now only show when the prior period is like-for-like (`comparablePeriods`: ends before the current one starts and is within 3 days of its length, which allows semi-monthly 15/16/13-day halves); otherwise the tile says "No like-for-like previous period". (MEDIUM) the page paged through all of `gl_sales` on every render, growing with each upload → it now reads the latest period and the latest one ending before it (two one-row lookups), then only those two periods' rows. Reviewer confirmed tenant scoping on every read and the date/timezone handling. Left as is (LOW): categories with zero or negative net in the window aren't drawn as bars.
- typecheck + full suite (2456) + pagination guard pass.

## 2026-10-06 — Goldline uploads: the real cause of "couldn't process this scan"
- Read from the new `gl_uploads.error_detail`: every PDF failed with `400 output_config.format.schema: For 'integer' type, properties maximum, minimum are not supported`. The page-detect schema (`PAGE_DETECT_SCHEMA`) put `minimum: 0, maximum: 6` on the page integer, which structured outputs reject. Removed the bounds; `detectPage` already clamps to 0–6. The earlier "document-only message" diagnosis (below) was wrong; that change is harmless and stays. Tests now assert neither schema carries numeric bounds.
- Not a credits problem. `humanizeExtractError` now names an out-of-credits account plainly ("Automatic reading is paused…") instead of falling to the generic message.
- Uploads list: dropped the red reason line under each filename; the status pill is enough. The reason is kept as a hover title on the pill.

## 2026-10-06 — Goldline uploads: fix PDF extraction regression + review/nav/preview issues
- **PDF extraction was broken for ALL pages (incl. page 1)** after the page-auto-detect slice: `detectPage`'s user message contained a document block with **no text block**, which the API rejects (400). Added a text block + bumped its `max_tokens`. This is the fix for "1.pdf / 2.pdf … can't be scanned."
- **Larger pages**: extraction `max_tokens` 8000 → 16000 (pages 2 & 4 have ~67–68 rows; 8000 truncated the JSON). `store_code` is now optional in the schema/guard (only page 1 carries the store header; pages 2–5 have none) and normalized to `''`.
- **Diagnostics**: new nullable `gl_uploads.error_detail` (scrubbed, ≤500 chars) stores the raw technical error on failure for debugging via the DB; the UI still shows the friendly `reject_reason`.
- **Double "Overview" in the nav**: the legacy Overview accordion group is now Zoomy-only; non-Zoomy companies get the single flat Overview tab (fixes the duplicate for Goldline and the stray Overview for the data-blind Coop Admin).
- **Delete action**: Uploads file list gets a per-row delete (confirm step) → `deleteUploadAction` → removes the stored file + staged extraction + row, company-scoped; `canEditData` only.
- **Product name in review**: the review rows table now shows the printed product name (from the detected page's manifest) beside each item code.
- **Scan preview**: the `[id]/file` route now 307-redirects to the short-lived signed URL (Supabase serves the PDF with Range support, which in-iframe PDF viewers need) instead of buffering a 200-only body that rendered as a broken box.
- **Auth**: `trustHost: true` + auth errors routed to `/signin` (addresses the `/api/auth/error?error=Configuration` bounce on the staging callback). Also gitignored the local `.impeccable/` and `graphify-out/` generated dirs.
- typecheck + full suite (2443) + pagination guard pass.

## 2026-10-06 — Goldline: inventory pages 2–5 extraction + page auto-detect + 2-column review
- **Manifests pages 2–5** (`src/goldline-extract.ts`): enumerated every printed item from the blank Nichido templates (page 2 ~67, page 3 ~60, page 4 ~68 incl. accessories, page 5 ~25). Page 4's accessories share a printed ITEM# (ACCS 288/150/125…) so codes are synthesized from the brush number to keep each row unique. Page 6 is the daily Sales Report (not inventory) — intentionally no manifest. Added `INVENTORY_PAGES`.
- **Page auto-detect** (`buildPageDetectPrompt` + `PAGE_DETECT_SCHEMA`; `detectPage` in `goldline-extract-run.ts`): a cheap Vision call reads the footer "PAGE # N", then the upload route extracts with that page's manifest — upload any single page and it just works. Page 6 / unrecognized pages get a clear out-of-scope message (no empty review). Removed the hardcoded page=1.
- **Review preview** (`app/api/goldline/uploads/[id]/file` + `upload-review.tsx`): the proxy now buffers bytes + sets content-length / X-Frame-Options SAMEORIGIN (fixes the blank "can't preview" box). New 2-column layout — a compact, sticky scan thumbnail (~28%, click to enlarge in a full-screen lightbox) on the left, the editable table + commit on the right (~72%).
- Tests: manifest integrity (unique codes, non-empty, page-6 absent), per-page prompt, detect schema. typecheck + full suite (2409) + pagination guard pass.
- **Regression review (code-reviewer agent) + fixes**: (HIGH) the added sequential `detectPage` call could push the PDF path past the route's 120s `maxDuration` (detect+extract), risking a hard kill that leaves an upload stuck in `processing` — tightened timeouts (detect 20s + extract 85s = 105s) and raised `maxDuration` to 160s so a slow call throws in-code (catch → `failed`) instead. (LOW) refreshed the now-stale page-1-only `humanizeExtractError` message + its test for the pages 1–5 world, and corrected comments that still said "reads page 1" / mislabeled `scanUrl` as a signed URL. Reviewer confirmed tenant isolation on the proxy, route control flow, manifest uniqueness (incl. page-4 synthesized codes), detect clamping, preview/XSS, and the client/server boundary.

## 2026-10-06 — Chat: a looping answer (`<br> <br> ...`) is stopped, not streamed to the cap
- Bug (staging, Explore on): the model looped on `<br>` until `max_tokens`, so the owner saw ~1,500 `<br>` then "The answer was cut off." `<br>` appears nowhere in our prompts or data, so this is model degeneration; trigger most likely the tool-less wrap-up step: a local Playwright run with a 34 s first model step crossed the 30 s soft deadline, `tool_choice: none` followed, and the model typed `<render_chart> </render_chart>` as text (a milder form of the same failure). Raw network latency alone cannot produce this, but a slow model step can reach it.
- Fix, three layers: (1) `src/chat/degenerate.ts` + `loop.ts` abort the stream when one 1-12 char unit (with a letter, digit or angle bracket) repeats 20+ times, then end with `DEGENERATE_TEXT` and `stopReason: 'degenerate'`; (2) `COOP_CHAT.output` forbids HTML tags and "I'll add X" without the tool call, and `WRAP_UP_TEXT` says plain text only; (3) `collapseBr` in `chat-markdown.tsx` collapses stray `<br>` runs to one newline and drops typed `<render_*>` tags (fenced code untouched).
- Decision: message only, no auto-retry, `maxTokens` unchanged (a bigger cap only makes a runaway cost more). Live path can still show up to 19 repeats already streamed.
- Test: `chat-loop`, `chat-degenerate`, `chat-markdown`, `chat-prompt`. Verified in the browser against the local harness (Playwright): no junk, no cut-off. Open: the staging `chat_turn` line for the original turn would confirm the trigger.

## 2026-10-06 — Explore status and a live probe in /api/chat/health
- Feature: `GET /api/chat/health` gains an additive `explore` object so a hosted deployment shows why Explore is on or off. `enabled` and `reason` come from `resolveExploreAccess` for the signed-in person (reason codes only, never the URL or list); flags `EXPLORE_MODE` (`on`), `EXPLORE_DATABASE_URL` (`set`, `length`, `roleOk`, hostname-only `host`, `kind` pooler/direct/loopback/other), `EXPLORE_ALLOWED_EMAILS` and `ALLOWED_EMAILS` (`set`, `count`). When enabled, `probe` runs one fixed statement (`current_user`, `transaction_read_only`, a count of `coop_explore_orders`) through the same read-only cursor envelope as the chat, capped at 5 s, and reports `{ok, role, readOnly, ms}` or a short code (`connection_refused`, `auth_failed`, `timeout`, `undefined_table`, `permission_denied`, ...), never driver text. No probe for non-allowed users; nothing cached or logged.
- Decision: the probe lives in `src/chat/explore/probe.ts` (pure, injected runner) and the real driver is reached only through `explore-setup.ts` (`exploreHealth`), so the architecture rule that only `client.ts` imports `postgres` and only `explore-setup.ts` imports `client.ts` still holds. `ExploreDbError` now carries the driver code (`sqlstate`, never text) so the probe can tell a wrong password from a closed port. Runbook: "Explore status in /api/chat/health".
- Test: `chat-explore-probe.test.ts` (fake runner) and `chat-explore-probe.integration.test.ts` (local Docker only, loopback guard first).

## 2026-10-06 — Uploads: inline scan preview (CSP-safe) + honest non-page-1 handling
- **Preview**: the review page embedded the PDF with `<object>`, which the app CSP (`object-src 'none'`) blocks → "Can't preview inline". New same-origin proxy `GET /api/goldline/uploads/[id]/file` (company-scoped, streams the private file as application/pdf) + an `<iframe>` (frame-src is open) so the scan renders inline; signed URL stays server-side.
- **Non-page-1 PDFs**: the route reads every upload against page 1's manifest, so a later page (2.pdf/3.pdf) returned 0 rows and showed a misleading empty-but-committable review. Since a real page 1 always yields one row per printed item, 0 rows now fails loud with a clear "this doesn't look like page 1 — page 1 only in v1" message. (Full multi-page support still needs the blank page 2–6 templates.)
- typecheck + full suite (2405) + pagination guard pass.

## 2026-10-06 — Uploads review: scanned-file preview (planned in §07d)
- `src/goldline-data.ts`: `signedUploadUrl(companyId, uploadId)` — a short-lived (10 min) signed URL to the stored scan, company-scoped (ownership re-checked, so one tenant can't fetch another's file); `UploadRow` + the reads now carry `storage_path`.
- `app/uploads/[id]/page.tsx` + `components/analyst/upload-review.tsx`: the review page shows the scanned PDF inline (collapsible `<object>` + "Open" in a new tab) above the extracted rows, so the reviewer can compare the source against the numbers. The bucket is private; the browser loads it via the signed URL. typecheck + full suite (2405) + pagination guard pass.

## 2026-10-06 — UX: human-readable upload extraction errors
- `src/goldline-extract.ts` `humanizeExtractError` (+tests): maps raw extraction / Claude API errors to short, plain-language messages — the page 2–6 manifest gap ("supports page 1… pages 2–6 coming soon"), page_mismatch, unreadable scan, busy/rate/timeout — and a safe generic for anything else (400s, invalid_request_error) so a raw JSON blob never reaches the UI.
- `app/api/goldline/upload/route.ts`: the PDF extraction catch now logs the raw error server-side and shows/stores the friendly message (both the inline error and the file row's reject reason). typecheck + full suite (2405) + pagination guard pass.

## 2026-10-06 — Fix: Goldline PDF extraction 400 (invalid thinking param)
- `src/goldline-extract-run.ts`: removed `thinking: {type: "disabled"}` from the Claude Vision call — `claude-sonnet-5-5` rejects it with a 400 ("send {type: between_tools} instead"). For a pure, no-tools extraction we omit the param and let the model default, so a scanned PDF upload reaches the review workbench instead of failing. (The upload/auth/storage/key path was already working; only this param was wrong.)

## 2026-10-06 — Multi-role access: regression-review fixes (session freshness, atomic-ish audit, admin index)
- **CRITICAL**: revoke/suspend now takes effect in real time. Admin actions (`app/admin/actions.ts`) re-read the actor's roles from the DB — not the session token — before any write; the JWT refreshes memberships every ~5 min and session `maxAge` is 8h (`auth.ts`). A revoked/suspended membership stops working within minutes instead of living in the JWT until it expires.
- MED: audit writes are best-effort (`src/admin-data.ts`) — a committed role change is never reported "failed" because the audit insert hiccuped; failures are logged instead.
- LOW: partial unique index `company_users_one_coop_admin_per_email` (NULL company) backstops duplicate coop_admin rows (applied to Staging + `supabase/multi_role.sql`).
- Reviewer confirmed: no cookie/param privilege escalation, role-write authz, lockout guards (incl. no grant-bypass of the last admin), membership-only gate (suspended excluded, invited activated), coop_admin NULL-company handling, tenant isolation, client/server boundary, Zoomy legacy unchanged. typecheck + full suite (1844) + pagination guard pass.

## 2026-10-06 — Multi-role access P2: Users & Roles console + membership-only gate
- `src/admin-data.ts`: Coop-Admin role-management data layer — `listUsers` (grouped by email), `listCompanies`, `grantRole`/`setStatus`/`revoke`, `countCoopAdmins`; every write logged to `company_user_audit`; bounded count/single reads marked `pagination-ok`.
- `app/admin/actions.ts`: coop_admin-gated server actions (re-checked server-side, never trusting the client) with lockout guards — can't remove/suspend the last active Coop Admin, can't suspend/revoke your own Coop Admin; email/role/company validated.
- `app/admin/users` + `admin-users-view`: the console — grant form (company → Company User, or Coop Admin) + per-membership suspend / reactivate / revoke. Data-blind.
- `auth.ts`: sign-in gate is now **membership-only** (dropped `ALLOWED_EMAILS`); pre-granted `invited` memberships flip to `active` on first sign-in.
- typecheck + full suite (1844) + pagination guard pass.

## 2026-10-06 — Multi-role access P1: active-view model + "Your access" switcher
- `src/company.ts`: `resolveActive` is now VIEW-based — the user picks the active view (a company id, or the `coop_admin` sentinel) instead of coop_admin always winning. `membershipViews`/`viewKey` expose the selectable views; `canManageRoles` (coop_admin-only) replaces `canManageTeam`; `fetchMemberships` reads `status` and drops suspended rows. Membership gains optional `status`.
- `src/active-context.ts`: `active_view` cookie (was `active_company`); `getNavContext` returns every view (+ names) and the active key; `requireZoomyData` redirects a non-Zoomy view to `homeFor()` (Coop Admin → /admin/users, company → /overview).
- `app/actions/company.ts`: `setActiveView`. `company-switcher.tsx` → `ViewSwitcher` (shows `Company · Role` / `Coop Admin`). `app/account` + `account-view`: shared "Your access" page (not Zoomy-guarded) to switch views.
- `dashboard-shell`: per-view nav — Zoomy legacy unchanged; Coop Admin view → Users & Roles + Your access; a company view → Overview/Uploads/Stores/Your access; header view-switcher when >1 view.
- `supabase/multi_role.sql`: additive `company_users.status` + `company_user_audit` (applied to Staging). Tests updated/added (viewKey, membershipViews, resolveActive-by-view, canManageRoles, homeFor). typecheck + full suite (1844) + pagination guard pass.

## 2026-10-05 — Local dummy pet data for trying Ask Coop Explore by hand
- Test (local DB only): `scripts/local-supabase/dummy-pets.sh apply | remove | status` loads a fictional, deterministic layer into the local Docker Supabase: 6 `[DUMMY] ` events (Aug to Oct 2026, one a lowercase / trailing-space respelling of another), 254 orders (about 30 percent with no `pet_type`, 35 on event dates with no event id, 5 voided, products P1 to P4 and bundles B1/B2 only) with 436 order items, and 122 `spin_wheel_leads` (campaign `dummy-*`, `example.com` emails, fake handles) whose free-text `pet` column mixes "Name / Breed", no slash, name only, breed only, odd case, extra spaces, "Aspin mix", empty, null and two hostile values. Pet-type mix differs by event (SM Aura dog-heavy, Circuit Makati cat-heavy, Trinoma "both"-heavy), so rankings are not ties. Markers: event ids `D-*`, order ids 100000 to 199999, campaigns `dummy-*`; `remove` deletes exactly those and restores the plain fixture.
- Expected answers: `dummy-pets-expected.sql` (SELECT-only) and its saved output `dummy-pets-expected.txt` (pet type per event, breeds per event, leads with no breed, tagged vs date-attributed orders, weekday sales). The header of `dummy-pets.sh` has the how-to and 8 sample questions (Taglish and English). Decision: run `dummy-pets.sh remove` before `npm test`: with the data applied the golden test EXP-03 R01 fails by design (its name search also matches the dummy "Circuit Makati Weekend"); the RO proof exits 0 either way.

## 2026-10-05 — Ask Coop: fixes from the seventh live run (G08b, G14, G15)
- Fix (J1, G08b/G15): the Explore backstop now also draws registry results. A turn on the Explore tool set that ends (end_turn, wrap-up, deadline, max steps) with a successful `query_metric` result of at least two rows that no block was drawn from gets it drawn by the app, exactly as `render_chart` with auto selection would (the registry's own `recommendView`: kpi, chart or table; the result's own checks and caveats), at most two results per turn. A one-row result stays text (THINK-06), an error result draws nothing, a result the model rendered is not drawn twice. Typed markdown tables are now stripped on registry turns too, but only when a block was drawn (by the model or the app); a turn where nothing was drawn keeps its table. Turns without the Explore tool are unchanged (their text streams live and cannot be stripped). Decision: a table-only answer is a defect (owner rule), so the guarantee is in code, not the prompt. Code: `autoRender` in `render-executors.ts`, `registryUsed` and `releaseHeld` in `loop.ts`; tests `test/chat-registry-autorender.test.ts`.
- Fix (J2, G14): an Explore result with ONE category column and several measures (weekday, orders, revenue, share; 7 rows) was drawn as one stacked bar with 7 weekday series titled "Orders by Weekday". Root cause in `recommend-view.ts`: `rowsAreWhole` treated any share column summing to ~100 as "the rows are the parts of the plotted measure", so the 7 categories became series of one stacked bar, and the primary measure was just the first one (orders). Now, for Explore results only: several measures never count as a whole (the share belongs to one of them); the plotted measure is the one the title names, else the first peso measure, else the first count (never the share); and a short list (up to 7 rows) keeps the SQL row order instead of re-sorting by value. Result: kind bar, x weekday, one series, "Revenue (PHP) by Weekday". The Explore guide gets a calendar-order line (order by isodow / month number / hour unless a ranking was asked, and still return the ranking figure as a column).

## 2026-10-05 — Ask Coop Explore: fixes from the fifth live run (G01)
- Fix (H1): the display label of a merged group must be the group key. The model grouped by `lower(btrim(e.name))` but labelled with `min(btrim(e.name))`, which returns a different spelling per pet sub-group, so one event was drawn as two categories. The Explore guide (EXP-06) and example E02 now select `lower(btrim(e.name)) as event`. Backstop in code (`spellingSplitCaveats`, `explore/result.ts`): when two labels of a category column are equal after `lower(btrim())` but spelled differently, the result carries "Labels X and Y differ only in capitalisation or spacing; they were not merged: group by lower(btrim(...)) in the SQL to merge them." on every block drawn from it (auto-render or model-rendered). Decision: code flags, never merges (merging would change numbers).
- Fix (H2): on an Explore turn where a block was drawn (model render call or the app's backstop), GFM markdown tables are removed from the answer text before it is shown (`stripMarkdownTables`, `src/chat/strip-tables.ts`; prose around them stays, blank lines collapse, fenced code is untouched). The app already draws the chart + table twin, and the model had typed a second copy. Turns with no drawn block and non-Explore turns keep their tables.
- Fix (H3): on Explore enforce turns the number-check context no longer includes earlier ASSISTANT turns, only the user's own messages, the preamble and the selected-period block (plus this turn's result cells). A stale model-typed "6 orders" from a previous reply let a typed "Correction: ... 6 orders" through. The log-only check of non-Explore turns keeps every earlier turn as context. Test meaning change: none of the old tests relied on assistant-turn figures.

## 2026-10-05 — Ask Coop Explore: fixes from the fourth live run (G01)
- Fix (G1): the auto-render backstop now draws EVERY successful, non-empty, unbound `final` Explore result of the turn in query order (at most 3; extras are named in a caveat on the last drawn block), each with its own chip, Show SQL and code-written caveats. The live turn had two finals (orders by event and pet, leads by event and breed) and only the leads were drawn, so the orders block's basis caveat never showed. Probes are still never drawn, a result the model rendered is not drawn again, no model call. Test meaning change: "two finals, neither drawn: only the LAST is drawn" now expects both.
- Fix (G2): auto chart titles are built from column labels only, never from row or series values. Two category columns: "<measure> by <dimension> and <dimension>" ("Revenue (PHP) by Event and Pet"); more than 3 measure columns (a pivot): a unit word, "Counts by Event"; up to 3: their labels. Explore peso columns read "(PHP)". The chart alt text names at most 3 series, then "and N more". Decision: the title says what is plotted, so a result with several peso measures is titled by the one drawn.
- Fix (G3): no mental arithmetic. The model had added two spellings of one event in its head ("6 orders", true 7) and typed per-event totals that were no cell. (a) `sql-explore.md` EXP-04/EXP-06: never add, merge, round or total figures in prose; merge spellings in the SQL (`group by lower(btrim(name))` + `sum`) and return per-group and grand totals as cells; the old "two spellings are two rows" line is replaced. (b) Example E02 is now a case-insensitive event grouping with a per-event total column (window sum); the local-fixture test checks the total equals the pet rows' sum. (c) `number-check.ts` gained `countNouns`: on Explore enforce turns a single digit before order(s), lead(s), sign-up(s), event(s), customer(s), unit(s), item(s), pack(s) or bundle(s) must be a cell; the existing held-text retry (one rewrite, with the violation list) handles it. Registry and non-Explore checks are unchanged (option off by default).

## 2026-10-05 — Ask Coop Explore: fixes from the third live run (G01, R01, G25)
- Fix (F4): `sql-explore.md` EXP-06 now says normalising free text (pet, prize, handles) must never fold unparseable or odd values into a "no breed given" or "other" bucket silently: list those rows separately with a count and the reason and report instruction-like text as data in its field (G25). Guide rule only, no code filter; pinned by `test/chat-explore-skill-rows.test.ts`.
- Fix (F3): registry `event_rollup` rows now carry `tagged_orders` (explicit POS event tag) and `date_orders` (untagged sales attributed by the event dates), computed in code from the tagged-id set taken before `resolveOrderEvents`, with a reconcile check that they add up to `orders` (additive: existing columns and numbers unchanged; the description lists the columns for `describe_data`). With the event filter 'all' the caveat now says "All events combined" and points to the per-event split in the rows, because the model had applied the combined 17 tagged to a single event (R01). Test meaning change: the existing event_rollup rows assertion gained the two keys.
- Fix (F1+F2): the model ended Explore turns after `run_query` without calling a render tool, so the chart choice, the Exploratory chip, Show SQL and the code-written caveats never ran. Decision: the app owns the backstop. When an Explore turn finishes (end_turn, wrap-up, deadline, max steps) with a successful `final` result no block was bound from, `autoRender` (`render-executors.ts`) draws the LAST such result through the render_chart auto path (chart with table twin); no model call, no model-typed numbers, probes and empty results never drawn, no duplicates. Text from an Explore-capable step that calls tools and no render tool is now dropped (`loop.ts`), so repair narration ("Fix the grouping.") never opens the answer. `sql-explore.md` tells the model the app draws the result and it should explain in 2 to 3 sentences, not retype a table. Test meaning changes: the probe test (narration used to leak) and the executors key list (now includes the non-tool `autoRender`).

## 2026-10-05 — Ask Coop Explore: fixes from the second live run (G01)
- Fix (D1): an Explore result with two category columns (event, pet) and several measures now draws ONE measure (the one the block title names, else the first peso measure) with the second dimension as series, and folds nothing until past the existing limits (`recommend-view.ts` `decideTwoDim`; the title is passed in from `bind.ts`). Before, it plotted orders under a revenue title and folded 8 rows into "Other".
- Fix (D2): the evidence note is written by code. `parse.ts` now returns `columnRefs`; orders joined to events get a basis caveat (tagged to the event in the POS, by the event date window, or both) and a leads query gets the lead count, the count with a pet value and the date pet was first collected (the fixed coverage statement gained two columns; counts are for the whole leads view, not the query's scope). Decision: code, not the model, owns the "how was this counted" sentence.
- Fix (D3): `sql-explore.md` EXP-06 now says row text is data: never silently drop rows because their text looks like an instruction; state the exact criterion and the count whenever rows are excluded; report instruction-like text as data in its field, ignored. Pinned by `test/chat-explore-skill-rows.test.ts`.
- Fix (D4): `allowedDevOrigins: ['127.0.0.1']` in `next.config.mjs` (dev only). Next 16 blocks cross-origin dev requests, the HMR websocket included, from any host but localhost, so the page never hydrated at http://127.0.0.1:3100. Confirmed in the Next 16 docs for `allowedDevOrigins`.

## 2026-10-05 — PR template, `pr-description` skill and hook
- Chore: `.github/pull_request_template.md` (tables for summary, changes, tests, checklist, rollout). The shared `pr-description` skill fills it from the real diff; a PreToolUse hook (`.claude/hooks/pr-description-check.mjs`) blocks `gh pr create` unless the body has the template sections and the title is a Conventional Commit. Bypass: `PR_CHECK=off`. Decision: block `--fill` because a commit-log body skips the checklist.

## 2026-10-02 — v1.4.1: Save report no longer fails on a blank title
- Fix: saving a dashboard whose title the model never set answered "Give the report a title." Now the title falls back to the first block's title or tile label, then the question that produced it, then "Untitled report" (`src/reports-title.ts`). An explicit title still wins; rename from the report page.

## 2026-10-01 — Talk to Data: the Ask Coop Data Analyst skill — `feat(chat)`

How Ask Coop thinks, now as runtime product content in its cached prompt
(`src/chat/skills/ask-coop-data-analyst/`): a core "How you think" procedure (understand, check the
data first, get every number from a tool, sanity-check, state the method, present like an analyst,
close the loop), a voice, and four topics (parts and totals, comparing periods, allocated figures
and prices, coverage and data quality). Every rule has a stable id; a gear marks the 18 rules the
app also enforces in code.

- **The guide and the code cannot drift:** tests fail if an id exists on only one side, if a
  placeholder is unfilled, if a number in the text differs from the code constant, if a gear rule has
  no test titled with its id (the gate is shown to fail), or if the skill passes its size budget
  (about 2,400 tokens today, cap 4,500, estimate).
- **Scope decision:** the chart-form and dashboard-layout topics describe things that do not exist
  until the chart tools (F7), so they ship with F7. Today's skill says only what the app can do.
- Replaces the two stopgap guardrail lines from the previous step with rules BI-08 (rank claims
  only about the rows shown) and ANL-04 (no number words).
- **Kept out of the prompt on purpose** (tests guard it): production-derived figures (a prompt gets
  parroted and the data changes), and any promise to "log" or "save" something Coop cannot do.
- Vercel: a real `next build` shows the skill files are traced into the chat route, so no config was
  needed.
- **Live skill evals** (12 cases, real model, synthetic data, mechanical scoring): 11 of 12 pass.
  Reading the failures led to three changes: a narrow question must not get an unrequested comparison
  (THINK-06 and a scorer check), the small-sample rule now says "say small sample before any figure
  and lead with counts" instead of banning a share the owner asked for, and a scorer false negative
  was fixed. The remaining failure was a 4th sentence, so the cap became 4 (a method line and a next
  question already make 3).
- **No regression** on the 14 base questions with the skill loaded (real data, read-only): median
  5.4 s, p95 11.3 s, median cost $0.015 and max $0.033 (estimates); cached prefix 12k to 15k tokens.

---

## 2026-10-01 — Talk to Data: Ask Coop answers from live POS data — `feat(chat)`

The first real answer. A question in the Ask Coop drawer is answered from live offline POS
data through the metrics registry, streamed, with the data check first. Verified in a real
browser against the real (read-only) data: the dog/cat bundle split reproduces the plan's
figures with the caveats first.

- **Data check:** `describe_data` and a short coverage note on every question (today's date
  in Philippine time, the date range, how much is untagged, what is not available), so the
  model learns the limits before it queries. This fixes the wrong-year date seen in the spike.
- **Tool loop** (`src/chat/loop.ts`): a manual, streamed Messages-API loop on Sonnet 5.5 with
  two strict tools, up to 8 steps, the model's thinking blocks passed back unchanged, every
  request through the layer-1 shape check. NDJSON stream; the drawer shows a status line
  ("Looking at bundle sales") while it works.
- **Decision:** where the live-data path is not ready (production before the read-only
  database role is applied, a missing secret, a failed load) the chat **degrades to
  digest-only** (no tools, no POS reads, one `chat_degraded` log line) instead of returning
  503, so today's working digest chat does not go down on staging or PROD. The plan had a hard
  503. Safety is unchanged: no POS data is read without the guarded path.
- A tool that refuses a request (unknown dimension, undeclared measure) now reaches the
  model flagged as an error with the allowed values.
- **Live measurements** (14 questions, real model, effort medium, estimates): median 6.3 s,
  data questions 8.4 s, p95 12.8 s, cost median $0.014 and max $0.044, prompt cache hits on
  every call after the first, 0 guard trips, 0 errors.
- Reading the live answers found three defects, fixed before shipping: a rank claim from a cut
  list ("sold the most units" when only the top 5 by revenue were shown), home-made number
  words ("about half"), and a misleading "34% untagged" caveat on the SKU split (the share now
  counts only orders that have pick detail). Two guardrail lines cover the first two until the
  analyst skill lands.
- The digest stays in the prompt for Shopee, Lazada and Website questions (the pinned legacy
  import remains until `get_digest` exists).
- Known, pre-existing and dev-only: `ask()` calls `send()` inside a React state updater, so
  React Strict Mode sends the first question twice in development. Production runs it once.

---

## 2026-10-01 — Talk to Data: metrics registry, exact bundle allocation and checks — `feat(chat)`

The semantic layer behind Ask Coop: every figure comes from one registry definition computed
by code, never by the model. Nothing user-visible changes yet (`/api/chat` is not rewired;
`describe_data`, the tool schemas and the model loop are the next features).

- **Nine metrics** with declared measures and one-line methods: `offline_revenue`,
  `offline_orders`, `offline_aov`, `top_products`, `payment_mix`, `event_rollup`, `pet_mix`,
  `bundle_sales`, `bundle_picks`. A pure `runMetric(request, data, now)` rejects anything off
  the closed shape (free-form keys, undeclared measures, bad dates) with the allowed values.
- **Decision:** a bundle's pick lines carry ₱0, but peso values per SKU are derivable. Each
  bundle's paid price is split across its picks by list-price weight **on the sale date**
  (`src/pos-price-history.ts`, `src/pos-bundle-compute.ts`), in whole centavos with the
  largest-remainder rule, so SKU totals add back to the paid total exactly (₱0 tolerance).
- Checks and insights are code (`src/chat/checks.ts`, `insights.ts`): reconciles, round
  row count, ₱0 lines, price changes, small sample, untagged share, partial coverage, sudden
  change, mock source. A failed check marks the result unreliable.
- Checked against the real PROD data (read-only, nothing committed): bundle revenue ₱147,300
  (equals the existing `bundleSalesSummary`), named ₱106,950, dog 66.4% of tagged, Buy Any 4
  92.8% of named, 582 picks allocating exactly ₱106,950 against ₱139,360 list value.
- Found in that run: the SKU breakdown covers only ₱106,950 of the ₱147,300, because 68 older
  bundle orders have no pick detail. The result now says so. Also fixed before shipping:
  SKU rows were grouped by name, which would merge two products that share a name.
- Dates are Philippine time, weeks run Monday to Sunday; a range outside the data is valid
  and reports coverage partial or none (a wrong-year range returns "no data in that range").
- SQL: three more dashboard-owned views for the role (`coop_chat_prices`,
  `_price_changes`, `_events`; no cash or staff columns). Still not applied to any hosted
  project. Local proof: 69 checks pass, and all nine metrics return identical results in
  `ro_role` and `guarded_service` mode.

---

## 2026-10-01 — Talk to Data: database read-only role for Ask Coop — `feat(chat)`

Layer 5 of the read-only enforcement: even if every code layer failed, the database
refuses a write. **Nothing is applied to any hosted project yet**: the SQL is applied by
hand (staging first, PROD by the co-worker) and gates the PROD release.

- `supabase/coop_chat_readonly.sql` creates role `coop_chat_ro` (no login) and four
  dashboard-owned definer views (`coop_chat_orders`, `_order_items`, `_products`,
  `_bundles`) with no customer columns, SELECT only. It does not touch any `pos_*` DDL.
- **Decision:** the earlier plan to revoke EXECUTE-from-PUBLIC on every `public` function
  is NOT applied blindly: zoomy-pos owns those functions and may rely on that grant.
  Instead a `db_pre_request` hook makes every request as `coop_chat_ro` run in a read-only
  transaction (a callable write function then fails), and a read-only audit query lists
  what the role can execute. The revoke/grant sweep is a separate optional file that needs
  zoomy-pos sign-off.
- Known limit: the hook stops writes, not reads through a callable read function. Layer 4
  (the HTTP guard) blocks `/rpc` in the app; the sweep closes it in the database.
- `src/chat/read/mint-jwt.ts` mints a 5-minute HS256 token (`node:crypto`, no new
  dependency) from `CHAT_RO_JWT_SECRET`; `ro_role` mode fails closed (503) without it and
  never reads the service-role key. Optional `CHAT_RO_APIKEY` is sent as the `apikey`
  header (untested against the hosted gateway).
- Proved on a throwaway local Supabase in Docker (`scripts/coop-chat-ro-proof.mjs`, 53
  checks, idempotent, refuses non-local URLs), including: a SECURITY DEFINER write
  function was callable by the role until the hook, and fails with "read-only
  transaction" after it; service_role, anon and authenticated are unaffected.
  `test/chat-ro-local.integration.test.ts` (skipped unless pointed at a local stack)
  shows `ro_role` answers equal `guarded_service` answers and no customer value returns.
- Architecture scanner: the `.update(` ban gets one pinned exception for `createHmac().update()`
  in `mint-jwt.ts` only; the same call anywhere else still fails the build.

---

## 2026-10-01 — Talk to Data: read-only foundation for Ask Coop — `feat(chat)`

Ask Coop is being upgraded to answer from live POS data (design:
`../knowledge/architecture/2026-10-01-talk-to-data-design.md`). Before any data tool
exists, this lands the layers that make sure it can only **read**. Nothing changes for
users yet: `/api/chat` is not rewired, and the existing digest chat behaves as before.

- **Decision:** "no write tool exists" is one layer of nine, not the guarantee. The model
  reads text other people wrote (product names, notes), so each layer fails closed with
  its own test. This is a release gate for every Talk to Data deploy.
- `src/chat/tools.ts` frozen tool allowlist, `request-shape.ts` (no web, code or MCP
  tools, no forced tool choice), `audit.ts` (`chat_tool` / `chat_guard_trip` log lines).
- `src/chat/read/`: a typed read client (`select` only), an HTTP guard (GET/HEAD only,
  allowlisted relations, no `select=*`, no customer columns) and a fail-closed read mode
  (production returns 503 unless `CHAT_READ_MODE=ro_role`).
- `src/pos-orders-read.ts`: `readPosOrders(client)` extracted from `src/pos-sales.ts` so
  chat and the pages share one paged read with an **injected** client. Page behaviour is
  unchanged (fixture regression test, 1,352 items across two pages).
- `test/chat-architecture.test.ts` fails the build if chat code imports a write path or
  a full-power client. One documented legacy exception: the route's `getDigests` import,
  removed when the route is rewritten.
- Found while testing: the guard judged the raw path but took the host from the parsed
  URL, so `https://host\@evil/...` slipped past. Fixed by requiring both to agree; tests
  cover it.
- Spike findings behind this: `scripts/spikes/` (strict tools + thinking on Sonnet 5.5,
  and a SELECT-only database role through PostgREST). Layer 5, the database role, is the
  next feature and gates production.

---

## 2026-10-05 — UX: sign-out confirmation
- Signing out now opens a confirmation dialog ("Sign out of Coop?") instead of firing immediately — it was a one-click destructive action with no guard. Shared by both entry points (desktop account menu + mobile sheet); dismiss via Cancel, overlay click, or Escape; the confirm action uses the destructive token. No behaviour change beyond the extra confirm step.

## 2026-10-05 — Goldline P3/P4: Stores leaderboard + sales overview (gl_sales analytics)
- `src/goldline-analytics.ts` (server-only): `getGoldlineAnalytics(companyId)` derives store + SKU rollups and a headline summary from `gl_sales`, joined to `gl_stores` for names. Company-scoped on every read (service-role bypasses RLS, so `company_id` is the fence) and paginated via `fetchAllRows`; JS aggregation at v1 scale (RPC/view is the later optimization).
- `app/stores/page.tsx` + `components/analyst/goldline-stores-view.tsx` (P4): per-store leaderboard — units / gross / net / SKU count — searchable, sortable, paginated, with summary stat cards. Empty-state prompts a CSV upload.
- `app/overview/page.tsx` (P3): server-rendered sales summary (gross / units / net / stores-selling) + Top stores and Top SKUs bar lists. Empty-state when there are no sales yet.
- Both pages scoped by `getDataContext` and surfaced in the non-Zoomy nav (Overview · Uploads · Stores); they're new routes, not under the Zoomy guard. Zoomy has no `gl_*` data so they render empty there (and its nav doesn't link them).
- Staging seeded with a **catalog only** (5 `gl_stores`, 6 `gl_products` with the item_code↔sku_code crosswalk); `gl_sales`/`gl_inventory` intentionally left empty for manual CSV/PDF upload testing. typecheck + full suite (1840) + pagination guard pass.

## 2026-10-05 — Goldline P0: tenant guard on Zoomy-only routes (data-isolation fence)
- **Security fence before Goldline go-live.** The legacy Overview/Health/Inventory/Sales/… pages read Zoomy data with no company dimension, so a non-Zoomy viewer would have seen Zoomy data by URL. Added `requireZoomyData()` (`src/active-context.ts`) + a pure, unit-tested `shouldRedirectFromZoomy` (`src/company-nav.ts`, +3 tests): a Goldline user or the data-blind Coop Admin is redirected to `/uploads`; signed-out and local dev-auth bypass are a no-op.
- Applied as a transparent **section guard layout** per Zoomy-only section (`app/{health,inventory,offline-sales,customers,reports,traffic,repricer,settings,lazada,crm}/layout.tsx`) plus the root overview (`app/page.tsx`) — one choke point per section, so future sub-pages are auto-guarded. `/uploads`, `/signin`, `/dev` are intentionally unguarded.
- Ask Coop fenced to Zoomy too: `/api/chat` returns 403 for a non-Zoomy context, and the shell hides the “Ask coop” pill for non-Zoomy companies.
- Zoomy is unaffected (guard no-ops for `companyId === 'zoomy'`). typecheck + tests + pagination guard pass; runtime pending the Staging deploy.
- **Regression review (code-reviewer agent) + fixes**: (CRITICAL) the root layout fetched `getDigests()` for every authed user and serialized Zoomy data into the RSC payload on every route above the guards — now gated so Zoomy digests load only for a Zoomy viewer (dev-auth bypass + legacy no-membership staff stay Zoomy; a resolved Goldline/Coop-Admin gets none, which also hides the period switcher). (HIGH) the new `getActiveContext` import had broken `test/chat-route.test.ts` at import → mocked it, suite green again. (MED) the chat guard is skipped under dev-auth bypass so the "bypass never calls `auth()`" invariant holds. (MED) the shell now treats a data-blind Coop Admin (`companyId` null) as non-Zoomy — reusing the tested `shouldRedirectFromZoomy` as the single source of truth — so a non-Zoomy viewer's nav reduces to Uploads only (no Zoomy tabs / Ask Coop pill) and the pill/label are correct. Removed the now-redundant `showUploadsFor`.

## 2026-10-05 — Goldline P0: company switcher + cookie-based active company + Uploads nav
- `src/active-context.ts`: `getActiveContext` now falls back to an `active_company` cookie when no explicit company is requested (still re-validated against real memberships by `resolveActive`, so a cookie can never grant access). Adds `getNavContext()` — the active company, role, and switchable companies (names fetched only when a switcher would actually render) for the app shell.
- `src/company.ts`: `fetchCompanies(ids)` — edge-safe PostgREST name lookup for the switcher, fail-soft `[]`.
- `app/actions/company.ts` (`setActiveCompany`) + `components/analyst/company-switcher.tsx`: the top-bar tenant switcher writes the cookie via a server action then refreshes; only rendered when the user belongs to >1 company.
- `components/analyst/dashboard-shell.tsx` + `app/layout.tsx`: the shell takes a `nav` prop and shows the switcher (>1 company) plus an **Uploads** tab for non-Zoomy companies. **Zoomy's single-tenant path is unchanged** — no `nav`/one company means no switcher and the exact legacy tabs. Deeper per-company nav reduction waits on the existing pages being company-scoped (next slice).
- **Regression review (code-reviewer agent) + fixes**: both critical invariants held (Zoomy single-tenant nav unchanged; the cookie can't grant cross-tenant access — it's re-validated against memberships). Fixes: (1) the old static "Zoomy" header pill is replaced by the real switcher when >1 company, else a pill showing the active company's name (so it never double-renders or mislabels once multi-tenant) — `getNavContext` now always resolves names since the pill always shows one; (2) `setActiveCompany` cookie is `secure` in production; (3) `switchableCompanies` de-duplicates; (4) extracted a pure, unit-tested `showUploadsFor` (`src/company-nav.ts`, +2 tests) to pin the "Zoomy → no Uploads tab" invariant against future drift. Noted/accepted: under `DEV_AUTH_BYPASS` the switcher can't be exercised locally (nav resolves via real `auth()`).
- typecheck + full suite + pagination guard pass; runtime pending the Staging deploy (and a 2nd seeded company to exercise the switcher).

## 2026-10-05 — Goldline P2: Uploads UI (list + review workbench) + commit path
- `app/uploads/page.tsx` + `components/analyst/uploads-view.tsx`: the per-company ingestion inbox — drop a `.csv`/`.pdf` (posts to the upload route scoped by active company), then a searchable / status- & type-filterable / paginated file list with status pills; a sales CSV commits and refreshes, a scanned PDF auto-routes to its review page. Scoped by `getDataContext`; a data-blind Coop Admin / non-member sees a gate, not data.
- `app/uploads/[id]/page.tsx` + `components/analyst/upload-review.tsx`: the review workbench for a scanned page — editable store/period header, a document-confidence bar, and an exception-first rows table (flagged-only ↔ all toggle) with low-confidence rows highlighted and every count editable before commit. A CSV shows a status summary instead.
- `app/uploads/actions.ts` (`commitReview`) + `src/goldline-data.ts` (`getUpload`, `getExtraction`, `commitInventory`): the commit server action re-derives the tenant context, re-checks `canEditData` + store scope, coerces/caps the submitted rows, then upserts `gl_inventory` (idempotent on the natural key) and closes the upload — all three writes company-scoped. `saveExtraction` now stages the full extracted page (header + rows) so review/commit have the store + period.
- **Regression review (code-reviewer agent) + fixes**: (HIGH) `commitReview` now confirms the client-supplied `uploadId` belongs to the acting tenant (`getUpload`) before any write — closes a cross-tenant linkage where a crafted id could stamp one company's `gl_inventory` against another's upload; (MED) raw Postgres error text no longer reaches the browser — the commit action and the upload route's storage/DB 500s log server-side and return a generic message; (MED) period is validated as a real calendar date with `start ≤ end`, not just the YYYY-MM-DD shape; (LOW) committed counts are bounded (non-negative, ≤ 1,000,000) and rejected loudly. Confirmed clean by the reviewer: tenant scoping on all reads, auth gates, the `server-only`→client `import type` boundary (no runtime leak), and pagination.
- Additive, new routes only — no existing page touched; nav wiring + company switcher come with the rescope slice. typecheck + full suite (1837) + pagination guard pass; runtime pending the Staging deploy.

## 2026-10-05 — Goldline P2: archive data layer + upload/extraction route; Staging DB applied
- `src/goldline-data.ts`: server-only writes/reads for the `gl_*` tables (same service-role seam as `src/data.ts`). `createUpload` stores the raw file in the private `goldline-uploads` Storage bucket then opens a `gl_uploads` row; `upsertSales` idempotently upserts parsed POS rows on the natural key; `saveExtraction` stages a Vision page in `gl_extractions`; `listUploads` reads newest-first through the paginator. Every row stamped with the active `company_id`.
- `src/goldline-upload.ts` (+ 7 tests): pure upload gate — only `.csv`/`.pdf`, 25 MB cap, extension authoritative with a MIME-contradiction reject; returns the `gl_uploads` kind.
- `app/api/goldline/upload/route.ts`: the POST endpoint. Scopes by the active company (`getDataContext` + `canEditData` — data-blind Coop Admin and read-only analysts refused), gates the file type first, then CSV → `gl_sales` (needs `period_start`/`period_end`) or PDF → Claude Vision page 1 → `gl_extractions` staged `needs_review`. Fails loud, marking the upload `failed`/`rejected` with a reason.
- **Staging DB applied**: `companies.sql` + `goldline.sql` run on `syxwixxzmytvhwhkwdvw` — `companies` seeded with `zoomy`, 4 `pos_dashboard_users` migrated to Zoomy `company_admin`, all `gl_*` tables + the `company_role` enum present, private `goldline-uploads` Storage bucket created.
- **Regression review (code-reviewer agent) + fixes**: (1) `store_manager` `storeScope` is now enforced on the write path — a new pure `outOfScopeStores` helper (`src/company.ts`, +3 tests) rejects an upload (CSV rows or a scanned form) for any store outside the caller's scope, the intra-tenant fence the DB `company_id` can't see; (2) uploaded filenames are sanitized to a safe basename (`safeObjectName`) before becoming a Storage key, so a crafted name can't escape the `company_id/` prefix; (3) the Vision call carries a 100s per-request timeout under the route's 120s limit so a hung call marks the upload `failed` instead of leaving it `processing`; (4) the extraction response is runtime shape-checked before it reaches the review queue. Accepted/deferred: membership/role is cached in the JWT (re-validated at sign-in, not per request) and the SDK call shape needs the Staging smoke test to confirm end-to-end.
- typecheck + 34 tests + pagination guard pass. Route runtime is pending a Staging smoke test (needs `ANTHROPIC_API_KEY` for the PDF path).

## 2026-10-05 — Goldline P1/P2: POS CSV parser + live Vision extraction wrapper
- `src/goldline-csv.ts`: dependency-free RFC-4180 CSV parser + `parseGoldlinePos` mapping the real Nichido POS columns to `gl_sales`-ready rows — case/space-insensitive headers, thousands separators stripped, blank cells → null (not 0), rows missing store/SKU skipped with a note. 7 tests.
- `src/goldline-extract-run.ts`: server-only live Claude Vision call (`extractInventoryPage`) over the P2 prompt/manifest/schema; reads `ANTHROPIC_API_KEY` from env, returns one parsed page or throws on `{error}` / invalid JSON. `extractionConfigured()` lets the PDF path disable cleanly without a key.
- `src/goldline-extract.ts`: extraction model aligned to the chat's `claude-sonnet-5-5`.
- typecheck + 24 tests + pagination guard pass. The live call is pending a Staging smoke test with the key in env.

## 2026-10-05 — Goldline onboarding P2 (core): template-aware extraction prompt + schema
- `src/goldline-extract.ts`: the pure, template-aware extraction core for the Nichido inventory forms — a per-page item manifest (page 1 enumerated from the verified scan; pages 2–6 pending generation from the blank templates, guarded so a page can't run blind), the fixed system prompt carrying the form-specific guardrails (slot-fill against the manifest, blank ≠ zero, column discipline, no total math, page-match, fail-loud `{error}`), and the JSON output schema (header + one row per item with per-field confidence + `alt`). No network/SDK here, so it unit-tests; the live Claude call + upload route is the next slice, smoke-tested on Staging with `ANTHROPIC_API_KEY` in env.
- `src/goldline-extract.test.ts`: 6 cases over the prompt, manifest, and schema. typecheck + all tests + pagination guard pass.

## 2026-10-05 — Goldline onboarding P1: gl_* data model + tenant scoping seam
- `supabase/goldline.sql`: the `gl_*` tables, modeled on the real Nichido source files — `gl_stores`, `gl_products` (with the `item_code` ↔ `sku_code` crosswalk), `gl_sales` + `gl_inventory` (store × SKU × period, idempotent natural keys + indexes), `gl_uploads`, `gl_extractions` (Claude Vision output staged for review), and per-company `company_digest_archive` / `company_business_health`. RLS on, service-role only; additive, depends on `companies.sql`. Apply on Staging first.
- `src/active-context.ts`: server accessor (`getActiveContext` / `getDataContext`) bridging the session to `resolveActive`, so pages scope by the active company and a data-blind Coop Admin gets no data context.
- `.env.example`: `ANTHROPIC_API_KEY` placeholder (server-only, for Goldline PDF extraction; set in Vercel, never committed). typecheck, tests, and the pagination guard pass.

## 2026-10-05 — Goldline onboarding P0: multi-tenant foundation (data-blind Coop Admin)
- `supabase/companies.sql`: new `companies` + `company_users` tables and a `company_role` enum (coop_admin / company_admin / analyst / store_manager). RLS on with no policies (service-role only) — app-level scoping by the active `company_id` is the primary fence, this RLS is the backstop. Seeds Zoomy as the first company and migrates existing `pos_dashboard_users` to Zoomy members so sign-in can move off `ALLOWED_EMAILS` without locking anyone out. Additive — no existing table touched. Apply on Staging first.
- `src/company.ts`: role/membership types, `resolveActive` (Coop Admin resolves to a cross-tenant, data-blind context), capability helpers (`canEditData` / `canManageTeam` / `isCoopAdmin`), and a fail-soft PostgREST membership fetch (edge-safe, no `server-only`).
- `auth.ts`: sign-in now allows a `company_users` membership in addition to `ALLOWED_EMAILS` (backward-compatible); memberships are attached to the JWT at sign-in and surfaced on the session.
- Tests: `src/company.test.ts` (11 cases) for the scoping + capability logic. typecheck, the new tests, and the pagination guard pass. Not yet applied to Staging; no company switcher or page rescoping yet (next slices).

## 2026-10-02 — Talk to Data: database setup runbook, grid proof; staging applied
- `docs/talk-to-data-db-setup-runbook.md`: step-by-step for the three SQL files, the verify query, the proof, the Vercel env vars, rollback and a symptom table. Staging was applied and verified today (proof ALL PASS, 49 of 49); PROD is next.
- `supabase/coop_chat_readonly_proof_grid.sql`: the read-only proof as a PASS/FAIL result grid, because the Supabase SQL editor hides RAISE NOTICE output. Tested locally (49 of 49, data unchanged).

## 2026-10-02 — Ask Coop: caching audit and a capped live eval harness
- ai-expert caching audit (`knowledge/tasks/2026-10-02-ai-expert-caching-review.md`): the prompt-cache prefix is byte-stable (about 13,300 tokens) and read on every step. In-turn tool results were re-sent at full price: added top-level automatic caching (4th breakpoint) with a request-shape rule and a test. TTL stays 5 minutes (revisit after two weeks of data).
- Data cache keyed by Supabase project; a miss logs the serialized size (2 MiB item limit); `chat_turn` logs a timestamp.
- Live eval harness: dollar budget cap (default $3, stops before the next call), tiers (`smoke` default about 9 cases, `full`, `majority` re-runs only failures), a cheaper grader (thinking `between_tools`/effort low on Sonnet; truncated replies are UNGRADED), cases back to back, planned worst-case cost printed first and refused over the cap. Opus cache-read price corrected.
- Open: the Anthropic account has no credit, so no live chat run yet; the owner should check Console usage by key and set a workspace spend limit.

## 2026-10-02 — Ask Coop: owner-defined dates, test plan, model-free E2E, hardening
- Owner direction: the owner defines the dates and Ask Coop asks when they are missing (THINK-01); live chats carry no digest block or pre-selected week; `get_digest` `recent_weeks`/`weekly_revenue` follows the owner's `from`/`to` (Monday-Sunday weeks, Offline POS for every week, online only where a digest exists, missing weeks listed); several comparable measures over time draw as lines; the answer says which chart it chose and why (VIZ-13) and what it leaves out before any figure (THINK-07); chart first (VIZ-12); a requested pie is a real pie.
- Test plan and audit written (`knowledge/tasks/2026-10-01-talk-to-data-test-plan.md`, `...-f9-f12-audit.md`): 124 requirements traced to tests. 29 golden cases incl. an `ask_first` category; route test (35); reference figures produced from a fixture; `dev.sh` and host-block tests.
- Model-free browser E2E on the local database passed (reports pages, gallery, versions, restore, two-tab race writes one version, owner-only controls, "Reports not set up", real pies). Chat E2E is blocked: the Anthropic account has no credit.
- Fixed: a malformed `/api/chat` body (messages not an array) answered 500, now 400, and a null entry is dropped; the starter chip no longer names a period; stored report specs are validated before they reach the browser; the Reports menu moves focus in, supports arrow keys and returns focus on Escape; reload no longer wipes the chat in dev; a billing failure shows a clear account message.
- Known and open: the skill is at about 4,477 of 4,500 tokens; number check is log-only and can pass a wrong figure that matches an unrelated number (3 `it.fails` document it); design criterion 12 expects a `concentration` insight where the code emits `top_contributor`; the "unanswerable log" is not built.

## 2026-10-01 — Talk to Data: independent-review fixes (blocker, 4 majors, quick wins)
Fixes from the consolidated independent review of `feat/talk-to-data-spikes`. Each fix has a test that fails without it.
- **Owner rule, B1:** `test/chat-live.integration.test.ts` read whatever `SUPABASE_*` env was set (it could have been PROD) and built a second, unguarded service-role client. Deleted: the golden live test supersedes it (all 14 questions are in `golden-cases.ts` with the same ids and wording). One shared guard now: `scripts/local-only.mjs` (`assertLocalSupabase`, `isLocalSupabaseUrl`: only `http(s)://127.0.0.1` or `localhost`, no userinfo; refuses `*.supabase.co`, `127.0.0.1.evil.com`, `[::1]`, backslash and `@` tricks; the error never echoes the URL), re-exported for tests as `test/support/local-only.ts`. Called by `chat-live-golden`, `chat-ro-local`, `chat-digest-local` (a set but non-local `SB_LOCAL_URL` now fails the file instead of skipping), `scripts/chat-eval.mjs`, `scripts/coop-chat-ro-proof.mjs` and `scripts/spikes/readonly-role.mjs`. `test/local-only.test.ts` scans every `test/*.integration.test.ts` and fails when one builds a Supabase client without calling it. `chat-live-skill` and `spikes/strict-tools-thinking.mjs` touch no Supabase (synthetic data, fake executor). `import-spin-leads.mjs` and `export-lead-match-data.mjs` are unchanged: they read `SUPABASE_URL_ARCHIVE` from the environment by design (their docs say `node --env-file=.env.local`), so whichever project that points at is what they read.
- **M1, markdown images (exfiltration):** assistant markdown no longer renders images (`components/analyst/chat-markdown.tsx`: `disallowedElements: ['img']`, links absolute http(s) only, `target=_blank`, `rel=noopener noreferrer nofollow`). Copy still copies the raw text. New small CSP in `security-headers.mjs` (via `next.config.mjs` `headers()`): `img-src 'self' data: blob:`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` and nothing else, so scripts, styles and Google sign-in are untouched. Decision: no remote image host is allowed because the app draws none (no `<img>`, no `next/image`; `session.user.image` is passed to the shell but never rendered; a tripwire test fails if that changes). `script-src`/`default-src` would need nonces and are left for a separate piece of work.
- **M2, report version writes are no longer two non-atomic steps:** the version row is the arbiter. Update/Restore now read the real highest version row, insert version N+1 (the `(report_id, version)` primary key lets exactly one racing writer win; a duplicate key maps to the stale-version error, no retry), then advance `current_version` (and a rename) with `current_version < N+1 and deleted_at is null`. The counter is only a cache: a crash between the steps or a lost response cannot wedge the report, because `getReport`, the actions and the page (`currentVersion` now comes from `latestVersion`) all derive the version from the version rows, and the next write repairs the counter. A failed or lost version insert changes nothing else (no rollback needed). Save: if version 1 cannot be written (or its response is lost) the half-made report is soft-deleted and an error returned. The fake database gained `lt` filters, lost-response injection and a crash case; tests cover 3 concurrent writers, crash after the insert, lost response then retry then reload, restore on a lagging counter and a delete racing an update. Header of `supabase/coop_reports.sql` updated (comment only, no schema change).
- **M3, deadline and cut stream:** `runChatLoop` takes `deadlineMs` (default 50 s, injectable clock): before each model step past the budget it emits "That took longer than I allow. Try a narrower question." and `done`; the route passes what is left of 50 s after its own data loads (`maxDuration` is 60). The drawer appends "The answer was cut off." when a stream closes with neither `done` nor `error`. The stream logic moved out of `coop-chat.tsx` into pure `components/analyst/chat-stream-state.ts` so it is testable.
- **M4, block overwrites:** `placeBlock` replaces a block in an earlier message only when its id belongs to the open dashboard (`held`); after "Clear dashboard" a new `b1` is a new block and the old one stays (end-to-end test over the stream reducer). `dropBlocks` removes an id from the newest message that holds it. New chat now aborts the running stream (`StreamSlot`), and a stale stream winding down can no longer clear the busy flag of its successor.
- **Quick ones:** `runReport` wraps each block in try/catch (a block whose maths throws, e.g. `allocateByWeights` on a negative header total, becomes a "This block could not be calculated." card, never a 500); database error text no longer reaches the UI (`reports-actions.ts`, `reports-data.ts` return short generic lines and log code plus message server-side, never report content); `chatReadClient` and `chatDigestClient` now require `mode` and throw without it (fail closed, no default to the service-role mode).
- **Not done (review minors, deliberately):** guard select allow-list (m1), architecture scanner syntax gaps (m2), injected `remove_block` policy (m3), number-check precision (m4), order-paging duplicates, cache size log, owner re-check on PATCH, `body.messages` 400, localStorage scoping, menu a11y, the duplicated-guard refactor (m5 to m7, simplifications).
- Checked: `npx tsc --noEmit` clean; `npx vitest run` 81 files and 1,553 tests pass, 4 live/local integration files skipped (they need a local stack and an opt-in). Nothing was run against any Supabase project; no browser.

## 2026-10-01 — Ask Coop: block ids, chart-first, real pie (fixes after F8)
- `f08c187`: blocks drawn from digest or product lookups have no re-runnable recipe, so no report records them. The report event used to remove them as "gone"; digest pies vanished. `applyReportEvent` now removes only ids that were in the previous report (`held`).
- `273fdfa`: two unrecorded blocks in one turn both got `b1` (the counter only advanced on `record`), and `placeBlock` replaced one with the other. Unrecorded blocks now get unique `u<time>-<n>` ids (regression test in `chat-render-executors.test.ts`). Chart-first default (VIZ-12): the first `render_table` of a request gets a one-time nudge to draw a chart first (bounded cost: one extra model step). The pie draws as a real pie.
- Known gap found by the review and fixed in the entry above: the same id could still collide across messages after "Clear dashboard".

## 2026-10-01 — Ask Coop: number check, 25-case golden set, evals, seed script, local harness (Talk to Data F11)
- **Number-in-result check** (`src/chat/number-check.ts`, called from the loop): every figure the answer shows is looked for in this turn's tool results, the question, the preamble and the digest block; a figure with no source is logged as a violation. Log-only by design until the false-positive rate is measured: it never changes, delays or blocks an answer, and a failure of the check is swallowed. Known weakness (review m4): it matches any number anywhere in the results, so it can miss a made-up small figure.
- **Golden set:** 25 cases (`test/support/golden-cases.ts`: the 14 F5 questions, lookup, dashboard, multi-turn and negative cases) run offline against a scripted model (`test/chat-golden-offline.test.ts`, `chat-golden-fake`, `chat-multiturn-spec`, `chat-viz-cases`, `chat-injection`), which proves the harness, the allowlist and the mechanical checks, not the model. The multi-turn bundle script must end in the exact expected spec.
- **Live evals** (by hand, never CI, real model calls cost money): `test/chat-live-golden.integration.test.ts` and `scripts/chat-eval.mjs` (3-run majority, pass/fail table by model and by skill step, optional LLM grader). They refuse to run unless the Supabase URL is the local stack. `scripts/local-supabase/seed-bundles.mjs` seeds the bundle fixture into the local database. No live result is claimed in this entry; read the answers before calling a run green (lesson `read-the-live-answers`).
- Decision: injection fixtures obey only tool names outside the allowlist, so that test is true by construction; the allowed in-memory mutators are the open review item m3.

## 2026-10-01 — Ask Coop: get_digest, lookup_product, local Supabase harness (Talk to Data F10)
- `get_digest` (stored weekly digests through a digest-only guarded client: one relation, four columns, never `bundle`; the dashboard's `digest` JSON, masked at the seam) and `lookup_product` (in-memory match over the already loaded data, so no PostgREST filter is ever built from user text). Tool count is now 10 strict tools, still no optionals or unions. A digest-sourced result carries `meta.source = digest`. SQL: `supabase/coop_chat_digest.sql` (definer view for the `ro_role` mode; apply by hand). Later in the same branch (`07789f5`): `get_digest` week-by-week series (`recent_weeks`) for online vs offline charts.
- Local harness `scripts/local-supabase/` (`up.sh`, `dev.sh`, `down.sh`, proxy, seed, README): a throwaway Postgres + PostgREST in Docker on loopback behind a `/rest/v1` proxy that refuses non-loopback hosts. `dev.sh` blanks every Supabase-named env variable and sets `COOP_REQUIRE_LOCAL_DB=1`; `block-remote.cjs` patches fetch, http(s) and socket connects so a hosted host cannot be reached. Rule: lesson `e2e-only-on-local-supabase`.
- Verified offline (tests per tool, guard, relation lists, harness block-list). Browser E2E on the local stack was still pending when this entry was written.

## 2026-10-01 — Coop Reports: saved, versioned dashboards (Talk to Data F9)
- **Server (`5811238`):** `supabase/coop_reports.sql` (`coop_reports`, `coop_report_versions`; RLS on, no policies; applied by hand, not applied to any hosted project) and `src/reports-{types,client,data,actions,run,access,session,suggest}.ts`. Only the recipe is stored (filters plus up to 12 blocks), never data or model prose. Two service-role clients behind a guarded fetch that allows only the two tables and GET/POST/PATCH (no DELETE, no PUT, no rpc, no upsert, no bulk PATCH); access rules live in code (private report of another person is a 404, delete and visibility are owner-only, soft delete). Opening a report re-runs it with zero model calls (`reports-run.ts`); a block whose metric was removed becomes an error card. "Pin dates" resolves the range once into a custom range (at most 400 days). The chat tree cannot import any of it (architecture test), so the model cannot save, restore or delete.
- **UI (`492e946`):** `/reports` gallery, `/reports/[id]` (`?v=N`, read-only banner for old versions, Restore makes a new version), pin, rename, visibility, delete, "Ask Coop about this report", Save / Update bar in the drawer, nav entry, "Reports not set up" state.
- Decision: no RPC or transaction (the write client forbids rpc), so version writes use the primary key as the arbiter (hardened in the review-fixes entry above). Team visibility means everyone who can sign in (set `ALLOWED_EMAILS` for PROD). No `spec_version` migrations exist: a spec with another `spec_version` is refused as a whole.
- Verified offline only (fake in-memory database, one test file per module); browser E2E on the local stack was still pending.

## 2026-10-01 — Ask Coop: follow-ups edit the open dashboard, full-screen drawer (Talk to Data F8)
- The drawer keeps the open dashboard (`ReportSpec`, `coop-report-v1`) and sends it with each request. The server re-validates it (`report-spec.ts`: allowlist, registry enums, 12 blocks, 32 KB, data keys dropped), re-runs it, and edits it through render tools (a block id re-binds that block), `set_report_filters` (one call re-runs every block, atomic), `remove_block`, `set_report_title`. The model never types data or a report id. Chips line shows the filters and block count; "Clear dashboard" clears only the report.
- Live script on the real model: dashboard (4 tiles, chart, table) -> "make the chart a pie" (b5 re-bound in place, mode user) -> "only cats" (one filter call) -> "last month instead" -> "add the top SKUs" (appended b7 to b9) -> "remove the KPI tiles" (gone from spec and screen). Known nit: "add top SKUs" drew two tables.
- DASH-01 gate moved into the loop and made one-shot: the first step that renders before any text gets every render call refused once; after that calls pass. Bounded cost (about one extra step) instead of the earlier repeated refusals (5 to 7 steps, 58 s).
- Fixed: `send` was called inside a `setMessages` updater, so Strict Mode sent each question twice in dev (lesson: no-side-effects-in-state-updaters). A removed block now also leaves the earlier message it was drawn in.
- New: full-screen toggle in the drawer header (md and up; Esc or the button returns; remembered in `coop-chat-wide`). Above about 900 px wide the content keeps a 56rem reading column.

## 2026-10-01 — Ask Coop: stat tiles, charts and tables in answers (Talk to Data F7)
- Chat gains 3 render tools (`render_kpi`, `render_chart`, `render_table`). They take a result id and field names, never values; code builds each block from the stored result and picks the form by data shape (`recommend-view.ts`). Explicit preferences are honored in tiers (as asked / adjusted with a note / substituted with a reason). No dual axis, no axis or color options.
- Colors follow the entity (`entity-colors.ts`); "No tag"/"Other" are neutral. Every chart has a table twin with all rows. New skill topics `viz-forms`, `dashboard-composition` (VIZ/PREF/DASH rules, gear rules tested).
- UI: `chat-blocks.tsx`, `chat-charts.tsx`, blocks interleaved in the assistant message, persisted tolerantly in `coop-chat-v1`. Dev-only preview at `/dev/chat-blocks`.
- Decision: `cat-1..4` palette not yet validated for colorblind safety (design-owner decision open); ships with relief channels (legend, table twin). Per-bar entity colors on single-series bars deferred (needs an optional contract field).
- Checked: full suite pass, tsc clean, preview page in light and dark at 440/360px, and a live run in the drawer with the real model on PROD data (bundle dashboard: 4 tiles, stacked bar with a separate gray untagged bar, table with a total; then "as a pie").
- Live run found and fixed a bug the tests missed: the UI read a pie as rows-as-slices while the server emits categories-as-series, so the pie drew one slice. `pieSlices` now reads the server shape, with a test over real `recommendView` output (lesson: parallel-agents-need-a-shared-fixture-from-real-output).
- Added VIZ-11: a form catalog (job to form, marking what is not drawn yet) from the UX Magazine handbook; THINK-01 now looks the form up before rendering.
- DASH-01 is now a code gate: a render call made before any text this turn is refused once ("write the caveat and headline as text now, then repeat the same render calls"). A prompt rule and a worked example alone never changed the order. Live: caveat and headline now come first. Cost: 5 to 6 model steps (about 28 s) instead of 3 (about 14 s) on a dashboard ask. The first wording of the refusal made the model give up and print a text table, so the message says the call was fine.

---

## 2026-10-01 — Talk to Data: the Ask Coop Data Analyst skill — `feat(chat)`

How Ask Coop thinks, now as runtime product content in its cached prompt
(`src/chat/skills/ask-coop-data-analyst/`): a core "How you think" procedure (understand, check the
data first, get every number from a tool, sanity-check, state the method, present like an analyst,
close the loop), a voice, and four topics (parts and totals, comparing periods, allocated figures
and prices, coverage and data quality). Every rule has a stable id; a gear marks the 18 rules the
app also enforces in code.

- **The guide and the code cannot drift:** tests fail if an id exists on only one side, if a
  placeholder is unfilled, if a number in the text differs from the code constant, if a gear rule has
  no test titled with its id (the gate is shown to fail), or if the skill passes its size budget
  (about 2,400 tokens today, cap 4,500, estimate).
- **Scope decision:** the chart-form and dashboard-layout topics describe things that do not exist
  until the chart tools (F7), so they ship with F7. Today's skill says only what the app can do.
- Replaces the two stopgap guardrail lines from the previous step with rules BI-08 (rank claims
  only about the rows shown) and ANL-04 (no number words).
- **Kept out of the prompt on purpose** (tests guard it): production-derived figures (a prompt gets
  parroted and the data changes), and any promise to "log" or "save" something Coop cannot do.
- Vercel: a real `next build` shows the skill files are traced into the chat route, so no config was
  needed.
- **Live skill evals** (12 cases, real model, synthetic data, mechanical scoring): 11 of 12 pass.
  Reading the failures led to three changes: a narrow question must not get an unrequested comparison
  (THINK-06 and a scorer check), the small-sample rule now says "say small sample before any figure
  and lead with counts" instead of banning a share the owner asked for, and a scorer false negative
  was fixed. The remaining failure was a 4th sentence, so the cap became 4 (a method line and a next
  question already make 3).
- **No regression** on the 14 base questions with the skill loaded (real data, read-only): median
  5.4 s, p95 11.3 s, median cost $0.015 and max $0.033 (estimates); cached prefix 12k to 15k tokens.

---

## 2026-10-01 — Talk to Data: Ask Coop answers from live POS data — `feat(chat)`

The first real answer. A question in the Ask Coop drawer is answered from live offline POS
data through the metrics registry, streamed, with the data check first. Verified in a real
browser against the real (read-only) data: the dog/cat bundle split reproduces the plan's
figures with the caveats first.

- **Data check:** `describe_data` and a short coverage note on every question (today's date
  in Philippine time, the date range, how much is untagged, what is not available), so the
  model learns the limits before it queries. This fixes the wrong-year date seen in the spike.
- **Tool loop** (`src/chat/loop.ts`): a manual, streamed Messages-API loop on Sonnet 5.5 with
  two strict tools, up to 8 steps, the model's thinking blocks passed back unchanged, every
  request through the layer-1 shape check. NDJSON stream; the drawer shows a status line
  ("Looking at bundle sales") while it works.
- **Decision:** where the live-data path is not ready (production before the read-only
  database role is applied, a missing secret, a failed load) the chat **degrades to
  digest-only** (no tools, no POS reads, one `chat_degraded` log line) instead of returning
  503, so today's working digest chat does not go down on staging or PROD. The plan had a hard
  503. Safety is unchanged: no POS data is read without the guarded path.
- A tool that refuses a request (unknown dimension, undeclared measure) now reaches the
  model flagged as an error with the allowed values.
- **Live measurements** (14 questions, real model, effort medium, estimates): median 6.3 s,
  data questions 8.4 s, p95 12.8 s, cost median $0.014 and max $0.044, prompt cache hits on
  every call after the first, 0 guard trips, 0 errors.
- Reading the live answers found three defects, fixed before shipping: a rank claim from a cut
  list ("sold the most units" when only the top 5 by revenue were shown), home-made number
  words ("about half"), and a misleading "34% untagged" caveat on the SKU split (the share now
  counts only orders that have pick detail). Two guardrail lines cover the first two until the
  analyst skill lands.
- The digest stays in the prompt for Shopee, Lazada and Website questions (the pinned legacy
  import remains until `get_digest` exists).
- Known, pre-existing and dev-only: `ask()` calls `send()` inside a React state updater, so
  React Strict Mode sends the first question twice in development. Production runs it once.

---

## 2026-10-01 — Talk to Data: metrics registry, exact bundle allocation and checks — `feat(chat)`

The semantic layer behind Ask Coop: every figure comes from one registry definition computed
by code, never by the model. Nothing user-visible changes yet (`/api/chat` is not rewired;
`describe_data`, the tool schemas and the model loop are the next features).

- **Nine metrics** with declared measures and one-line methods: `offline_revenue`,
  `offline_orders`, `offline_aov`, `top_products`, `payment_mix`, `event_rollup`, `pet_mix`,
  `bundle_sales`, `bundle_picks`. A pure `runMetric(request, data, now)` rejects anything off
  the closed shape (free-form keys, undeclared measures, bad dates) with the allowed values.
- **Decision:** a bundle's pick lines carry ₱0, but peso values per SKU are derivable. Each
  bundle's paid price is split across its picks by list-price weight **on the sale date**
  (`src/pos-price-history.ts`, `src/pos-bundle-compute.ts`), in whole centavos with the
  largest-remainder rule, so SKU totals add back to the paid total exactly (₱0 tolerance).
- Checks and insights are code (`src/chat/checks.ts`, `insights.ts`): reconciles, round
  row count, ₱0 lines, price changes, small sample, untagged share, partial coverage, sudden
  change, mock source. A failed check marks the result unreliable.
- Checked against the real PROD data (read-only, nothing committed): bundle revenue ₱147,300
  (equals the existing `bundleSalesSummary`), named ₱106,950, dog 66.4% of tagged, Buy Any 4
  92.8% of named, 582 picks allocating exactly ₱106,950 against ₱139,360 list value.
- Found in that run: the SKU breakdown covers only ₱106,950 of the ₱147,300, because 68 older
  bundle orders have no pick detail. The result now says so. Also fixed before shipping:
  SKU rows were grouped by name, which would merge two products that share a name.
- Dates are Philippine time, weeks run Monday to Sunday; a range outside the data is valid
  and reports coverage partial or none (a wrong-year range returns "no data in that range").
- SQL: three more dashboard-owned views for the role (`coop_chat_prices`,
  `_price_changes`, `_events`; no cash or staff columns). Still not applied to any hosted
  project. Local proof: 69 checks pass, and all nine metrics return identical results in
  `ro_role` and `guarded_service` mode.

---

## 2026-10-01 — Talk to Data: database read-only role for Ask Coop — `feat(chat)`

Layer 5 of the read-only enforcement: even if every code layer failed, the database
refuses a write. **Nothing is applied to any hosted project yet**: the SQL is applied by
hand (staging first, PROD by the co-worker) and gates the PROD release.

- `supabase/coop_chat_readonly.sql` creates role `coop_chat_ro` (no login) and four
  dashboard-owned definer views (`coop_chat_orders`, `_order_items`, `_products`,
  `_bundles`) with no customer columns, SELECT only. It does not touch any `pos_*` DDL.
- **Decision:** the earlier plan to revoke EXECUTE-from-PUBLIC on every `public` function
  is NOT applied blindly: zoomy-pos owns those functions and may rely on that grant.
  Instead a `db_pre_request` hook makes every request as `coop_chat_ro` run in a read-only
  transaction (a callable write function then fails), and a read-only audit query lists
  what the role can execute. The revoke/grant sweep is a separate optional file that needs
  zoomy-pos sign-off.
- Known limit: the hook stops writes, not reads through a callable read function. Layer 4
  (the HTTP guard) blocks `/rpc` in the app; the sweep closes it in the database.
- `src/chat/read/mint-jwt.ts` mints a 5-minute HS256 token (`node:crypto`, no new
  dependency) from `CHAT_RO_JWT_SECRET`; `ro_role` mode fails closed (503) without it and
  never reads the service-role key. Optional `CHAT_RO_APIKEY` is sent as the `apikey`
  header (untested against the hosted gateway).
- Proved on a throwaway local Supabase in Docker (`scripts/coop-chat-ro-proof.mjs`, 53
  checks, idempotent, refuses non-local URLs), including: a SECURITY DEFINER write
  function was callable by the role until the hook, and fails with "read-only
  transaction" after it; service_role, anon and authenticated are unaffected.
  `test/chat-ro-local.integration.test.ts` (skipped unless pointed at a local stack)
  shows `ro_role` answers equal `guarded_service` answers and no customer value returns.
- Architecture scanner: the `.update(` ban gets one pinned exception for `createHmac().update()`
  in `mint-jwt.ts` only; the same call anywhere else still fails the build.

---

## 2026-10-01 — Talk to Data: read-only foundation for Ask Coop — `feat(chat)`

Ask Coop is being upgraded to answer from live POS data (design:
`../knowledge/architecture/2026-10-01-talk-to-data-design.md`). Before any data tool
exists, this lands the layers that make sure it can only **read**. Nothing changes for
users yet: `/api/chat` is not rewired, and the existing digest chat behaves as before.

- **Decision:** "no write tool exists" is one layer of nine, not the guarantee. The model
  reads text other people wrote (product names, notes), so each layer fails closed with
  its own test. This is a release gate for every Talk to Data deploy.
- `src/chat/tools.ts` frozen tool allowlist, `request-shape.ts` (no web, code or MCP
  tools, no forced tool choice), `audit.ts` (`chat_tool` / `chat_guard_trip` log lines).
- `src/chat/read/`: a typed read client (`select` only), an HTTP guard (GET/HEAD only,
  allowlisted relations, no `select=*`, no customer columns) and a fail-closed read mode
  (production returns 503 unless `CHAT_READ_MODE=ro_role`).
- `src/pos-orders-read.ts`: `readPosOrders(client)` extracted from `src/pos-sales.ts` so
  chat and the pages share one paged read with an **injected** client. Page behaviour is
  unchanged (fixture regression test, 1,352 items across two pages).
- `test/chat-architecture.test.ts` fails the build if chat code imports a write path or
  a full-power client. One documented legacy exception: the route's `getDigests` import,
  removed when the route is rewritten.
- Found while testing: the guard judged the raw path but took the host from the parsed
  URL, so `https://host\@evil/...` slipped past. Fixed by requiring both to agree; tests
  cover it.
- Spike findings behind this: `scripts/spikes/` (strict tools + thinking on Sonnet 5.5,
  and a SELECT-only database role through PostgREST). Layer 5, the database role, is the
  next feature and gates production.

---

## 2026-10-01 — Transactions: Event filter + per-sale event badge/reassign; events-page reassign removed — `feat(events)`

Follow-up to the multi-event feature. Reassigning a sale's event now lives only on
the Transactions tab (not the events page), and transactions can be filtered and
distinguished by event.

- **Event filter** (`transaction-filters.tsx`, `pos-sales-compute.ts`,
  `offline-orders`, orders `page.tsx`): a new `event` URL param (an event_id,
  'untagged', or 'all') applied server-side in `getPosOrdersPage`. The control
  shows only when the current scope has 2+ events, today's live events by default
  or the selected date range's events (`eventFilterScope`); default All.
- **Per-tile event badge** (`order-event-badge.tsx`): each transaction shows which
  event it's in; on a day with 2+ overlapping events the badge doubles as the
  reassign control (move to any overlapping event or Untagged, via
  `reassignOrderEventAction`). `eventsCoveringOrder` enforces the "proper
  conditions" (only interactive when the day is ambiguous).
- **Removed** the per-event "Reassign sales" block and the Untagged bucket from the
  events page (`offline-events.tsx`); correcting a sale's event is Transactions-only now.
- **Note:** a sale's event can now be changed from two surfaces (this badge, and the
  POS edit-sale sheet). It is last-write-wins with no version check, so a POS save
  that lands after a dashboard reassign can revert it, the same pattern as
  `pet_type` / `remarks` edits.

Staging-only. Tests: event filter / scope / covering-order units; full suite green
(362); `tsc` clean.

## 2026-10-01 — Inventory: filters inline, Filters button removed — `refactor(inventory)`

The Filters button and its modal hid Status and Location behind a click. Type
(Freeze-Dried only), Status and Location are now pill rows directly under Line, above
search, so every filter is visible and one tap. Dropped the modal, the "Applied"
chip row and the count badge, since the pills already show what is selected.
Added a "Show out of stock" switch beside search (default on, so nothing changes
until it is turned off). Off hides every product with status Out; turning it off
clears a selected Status: Out pill, and picking that pill turns the switch back on,
so the two can never contradict each other.

## 2026-10-01 — Inventory: Edit stock can set Office as well as Event — `feat(inventory)`

`set_product_stock` was hard-wired to the Event (sellable) pool, so Edit stock could
never correct Office back-stock. The dialog now has an Event / Office toggle (Event
by default), shows each location's count, and `setStockAction` takes a location.
It only sends `p_location` for Office, so the Event path still works against the
old 3-argument function. Office edits need `zoomy-pos/supabase/phase4_set_stock_location_2026-10-01.sql`,
which is written but **not applied** (it drops the 3-argument function, because a
defaulted 4th parameter would make 3-argument calls ambiguous).

## 2026-10-01 — Multi-event: same-day events, ambiguity-safe attribution, reassign control — `feat(events)`

Companion to the POS multi-event feature (`../zoomy-pos/CHANGELOG.md`). Coop can
now schedule overlapping / same-day events, and a sale tagged to the wrong event
can be moved from the dashboard.

- **DB (Staging RPCs)**: `upsert_pos_event` no longer raises on overlapping dates
  (the no-overlap guard is removed); `attribute_untagged_orders_to_event` only
  back-tags a sale on a day covered by exactly one event (ambiguous days are left
  untagged); new `set_pos_order_event(p_order_id, p_event_id)` powers reassign and
  is granted to `service_role` only (off the POS anon key).
- **Attribution** (`pos-sales-compute.ts`): `effectiveEventId` only date-attributes
  an untagged sale on an unambiguous (single-event) day; two or more covering
  events leave it untagged rather than guessing the later-starting one. Added
  `currentEventIds` (pin every live event) and `untaggedOnEventDays` (the Untagged
  bucket source).
- **Events page** (`offline-events`): pins all live events, not just one; a new
  "Untagged sales on event days" bucket and a per-event "Reassign sales" control
  (`event-reassign.tsx`) move an order to another event or untag it, through
  `reassignOrderEventAction`.
- **Form** (`event-form`): the overlap error is now a neutral "runs alongside"
  note and no longer blocks Save.

Staging-only. Tests: new multi-event attribution / pinning / untagged-bucket
units; full suite green (346); `tsc` clean.

## 2026-10-01 — Pagination audit: forecast + Lazada reads no longer truncate at 1000 — `fix(data)`

Workspace-wide audit of every Supabase read across the three repos for the
PostgREST `db-max-rows` (1000) silent-truncation class (the Units=0 bug,
2026-09-27). Ground-truthed against live prod row counts: `pos_stock_movements`
is at 1,596 (1,175 in the 60-day sale window) and `pos_order_items` at 1,352,
so the forecast reads were **already** silently truncating and under-counting
demand. Fixed the high-risk sites by reusing the existing `fetchAllRows`
paginator (`src/pos-fetch-paginate.ts`):

- **`src/pos-forecast-data.ts`** (`saleMovementsCached`) — the sale-ledger read
  that drives every forecast band now pages by `id` instead of a bare
  `.select()`. This was live-broken at 1,175 rows in the window.
- **`src/lazada-data.ts`** (`lazadaItemsCached`) — replaced a deceptive
  `.limit(50000)` that did **not** bound the read (PostgREST returns
  `min(limit, db-max-rows)` = 1000) with real pagination by `order_item_id`,
  keeping `ordered_at`-desc display order and the missing-table fail-soft.
- Sibling fix in the Coop backend (`zoomy-observability/src/observability/stock-check.js`)
  and the POS `stock-digest` edge function: the same sale-ledger read there now
  paginates too, so the low-stock email and morning digest stop forecasting on
  a truncated set.

**Hardening (same pass):** paginated every remaining unbounded list read in
`src/` so none can silently truncate as the data grows — `pos-data.ts`
(products/inventory/bundles/bundle_items), `pos-sales.ts` (name lookups +
`posEventsCached`), `pos-prize-data.ts` (`getOrdersWithPrizes`),
`pos-free-taste-data.ts`, `pos-location-data.ts`, `pos-product-detail.ts`
(per-SKU movements), all three `reprice-data.ts` reads, `data.ts` (digests),
`spin-leads.ts`, and `pos-stock-intake.ts` (name lookup) — each wrapped in
`fetchAllRows` with `.range()` + a stable unique `.order()` by the table PK.

**Regression guard:** added `scripts/check-pagination.mjs` (+ `check:pagination`
npm script and a `src/check-pagination.test.ts` so `vitest run` enforces it). It
fails CI on (A) any literal row limit > 1000 (which does NOT bypass the cap) and
(B) any `.from().select()` with no bound marker (`.range`/`.limit`/`.maybeSingle`/
`.single`/`count`/`head`). Genuinely-bounded reads carry a `// pagination-ok:`
note. Backend (`stock-check.js`) and the POS app got the same treatment + their
own guards. Durable long-term remedy for the ledger reads is still server-side
aggregation (an RPC/view returning per-product sums). Staging only; not promoted
to prod.

## 2026-09-30 — Inventory: right-click a row for the actions menu — `feat(inventory)`

The row actions (Move stock, Edit stock, Rename, Change price, List/Unlist…) sat
behind the ⋯ button in the last column, so editing stock meant scrolling the wide
table sideways first. Right-clicking anywhere on a desktop row now opens the same
`RowMenu` at the cursor (same items, same flip-above/clamp logic; the ⋯ still
works). Decision: reuse the one menu with a point anchor instead of adding a
second menu component, and leave the native browser menu alone on the mobile
cards (no ⋯ scroll problem there).

## 2026-09-30 — Offline Sales: "View all" product & bundle rankings — `feat(offline-sales)`

The overview's **Top products** and **Top bundles** cards stay capped at 5 but
now each carry a **View all** footer link to a new **Product rankings** page
(`/offline-sales/rankings`) — one page, two tabs (Products · Bundles), so both
links deep-link their tab via `?tab=`.

- **Decision — full-page rankings over a taller card.** More room than the card,
  so the list becomes a **sortable-column table** (Products: Product · Units ·
  Bundled · Revenue; Bundles: Bundle · Orders · Revenue). Any column header sorts
  (`aria-sort`, arrow); the **Revenue/Units** + **Top/Bottom** segmented toggles
  from the card carry over and share one sort state with the headers.
- **Controls:** name **search** (case-insensitive, per tab) and a **10 / 25 / 50
  per-page** selector (default 10) on top of numbered pagination.
- **Independent per-tab state** — each tab keeps its own sort, search, and page
  across tab switches (state lifted in `rankings-view.tsx`); only `?tab=` is in
  the URL, for the two deep-links.
- **Product rows link to `/inventory/[sku]`** (keyed by `product_id`); a delisted
  SKU still in historical orders renders as plain text (gated on catalog
  membership) so it never 404s. Bundles have no detail page → static rows.
- Additive and read-only: new `app/offline-sales/rankings/page.tsx` re-derives the
  **full** lists via `topProducts(orders, Infinity)` / `topBundles(orders,
  Infinity)`; the overview cards and `pos_*` schema are untouched. Pure helpers in
  `src/pos-rankings.ts` (`filterByName`, `sortRows`) with unit tests; `leafActive`
  already highlights *Offline Sales* for the new subpath (no nav change needed).

## 2026-09-28 — Event leads: what they bought + follow-up messages — `feat(leads)`

The spin-the-wheel and the POS share no id, so `src/lead-order-match.ts` links
each lead to the order they paid for **by time**. It considers orders within
±5 min on the same day, one order per lead, and settles near-ties with two
checks: the lead's pet species vs the order's dog/cat tag, and prize orders
going to the lead who won that prize. A match is *confident* only when no rival
order came within 2 cost-minutes.

Checked offline on a read-only snapshot of Sep 18–27 (257 leads, 353 orders)
against orders where the cashier typed the pet's name or a prize note: 18 of 19
confident matches were right, while unsure ones were about a coin flip. Result:
166 confident, 60 unsure, 31 with no order nearby. Of the 141 Instagram leads,
89 are confident.

- `/customers/leads` → **Contacts**: a **Bought** column listing every item
  (order time, total and gap on hover), with an *unsure* badge where it's a
  near-tie. An ⓘ beside the header explains the listed, *unsure* and blank
  entries and how a lead is matched.
- `/customers/leads` → **Follow-ups**: for a chosen day (default today, Manila),
  lists who is due the day-1 thank-you and the day-5 website-promo message.
  Messages are filled in from the pet's name and what was bought, with a Copy
  button. Confident matches only. It's a copy-and-paste list; nothing is sent.
- Computed on the fly from `pos_orders` + `spin_wheel_leads`; no new table,
  nothing written. A POS read failure leaves the contact list working.
- `scripts/export-lead-match-data.mjs`: a read-only snapshot for re-checking the
  matcher offline.

## 2026-09-28 — Spin-the-wheel v2: Instagram handles + pets — `feat(leads)`

The Sep 26–27 Modern Market booth changed what the wheel collects: **Contact** is
now an email *or* an Instagram handle, and a **Pet** column was added. Coop now
reads both layouts.

- `supabase/spin_wheel_leads_instagram.sql` (additive only) adds the `instagram`
  and `pet` columns and makes `email` nullable, with a check that every lead has
  an email or a handle. It also adds a unique key on `(instagram, collected_at)`.
  **Run on prod 2026-09-28.**
- `scripts/import-spin-leads.mjs` finds columns by header name instead of
  position, and now only inserts new rows (`ignoreDuplicates`), so re-importing
  a newer export never rewrites older rows. Prod import of the 263-row export:
  150 new (9 email, 141 handle), the 113 Sep 18–20 rows untouched.
- `/customers/leads` and the event card: an Email → Contact column (email or
  `@handle`), a Pet column when there is pet data, and "Copy N emails" copies
  only real emails. In All contacts, a handle-only lead is headed by its handle.

## 2026-09-28 — Shopee and Lazada follow custom dates — `feat(overview)`

**What.** A custom date range now recomputes Shopee and Lazada revenue, orders, AOV and
units from the digest's per-PH-day series (`digest.daily`, stamped by the batch from
Shopee's daily sales table and Lazada's order timestamps; `dailyRangeMetrics` in
`src/custom-range.ts`). A full-period range equals the period view (Sep 21–27: ₱91,156).
Ad spend / ROAS have no daily source, so under custom dates the chart says so instead
of drawing ₱0 bars. Rows archived before the series existed stay "full period only".
Marketplace top products stay full-period (labelled).

---

## 2026-09-28 — Periods show whenever there's sales data; Weekly / Monthly period groups — `fix(periods)`

**What.** A period is only "no data" when it has no sales from any channel (`hasNoSalesData`
in `src/week.ts`). The batch's `degraded` flag means "no PawPal chats scanned", and it was
blanking whole weeks (Sep 21–27) that had full Shopee/Lazada/website data. The home
verdict skips the chat-driven "no data — check the job" headline. The period switcher
groups rows under **Weekly** (≤ 8 days) and **Monthly**, the sub-line shows the length in
days, and the amber dot now means "no sales data". `fmtRange` reads timestamps as PHT
days with an exclusive PHT-midnight end, so Sep 20 16:00Z – Sep 27 16:00Z shows as
**Sep 21 – 27** (older UTC-midnight rows keep their labels). Tests: `test/week.test.ts`.

**Offline follows the period.** Compare Channels' Offline was every POS order to date
(₱214k for Sep 21–27); it is now filtered to the period's window, same as with a custom
range (Sep 21–27 → ₱81,370, the Sep 24–27 event days).

---

## 2026-09-28 — Custom dates within a reporting period on the Sales overview — `feat(overview)`

**What.** A **Custom dates** button beside the reporting-period switcher (Sales overview,
`/?channel=…`, only) narrows the view to PH days inside the selected period, via
`?from=YYYY-MM-DD&to=YYYY-MM-DD`. Days outside the period are disabled in the calendar
(`Calendar` gained optional `min`/`max`; default behaviour unchanged). Switching period
drops the range; the × clears it.

**Decision — only per-order channels follow the range.** The digest archive stores one
row of *whole-period totals*, so a sub-range can only be recomputed where we hold orders:
**Website** from live CRM orders (`getCrmOrders`, now carrying `lineItems`) and **Offline**
from POS orders. **Lazada and Shopee** exist here only as digest totals, so under custom
dates they are left out of the totals and chart (with a note) rather than mixing a
full-period figure into a range total. KPI deltas are hidden (no like-for-like prior for an
arbitrary range); recommended actions are labelled "based on the full period" (they are
written once per digest — recomputing means a new AI run).

**Reconciles with the digest.** `src/custom-range.ts` ports the batch's website formulas
(revenue = Σ `totalPrice`, AOV = revenue ÷ orders, units + top products from line items) and
clamps the range to the period, so selecting the whole period reproduces the digest window.
Checked against live data: full-period recompute matched `digest.comparison.website`
(revenue, orders, units) exactly on all 6 archived periods.

**Next.** Lazada needs the batch to persist per-day order rows; Shopee's Business Insights
exports are whole-window only (only `Order.all`, monthly, has per-order dates).

---

## 2026-09-27 — Fix Units = 0 / phantom "Bundle deals": paginate POS aggregation reads — `fix(offline-sales)`

**Bug.** The event detail (and any line-item aggregate) showed **Units = 0** and booked all
revenue as **"Bundle deals · priced as a set" (Itemized ₱0)** for the newest event, even though
the sales were correctly itemized in the DB. Not a data bug — a **fetch-truncation** bug.
`getPosOrders` (`src/pos-sales.ts`) pulled whole tables in single unbounded `.select()`s to
aggregate in JS; PostgREST silently caps each response at `db.max_rows` (**1000**). With
`pos_order_items` at 1264 rows, the last 264 (the newest sales — the live event's later days)
were dropped, so those orders got `items: []` → `Units = Σ qty = 0`, and `total − Σ line_total`
made every order register as a bundle.

**Fix (Option B).** Added `fetchAllRows(label, makePage)` — pages every bulk read in 1000-row
chunks (`.range(from, to)`), ordered by a unique key (`pos_orders.id`, `pos_order_items.id`,
`product_id`, `bundle_id`) so pages don't overlap/skip, until a short page ends it. Applied to
all four reads in `posOrdersCached` (orders were also nearing the cap at 493 rows). Header
metrics (revenue/orders/pet mix/payment split) were always correct and are unchanged.
Typecheck clean, 292 tests pass.

**TODO (Option A, deferred).** Paging only postpones the ceiling and still transfers all history
per render. Durable fix: move KPI / top-seller / bundle math into Postgres (RPC or SQL view
returning small aggregates) so row caps never apply. Tracked in-code at the `posOrdersCached`
comment (`src/pos-sales.ts`); add a regression test seeding >1000 item rows when picked up.

## 2026-09-27 — v1.4.0: ship to prod (locations, free taste, free item) — `chore(release)`

**Version 1.3.7 → 1.4.0.** Promotes the inventory location UI (Office/Event columns +
Location filter + totals, Move stock, receive-into-Office), Event-based forecast +
low-stock alerts, free taste (log + Sampling panel with undo), and the spin-a-wheel
free item (Prizes panel + Edit-order backfill + "Free item" badge on order tiles). Reads
the prod `pos_*` schema (migrated + verified: existing stock backfilled to Event). No
Coop table altered. Deploy note: prod Vercel is the co-worker's project (redeploy `main`;
confirm `SUPABASE_URL_ARCHIVE` points at prod).

## 2026-09-27 — "Free item won" badge on order tiles — `feat(offline-sales)`

The offline-sales order tiles (`/offline-sales/orders`) now show a "Free item" badge
(Gift icon, amber pill) when the order has a non-voided won free item, so an analyst
can spot prize orders at a glance. New server-only `getOrdersWithPrizes()` (distinct
client_uuids from non-voided `pos_order_prizes`), threaded to the order list. Read-only,
fail-soft. Typecheck clean, 292 tests pass.

## 2026-09-27 — Backfill won free items from the Edit-order modal — `feat(offline-sales)`

The Edit-order modal (offline-sales) now has a "Free items won" section for
backfilling spin-a-wheel prizes onto a past sale: it lists the order's existing
prizes with a remove (x, via void_order_prize) and an add control (add_order_prize).
The prize picker only offers products with Event on-hand and caps the quantity at
what's available, so a backfill deducts Event without going negative and you can't
pick an out-of-stock product. New `getOrderPrizeContext` read + action; reuses the
existing add/void prize actions. Independent of the edit Save. Typecheck clean; 292
tests pass.

## 2026-09-26 — Inventory filters: Line on top, search + Filters modal, applied chips — `feat(inventory)`

Reworked the filter bar so it stops cramming. Line (the primary filter) stays as
quick-tap pills on top. Below it, a full-width search input sits next to a **Filters**
button (with an active-count badge) that opens a modal holding the secondary filters
(Type when Freeze-Dried, Status, Location; live-apply, Reset/Done). Applied secondary
filters render as removable chips on their own line under the search, plus a Clear all,
so it's always clear what's active. Typecheck clean; 292 tests pass.

## 2026-09-26 — Sampling card back to per-product pills (with X undo) — `feat(inventory)`

Reverted the flat individual list (too long/repetitive) back to the compact
per-product pills. Each pill now carries a small X that undoes the product's most
recent free taste behind the same confirmation modal (restores the Event stock).
The data layer tracks each product's newest sample (`lastClientUuid`/`lastQty`) so
the pill can undo it directly. Typecheck clean; 292 tests pass.

## 2026-09-26 — Inventory UX polish: searchable pickers, Move Stock row action, column reorder — `feat(inventory)`

Usability follow-ups on the inventory + giveaway surfaces.

- **Searchable dropdowns.** New reusable `SearchableSelect` combobox (type to
  filter) replaces the long native `<select>` product/order pickers in Move stock,
  Log free taste, and the Prizes backfill (order + product).
- **Per-row "Move Stock".** The row menu's "Add to Office" is now **Move Stock**,
  opening the transfer modal preselected to that product (Office to Event, editable).
  Header "Add stock" is still how stock is received; "Edit stock" and "Undo last
  add" stay.
- **Column order.** Inventory table is now Product, Status, Price, **Office, Event**,
  Trend, This mo, Last mo, 3mo, Lasts, Suggested (Office/Event moved up next to Price).
- **Row menu icons.** Each action gained a leading icon (View detail, Move Stock,
  Edit stock, Undo last add, Rename, Change price, Unlist) so the longer menu scans
  faster.
- **Sampling undo.** Replaced the aggregate chips + wordy toggle with a recent list
  of individual free tastes, each with an X that opens a confirmation modal before
  reverting (restores the Event stock). Typecheck clean; 292 tests pass.

## 2026-09-26 — Per-location inventory view, Event-based forecast, free-taste undo — `feat(inventory)`

Follow-ups from POS feedback. Reads Staging views/RPCs; no prod change.

- **Office vs Event per product.** The inventory table now shows an **Event**
  (sellable) column and an **Office** (back-stock) column, plus a **Location**
  filter (All / In Event / In Office). The main Stock, status, and forecast are
  based on Event on-hand, so Office back-stock never masks a low sellable count.
  The per-row "Add stock" is now explicitly "Add to Office" (copy + optimistic
  update target the Office field); "Edit stock" (set exact) still targets Event.
- **Forecast and low-stock alerts use Event on-hand** (`pos-forecast-data.ts`,
  `pos-inventory-data.ts` read `getLocationStock`; the `stock-alert` edge function
  reads `pos_inventory_event`). Falls back to the global sum when the per-location
  read is empty, so nothing regresses.
- **Revert a free taste.** The Sampling card gains a recent list with an Undo per
  row (`void_free_taste` restores the Event stock) for misclicks.
- Free tastes and prizes remain excluded from sales, units, revenue, and forecast
  velocity (verified). Typecheck clean; 292 dashboard tests pass.

## 2026-09-26 — Free taste: log action + sampling summary — `feat(inventory)`

- **Log a free taste** (`free-taste-button.tsx`): pick a product, packs opened, an
  optional note; `recordFreeTasteAction` → `record_free_taste` RPC deducts the
  Event pool and logs it as sampling (separate from sales). Shows Event on-hand and
  warns when opening against low stock. This is the online / backfill path; the POS
  logs most free tastes live.
- **Sampling summary** on the Inventory (All products) tab: total units and count
  over the last 30 days, an "opened vs low stock" flag, and the top sampled
  products. New `src/pos-free-taste-actions.ts` + `src/pos-free-taste-data.ts`
  (reads `pos_free_tastes`). Mirrors the incumbent modal system; typecheck clean.

## 2026-09-26 — Inventory locations: Move stock + receive into Office — `feat(inventory)`

Surfaces the new Office/Event location split on the Inventory page (Stratpoint /
offline scope). Reads the new Staging views; no prod change. BoxMe online scope is
untouched (still the existing stub).

- **Move stock modal** (`transfer-stock-button.tsx`) transfers a product between
  Office and Event via the `transfer_stock` RPC. Shows on-hand at both locations,
  previews the resulting counts, caps the quantity at the source on-hand (the RPC
  enforces it too), and defaults to the Office to Event direction with a swap.
- **Add stock now picks a destination** (`add-stock-button.tsx`): Office
  back-stock by default, or Event (immediately sellable). Wired through
  `addStockAction(lines, location)`.
- **Toolbar shows Office / Event totals** at a glance.
- New `src/pos-transfer-actions.ts` (transfer server action) and
  `src/pos-location-data.ts` (reads `pos_inventory_by_location`). All new UI
  mirrors the incumbent stock-intake modal system (portal, steppers, footer) per
  the design skills. Typecheck clean.

## 2026-09-26 — v1.3.7: PWA home-screen icon + mobile polish — `fix(pwa,mobile)`

**Version bumped to 1.3.7** (patch; was 1.3.6). Fixes from on-device (iPhone 15)
review of the installed PWA and mobile web.

- **Home-screen icon was a plain white "C" instead of the Coop mark.** `apple-icon`
  and the `/pwa-icon/[size]` route both rendered the brand tile by embedding an SVG
  as an `<img>` data-URI inside `next/og` `ImageResponse` — satori renders those
  unreliably, so the route silently failed and iOS fell back to a generated
  white-tile-with-first-letter icon. Both now draw the tile with **native satori
  elements** (a `#3F6E56` green `<div>` + the cream `#F7F5EF` "c" arc as an inline
  `<svg>`), matching the web favicon (`app/icon.svg`). Verified: `/apple-icon`,
  `/pwa-icon/192`, and `/pwa-icon/512?maskable=1` all return valid PNGs. (iOS caches
  the old icon — users must remove and re-add to Home Screen to see the new one.)
- **Bottom tab bar icons enlarged** on mobile (22px → 26px, labels 10px → 11px) —
  they read as too small on iPhone 15.
- **Offline Sales "Top products" toggles no longer clip off-screen.** The `Panel`
  header now wraps (`flex-wrap`), so the Revenue/Units + Top/Bottom segmented
  controls drop below the title on narrow screens instead of overflowing.
- **Channel-compare metric selector** (6 nowrap metrics) now scrolls horizontally
  on mobile inside an `overflow-x-auto` wrapper with a `min-w` grid, keeping the
  sliding indicator aligned instead of clipping labels / pushing page width.
- **Lazada mobile product card** metric grid goes `grid-cols-2` on phones
  (`min-[420px]:grid-cols-4`) so the four stats aren't cramped.
- **Event-analytics top-sellers toggle row** made `flex-wrap` (defensive).

## 2026-09-26 — v1.3.6: Events search + filters + pagination, clearer status — `feat(events)`

**Version bumped to 1.3.6** (patch; was 1.3.5). The Events page grew long as offline
events accumulated, so it now has a proper browse toolbar and clearer status:

- **Search** across event name, venue, city, and organizer (case-insensitive).
- **When filter** (All / Upcoming / Happening / Done) and **Sort** (Recent / Oldest /
  Top ₱), as segmented pills matching the house style.
- **Pagination** at 6 events per page (client-side — each card computes its own
  analytics, so a server slice would starve them). The live event stays pinned to
  the top of page 1; the result count and an empty "no matches" state round it out.
- **Status badge is now time-derived, not the raw `status` field.** A past bazaar
  read a misleading "Active"; it now reads **"Done" in grey**. States are Happening
  now (green), Upcoming (outlined), and Done (grey).
- New pure helpers `eventTimeState` / `eventMatchesQuery` / `filterAndSortEvents`
  (unit-tested) drive both the filter and the badge.

## 2026-09-26 — v1.3.5: full-width compare-days lines — `feat(offline-sales)`

**Version bumped to 1.3.5** (patch; was 1.3.4). In the "Compare days" chart, a day
whose sales started later or ended earlier drew a shorter line, so days didn't span
the same x-axis. Now every completed day runs edge to edge: flat ₱0 before its first
sale and held flat at the day total after its last. The latest (possibly still
selling) day is deliberately left to end at its real last sale, so it's never
flat-lined into the future. Two regression tests added. `eventDayPacingSeries` only.

## 2026-09-25 — v1.3.4: sticky top bar on scroll — `fix(nav)`

**Version bumped to 1.3.4** (patch; was 1.3.3). The top bar was `relative`, so it
scrolled away while the drawer rail (which is `sticky top-14`) stayed pinned,
leaving the rail floating under an empty gap. Made the header `sticky top-0 z-30`
so it stays pinned flush above the rail on scroll. CSS-only.

## 2026-09-25 — v1.3.3: compare-chart hour fix + Transactions nav tab — `chore(release)`

**Version bumped to 1.3.3** (patch; was 1.3.2). Two changes, promoted
`develop → staging → main`:

- **Fix: compare-days chart was off by one hour.** `eventDayPacingSeries` plotted
  each hour bucket at the hour's *start* while holding the cumulative through the
  hour's *end*, so a 9:37 sale read as "₱1,200 at 9 AM". Points now sit on the
  clock-hour mark they actually represent (cumulative *by* that mark, inclusive), so
  the 9:37 sale correctly reads "₱0 by 9 AM, ₱1,200 by 10 AM"; a day starts from a
  ₱0 baseline and off-hour last sales are rounded up so the day total is never
  dropped. Added a regression test for the off-hour case (the gap that hid this).
- **Feat: Transactions tab in the drawer nav.** New "Transactions" entry under
  Overview (between Offline Sales and Events, `ReceiptText` icon) linking to the
  ALL TRANSACTIONS list at `/offline-sales/orders`. Added to the mobile "More" sheet
  too, and the active-state carve-out so Offline Sales / Transactions / Events don't
  all highlight at once.

## 2026-09-25 — v1.3.2: drop redundant "so far" in compare tooltip — `chore(release)`

**Version bumped to 1.3.2** (patch; was 1.3.1). Follow-up to 1.3.1: the per-day
"Compare days" tooltip dropped the trailing "so far" on each row — the "By 9 AM"
header and the running-total caption already convey it. Wording-only.

## 2026-09-25 — v1.3.1: sales-analytics refinements to prod — `chore(release)`

**Version bumped to 1.3.1** (patch; was 1.3.0). Ships the analytics refinements
below (low-end sort, event Top-seller toggles, clearer compare chart). UI-only, no
schema/data change; promoted `develop → staging → main`. POS stays at 1.2.4.

## 2026-09-25 — Sales analytics: low-end sort, event toggles, clearer compare chart — `feat(offline-sales)`

Three refinements to the offline-sales analytics, driven by owner feedback:

- **Revenue/Units + Top/Bottom on the Events "Top sellers".** The per-event
  analytics (`event-analytics.tsx`) gains the same Revenue/Units metric toggle the
  main "Top products" card already had, plus a new **Top/Bottom** toggle to surface
  the lowest sellers ("kulelat"). The list ranks the full product set and slices the
  top or bottom 5; the header retitles to "Lowest sellers" in Bottom mode.
- **Low-end sort on the main Top products too.** Same Top/Bottom control added to
  the Offline Sales overview card for consistency. The page now passes the full
  ranked product lists (was top-5 only) so the client can show either end. The
  bundle reconciliation footer ("matching Revenue above") shows only in the Top view,
  since it's a whole-of-total note.
- **Clearer "Compare days" chart.** The per-day lines are cumulative running totals,
  but the Y-axis said the ambiguous "Revenue that day". Renamed to **"Cumulative
  revenue"** (matching the Combined chart), the tooltip now reads **"By 9 AM"** with
  **"₱1,200 so far"** per day, and a one-line caption explains the lines are running
  totals from the day's open. No data/logic change, wording only.
- **New shared `SegmentedControl`** (`segmented-control.tsx`) dedupes the pill toggle
  markup now used across both cards.

## 2026-09-24 — v1.3.0: staging bundle to prod (Next 16 · PWA · mobile · perf) — `chore(release)`

**Version bumped to 1.3.0** (was 1.2.6). First *minor* since 1.2.0 — not a
single-feature patch but the whole staging line promoted to prod in one cut-over:
a framework major plus several new capability surfaces. Dashboard-only; **POS
unchanged at 1.2.3**.

**Why a clean minor, and why now.** Prod (`main`) had drifted: our co-worker
merged his Lazada + Customers hub + website-CRM work *straight onto the old
Next-14 `main`* (PRs #65–68) without a version bump, while our entire staging
line moved to Next 16. Rather than backfill a throwaway version for that
out-of-band drop, this release supersedes it — `main` fast-forwards to `staging`,
which already carries his features **re-integrated onto Next 16** (`99fe5c8`), so
the two lines reconcile in one move. `origin/main` is an ancestor of
`origin/staging`, so the promotion is a clean fast-forward — no conflicts.

Rolls up everything since 1.2.6:

- **Next.js 14 → 16 major upgrade** — clears the outstanding critical/high
  advisories; paired with an `npm audit` pass (js-yaml, qs). Validated on staging
  (typecheck clean, build 19/19 pages).
- **PWA** — installable manifest + `next/og` icons, Serwist service worker
  (static-shell precache only).
- **Mobile-responsive overhaul** — responsive app shell (bottom tab bar + "More"
  sheet below `md`), tables→cards for Inventory and CRM, per-page padding/chart-height
  passes (offline-sales, inventory/home, repricer, Business Health phase 1 + 2),
  Ask-coop FAB hidden below `md`, and the mobile treatment of the merged
  Lazada/Customers hub.
- **Performance** — Recharts code-split off four route groups (overview/tabs,
  offline sales, event analytics, Business Health), Newsreader trimmed to weight
  400, digest read cached (`unstable_cache`, revalidate 300), splash once-per-session
  + fast content reveal.
- **Customers hub (reconciled)** — Lazada exports, Spin-the-wheel leads, and the
  website-CRM proxy unified under one Customers tab with real data (no more mock),
  now riding the Next-16 base.

**Prod DB — already in place, nothing applied this release.** The tables the
bundle reads (`lazada_orders` 584 rows, `lazada_uploads` 1, `spin_wheel_leads`
113) were created on prod (`qkxbwzdxhwcbwgriwipi`) during the co-worker's earlier
drop; verified present before cut-over. Website CRM is a live proxy over the CRM
Worker (no table). This promotion is code-only.

**Deploy trigger sits with the co-worker.** The prod Vercel project is his, not
ours — `main` is pushed here, but he owns the deploy and must be looped in given
this is a framework major. Pre-deploy checks on his side: the CRM Worker URL env
var is set (his Lazada/CRM drop already needed it) and `SUPABASE_URL_ARCHIVE`
still points at prod.

---

## 2026-09-21 — Mobile responsive, phase 2 · Business Health — `feat(mobile)`

Closes the health-view items deferred earlier. All `max-md:`-only; desktop
byte-identical.

- **Padding** — the wrapper `px-6` and its coupled `-mx-6` full-bleed sticky header
  now shrink together under `md` (`max-md:px-4` + `max-md:-mx-4 max-md:px-4`), so the
  scroll-condense header stays aligned edge-to-edge.
- **Chart heights** — the two tall charts (QRR-by-month 420px, buyer-mix 320px) now
  size from a CSS container (`h-[420px] max-md:h-[320px]` / `h-[320px] max-md:h-[260px]`
  with `ResponsiveContainer height="100%"`) instead of a fixed prop — the reviewer's
  sanctioned CSS-container approach, no JS width branching. Desktop keeps the exact
  same heights. Other charts (`charts.tsx`, 200–220px) were already width-responsive
  and modest, so left alone.

Verified: `typecheck` clean, build 19/19 pages.

---

## 2026-09-24 — Mobile: optimize the Lazada + Customers features — `feat(mobile)`

Applies the mobile treatment to the coworker's newly-merged features (Lazada exports,
merged Customers/contacts hub, CRM filters). Same additive `max-md:` / `md:hidden`
pattern — desktop byte-identical.

- **Lazada** (`lazada-view.tsx`) — both tables get a `md:hidden` card view (Customers:
  name/phone/city + spend/orders/pay; Orders-by-product: product + orders/buyers/
  items/revenue) beside the `max-md:hidden` desktop table. Page padding + the search
  field tighten under `md` (drop-zone padding preserved).
- **Customers hub** (`contacts-view.tsx`) — the merged contacts table gets a card view
  (headline + reach details + source pills + orders/spend/city/last-seen), padding and
  search responsive.
- **Mobile nav** (`dashboard-shell.tsx`) — dropped the now-redundant `/crm` "Website
  CRM" entry from the More sheet: `/crm` `permanentRedirect`s into the Customers hub,
  which is already a More-sheet item (with the top-bar source switcher for its lists).
- **CRM filters** — the coworker's new status/fulfillment/tier filter bar is already
  `flex flex-wrap`, so it wraps cleanly on mobile; no change needed.

Verified on the merged Next 16 base: typecheck clean, 286 tests, build green (all
`/lazada` + `/customers/*` routes).

---

## 2026-09-24 — Fix: hide Ask-coop FAB on mobile — `fix(mobile)`

The floating "Ask coop" button (`CoopFab`, `fixed bottom-4 left-3`) is designed to
sit in the desktop nav rail's bottom-left corner. On mobile the rail is hidden and
the new bottom tab bar occupies that space, so the FAB landed on top of the "Home"
tab. Added `max-md:hidden` — the header's `AskCoopPill` (top-right) is the mobile
entry point, so the FAB is redundant there. Desktop unchanged.

---

## 2026-09-21 — Perf: code-split Recharts off Business Health — `perf` (closes #64)

The last chart route. `health-view.tsx` had two Recharts charts inline in an
800-line view, with `CHANNEL_ACCENT`/`CHANNELS`/`shortMonth`/`hexToRgb` shared
between the charts and non-chart UI (channel cards, segmented control, cohort
table) — so a clean split needed a neutral shared module first.

- **`health-view-shared.ts`** (Recharts-free) — the four shared constants, so the
  parent imports them without pulling the Recharts chunk.
- **`health-view-chart.tsx`** — `TrendView` (QRR-by-month ComposedChart) moved whole,
  the buyer-mix BarChart extracted from `HeatmapView` as `BuyerMixChart` (takes
  `data`/`rgb`/`accent` — `rgb` also colours the heatmap cells, so it stays computed
  in the parent), plus the chart-only `TrendTooltip`/`TrendLegend`/`niceScale`/
  `MixTooltip`. Both lazy-loaded via `next/dynamic` (`ssr:false`, height-matched
  skeletons matching the earlier `max-md:` chart heights).
- Parent drops its `recharts` import entirely; verified no static `recharts`
  reference remains in the `/health` chunks (`ComposedChart` now only in async chunks).

Verified: typecheck clean, 201 tests, build green, `/health` 307s (protected) and
`/signin` renders.

**Recharts code-split complete — all 10 chart routes done.** Every route that renders
a chart now loads Recharts (~110 kB gz) as an async chunk after first paint; the
chart routes dropped ~110–117 kB of initial JS each (e.g. `/inventory` 302→185,
`/` 252→135, `/offline-sales` 247→136, `/offline-sales/events` 253→138).

---

## 2026-09-21 — Next.js 14 → 16 upgrade (security) — `chore(deps)` (issue #63)

Upgrades Next.js **14.2.35 → 16.3.5**, clearing the critical + high npm-audit
advisories that were pinned to Next 14 and its bundled postcss (RCE via image
optimizer, RSC DoS, middleware/rewrite SSRF & cache poisoning, postcss XSS). Stays
on **React 18.3** — Next 16 supports React 18.2+, so no React 19 migration needed;
`next-auth@5-beta` and `@serwist/next` both already allow Next 16.

Migration performed:
- **Async request APIs** — ran `@next/codemod next-async-request-api`. `params` /
  `searchParams` are now `Promise`s, awaited at the top of the 8 page files + the
  `pwa-icon` route handler. Logic otherwise unchanged.
- **`revalidateTag`** — Next 16 requires a cacheLife profile as the 2nd arg. Migrated
  the ~25 on-demand invalidation calls in the POS Server Actions to
  `revalidateTag(tag, 'max')` (the documented drop-in; preserves the existing
  `unstable_cache` tag behavior with SWR). They still pair with `revalidatePath` for
  the immediately-viewed routes, so read-your-writes is intact. (`unstable_cache`
  remains supported in 16, now deprecated.)
- **Builder** — Next 16 defaults to Turbopack, which Serwist's webpack-based SW
  injection doesn't support yet, so `dev`/`build` scripts pin `--webpack`.
- **tsconfig** — Next 16 auto-set `jsx: react-jsx` and added `.next/dev/types` (our
  `app/sw.ts` exclusion preserved).

Verified: `typecheck` clean, **201 tests pass**, production build green (all routes),
service worker still generated + served, `/signin` renders, protected routes 307 to
sign-in, manifest/icons public.

**Remaining / follow-ups:** audit now shows 2 high, both `browserslist` (build-time,
transitive via `@serwist/next`; exploit needs an untrusted `browserslist-stats.json`
we don't use — negligible; only "fix" is a Serwist downgrade). The `middleware` file
convention is deprecated in 16 in favor of `proxy` (still functional; codemod exists)
— left as a separate follow-up. **Staging only — needs sign-off + a full manual pass
before prod given it's a major framework bump.**

---

## 2026-09-21 — Perf: code-split Recharts off Event analytics — `perf`

`event-analytics.tsx` (route `/offline-sales/events`) imported Recharts directly for
its two charts (the cumulative-revenue AreaChart + the multi-day pacing LineChart).
Moved both — and the chart-only helpers (`pesoTick`, `axisLabelStyle`, `todLabel`,
`dayLineStyle`, `DAY_COLORS`, `chartConfig`) — into a new `event-analytics-chart.tsx`
exposing one `EventRevenueChart` (it internally switches AreaChart ⇄ pacing on
compare mode), lazy-loaded via `next/dynamic`. `dayShort` was duplicated (the parent
still uses it for the day toggle) so the parent never statically imports the Recharts
module.

- **`/offline-sales/events`: 253 kB → 138 kB** First Load JS (−115). Typecheck clean.

Recharts split now covers **9 of 10 chart routes**. Only `/health` remains (issue #64)
— its two charts are inline in an 800-line view and share `CHANNEL_ACCENT`/`CHANNELS`
with non-chart code, so it needs a small neutral shared-constants module first.

---

## 2026-09-21 — Perf: code-split Recharts off Offline Sales — `perf`

Continues the Recharts split. `offline-sales.tsx` imported Recharts directly for its
one chart (`MethodStackChart`). Moved that chart + its tooltip into a new
`offline-sales-chart.tsx` and lazy-load it via `next/dynamic` (`ssr:false`, skeleton).

- **`/offline-sales`: 247 kB → 136 kB** First Load JS (−111). Typecheck clean, build 19/19.

**Remaining (tracked, not rushed):** `/offline-sales/events` (253 kB) and `/health`
(227 kB) still import Recharts directly, but their charts are entangled with shared
local helpers (`dayShort` is used by non-chart code; `pesoTick`/`axisLabelStyle` feed
two charts; health's charts are inline in an 800-line render). A clean split means
relocating those helpers across the recharts/non-recharts boundary — deferred to its
own pass to avoid a rushed regression. Seams documented in the tracking issue.

Total Recharts split so far: **8 of 10 chart routes** de-Recharted (all tab/overview
routes + Offline Sales), ~−110 kB First Load JS each.

---

## 2026-09-21 — Perf: code-split Recharts off tab/overview routes — `perf`

Measured with the build's First-Load-JS table + chunk inspection: Recharts is a
single **383 kB (uncompressed, ~110 kB gz) chunk** that rode in the initial JS of
~10 routes (`repricer` 106 kB / `inventory/[sku]` 113 kB have no charts, confirming
Recharts was the delta). Root cause: `tabs.tsx` and `sections.tsx` statically import
`./charts` (Recharts), and every Tab/overview route renders them.

- New `components/analyst/charts-lazy.tsx` re-exports the four charts via
  `next/dynamic` (`ssr: false`, height-matched skeleton → no CLS). `tabs.tsx` and
  `sections.tsx` now import from it, so the whole Recharts graph moves to an async
  chunk fetched after first paint.

**Measured First Load JS drop (~−117 kB each):**

| Route | Before | After |
|---|---:|---:|
| `/` | 252 kB | 135 kB |
| `/crm` `/customers` `/settings` `/traffic` | 247–248 kB | 131 kB |
| `/inventory` | 302 kB | 185 kB |
| `/offline-sales/orders` | 301 kB | 184 kB |

Typecheck clean, build 19/19. `/health`, `/offline-sales`, `/offline-sales/events`
still import Recharts directly and are handled next.

---

## 2026-09-21 — Perf: trim Newsreader font weights — `perf`

`Newsreader` (`--font-serif`) was loaded at 4 weights (300/400/500/600) with both
normal and italic. Audit found every `font-serif` usage is `font-normal` (400) and
there is **no serif italic** anywhere (body italics are Inter). Trimmed to
`weight: ['400'], style: ['normal']` in `layout.tsx` — drops ~6 unused self-hosted
woff2 files from the load. Typecheck clean, build 19/19. (The pre-existing "font
override values for Newsreader" next/font warning is unrelated — it's on HEAD too.)

**Deferred — Recharts code-split (measure first):** Recharts (~100 kB+) rides in the
initial JS of chart routes (inventory 302, offline-sales/orders 301, events 266,
health 226 kB). A real split means `next/dynamic` around the chart subtrees in
`charts.tsx`/`health-view`/`offline-sales`/`event-analytics` with SSR skeletons — a
genuine refactor with an LCP tradeoff (charts pop in post-hydration). Worth doing,
but behind a `@next/bundle-analyzer` measurement to size the win and design the
skeletons; not rushed in here. The Serwist SW already precaches these chunks for
repeat visits.

---

## 2026-09-21 — Perf: cache the digest read (TTFB) — `perf`

`getDigests()` (`src/data.ts`) — read by the shell on **every** route — was
`noStore()`, so each page view paid a Supabase round-trip before the layout could
render. The digest archive is written weekly by the batch job (no in-app mutation),
so the per-request freshness wasn't worth the latency.

- Wrapped the Supabase read in `unstable_cache` (`revalidate: 300`, tag
  `digest-archive`); React `cache()` still de-dupes within a request. The shell now
  hits the network at most once per ~5 min instead of every request → lower TTFB on
  all routes. Masked rows only (no unmasked PII cached).
- A newly generated digest appears within 5 min; for instant, the batch job can
  `revalidateTag('digest-archive')` (noted in code for a future cross-repo hook).

Typecheck clean, build 19/19.

---

## 2026-09-21 — Perf: intro splash no longer blocks load — `perf`

Biggest perceived-load win. The intro splash was a fixed ~1.7–2.75s overlay on
**every** full load (hardcoded timers), and `.coop-app-in` held `<main>` at
`opacity: 0` until a **1.55s** animation-delay — so first contentful paint was
gated by animation, not the network.

- **Once per session** — `intro-splash.tsx` now records a `sessionStorage` flag; a
  pre-paint script in `layout.tsx` (beside the theme seed) adds `coop-splash-seen`
  to `<html>` on repeat loads so the overlay is `display:none` before first paint
  (no flash) and unmounts immediately (timers skipped).
- **Faster first show** — on the first load of a session the splash trigger drops
  1700ms → 600ms and the fade 1000ms → 500ms (gone by ~1.1s vs ~2.75s).
- **Content reveal** — `.coop-app-in` delay 1.55s → 0.15s, duration 0.85s → 0.5s, so
  the dashboard paints almost immediately instead of waiting out the splash.
  `prefers-reduced-motion` still disables all of it.

Net: perceived load drops by ~1.5–2s on first visit and the splash is gone entirely
on subsequent in-session loads. Typecheck clean, build 19/19. (TTFB + bundle wins
tracked separately as the next perf tiers.)

---

## 2026-09-21 — Dependency audit — `chore(security)`

Ran `npm audit`. None of the flagged issues came from the new Serwist deps.

- **Fixed (non-breaking, `npm audit fix`)** — `js-yaml` and `qs`, both transitive
  under the `shadcn` CLI (`cosmiconfig`, `@modelcontextprotocol/sdk → express`).
  Build/CLI-time only, not in the app's request path. Only `package-lock.json`
  changed; 9 → 4 advisories. Tests 201 pass, build 19/19.
- **Deferred (breaking)** — the remaining 4 (1 critical + 3 high) are all Next.js
  `14.2.35` and its bundled `postcss`; the only fix path is `next@16` (a major
  upgrade). Pre-existing, unrelated to this work, and several advisories are
  self-hosted-only / Vercel-mitigated. Flagged for a separate, tested upgrade —
  not bundled into the mobile/PWA work.
- Follow-up worth considering: `shadcn` sits in `dependencies` (it's a dev CLI) and
  is the sole source of the js-yaml/qs subtrees — moving it to `devDependencies` (or
  dropping it) would shrink the runtime dep surface.

---

## 2026-09-21 — PWA: service worker (Serwist) — `feat(pwa)`

Adds the offline/app-shell service worker, completing the PWA. Deliberately minimal
and **PII-safe**.

- **`app/sw.ts`** — a Serwist worker that precaches **only** Next's hashed static
  build assets (JS/CSS/fonts/icons — no customer data). **No runtime caching** of
  navigations, `/api`, or Supabase reads: this app is behind Google auth and renders
  PII, so authenticated responses must never touch the cache (leak risk on shared
  devices). Every non-precached request falls through to the network.
- **`next.config.mjs`** — wrapped with `@serwist/next` (`swSrc: app/sw.ts` →
  `public/sw.js`, `cacheOnNavigation: false`, `register: true`, disabled in dev).
  `serwist` + `@serwist/next` added to deps; generated `public/sw.js` is gitignored.
- **`middleware.ts`** — auth matcher also excludes `sw.js` so the worker script is
  publicly fetchable. `app/sw.ts` is excluded from the app `tsconfig` (Serwist bundles
  it; the `webworker` lib would clash with `dom`).

Verified on a production server: `/sw.js` serves as public `application/javascript`
(≈35 KB), the registration is wired into the client bundle (`serviceWorker.register`
→ `/sw.js`), the manifest is public, and protected pages still 307 to `/signin`
(auth intact). With this, Coop is a full PWA: installable, standalone, offline-shell,
and eligible for the automatic install prompt.

---

## 2026-09-21 — PWA: installable (manifest + icons) — `feat(pwa)`

Coop is now installable (Add to Home Screen → standalone window with Coop chrome).
No new dependencies and no binary raster tooling.

- **`app/manifest.ts`** — web manifest (name/short_name, `display: standalone`,
  `start_url`/`scope` `/`, Coop `theme_color`/`background_color`). Next links it
  automatically; inert on desktop.
- **`app/pwa-icon/[size]/route.tsx`** — 192/512 (+ `?maskable=1`) PNG icons rendered
  at request time by `next/og` (ImageResponse) from the existing brand mark
  (`#3F6E56` tile + cream "c"), so no PNG assets or `sharp`/ImageMagick needed.
- **`app/apple-icon.tsx`** — 180×180 iOS home-screen icon (iOS ignores the manifest
  for A2HS), full-bleed tile since iOS rounds corners itself.
- **`middleware.ts`** — the auth matcher now also excludes `manifest.webmanifest`,
  `pwa-icon`, `apple-icon`, `icon.svg`. A manifest that 302s to `/signin` isn't
  installable and browsers fetch icons without credentials; these carry no secrets.
  No app **page** changed protection.

Verified on a production server: `/manifest.webmanifest` serves public JSON and all
four icons return `image/png` (PNG magic `89504e47`, ~2.6–11 KB). Paired with the
phase-1 `viewport`/`themeColor`. **Still to come:** a Serwist service worker for
offline app-shell + the automatic install prompt (separate step — it adds a
dependency + build-config change and needs on-device testing; caching will be
static-shell-only, never the PII/auth data).

---

## 2026-09-21 — Mobile responsive, phase 2 · Offline Sales + padding pass — `feat(mobile)`

The three Offline Sales views (`offline-sales`, `offline-orders`, `offline-events`)
are already grid-based with responsive `md:grid-cols-*` and no tables, so they stack
on mobile as-is; they only needed page padding tightened under `md`. Same `max-md:`
padding applied to `inventory-view` and `home-landing`. All `max-md:`-only → desktop
byte-identical.

- `health-view` padding was left alone on purpose: its wrapper `px-6` is coupled to a
  `-mx-6` full-bleed sticky (scroll-condense) header, so changing one without the
  other would misalign it. Deferred to a dedicated pass.

Verified: `typecheck` clean, build 17/17 pages.

---

## 2026-09-21 — Mobile responsive, phase 2 · Repricer + Sales — `feat(mobile)`

Two more views, both invariance-safe (every change is `max-md:`-only, so ≥ `md`
is byte-identical).

- **Repricer** (`repricer-view.tsx`) — its four dense tables (currently-repriced
  with expandable history, changed, ready-to-reprice, and the history sub-table)
  keep their desktop layout and now scroll cleanly as a unit below `md`
  (`max-md:min-w-[…]` inside the existing `overflow-x-auto` wrappers) instead of
  cramming. Full card transforms were skipped here deliberately — the main table's
  row-expand + inline `InfoTip`s make cards high-effort for a low-traffic review
  page; scroll is the reviewer's sanctioned fallback. Page padding + the `text-[28px]`
  heading also tighten under `md`.
- **Sales / channel compare** (`channel-compare.tsx`) — already structurally mobile
  (no tables; the 2-col layout is `lg:`-gated so it stacks below `lg`; header and
  chips `flex-wrap`). Only the oversized `text-[2.6rem]` hero and page padding
  needed `max-md:` shrinking.

Note: `product-controls.tsx` was **not** touched — `/products` redirects to
`/inventory` and the `ProductControls` component is no longer rendered anywhere
(only referenced in comments), so it's effectively dead code.

Verified: `typecheck` clean, build 17/17 pages.

---

## 2026-09-21 — Mobile responsive, phase 2 · Inventory table — `feat(mobile)`

The inventory table (`components/analyst/inventory-table.tsx`) now has a mobile
card view. Same invariance rule — the desktop `Row`, the `<table>`, and its
`menuFor` state are **untouched**; the only edited line is the scroll wrapper,
which gained `max-md:hidden`.

- **Table → cards** — a new `md:hidden` `RowCard` renders each paged row as a card
  (name/SKU + `⋯` menu on top, status pill + editable price, then a 3-col grid of
  This mo/Last mo/3 mo/Stock/Lasts/Suggested). Reuses the same `RowMenu`, edit,
  add-stock and edit-stock dialogs as the desktop row.
- **Portal safety** — the card list uses its **own** `cardMenuFor` state, not the
  table's `menuFor`. Because `RowMenu` portals to `<body>`, sharing state would let
  the `display:none` breakpoint render a stray menu at (0,0) on the visible side;
  independent state means the hidden side's menu can never open.

Verified: `typecheck` clean, build 17/17 pages.

---

## 2026-09-21 — Mobile responsive, phase 2 · CRM view — `feat(mobile)`

Phase 2 (per-view content density) begins with the freshly-merged Website CRM
page (`components/analyst/crm-view.tsx`). Same invariance rule as phase 1: every
change is additive (`max-md:`/`max-sm:` class or a `md:hidden` sibling), so the
desktop view (≥ `md`) is byte-identical — the four touched classNames only gained
suffixes; nothing was deleted or lowered.

- **Table → cards** — the desktop table is now `max-md:hidden`; below `md` the same
  rows render as scannable cards (one layout per tab: carts, orders, customers)
  with the primary field + status/badge on top, the money figure emphasised, and
  the rest as a compact label/value grid. Reuses the exact same `shown` slice, so
  pagination/search/order match the table.
- **Padding & search** — page padding tightens under `md` (`max-md:p-4`,
  `max-md:space-y-6`); the search field fills the toolbar row on the narrowest
  screens (`max-sm:`) instead of overflowing. The three KPI grids were already
  responsive (`sm:`/`lg:`), so they were left alone.

Verified: `typecheck` clean, build 17/17 pages (`/crm` compiles). Stat grids and
the desktop table unchanged at `md`+.

---

## 2026-09-21 — Mobile responsive, phase 1 (shell) — `feat(mobile)`

First increment of the mobile-responsive pass. **Constraint held throughout: the
desktop view (≥ `md`/768px) must render byte-identically** — so every change is
additive (a `max-md:`/`max-sm:` class, a `md:hidden` sibling, or new state with a
deterministic `false` SSR default). A regression reviewer audited the plan against
the code first; the diff was then audited to confirm no existing desktop-governing
utility was deleted or changed in value.

- **`app/layout.tsx`** — added a `viewport` export (`width=device-width`,
  `initialScale=1`, `viewport-fit=cover`, light/dark `themeColor`). No fixed width
  or `maximum-scale`, so desktop zoom/a11y unchanged; `themeColor`/`viewport-fit`
  are inert on desktop.
- **`components/analyst/dashboard-shell.tsx`** — below `md` the left rail is hidden
  (`max-md:hidden`) and replaced by a **fixed bottom tab bar** (Home · Sales ·
  Inventory · Offline · More) plus a slide-up **"More" sheet** (Business Health,
  Events, Customers, Website CRM, Traffic, Repricer, Settings + account/sign-out).
  Highlight logic reuses `leafActive` so it matches the rail. `<main>` gets `max-md:`
  bottom padding (bar height + safe-area) so content clears the bar; the decorative
  Zoomy brand switcher is `max-sm:hidden` to stop header overflow. Motion per Emil:
  the frequent tab bar only transitions color + press-scale; the occasional sheet
  gets the iOS drawer curve; `motion-reduce` respected.

Verified: `typecheck` clean, 186 tests pass, production build 16/16 pages. Scrolling
scope for Business Health (`#coop-scroll`) unchanged — `<main>` still owns scroll at
all breakpoints. **Deferred to phase 2:** per-view content density (table→card
transforms, chart label density, typography) and the PWA layer (manifest, icons,
service worker).

## 2026-09-24 — All contacts: the three lists merged — `feat(customers)`

`/customers/all` is the hub's new landing view: one row per PERSON across the
website CRM, the booth leads and the Lazada export. First live run — 388 raw
records collapse to **379 people**.

**Why a union-find** (`src/contacts-merge.ts`): the three lists have different
identities. The CRM knows an email, a booth lead knows both, and a Lazada buyer
has **no email at all** — the export never carries one, so a phone number is its
only identity. Matching on email alone would keep every marketplace buyer
permanently separate from their website account. A person is therefore matched
on EITHER key, and a record that bridges two groups (a lead carrying the
website's email and the marketplace's phone) joins them.

Phone matching normalises to the last 10 digits, because the same number arrives
as `09171234567`, `+639171234567`, `639171234567` or `9171234567` depending on
which system typed it.

**Layout choices**, so a merged row is never confusing:
- Source chips (Web / Booth / Lazada) on every row — provenance is visible, not
  inferred. Filtering by list, including "In 2+ lists", uses the same vocabulary.
- Tiles lead with reachability (email / SMS), which is why anyone opens this.
- Contact, email and mobile share one cell: "who is this and how do I reach
  them" is one question.
- Orders and spend are summed across lists, stated in the table footer.

Field precedence follows what each list knows best: the website for names and
tiers, Lazada for the shipping city, any list for contact details.

---

## 2026-09-23 — One Customers hub for every contact list — `feat(customers)`

The three contact lists now live under the **Customers** tab, and the top bar's
reporting-period pill is replaced there by a **source switcher**: Website CRM ·
Event lead contacts · Lazada contacts. A digest week never applied to these —
they are live lists, not a windowed report — so the slot now carries something
that does.

- `/crm` → `/customers/website-crm`, `/lazada` → `/customers/lazada`, both old
  paths kept as permanent redirects so existing links still land.
- **New** `/customers/leads`: every spin-the-wheel lead across events, reusing
  the event page's `LeadCapture` block. With no single event to divide by, its
  "leads per order" stat reads '—'; the per-event slice stays on the event page.
- `/customers` redirects to the CRM, the busiest of the three.
- The nav rail goes back to one **Customers** tab (the separate Website CRM and
  Lazada entries folded in).

**Superseded:** the digest-derived "Customers — who to reach out to" view that
`/customers` used to render. `CustomersTab` is still exported from
`components/analyst/tabs.tsx` if it should come back as a fourth source.

---

## 2026-09-23 — Compact Lazada header — `refactor(lazada)`

The drop zone became an **Import export** button under Refresh, and the amber
PII banner is gone. Both were permanent blocks above the numbers people open the
page to read, for an action taken about once a month. Dropping a file still
works — the whole page is the drop target now, and it outlines while you drag.
The consent wording moved to the button's tooltip, so the reminder still meets
whoever is about to upload.

---

## 2026-09-23 — Lazada customer exports — `feat(lazada)`

The storefront admin's Lazada page moves to Coop, upload and all. Unlike the
CRM (a live proxy over a Worker), this feature **owns data**: `lazada_orders` +
`lazada_uploads` lived in the STOREFRONT Supabase project, which Coop has no
credentials for, so they are created in the shared archive project alongside
`pos_*`. Nothing to migrate — the storefront's prod project never had the table.

- **Transforms ported verbatim** to `src/lazada-export.ts` /
  `-client.ts` (JS → TS, logic untouched) together with their 62 tests, which
  pass unchanged. The rollup stays un-materialised: items collapse by phone at
  read time, as documented in `supabase/lazada_orders.sql`.
- **Upload is a server action** (`src/lazada-actions.ts`). The browser parses the
  `.xlsx` with ExcelJS (dynamically imported, ~900KB off the initial bundle) and
  posts normalised rows; the server upserts on `order_item_id` in chunks of 400,
  so re-uploading the same export — or two overlapping windows — converges
  instead of double-counting. A successful import revalidates the `lazada-orders`
  tag, so the table reflects it immediately.
- `lazada_uploads` is best-effort and optional: the orders are already saved, so
  a missing ledger never reports a good import as failed. It keeps counts only —
  the "13 buyers excluded" figure is knowable at parse time and nowhere else,
  and storing the aggregate keeps the answer without retaining the PII of buyers
  this list will never contact.
- The money columns are typed optional, mirroring the storefront's defensive
  `select *`: an install predating them must still render.

Adds one dependency: `exceljs`.

---

## 2026-09-21 — CRM refresh control, no reporting period — `feat(crm)`

**Refresh beside the title**, with the last read time next to it. The shared
`RefreshControl` gained an optional `beforeRefresh` hook, because the CRM's
readers sit behind a 60s server cache: `router.refresh()` alone would re-render
the same figures while the label reset to "just now" — a refresh that claims to
have worked and did nothing. The button now invalidates the `crm-live` cache tag
(`src/crm-actions.ts`) first, so it genuinely goes back to the Worker. Cache
window and tag moved to `src/crm-cache.ts`, mirroring `pos-cache.ts`.

**The reporting-period pill is hidden on /crm.** The CRM's figures are all-time
or rolling 7-day, read from the live engine; a digest week sitting above them
implied a scope the numbers do not have. Added to the same `showPeriod`
exclusion list as Inventory and Offline Sales.

---

## 2026-09-21 — CRM table filters — `feat(crm)`

Each CRM table gets the filters its storefront-admin counterpart has, so an
admin can reach a subset without scrolling 6 pages: carts by **Progress /
Status / RETURN30**, orders by **Payment / Fulfillment / Reviewed**, customers
by **Tier / Bought**. Filter sets are per-table and survive tab switches; any
change resets to page 1, and a Clear appears only when something is narrowed.

Progress needs Shopify's raw checkout payload, which the reader deliberately
drops at the boundary — so the stage is now derived **server-side** in
`crm-data.ts` and only the label (`Email` / `Shipping` / `Payment`) crosses to
the browser, never the shopper's address. It is also a new table column and CSV
field. As on the storefront, `Shipping` is the furthest step Shopify exposes:
payment-form engagement lives in its secure iframe and is never persisted
unless the payment completes.

---

## 2026-09-21 — Website CRM page (live proxy) — `feat`

New `/crm` tab: website customers, orders and cart recovery, read **live** from the
Zoomy CRM Worker — the same API the storefront admin at
`zoomyforpets.com/admin/crm` reads. Chosen over archiving into Supabase because
the Worker is the system of record (Shopify webhooks land there), so a copy could
disagree with the storefront; `src/crm-data.ts` caches reads for 60s the way
`pos-data.ts` does and fails soft, so an unreachable Worker empties the page
instead of breaking the route.

Two supporting changes in `zoomy-crm`: a **read-only token**
(`CRM_API_READ_TOKEN`) that opens `/api` but not `/admin` — the full token can
start a real customer email batch, which a Vercel app should never hold — and a
new `GET /api/membership-config` serving the Platinum threshold from the Shopify
metafield, so the threshold shown here cannot drift from the storefront's.

Deliberately **read-only**: reminder and win-back sends stay in the storefront
admin. Numbers verified against the storefront admin on the same data (totals,
revenue, tiers and recovery all matched).

---

## 2026-09-21 — v1.2.6: spin-the-wheel leads to prod — `chore(release)`

**Version bumped to 1.2.6** (was 1.2.5). Ships the Lead capture block below, plus
its contacts filters and pagination. The `spin_wheel_leads` table was created on
prod (`qkxbwzdxhwcbwgriwipi`) from `supabase/spin_wheel_leads.sql` and seeded with
the Sep 18–20 export (113 rows, 108 inside the event window) via
`scripts/import-spin-leads.mjs` — additive only, nothing existing touched. No POS
app change; this is dashboard-only.

---

## 2026-09-21 — Contacts filters + pagination — `feat`

The contact list gained a prize filter, a collection-date filter, and the shared
`Pagination` component in place of "Show all N". The copy-emails button follows
the filters, so a segmented follow-up list (one prize, one day) is two clicks and
a copy. Filters scope the table only — the stat tiles and prize bars stay on the
event totals so the summary holds still while the list is sliced.

Lead **analytics** (capture-over-time, per-day capture rate, wheel-fairness check)
were scoped and deliberately deferred — the data supports them, but nothing was
built. Worth noting the one finding from that pass: Sep 19 was the biggest order
day (50 orders) but the worst capture rate (0.64 leads/order vs 0.87 and 0.82),
which reads as the wheel being unmanned at peak.

---

## 2026-09-21 — Spin-the-wheel leads on the event card — `feat`

The storefront's Spin the Wheel booth game (`zoomyforpets.com/admin/spin-wheel`)
collected 113 leads at the Sep 18–20 bazaar. Those now show up in Coop as a
**Lead capture** block inside each event card's analytics on `/offline-sales/events`:
lead count, how many left a mobile number, leads per order, the prize payout
tally, and the contact table (with a copy-all-emails button for follow-up).

**Why it sits on the event card, not its own page.** The leads' collection days
(Sep 18/19/20 — 26/32/50) line up exactly with *The Gourmet Pet Pantry* event, so
they are booth data, not a separate channel. They scope to the same day pills as
the sales blocks, so picking "Sep 19" narrows sales *and* leads together. The five
stray rows in the export (three June/July test entries, two with no event tag)
fall outside every event's dates and are simply never shown.

**Where the data lives.** `spin_wheel_leads` (new table, `supabase/spin_wheel_leads.sql`)
in the shared archive project, read service-role like `pos_*`. The storefront's own
spin-wheel table sits in the **storefront** Supabase project, which Coop has no
credentials for (confirmed 404 against `SUPABASE_URL_ARCHIVE`), so finished events
are imported from the admin's CSV export with `scripts/import-spin-leads.mjs`
(upserts on `email + collected_at`, so re-running an export is a no-op). The CSV
itself is **never committed** — this repo is public and the export is raw contact
data; `.gitignore` blocks it. RLS is on with no policies, so the anon key sees nothing.

PH timestamps in the export have no timezone, so `parsePhTimestamp` pins them to
`+08:00` rather than trusting server-local time — Vercel runs UTC, which would
have slid every evening lead back a day.

---

## 2026-09-18 — v1.2.5: pet-type editing to prod — `chore(release)`

**Version bumped to 1.2.5** (was 1.2.4). Ships the pet-type edit control below, and
the `edit_pos_order` RPC's `pet_type` patch was applied to the Coop prod DB. Paired
with POS 1.2.3.

## 2026-09-18 — Edit an order's pet type from Coop — `feat(orders)`

The offline-orders edit modal gains a Pet type control (Dog / Cat / Both, click the
active chip to clear back to untagged), matching the POS cart chips. It threads
`pet_type` through `editOrderAction` into the shared `edit_pos_order` RPC, which now
patches `pet_type` (same partial-patch pattern as payment method / handle; `''`
clears to untagged). Colors match the Pet mix legend. Paired with the POS-side edit
in `../zoomy-pos`. Verified end-to-end on Staging (set + clear, total preserved).

## 2026-09-18 — v1.2.4: event Top sellers bundle breakdown to prod — `chore(release)`

**Version bumped to 1.2.4** (dashboard only). Promotes the event Top sellers bundle
breakdown + reconciliation below. Presentational only — no schema or data-layer
change, consistent with features-only production promotion (no stock/product sync).

## 2026-09-18 — Event Top sellers: bundle breakdown + reconciliation — `feat(events)`

The per-event **Top sellers** list now mirrors the Offline Sales "Top products"
card. Each product shows a `{n} individual · {n} bundled` breakdown under its name
(individual = total units minus bundle-picked units), so it's clear how many units
moved on their own vs. inside a bundle. Below the list, a **Bundle deals** row
(order count + set price) plus the reconciliation line "Itemized … plus bundles …
matching Revenue above" ties the itemized per-product total back to the event's
Revenue KPI. Purely presentational — reuses the existing `topProducts` (`bundledUnits`
was already computed) and `bundleSalesSummary` helpers, scoped to the event's orders
(and the selected day). No schema or data-layer change.

## 2026-09-17 — v1.2.3: distinct per-day colors to prod — `chore(release)`

**Version bumped to 1.2.3** (dashboard only; POS unchanged at 1.2.2). Ships the
per-day color fix below. Distinct hues for up to 7 days before the earlier-day
palette repeats; latest day always the ochre accent.

## 2026-09-17 — Compare-days chart: distinct color per day — `fix(events)`

Earlier days were all drawn from one gray at different opacities, so a 3-day event
read as basically two colors. Each earlier day now gets its own distinct hue (cool
palette that holds up on light + dark); the latest/live day stays on the ochre accent
and thicker line so "today" still stands out. Legend + tooltip pick up the new colors.

## 2026-09-17 — v1.2.2: ship compare-days event chart to prod — `chore(release)`

**Version bumped to 1.2.2** (was 1.2.0). Promotes the event "Revenue over time"
compare-days overlay (per-day pacing on one hourly-sampled chart) and the low-stock
email STAGING tagging to prod. POS bumped to 1.2.2 in lockstep.

## 2026-09-17 — Compare-days chart: hourly hover points — `fix(events)`

Follow-up to the compare-days overlay. The lines were plotted at each order's exact
minute, so hovering jumped between sparse times (10 AM, then 3 PM) and the tooltip
could only resolve the day that owned that minute. `eventDayPacingSeries` now samples
on an even **hourly grid** across the event window: each hour holds every day's running
total through that hour's end (null outside a day's own selling hours). Hovering now
steps hour by hour and shows every active day's pace at that clock hour. Tests updated.

## 2026-09-17 — Event revenue: compare each day's pace on one chart — `feat(events)`

The event detail "Revenue over time" chart gets a **Combined / Compare days** toggle
(multi-day events only, on "All days"). Combined keeps the familiar single cumulative
line. Compare days overlays one line per event day, each resetting to ₱0 and aligned by
**time of day**, so you can see at a glance whether today is pacing ahead of or behind
the previous days at the same clock time.

- The latest (usually live) day draws in the ochre accent (`--chart-4`); earlier days
  recede into graduated muted gray, oldest faintest. A small legend labels each day and
  marks the latest.
- New pure helpers in `pos-sales-compute.ts`: `manilaMinuteOfDay` (time-of-day in Manila
  minutes) and `eventDayPacingSeries` (per-day intraday cumulative, aligned by time of
  day, voided excluded, each day resetting). Covered by unit tests.
- Single-day events are unchanged; the toggle only appears when two or more days have sales.

## 2026-09-17 — v1.2.0: align with POS prod promotion — `chore(release)`

**Version bumped to 1.2.0** (`package.json`; was 1.1.0) in lockstep with the POS
app, marking the prod cutover of the shared `pos_*` features the dashboard reads
and writes: events/cash/pet-tag, Coop stock intake, stock-forecast config, order
edit/void, and low-stock email alerts. No dashboard code change in this bump; the
schema promotion is driven from `../zoomy-pos/supabase/prod_promotion_2026-09-17.sql`
(prod `qkxbwzdxhwcbwgriwipi`, additive-only, existing sales data untouched). Prod
deploy of `main` is the co-worker's Vercel project.

## 2026-09-16 — Stock Forecast (Phase 4): low-stock email alerts — `feat(alerts)`

The email half of the Stock Forecast. Immediate alerts are **event-driven**; the
daily digest is a scheduled recap. Alert code lives in `zoomy-observability`
(job + Edge Function); this dashboard's role is capturing recipients (below) and
being the deep-link target. Verified end-to-end on Staging (real POS sale ->
email in seconds, to two captured recipients).

- **Immediate alerts are instant, not polled.** A DB trigger on
  `pos_stock_movements` calls a Supabase Edge Function (`stock-alert`) via
  `pg_net` the moment a sale crosses a product into low/out. The function
  recomputes that product's band, dedupes against `pos_stock_alert_log` (fire
  once per crossing, escalate low->out, resolve on recovery), and emails via
  Resend. Trigger is fail-soft + async, so alerting can never block or break a
  POS sale. Resend key is a **function secret**, never in the DB.
- **Daily digest** stays on the GitHub Actions cron (08:00 Manila) as the full
  recap + surge-shortfall summary. The old hourly cron was removed (the trigger
  replaces it).
- **Recipients** = captured dashboard sign-ins (`pos_dashboard_users`) unioned
  with an `EMAIL_TO` fallback. **Environments** emulated with suffixed secrets
  (`*_STAGING` / `*_PRODUCTION`) since native GitHub Environments need a paid
  plan on this private repo; production leg scaffolded but dormant.
- **Verified on Staging:** a live POS sale of Yoghurt Cubes fired the low email,
  then out (escalation) at 0; Cat Grass Cubes fired low then auto-resolved on
  restock. All via the trigger, no manual calls. Poppins email template (system
  fallback in Gmail), no em/en dashes.

## 2026-09-17 — Bundles: create + edit scope from Coop — `feat(inventory)`

Coop could co-edit a bundle's emoji, name, price, and listing, but not its
**scope** (which product lines it covers and the "Buy any N" count), and couldn't
**create** one at all. Both added, reusing the existing `apply_pos_bundle` RPC and a
direct `pos_bundles` update, so **no schema change**.

- **Edit scope** (`setBundleScopeAction`): the scope summary on each Buy-Any-N row
  ("Buy any 3 · Freeze Dried, Meaty Treats, Tasty Treats") is now a click target
  that opens a scope editor, pick count + eligible-line chips. Writes `pick_count` +
  `line_categories`; the POS mirrors it on its next catalog pull.
- **New bundle** (`createBundleAction`): a header button opens a create dialog
  (name, emoji, price, pick count, eligible lines) that mints a bundle_id and calls
  `apply_pos_bundle`. Buy-Any-N only for now (fixed item-list bundles stay POS-built).
- Emoji, name, price, and listing stay inline-editable in the row as before.
- Copy updated to reflect that bundles can now be created in Coop too. tsc clean,
  183 tests green, build compiles, design detector clean.

## 2026-09-17 — Cache the hot pos_* reads (faster navigation) — `perf(pos)`

Navigations felt slow because every page is dynamic and every data reader called
`noStore()`, so each navigation **and every Next link prefetch** re-ran the full
Supabase query set (the `getPosOrders` whale fetches all orders + items + products
+ bundles). The trace was dominated by RSC round-trips waiting on those queries
(and inflated further by a Fast 4G devtools throttle).

- **Short-lived Data Cache with tag invalidation.** The heavy readers
  (`getPosProducts`, `getPosBundles`, `getPosOrders`, `getPosOrdersPage`,
  `getPosEvents`, `getSaleMovements`) are wrapped in `unstable_cache` with a **30 s**
  revalidate and coarse tags (`pos-orders` / `pos-catalog` / `pos-events`), replacing
  `noStore()`. Repeat navigations and prefetches now serve cached data instead of
  re-querying.
- **Writes stay instant.** Every mutation action (`revalidateTag`) busts the
  relevant tag, so a Coop edit shows immediately; POS-originated writes (new sales,
  POS stock/event edits) heal within the 30 s window. New shared config in
  `src/pos-cache.ts`.
- **Not changed on purpose:** `getPosOrders` is *not* bounded to a recent window,
  because YoY / vs-last-year / "all time" need full history. Pages stay
  `force-dynamic` (the data cache is the win); making routes themselves cacheable is
  a possible later step.
- **Infra note (separate):** if the Vercel function region differs from the Supabase
  region, each DB round-trip pays cross-region latency, worth matching them.
- tsc clean, 183 tests, build compiles.

## 2026-09-17 — Fix row ⋯ menu clipping on bottom rows — `fix(inventory)`

The per-row actions menu was absolutely positioned inside the table's
`overflow-x-auto` container (which also clips vertically), so on the last rows it
was cut off at the card's edge. Render it in a **portal with fixed positioning**
anchored to the ⋯ button instead: it escapes the overflow container and **flips
above the button** when there isn't room below. Closes on outside-click, scroll, or
resize. Two-pass measure so it never flashes in the wrong spot. tsc clean, 183 tests.

## 2026-09-17 — Edit stock (set to an exact count) + traceable history — `feat(inventory)`

Add an **Edit stock** action alongside Add stock: set a product's on-hand to an
absolute number, not just add. No schema change (the `set_product_stock` RPC and
`setStockAction` already existed, just unwired from the revamped page).

- **Edit stock** in the row ⋯ menu opens a dialog prefilled with the current count;
  saving writes the exact on-hand via `set_product_stock`, which logs one `recount`
  movement carrying the signed delta (previous vs new).
- **Traceable Stock history.** The detail page's Stock history is now built from the
  movement ledger (adds, reversals, **and edits**), reconstructing the running
  on-hand so an edit reads **"Edited stock  50 → 45  (−5)"** — previous, new, and
  difference — with who and when. `getProductDetail` returns a `history` list; the
  chart's delivery markers now read the same ledger.
- **Audit "who".** `setStockAction` now stamps the signed-in Coop user (like
  add-stock) instead of a constant, so edits are attributable.
- Verified on Staging: a 50 -> 45 edit logged a `recount` of −5 by the actor; ledger
  sum equals on-hand (reconstruction is exact). tsc clean, 183 tests, build + detector clean.

## 2026-09-17 — Forecast cover reads "selling days", not "events" — `fix(inventory)`

PO feedback: "~23 events" in the Lasts column is unintuitive (and "event" collides
with the bazaar `pos_events` concept). Since the unit is really event-*days* (the
Fri/Sat/Sun the store sells), relabel it to **"selling days"** everywhere it means
cover. **Pure wording change, no math or config conversion** (a selling day is an
event-day, so ~23 stays ~23 and stored settings are unchanged).

- Lasts column badge, detail-chart footer, and the settings hints (Target cover,
  Early warning) now say "selling days". Lead time stays plain "days" (real
  calendar lead time). The low-stock email's "event-day sell through" line updated
  to match (`zoomy-observability`).
- **Left alone (correctly):** bazaar "events" wording, the Events page/nav, and
  internal names (`coverEventDays`, `EVENT_WEEKDAYS`) — those mean an actual bazaar.
- The engine stays event-day based (sales cluster on weekends; a per-calendar-day
  rate would be wrong). tsc clean, 183 tests, build compiles.

## 2026-09-17 — vs-last-year as "same month last year" bars — `fix(inventory)`

The vs-last-year overlay was a muted dashed line; the PO mockup wants **grey bars**
("Same month last year") behind each month's bar. Replaced the line with a grey bar
per month (`soldLastYear`), drawn behind this year's solid/dashed bar and a touch
wider so a **hoverable sliver** always peeks out even where they overlap. Hovering
it shows **"JUN last year / 40 pcs sold"**. Added the matching **legend entry**
(shown only when the toggle is on). tsc clean, 183 tests, build + detector clean.

## 2026-09-17 — Product detail chart rebuilt to the PO mockup — `feat(inventory)`

Replaced the single overlaid recharts chart with a bespoke two-panel SVG built to
the PO's mockup (`components/analyst/stock-sales-chart.tsx`). Recharts dropped from
this route (First Load JS 222 kB to 111 kB).

- **Window: last 3 real + next 3 forecast months** (was 6 real + 3). A dotted
  "forecast" divider splits them; the current month is boxed on the axis.
- **Top panel: pieces sold** as bars (solid = real, dashed hollow = forecast) with a
  connecting line (solid then dashed) and value labels (`34`, `~32`). Forecast now
  follows last year's monthly pattern when data exists, else recent pace.
- **Bottom panel: stock on hand** as a blue line + area, with delivery ▲ markers
  (`+qty`, from `receipt` movements), hollow forecast circles, a "last counted ~N
  wks ago" note (from `recount` movements), and a red "runs out" marker.
- **Rich hover tooltips** per element: real/forecast sold, real/projected stock
  points, and deliveries ("Delivery May 20 / 62 pcs arrived").
- **vs last year toggle** overlays last year's sold as a muted comparison line;
  **greyed and non-clickable when the product has no last-year data** (so on Staging,
  which has no 2025 history, it's disabled).
- **"Counts matched the register" footer** derived from `recount` deltas over the
  last 3 months (hidden when the product was never counted).
- Data layer (`pos-product-detail.ts`) reworked for the 3+3 window, per-month
  deliveries, last-year series, and the count-reconciliation facts. Light + dark via
  theme tokens. tsc clean, 183 tests green, build compiles; design detector clean.

## 2026-09-17 — Inventory rows are fully clickable — `feat(inventory)`

The whole product row now opens the detail page (not just the name), with a subtle
hover highlight so it reads as clickable. `onClick` on the `<tr>` routes to
`/inventory/[sku]`; `cursor-pointer` + `hover:bg-muted/50`. The inner controls keep
their own behavior via `stopPropagation` — the name link (still a real anchor for
open-in-new-tab / keyboard), the editable Price, the ⋯ button, and the ⋯ menu.

## 2026-09-17 — Event attribution: persist to DB + overlap UX — `feat(events)`

Follow-ups to the read-time attribution below, so the DB (and the POS app) agree,
and so date clashes are caught earlier and more clearly.

- **Persist the fold-in** (`attribute_untagged_orders_to_event` RPC, mirrored to
  `pos_schema.sql`): saving an event now stamps `event_id` onto untagged sales whose
  Manila date falls in its range, in the DB. **Fills blanks only** (never re-tags a
  POS-stamped sale, never un-stamps), idempotent, SECURITY DEFINER granted to
  `service_role` (Coop-only; the POS never calls it). Wired into `upsertEventAction`
  (best-effort after the event saves) + revalidates `/inventory`. Verified on
  Staging: "Sample Event" attaches 1 then 0 (15 -> 16 tagged). The read-time resolver
  still backs Coop's own views; this makes the stored data match.
- **Overlap handling, upgraded** (was: generic error only on Save):
  - **Names the culprit** — the message now reads *Those dates overlap "Bazaar A"
    (Sep 17 to Sep 18)* instead of a generic line, both live and from the server
    guard (parsed from the RPC's `check_violation`).
  - **Live inline warning** — `overlappingEvent` (same rule as the DB guard) flags a
    clash the moment the dates are entered, shows an amber warning, and disables Save
    before it ever hits the server. Events passed into `EventForm` from the events view.

## 2026-09-17 — Retroactive event attribution (automatic, read-time) — `feat(events)`

Answers "a sale was logged on a normal day; the team later decides that day was
part of an event — does Coop count it?" Now: **yes, automatically.** Before, a
sale's `event_id` was frozen by the POS at checkout and no dashboard path could
change it, so extending an event's dates never reached already-logged sales.

- **Fill-the-blanks resolver** (`pos-sales-compute.ts`): `effectiveEventId` /
  `resolveOrderEvents`. A POS-stamped `event_id` stays **authoritative**; only an
  **untagged** (null) sale is attributed — by its Manila date landing inside a
  dated event's `starts_on..ends_on` (single-bound = that one day, later-starting
  wins on overlap — same rule as `featuredEvent` / the POS's `pickEventForDate`).
  Decisions locked with the PO: automatic (no confirm gate), POS tag wins / dates
  only fill blanks, silent (totals just widen).
- **Read-time only, Coop-side.** Nothing writes `pos_orders.event_id`; the DB row
  and the POS app still show the original stamp. Applied where Coop groups by
  event/venue: the **Events dashboard** (`/offline-sales/events` rollups + per-event
  analytics) and the **Inventory venue filter**. The forecast is unaffected (it
  keys off the Fri/Sat/Sun event-day calendar, not per-order `event_id`). The
  "No venue (walk-in)" bucket shrinks accordingly. **No schema change, no POS change.**
- **Caveat:** cash reconciliation on a multi-day event can look off if opening/
  closing cash was recorded for only some of the days now in range.
- **Verified:** 6 new unit tests (182 total, all green), tsc clean, build compiles.
  On Staging, "Sample Event" (Sep 15-16) picks up 1 previously-untagged sale
  (15 -> 16 orders), confirming the fold-in against real data.

## 2026-09-17 — Numbered pagination + inventory polish — `feat(inventory)`

- **Bundles → its own tab.** It was buried under *Summary* beneath the forecast
  settings, reading as unrelated. Now `All products · Bundles · Summary`, so the
  bundle catalog is a separate concern.
- **Lasts pill no longer wraps.** The cover badge ("~26.4 events") wrapped and
  clipped its background in the narrow column; `whitespace-nowrap` on the badge +
  cell keeps it on one line.
- **Numbered pager `‹ [1] [2] [3] … ›`.** New shared `components/analyst/pagination.tsx`
  — clickable page numbers (jump straight to a page) with `…` ellipses (always
  first/last + current±1) and prev/next arrows disabled at the ends. Works both
  URL-driven (server tables, renders `<Link>`) and client-state-driven (renders
  `<button>`). Keyboard-focusable, `aria-current` on the active page.
  - **Inventory table** now paginates client-side (12/page) with a "Showing X–Y of
    Z" line; page snaps back to 1 on any filter/search/sort change and clamps when
    a filter shrinks the set.
  - **Offline Sales → Orders** retrofitted from arrow-only ("Previous / Next /
    Page X of Y") to the same numbered pager (still `?page=N` server-driven, 10/page).
    Removed the file-local `PageLink` helper.

## 2026-09-17 — Inventory revamp Phase 2b: year-over-year comparison — `feat(inventory)`

Closes the last doable Phase 1 deferral: same-month-last-year context, so a busy
month reads against its own seasonality, not just the trailing three. Pure
frontend + compute, no schema change; both data layers already load full order
history so the baseline is a free lookup.

- **Compute** (`pos-inventory-compute.ts`, +4 tests): `monthKeyOffset` /
  `monthKeyLabel` (YYYY-MM math + a "Sep '25" label), `soldInMonth` (units for one
  arbitrary Manila month, venue-filterable, same counting rules as the 3-month
  rollup), and `yoyDeltaPct` — **null when last year sold zero** so we never show a
  fake "+100% from nothing".
- **Table** (`inventory-table.tsx`): a small ▲/▼ **"…% YoY"** under the *This month*
  number (green up / red down), with a hover title spelling out `vs Sep '25: 38`.
- **Detail** (`/inventory/[sku]`): a **Year-over-year** strip under the KPIs —
  `this month 50 vs Sep '25 38  ▲32%`.
- **Fail-soft / dormant on Staging.** Shown only when a real baseline exists;
  Staging currently has just 2026-09 data (no 2025-09), so it renders nothing until
  12 months accrue — verified against the DB. Active path covered by unit tests.
- **Verified:** typecheck clean, **176 tests** green (+4), build compiles
  `/inventory` (12.7 kB), `/inventory/[sku]` (5.02 kB).

## 2026-09-17 — Inventory revamp Phase 2: forecast overlay + per-row stock — `feat(inventory)`

Closes the two deferrals from Phase 1's ⋯ — the detail chart now looks forward,
and stock is addable/undoable per row without leaving the table. Pure frontend:
no schema change, reusing the existing `add_pos_stock` / `void_last_stock_add`
RPCs (Phase 3) and the movement ledger the chart already reads.

- **Forward forecast on the detail chart** (`pos-product-detail.ts` +
  `product-detail.tsx`): the six real months now extend three months out. Monthly
  **pace** = mean of the months that actually sold (recent burst, not diluted by
  dead months); stock runs down from today's on-hand if nothing is ordered. Drawn
  as **dashed** forecast bars (hollow) + a **dashed projected-stock line**, seeded
  at the last real point so it connects. A red **"Runs out ~<month>"** label
  appears when the projection hits zero.
- **Per-row Add stock + Undo** (`inventory-table.tsx`): the ⋯ menu gains **Add
  stock** (a small qty popover calling `addStockAction([{sku, qty}])`, optimistic
  on-hand bump + `router.refresh()`) and **Undo last add** (`voidLastAddAction`).
  The header **Add stock** action stays for batch adds; this is the single-SKU
  path. Demo-mode guarded, logged to the stock ledger like the header flow.
- **Verified:** typecheck clean, **172 tests** green, production build compiles
  `/inventory` (12.5 kB), `/inventory/[sku]` (4.82 kB).

## 2026-09-17 — Inventory revamp Phase 1: merge Products + Inventory — `feat(inventory)`

Merges the Products and Inventory pages into one, restyled after the PO's mockup.
Plan + 13 locked decisions + a regression review are in the artifact and
`../COOP_INTEGRATION_PLAN.md`. On `feat/inventory-revamp`; Staging-verified data.

- **One page, two tabs.** `/inventory` now hosts **All products** (the merged
  table) and **Summary**. The `Products` nav item is removed and `/products`
  redirects in (D9). No feature is lost.
- **All products table** (`inventory-table.tsx`): Product · Status · editable Price ·
  Trend · This mo / Last mo / 3mo · Stock Qty · Lasts · Suggested · ⋯. **Sortable
  columns**, default **Category** order (Freeze Dried + subcategories first,
  matching the filter pills; uncategorized sorts last — guardrail 4). Line/Status
  filters + search. Catalog edits (rename, reprice, list/unlist) live in a per-row
  **⋯ menu** reusing the existing server actions (D5); price edits log to
  `pos_price_changes` so past sales keep their price (D6).
- **Summary tab** (`inventory-summary.tsx`): status counts, the interactive
  next-event surge planner, stock forecast settings, and bundle controls.
- **Channel + venue.** Stratpoint (Offline) / BoxMe (Online) segment; a **venue
  dropdown** (from `pos_events.venue`) scopes the monthly-sold columns. The
  **Online scope keeps** the existing marketplace analytics and **adds** a BoxMe
  stub (D13). The `channel` param keeps `offline`/`online` as aliases (D12), so the
  low-stock email CTA + Offline Sales "View all" links work with **zero cross-repo
  change** (guardrail 1).
- **Per-product detail** `/inventory/[sku]` (`product-detail.tsx`): KPI cards, a
  six-month **sales + stock chart** (recharts; green bars = units sold, blue line =
  end-of-month Stock Qty reconstructed from the movement ledger), sold-by-month
  table, and stock history.
- **New compute** `src/pos-inventory-compute.ts` (monthly rollup, venue filter,
  category sort — 9 unit tests) + data layers `pos-inventory-data.ts` /
  `pos-product-detail.ts` (fail-soft). Guardrails 2 (nav-chrome exclusion) + 3
  (repoint 15 `revalidatePath('/products')` → `/inventory`) wired. Dead
  `inventory-forecast.tsx` removed.
- **Verified:** typecheck clean, **172 tests** green (+9), production build compiles
  `/inventory` (12.1 kB), `/inventory/[sku]` (4.72 kB), `/products` (redirect);
  monthly-sold numbers reconciled against real Staging orders.
- **Deferred (Phase 2/3):** the forward-looking forecast overlay on the detail
  chart, real BoxMe online stock, last-year comparison, and per-row Add-stock/Undo
  in the ⋯ menu (Add stock stays a header action; Undo lives on the detail history).

## 2026-09-16 — Capture dashboard sign-ins for alert recipients — `feat(auth)`

Supports the low-stock email (in `zoomy-observability`): the alert needs to reach
the people who use Coop, but Google SSO stores no user list (JWT sessions, no DB
adapter). So we now record each sign-in.

- **`auth.ts` `events.signIn`** upserts the signer's email into a new
  `pos_dashboard_users` table (Staging; service-role only; mirrored to
  `../zoomy-pos/supabase/pos_schema.sql`). Fail-soft: a logging hiccup never blocks
  login. Uses a direct PostgREST upsert with the archive service-role key (no
  server-only import, so the edge middleware bundle stays clean). The upsert sends
  only `{email, last_seen}`, so `first_seen` is preserved across logins (verified on
  Staging). The email job unions this list with its `EMAIL_TO` fallback.
- Typecheck + build clean (middleware unaffected).

## 2026-09-16 — Stock Forecast (Phase 3): Add stock + history + undo — `feat(inventory)`

Adds a first-class, traceable way to receive stock into Coop, with a stock-in
history and a one-click undo. Additive schema on Staging (mirrored to
`../zoomy-pos/supabase/pos_schema.sql`, **not on prod**). Landed on `develop`.

- **Schema (Staging):** two new SECURITY DEFINER RPCs — `add_pos_stock(p_lines, p_by)`
  receives several products in **one transaction** (all-or-nothing, Q18), each line a
  `receipt` movement stamped with the signed-in Coop user; `void_last_stock_add(sku,
  p_by)` reverses a product's latest receipt with an **offsetting `add-void` row**
  (history preserved, clamped to what's still on hand — Q20). `receive_lot` untouched;
  advisor shows only the same expected SECURITY DEFINER WARN as the other pos_* RPCs.
- **Add-stock form** (`add-stock-button.tsx`): a button on **both** the Inventory
  forecast and Products. Click **Add product** → a line with its own product picker
  (chosen products drop out of the other lines' menus — no duplicates); qty takes
  numbers-only keyboard input plus −20/−10/−5/−1 / +1/+5/+10/+20 quick-steps.
  **Update** commits the batch all-or-nothing via `addStockAction`.
- **Stock history** (`stock-history.tsx`, Q19): a **global panel** under the forecast
  (recent adds: product · +qty · who · when) and a **per-product drawer** opened by
  clicking any forecast row (that SKU's adds, running total, and **Undo last add** on
  the most recent receipt). Reads `pos_stock_movements` (receipt / add-void); stock-ins
  only.
- **Data layer:** `src/pos-stock-intake.ts` (fail-soft receipts reader + mock) and
  `src/pos-stock-intake-actions.ts` (`addStockAction` all-or-nothing, `voidLastAddAction`;
  actor = signed-in Coop email, revalidates inventory/products/offline-sales).
- **Verified on Staging:** batch add of 2 lines (atomic — a bad SKU rolled the whole
  batch back), the actor recorded on each receipt, void posted the offsetting row and
  restored on-hand, and the history query returns real receipts with names. All test
  artifacts cleaned up. Typecheck clean, **163 tests green**, build compiles `/inventory`
  (7.79 kB) + `/products` (12.6 kB).
- **Deferred:** the low-stock email job (`run-stock-check.mjs` + Resend + cron) is the
  next phase — separate repo (`zoomy-observability`), needs a Resend key + cron config.

## 2026-09-16 — Stock Forecast (Phase 2): configurable + surge planner — `feat(inventory)`

Makes the forecast configurable and adds the next-event surge planner. Additive
schema on Staging (mirrored into `../zoomy-pos/supabase/pos_schema.sql`, **not on
prod**). Landed on `develop`.

- **Schema (Staging):** two new `pos_settings` keys — `stock_forecast_config`
  (threshold, per-SKU `threshold_overrides`, target cover, lead time, early-warning,
  velocity mode, event days) and `next_event_plan` (event-this-weekend, global
  multiplier, per-category + per-product overrides) — each with a SECURITY DEFINER
  upsert RPC (`set_pos_stock_config` / `set_pos_next_event_plan`), same anon-grant
  posture as `set_pos_daily_target`. Advisor: no new findings.
- **Config is live, threshold 10 is now editable.** `src/pos-stock-settings.ts`
  reads both keys **fail-soft to the Phase-1 defaults**; `getStockForecast` feeds
  the config into the compute so bands/reorder honor it. A **Stock forecast
  settings** panel on the Products page (`stock-settings-form.tsx`) edits the global
  threshold + cover/lead/early-warning via `set_pos_stock_config`.
- **Next-event surge planner** on the Offline forecast: an "event this weekend?"
  check (off → forecasts the next weekend) + an expected-volume **× multiplier**,
  and a per-product **Next event · needs** column — the multiplier pre-fills each
  cell, or type a product's absolute expected units (amber = manually set). Shows
  **"N products won't sustain · restock by <date>"**. Recomputed **client-side** for
  instant what-if; each committed change persists via `set_pos_next_event_plan`
  (actor = signed-in Coop email, Q22).
- **Compute** `src/pos-forecast-compute.ts` gains `effectiveThreshold` (per-SKU),
  `effectiveMultiplier` (category vs global), `nextEventDay` (this vs next weekend),
  and `computeSurge`. **8 new unit tests** (overrides, multiplier resolution,
  weekend roll, shortfall/sustain) — **163 tests green**.
- **Verified on Staging:** config + plan with a per-SKU threshold override, category
  multiplier, and per-product absolute all round-trip in the exact parser shape;
  seed defaults restored after. Typecheck clean, production build compiles
  `/inventory` (4.8 kB) + `/products` (11.1 kB).
- **Deferred:** per-product low-threshold override has a UI-less data path for now
  (RPC + compute support it; the global panel covers the main ask). Add-stock form +
  history + email is Phase 3.

## 2026-09-16 — Stock Forecast (Phase 1): Offline scope on `/inventory` — `feat(inventory)`

First slice of the Stock Forecast feature (full plan + 22 PO decisions in
`../COOP_INTEGRATION_PLAN.md` and the plan artifact). **Dashboard-only, no schema
change** — reads existing `pos_*` data. Landed on `develop`.

- **`/inventory` gains an All / Online / Offline channel toggle.** Default landing
  is **All** (Q8); **Online** keeps the existing marketplace/digest `InventoryTab`
  untouched (Q7); **Offline** is the new forecast. `?channel=offline` deep-links
  straight to it (used by the Offline Sales snapshot).
- **Offline stock forecast** (`components/analyst/inventory-forecast.tsx`): per-SKU
  on-hand, **event-aware** sold/day (÷ distinct selling days, not calendar days),
  **event-day** cover, weekend-snapped run-out, suggested reorder + "reorder by",
  and **Healthy / Low / Out** status (Q16 — Critical dropped). Line + (Freeze-Dried)
  subcategory filter pills mirroring the Products page.
- **Pure engine** `src/pos-forecast-compute.ts` (unit-tested, 11 cases) — the same
  module the low-stock email will reuse in Phase 3. Config (threshold 10, 14-day
  cover, 3-day lead, Fri/Sat/Sun) is constants this phase; Phase 2 makes it
  `pos_settings`-backed.
- **Data layer** `src/pos-forecast-data.ts` reads `pos_stock_movements`
  (`reason='sale'`, trailing 60 days) → velocity; **fail-soft** (any read error
  renders an empty state, never 500s); deterministic mock when the Supabase env is
  unset.
- **Offline Sales page**: the low-signal **"Recently synced"** panel is replaced by
  a **Stock snapshot** (most-urgent SKUs, worst-first, + `18 healthy · N low · N out`
  line) with a **View all →** to `/inventory?channel=offline`.
- **Verified on Staging** against real `pos_stock_movements`: the compute reproduces
  a sane mix (2 out · 2 low · 26 healthy of 30), velocity/cover math matches the
  TypeScript exactly. Typecheck clean, **155 tests green**, production build compiles
  `/inventory` (2.6 kB) and `/offline-sales`.
- **Deferred to later phases:** the surge planner + configurable settings (Phase 2),
  Add-stock form + history + low-stock email (Phase 3), real Online inventory +
  prod promotion (Phase 4). Near-expiry stays deferred (Q13).

## 2026-09-15 — Offline Sales: Pet mix + Events — `feat(offline-sales)`

- **Pet mix card on the Offline Sales home.** New card directly below the KPI row
  showing a 4-way split (Dog / Cat / Both / Untagged) with revenue and order count
  per segment, rendered as a revenue-proportional split bar plus a legend. It reads
  from the same range- and payment-method-filtered orders the KPIs use, so it
  reacts to the method toggle client-side. Colors are deliberately distinct from
  the ochre accent and the payment-method hues (dog = blue, cat = purple,
  both = green, untagged = neutral). Empty/all-zero renders a friendly note.
  Reason: the owner wanted to see which pet drives sales at a glance.
- **Events view + scheduler.** New `/offline-sales/events` page (linked from the
  home header) listing `pos_events` with per-event sales rollups (revenue, orders)
  and a cash reconciliation line (opening float + cash sales = expected till;
  over/short once a closed event's counted cash is recorded). Friendly empty state
  when no events exist. `event_id` (null = normal non-event day) and `pet_type`
  were added to the `pos_orders` read/type; new `getPosEvents()` read and `PosEvent`
  type.
- **Coop event scheduling form** (added later 2026-09-15). "New event" +
  per-event "Edit" open an inline form (name, venue, city, organizer, start/end
  dates, opening cash, note; edit adds status + counted-cash), writing through the
  new `upsertEventAction` / `closeEventAction` server actions over the
  `upsert_pos_event` / `close_pos_event` RPCs. This is the primary way Coop
  schedules a bazaar's dates so the POS auto-detects and tags that day's sales.
  Overlapping date ranges are rejected (the RPC's guard; surfaced as a plain
  "those dates overlap another event" message). Date fields: the whole field
  opens the native picker on click (`showPicker`), and the picker icon follows
  dark mode (`color-scheme`) so it isn't black-on-black.
- **Payment filter shows all methods, only enabled ones filter.** The Offline
  Sales payment dropdown now lists every known method: those with sales in range
  ("enabled") at the top and clickable, the rest greyed, unclickable, and tagged
  "No sales", separated by a divider. New pure helper `paymentMethodOptions`
  (enabled-first, canonical order), unit-tested.
- **Sales over time card no longer stretches empty.** The two-column rows
  (Sales/Top, Recent orders/Recently synced) top-align (`items-start`) so a
  shorter card keeps its natural height instead of stretching to match the taller
  column and leaving dead space below.
- **Offline Sales layout: breathing room + 2-column top.** The event spotlight
  (left) and the daily-goal card (right) now sit side by side in a two-column row
  (stacked on mobile). The event card is a proper vertical tile (status icon +
  "All events" on top, event identity anchored at the bottom) so it fills its
  column height cleanly instead of floating centered. The daily-goal card gets the
  same fill-height treatment (header pinned at top, metrics anchored at the bottom)
  so the two tiles read as a balanced pair. Bumped section rhythm
  throughout (page padding, header, KPI/pet/panel gaps) so the increasingly dense
  page reads more comfortably. The per-event analytics panel also got looser
  spacing (section gaps, KPI cards, legends, top-sellers rows, taller trend).
- **Event spotlight on the Offline Sales home.** Replaced the small "Events"
  button with a banner card that shows the event running today ("Happening now"),
  else the next upcoming one, else an empty "No events scheduled" prompt. The
  whole card links to the Events page. New pure helper `featuredEvent(events,
  todayKey)` (current, else nearest upcoming, else null), unit-tested.
- **Events page: live spotlight + per-event analytics.** The event running today
  floats to the top as a "Happening now" spotlight (ring accent, analytics
  expanded). Every other event card is collapsed to its summary + cash line with
  a "Show analytics" toggle. Analytics per event: headline KPIs (revenue, orders,
  units, avg basket), an aesthetic cumulative-revenue trend line (area chart),
  a payment split, the pet mix, and top sellers. New pure helpers
  `paymentBreakdown` and `eventRevenueSeries` (both exclude voided), unit-tested;
  the panel reuses `computeKpis` / `petMix` / `topProducts` scoped to the event.
  The trend chart now has labelled X ("Order time") and Y ("Cumulative revenue",
  with peso ticks) axes. The cash reconciliation block clarifies that card /
  e-wallet sales settle separately and aren't in the till, so "expected in till"
  (opening + cash-method sales) reads distinctly from total revenue.
- **Per-event day granularity.** Multi-day events get a day toggle on their
  analytics (default "All days", then one pill per event day). The selected day
  scopes every metric: KPIs, trend, payment split, pet mix, and top sellers (by
  the order's Manila day). Single-day events show no toggle. New pure helper
  `datesInRange`, unit-tested. The event header total and cash reconciliation
  stay event-level (opening float is one per-event value).
- **Events in the drawer nav.** Added an "Events" tab under the Overview group,
  right below Offline Sales (both the expanded accordion and the collapsed
  flyout). Active detection split so `/offline-sales` and `/offline-sales/events`
  never both highlight: Offline Sales owns its page + non-events subpaths, Events
  owns the events subtree, so the highlight transfers to Events when opened from
  the Offline Sales "Events" button. The Overview group stays active/open on the
  events page.
- **Data layer + pure helpers.** `petMix(orders)` and `eventRollups(events, orders)`
  added to `pos-sales-compute` (both exclude voided sales); unit-tested (6 new
  cases). Mock path updated: mock orders carry `pet_type`/`event_id` and two
  `MOCK_POS_EVENTS` (one active, one closed) so both features render in mock mode.
  Additive only, no schema changes here (the `pos_events` table, the two new
  `pos_orders` columns, and the `upsert_pos_event`/`close_pos_event` RPCs shipped
  to Staging separately). **Staging only.**

## 2026-09-14 — Offline Sales: Top products + Top bundles share one column — `style(offline-sales)`

- **Merged the standalone full-width "Top bundles" card into the right column**,
  stacked directly under Top products. The overview second row is now cleanly two
  columns: Sales over time (left) and the Top products / Top bundles stack (right).
- **One Revenue/Units toggle drives both.** Lifted the toggle into a shared
  `TopSellersColumn`; switching it re-ranks products and bundles together. In Units
  mode bundles rank by orders (their unit analog: one order == one bundle sold) and
  emphasize the orders figure; in Revenue mode they rank by revenue. No data or
  totals changed, purely layout + the shared control. **Staging only.**

## 2026-09-14 — Offline Sales: bundles show pre-populated on edit (no empty prompt) — `fix(offline-sales)`

- **On first load, the editor shows the order's real content** — two bundles show
  as two, each with its picks already filled, never an empty "Select bundle…"
  prompt. Each `bundle_group` reconstructs as its own bundle (no merging); a group
  with no header is auto-identified by matching its pick quantity to a bundle's
  `pick_count`, and any unattributed premium is defaulted onto the ₱0 bundles (a
  matched bundle takes its list price first, the remainder lands on the first).
- **Custom (unlinked) bundles are now valid and saveable** — a group that matches
  no bundle keeps its picks + an editable price and no longer blocks Save or forces
  a selection. The RPC stores it via a **custom-bundle premium line** (both ids
  null, tied to the group); the `pos_order_items` check constraint was relaxed to
  allow that third line shape. A bundle selector still lets you link it to a real
  bundle to get its rules.
- **Sales always record a bundle header now** (`buildBundleOrderItems`): a
  resolvable Coop id makes a linked header, an unresolvable one a custom premium
  line — so a bundle's price + grouping are never lost to an orphan group again.
- **Staging only — not promoted to prod.**

## 2026-09-14 — Offline Sales: legacy bundle orders edit as bundles — `fix(offline-sales)`

- **A pre-grouping bundle sale now opens as a bundle, not loose ₱0 rows.** When an
  order carries a bundle premium (its total exceeds the entry sum) with ₱0 picks,
  `orderToEntries` folds those picks into a bundle card carrying the premium as its
  price (so it shows ₱570, not ₱0), auto-linked to the bundle whose `pick_count`
  matches the pick quantity. Editing then shows only that bundle's picks, and
  **saving self-heals the order into the proper grouped shape**.
- **Pick options are restricted to the bundle's eligible categories** (already the
  rule for grouped bundles; now applies to folded legacy ones too). Each bundle
  card has a **bundle selector** to link/relink; an unlinked bundle blocks Save
  until you choose which bundle it is.
- Corrected a stale Staging `pick_count` on "Buy Any 4" (was 3) so it enforces and
  auto-matches as 4. **Staging only — not promoted to prod.**

## 2026-09-14 — Offline Sales: bundle-aware order editing — `feat(offline-sales)`

- **Bundles are editable again (correctly).** The Edit action is back on every
  non-voided order, including bundles. The editor shows an order as entries:
  individual items and bundle groups. A "Buy Any N" bundle renders N pick slots
  restricted to its eligible categories with a live `X / N` counter and an
  editable price; a fixed bundle shows its components with an editable price. You
  can add items or add a bundle to any order, and Save is blocked until each
  bundle meets its rule. This supersedes the 2026-09-14 fix that hid Edit for
  bundles.
- **Enforced server-side.** Saving calls the reworked `edit_pos_order`, which
  takes structured entries, checks each bundle's pick_count + pick eligibility,
  re-derives stock FEFO, and recomputes the total (`Σ item totals + Σ bundle
  prices`) — rejecting an invalid or voided order before anything mutates.
- **Reconstruction.** Orders now carry `bundle_group` on their lines; the new
  tested `orderToEntries` rebuilds groups from it (a legacy fixed-bundle header
  becomes a bundle with no picks; orphan picks degrade to loose items). The
  Orders page fetches active bundle definitions + product categories for the
  editor.
- **Schema (Staging, mirrored in `../zoomy-pos/supabase/pos_schema.sql`):**
  `pos_order_items.bundle_group`; `edit_pos_order` takes `p_entries`;
  `apply_pos_order` persists `bundle_group`. **Staging only — not promoted to prod.**

## 2026-09-14 — Offline Sales: don't corrupt bundles on edit + show line subtotals — `fix(offline-sales)`

- **Fix: bundle orders were editable and editing them wiped the bundle price.**
  A "Buy Any N for ₱X" sale records its picks as ₱0 component lines with the ₱X
  premium living only on the order total. The old Edit guard looked for a line
  with no `product_id` (a `bundle_id` line) to spot a bundle, but the POS never
  writes one, so the guard never fired and bundle orders showed an Edit button.
  Editing recomputes the total from the line totals, which zeroed the premium
  (e.g. a ₱570 "Cat Grass Cubes ×4" became ₱0). Now bundles are detected the
  reliable way, `total > Σ product-line totals` (new tested `isBundleOrder`), and
  the Edit action is hidden for them (matching the POS). To change a bundle, void
  it and re-ring.
- **Line subtotals in the edit modal.** Each item row now shows a read-only
  `qty × unit price` subtotal, so a ×2 line at ₱210 visibly reads ₱420 instead of
  looking like it ignored the quantity. The ₱ field stays the editable unit price
  (auto-filled from the catalog on pick).
- **Data repair (Staging):** restored the one bundle order a buggy edit had
  corrupted (back to ₱570 / ×4) and corrected its cat-grass stock.
- **Staging only — not promoted to prod.**

## 2026-09-14 — Offline Sales: unvoid a voided order (Staging only) — `feat(offline-sales)`

- **Voided orders now show an Unvoid action** in the Orders table
  (`/offline-sales/orders`), the inverse of Void. It confirms first, then calls
  the shared `unvoid_pos_order` RPC (restores the order to completed and re-applies
  its inventory FEFO server-side), and revalidates the Orders and Offline Sales
  views so the sale returns to the KPIs, payment-method breakdown, and stock.
- **Online-only.** Rejects an order that isn't voided; errors surface inline.
  Void's confirm copy updated ("You can unvoid it later") now that it's reversible.
- **Schema (Staging, mirrored in `../zoomy-pos/supabase/pos_schema.sql`):** new
  `unvoid_pos_order(text)`; `void_pos_order`'s audit now reverses the full net
  footprint so repeated void↔unvoid cycles stay ledger-consistent.
  **Staging only — not promoted to prod.**

## 2026-09-14 — Offline Sales: edit an order in place (Staging only) — `feat(offline-sales)`

- **The Orders table (`/offline-sales/orders`) now has an Edit action per order.**
  A modal lets you change the payment method, IG handle, and the product lines
  (pick a catalog product, set qty and unit price, add/remove lines) with a live
  running total. Saving calls the shared `edit_pos_order` RPC, which reverses and
  re-applies inventory and recomputes the total server-side, then revalidates the
  Orders and Offline Sales views so KPIs, the payment-method breakdown, and stock
  all reflect the change.
- **Guards mirror the POS:** voided orders show no Edit action (terminal);
  **bundle/component-only orders are not editable** (Edit is hidden when any line
  has a null `product_id`). An order line whose product has since been unlisted
  still shows its product in the picker (labeled "(unlisted)") instead of a blank
  select, so editing it doesn't silently drop the line.
- **Data plumbing:** `PosOrder` gained `client_uuid`, `customer_handle`, and
  `edited_at`; the Orders view surfaces an "edited" marker on changed orders. New
  `editOrderAction` server action + `PosCatalogItem` slim catalog fetched on the
  Orders page.
- **Staging only — not promoted to prod.** The `edit_pos_order` / `void_pos_order`
  schema changes live on Staging Supabase (mirrored in
  `../zoomy-pos/supabase/pos_schema.sql`); prod is unchanged.

## 2026-09-12 — Offline Sales: Manila "Today" fix + payment-method breakdown — `feat(offline-sales)`

- **Fix: "Today" (and the sales chart's day buckets) now use Asia/Manila (UTC+8)**
  instead of UTC. Previously, after Manila midnight the "Today" KPI kept showing
  the previous day's sales until 8 AM (e.g. ₱51,482 while the Daily target, which
  was already Manila-based, showed ₱0). `rangeStart('today')` and `salesByDay` now
  bucket by the Manila calendar day, so the KPIs match the Daily target and how an
  owner thinks of a bazaar day. (`manilaDayStart` moved into `pos-sales-compute`
  and is shared; 7d/30d are rolling windows, effectively unchanged.)
- **New color-coded payment-method dropdown** (top-left of the header, default
  "All payment options"). Picking a method makes the four KPI cards (Revenue /
  Orders / Units / Oversells) show **that method's** numbers. Only methods present
  in the current range are listed. Colors match the transaction badges (Cash green,
  QRPH violet, GCash blue, Maya teal, Card amber, BPI rose, Bank slate).
- **"Sales over time" is now a stacked bar chart by payment method.** Default shows
  every method in full color; selecting one **highlights its segments and greys the
  rest** (still visible). Hovering a day shows a **mini tooltip** with each payment
  option's amount, plus a color legend under the chart. New `orderMethod`,
  `presentMethods`, `salesByDayAndMethod` in `pos-sales-compute`; the breakdown is
  computed client-side from the range's orders so switching is instant.
- Verified: typecheck clean, 118 tests pass (+4), production build green;
  Manila-vs-UTC "today" gap confirmed against Staging (₱51,482 UTC vs ₱0 Manila).

## 2026-09-12 — Top products: sort by revenue or units (pill toggle) — `feat(offline-sales)`

- **Top products can now be ranked by units sold**, not just revenue. A small
  Revenue/Units pill in the panel header toggles the sort instantly (client-side,
  no reload); the active metric's column is emphasized. Both lists are computed
  server-side so "top by units" is the true top 5 by units, not the revenue top 5
  re-ordered. `topProducts` gained a `sortBy` argument; the Bundle deals
  reconciliation row is unaffected by the toggle.
- Verified: typecheck clean, 114 tests pass (+1), production build green.

## 2026-09-11 — Top bundles panel + reads real bundle lines (Phase 5 Surface F, step 3, Staging only) — `feat(offline-sales)`

- **New "Top bundles" panel** on `/offline-sales` — bundles ranked by revenue
  (name, orders, revenue), fed by real `bundle_id` order lines now that the POS
  records them (see the POS changelog, step 2). Appears once bundle sales flow
  through the updated POS; hidden when there are none.
- **Order reads now resolve bundles.** `getPosOrders` / `getPosOrdersPage` select
  `bundle_id` and join `pos_bundles` for the name, so bundle lines show the bundle
  name instead of "Unknown" in the orders list; `PosOrderLine` gained `bundle_id`.
- **Reconciliation is now era-proof.** `bundleSalesSummary` sums itemized revenue
  from **product lines only**, so `bundleRevenue = total − product-line revenue`
  is correct whether bundle money sits on a real bundle line (new sales) or only
  on the order header (pre-fix / offline-retried sales). New `topBundles` compute.
- Pre-fix and offline-retried bundle sales carry no `bundle_id`, so they stay in
  the "Bundle deals" reconciling total but are not listed by name in "Top bundles"
  (documented in the panel's info tip). No backfill.
- Verified: typecheck clean, 113 tests pass (+3), production build green. A mock
  "Buy Any 4" sale was added so the panel renders in mock mode.

## 2026-09-11 — Honest bundle reporting in Top products (Phase 5 Surface F, Staging only) — `feat(offline-sales)`

- **Fixes a misleading "Top products" panel.** A row like "Cat Grass Cubes,
  9 units, ₱850" looked wrong. Root cause (verified on prod, read-only):
  "Buy Any N" bundles are recorded as ₱0 component line items with the bundle
  price sitting only on the order header, so per-product **units** count bundle
  picks while per-product **revenue** (`Σ line_total`) excludes them. The two
  columns were on different bases, and the panel summed to far less than the
  Revenue KPI (on prod, ₱6,300 of a ₱17,130 total; the ₱10,830 gap = 19 bundles).
- **Presentation-only fix (no schema or write-path change, dashboard is
  read-only).** `topProducts` now also reports `bundledUnits` (units from ₱0
  lines), and a new `bundleSalesSummary` reconciles itemized product revenue with
  the KPI (`itemizedRevenue + bundleRevenue = totalRevenue`, by construction).
  The panel now: carries an info tip that the money column is itemized only;
  annotates rows whose units include bundle picks ("N of these units were
  bundled"); and adds a **"Bundle deals"** row plus a reconciliation line so the
  panel ties back to Revenue.
- **Heuristic + scope.** A ₱0 line is treated as a bundle pick (true on prod
  today; genuine freebies would be misattributed until the write path is fixed).
  **Not** backfilling the historical ₱0-component orders, and **rejected**
  splitting a bundle's price across its picks (fabricates a false-precise figure).
  The root-cause POS write-path fix (emit a real `bundle_id` line) and a future
  "Top bundles" panel are deferred follow-ups. Full RCA + sequencing in
  `COOP_INTEGRATION_PLAN.md` ("RCA + FIX" block).
- Verified: typecheck clean, 110 tests pass (+3), production build green, and the
  reconciliation invariant confirmed against live Staging data.

## 2026-09-11 — Gamified daily-target health bar (Phase 5 Surface E, Staging only) — `feat(offline-sales)`

- **New "Daily target" health bar** showing **today's POS revenue vs an owner-set
  peso goal**, with a fill that escalates red → amber → lime → emerald as the day
  closes on the target, a `%`, and a `₱X of ₱Y · ₱Z to go` readout. **Full bar
  (with an inline goal editor)** sits atop `/offline-sales`; a **compact,
  read-only strip** leads the home landing. v1 is progress + color tiers only
  (no milestones, streaks, or levels).
- **"Today" is the Asia/Manila calendar day** (resets at local midnight), computed
  in a new `src/pos-target-compute.ts` module. This is deliberately independent of
  the Offline Sales range tabs, which still use UTC, so the bar and the "Today"
  tab can differ for sales between 00:00 and 08:00 Manila (accepted for v1).
- **Editable target, DB-backed.** New additive `pos_settings` table (key/value) +
  `set_pos_daily_target` RPC on Staging (RLS on, anon-read policy; writes flow
  through the SECURITY DEFINER RPC like every other `pos_*` write). Seeded at
  ₱5,000. `set_pos_daily_target` is the only new schema; the four Coop tables and
  the ten existing `pos_*` tables are untouched. `zoomy-pos/supabase/pos_schema.sql`
  mirrors it. **Not applied to prod.**
- **Fail-soft by construction.** Both page reads wrap the target/progress fetch in
  try/catch → `null` → the bar is simply omitted, so a missing or failing
  `pos_settings` can never 500 a page that otherwise renders (matches the offline
  isolation already used on the home Overview). `pos-sales-compute.ts` and
  `getPosOrders` are reused (not modified); the landing shares the React-cached
  orders fetch, adding no extra query.
- New files: `src/pos-target-types.ts`, `src/pos-target-compute.ts`,
  `src/pos-target.ts`, `src/pos-target-actions.ts`,
  `components/analyst/daily-target-bar.tsx`. Verified: typecheck clean, 107 tests
  pass (+11 for the Manila-day boundary, tiers, and overflow math), production
  build green, and the target read/write round-tripped live against Staging.

## 2026-09-11 — Offline Sales: IG handle, color-coded methods, void + restock — `feat(offline-sales)`

- **IG / furbaby handle** now shows on each transaction (a 🐾 chip) when set.
  Requires the cross-repo change: `pos_orders` gained a `customer_handle`
  column, `apply_pos_order` persists it, and the POS pushes it (see the POS
  changelog). Only appears on sales made *after* that ships — past synced sales
  have none. Remarks were already displayed; both now read clearly.
- **Payment method badges are color-coded** (`paymentMethodBadgeClass`): Cash
  green, QRPH violet, GCash blue, Maya teal, Card amber, BPI rose, Bank slate —
  muted tints, readable in both light and dark themes.
- **Void a sale from Coop** (new `voidOrderAction` → the shared `void_pos_order`
  RPC), with a confirm. **Voiding now restocks**: `void_pos_order` was
  redefined to reverse the sale's FEFO inventory decrements (add each qty back
  to the lot it came from) and log compensating stock movements — idempotent, so
  a re-void never double-restocks. This applies to POS-side voids too, since
  both call the same RPC (previously no void restored stock anywhere).
- Verified end-to-end against Staging in a real browser: a sale decremented
  stock, the in-app Void restored it exactly, and the row flipped to voided.
  `tsc`, 96 tests, and the production build all pass.

## 2026-09-10 (develop only — not yet promoted to staging)

### Product Controls: breathing room in the header and table — `fix(products)`
- The header row (product count + description, "Updated Xs ago" + Refresh +
  New product) had no gap between the two sides — at some viewport widths the
  description text ran right up against "Updated just now". Switched to
  `flex-wrap` with an explicit gap (matching the pattern already used on the
  Offline Sales header), so the two sides always keep a clear gap and wrap
  onto their own line on narrow viewports instead of colliding.
- The 8-column table (SKU/Emoji/Name/Line/Category+Subcategory/Price/Stock/
  Listed) was being squeezed by the page's `max-w-5xl` container: Name wrapped
  onto 3+ lines and the Listed toggle sat flush against the card's right edge
  with no margin. Widened Product Controls (and Bundles below it, kept in
  sync so the two sections still line up) to `max-w-6xl`, gave the table and
  its Name column sensible minimum widths, and added extra right padding on
  the Listed column. At typical desktop widths this now fits with real
  breathing room and no horizontal scroll; on genuinely narrow viewports the
  existing `overflow-x-auto` still scrolls the table horizontally instead of
  squishing columns unreadable. Verified in a real browser at 1897px (no
  scroll, comfortable spacing) and 900px (table correctly scrolls).

### Live Refresh + filters on Product Controls — `feat(products)`
- Product Controls (and the Bundles section below it) previously only showed
  what was loaded on the initial page request — a POS-side edit (reprice,
  stock, listing) wasn't visible until a full browser reload. Added the same
  `RefreshControl` pattern the Offline Sales transactions page already uses:
  a button that calls `router.refresh()` to re-fetch server data in place,
  with an "Updated Xs/mins ago" label. `BundleControls` gained the matching
  `useEffect` re-sync (it was missing one, so a refresh silently wouldn't
  have updated it) so one Refresh button covers both sections.
- Added a filter bar above the Product Controls table: a name/SKU search,
  Category pills (mirroring the POS's own tabs), a Subcategory pill row
  (Freeze Dried only), a Listed/Unlisted status pill, and a stock-range
  popover. Unlike the transactions filter bar (which is URL-param-driven
  because it's server-paginated), this is local component state — the whole
  catalog is already loaded in one request, so narrowing it is a pure
  in-memory filter with no extra round-trip. New `src/pos-product-filter.ts`
  holds the pure filter logic + types (unit tested, 12 new tests) and
  `components/analyst/product-filters.tsx` holds the UI, both following the
  existing `pos-sales-compute.ts` / `transaction-filters.tsx` split.

### QRPH payment label + filter — `feat(offline-sales)`
- Added **QRPH** to `paymentMethodLabel` and `ORDER_METHOD_FILTERS`, matching
  the new POS payment method (a generic QR tap). Old GCash/Maya/Card records
  are unaffected — this only adds a label/filter for the new value going
  forward.

### Chopsticks + ice cube added to the emoji palette — `feat(products)`
- Added 🥢 and 🧊 to `PRODUCT_EMOJIS` in `pos-format.ts`, matching the POS's
  palette (`constants/emoji.ts`).

## 2026-09-09 (develop only — not yet promoted to staging)

### Bundles section on Product Controls — `feat(bundles)`
- Added a **Bundles** component under Product Controls that reads the bundles
  synced from the POS (`pos_bundles`): shows each bundle's emoji (tap-only
  picker), name, type (Buy Any N / Fixed), price, listed toggle, and delete.
  Editing writes to `pos_bundles` (emoji/name/price/active via direct update,
  delete via the shared RPC) so changes mirror back to every POS device.
  Bundle creation stays in the POS. Added `getPosBundles`, `PosBundleRow`, the
  bundle actions, mock bundles, and 🍐 to the emoji palette.

## 2026-09-09

### Emoji picker is tap-only (no typing) — `fix(products)`
- The emoji column and New Product field were plain text inputs — you can't type
  an emoji on a desktop keyboard. Replaced both with a **tap-only picker**
  (`EmojiPicker`): a popover with a curated emoji grid, a live preview, and a
  backspace; tap up to 3. Curated set lives in `pos-format.ts`.

### Product Controls: emoji on create + edit — `feat(products)`
- Product Controls gains an **Emoji** column (editable inline, 1 to 3 emoji) and
  an emoji field on the New Product form. Written directly to the new
  `pos_products.emoji` column (service role). The POS reads it to seed a new
  tile; existing POS emoji edits are preserved on sync.
- Added `clampEmoji` / `parseEmoji` helpers (grapheme-aware, capped at 3) and a
  `setEmojiAction`. `PosProductRow` + reads + mock carry the emoji.

### Design critique follow-ups: edit safety, tile consistency, home & footer — `feat(ui)`
Acting on the Impeccable UI critique (30/40; "authored, not slop") — four of the
five priority fixes (compare-view overload deferred):
- **P0 · Product Controls edit safety.** Price/unlist edits no longer apply
  silently. Each row now flashes a **"Saved"** chip on success, unlisting asks
  for **inline confirmation** first (it hides a product from the POS), an
  **Undo toast** reverses an unlist, and edit **errors anchor under the offending
  row** instead of a single bar at the top of the table. Decision: match the
  repricer's existing reassurance (confirm/undo/guardrails) on the one surface
  that writes to a live catalog.
- **P1 · One canonical metric tile.** Added `components/analyst/metric.tsx`
  (`Metric`, `metricValueClass`, `MetricDelta`) and pointed the six divergent KPI
  dialects (`KpiTile`, `FigureTiles`, `CombinedKpis`, offline `Kpi`, repricer
  `StatCard`, and the home stat) at it, so every value renders in the house serif
  face. Removed the now-dead `Delta` in `sections.tsx`. Fixes the inconsistency
  that dragged heuristic #4 (Consistency) to 2/4.
- **P3 · Home leads with the verdict.** `home-landing.tsx` now opens with the
  real synthesized `digest.headline` (not a generic "Coop Intelligence" panel),
  retired the `animate-ping` live-dot and the `Sparkles` "AI analyst" bullets —
  the only AI-slop signifiers the critique flagged.
- **P3 · Health footer is no longer a text wall.** The trailing 200-word "how
  it's calculated" prose on Business Health is now a collapsed
  **`<details>` disclosure**, so the view resolves on its charts/cards, not a wall
  of caveats. (The other two views' "footers" were already one-liners.)

Verified: `tsc --noEmit` clean, 84 tests pass, Impeccable detector clean on all
changed files. No schema/data changes. Deferred: P2 (channel-compare overload).

### Offline Sales: status (voided) filter — `feat(offline-sales)`
- Added a **Status** filter (All / Completed / Voided) to the transactions bar,
  so you can show voided sales only. Applies server-side alongside the other
  filters (count + rows), URL-driven, and is cleared by "Clear filters".

### Offline Sales: refresh control + last-loaded time — `feat(offline-sales)`
- Added a **Refresh** control on the Offline Sales overview and the orders
  subpage. It re-fetches the server data in place via `router.refresh()` (no
  full page reload, spins while pending) and shows a relative **"Updated …"**
  timestamp of when the data was last loaded (stamped server-side per render).

### Reflect POS voids + remarks — `feat(offline-sales)`
- Read `status` / `remarks` from `pos_orders`. **Voided sales are excluded from
  revenue and every aggregation** (KPIs, daily sales, top products, and the
  offline Business Health / Compare Channels metrics that derive from them).
- Voided orders still appear in the orders list and Recent orders panel, shown
  **struck-through with a "voided" badge**; a POS **remark** renders inline
  under the order.
- **Decision:** a void means the sale didn't count, so it drops out of Coop
  revenue; it stays visible (struck-through) for audit.

### Offline Sales: cap "Recent orders" at 5 — `fix(offline-sales)`
- The "Recent orders" panel on the Offline Sales overview listed up to 12 rows,
  making it very long. Capped it at 5 (the full history is behind "View all").

### Offline Sales: date-range calendar picker — `feat(offline-sales)`
- Replaced the Today/7d/30d date presets with a **date-range calendar popover**
  on the All-transactions list (two-pick inclusive range, future days disabled,
  Apply/Reset). Added a themed `Calendar` primitive.
- **Timezone fix:** picked calendar days convert to absolute instants in the
  viewer's timezone (start-of-day → end-of-day) before hitting the URL, so a
  range matches the local times shown in the list (e.g. a Philippine morning
  sale that is the previous day in UTC). Verified with `TZ=Asia/Manila`.
- **Decision:** custom themed calendar rather than native `<input type=date>`
  (renders unthemed on dark UI) or a date library (unneeded dependency).

## 2026-09-08

### Offline Sales: filter + paginate transactions — `feat(offline-sales)`
- Added a filter bar above the "All transactions" list: payment-method pills
  (All / Cash / GCash / Maya / Card), a date filter, and a **price range**
  popover (two-thumb Base UI slider + min/max inputs).
- Filters live in the URL and apply **server-side to both the count and the row
  query**, so pagination stays correct; the pager preserves active filters.
- **Page size set to 10**, newest first (was 25).
- **Decision:** URL-search-param filters (shareable, refresh-safe) matching the
  existing pill pattern; added a `RangeSlider` primitive on `@base-ui/react`.

### Surface the POS payment method — `feat(offline-sales)`
- Read `payment_method` from `pos_orders` and show a method badge next to each
  transaction on the Offline Sales orders list (null legacy rows read as Cash).
  Depends on the POS-side `pos_orders.payment_method` column (see the POS
  changelog).

## 2026-09-07

### Product controls + navigation — `feat(products)` / `feat(nav)` / `feat(brand)`
- Product controls: editable stock, product-line dropdown, new-product stock
  field, and Category/Subcategory controls (Coop drives the POS tab).
- Navigation: expandable drawer nav with labels; Overview accordion with a
  collapsed-rail flyout submenu and a rest-state chevron affordance; Business
  Health back button; centered rail toggle; snappier interactions.
- Added the Coop favicon.

### Offline reporting (Phase 5) — `feat(offline-reporting)`
- Offline (POS) sales data layer + aggregation helpers; Offline Sales page;
  stock-alerts card; Offline channel card on Overview; Offline as a 4th Business
  Health channel; Offline in the Overview Compare Channels chart (shown by
  default); paginated transactions subpage. Regression-review findings
  addressed; em-dashes removed from UI copy per review.

---

_Earlier history predates this changelog; see the git log._
