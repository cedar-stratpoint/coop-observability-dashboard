# Product page and Restock: one forecast, linked both ways (BUILT, PR to develop)

Date: 2026-12-14 · Status: plan, decisions locked with the owner · Base: gitlab/staging f4602c9e

## Ask

The owner compared Two Way Cake #1 Light at Cubao on two pages and found they disagree:

- Product page (`/stock/TWC01151?store=1`): "Needs 2 counts", Cover "—", forecast "none", and the chart
  stops at Oct (the last count) with Nov to Jan as "forecast", in mid December.
- Restock (`/stock/restock/TWC01151?store=1`, Dec 10 run): 3 · 11 · 10 = 24 last year, 8 on hand,
  safety 10, **Send 26**.

"Let's plan for these changes so it won't be confusing for Justin and his dad. And we are also thinking
of having a deeplink from the Product's page to the Restock's page (that particular product) as navigation
so Justin does not have to switch back and forth. Ensure back navigation is still accurate."

Background: the forecast audit (artifact NbLPrfraaY9LJfGQvyWiJm, Dec 14) scored Restock's rule only.

## What exists today (gitlab/staging f4602c9e)

| | Product page | Restock product page |
|---|---|---|
| Route | `app/stock/[...item]/page.tsx` → `components/analyst/goldline-product-view.tsx` | `app/stock/restock/[...item]/page.tsx` → `components/analyst/goldline-restock-item.tsx` |
| Data | `src/goldline-product-data.ts`, `src/goldline-product.ts` (`buildProductPage`) | `src/goldline-restock-item-data.ts` (`getRestockItem`), `src/goldline-restock-item.ts` |
| Months | 3 months up to the **latest count's month** (`cur = monthOf(latestEnd)`), then 3 after | 12 months before the **run date** (today), then the run window |
| Forecast | `storeMovement` pace from consecutive counts, "shaped by last year" (`goldline-movement.ts`); needs 2 counts | `buildForecastLines` + `buildRecommendations`, the same code as the Restock run; a saved run line wins |
| Order on the button | `verdict.order` = `storeMovement.suggestedOrder` (about a month at the count pace) | Restock's suggested send (or the decided final qty) |
| Status words | Needs 2 counts, Running low, Has enough… (count based) | Restock holds: blank on form, open flag, no sales last year… |
| Back | `BackToList`: Reconcile if opened there, else Inventory (`ReturnLink` keys `reconcile` / `stock`) | `ReturnLink listKey="restock"`: the Restock list, **always**, fallback `/stock/restock?store=` |
| Link to the other page | Verdict card button: "Open in Restock" / "Open Restock to approve N" → `restockItemHref(item, store)` | Hidden under ⋯: "Inventory view" → `/stock/<item>?store=` |

So the deep link Product → Restock already exists. What is wrong around it:
1. The button's N comes from the count engine and can differ from what Restock then shows (Cubao: product page shows no order, Restock 26).
2. Back on the Restock product page ignores that you came from the product page and drops you on the Restock list.
3. Going Restock → product page is buried under ⋯, and the product page's Back then goes to Inventory, not back to Restock.

## Decisions (owner, Dec 14)

1. **One source:** the product page shows Restock's numbers (same engine, same run date, a saved run line wins).
   "Needs 2 counts" goes away on this page; Restock's hold reasons replace it.
2. **Chart:** sold months, then a marked gap, then Restock's window. Today (Dec 14): Jul, Aug, Sep sold (latest
   loaded Watsons months) · Oct, Nov, Dec "Sales not in yet" (the shelf count dot still shows on Oct 9) ·
   Jan, Feb, Mar forecast = last year's same months, the months Restock fills.
3. **Scope:** product page + navigation now. The Inventory board (same count engine: "Needs 2 counts", run-out
   dates, its need column) is phase 2, right after.

## Plan

### P0 · One source of numbers (server, pure)

- `getProductData` also loads Restock's line for today's run: call the same pieces `getRestockItem` uses
  (`forecastWindow(manilaDate(), settings)`, `buildForecastLines`, `buildRecommendations`, saved line override) for
  this item, per store in view. Reuse, don't copy: extract a shared `restockLinesForItem(companyId, item, runDate,
  stores)` from `goldline-restock-item-data.ts` and call it from both pages. Load it in parallel with the sales and
  counts (no waterfall).
- New pure `productPlan(line)` in `src/goldline-product.ts` (unit-tested), from the Restock line only:
  - **Send** = the line's suggested (or decided final) qty; held → no number, with the hold reason in plain words.
  - **Runs out** = the first window month where `itemProjection(...).stockWithout` reaches 0 ("Runs out in Feb if
    nothing is sent"); replaces count-based Cover. "Has enough through Mar" when it never does.
  - **Status pill** from the Restock line: Send today / Send / Has enough / Needs data (hold reason in the hover).
- `goldline-product-verdict.ts` reads `productPlan`, not `storeMovement`. Copy example (Cubao): pill "Send 26",
  heading "Send 26 to Cubao", body "Last year it sold 24 in Jan to Mar. 8 on the shelf (Oct 9 count) runs out in
  Feb." Button: "Open Restock to approve 26"; its hover: "3 + 11 + 10 sold last year, plus 10 for safety, minus 8
  on the shelf." All stores: the button is the quiet "Open in Restock", the per-store table's Send column comes from
  the same lines (`StoreJob`).
- Count-based figures that stay true facts keep showing (on the shelf, last counted, sold per month); only the
  forward-looking numbers switch source.

### P1 · The chart (`buildProductPage` + `goldline-combo-chart.tsx`)

- Anchor on **today** (`manilaDate()`), not `latestEnd`. Three bands:
  1. **Sold:** the latest 3 loaded Watsons months (`loadedMonths`), solid bars as now.
  2. **Not in yet:** months after the latest loaded one up to the current month, as an empty hatched slot labelled
     "Sales not in yet" with a hover ("Watsons sends each month's file after it ends"). The shelf line and count dots
     still plot here (Oct 9 = 8).
  3. **Forecast:** Restock's window months (`window.months`): dashed forecast bar = last year's same month (what
     Restock fills), grey last-year bar beside it in "vs last year", the "If nothing is ordered" dotted line from
     `stockWithout`, and a "With the send" line from `stockWith`.
- Band labels sit over the axis ("Sold", "Not in yet", "Restock covers") so nobody has to infer them.
- When there are no gap months (a file just landed), the band disappears and the chart is 6 months again.
- Phone (390): the chart scrolls inside its card, never the page; month labels stay one line.
- Update `app/stock/[...item]/loading.tsx` skeleton to the new chart shape.

### P2 · Navigation both ways, Back that is right

- **Product → Restock:** keep the verdict button (now with Restock's number). Before navigating, record the trip:
  `leaveList('product', null, href, productLabel)` (product name + store).
- **Restock → Product:** promote "Inventory view" from ⋯ to a visible text link beside the title: "Product page",
  with a hover ("Sales, shelf and forecast for this product"). It records `leaveList('restock-item', …)`.
- **Back, both pages:** one shared `useCameFrom(keys, detailPath)` in `back-nav.tsx` that picks the freshest
  remembered origin whose `to` is this page (the same rule `cameFrom` uses), then renders `NamedReturnLink`:
  - Restock product page: came from the product page → "Back to #1 Light"; else from the Restock list → "Back to
    Restock" (today's behaviour); else (deep link) → `/stock/restock?store=`.
  - Product page: came from Restock's product page → "Back to Restock"; else Reconcile; else Inventory (today).
- **No ping-pong:** following "Product page" on a Restock page you reached from that product page is a Back (step
  back in history), not a new push; same the other way. `ReturnLink` already steps back when the target is the
  previous history entry, so one press is one step and the browser's own Back agrees.
- **Store follows you:** both links carry `?store=`. If the store was changed on the page you're leaving, the link
  and Back go to that store (Back keeps the remembered page, with the current store swapped in).
- **Preview date:** `?asOf=` stays on the Restock side only; the product page always shows today's run.

### P3 · Tests and checks

- Unit: `productPlan` (send, held, has enough, runs out month), the chart bands (gap present and absent, Dec 14 and a
  day after a file lands), `useCameFrom` freshest-origin rule, `restockLinesForItem` matches `getRestockItem` lines.
- **Same number check:** for every store × item in the Dec 10 staging run, the product page's Send equals the Restock
  page's Send (a test over fixtures, plus one manual spot check: Cubao TWC01151 = 26).
- **Navigation matrix** (desktop + 390 phone, light + dark):
  1. Inventory → product → Open Restock → Back → product (one press) → Back → Inventory, row marked.
  2. Restock list → Restock product → Product page → Back → Restock product → Back → Restock list, row marked.
  3. Product → Restock → change store → Back → product page for the new store.
  4. Deep link to Restock product page: Back → Restock list.
  5. Deep link to product page: Back → Inventory.
  6. Product → Restock → Product page link → is one Back step, history doesn't grow.
  7. Browser Back and Forward through all of the above match our Back links.
  8. Reconcile → product → Restock → Back → Back lands on Reconcile as left.
- Coop design pre-ship checklist (coop-design skill), screenshots 1440 dark, 1440 light, 390 dark; skeleton side by
  side with the page; no dashes in copy.

## Phase 2 (next, not in this plan)

Inventory board (`goldline-inventory-board.tsx`, `goldline-supply.ts`): its status pills ("Needs 2 counts"), run-out
dates and need column move to the same Restock lines, so Inventory, product page and Restock show one number.
Overview / Action feed figures that read `storeMovement` get checked in the same pass.

## Not changing

- Restock's rule itself. The audit's recommended rule (product total from last year, split by each store's last 3
  months) is a separate decision; because the product page reuses Restock's engine, it would follow automatically.
- Restock's approve flow, holds and saved decisions.

## Files

`src/goldline-restock-item-data.ts` (extract `restockLinesForItem`), `src/goldline-product-data.ts`,
`src/goldline-product.ts`, `src/goldline-product-verdict.ts`, `components/analyst/goldline-product-view.tsx`,
`components/analyst/goldline-combo-chart.tsx`, `components/analyst/goldline-restock-item.tsx`,
`components/analyst/back-nav.tsx` (+ `src/back-nav.ts`), `app/stock/[...item]/loading.tsx`, tests beside each.

## Outcome

Built Dec 14 on `feat/product-restock-one-source` (off develop e182f27e), PR to develop. P0 to P3 shipped as planned.

Changed from the plan:
- No `restockLinesForItem` extraction: `getRestockItem` already returns every store's line, the window and the saved run,
  so the product page route calls it directly (store = all, today's run) in parallel with `getProductData`. Restock's
  pure helpers (`itemProjection`, `itemTotals`, `sendOf`) do the projection, so nothing is copied.
- Back on Restock's product page names the product ("← Two Way Cake (21 Grams) · #1 Light") rather than "Back to …",
  matching the page's existing "← Restock" / "← Inventory" style.
- `TodoChip` now passes `onClick` to its link (By store's Send chips record the trip).
- The forecast bars keep Restock's "~" so both pages read the same.

Verified on Staging data at 1440 and 390: Cubao TWC01151 reads Send 26 on both pages (24 + 10 − 8); all-stores names
"Cubao needs 26" and By store shows Restock's states. Navigation matrix: 1, 2, 3 (store change), 4, 5, 6, 7 passed by
script (history length stays put on the bounce); 8 (Reconcile → product → Restock → Back → Back) follows the same
freshest-trip rule and is covered by the unit test, not clicked through.

Left: phase 2 (Inventory board on Restock's lines); all-stores shelf line mixes every store's count with Restock's
ready-only projection (as on Restock's own page); Restock's rule ignores sales between the last count and the run
(a rule question, not this change).
