# Review screen fixes + lead the user through the steps (Dec 15)

Source: Syl's Taska meeting "Nichido Coop feedback from Justin and forecasting MVP" (Dec 14,
7430783d). Justin used Coop for the first time while Syl watched. Owner (Dec 15): do the UI fixes
first, starting with these two.

## What Justin hit

1. **No approve button.** "walang approve button ... 10, 6 ok that's correct". The row's
   "Looks right" is in the table's last column, on the right, and was off screen.
2. **Left drawer doesn't scroll**, and collapsing it with the arrow didn't help.
3. **"Try again" on the scan doesn't work.** The scan showed "Showing the plain file: it may be
   upside down." Try again and Ctrl R left it the same, on Syl's machine too.
4. **Can't drag the scan / can't see its edge.** Follows from 3: the plain-file fallback is the
   browser's own PDF viewer in an iframe, so there's no pan, no row pointer and no upright turn.
5. **Didn't know what comes after review.** "If you hadn't told me, Lance, I would not know."
   Wanted order: Upload › SKU linking › Reconcile › Flags.

## Causes found in code (develop a33cc23c)

- 1: `review-rows.tsx` wraps the table in `overflow-x-clip` (so the heading row can pin), inside a
  card that is also `overflow-clip`. Beside the scan pane (`lg:w-[40%]`) and the expanded rail
  (w-56), the table is wider than its pane, and the right columns (Conf., Looks right) are
  clipped, not scrollable. The phone card layout only switches by window width (`md:`), not by
  the pane's width.
- 2: the rail (`dashboard-shell.tsx`) is `h-[calc(100vh-3.5rem)]` with no `overflow-y-auto`, so
  on a short laptop screen the lower tabs are cut off.
- 3: `scan-page-viewer.tsx` falls back when pdf.js throws or stalls for 20s, and swallows the
  error (`catch {}`).

## P0 findings (staging, Dec 15, Chrome 158, 1512×857, rail expanded, v2 page 08af1ff6)

- **Scan: the real cause.** `/pdf.worker.min.mjs` is served as the app's HTML 404 page (status
  200), so pdf.js logs "Setting up fake worker", can't load it either, and falls back to the plain
  file every time. Try again can never help. Not the browser (Chrome 158 has
  `Promise.withResolvers`) and not the network. Every file in `public/` that the sign-in
  middleware runs on comes back the same way: `/form-versions/*.jpg` (the form-version reference
  images) are broken too. Files the middleware matcher skips (`sw.js`, `icon.svg`) are served.
  So in the prebuilt GitLab deploys, a static file behind the middleware isn't found. Same
  middleware on prod (coop-cedar answers 307 to sign-in like staging), which matches Justin's
  and Syl's experience.
  Fix: let the middleware skip static files (`pdf.worker.min.mjs`, `form-versions/`, or any path
  with a file extension). None of them hold data: the worker is pdf.js, the images are blank
  forms already in this public repo. Then check the fallback is gone on staging, and add a CI
  smoke check that `/pdf.worker.min.mjs` returns JavaScript.
- **Approve button.** The table is 817px in a 692px pane: 125px clipped, at 1512 wide. Item
  column 344px; counts 64+82+64+64+64; Conf. 52; Decision 82. The Item column can't shrink
  because the product line is `truncate max-w-[16rem]`: a no-wrap 16rem line sets the column's
  minimum width. Removing that floor alone lets the table fit at 1512; at 1366 the pane is about
  590px, so the other trims (and stacking as the last resort) are still needed.
- **Drawer.** Content ends 493px into the rail (plus 72px kept for the Ask coop button), so it
  needs a viewport about 620px tall with More closed and about 800px with More open. A
  1366×768 laptop with browser bars (about 650px), or at 125% scaling (about 520px), cuts it off.

## Decisions (owner, Dec 15)

- **Rows stack when narrow.** Measure the rows pane, not the window: when the full table doesn't
  fit, every row becomes the labelled card the phone already uses, with Looks right under the
  counts. Nothing is ever cut off.
- **Next-step card + drawer order.** Reorder the drawer's Check section to SKU linking,
  Reconcile, Flags. When a page's to-do reaches 0, its one main button is the next job.
- **Reconcile always says "Next: Flags".** Reconcile is for looking, so it gets no count of its
  own.
- **Reproduce on staging only** (Staging holds Prod's data since Dec 15). No prod browsing.

## Plan

### P0 · Reproduce and measure (staging, view only) · DONE Dec 15, see findings above
- Open the page Justin looked at (Bronze Glow Gorgeous Eye Pencil, GEP09x, "Four bands on this
  page are priced differently"), found by query on Nichido Staging.
- Width: 1280, 1366 and 1536 wide (and 1366 at 125% Windows scaling ≈ 1093), rail expanded and
  collapsed, for V1, V2 and Legacy pages. Record where Looks right is clipped.
- Scan: throttle to Slow 4G; then delete `Promise.withResolvers` before load to mimic an old
  browser. Record which one gives the plain-file fallback.
- Ask Syl which browser and version Syl and Justin use (Help › About).

### P1 · Review screen
- **1a Rows fit their pane** (`review-rows.tsx`). **Never a sideways scroll** (owner, Dec 15,
  screenshot: "I don't want it to be scrollable as that might be a UI/UX problem"). On the
  owner's screen only the last ~40px of Looks right was clipped, so first make the table fit:
  the Item column wraps at a capped width (name and "could be" note on their own lines), the
  count inputs and gaps tighten, and Conf. and Looks right share one cell. Then, only if it
  still doesn't fit, stack. Draw the table while it fits. A ResizeObserver
  compares the table's width to the pane's; when it overflows, switch to the existing `card`
  layout, and switch back only when the pane is wider than the width the table needed (no
  flicker loop). Works for every form version without a hard-coded breakpoint. The Needs review
  view and All rows both follow it. The sticky heading still pins in table mode.
- **1b Drawer scrolls** (`dashboard-shell.tsx`). The tabs scroll inside the rail; the
  collapse arrow and Settings stay fixed outside the scroll area so they're never clipped. Check
  the collapsed rail's flyouts (Overview, More): they overflow into the page today and a scroll
  box would clip them, so position them against the viewport.
- **1c Scan loads, or says why.** Main fix is the middleware matcher (see P0). Then, in
  `scan-page-viewer.tsx`:
  - Keep the error: show a plain reason in the fallback strip and log it (console + a small
    server log) so the next case is diagnosable.
  - Try again shows working ("Loading the scan…", the existing progress), refetches with a fresh
    link, and lands. After a second failure: calm amber note with what to do ("This browser
    can't turn the page upright. Open it in Chrome, or use Open to see the file").
- 4 (drag, edge) is fixed by 1c: the canvas viewer has pan, zoom and the row pointer.

### P2 · Lead the user through the steps
- **2a Drawer order.** Check section: SKU linking, Reconcile, Flags (was Flags, Reconcile, SKU
  linking). Counts and colours unchanged.
- **2b `nextStep(from, badges)`** (new pure function, `src/goldline-flow.ts`, unit-tested):
  the order is Uploads › SKU linking › Reconcile › Flags › Inventory. From a page, the next step
  is the first later one with work; Reconcile always counts as having work. Numbers come from
  `NavBadges` (`src/goldline-nav-badges.ts`), the same source as the drawer counts.

  | On | Shows the next-step button when | Button |
  |---|---|---|
  | Uploads | 0 pages to review | Next: link 12 SKUs (or Next: Reconcile) |
  | SKU linking | 0 to link | Next: Reconcile |
  | Reconcile | always | Next: Flags · 23 to do (or Next: Inventory) |
  | Flags | To do is 0 | Next: Inventory |

- **2c `NextStepButton`** (shared, in `PageHeader`'s action slot): a filled button in the next
  page's job colour with a hover line saying what's there ("12 Watsons SKUs to link. Opens SKU
  linking."). Optimistic navigation with `startStepNav` so the next page's skeleton shows at
  once. When the page still has work, no button (the page's own job is the main one).
- **2d End of review.** The "Every page of this scan is filed" landing after the last commit
  carries the same next step, so Justin goes straight from his last page to SKU linking.

### P3 · Ship
- Tests: `nextStep` cases; design guard; typecheck.
- Screenshots: 1440 light and dark, 1280 and 1093 with the scan open (Looks right visible),
  390 dark; drawer on a 1366×768 screen; scan fallback with the reason.
- CHANGELOG + feature registry row; owner corrections log (stack rows by pane width, drawer
  must scroll).
- PR to develop, then staging. Prod only when asked.

## Outcome

Built Dec 15 on `fix/review-screen-and-next-step` (owner: "merge it until staging").

- Scan: middleware matcher skips `pdf.worker.min.mjs` and `form-versions/`; `next start` serves the worker as
  JavaScript with no sign-in while pages still 307. The fallback strip says why it failed. The polyfill and stall
  changes in the plan weren't needed (P0 showed neither was the cause).
- Rows: product line no longer floors the Item column, row buttons wrap, Conf. + Looks right share a column. Measured
  locally against Nichido Staging, drawer open: table fits at 1512 (692px pane, was 817px of table) and 1440; stacks
  to cards at 1366, 1280 and 1100 (Item column would be under 200px), and back again when wider. Changed from the
  plan: also stack when the Item column would drop under 200px, since at 1366 a fitting table wrapped every note
  into tall rows and the cards read better.
- Drawer: tabs scroll inside the rail (checked by capping it at 380px: 476px of tabs scroll in 292px, toggle in view);
  collapsed flyouts are fixed beside their icon.
- Next step: `src/goldline-flow.ts` + `NextStep` on Uploads, SKU linking, Reconcile, Flags; drawer order SKU
  linking, Reconcile, Flags; scan-filed card's main button follows the flow (its "Next: Decide on Restock" link was
  replaced). Shell exposes its counts as `NavBadgesContext` and refetches on `refreshNavBadges()`.
- Staging check after the first deploy (7ff5ec5): signed-out worker URL returned JS, but signed-in browsers still
  got the 404 page from the service worker's precache (Serwist precached all of `public/`, fetched with the cookie
  while the middleware covered it; same revision every deploy). Follow-up: `globPublicPatterns: []` + versioned
  `workerSrc`. A `?v=` fetch from the signed-in tab already returned the 1.3 MB worker.
