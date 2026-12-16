# Approve when the math works · chain-wide prices · SKU matching (Dec 16)

Source: Syl's Taska meeting "Nichido Coop feedback from Justin and forecasting MVP" (Dec 14, 7430783d), items 1 to 3
of the follow-up list. Earlier proposal: `docs/scoping/nichido-feedback-2026-12-11/` (Today vs Proposed, artifact
GXRkT39wh4RayW8dKBYz1L, no ticks recorded). Numbers below are from Nichido Staging, which equals Prod since the Dec 15
refresh.

## Decisions (owner, Dec 16)

| # | Question | Decision |
|---|---|---|
| 1a | A low-confidence row that adds up | Clear it only when its group's paper total also matches (pieces × price = written amount, to ₱1) |
| 1b | Who commits a page that passes every check | Justin, one click ("Approve"); ready pages of a scan can be approved together |
| 1c | Paper TOTAL for "Ready" | Teach the reader to read the TOTAL box; a typed TOTAL still wins |
| 2a | Confirming a band price | Applies to every open form of the same chain for that product group, and is remembered for future forms until the paper shows a different price |
| 2b | Picking the printed price instead | Also applied chain-wide. Scope is the store's **chain** (Watsons today; Robinsons and others later), never across chains |
| 3 | Tattoo Effect Eyeliner Pen | Fix the matcher only; the Nov 10 scan links are not applied to prod |

## What the data says

**Row math.** Ending = Stockroom + Drawer + Selling area. Delivery is not part of it: of 659 committed rows with a
delivery, 637 match the three-count sum and 1 matches with delivery added. (Justin said "plus delivery"; the forms say
otherwise. The reader prompt already says so.)

**Item 1, on the 37 pages waiting (2,111 rows):** 114 rows are flagged for low confidence; 70 add up; 51 add up AND
their group total matches exactly, so 51 flags clear. No confident row fails its sum (0 of about 2,000).

**How safe, from past commits (corrections log):**

| Rule | Rows | Ending really misread | Rate |
|---|---|---|---|
| Adds up | 81 | 7 | 8.6% |
| Adds up + group total matches (chosen) | 130 | 6 | 4.6% |

The rest of the edits on these rows were harmless to stock: Drawer and Selling area swapped (Ending unchanged, 6) or
the reviewer copied the BA's own wrong total (3). The 6 real misreads are errors that cancel inside one group
(+2, +6, −8 on three shades). Recommendation inside this decision: show cleared rows as "Adds up" in All rows, so a
glance can still catch them; never hide them.

**Item 2:** 65 open band-price flags across 13 product groups (Lip and Cheek Tint ₱125 → ₱99 on 10 forms; Stylo
Eyeliner ₱248 → ₱199 on 10; Length & Curl ₱198 → ₱158.40 on 6). Past picks were the same per product from Sep 1 to
Oct 1, except one form that kept ₱248. Paper prices implied by a total are rounded (₱213 vs ₱213.75), so "same price"
means within ₱1.

**Item 3:** not a spelling problem. Watsons' "NICHIDO 24HR TATTOO EFFCT EYELINER PEN B" (39003347) scores about 0.9
against 24HRTEEP (the matcher already reads EFFCT as Effect, and 24 matches). It has no suggestion because the matcher
runs only when a Watsons sales file is uploaded (last run Oct 27) and 24HRTEEP joined the catalog after. 62 unlinked
Watsons SKUs have no suggestion at all.

## Touch points and regression risks (checked Dec 16, develop 0db0645e)

**Item 1, flags that add up**
- The flag rule lives in two places: `flaggedRowIndexes` (`src/band-prices.ts`, server) and the review screen's own
  `flagged` (`upload-review.tsx`, which also counts reader notes). The server one feeds the scan board's "N to check"
  (`goldline-data.ts`), the Per file / batch review (`batch-review.tsx`), server-scan progress and Commit all's verdict
  (`app/uploads/actions.ts`, `src/upload-batch.ts`), and the read logs (`goldline-read-pipeline.ts`). → Put the
  math-clear rule in `flaggedRowIndexes` once and use it everywhere, so no screen disagrees. **Exception:** the read
  logs keep counting the reader's own flags (they feed the OCR accuracy audits); log the cleared count beside it.
- Commit all: a form with no flags is "ready" for one-click bulk commit. Fewer flags means more forms become ready
  there, under a looser rule than P3's "Ready" (no TOTAL or group check). → Commit all uses the same
  `pageReadiness` as P3, so there is one meaning of ready.
- Flags hub: reader marks ("Hard to read", only written where `GOLDLINE_READ_MARKS` is on: Staging yes, prod no) on a
  row the screen clears would still count in the drawer's red Flags number. → Treat them as handled ("Coop checked:
  adds up") in `handledHow`, so the hub, the drawer and Overview's Needs you agree.
- The server never blocks a commit on open flags (only the screen does), so nothing server-side breaks.
- Restock's "Open flag" holds come from Coop's checks on committed counts (`flags` table), not review flags: not
  affected.
- Measurement blind spot: the corrections log (how we measure the reader) only sees rows a person touched. → Stamp
  "cleared by math" in the commit's correction detail so cleared rows can be sampled later.

**Item 2, chain prices**
- Both pickers (single page and Per file / batch) call `setBandPricesAction`, so the chain apply goes server-side
  there and covers both. Only `needs_review` forms are touched; committed ones never.
- Each touched form needs its band price mark cleared (`setBandMarkStatus`), or Flags' red "Prices to pick" and the
  drawer count stay up; then `revalidateTag(gl-flags)`.
- Commit prices rows from the bands saved on the page (`stampPickedPrices`), so a price applied while someone has that
  form open is still used at commit; their screen catches up on reload. Inventory value moves with it, as intended.
- Remembered prices for new scans: apply in `syncBandMarks`, which every read path (inline, batch, reused) already
  calls, so no path is missed.

**Item 2b, the reader reads TOTAL**
- Replies are strict JSON schemas (`additionalProperties: false`): `paper_total` must be added to the schema of each
  path that's live, not just the prompt: template-anchored P1 (already reads per-group `family_totals`; TOTAL is one
  more field) and the standard/Legacy prompt (`buildSystemPrompt`, which today says "Skip the bottom TOTAL row").
- Read reuse is keyed on model + deployed commit, so no old read is handed back after the change.
- It's an OCR change: re-read a test scan on Staging before and after (rows still right, TOTAL right) and add the
  row to the OCR cost plan's §07 matrix (artifact Yb6HGA1dmbC3PPmbJSf25a), with cost split read vs row positions.

**Item 3, SKU matching**
- No screen creates products: they come from scripts or SQL; the app only retires, restores or hides them. So "match
  when a product is added" has no hook. → Instead: SKU linking fills in a suggestion, read-only, for an unlinked
  SKU that has none (nothing written until a person approves), and a one-time catch-up run handles today's gaps.
- The full matcher already re-runs on every Watsons upload and every turned-down suggestion (`relinkWatsons`), and
  auto-links high pairs. A scoring change (the typo rule) therefore takes effect on all SKUs at the next turn-down.
  → Dry-run the whole matcher before and after on Staging data; ship only if no existing link or suggestion moves
  except the intended ones.
- Automatic links aren't written to `sku_decision_log` one by one, so they don't show in Activity or Undo. → The
  catch-up run records each link ("Coop match") so it can be undone.
- A new link moves that SKU's Watsons sales onto the product: Reconcile, Restock suggestions (next run) and the
  product page change for it. Intended; say so in the release note.

## Plan

### P1 · Rows that add up (item 1a)
- `src/review-math.ts` (pure, tested): `rowAddsUp(row)` (three counts = Ending; Legacy deducted model as in
  `rowMathOff`), `groupTotalMatches(band, price)` (|amount − pieces × price| ≤ ₱1 at the picked, printed or offered
  price), `clearedByMath(rows, bands)`.
- `upload-review.tsx` flagged rows: a row flagged only for low confidence (no O/S, no reader note, no open band price)
  and `clearedByMath` is not a flag. It shows in All rows with an "Adds up" chip; hover: "Stockroom 4 + Drawer 8 +
  Selling 5 = 17, and the group's ₱19,504 = 53 × ₱368." The Needs review count drops by those rows; a quiet line says
  "Coop checked 12 rows that add up."
- A row whose band is answered later (a price pick) is re-checked at the picked price.

### P2 · Reader reads the TOTAL (item 1c)
- Prompts (V1/V2 manifest, Legacy, anchored paths in `src/goldline-extract.ts`): instead of "Skip the bottom TOTAL
  row", return it as `paper_total` (a top-level number, not a row). No extra request, so no extra cost per page.
- Stored on the extraction beside the reviewer's `form_total`; the typed one wins when both exist. The totals check
  (`goldline-total-check.ts`) and the "Paper TOTAL" field show the read value as a suggestion the reviewer can change.
- Pages read before this keep needing a typed TOTAL (no re-read).

### P3 · Page "Ready" + one-click Approve (item 1b)
- `pageReadiness(...)` (pure): every row adds up or is answered; every group total matches; paper TOTAL matches
  Coop's total (₱1); store, period and BA set; no open flag or price. Returns ready, or the misses in plain words.
- Review page: four checks in one strip (Rows · Groups · TOTAL · Nothing open), each green or pointing at its miss
  ("Show"); when all pass, the main button is "Approve page" (the existing commit).
- Scan board: "N ready" pill and one "Approve N ready pages" button, with working state, a landing, and the commit
  handoff per page (reuse Commit all's server path, limited to ready pages). Commit all's own "ready" switches to
  `pageReadiness`, so there's one meaning of ready.

### P4 · Chain prices (item 2)
- SQL (Nichido Staging first, additive): `chain_band_prices` (company_id, chain, band_group, paper_price,
  price, printed_price, decided_by, decided_at, source_upload_id), PK (company_id, chain, band_group, paper_price).
  `chain` from `stores.chain`, so Robinsons works the day its stores exist.
- Picking a band price (offered or printed) on a form saves the answer for that chain, group and paper price, then
  answers the same band on every open form whose store is in that chain and whose paper points at that price (within
  ₱1). Each answer is marked `use_source: 'chain'` so it can be told apart and undone.
- Toast: "₱99 for Lip and Cheek Tint, applied to 9 more Watsons forms" with Undo (removes the remembered answer and the
  chain-applied picks). Rows answered this way show "Watsons price, confirmed by Justin Dec 16".
- New scans: after the read, bands whose paper price has a remembered answer for the store's chain are answered
  automatically. A different paper price for the same product still asks.

### P5 · SKU matching (item 3)
- Fill gaps, read-only: on SKU linking, an unlinked, undismissed SKU with no suggestion gets one computed on the fly
  (same scorer); approving it is the normal Approve. Nothing is written on page load.
- Typo on our side: a catalog word one letter off from the Watsons word (5+ letters) scores 0.75. Watsons-side
  squeezing is already handled. Dry run before/after on Staging data; no existing link or suggestion may move.
- One-time catch-up run (dry run first, list the changes): suggestions for the 62 SKUs with none, auto-link at high
  tier (the Tattoo pen among them), each link logged in `sku_decision_log` for Undo. On prod it writes links, so it
  waits for the owner's OK at release.

### P6 · Ship
- Tests: `review-math`, `pageReadiness`, chain price apply/undo, matcher (typo, incremental, no reshuffle).
- Screenshots 1512 / 1366 / 390, light and dark; CHANGELOG, DESIGN.md if a new pattern, registry rows.
- develop → staging (SQL on Nichido Staging) → prod only when asked (SQL on Nichido prod + the matcher catch-up).

## Order

P1 and P5 need no SQL and land first; P4 needs the new table; P2 changes the reader, so it goes out with a re-read of
one test scan on Staging; P3 needs P1 and P2.

## Outcome

Built Dec 16 on `feat/approve-math-chain-price` (owner: "until staging"; Staging holds Prod's data).

- P1 rows that add up: as planned, one rule in `flaggedRowIndexes`. Read logs keep the reader count; the uploader's
  response uses the new one. Checked locally on Staging page d18638bc (Scan2026-11-20_114605 p19): 11 rows checked
  by Coop, Needs review 5; Icy Pout band 63 pcs x ₱285 = ₱17,955 as on paper. No stamp added for later audits: the
  cleared rows can be recomputed from the saved read.
- P5 SKU matching: changed from the plan. No screen creates products, so no "on catalog change" hook and no
  read-only gap fill (Approve needs a saved suggestion). Instead: typo rule (dry run: 0 links, 0 suggestions move),
  `relink-dry-run.ts`, and `relink-catch-up.ts`, applied on Staging: 19 logged links incl. the Tattoo pen. These are
  the Sept scan's products; on prod the next upload or turn-down would make the same 19 links unlogged.
- P4 chain prices: as planned; p21 on Nichido Staging. A form with no store yet takes the company's only chain.
- P2 TOTAL: all three reader paths (template-anchored, standard, Legacy); not yet re-read on Staging (after deploy).
- P3 Ready + Approve: page level as planned. Commit all left alone (see Touch points: it can't turn ready with a group
  off). Scan-wide "approve all ready pages" is a follow-up (pages 2 to 5 get their store during review).
- Left: re-read one test scan on Staging after deploy (TOTAL read, rows unchanged) and add it to the OCR cost plan's
  §07 matrix; prod only when asked (p21 SQL, the catch-up run with --prod).
