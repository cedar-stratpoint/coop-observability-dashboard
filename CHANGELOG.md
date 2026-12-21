# Changelog — Coop Dashboard

Notable changes to the Coop / BrandOS dashboard (`zoomy-observability-dashboard`).
The POS app has its own changelog in `../zoomy-pos/CHANGELOG.md`.

Conventions: work flows `feature → develop → staging` (never `main` without
sign-off); Conventional Commits; commits carry `Co-Authored-By: Claude` +
a `Claude-Session` trailer. Reads the shared Coop Supabase (Staging on the
`*-staging` deploy; PROD is the co-worker's project).

## Unreleased — Event leads redesign: summary bars, two-line rows, Mark menu, Lead details, remove a wrong Customer tag (Dec 21)

Syl feedback (RET-30 to RET-34), on the Event leads page (`/customers/leads`). No SQL. Version bump at release (next minor after v1.54.0).

- **Summary band (RET-30):** a band at the top of the list. The headline "N of M still to contact" is a figure, not a button. Under it, the **Outreach** bars (Collected, Contacted, Replied, Customer) each filter the table on click and show pressed while their view is on; the **Can reach by** bars (Instagram, Email, Mobile) are read-only. **Decision:** "Leads per order" is dropped, because on this page it was always "—" (orders = 0). **Decision:** Replied = ever replied (not only the latest status). **Decision:** still to contact = the "Not contacted yet" toggle count exactly, Customer-only leads included, so the two numbers always match. Contacted / Replied / Customer change the Status view only; Collected clears every filter. **Why:** the quick toggles are locked, so the summary follows them; Unknown leads are not counted, so the number can be smaller than total minus contacted.
- **Two-line rows (RET-31):** the wide desktop table (one long line per lead, a column per field) becomes seven fixed columns with a two-line Lead cell (name with its chips, then the @handle or "No handle" with ✎) and a two-line Contact cell (email, then mobile; each copies on click, "—" when missing). Every row is one height. The phone keeps its card, now with the same Lead and Contact lines as 44px tap targets; it shows only the contact lines it has, or one muted "No email or mobile" line. **Decision:** the name and the @handle still open Instagram. **Decision:** Pet, Website order since spin and Bought at booth leave the row (and the card's "Website:" line goes too); they live in Lead details. **Why:** more leads per screen and one x per control column.
- **Row actions (RET-32):** each row ends in Open IG (or Email when there is no handle) · **Mark ▾** · **⋯**. Mark ▾ is a new row menu holding Wrong IG, Private IG and Mark as customer / Remove customer tag, an unavailable mark disabled with its reason. ⋯ is a new row menu: Copy email, Copy mobile, Edit (or Add) handle, Details. The old Fix handle dialog is replaced by a ✎ popover beside the handle (also from ⋯), whose save toast has Undo. **Decision:** the status chip is unchanged and still opens the Log dialog (locked). **Why:** the loose mark buttons become one menu; fewer controls per row.
- **Shared menu tap size:** `MENU_ITEM` (`components/analyst/table-parts.tsx`) is now `max-md:min-h-11`, so every row menu item is a 44px tap target on the phone. This is shared: it changes every `RowMenu` in the app (Goldline, uploads, inventory, reports, admin users), not just Event leads.
- **Lead details (RET-33):** a new modal from ⋯ › Details with the logged-by-team history (a fixed-height scroll list; a failed delete says so) and a field grid: Pet, Prize & event, Website order since spin, Collected at (source and what they bought at the booth), and an inline Fix handle (no title, no Cancel, Esc closes the dialog; it confirms "Handle saved." with no Undo toast). **Decision:** Pet, Website order, Bought at booth and "was @old" moved here, out of the row. **Decision:** a prize that is not a website voucher reads "Not a website voucher", not "Unknown"; "Shopify could not be read through the CRM" shows only when the CRM orders read failed. **Why:** they were noise on every row; they stay one click away. The shared dialog hook now takes an explicit return-focus target and handles Escape in the capture phase.
- **Remove a wrong Customer tag (RET-34):** a Customer mark may be removed by anyone; every other log stays delete-own. **Decision:** removing the tag deletes every row that makes it (including rows seen through a linked website customer), and the toast names the person. Undo re-creates the mark (original PH day, noon PH), authored by whoever pressed Undo, not the original author. **Decision:** where `customer_links` is not applied yet (missing table, PGRST205 / 42P01), the links read as none and the tag is removed by the lead's own keys; any other failed links read still refuses (fail closed). **Why:** a wrong tag must be fixable by the team without asking the author; the server delete always filters `outcome = 'customer'`, so no other log is reachable.
- **Follow-ups (Dec 22):** the leads CSV now writes "Not a website voucher" / "No email" instead of "Unknown" when the answer is known, a handle save can no longer be cut off by opening ✎ on another row, and a save that never reaches the server now says "Could not save. Check your connection and try again."

## v1.54.0 (2026-12-21): Times contacted, Stop reason and Customer tag on Event leads (prod release)

Syl feedback 2026-12-20 (RET-28, RET-29), on the Event leads list and Ask Coop.

- **Times contacted (RET-28):** the Attempts column is now "Times contacted": every logged contact for the lead, any outcome. **Decision:** it is a running total that never resets on a reply (a lead who replied after 2 messages and got 1 more reads 3, not 1). A hand-set count (RET-23) is the total at its moment, plus the logs after it, and Wrong IG and Private IG leads show their count too. **Why:** Syl read the old number as "how many times we messaged" and a reset after a reply made it look lost.
- **Stop keeps its own streak (RET-28):** Stop is still 3 contacts in a row with no reply (a reply resets it), but it is no longer the number on the page. **Decision:** the Stop tag shows its reason on hover, keyboard focus and tap (for example "Replied Dec 9, then 3 contacts in a row with no reply (Dec 11, Dec 13, Dec 15)."). **Decision:** a hand-set count seeds the streak only when no reply was ever logged; after a logged reply it is the shown total only, so it cannot fire Stop falsely. The filter reads "3+ contacts, no reply".
- **Customer is a tag (RET-29):** Customer is no longer a status. **Decision:** it shows as "Customer · Dec 14" under the name (its own line, sage fill), and a Customer mark is not a contact: it adds nothing to Times contacted, and a lead with only that mark stays Not contacted ("—"). Status precedence is now replied > liked > Private IG > Wrong IG > contacted. Wrong IG / Private IG marks stay hidden for a Customer-tagged lead.
- **Ask Coop:** list rows carry `times_contacted` (leads and people lists; `list_crm_customers` keeps its own emails-plus-manual `times_contacted`) and `is_customer`; `attempts` is relabelled "No-reply streak (Stop)" and `min_attempts` still filters on the streak; `contact_status = customer` keeps working (it maps to the tag); `team_last_contacted` skips the Customer mark's time. Rule text, topic `contacts.md` and the "Leads at 3+ contacts, no reply" chip reworded. Data catalog updated. No SQL change.

## v1.53.1 (2026-12-18): Ask Coop reads Lazada live; Shopee week from loaded days; staging deploy lock (prod release)

Ships the two Dec 18 entries below (Ask Coop reads Lazada live, like the Sales page; Shopee week shows its loaded days even when the digest has no Shopee) and the staging-only CI lock rename (`vercel-staging-2`).

## Unreleased — Ask Coop reads Lazada live, like the Sales page (Dec 18)

Owner 2026-12-18: "ask coop cant seem to find the data"; "even asking ask coop to use lazada api he cant even answer". The Sales page read
Lazada live from its API, but `get_channel_report` only had the stored digests and saved per-day rows, which stop at the newest digest.

- **Decision:** Ask Coop uses the same Lazada source as the Sales page. `get_channel_report` reads the live Lazada API for the asked dates up
  to today (PH), through `app/api/chat/lazada-live-seam.ts` (the Sales page's `getLazadaLive`, cached 10 min); the live day wins over a
  digest day. Not configured, an expired token or an API failure = no live digest, and the stored data answer as before.
- **Shopee:** a day not loaded yet (today, or yesterday before a Sync) is said to be not loaded yet with "Sync loads it", never only "the
  newest digest ends on …". Shopee's My Orders Gross/Net is not added to Ask Coop here: it would switch Ask Coop's Shopee revenue basis
  to the payout without a decision.
- Prompt text (`src/chat/context.ts`, `config.ts`, `coverage.ts`, `tool-defs.ts`, `channel-report.ts`) names these sources; the cached
  Explore prompt stays within its 15,100 budget (snapshot updated for one line).

## Unreleased — Shopee week shows its loaded days even when the digest has no Shopee (Dec 18)

Owner 2026-12-18: "dec 7-13 weekly on shopee isnt loading". All 7 Shopee days were in `marketplace_daily_sales`, but the Dec 7–13
`digest_archive` row was a numbers-only digest written Dec 14 09:07 PHT, before that week's Sync, with no `comparison.shopee`
(its summary step failed: the digest's Anthropic key is out of credit). The week view only overlaid the daily facts onto an
existing Shopee entry, so it said "Not loaded this week".

- **Decision:** Shopee's week figures come from the imported daily facts whenever every day is loaded, with or without a Shopee
  entry in the digest. Ad spend and ROAS stay unknown in that case (their source is the digest). Rows with no `comparison` at all
  (old figure-shaped digests) are unchanged (`src/shopee-facts-overlay.ts`).
- The summary text for the week still needs a digest rebuild once the digest key has credit.

## Unreleased — Private IG result and attempts counter, Stop at 3 (Dec 17)
## v1.53.0 — Event leads: Private IG, attempts (every log counts), Customer, status checkboxes, range select; Lead count total (Dec 18)

### Customer result, editable attempts, status checkboxes, range select, lead total (Dec 18)

Owner 2026-12-18 (RET-23 to RET-27, BHR-17), on the Event leads list and the Lead count chart.

- **Customer result (RET-24):** a new contact result `customer` for a lead who already bought. **Decision:** precedence is customer > replied > liked > private_account > invalid_handle > contacted. A Customer has no attempts and never gets Stop. Wrong IG and Private IG are hidden on Customer leads (a logged one would change nothing visible).
- **Editable attempts (RET-23):** the team can set the attempts count by hand for leads contacted before Coop logged them. **Decision:** it is a `customer_contacts` row with `attempts_set` that the reads split out (it is a set count, not a contact). The newest set after the latest reply is the base, every log after the set adds 1 to it, and a reply resets. Range 0 to 20. Refused for Customer, Wrong IG, Private IG and Unknown leads, in the UI and in the server action (P1/P2). **Decision (P1):** a base above 0 on a lead with no logged contact reads "Contacted" with no date. The pencil beside the count is always shown (owner 2026-12-18: "para mas visible na editable siya"), brighter on hover.
- **Status chip replaces Log (RET-25):** on Event leads the status chip opens the Log dialog and the Log button is gone (also under the follow-up messages list). **Decision (P3):** the Website CRM keeps its own "Log contact" button.
- **Status filter as checkboxes (RET-26):** untick a status to leave it out of the list. **Decision (P4/P5):** the hidden statuses are saved per browser (a status added later shows by default; a saved value that hides everything reads as show all). "3+ attempts" (Stop) stays a separate shortcut, not a tick. A line under the list says "Only X shown" or "{n} statuses hidden". **Decision (owner 2026-12-18):** the Stop banner above the list is removed; the "3+ attempts, no reply" toggle and the red count with its Stop tag already say it. **Decision (fix wave):** turning Stop on shows every status, so the list always holds the leads its count names; turning it off returns to the saved ticks. Turning a status shortcut off when the saved ticks are only that status returns to all statuses, so it never stays pressed.
- **Every log counts (RET-22, RET-23):** owner on staging: logged "No reply yet" and the count did not move. **Decision:** Every log counts (owner 2026-12-18): the per-day rule from RET-22 is removed; two logs on one day are two attempts; a log after a hand-set count adds 1. Times are compared, not Manila days (`contactStatus` in `src/person-identity.ts`; Ask Coop copy in `src/chat/contacts/status.ts`, `src/chat/tool-defs.ts`, topic `contacts.md`).
- **Range select (RET-27):** shift-click selects a range and Cmd/Ctrl-click toggles one row, on the desktop tables of Event leads and Website CRM.
- **Lead count chart (BHR-17):** every month is drawn alike; the current month's label ends with a "◔". **Decision (P6/P7):** the total is distinct people (each person once, in the month of their earliest record), and the info tip says so.
- **Note for the owner (P8):** a Customer tag is a logged row, so the Website CRM manual "times contacted" counts it (1 per row). Left as is.
- **Staging SQL (run by hand, Staging first):** `supabase/customer_contacts_outcome_customer.sql` and `supabase/customer_contacts_attempts_set.sql` (each has a `_down.sql`). Until they run the page still loads and says it is not set up. Then re-run `supabase/coop_chat_explore.sql` and `select coop_explore_admin.reapply_all();` so Ask Coop sees the new column and result. Ask Coop SQL: filter `attempts_set is null` to count contacts.

### Private IG result and attempts counter, Stop at 3 (Dec 17)

Owner 2026-12-17 (RET-21, RET-22): Syl will not contact a lead past 3 attempts; the owner asked for a private-account option beside Wrong IG.

- **Private IG (RET-21)** = the handle is right but the account is private, so the DM lands in requests. A new contact result `private_account` beside Wrong IG: it needs a handle, never asks to fix the handle, and shows as a one-click tag, a bulk action, a filter chip and a Log option (`components/analyst/contact-outcome-ui.ts`, `leads-contacts.tsx`, `contact-log-dialog.tsx`).
- **An attempt (RET-22)** = one Manila day with a contact that reached the person (No reply yet or Liked); changed 2026-12-18 to every such log (see Dec 18 above). Wrong IG and Private IG never count. A reply resets the count: only contacts after the latest reply are counted (`src/person-identity.ts`, `src/spin-leads-types.ts`).
- **Stop at 3** = red count, a Stop tag, a banner and a "3+ attempts, no reply" filter on /customers/leads. It never blocks logging a contact.
- **No new storage:** attempts are derived from the existing `customer_contacts` log. The only SQL is widening the outcome check (`supabase/customer_contacts_outcome_private.sql` + `_down.sql`), applied by hand, Staging first.
- **Ask Coop:** `contact_status` accepts `private_account`, a `min_attempts` filter, and lead rows carry `attempts` / `stop` (`src/chat/contacts/status.ts`, `src/chat/tool-defs.ts`, topic `contacts.md`).
- **Website CRM:** per-row attempts are not shown (no status column there yet).

## v1.52.0 — Lead count: booth and PawSport, one count per person, with a toggle (Dec 17)

### "Lead count" with an All · Booth · PawSport toggle

Owner 2026-12-17: "dapat lead count na lang, hindi totally offline lead count, kasi pawsport is online leads ... Lead Count na lang, tas pawsport and booth".

- **Decision: the chart is "Lead count", not offline leads** (PawSport joins via the website form, My Account, or a printed QR, so mostly online).
- A toggle **All · Booth · PawSport** under the heading (the shared `SegmentedControl`; its red and blue dots are the legend). All = the stacked view,
  each person once under the source where we first met them. Booth or PawSport = that list alone, everyone in it once (so a PawSport holder who
  first spun at a booth counts under PawSport here, and under Booth in All). `leadSplitByMonth` also returns `boothOwn` / `pawsportOwn`.
- PawSport unread: the toggle offers All and Booth only.

### Leads chart splits booth (red) and PawSport (blue), one count per person

Owner 2026-12-17: "Count of CRM leads → booth (red), pawsport (blue); on hover, see the split; dedupe if possible".

- **Decision: one stacked bar per month, "Leads captured"**: Booth = spin_wheel_leads (booth sign-ups plus hand-added, by collected_at), PawSport =
  Shopify PawSport holders (by passport issuedAt, the same CRM read as Customers › Leads, cached 10 min). The total sits on top; hover lists the split.
- **Dedupe: each person once**, in the month and colour of their earliest record (RET-17 `samePerson`: email, Instagram, or mobile when the emails
  do not differ). A repeat spinner counts once; a booth lead who later got a PawSport stays booth. `leadSplitByMonth` in `src/plan-leads.ts` (kept out
  of plan-compute so the grid's bundle skips the contacts code), tests in `test/plan-leads.test.ts`.
- An unread or cut-off PawSport list shows booth only and says so in the (i) tip (unknown, never 0). Only counts reach the browser.
- New tokens `--lead-booth` / `--lead-pawsport` (a series, so not the status red).

### Offline leads chart prints each month's count on its bar (Dec 15)

Owner 2026-12-15 on PROD: "lagyan mo nga naman ng values ung dun sa top ng bar, di makita" (the axis alone is not enough to read a month).
Each bar of "Offline leads captured" now carries its count above it (this month's in bold). `MonthBarsChart` takes an optional `valueLabel`;
Target stock orders does not use it (17 peso labels at a third of the row would collide).

## v1.51.0 — Half a month of forms is never judged against a whole month of sales; Restock's schedule works (Dec 16)

Found reviewing the October and November Watsons upload on Staging; owner: "Proceed".

- **Form vs. sales waits for the form that closes the month.** All 77 flags October's sales opened were at stores 473
  and 5300, whose latest form ends Oct 15: two weeks of counts against a month of POS. 61 of them read as padding
  against a BA. A month is now judged only when its last count and the opening count each stand at a month's end (one
  day's slack, "Oct 1 to 30"); otherwise it shows as "waiting for the form that closes the month" and is judged by
  itself once that form is in. On Staging's data this takes out those 77 and one older flag (store 854) and changes
  nothing else. Flags already raised this way close as **Withdrawn** (doesn't count against the BA), not Resolved
  (which does), with the reason under Cleared. Prod gets the same fix before October's sales are loaded there.
- **Restock's suggestions on the 1st and 16th.** The job built its address by swapping the end of the pump's URL, but
  that URL carries a query string, so it called read-page and got a 400: no suggestions for Dec 16 to 31. p22 keeps the
  query and raises when it doesn't recognise the URL, so the cron log can't say "succeeded" again. Prod's URL has no query
  string, so its job ran fine on Dec 16; p22 is there too, to keep the two the same.

## v1.51.0 — A finished sales upload ends well, and its tile is there at once (Dec 16)

Owner, after adding October and November Watsons sales: "these only showed once I refreshed the page… experience the
peak-end rule on the top component, and then the tiles immediately show at the bottom".

- **Why the tiles were missing.** The upload route streams its progress, and Next only applies `revalidateTag` calls
  made before a handler returns, which a streamed handler does at once. So none of its cache expiries ever ran, and
  the page's own refresh brought back the cached list (up to 30s old). Expiries are now collected and run in
  `after()` once the work is done, and the uploader awaits `uploadLandedAction` before it refreshes. Checked on the
  same file: old route, not listed 2s after the upload; new route, listed.
- **The tile doesn't wait for the server either.** A saved sales file is drawn from the queue the moment it lands
  (34ms after the card in the test), the others glide to make room, and the server's row takes over in the same tile.
  One soft green ring marks it. A deleted file never comes back from the queue. Scans show their tile while they read.
- **"October and November sales are in."** The upload card ends on the tray and stamp from "Scan filed" ("Saved"), the
  files' real figures counting up, a line per month, what was added, and the next job. It plays only for someone who
  watched it finish. A sales drop no longer shows "This store's form" or asks for a store and period.
- **Watsons months save one at a time.** Each one reads and rewrites the chain's SKU list; two at once could undo each
  other's first and last month. This upload ran in parallel and came out right, by luck.

## v1.50.0 — Approve when the math works, one price per chain, SKU matching catch-up (Dec 16)

From Syl's Dec 14 session with Justin (Taska 7430783d), items 1 to 3. Plan:
`knowledge/tasks/2026-12-16-approve-math-chain-price-sku-match.md`. Owner: "Let's only do this until staging"
(Staging holds Prod's data since Dec 15).

- **Rows that add up aren't flags.** A low-confidence row that adds up (Stockroom + Drawer + Selling area = Ending;
  Delivery isn't part of it: 637 of 659 committed rows with a delivery) AND whose group's paper total matches pieces x
  price to the peso is checked by Coop. Owner chose both, not the row alone: on past commits that rule got the Ending
  wrong on 6 of 130 rows (4.6%) vs 7 of 81 (8.6%). On the 37 waiting pages it clears 51 of 114 flags. One rule
  (`mathClearedRows` in `flaggedRowIndexes`) for the review page, scan board, Per file review and server progress;
  the read logs keep the reader's own count for the OCR audits. Cleared rows wear an "Adds up" chip (sum on hover);
  their reader "can't read" marks are saved handled so Flags and the drawer agree.
- **Page Ready + Approve.** Four checks above the commit bar (rows add up, group totals match, paper TOTAL matches,
  nothing open); a miss says what and jumps to it. When all pass the button says "Approve page". Commit all is
  unchanged (it can't turn ready with a group off). Scan-wide "approve all ready" is a follow-up: pages 2 to 5 only get
  their store as the reviewer steps through.
- **The reader reads the page TOTAL**, same request, no extra cost. Fix on Dec 16: a `page_total` field of its own
  made the reply schema "too complex" for the API, so every read on staging failed after the first deploy. The
  TOTAL now rides in `family_totals` as an entry named "TOTAL" (template-anchored and Legacy paths); the standard
  V1/V2 path (off where the template read is on) skips it again. Re-read checked on Staging (page 25 of the Oct 30
  scan: 60 rows, 18 group totals, TOTAL read). The Paper TOTAL field starts
  from it ("Read by Coop"); a typed total wins; the committed-page total check uses either.
- **One band price per chain** (p21 `chain_band_prices`, on Nichido Staging and prod). Picking a band's price (the paper's or
  the printed one) answers the same band on every open form of that store's chain and is remembered for new scans until
  the paper shows a different price; never across chains, never over a hand pick, never on a committed form. Toast
  with Undo. 65 open price flags sit in 13 product groups.
- **SKU matching.** The Tattoo Effect Eyeliner Pen wasn't a spelling miss: its product joined the catalog after the
  matcher last ran (it only runs on a Watsons upload or a turned-down suggestion). One-letter typo tolerance (dry run:
  changes nothing today), a dry-run script, and a logged catch-up run (`scripts/nichido/relink-catch-up.ts`): 19 links
  on Nichido Staging (logs 32 to 50, Undo-able), incl. 39003347 -> 24HRTEEP. Not run on prod. Note: on prod the next
  Watsons upload or turned-down suggestion would make the same 19 links, unlogged.

## v1.49.1 — Move stock's +N buttons stay under the cursor (Dec 16)

Owner: in Move stock, the "Office 16 → 6 · Christmas Market Run 4 100 → 110" line appeared after the first +5 / +10
click, the centred dialog grew and re-centred, and the buttons moved up, so Syl's repeated clicks missed. Decision:
the dialog never changes height while you pick an amount. One status line under the quantity now always takes two
lines' space and changes its text in place (hint, the before and after counts, "Only N available", "No stock at
Office", the result or the error), like Edit stock already does. The Move button has a minimum width so "Move · 10"
doesn't shift Cancel, and the +N buttons press in. Measured: the +5 button stays at the same spot over three clicks.
Rule added to DESIGN.md and the coop-design corrections log.

## v1.49.0 — Every event has its own stock, back to the Office at 6:00 AM (Dec 15)

Owner, Dec 15: "Push it now to prod". Brings the Zoomy stock work from staging to production in one release, with the
database change in the same pass (zoomy-pos `per_event_stock_2026-12-06.sql` and `event_auto_return_2026-12-15.sql`
on Coop prod `qkxbwzdxhwcbwgriwipi`). Prod cutover (owner, Dec 15): the shared event stock Syl set (781 pieces, 24
products) moves to Christmas Market Run 4 (Dec 17 to Dec 20); Modern Pets -- Shang and Dogs of Greenfield start at 0;
the two short products carry over as short. Plan: `../docs/plans/2026-12-15-event-stock-auto-return.md`.

- Per-event stock (staging since Dec 7): every event has its own pool; Inventory's Event column is all events
  together with a per-event filter, Move stock between any places, the event page's Stock card.
- Inventory carries the staging header and filter bar it was built on (#605 Hick's-law header, #906 pagination,
  #910 styled dropdowns) and the BoxMe tab shares the header.
- Event stock hover on Inventory (narrow, to the right) and on the product page.
- Product page redesign: answer card with the next job (Move stock / Add stock), chart beside "Where the stock is"
  and Stock history, full width.
- 6:00 AM automatic return of ended events' leftovers, "Keep at event" switch, moves in the product's Stock history.

## v1.48.1 — Review screen fixes and the next step after review (Dec 15)

From Syl's Dec 14 session with Justin, his first time using Coop (Taska meeting 7430783d). Owner: fixes first,
starting with the review screen and leading the user through the steps; "I don't want it to be scrollable".

- **The scan always fell back to "Showing the plain file", and Try again never helped.** The sign-in middleware's
  matcher covered `public/`, so on the prebuilt GitLab deploys `/pdf.worker.min.mjs` (pdf.js's worker) and
  `/form-versions/*.jpg` came back as the HTML 404 page. The matcher now skips them (neither holds data);
  `test/middleware-matcher.test.ts` pins it. With the worker back, the scan pans, zooms and points at the row again.
  When a scan still can't be drawn, the strip says why ("The download stopped partway.") instead of swallowing it.
  Second half, found on staging after the first deploy: the service worker precached every `public/` file, so when it
  installed it had stored that 404 page as `/pdf.worker.min.mjs` and kept serving it (same revision every deploy),
  even after a reload. It no longer precaches `public/` (`globPublicPatterns: []`, matching what `app/sw.ts` already
  said it does), which also clears the stale copies, and the worker is loaded as `/pdf.worker.min.mjs?v=<pdf.js
  version>` so a cached copy can't be reused.
- **Looks right was cut off on a laptop.** A `truncate max-w-[16rem]` product line held the Item column at 344px, so
  the table was 125px wider than its pane at 1512 wide with the drawer open. The line now truncates without setting a
  minimum width, the row's buttons wrap under the name, and Conf. and Looks right share one column. Decision (owner):
  never a sideways scroll. When the table still doesn't fit, or the Item column would drop under 200px (1366 with the
  drawer open), the rows become the labelled cards the phone uses, measured on the pane (`useStackWhenNarrow`).
- **The drawer was cut off on short laptop screens.** Its tabs now scroll inside the rail; the collapse arrow stays in
  view, and the collapsed rail's Overview and More menus are fixed to the screen so the scroll box can't clip them.
- **Lead the user through the steps.** Owner decisions: the drawer's Check section is now SKU linking, Reconcile,
  Flags (was Flags, Reconcile, SKU linking); a page whose own to-do is 0 shows the next job as one filled button in
  its header: Uploads → "Next: SKU linking · 12 to link" → Reconcile (always shows "Next: Flags · 23 to do") → Flags →
  Inventory. Steps with nothing to do are skipped. Counts are the drawer's (`NavBadgesContext`), so the two never
  disagree (`src/goldline-flow.ts`, unit-tested). The "scan is filed" card's main button follows the same order
  (SKU linking when anything is left to link, else Reconcile) and replaces its "Next: Decide on Restock" link.

## v1.48.0 — Offline leads moves to the chart row; the three charts drawn for a third of the row (BHR-16 follow-up)

Owner 2026-12-14: "offline leads should be in the row on the cash and target stock ... this is to keep the 3 column".

- **Decision: the key cards stay three (Total GMV, Cash, Rough runway); Offline leads is the third chart beside Cash: target vs actual and
  Target stock orders.** The leads card is gone; "Offline leads captured" is a bar per plan month up to this month (highlighted, so far), whole-number
  gridlines, info only; no lead at all shows "Waiting: no leads to count yet", never a row of zeros.
- One bar chart for both (`MonthBarsChart`): Target stock orders and Offline leads share it; no copy.
- At a third of the row the old 720-wide drawings shrank their text to about 5px. Cash, stock and leads are now drawn 420 wide (text stays about
  10px) and label every other month, always the highlighted one (`sparseLabels`); the bar's tooltip names every month.

## v1.48.0 — GMV chart axis labels and an Offline leads card on the Business Health Report (BHR-16)

MR feedback 2026-12-14, squeezed in before the holiday leave (L1A stays the main focus). Story
`knowledge/product_docs/domain-features/business-health-feature-brief/stories/BHR-16-gmv-axis-and-offline-leads.md`.

- **GMV charts read without hovering.** Total GMV and the three channel cards' bar charts now have round gridlines with value labels
  (0, 200k, 400k, ...) from 0, reusing the Cash chart's `axisTicks` / `fmtAxisTick` (`src/plan-axis.ts`). Cash and Runway charts unchanged.
- **Fix, shared formatter:** a half step kept no decimal, so 2.5k ticks read "3k, 5k, 8k"; a label now keeps the decimals its step needs.
  `axisTicks` takes `whole` for counts (steps of 1, 2, 3, never 2.5).
- **Offline leads captured card**, after Cash and Rough runway (opens the second row on desktop): leads in `spin_wheel_leads` (booth sign-ups
  plus leads added by hand, the Customers › Leads list) by the Manila month of `collected_at` (`leadsByMonth`, `src/plan-compute.ts`), this month
  "so far", the last 3 months and a bar per month. Info only, no target. Only counts reach the browser. No lead at all (table empty or the read
  failed, since `getSpinLeads` falls back to []) reads waiting, never 0. Decision: count rows, not distinct people: the storefront refuses a
  second spin from the same email or handle, so a row is a new person.
- **Dropped:** CM1 / CM2 / CM3 at the top of the page (overkill; already in the breakdown modal).

## v1.47.2 — Shopee My Orders: a partial return no longer rejects the whole file (Dec 11)

The week Oct 19–25 kept failing on Sync with "file failed checks": one order had two items and only one was returned, so the rows of that order
had different "Return / Refund Status" values and the reader refused the file. Return / Refund Status is now read per item. A refunded item
leaves Gross and units, and the order still counts. If every item is refunded, the order is left out, as before. Vouchers, Service Fee and shipping stay
order-level. The real Oct 19–25 file now reads: 31 orders, Gross ₱15,853, Net ₱13,169. November is unchanged (₱111,391 / ₱94,624).
## v1.47.1 — Sync strip: the running line moves, Show items opens a dialog (Dec 11)

### Sync strip: the running line moves, and "Show items" opens a dialog (Dec 11)

- **Owner's words** (on the live PROD strip): "I imagined the green on the line moving while syncing, and Show items even just a modal;
  the accordion is ugly." At "Reports 0 of 1" the connector sat empty and still, and "Show items" opened an accordion under the strip.
- **Decision, motion:** the connector keeps its real fill (finished items, solid green, easing forward 300 ms when one finishes) and the
  slice for the item in progress gets a green band travelling left to right (1.8 s ease-in-out, CSS transform only, no JS timers). Before
  the size is known the whole line pulses. Finished lines are solid and still, future ones grey and still. Nothing moves while waiting
  on a sign-in. Reduced motion: no sweep, a brighter still slice. The progressbar numbers stay the finished items: the pulse never fakes
  progress (`pulses` in `src/shopee-sync/strip-model.ts`).
- **Decision, dialog:** "Show items (N)" opens **Sync items** (base-ui `Dialog`, already used by the Goldline supply dialogs, for the
  focus trap, Esc and focus back to the trigger; `ModalShell` has no trap). Subtitle is the job state and time ("Running · started
  2:41 PM", Manila time). Same two groups as before, updating live while open; items not started now say "waiting". On a phone it is a
  near-full-screen sheet from the bottom. The inline accordion and its remembered open state are gone.

## v1.47.0 — Sync strip shows what it is doing: Reports / Orders progress bars, activity line, item list (Dec 11)

### Shopee Sync strip: shows what the worker is doing, and the line is a progress bar (Dec 11)

- **Owner's ask:** "I don't see progress going to the next step and I don't see what is happening behind it, I just see a timer", then
  "I'd like the line to be a progress bar kinda thing." Plan: `knowledge/tasks/2026-12-11-sync-progress-card-plan.md`.
- **Decision:** the stepper's middle steps are now **Reports** and **Orders** (owner approved), because Exporting and Importing happen per
  file and could never advance in order. Each phase shows "n of N"; the connector after it fills as its items finish (a failed item
  counts as finished; `role="progressbar"`, "3 of 8 order weeks"). A job with no orders shows 3 steps, an orders-only job too.
- Under the stepper: the item the worker is on with its own clock ("Exporting orders · Mon 11 Aug to Sun 17 Aug · 1:42"), "no update for
  12:30" in warn tone after 12 minutes, and for 30 minutes after a Done job the end line with real counts and each failed orders week.
  "Show items (N)" lists every item in two groups (Sales reports, Shopee orders), collapsed by default and remembered for the session.
- **Dropped:** the "of 1 to 4 min" estimate (an orders run takes 10 to 40 minutes, so it was wrong).
- **Contract:** `/api/shopee/sync/progress` accepts `pending` / `exporting` / `importing` on file keys only; the server stamps the start
  time and a final state always wins over a live one. No schema change (progress is jsonb). Ship the dashboard before the worker.
- **PII:** the worker's note no longer reaches the browser at all: the status view maps it to a fixed phrase ("Shopee took too long",
  "file failed checks", "not tried: Shopee blocked", ...), unknown text shows "failed", and import ids are dropped.
- **Compat:** a job from today's worker (no live states) keeps Requested, Exporting, Importing, Done; the line after the step in progress
  is now a slow shimmer (the amount is not known), never a made-up fill. Reduced motion: fills jump, the shimmer is a faint still line.

## v1.46.1 — Shopee orders pieces by week, missing weeks retried (Dec 11)

- **Decision:** My Orders pieces are now one week (`MAX_PIECE_DAYS` 30 → 7, owner: "split by weeks"), and a Sync asks for the last
  two weeks plus every week (up to 180 days back) that still has a day no accepted My Orders import covers. The claim reads the
  covered days (`ordersCoveredDays()`, union of accepted `orders` `import_runs` periods) instead of a yes/no "any orders data".
- **Why:** the first PROD Sync (2026-12-11) failed two pieces, Oct 4–Nov 2 (the 11.11 month was too big and timed out) and
  Dec 3–10. Because orders data then existed, every later Sync asked only for the last 14 days, so those gaps would never be
  retried. Weeks keep each export small, and a failed week comes back on the next Sync until it is covered.
- `src/shopee-sync/orders-periods.ts` (`ordersPeriodsFor(job, {coveredDays, earliestShopeeDay})`), `src/shopee-sync/api.ts`,
  `src/shopee-import/store-supabase.ts`. The worker gate (`isOrdersPiece`) and the stored `orders_periods` are unchanged.

## v1.46.0 — Shopee Gross and Net from My Orders on every Sync (Dec 11)

Plan `knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md` (owner GO, "ok go, i want to finish it all"). Dashboard half; the
worker's export step ships separately.

**Decision (owner, 2026-12-10).** Shopee Gross = Σ Product Subtotal (the order price); Net = Gross − Zoomy's vouchers (seller
voucher, coin cashback by seller, seller bundle discount) − Shopee's Service Fee − the shipping Zoomy pays (per order, never below 0);
cancelled, unpaid and completed-return orders left out; the day is the Order Creation Date (PH). AOV = Gross ÷ orders, as Lazada.
The data comes from Shopee's My Orders export on every Sync, by itself; a manual upload is only the fallback. Defaults accepted:
the Health Report's Marketplace GMV uses this Gross (Nov: ₱111,391, 1.7% under the Business Insights ₱113,275, which keeps
cancelled orders), never Net; Ask Coop keeps today's Shopee figure (one follow-up for Shopee and Lazada); a day with no order file
keeps the Business Insights figure as Gross with Net = Gross, and the ⓘ says so.

- **Importer:** `Order.all.<from>_<to>.xlsx` is a new report type `orders` (`src/shopee-import/orders.ts`): the first worksheet,
  by header, only the ID, status, date, money and Quantity columns; buyer columns are never read and the file is never kept. Every
  day of the file's period gets a row (zeros too); days outside it or from today on are dropped. No dedupe by file hash for orders:
  Shopee's export has no real timestamp, so an unchanged range re-exports byte-identical; every file is accepted as a new import and
  the newest wins per day (a day that changes and changes back ends right). The real November file adds up to
  250 orders · Gross ₱111,391.00 · vouchers ₱3,850.00 · Service Fee ₱12,917.00 · shipping ₱0 · Net ₱94,624.00 (checked locally,
  not committed).
- **SQL** `supabase/shopee_orders.sql` (apply by hand, local → staging → PROD): `marketplace_order_day_observations`, view
  `marketplace_orders_daily` (newest accepted import per day), `import_runs` accepts `orders`, `shopee_sync_jobs.orders_periods`.
  Apply it before deploying this change: the Sync job reader selects `orders_periods`.
- **Sync contract:** the first claim fixes the job's My Orders pieces (≤ 30 days; the day before the job was created back 14 days,
  or to the job's oldest day; the first Sync backfills up to 180 days) and sends them as `orders`; the worker may load an orders file
  only for exactly a stored piece; progress `<from>..<to>/orders`; the import cap grows by the pieces. A failed piece never fails the
  Sync: the Done card names it.
- **Sales:** Compare channels, the week view, the range view and the tiles read the order days (they win over the Business Insights
  copy of the same day). Shopee's Gross and Net each have an ⓘ like Lazada's (same component; Lazada's content is pinned by a
  test and unchanged); a mixed span says "Gross/Net from order files for N of M days". `marketplace_daily_sales` is untouched.

## v1.45.3 — Thirteen bugs from the QA user stories (Dec 10)

Nichido only. Released together: the eight fixes below (PR #1079, SQL p20 applied on Nichido Staging and prod before
the code) and these five (PR #1081, no SQL). Store-limited managers seeing company-wide sales on Stores and Overview
is intended (owner).

### Five more bugs from the QA user stories

Second pass over the candidates the QA user stories turned up, each checked against the code. Owner: "go ahead".

- **Restock: deciding a store's last line lands on "All N lines decided".** The store's opening filter was worked out
  again after every decision, so the last Approve flipped the view to All, brought back the rows that had just faded
  out, and the card never showed. It is now judged when the store opens.
- **The step strip leaves Restock's Data check and Accuracy tabs.** Ship (or Decide) only changed the address there,
  because those tabs are drawn on the server; it now navigates, keeping the store.
- **Fix spelling only shows to roles that see every store.** A store-limited manager got the button, then "Only roles
  that see every store can rename a BA." on save.
- **Orders: read-only roles see "To record", not a Record received job** they can't do. The PO number still opens it.
- **Restock store view counts only that store.** Its pill read "3 to decide of 150", the 150 being the whole company;
  it now reads "3 to decide of 15" (this store's lines). The "All N lines decided" card says this store's units and
  offers "Make {Store}'s order" (it named the company's store count and ordered every store). Found in the click-through.

Checked and left as is: the product page's "Inventory says" uses the form's Delivery column, while the Inventory board
and the form vs. sales check use what was recorded as received on a PO (as the PO page's ⓘ says). Latent on Staging (no
receipt falls inside a counted period yet); a decision for the owner. Store-limited managers seeing company-wide sales on
Stores and Overview is intended (owner, Dec 10).

### Eight bugs found while writing the QA user stories

Writing the Dec 10 QA user stories (`docs/scoping/Nichido-USAC-2026-12-10.pdf`) turned up eight bugs, each checked
against the code and the Staging database first. Owner: "fix those bugs".

- **Approve from a stale tab no longer takes a line off its purchase order** (p20). `decide_recommendations` pulled the
  PO line and cancelled its shipment for any decision, so Approve on a line another tab had already approved and
  ordered removed it from the order behind a normal toast. A line already in the asked-for state is now left alone;
  when all of them are, it says "Already decided, in another tab or by someone else." Undo, Edit to a new number and
  Reject still take an ordered line back off its PO.
- **Inventory can't cancel a purchase order's shipment** (p20). Cancel… left the PO line on Orders "to record". The On
  the way list now shows "On a PO" (ⓘ: undo it on Restock) instead, and `cancel_shipment` refuses with `on_po`.
- **Make purchase orders names only the orders it made or added to.** The confirmation and Orders' "Just made" mark
  also listed orders made earlier the same day for the run. It now compares each order's `updated_at` before and after.
- **Inventory says Ship, not Send, for a product approved on Restock** whose order isn't made yet (it said "Restock has
  no suggestion", inviting a second shipment). Ship opens Restock's approved lines for that store.
- **"Next: Decide" is step 3 in Decide green again.** It read `STEPS[1]`, which became Check when Check got its own step.
- **Add BA says why a save was refused inside the dialog**, not on the page behind it, and Esc closes it.
- **A Stores search with no match says "No store matches"** instead of "No stores yet".
- **Overview's Make orders hint no longer mentions a warehouse** (Nichido has none since Dec 10).

SQL: `supabase/nichido/p20_po_line_guards.sql` (function bodies only). Tested on Nichido Staging inside a rolled-back
transaction: Approve again → `already_decided` with the PO line kept; Cancel → `on_po`; Undo → line off the PO and its
shipment cancelled. Applied on Nichido Staging (Dec 10) and Nichido prod (Dec 10, before v1.45.3 went live).

## v1.45.2 — Inventory rows breathe (Dec 10)

Owner: "add more vertical padding so the first column doesn't feel too cramped." Inventory's table cells go from 8px
to 14px top and bottom, and the code line sits 2px under the product name. Group headers and the phone cards are
unchanged. Nichido only; no database change.

## v1.45.1 — Send today reads as a job, apart from Out of stock (Dec 10)

Owner: "Send today and Out of stock seem similar" (both red dots on Inventory's pills). Send today is the job, the
other two are states, so Send today is now forest (the action colour) with a truck icon; Running low stays an amber
dot and Out of stock a red one. Its "Showing only" chip and To-do group header match, and the Action feed's Send
today group dot is forest too (it matched Counts missing). Rows' own Send chips stay red. DESIGN.md: jobs vs states
in figure pills. Nichido only; no database change.

## v1.45.0 — Nichido stock pages, Restock without Make run, motion and the design system (Dec 10)

Nichido-only release (owner, Dec 10: "on Nichido Coop only"). Zoomy pages are unchanged. Built from GitLab staging,
holding back everything that isn't Nichido: per-event stock and profiles (need the Zoomy DB, and the POS app for
per-event), the Zoomy Inventory header/filter redesign, and teammates' unreleased Ask Coop, Shopee and Sales changes.
The shared filter control's new sliding-pill look is turned on for Nichido pages only.

**Stock pages, first glance (Dec 9 plan, approved mockups)**
- One set of stock counts behind a Count › Check › Decide › Ship › Receive strip on every stock page; one size,
  optimistic, filled colour blocks with the current step solid. PageHeader (icon, title, subtitle, figure pills) on
  Uploads, Inventory, Restock, Orders, BAs and Stores. Steps, filters and plain figures look different.
- **Restock suggestions update themselves** on the 1st and 16th (needs `p17_restock_schedule.sql` on the Nichido DB);
  Make run is gone. Opens on By store; a store's lines when picked; decides in one click; Undo and Approve land,
  fade, and let rows glide; three pills; the Ship view without filters; store groups read apart.
- **Make purchase orders** asks first with the product list, can order one store, then leads to Orders.
- Orders as one list with Record received; PO lines lock only once received.
- Inventory pills, plain names, rows as words; stock value card; sends through the flow.
- Overview drawn like the mockup with stock jobs in Needs you; Action feed matches Inventory.
- Product page redesign (the answer first, Inventory says vs Watsons says with the math); an empty sales chart still
  looks like a chart; chart hover cards sit beside the month and show only the hovered bar or point.
- Restock Inputs and Hit or miss redesign; Restock product page layout with pagination and the Send highlighted.
- BAs page reads top to bottom with Add BA; Stores and Store health use the same page anatomy.
- Table fixes for Restock, PO form and Inventory; placeholder supply (warehouse, production, delivery days) removed
  in full.

**Motion (Dec 10)**: every action works, lands ("✓ Cleared"), leaves while the rows below glide up, and confirms in a
toast with Undo where honest: Flags, Uploads, Inventory, SKU linking, Restock, BAs, Stores, PO form.

**Flags (Dec 1)**: one blocking rule, To do without notes, BA links, reopening takes back a price.

**Design system**: `DESIGN.md` (mandatory for UI work), shared `ChartHoverCard` and `ResultChip`, and
`test/design-system-guard.test.ts` (a ratchet against dashes, native controls, bare tooltips, `transition-all`, side
stripes and chart cards that cover the data).

**Database**: Nichido prod gets `supabase/nichido/p17_restock_schedule.sql`. No change to the Coop (Zoomy) database.

## v1.44.1 (Dec 10): Lazada Gross = order price (business report figure); Seller Center Revenue moves into the ⓘ (prod release)

Owner 2026-12-10: "mas maganda na ung order price na lang ipakita pero retain lang natin ung tooltip, kasi un ung ginagamit sa business
report". Supersedes the Gross half of the entry below. Where Lazada is read live, **Gross** = Σ `price` (order price before vouchers,
Lazada-paid vouchers stay in), the figure Lazada's business report uses; Σ (`price` − `voucher_seller`), Seller Center's Revenue, moves
to a new `scRevenue` field shown only in the Gross ⓘ (Gross − Zoomy's vouchers & LazCoins = Seller Center Revenue). **Net** is
unchanged: the payout, Σ the finance lines per order; an order with no line posted yet counts at its price − voucher (pending). The fee
identity is now Seller Center Revenue + sale + shipping + programs = Net, and the Net ⓘ reads Gross − Zoomy's vouchers − sale fees −
shipping − programs = Net. Stored digest days and weeks: Gross = the stored list price (else the revenue), Net = the stored revenue, and
that revenue is the Seller Center Revenue in the ⓘ when the two differ (a stored week adds its days' stored vouchers to the digest
revenue, so it shows the same Gross a custom range of those days does). **Lazada AOV = Gross ÷ orders, so now order price ÷ orders**
(every other channel unchanged). `listPrice` / `listPriceOf` / `DaySales.price` are renamed `scRevenue` / `scRevenueOf` /
`DaySales.scRevenue`; cache key `lazada-live-orders-v4`. Shopee, Website and Offline unchanged.

## v1.44.0 (Dec 10): Lazada: Gross = Seller Center Revenue, Net = payout after Lazada's fees, each with its own ⓘ (prod release)

Owner 2026-12-10: "ung Gross sa lazada may tooltip (Lazada Revenue Data) — eto ung current na computation natin ng net, ililipat sa
gross; tas ung net tlga ng lazada ung tapyas na pati fees" + "pero may tooltip pa rin". Where Lazada is read live (custom dates, All time,
the week view): **Gross** = Σ (`price` − `voucher_seller`), what Net was until today (= Seller Center's Revenue); **Net** = the payout,
Σ the `/finance/transaction/details/get` lines of each counted order (`order_no` = `order_id`). Decision: the voucher credit lines (Item
Price Credit + Promotional Charges Vouchers + LazCoins Discount) equal the gross for 111/111 Nov 2026 orders, so Net − Gross is exactly
the fee lines, no double count; an order whose lines are not posted yet counts at its gross and is flagged pending (no estimate); lines
with no order (Withholding Tax) stay out, while Sponsored Affiliates and Buyer Review Incentive carry an order and count as sale fees.
Each value has its own ⓘ: Gross = order price − Zoomy's vouchers & LazCoins; Net = Gross − sale fees − shipping Zoomy pays − programs
(360 Boost, Free Shipping Max, LazCoins), with "N orders (₱X) — Lazada fees not posted yet". Stored digests have no split, so there Net
= Gross and the ⓘ says so; stored Lazada digest rows are mapped to the same shape (Gross = their revenue, price − voucher; their
stored list price only behind the Gross ⓘ, never shown as Gross). Net totals that include Shopee say "Shopee: before fees until the
My Orders upload". Real Nov 2026: Gross ₱39,187.78, Net ₱19,214.32. The finance API refuses ranges of 180 days or more, so the
reader asks in 170-day chunks (from the first day to today or the last day + 60 days); a finance failure keeps the orders, Net = Gross.
Cache key `lazada-live-orders-v3`. Not changed: the Health Report P&L and Ask Coop (they do not read the live reader). **AOV** (owner
picked option A): what the customer paid ÷ orders. Only Lazada changes basis: its AOV uses Gross (price − Zoomy vouchers), so it stays
as before instead of halving to payout ÷ orders. Every other channel keeps revenue ÷ orders (their gross is before discounts, a
list-price figure, so it is not what the customer paid). Plan: `knowledge/tasks/2026-12-10-lazada-net-payout-plan.md`.

## v1.43.3 (Dec 10): placeholder supply removed: warehouse stock, production and delivery days (prod release)

Owner 2026-12-10: "They don't have warehouse stock… we would only want to track if a store has enough product stock to
sustain it." Every supply figure on prod was still the Oct 7 placeholder (263 warehouse counts, 56 production lines, 5
store delivery times and the defaults, `is_sample`, never edited), and Restock was capping 72 suggestions to them. Only
this removal is released; the stock-page redesign on staging stays there.
- **Inventory:** no Warehouse short or Produce soon tiles, no Warehouse column, no Supply settings or "Edit warehouse
  stock". **Ship by** is the store's run-out date; Ship now = out or running out today. On the way has no arrival date and
  a shipment can be cancelled until it's received.
- **Record shipment:** no warehouse figure, no limit on units, no arrival estimate.
- **Restock:** no warehouse cap, no "warehouse short" marks or sample-data banner; each store is suggested what it needs.
- **Purchase orders:** a line stays changeable until what arrived is recorded (it used to lock at its estimated arrival).
- **SQL:** p18 (already applied on prod) and **p19** (`supabase/nichido/p19_remove_placeholder_supply.sql`):
  `record_shipment` has no warehouse check or decrement and sets arrival = sent day, `cancel_shipment` works while in
  transit, `decide_recommendations` has no over_warehouse check. The tables stay, unused.

## v1.43.2 (2026-12-10): Sales shows when new dates load; Custom range under All time; week view's Lazada Gross / Net live (prod release)

Ships the two entries below (loading fix: !339 develop, !340 staging; Lazada live on the week view: !342 develop, !343 staging).

## Unreleased — Sales week view: Lazada Gross / Net live from the API, like custom dates (Dec 10)

Owner 2026-12-10: "ung nov 30 to dec 6 same ung gross and net ng lazada pero pag custom day sa picker lumalabas ung totoong gross and net".
The week view took Lazada from the weekly digest; digests built before the backend formula change (coop-pipeline #54/#55) carry the old
revenue (= price) and no per-day gross, so Gross fell back to revenue and equalled Net, while custom dates read Lazada live. The week view
now reads Lazada live for its 5 weeks (one `getLazadaLive` call, the custom-dates reader) and uses it for any week the live days cover;
the digest stays the fallback, and ads/ROAS stay from the digest. Plan: `knowledge/tasks/2026-12-10-week-view-lazada-live-plan.md`.

## Unreleased — Sales: loading indicator on every period change; Custom range under All time (Dec 10)

Owner 2026-12-10: changing the picker loaded new data with "wala man lang icon or indication", and "Custom range" sat at the very bottom of
the Period menu. Every Period / Week change (menu, ‹ ›, calendar) now runs inside a React transition (`components/analyst/
sales-nav-pending.tsx`): the Period button's calendar icon becomes a spinner, the page below fades (after 120ms, so fast loads don't
flicker) and is announced as loading; the old figures stay until the new ones arrive. The menu now reads All time · Custom range… · the
dates on screen, pinned at the top while the weeks scroll under them; Custom range… uses the normal item colour (it looked disabled).

## v1.43.1 (2026-12-10): Compare channels switches match the Revenue tabs on PROD (prod release)

Ships the entry below (!335 develop, !336 staging): v1.43.0 looked right on staging only, because the shared SegmentedControl there carries
the unreleased Goldline restyle.

## Unreleased — Sales: Both | Gross | Net and By channel | Over time match the Revenue tabs on PROD (Dec 10)

Owner 2026-12-10 on PROD: "bat ganito ung nasa prod?" The two switches used the shared SegmentedControl, which is a pill on staging (the
Dec 9 Goldline restyle, not released yet) but the old bordered box on main, so v1.43.0 looked fine on staging and mismatched on PROD.
All three tab groups in Compare channels now use one local `PillTabs` (the Revenue tabs' look), so Sales looks the same on both, without
touching the shared component the Goldline release will bring.

## v1.43.0 (2026-12-10): Sales page redesign: week, All time and custom dates in one look (prod release)

Ships the eight "Sales" entries below (SALES-WEEK-01 W1–W6 plus the owner's Dec 10 fixes): sticky Week/Period + channel filter bar, one-line
Shopee sync strip, Net / Orders / AOV tiles on one basis with 5-week bars, Compare channels with Both | Gross | Net side by side, ads
payback, top products and top 3 actions, the same blocks on All time and custom dates, a "Data notes" modal, a calendar that opens on this
month, and a green selected channel. develop !324 !327 !329 !332, staging !325 !328 !330 !333. Owner checked staging and said release.

## Unreleased — Sales: the selected channel is green like the Period button (Dec 10)

Owner 2026-12-10: "the black button can you make that green like the background color". The selected option of the channel control was
a black pill; it now uses the Period button's look (accent fill, 1.5px primary ring, accent text), so the filter bar reads as one piece.


## Unreleased — Sales: "Data notes" modal instead of the coverage bar; readable Shopee option (Dec 10)

Owner 2026-12-10: the full-width amber "Coverage notes (11)" bar was in the way ("modal na lang ito or simpleng icon … properly displayed").
Now one small "Data notes N" button opens a modal: coverage notes grouped by channel (a note sits under the first channel it names; the
channel name is dropped when a colon follows it) and "Where these numbers come from" in the same place (`src/data-notes.ts`,
`components/analyst/data-notes.tsx`). Also: the selected channel's label turned dark on its black pill while hovered, which hid "Shopee"
behind the "Behind" tag ("panget"); the label now stays light, and "Behind" is a small amber dot (the sync strip says how many days).

## Unreleased — Sales: All time and custom dates look like the week view (SALES-WEEK-01 W6, Dec 10)

Owner 2026-12-10: "hindi ba dapat pati ung ALL nagbago din". The range view (All time, `?from&to`, `?span=all`) now renders the week
view's own blocks, fed from the range data by small pure adapters (`src/sales-range-week.ts`), so there is one Sales look and one basis
for every period: **filter bar** with one **Period** control (All time, the weekly reports newest first, the dates on screen, "Custom
range…" opens the calendar under the trigger; ‹ › step a custom span by its own length and are hidden on All time) and the same
one-select channel control → **sync strip** → **tiles** (Net with Gross under it, Orders, AOV for the span; the change vs the span before
only when `compareSpans` says it is fair, else "No fair comparison" with the reason once under the tiles; bars = the last 5 Monday-to-
Sunday weeks inside the span, a week cut short by the dates or today hatched; new `recentWeeks` on the range data so All time still
gets 5 bars) → coverage notes (amber, kept) → **Compare channels** (the week chart: Both | Gross | Net, every measure, per-channel change
vs the span before only for channels fully covered in both spans, Lazada and Offline ⓘ; a **By channel | Over time** switch keeps the
old Over time chart, `components/analyst/sales-range-over-time.tsx`) → **lower row** (Sales per ₱1 of ads = ROAS per ad report window
inside the span, the last 5, with the all-window ROAS under it; top products for the span by the channel filter, "Approximate" when
merged from several windows; Actions = the newest weekly report's top 3, "From the week of …", Show all) → Ask Coop box → "Where these
numbers come from" (kept). The week view's Week menu gets "All time" and the calendar too, and says **"No weekly reports yet"** instead of
an empty divider. The top bar's period switcher and "Custom dates" button are gone from Sales (both views carry the bar).
**Dropped on purpose:** the "Compare with the span before" toggle (the change shows whenever it is fair, like the week view), the Ad spend
and ROAS KPI tiles and the Exact/Partial tags (ads live in Compare channels' Ad spend/ROAS tabs and the ROAS panel; a partial ad
coverage note shows under the chart; coverage notes still say what is partial), the multi-select channel chips (one-select, as the week
view), the page title/back arrow (the Period trigger names the dates). Tests: `test/sales-range-week.test.ts` (tile Net = Σ chart Net,
fair change, bars, ads points, products, steps) and `recentWeeks` in `test/sales-range.test.ts`.
Also (own commit): the Custom range calendar opened on July (the first month with data). It now opens on the picked range's end month,
or today's month when nothing is picked, kept inside the data's first day to today (`src/calendar-month.ts` `openingMonth`, used by the shared
`components/ui/calendar.tsx`, so other calendars with no range also open on today's month).
Also (own commit): the "Shopee sales use the imported daily report (₱…). The digest published ₱…" line no longer sits above the week
page; it is one muted line in Compare channels' notes while Shopee is selected (owner 2026-12-10).

## Unreleased — Sales week view: ads payback, top products and top 3 actions (SALES-WEEK-01 W5, Dec 10)

Fifth slice of the owner's v9 Sales week mock: the **lower row**, three equal columns on desktop (stacked on a phone), titles only.
**Sales per ₱1 of ads:** Shopee's and Lazada's ROAS over the same 5 weeks as the tiles, one line each in the channel colour, the end
labelled ("Shopee ₱3.34"; the two labels nudge apart when close), the selected week's dot and date emphasised, hover a dot for its week
and value, a week with no ads export breaks the line instead of bridging it; the y-scale rounds to half pesos (`roasScale`). The
channel control dims the other line; Website or Offline alone says "No ad spend on Website/Offline". **Top products** of the selected
channel (top 5, value and units, a thin bar to scale); All shows the **biggest channel's** list (by the week's Net, first channel that
has a list) and the title says which ("Top products on Shopee"); Offline links to Offline Sales. **Actions:** the **top 3**, the first
action of each channel with the biggest channel first (reuses the Dec 9 `feat/overview-ux` rule), each tagged with its channel and
opening its steps; **"Show all N"** expands the full list in place, grouped by channel (biggest first) with the text filter and Hide
done; "Show top 3" folds it back. **Decision:** the old big actions grid (2 columns of cards, channel chips) at the top of the page is
gone; the actions now sit after the numbers, as the mock orders the page (filter bar → sync strip → tiles → Compare channels → lower
row). A single channel still shows its own detail sections after the lower row. Pure helpers in `src/sales-week-compare.ts`
(`adsSeries`, `roasScale`, `channelsBySize`, `topPerChannel`, `groupByChannel`) with tests in `test/sales-week-compare.test.ts`.

## Unreleased — Sales week view: Compare channels full width (SALES-WEEK-01 W4, Dec 10)

Fourth slice of the owner's v9 Sales week mock. **Compare channels** moves to full width under the tiles and **stays a vertical bar
chart, one group per channel** (Andrei's decision; never a table or another chart type). Measure tabs: **Revenue (default) · Orders ·
AOV · Units · Ad spend · ROAS**. Revenue gets **Both | Gross | Net** with **Both the default**: per channel a light (tinted) gross bar and
a solid net bar side by side, the value above each and "Gross" / "Net" under each, all on **one shared scale** (Gross and Net alone
still work). Under each channel name: its **change vs the week before** on the measure (Revenue: Net, or Gross when Gross is chosen).
Website and Offline read **"No ads"** on Ad spend and ROAS (not 0); any other missing figure is "—" with a plain-words note under the
chart (Website gross not read, Shopee units need the whole week, "No X for … this week"). The **channel filter dims** the other groups
(28% opacity) instead of removing them, so the comparison is always there. The ⓘ breakdowns stay beside the values: Lazada's gross to
net (beside Net in Both), Offline's net after event costs (beside Net), plus the "event costs not in yet" note. **Decision:** the chart
reads the same 5-week series as the tiles (`src/sales-week.ts`), so Σ chart Net = the Net tile and the per-channel change uses the
same week the tiles compare with. Pure helpers in `src/sales-week-compare.ts` (`compareGroups`, `barHeightPct`, `missingNotes`);
`RevenueBasisSwitch` gains an opt-in Both (the date-range view keeps Gross | Net). The old Compare chart (with its unused custom-range
branch, never passed since the range view took custom dates) and the "metric first" reordering of actions are gone; a single channel
now shows the chart (others dimmed) above its own detail. Phone: 2 groups per row, 160px plot, tabs 44px and scrolling inside the card.
Tests: `test/sales-week-compare.test.ts`.

## Unreleased — Sales week view: one-line Shopee sync strip (SALES-WEEK-01 W2, Dec 10)

Second slice of the owner's v9 Sales week mock. The big Shopee sync card on the week view is replaced by the mock's **one-line strip
under the filter bar**: left **"Loaded through <Mon 7 Dec>"** (the newest Shopee day with data; it lights up briefly when a sync moves
it forward) and **"Last run <ago>"** (plus "N days missing" when behind, and an ⓘ with the Shopee login and server lines); middle a
**4-step stepper Requested → Exporting → Importing → Done**, quiet when idle (small muted dots showing the last run), live while a
sync runs (the step pulses, a timer "0:12 of 1–4 min", "waking worker" while the server wakes; no pulse under reduced motion);
right **Sync now** ("Syncing…" and disabled while a sync runs, **Retry** after a failed or expired one, Cancel beside it for the
requester or an admin). Phone: the strip stacks, the button is full width at 44px, the step's timer sits on one line under the steps.
**Decision:** the steps are a pure mapping of the real job states (`src/shopee-sync/strip-model.ts`, built on `card-model.ts`'s
`statusMeta` / `syncButton` / `serverLine`, so strip and card cannot disagree): queued → Requested (waking worker when the server is
asleep), running → Exporting, awaiting_verification → Exporting "needs sign-in", importing → Importing, review → Importing "needs
review", done → all done, failed → Exporting or Importing (whether any day came back) "failed", expired → Requested "expired" / "did
not wake". Every message the card had stays, as one line under the strip: sign-in needed (admin gets the remote browser link, never a
password field), waiting for an admin, failed, expired / server did not wake, review with **Confirm and apply**, another person's
sync, sync not set up, the server's reason when Sync is off, and action errors. The status gains an additive `loadedThrough` (newest
loaded day). The card itself stays for the date-range view. The strip shows when Shopee is in the channel selection (as the card did).
Tests: `test/shopee-sync-strip-model.test.ts` (every job status, timer, notices), `loadedThrough` in `test/shopee-sync-status.test.ts`.

## Unreleased — Sales week view: KPI tiles on one basis (SALES-WEEK-01 W3, Dec 10)

Third slice of the owner's v9 Sales week mock. The old header (Total revenue · Total orders · Blended AOV with ▲▼ arrows) is replaced
by the mock's 3 tiles: **Net revenue** (hero, "Gross ₱X" under it), **Orders**, **Avg order value**, each with its change vs the week
before and **5 weekly bars** (the week and the 4 before it; this week primary, last week darker, the rest light; hover a bar for its
week and value; a week not in the archive keeps a faint stub and reads "not loaded"). The channel control drives them: one channel
shows only that channel and prefixes the labels ("Lazada net revenue"). **Why (W0 findings):** the old arrows left Offline out, compared
last week's Shopee **Buyers** with this week's orders (the daily-facts overlay ran on the current week only), took "the next row" as
last week, and the header Net kept Offline's event costs in while the chart took them out, so the header disagreed with its own weekly
totals and with Σ channel Net. **Fix:** one pure builder, `src/sales-week.ts` (`weekMetrics`, `weekSeries`; client-safe totals in
`src/sales-week-totals.ts`), builds every week the same way: Shopee from the imported daily facts on every week, Lazada gross from its
per-day gross, Website from the digest plus CRM gross, Offline from POS orders and the week's event costs. The page reads each source
once (digests, daily facts, POS orders, event costs, CRM orders) and builds 5 weeks matched by window (exactly 7 days apart, monthly
periods skipped). The Compare channels chart reads the same week object, so **Net tile = Σ chart Net**. **Decisions (owner defaults
2026-12-10):** Offline Net in the tile is after event costs (= chart); AOV is order revenue ÷ orders (event costs are not part of an
order, so not taken out); Website keeps cancelled orders in as its digest counts them, now said in the Net ⓘ and the Revenue hint.
Gross under Net is hidden and the missing channel named when a channel has no gross (Website without CRM). Tests:
`test/sales-week.test.ts` (Σ channel Net = tile, this week's bar = tile, change on the same basis with a prior week whose digest had
Buyers, Offline Net after event costs, 5-week window matching with gaps, channel filter). UI in `components/analyst/sales-week-tiles.tsx`.

## Unreleased — Sales week view: sticky week + channel filter bar (SALES-WEEK-01 W1, Dec 10)

First slice of the owner's v9 Sales week mock (plan `knowledge/tasks/2026-12-10-sales-week-redesign-plan.md`). The week view
(`/?channel=…&week=…`) opens on a sticky card: ‹ previous week · a **Week** button ("Nov 30 to Dec 6, 2026", calendar icon) whose
listbox lists the archived weekly digests newest first ("Latest" on the newest) plus **Custom range…** · next week ›, and a
**one-select channel control** (All channels, Shopee, Lazada, Website, Offline). **Decisions:** the bar replaces the round back
arrow, the serif date heading and the multi-select channel chips on this view, and the shell's top-bar period switcher and Custom
dates are hidden here (they stay on the date-range view); "Custom range…" opens that range view on the week's PH days. Channel
picks drive the same `selected` state the chips did (one channel still drills into its detail) and update `?channel=` with
`history.replaceState`, so the arrows, a reload or a shared link keep the channel without a server round trip. Every week link
names its week (no week in the link = All time, the Dec 9 "This week" bug). ‹ › are disabled at the ends of the archive; an
empty week keeps the bar so you can step out of it. Phone: stepper full width, channels scroll sideways, 44px targets, no page
sideways scroll. Built on Base UI Select + RadioGroup (keyboard, Esc, outside click). Monthly digests stay reachable from the
range view. Pure logic in `src/sales-week-nav.ts` (tested in `test/sales-week-nav.test.ts`); UI in
`components/analyst/sales-week-bar.tsx`, wired in `channel-compare.tsx`, `app/page.tsx`, `dashboard-shell.tsx`.

## v1.42.1 (Dec 10): Ask Coop fully hidden in the Nichido (non-Zoomy) view (prod release)

Owner ask: hide Ask Coop for now when a user switches to the Nichido view. The rail pill and `/api/chat` (403) were already
fenced to Zoomy, but two entry points leaked into non-Zoomy views: the floating ✨ "Ask coop" FAB (bottom-left, desktop) and the
⌘K / Ctrl+K shortcut, which opened a drawer whose every question then failed with the 403. **Decision:** gate at the one place all
entry points route through — `CoopChatProvider` takes `enabled` (shell passes `isZoomy`); when false it renders no FAB, no drawer
and binds no ⌘K. Covers the Goldline/Nichido view and the data-blind Coop Admin view alike. Turning it back on for Nichido later =
pass `enabled` for that view, but the chat reads only Zoomy digests, so it needs a Nichido data source first. Checked locally
as `DEV_AUTH_AS=goldline:company_admin` (no FAB, ⌘K does nothing) and as Zoomy (FAB + ⌘K open the chat). Code:
`components/analyst/coop-chat.tsx`, `components/analyst/dashboard-shell.tsx`.
## v1.42.0 (2026-12-09): P&L Marketplace GMV on Gross; Shopee/Lazada split in the Marketplace breakdown (prod release)

Ships the "P&L Marketplace GMV on Gross; Shopee/Lazada split" entry below (!298 develop, !299 staging). The GMV fix lands before the first
digest that keeps Lazada revenue as Net (Dec 7-13, built on the first Sync on/after Dec 14).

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

## v1.41.2 (2026-12-09): Lazada bar shows how its revenue is worked out (prod release)

Ships the "Lazada bar shows how its revenue is worked out" entry below (!295 develop, !296 staging).

## Unreleased — Lazada bar shows how its revenue is worked out (Dec 9)

Owner 2026-12-09, pointing at the Lazada bar in Compare channels: "dito dapat may tooltip". An ⓘ beside Lazada's value (Revenue, both
the date-range and weekly views, Gross or Net) now opens the working: Gross (order price before vouchers) − Zoomy's vouchers & LazCoins =
Net (Lazada Seller Center's Revenue), the row on screen in bold. Same pattern as Offline's event-cost breakdown (`OfflineNetTip`). Older
weekly digests with no voucher split say Gross and Net are the same. Code: `components/analyst/lazada-revenue-breakdown.tsx`.

## v1.41.1 (2026-12-09): Weekly view reads Lazada Gross from the digest's per-day gross (prod release)

Ships the "Weekly view: Lazada Gross from the digest's per-day gross" entry below (!292 develop, !293 staging), released with the backend
coop-pipeline #54/#55 (digests keep Lazada revenue = Net and add per-day gross).

## Unreleased — Weekly view: Lazada Gross from the digest's per-day gross (Dec 9)

Companion to the backend release of coop-pipeline #54/#55 (owner "go backend", 2026-12-09): weekly digests built from now on keep Lazada
revenue as **Net** (price − Zoomy's own vouchers and LazCoins, Seller Center's Revenue) and add a per-day `gross` (price before vouchers).
Without this, the WEEKLY view's Lazada "Gross" would have shown the Net figure, because it took the digest's revenue as gross. Now
`channelMetrics` sums `digest.daily.lazada[].gross` (`dailyGross`, falling back to revenue for older digests, whose revenue is already
price), and `NET_HINT_WEEK` says Lazada Net is after Zoomy's vouchers for weeks built from Dec 2026. Code: `src/custom-range.ts`
(`dailyGross`, tested), `components/analyst/channel-compare.tsx`, `components/analyst/revenue-basis-switch.tsx`.

## v1.41.0 (2026-12-09): Lazada Gross vs Net, Net tooltip, compare uses live for both spans (prod release)

Ships the "Lazada Gross vs Net; compare uses live for both spans" entry below (!289 develop, !290 staging). Lazada Gross = order price
before vouchers, Net = after Zoomy's own vouchers and LazCoins (Seller Center Revenue). Backend companion: coop-pipeline #55. Staging has
no Lazada token (owner skipped staging checks for this feature 2026-12-09); verified on PROD.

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

## v1.40.0 (2026-12-09): Lazada live on the Sales page, matching Seller Center (prod release)

Ships the "Lazada live on the Sales range view, matching Seller Center" entry below (!286 develop, !287 staging). Needs
`LAZADA_APP_KEY` / `LAZADA_APP_SECRET` on Vercel Production (added by the owner 2026-12-09) and reads the PROD `marketplace_tokens`
Lazada token. The staging browser check was skipped by the owner's call (staging has no Lazada token and no digests); verified on PROD.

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

## v1.39.0 (2026-12-07): Health Report P&L work (BHR-10 to BHR-15), Ask Coop P&L, Sales gross for every channel (prod release)

Catch-up version: these went to main Dec 3 to 7 as `release/<topic>-main` merges without a version bump or tag (see
`knowledge/lessons/2026-12-07-a-release-is-semver-tag-and-template.md`). v1.39.0 names everything shipped since v1.38.0:
- BHR-10 every P&L field editable or explained, History, CM3 by channel (!248)
- BHR-12 channel net and margin + Sales Gross | Net switch, SALES-GN-01 (!255)
- BHR-11 every P&L field editable through its breakdown (!264)
- BHR-13 CM1 to CM3 per channel on the cards, click a month for its breakdown (!267)
- BHR-14 Ask Coop answers P&L questions with get_plan_pnl (!270)
- BHR-15 Event costs in 4 lines, Offline net after event costs (!273); "Drivers" reads "Transport" (!276)
- Website gross on the weekly Sales view (!279)
- Shopee and Lazada gross; Gross is the default basis (!284)

The "Unreleased" entries below for these items are what this version ships.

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

## Unreleased — Production and staging build on our GitLab runner, not on Vercel (Dec 3)

Cloud Cost Audit follow-up, and a step to retiring GitHub. Main was still built by Vercel's GitHub integration (it had no `.gitlab-ci.yml`), and every build cost Vercel build time (~$0.036 each, ~24 a day across staging and production).
- **Main now deploys from GitLab only.** `vercel.json` sets `"deploymentEnabled": false` (as staging already does), so a merge to main no longer builds on Vercel. Push main to GitLab and the `deploy:production` job builds on Lance's Mac (`lance-macbook-stratty`), uploads only `.vercel/output` (`vercel deploy --prebuilt --prod`) and checks `/api/health` on coop-cedar. A release waits if that Mac is offline. Vercel time per deploy drops from ~145 s of building to ~17 s of uploading.
- **`scripts/ci/add-linux-natives.mjs`**: the Mac builds darwin-arm64 binaries; after `vercel build` this adds the linux x64 builds of `@napi-rs/canvas` (PDF renderer, both versions) and `sharp` from the lockfile's tarballs (integrity-checked), swaps them into every function and sets `x86_64`. Fails the job if a function would ship a native package without its linux build.
- Proven on staging Dec 3 (#968 to #971, 57928fe): a 4-page scan read with 5 bands per page and 43 to 67 row boxes (the renderer works), no runtime errors.
- `vercel pull` has no `--prod`, so `VERCEL_ENV` names the environment to pull. `.vercel/` is gitignored and removed after every job (pulled env secrets never stay on the runner).
- **Rollback:** set `PREBUILT: '0'` on `deploy:production` (Vercel builds it, still from GitLab), or restore the old `vercel.json` to go back to GitHub builds.

## Unreleased — Stop Vercel preview builds on release branches (Dec 2)

- `vercel.json` on `main` now sets `git.deploymentEnabled: { "release/**": false }`, so pushing a `release/*` branch no longer starts a Vercel build. About 100 unused builds a month (Cloud Cost Audit, Dec 1, fix 1; ~$10/mo of build CPU).
- `main` still builds and ships production on merge. `staging` and `develop` already had Git builds off (GitLab CI deploys staging), so nothing changes there.
- Trade-off: release PRs into `main` no longer get a Vercel preview or build check. Run `npm run build` on the release branch before opening the PR.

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

## Unreleased — Fix: false "This page was already uploaded" on pages 2 to 5 (Nov 30)

Owner QA (Nov 30): a Metro Alabang page 2 and an SM San Fernando page 2 both said "already uploaded" with 54 / 58 items differing, though they were different stores.
- Cause: the duplicate key is store · half-month · version · page. Pages 2 to 5 never print the store, so every store-less page got `unknown-store|…|pN` and matched every other store's same page. On Nichido prod all 12 duplicate warnings were this; no page with a real store was flagged.
- Decision: no store means we can't tell, not "same store". The read no longer saves a duplicate key for a store-less page (`duplicateCheckKey`), and the review banner ignores the `unknown-store|` keys older reads saved (`isMatchablePageKey`), so existing false banners clear with no re-read or data change.
- Unchanged: page 1 (store printed) re-uploads still warn with the count diff; the triage board's in-memory grouping (`formKey` / `pageKey`) is untouched. Trade-off: a re-scan of pages 2 to 5 isn't flagged until duplicates use the store inherited from page 1 (follow-up). A second commit still replaces the first's counts, so nothing double-counts.
- No SQL.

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
Dates are local working dates (GMT+8). Newest first.

## 2026-12-01 — Release v1.34.26: Reconcile's Link tooltips say what a link changes

PROD release (cherry-picked onto main after v1.34.25). SQL on Nichido prod first (owner OK, Dec 1): p16 (`reco_sku_stores`, one read-only function, service_role only). P3 of the Dec 1 "Not on Reconcile yet" plan:
- #961 Hovering Link to X (or Link after picking) on an unlinked Watsons SKU works out on the server which recommendations change this month for the store on screen or every store ("4 rows: Can't tell yet → Keep · 272 rows: not on Reconcile → Can't tell yet"), using the page's own rules (`cellFor` with an as-if-linked SKU). Changes that reach a recommendation are listed first. If the product already has a Watsons SKU, it says so before the click. Decision: no preview on the Written in tab (a write-in changes one store's count, and its add-or-keep question already shows that).

## 2026-12-01 — Release v1.34.25: Reconcile's Written in tab (handwritten products to link)

PROD release (cherry-picked onto main after v1.34.24). No SQL. P2 of the Dec 1 "Not on Reconcile yet" plan:
- #959 "Not on Reconcile yet" gets two tabs, Watsons SKUs and Written in. Written in lists the month's handwritten products with no catalog product (for the picked store), with spellings of one product grouped so one link covers them all ("So Natural (Final Powder)" + "SO NATURAL"), and the strip counts them too. Coop guesses the product from the words written. Decisions: a guess needs a shade word to match (the line alone, like "Pressed Powder", fits every shade), a tie is no guess, and "sure" only when one product has every word; on prod's names that gives Final Powder So Natural and Matte Lipstick Sugar Rush (sure), Juicy Lips Rasp Berry Float (not sure), and no guess for Amber (Pressed Powder). Linking reuses the written-in action and asks add-or-keep inline when the product already has a count there; there's no Undo for a write-in link (said in its tooltip), while Not a product has Undo.

## 2026-12-01 — Release v1.34.24: Reconcile shows what isn't on it yet (unlinked Watsons SKUs)

PROD release (cherry-picked onto main after v1.34.23). SQL on Nichido prod first (owner OK, Dec 1): p15 (`reco_unlinked_skus`, one read-only function, service_role only). Owner QA, Dec 1 ("are the products in Reconcile considering Unlinked Products?"; they weren't: Reconcile rows Coop products only):
- #957 An amber strip under Reconcile's headline: "17,344 units sold (9%) aren't on Reconcile yet. 69 Watsons SKUs have no Coop product…" (prod, Sept), with Show what's missing. A "Not on Reconcile yet" section under the table lists the month's unlinked SKUs for the picked store, largest first, with stores, units, Coop's guess and how sure, Link to X and Pick. Linking reuses SKU linking's actions (decision log, Undo toast) and the page recounts. Decisions: only for roles that see every store (links are company-wide), Link buttons for roles that edit; it replaces the grey "units on unlinked SKUs" line. P1 of the plan; written-ins (P2) and a hover preview of what a link changes (P3) follow.

## 2026-12-01 — Release v1.34.23: SKU linking under Check with an amber to-do count

PROD release (cherry-picked onto main after v1.34.22). No SQL. Owner QA, Dec 1 ("put the SKU Linking page under Check tabs; put a number on it also to attract eyes and warn users"):
- #955 Drawer Check is Flags · Reconcile · SKU linking. SKU linking carries an amber count of the decisions waiting there: Watsons SKUs that sold in the last 12 months with no product, plus written-in products to link (the same set as the page's tiles). Hover says how many units those SKUs sold that aren't counted yet. Only roles that can link see it; on the phone it sits in the More sheet with a dot on More. Decisions: amber, not red (unlinked SKUs skew Reconcile and Restock but never block a commit); 12-month window, not one month, so it matches the page. P0 of the Reconcile "Not on Reconcile yet" plan.
- Data (owner OK, Nichido prod): store 2166's four Oct 30 scan pages (p56, p57, p63, p64) were committed with misread years (2016, 2020, 2024) before the year snap. Moved to Sept 2026 across inventory (221 rows), flags, review corrections, the write-in and the uploads.

## 2026-12-01 — Release v1.34.22: colour-coded sheet tabs in the Excel viewer

PROD release (cherry-picked onto main after v1.34.21). No SQL. Owner QA, Dec 1 ("make this color coded instead so it is easily recognizable"):
- #951 Each sheet in the Uploads Excel viewer has its own colour (`--sheet-1..4`, light and dark): a dot on its tab, the open tab tinted in it (new opt-in `SegmentedControl tint`), and a matching line over the grid. Watsons' sheets keep fixed colours in every file (Per_Store_Per_SKU green = loaded into Sales, Per_SubClass_Per_SKU blue = categories, Per_SKU plum, Per_Store_Per_Class clay); hints say what Coop does with each. Decision: categorical hues, not the status trio, so a sheet never reads as a warning.

## 2026-12-01 — Release v1.34.21: disregard a BA flag; filter a BA's form by kind; Excel viewer on Uploads; backwards periods

PROD release (cherry-picked onto main after v1.34.20). SQL on Nichido prod first (owner OK, Dec 1): p14 (`flags.status` 'disregarded' + disregarded_by/_at/disregard_reason/_from, additive). Owner QA, Dec 1:
- #947 Disregard a flag: a role that edits and sees every store can take one of Coop's checks off a BA's scorecard. A confirmation dialog shows the points and tag before and after and needs a reason; who, when and why are kept; "Count it again" restores it. Check runs never reopen it. Decision: this reverses the Oct 26 "no dismiss" rule (M2) one flag at a time, on purpose; Justin and his dad should know.
- #947 Filter a BA's form by Messy handwriting / Incorrect total / Padding (dots, counts, hints); jumps to the first page with that kind.
- #948 Uploads: a Watsons .xlsx or POS .csv opens in a full-width, Excel-like sheet viewer (sheet tabs, pinned column letters and row numbers, search, paging, served a page at a time) instead of downloading.
- #942 A period written backwards ("October-16 / October-01") reads as the 16th to the month's end; the scorecard form header reads "form page 2 · the only page saved for this period", never "page 2 of 1". The Lee Plaza page already committed as Oct 1 to 16 was left as is (owner decision).
- Padding: every 0 counts as Padding by the Oct 26 rule (Q13), as confirmed with the owner; no change.

## 2026-12-01 — Release v1.34.20: impeccable detector ignores the chat markdown security test

PROD release (cherry-picked onto main after v1.34.19). No SQL, env vars, flags or UI changes. #946: `.impeccable/config.json` (force-added; `.impeccable/` stays ignored for the local hook cache) with one `broken-image` ignore scoped to `test/chat-markdown.test.tsx`, a fixture that asserts model-written image markdown renders no `<img>`.

## 2026-12-01 — Release v1.34.19: Reconcile headline counts checked lines; "Can't tell yet" chips restyled and explained on hover

PROD release (cherry-picked onto main after v1.34.18). No SQL, env vars or flags. #944, owner QA Dec 1 ("What does pairs mean? Why is it 33k+?"):
- The headline reads "179 of 568 checked pairs need a step" instead of "of 33,867 pairs" (32,723 of those were "Can't tell yet" lines at the 295 stores with no scanned form). Hover card: what a pair and "checked" mean, a to-scale breakdown, and how many stores have a form.
- "Can't tell yet" reasons: one rounded group each (icon, name, count badge, fix link), every chip and fix explained on hover; labels truncate on phones.
- coop-design: denominator rule + corrections log.

## 2026-12-01 — Release v1.34.18: duplicate check for pages 2 to 5 follows their form's page 1

PROD release (cherry-picked onto main after v1.34.17). No SQL, env vars or flags. #937, owner decision Dec 1 after v1.34.9 removed the false "already uploaded" matches:
- A store-less page 2 to 5 now finds its own physical form in its scan drop, takes the form's page with the store (page 1, else the lowest), finds the latest other upload of that page, and compares against the same page number there. The banner adds "matched through page 1 of this form, which has the store".
- A form whose pages read two different stores matches nothing; a page never matches itself; a re-upload under the same name is its own drop.
- Staging check: 300 store-less pages, 47 matched (all same-scan re-uploads, same page, identical counts), 0 wrong. Prod has no re-uploaded page 1 yet, so the banner appears only once a real re-scan comes in.

## 2026-12-01 — Release v1.34.17: regression fixes for v1.34.16 (BA on Flags and the review)

PROD release (cherry-picked onto main after v1.34.16). No SQL, env vars or flags. #940, from the regression review the owner asked for after v1.34.16:
- Flags: pages in review read the period as "10/31" (not a date) and their form has no period, so the store-BA lookup never ran and store 317 still showed "Aia Nikta Trazona". The lookup now takes the page sort's date (classification), year-checked against the scan, as the review's Period field does.
- Review: only a BA the reviewer picks or types counts as typed (`baTyped` can respell a roster BA everywhere at commit). A restored draft or a name carried from the previous page no longer does; the carry fills the BA only when there is no default.
- Flags: the committed BA is read with one row per page instead of every inventory row.

## 2026-12-01 — Release v1.34.16: BA field on every page review; scan beside a BA's form; scorecard skeleton; Run checks explained

PROD release (cherry-picked onto main after v1.34.15). No SQL, env vars or flags. Owner QA, Dec 1:
- #936: a page opened from Flags had no BA field, so a misread BA ("Aia Nikta Trazona") could only be committed as read, and Flags showed each page's raw read (a different spelling per page) even on committed pages. Every page review now has the BA field, defaulting to `shownBa`: a recorded spelling of the read, else the store's BA for the period from the BA list, else the read, with a note when it isn't the page's own read. Flags shows the committed BA, or that default for pages in review. Decision: the store's listed BA wins over a first-name misread only as a default the reviewer can change; no prompt at commit (owner declined one).
- Same day, prod data fix (owner OK): Leonilsa Ramos, Ma Jofia C. Lucero and Marissa Dimaampao merged into Leonisa Ramos, Ma. Sofia Lucero and Vanessa Diumampo (inventory, flags, review_corrections; orphan `bas` rows removed). Diumampo is the right spelling.
- #938: the BA scorecard tab showed All flags for seconds (a `?view=` tab never shows `loading.tsx`); each Flags view now streams in a Suspense keyed by the view with its own skeleton. A BA's form on the scorecard has the scan beside it (same viewer as the review, pointer on the first flagged row, then the row hovered or tapped). Run checks has a tooltip that says what it checks, "Checking…" while it runs, and a green result beside it that says what changed.

## 2026-12-01 — Release v1.34.15: products written in that aren't in the catalog are kept and linked; Pulled out mark

PROD release (cherry-picked onto main after v1.34.14). SQL on Nichido prod first (owner OK, Dec 1): p13 (`written_in_counts`, additive) and p13b (recovered 10 written-in rows that earlier commits dropped, from 9 committed pages: Raspberry Float, Soft Black, SO NATURAL, Amber, Sugar rush, ...). No env vars or flags. #934: Add product accepts a product not in the catalog (written price optional); commits keep code-less rows instead of dropping them; SKU Linking lists them to link (counts move into Inventory; add or keep an existing count) or mark not a product; "Pulled out" mark (counted and valued, badged on Inventory, restock treats it as leaving); totals check values written-in rows at their written price.

## 2026-12-01 — Release v1.34.14: the paper-TOTAL pointer says so

PROD release (cherry-picked onto main after v1.34.13). No SQL, env vars or flags. #932: while the scan points at the paper's TOTAL (hovering the Totals check), its toolbar reads "Pointing at the paper TOTAL"; pointing at any product row (hover or keyboard) turns it off.

## 2026-11-30 — Release v1.34.13: hotfix, scan pointers never jump to another row

PROD hotfix (cherry-picked onto main after v1.34.12). No SQL, env vars or flags. #930: on faint, broken row rules v1.34.12's snapping could move a pointer a full row off (Honey Waffle on Caramel Swirl, Tweezer on Twissor). Pointers now snap to the printed lines only when they agree with the reader's box, and otherwise keep the box, bent like the paper; a pointer never moves more than about a quarter of a row. Follow-up open: reader boxes that drift up on some pages.

## 2026-11-30 — Release v1.34.12: scan pointers follow the paper's printed lines; write-ins sit where they're written

PROD release (cherry-picked onto main after v1.34.11). No SQL, env vars or flags. #928: the scan's printed lines are traced (on demand from the stored scan, cached; no AI cost) and each row's pointer snaps to the two lines around it as a curved band, so curled and arced sheets line up; the mouse guide follows them too. The reader says which printed row a handwritten row sits under and Coop places it there; one it can't place gets no pointer and a toolbar note. The coop-design skill gains the rule.

## 2026-11-30 — Release v1.34.11: leave guard only after real edits; answered band prices stay in Needs review

PROD release (cherry-picked onto main after v1.34.10). No SQL, env vars or flags. #926: "Leave without committing?" asks only when counts, added products, or the store, period or BA were changed in this browser (not after a band price pick or a Looks right tick); an answered band price flag stays in Needs review, resolved, on the page and batch reviews. The coop-design skill gains both rules.

## 2026-11-30 — Release v1.34.10: scan progress tiles open their page, with a Mac-dock hover

PROD release (cherry-picked onto main after v1.34.9). No SQL, env vars or flags (the strip shows where `GOLDLINE_END_MOMENTS_COMPANIES` is on, as before). #922: each page tile under "Page n of N" links to its page (styled tooltip, full-height hit area, prefetch on hover); hovering magnifies the tile and its neighbours like the Mac dock; the `coop-design` skill gains the rule and a corrections-log entry.

## 2026-11-30 — Release v1.34.9: no false "already uploaded" on pages 2 to 5

PROD release (cherry-picked onto main after v1.34.8). No SQL, env vars or flags. #923: pages with no store (pages 2 to 5 never print it) no longer save the shared `unknown-store` duplicate key, and the review banner ignores the ones older reads saved, so the 12 false "This page was already uploaded" banners on Nichido prod clear without a re-read. Page 1 re-upload warnings are unchanged.

## 2026-11-30 — Release v1.34.8: the coop-design skill

PROD release (cherry-picked onto main after v1.34.7). Docs only: no app change, SQL, env vars or flags. #920: `.claude/skills/coop-design/` (house UI rules from owner QA, shared components, motion values, pre-ship checklist, corrections log).

## 2026-11-30 — Release v1.34.7: Inventory filter colours, Stores refresh, Reconcile switcher, PO form review

PROD release (cherry-picked onto main after v1.34.6). No SQL, env vars or flags. #914: colour-coded Inventory status filter with hover explanations; Stores page shorter restock note and modern stat tiles. #915: Reconcile keeps one header across By store / By product / PO form (route group), sliding interruptible switcher, own skeletons. #916: View PO form, and a side-by-side PO review (workbook drawn as printed, lines tied to products, two-way picking). #917: PO rows show they're clickable on hover. #918: PO form opens on a Clean view grouped by product family (As printed one click away); turning the page no longer snaps back to a picked product.

## 2026-11-30 — Release v1.34.6: light mode balanced with dark

PROD release (cherry-picked onto main after v1.34.5). No SQL, env vars or flags. #912: light-mode secondary text (#67625A, 5.4:1 from 3.4:1) and status inks clear WCAG AA; canvas #F6F2EC, hairline #DAD2C5 and a light-only soft card shadow so surfaces lift like they do in dark mode. Dark mode unchanged.

## 2026-11-30 — Release v1.34.5: every dropdown is Coop's own styled select

PROD release (cherry-picked onto main after v1.34.4). No SQL, env vars or flags. #910: `NativeSelect` is the app's styled select (same `<select>` API), and every raw `<select>` moved to it. Main's Zoomy inventory page also has a Venue filter that staging doesn't (pre-existing drift); it is converted here too, so no browser-drawn dropdown is left on prod.

## 2026-11-30 — Release v1.34.4: tabs glide (Restock, Flags, BAs)

PROD release (cherry-picked onto main after v1.34.3). No SQL, env vars or flags. #908: one tab bar (`UnderlineTabs`) for Restock, Flags and BAs; the indicator glides to the tab you pick and carries on across the navigation; content fades up on each switch; Restock's three views share one header so nothing shifts.

## 2026-11-30 — Release v1.34.3: one pagination bar everywhere, per-page picker, tabular numbers

PROD release (cherry-picked onto main after v1.34.2). No SQL, env vars or flags. #906: every paged list ends with the same bar (range and Per page 10/20/50/100 on the left, page numbers on the right); tiles keep 12 without a picker; Reconcile's All stores reads `?size=`; table numbers are tabular. Cherry-pick conflict in `inventory-table.tsx` (Zoomy) resolved to the new bar; that file and `globals.css` keep their existing main-only differences from staging (unrelated to this release).

## 2026-11-30 — Release v1.34.2: Flags rows work, then slide away; rounded return mark on tiles (Nichido)

PROD release (cherry-picked onto main after v1.34.1). No SQL, env vars or flags. #904: an action on a Flags or SKU linking row shows the row working (dimmed, locked, a thin sweep along its foot) until the server answers, then it fades and folds away while the rows below glide up; coming back from a Flags tile marks it with a rounded ring instead of a square box.

## 2026-11-30 — Release v1.34.1: Flags confirmations float on screen (Nichido)

PROD release (cherry-picked onto main after v1.34.0). No SQL, env vars or flags. #902: the Flags hub's toast ("Flag cleared", "₱199 kept for this form") floats bottom right over the screen instead of sitting at the bottom of the page, like every other toast.

## 2026-11-30 — Release v1.34.0: peak-end moments, faster page review, matching skeletons (Nichido)

PROD release (cherry-picked onto main after v1.33.16): #886, #888, #892, #893, #894, #898, #899, #900, the peak-end / Doherty plan plus owner QA fixes. Code identical to staging for all 48 files.
- **SQL:** `p12_scan_pulse` applied on Nichido prod (additive; RLS on; anon/authenticated revoked).
- **Env:** `GOLDLINE_END_MOMENTS_COMPANIES=goldline` on Production (owner OK, Nov 30): Scan filed card, Flags cleared states, progress strip and halfway note, "(Ready)" tab title and opt-in notice, start reviewing mid-read, recovery card, Month counted, the one-tap pulse.
- **Unflagged:** page review speed (scan-scoped stepper, parallel reads, next page preloaded, press feedback); classify no longer hides out-of-credits errors as blank pages; Reconcile layout and Back to Reconcile; Restock run-date calendar; per-page skeletons with a sweep and no flash.

## 2026-11-30 — Release v1.33.16: searchable Inventory pickers; modern sign-in screen

PROD release (cherry-picked onto main after v1.33.15). No SQL, env vars or flags. #886, #888, #892 to #894 (other review work) stay on staging.

- **Inventory pickers** (#895): the store picker (Inventory, product page, Actions) and the product line filter are the searchable combobox.
- **Sign-in** (#896): two panes on a wide screen (brand with an illustrative showcase, sign-in with one primary Google button and an invitation note); a refused account gets a plain message.

## 2026-11-30 — Release v1.33.15: Flags rows with colored prices, action tooltips, and Open page that jumps to the product (Nichido)

PROD release (cherry-picked onto main after v1.33.14). No SQL, env vars or flags. #886 (review perf) stays on staging.

- **Flags rows** (#890): the BA's price is green like "Use ₱X", the printed price outlined like "Keep ₱Y"; tooltips on Use, Keep, Clear, Remark, Reopen and the open arrow say what happens; Open page scrolls the review to the flagged product's row, outlined, with the scan pointed at it.

## 2026-11-30 — Release v1.33.14: hover a Flags tile for what it means, with a real example (Nichido)

PROD release (cherry-picked onto main after v1.33.13). No SQL, env vars or flags. #886 (review perf) stays on staging, not in this release.

- **Flags tile hover** (#887): a small card with one plain sentence on what the flag means, one real flag from the owners' forms (product, what was seen, store · page · BA), and the count with where it is. Clicking still opens the tile.

## 2026-11-30 — Release v1.33.13: "View all" categories no longer stretches the units chart (Nichido)

PROD release (cherry-picked onto main after v1.33.12). No SQL, env vars or flags.

- **Overview** (#884): side by side, "View all" on Top categories keeps the card's height and scrolls the list inside it, so the "Units sold, last 12 months" bars no longer stretch down the page. Stacked below xl the list grows as before.

## 2026-11-30 — Release v1.33.12: Flags in To do and Handled, in categories named for the job (Nichido)

PROD release (cherry-picked onto main after v1.33.11). No SQL, env vars or flags.

- **Flags To do / Handled** (#882): To do opens first; a committed page hands its flags to Handled (owner, Nov 30), so Coop's checks live there and still count on the BA scorecard (unchanged). Categories: Prices to pick (blocks commit), Counts don't add up, Stock vs POS sales, Hard to read, Damage and other, Worth knowing (collapsed). Handled rows say how. Drawer Flags count = To do without notes, refreshed by a `gl-flags` cache tag. Fix: the hub's Export CSV now follows the view and includes closed flags. Prod at release: To do 73 (68 band prices) + 389 worth knowing, Handled 795.

## 2026-11-30 — Release v1.33.11: a period that ends before it starts uses the form's half-month (Nichido)

PROD release (cherry-picked onto main after v1.33.10). No SQL, env vars or flags.

- **Inverted period** (#880): "October-16-2026 to October-01-2026" now reads as Oct 16 to 31 with an amber note saying what was written. A start on the 16th or later runs to the month's end, a start on the 1st to the 15th; other backwards pairs are swapped. Worked out on page open, so uncommitted pages need no re-read. The hyphenated month-name date shape is read too.

## 2026-11-29 — Release v1.33.10: drawer in WORK and CHECK sections with live counts; jump to any page from "Page n of N" (Nichido)

PROD release (cherry-picked onto main after v1.33.9). No SQL, env vars or flags.

- **Drawer** (#878): Overview, WORK (Uploads, Inventory, Restock, Orders), CHECK (Flags, Reconcile), More (SKU linking, BAs, Stores, Actions, Health), Settings at the bottom. Live counts on Uploads (pages to review) and Flags (open to act on, red when any need you). Phone bar: Uploads, Inventory, Flags, Reconcile, More.
- **Page picker** (#878): "Page n of N" opens "Go to page" plus a status-colored grid of the pages the arrows walk.

## 2026-11-29 — Release v1.33.9: review corrections log; TOTAL pointer, month-end dates, drafts + leave warning, floating commit bar, closest stores (Nichido)

PROD release (cherry-picked onto main after v1.33.8). **SQL applied on Nichido prod before this release (owner OK):** `p11_review_corrections.sql` (new table, RLS on, service role only) and the `p11b` backfill: 27 count corrections on 17 pages, 4 store codes, 32 BA spellings.

- **Review corrections log** (#876): every value a reviewer changes (counts, added products, store, period, BA, band price) is logged at commit against the page's first read (kept on reopen), with the reader's confidence and alternative, the BA, reviewer and time. This collects data for a later per-BA handwriting learner.
- **Page review** (#875): hovering the totals points the scan at the paper's TOTAL; "Sept 16 to 31" reads as Sep 30 (was the 28th) with a note; edits autosave as a draft with "Leave without committing?" on navigation; a floating commit bar on long reviews; closest-store suggestions in the store picker.

## 2026-11-29 — Release v1.33.8: BA picker lists every recorded BA; no closest match across first names (Nichido)

PROD release (cherry-picked onto main after v1.33.7). No SQL, env vars or flags.

- **BA picker** (#873): every recorded BA is pickable (not only those assigned to a store); "closest match" never crosses to an unrelated first name (Vanessa Diumampo no longer gets Marilyn Dumampo).
- **Prod data** (owner OK, done before this release): store 854 Jul 16 to 31 → Vanessa Diumampo; the misread "Marilyn Dumampo" was removed from the roster.

## 2026-11-29 — Release v1.33.7: compact page review; Inventory flags a form's picked price (Nichido)

PROD release (cherry-picked onto main after v1.33.6). No SQL, env vars or flags.

- **Page review** (#870): the top is compact, so the rows show on first open (first row at 788px on 1440×900). The paper TOTAL is a real input (pencil, dashed while empty, "✓ Saved") beside Coop's count, with one colored pill. A slimmer confidence card; the year correction in amber and the BA note in blue; "Inventory form · V2 · page 5 of 5"; the Flag n / N stepper removed.
- **Inventory page** (#871): a store whose latest count was committed at a picked band price ("Use ₱150") shows it in amber ("₱150 · Form price · catalog ₱368", or "Form ₱150 · 1 store" across stores), and its stock is valued at that price. The summary says "N items at a form price". On prod today: 34 items at 1 store.

## 2026-11-29 — Release v1.33.6: Totals check redesigned; pages whose paper TOTAL doesn't match are flagged (Nichido)

PROD release (cherry-picked onto main after v1.33.5). **p10_review_marks_total.sql applied on Nichido prod before this release** (widens `review_marks.kind` with `'total'`; 569 existing marks untouched).

- **Totals check** (#868): "Coop counted" and "Paper TOTAL" tiles, one status pill (Not checked yet / ✓ Matches the paper / ₱556 more than the paper), and when off, the exact count changes that would close the gap, each jumping to its row.
- **Flag** (#868): a committed page more than ₱1 off gets a page-level "Paper total doesn't match" review mark in the Flags hub (both totals in the reason; never counts against the BA), kept in sync on save, commit and reopen.

## 2026-11-29 — Release v1.33.5: the total written on the form is saved with the page (Nichido)

PROD release (cherry-picked onto main after v1.33.4). Owner QA: totals typed into "Total written on the form" were lost (the box was a browser-only check). Totals typed before this release can't be recovered.

- **Written total** (#866): saved on the page's read (`form_total`, no schema change) when the field loses focus, on Enter, and before commit; can be filled in on committed pages; kept across re-read and reopen. The ending value is unchanged (counts × price).
- No SQL, env vars or flags.

## 2026-11-29 — Release v1.33.4: the BA picker suggests the closest recorded name (Nichido)

PROD release (cherry-picked onto main after v1.33.3).

- **BA picker** (#864): when the name on the field isn't a recorded spelling, the closest recorded BA names lead the list ("Carmie M. Caridad · closest · this store" for a read "Cirra M. Caridad"); while typing, close matches come before plain matches and "Use “…” · new name". Only recorded roster names are suggested (`closestBas`, unit-tested).
- No SQL, env vars or flags.

## 2026-11-29 — Release v1.33.3: BA is a real picker; store list stays readable; pickers focus their search (Nichido)

PROD release (cherry-picked onto main after v1.33.2).

- **BA on the form** (#862): the same searchable picker as Store (this store's BA first, the roster, "Use “…” · new name"), replacing the browser's datalist ▼.
- **Pickers** (#862): the panel is at least 20rem wide (the store list on "Other" pages like 71 was ~90px), and the search box really gets focus on open (it didn't, anywhere this picker is used). The store's "Other store code…" reads "Other" on its button.
- No SQL, env vars or flags.

## 2026-11-29 — Release v1.33.2: a committed page shows its flags as resolved (Nichido)

PROD release (cherry-picked onto the v1.33.1 release, after #858). Owner QA (prod, Oct 30 scan page 77): a committed page read "0 of 4 resolved" with "Needs review 4" and red-tinted rows.

- **Committed page** (#859): commit only goes through once every flag is answered, so a committed page starts with all flags resolved: "✓ All N resolved", tab "Flagged N", no red tint, and a green "Resolved" by each flagged row's Flag button. "All N resolved" also shows on a page in review once the last flag is answered.
- No SQL, env vars or flags.

## 2026-11-29 — Release v1.33.1: BA names: your typed spelling wins, Fix spelling on the BAs page, scan-wide spelling; committed pages show what was committed (Nichido)

PROD release (cherry-picked onto main after v1.33.0). Owner QA Nov 29: store 854's BA "Vanessa Diomampo" read 17 ways over 25 pages; the roster kept the first committed misspelling ("Vanessa Diampo") and swapped reviewers' corrections back to it.

- **Typed spelling wins** (#858): a BA name the reviewer changes is saved as typed; when exactly one roster BA is the same person spelled differently, it is renamed everywhere (roster, counts, checks), with a note on commit.
- **Fix spelling** on the BAs page (#858): one-transaction rename of a BA, its counts and checks; refuses a name another BA has. **Needs `supabase/nichido/p9_rename_ba.sql` on Nichido prod: applied Nov 29 (owner OK).**
- **Scan-wide spelling** (#858): a form's BA is spelled the way the store's whole scan reads it most, not just that form's 5 pages.
- **Committed pages show what was committed** (#858): store, period, BA and each row's counts as saved, not the raw read.
- Prod data fixed by hand Nov 29 (owner OK): "Vanessa Diampo" renamed "Vanessa Diomampo" on the roster, 241 counts and 87 checks.

## 2026-11-29 — Release v1.33.0: page review says what it's doing (Reopening, Committed), and the calendar jumps to a month or year (Coop, Nichido)

PROD release (cherry-picked onto main after v1.32.0). Owner QA Nov 29: Reopen looked like nothing happened, older years took many chevron clicks, and "Commit and go to next page" flickered with no sign it landed.

- **Reopen** (#856): the dialog reads "Reopening…", then the committed banner becomes "Reopening for review…" with a spinner and a sweep until the page is back in review.
- **Calendar** (#856): the month and year in the header open a month grid and a 12-year grid (future and out-of-range greyed out). Shared by Period, Transactions, Events and the other date pickers.
- **Commit** (#856): the button turns "Committed"; with a next page, a card (self-drawing check, "Page 26 of 30 committed · 58 rows into Store 88", "Opening the next page") stays up until the next page is on screen (new `app/uploads/layout.tsx`, 15s fallback).
- Reduced motion: static, fades only. No SQL, env vars or flags.

## 2026-11-27 — Release v1.32.0: rows fade and slide instead of jumping, with Undo (Coop, Nichido)

PROD release (cherry-picked onto main after v1.31.2). From a UI tip the owner shared (The Glide Studio reel: "Fade the row, slide the rest up, offer undo."). Decided: no Undo on Uploads deletes (keep the confirm dialog), View Transitions for grids, 6s Undo toast.

- **Scan review** (#852): removing an added product row fades it, the rows below glide up, focus moves to the next row, and a toast "Removed 24HRTEEP" offers **Undo** (puts it back in place with its "Product written in" flag). Shared `components/analyst/leaving.ts`, taken from the Flags hub (no visual change there).
- **SKU links** (#853): approve, reject, link, unlink, decommission, bring back and history Undo fold the row away before the refresh, and a toast offers **Undo** for the logged decision. Remarks and notes are unchanged.
- **Upload list** (#853): "Remove from the list" folds the row and moves focus to the next one.
- **Uploads and the scan board** (#854): a deleted scan or file fades and the tiles or rows after it glide into place; filing a store moves its card to its store's section in a View Transition instead of jumping. Instant with reduced motion or in browsers without View Transitions.
- No SQL, no env vars, no flags.

## 2026-11-27 — Release v1.31.2: page review year follows the scan; Period is one field with Coop's calendar (Nichido)

PROD release (cherry-picked onto main after v1.31.1). Owner QA Nov 27: most reviewed pages showed the wrong period year (39 of 112 dated prod pages read 2016 to 2025 for a handwritten 2026; month and day right).

- **Year** (#850): the review fills a misread year with the year most of the page's scan reads (as the scan board already did), and says so: "Year read as 2024; using 2026 like the rest of this scan." Every uncommitted page, no re-read. A reopened page keeps its committed period.
- **Period field** (#850): one field ("Sep 16 to 30, 2026") opening Coop's own range calendar with the month's two cut-offs one tap away, replacing the browser's date boxes. Store | Period | BA in one row on a wide card.
- Already committed with a wrong year (owner reopens in Coop): Oct 30 p52, p56, p57, p58, p62, p63, p64.

## 2026-11-27 — Release v1.31.1: page review Store / period / BA block made calmer; "Looks right" keeps your place (Nichido)

PROD release (cherry-picked onto main after v1.31.0). Owner QA on the page review, Nov 27.

- **Store, period and BA** (#848): a grid sized by the card, not the window. One column when narrow; Store | BA over Period start | Period end from about 32rem, labels top-aligned, full-width fields, the BA hint under its own field, the "Coop read Store …" line under the heading, the amber store warning stacking when narrow.
- **"Looks right"** (#848): goes to the next open flag below the row you answered, not back to the first open flag on the page (an open band price flag above used to pull you to the top).

## 2026-11-27 — Release v1.31.0: Reopen a committed page for review; Individual Flare is a printed row; band price buttons say "whole band" (Nichido)

PROD release (cherry-picked onto main after v1.30.1). QA on the prod Oct 30 scan, owner decisions Nov 27 (plan: `knowledge/tasks/2026-11-27-reopen-flare-band-wording.md`), verified on Staging first.

- **Reopen for review** (#844): a committed page's banner has "Reopen for review" for anyone who can commit (within their stores), behind a confirmation that shows the counts leaving Inventory, the store and period, and the checks that close. The page comes back with the counts, store, period, BA and price picks it was committed with (restored from Inventory, no new read); one transaction (`reopen_upload`). Its checks that stop firing close as **withdrawn** and no longer count against the BA; re-committing runs the checks again. **Needs `supabase/nichido/p8_reopen.sql` on Nichido prod.**
- **Individual Flare** (#842): some V1 page 5 prints (stores 5300, 296) carry an INDIVIDUAL FLARE band (`ELIF3125B`, ₱238, O/S printed) that the template lacked, so it showed as "Product written in" and blocked commit. Now an optional template row: a printed row on copies that have it, nothing on copies that don't; its O/S stays a quiet note. Real write-ins (Raspberry Float) stay flagged.
- **Band price buttons** (#843): "Use ₱180 for all 10" and "Applies to the whole band, this form only." (the pick always priced the whole band). Decided too: a band kept at the printed price never puts a point on the BA.

## 2026-11-26 — Release v1.30.1: Uploads tiles count "need a store" the way the board files pages; one period per form (Nichido)

PROD release (cherry-picked onto main after v1.30.0). Owner asked after reviewing the fresh v1.30.0 uploads on prod: the tiles said 17 / 13 / 16 pages need a store while the scan board had filed 10 / 8 / 4 of them under their form's store. No SQL, no env change.

- **Tiles and Commit all** (#840): a page that takes its store from its own form counts as having one (`storesFromForm`, batches kept apart).
- **One period per form** (#840): a page that read no period takes the one most of its form's pages read (a tie fills nothing), so it doesn't move to "need a date" and groups with its form on the board.

## 2026-11-26 — Release v1.30.0: store codes and BA names read right (header crops, name and form checks), version check fixed, relabelled columns flagged (Nichido)

PROD release (cherry-picked onto main after v1.29.1): QA findings of Nov 26 and the fixes measured on the Staging test runs that day. Owner decisions Nov 26: promote to prod for the owner's review there; turn on header crops, the BA roster for the reader, and reader flags in prod with the release. No SQL.

- **Store code** (#831, #833, #836): a read code is checked against the written store name (2414 Pulilan read as 2944/2410/2494/2140 is auto-corrected and flagged, undoable); name matching tolerates cut registry names, abbreviations and slips ("Rob Malolos" → 1334); pages with no usable code take the code their own form read ("Lee Plaza Dipolog" pages 2 to 5 → 1325). Doubts show beside Store on the page review.
- **Header crops** (#835, `GOLDLINE_HEADER_CROP_COMPANIES=goldline`): the reader gets 300 dpi crops of the header. Staging: store codes right 24 vs 15 of 55 pages, BA names missing 9 → 3; about +$0.35 per 98-page scan.
- **BA names** (#837, #838, `GOLDLINE_BA_HINT_COMPANIES=goldline`): the pages of one form agree on one BA name; the roster no longer adds a BA per spelling; the roster (learned from committed forms) is passed to the reader as a dictionary.
- **Form version** (#831, #832): the Delivery-column check no longer runs out of room (500 → 4000 tokens) and reads the printed column numbers (p30 V1/V2 flip fixed); a page nothing proves is flagged "Form version unsure"; no retry on Legacy pages.
- **Reader flags** (#831, `GOLDLINE_READ_MARKS=1`, newly on in prod): "Columns changed" when a BA relabels the printed headers, now on Legacy too (FYI); BA notes and Damage; the store / version doubt as a "Take a look" mark. Review shows the printed Legacy header under each column.
- **Uploads** (#834): a multi-scan upload keeps a row per scan in the panel.

## 2026-11-26 — Release v1.29.1: Uploads tiles say what the file is, Type filter in the same words

PROD release (cherry-picked onto main after v1.29.0). Owner asked to promote it right after staging.

- **Uploads** (#829): each tile leads its tags with the drop's type, using the drop zone's color-coded format badge plus the name in words (Inventory form, Watsons sales, Sales export, or **Mixed** for a drop holding more than one kind). The Type filter uses the same words and adds **Mixed**; in Grouped view the type is matched per drop. No SQL, no env change.

## 2026-11-26 — Release v1.29.0: Flags hub, band prices and O/S on review, Overview to Stores by month (Nichido)

PROD release of Nichido work from staging (cherry-picked onto main after v1.28.1, plan `knowledge/tasks/2026-11-26-nichido-prod-release-v1.29.0.md`). Owner decisions Nov 26: all five groups in one release, the Flags hub on at release, and every page in review re-read afterwards.

- **Review QA fixes (QA San Pablo):** a heading band priced differently on the paper gets one flag and the reviewer picks the price (#808); "O/S" written in a cell reads as 0 and an O/S-only row goes to review once (#809); "O/S" printed on the form is a note, not a count, band flags tuned, one click for every paper price on a page (#812). Needs SQL `supabase/nichido/p7_review_marks_price.sql` on Nichido Prod (applied before this merge).
- **Flags hub** (#822, #826, #827): `/flags` opens on All flags, square tiles per kind (Needs you tinted), a tile opens its flags in place, 25 a page, compact rows with a colored "what to do" pill; Open page then "Back to <tile>" returns to the same tile, page and scroll. BA scorecard is the second tab, unchanged. On with `GOLDLINE_FLAGS_HUB=1` on Production.
- **Overview to Stores by month** (#795): each month of the Overview trend opens Stores filtered to that month. Needs SQL `supabase/nichido/f2h_sales_by_store_month.sql` on Nichido Prod (applied before this merge).
- **Reconcile** (#819, #821): the page top is compact so the table is above the fold; Reco pills use short names with a hover card.
- **Uploads** (#814): themed filter dropdowns, one date-range pill, an animated Filters button.
- Not in this release (staging only on purpose): the GitLab staging deploys and `vercel.json` change, the temporary L7 spike route, and Zoomy/Coop staging items.
- Pages read before this release show no band price flags or O/S handling until re-read; the 125 pages in review are re-read after the deploy.

## 2026-11-26 — Release v1.28.1: PawSport filter on Event leads

PROD release of our own change only (cherry-picked onto main after v1.28.0): RET-18 P1b (#823). Owner: "i think dapat meron". Event leads get **PawSport: All / Has / None / Can't tell**; Can't tell covers Instagram-only leads, which Shopify can't match.

## Unreleased — PawSport filter on Event leads (RET-18 P1b)

Owner 2026-11-26 ("i think dapat meron"): Event leads showed a PawSport chip but could not list who has one. Plan `knowledge/tasks/2026-11-25-pawsport-data-in-coop.md`, slice P1b.
- **Filter PawSport: All / Has · n / None · n / Can't tell · n** beside Status on `/customers/leads`. It combines with every other filter, resets the page, and the CSV and Copy buttons follow it; Status and PawSport each count over the other's choice.
- **Decided: Can't tell, never None, when we can't know.** Shopify unread or cut off, or a lead with no usable email or mobile (Instagram-only, most booth leads) reads Can't tell. None = has an email or mobile, Shopify read in full, no holder matches. When Shopify is unread the filter is disabled ("Unavailable") and counts as All, like the Website CRM.
- **Reuse:** the Website CRM's helpers in `src/pawsport.ts` gain an optional `matchable` argument on `pawsportState`, `pawsportMatchable` and `countPawsportStates` (the CRM view now uses it too); the page passes the read status as the Website CRM page does.
## 2026-11-26 — Release v1.28.0: PawSport on the Website CRM, Event leads and in Ask Coop; Ask Coop reads contact status

PROD release of our own changes only (cherry-picked onto main after v1.27.2): RET-18 P1 (#815) and P2 (#817). Checked on coop-cedar-staging 2026-11-26: PawSport column + filter, drawer chips, and "unknown, not zero" answers render; staging's CRM answers every Shopify query with HTTP 502 (Ask Coop's existing `shopify_query` too), so real PawSport data could not be read there. Owner chose to release and check the data on PROD ("1 na lang"). `test/chat-flexible-tools-prompt.test.ts` is develop-only, so its budget bump is not in this release.

## 2026-11-26 — Ask Coop reads PawSport and the team's contact status (RET-18 P2)

Ask Coop could not answer "which PawSport holders haven't we contacted?" or "who replied this week?": the contact log (RET-17) and PawSport (P1) were page-only. Plan `knowledge/tasks/2026-11-25-pawsport-data-in-coop.md`, slice P2.
- **One read, two tools:** a new server seam `app/api/chat/people-seam.ts` reuses the Website CRM page's reads (contact log, Same person links, PawSport holders; the log's note and author never leave it). `src/chat/contacts/status.ts` turns them into the same four columns everywhere: `contact_status`, `team_last_contacted` (PH day), `replied`, `pawsport` (yes / no / unknown).
- **`list_crm_customers`** gains `contact_status`, `has_pawsport`, `contacted_since` filters and the columns; the **`contacts`** tool gains **mode people** (everyone, or one source: website / booth / lazada) with the same filters, and its list_leads / find / overlap rows carry the columns too.
- **Decided: "contacted" = logged by the team** (RET-17 D1). Automated emails (cart reminder, Leave a review email, …) never count; they stay in the existing `last_contacted` / `emails_sent` columns. The log keeps no reply time, so "replied this week" = a replied contact logged this week (`contacted_since`).
- **Unknown is never "never":** an unreadable (or pre-SQL, for someone without an email) log reads `unknown`, never `not_contacted`; Shopify unread or a cut-off list reads PawSport `unknown`, never `no`; an unknown person matches only the "unknown" filter.
- **D3 identity rule:** the yes/no and the holder total ("Shopify has N PawSport holders in all") are for everyone; the passport number and pet (`pawsport_detail`) only for viewers on `EXPLORE_ALLOWED_EMAILS` (the contacts tool is allowlist-only; `list_crm_customers` adds the column only for them).
- **Review fixes:** a draft after a filtered list takes the same filters, so per_lead row numbers and template recipients are that list's (the filter now lives in `selectLeads`); unread Same person links turn every would-be "not contacted" into unknown (contacted / replied stay); Ask Coop's PawSport read starts beside the CRM reads and has its own 12 s budget, then reads unknown with a note (the pages are unchanged); with `contacted_since`, "contacted" includes those who replied; `contacted_since` must be a real day and is refused with not_contacted / unknown; a no-match answer names every unread source.
- **Drawer chips:** "Not contacted yet" and "PawSport holders not contacted yet". Skill topic `contacts.md`: PawSport = pet passport = raffle entry, status words, unknown is not never. Prompt budgets re-recorded (explore skill 7,724 tokens, cached Explore prompt 14,556).
## 2026-11-26 — PawSport on the Website CRM and Event leads (RET-18 P1)

PawSports live only in Shopify (customer metafield `custom.pet_passport` + tags), so Coop could not say who holds one. Plan `knowledge/tasks/2026-11-25-pawsport-data-in-coop.md`.
- **Decided (D1 = A): read Shopify through the CRM's existing read-only door** (`POST /api/shopify/query`, the read token, server-side), reusing Ask Coop's `postShopify` client: no new Shopify app, no new secret, no copy of the data. One fixed query walks ALL customers (no tag search, so a holder whose tag is missing is still found), 100 a page, at most 10 pages (~209 on PROD = 3); a cut-off list (page cap, or more pages but no cursor) marks misses Unknown and the filter shows their count. Cached 10 minutes, refreshed by the page's Refresh; a failed read is not cached.
- **Decided (D2): a holder is a metafield with a number;** the tag is the fallback (tagged but no or unreadable metafield = holder with no number, plus a warning; bad JSON never breaks the page). Route: `pawsport-qr` = QR, `join-now` = Form, neither = Account.
- **Website CRM:** a **PawSport** column (number, pet, QR / Form / Account chip), a **PawSport: All / Has / None** filter with counts, and a profile line "PawSport ZMY26-… · Mimi (cat) · joined via QR, Nov 12". Matched on the server by Shopify id, then email, then mobile (RET-17 rules: one phone with two different emails is two people).
- **Event leads:** a **PawSport** chip on a lead who is the same person as a holder (RET-17 `samePerson`).
- **Unknown is never "None":** when Shopify can't be read the column says "Unavailable", the filter is disabled (and a filter chosen earlier stops applying) and the profile says "PawSport unavailable". Only each person's passport reaches the browser, never the holders' emails or phones.
- Not in this change: Ask Coop reading PawSport (P2).
## 2026-11-25 — Release v1.27.2: the Same person button looks like a button

Owner: "di kasi mukhang button". The Same person link (Ask Coop matches table) is now a filled button with a link icon, hover and press states; a saved link shows as a green Linked chip. Was PR #780 (v1.26.16), which went stale behind v1.27.0 / v1.27.1 and is re-cut on top of main.

## 2026-11-25 — Release v1.27.1: log a contact for any event lead, Has Instagram filter, Ask Coop lists as tables, "Leave a review email"

PROD release of our own changes only (cherry-picked onto main after v1.27.0): RET-17 (SQL `customer_contacts_lead_keys.sql` applied on PROD by the owner 2026-11-25), the Website CRM Instagram filter / Log contact next to Name / Instagram on the profile, Ask Coop showing one-row-per-record answers as tables, and the "Leave a review email" label. Checked on coop-cedar-staging first.

## 2026-11-25 — Event leads: log a contact for any lead, status first (RET-17)

Syl's list: see who we have / haven't contacted or who replied, log a contact by hand, edit "when I last talked to them". 604 of 744 booth leads gave only an Instagram handle, so the email-only contact log couldn't record them.
- **Contact log takes email, Instagram or mobile, plus "They replied" and a "When" day** (default today, never future). SQL `supabase/customer_contacts_lead_keys.sql` (applied on Staging 2026-11-25; PROD pending). Until it runs, email logging still works and Instagram / mobile logging says "not set up".
- **Decided: "Contacted" means logged by the team.** Automated emails (cart reminder, Leave a review email, …) never set the status.
- **One person, one status:** same email, same Instagram handle, a Same person link, or the same mobile, but a mobile never joins two people with different emails (household phones), and a contact logged only by mobile never attaches to someone who has an email.
- **Unknown is never "Not contacted":** an unreadable log, or the pre-SQL log for someone without an email, reads Unknown.
- **Event leads page:** Status chip first, Log right after the name on every row with a key, Status filter with counts, **Not contacted yet (N)**, copy IG handles / emails / mobiles, CSV with status, last contacted and replied.
- **Website CRM:** clicking **Last contacted** opens the Log dialog for that person on a chosen day (Syl: "can I edit when I last talked to them"). A wrong entry is fixed by deleting your own entry and logging again; automated emails stay read-only.
- Not in this change: the merged timeline (lead contacts on the Website CRM profile), the "auto" label on Last contacted, Ask Coop status.

## 2026-11-25 — "Review request" is now called "Leave a review email"

Owner: "Leave a Review email hindi review request". It is the automatic email the website sends after an order is fulfilled, asking the customer to leave a review; nobody on the team sends it. Renamed everywhere it shows (Website CRM columns and CSV, customer profile and timeline, "Last contacted" kind, Ask Coop's column labels and tool text). Data keys (`review_request`, `reviewRequestSentAt`) are unchanged.

## 2026-11-25 — Ask Coop: a list of people with a date shows as a table, not a trend chart

Owner asked "Who are the latest linked match on website and event leads customers?" and got an area chart of "Links by Linked on" (5, 5, 5 over "Nov 25" ×5). The rows were one per person, and the view picker treated the linked-on time as a period to plot. Decided: when a text column has a different value on every row (a name, email or handle per row), the rows are people or records, so a time column beside it is *when*, not a trend, and the answer is the table (`isEntityListing` in `src/chat/recommend-view.ts`). Checked on staging, the same bug showed as a bar per receipt id for "latest offline sales" (the time came back as text), so the rule also counts two columns that differ on every row (an id and a time, a name and an email). A time series split by a repeating category (week × channel) still draws, and an explicit chart ask is still honoured. The table is titled by its columns ("Order id, Sold at and Total"), not "explore". A date the SQL typed as text ("2026-11-03 16:32") counts as a date, so an id plus a sale time is a list even when several sales share a minute.

## 2026-11-25 — Website CRM: "Has Instagram" filter, Log contact next to the name, Instagram on the profile

Owner: "dapat meron din akong filter nung has instagram", "log contact … sa una banda", and Karla Sy's profile showed no Instagram even though she was linked.
- **Instagram filter** (All / Has Instagram · N / No Instagram). A customer whose booth leads or links haven't loaded yet is "unknown" and stays out of both lists, so a failed read never shows as "No Instagram" (`instagramState` in `src/customer-links.ts`, tested).
- **Log contact** is now the column right after Name, as a labelled button, not an icon at the far right.
- **Profile drawer** shows the clickable `@handle`, the booth sign-up (event · prize · pet) and whether it came from a Same person link or the same email or mobile.
## 2026-11-25 — Release v1.27.0: review flags, Add product row, Reco A to D (Nichido)

Promotes the Nov 25 Nichido work from staging (#796, #799, #800, #801, #802, #803, #804), cherry-picked onto main; every file identical to staging. Needs `supabase/nichido/p6_review_marks.sql` on Nichido PROD (applied before the merge). The reader flags switch `GOLDLINE_READ_MARKS` stays OFF on Production until asked (staging test: +17% read cost).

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

## 2026-11-25 — Reconcile: Reco A to D tiles and a by-SKU Reco C report (NICH-43 §1, §2)

Syl asked (Nov 25) to see how many lines need Reco A (retire, sell through), B (flag for accounting), C (Watsons to audit) and D (update the Nichido inventory form), and for a report of every SKU under Reco C. Decided with the user: A = Retire, sell through; B = Send to accounting; **C = both Watsons-owned boxes** (Watsons to audit + Report to Watsons, on the PO form or not); D = Add to form. Check delivery, Flag to retire and Keep stay as boxes only.

- **Four Reco tiles above the notebook grid** (`RecoStrip`), each a filter like a box (`?reco=A..D`); picking C lights both Watsons boxes. A letter follows the line's own recommendation, so a sold-out line ("Restock", "Flag to retire") is in no letter (`recoLetterOf`, `summary.letters`).
- **By SKU download** next to CSV on the every-store view: one line per product with its recommendations, store count, store codes and totals (`skuLines`, `?by=sku` on `/api/goldline/audit-export`). With Reco C picked, that is Syl's Reco C report.
- Staging Sept 2026, every store: A 1 · B 2 · C 207 · D 0; the Reco C by-SKU file lists 114 SKUs.
- Plan for the rest (review marks, manual flag, Add row, flag drill-down, per-store flag export): `knowledge/tasks/2026-11-25-review-marks-and-reco-reports.md`.

## 2026-11-25 · v1.26.18 Commit all asks only for what Coop can't know (prod release)
Ships #797, cherry-picked onto `main`: stray forms (store read, date read or year corrected) are filed and committed automatically, picked stores commit one-page forms too, Set aside for nearly blank pages, a Needs a date list, and tiles that say "N need a store · M need a date".

## 2026-11-25 — Commit all asks only for what Coop can't know

QA: after Commit all, "Nov 24 Test Run" still had 24 pages and the tile said they "need a store". Checked on Staging: most had a store, but either a misread year or no store form to commit through. Sorting only peels off forms of two or more pages, so a lone page (including one whose store was just picked in Commit all) stayed in the upload's leftover pile and never committed.

- **Strays are filed automatically.** A form whose registry store was read and that has a date (the board's year correction applied, as on the cards) but isn't in a store form gets one of its own on commit (`fileFormPages` / `fileFormAction`), then commits with the rest. The confirm lists them under "Sorted into store forms on commit", noting a corrected year.
- **Picked stores use the same path,** so a one-page form with a picked store now commits too (before, it stayed in the leftover pile).
- **Set aside** on each Needs a store row, for a page with nothing to file (a nearly blank sheet): it leaves the review queue (`setAsidePages`). A row with no date read offers only Set aside.
- **Needs a date** lists forms with a store but no date, to set from the board.
- **Tiles say what is missing:** "15 pages need a store · 2 need a date" (`pageNeed`: no registry store to snap to, or no date; a page Commit all can file needs nothing).

On "Nov 24 Test Run" (Staging, 24 pages left): 6 filed automatically, 15 need a store, 2 need a date, 1 mixed with another form.
## 2026-11-25 · v1.26.17 Commit all means all (prod release)
Ships #793, cherry-picked onto `main`: pick stores inside Commit all, a whole-upload plan, unchecked rows included by default, and tiles that say how many pages need a store.

## 2026-11-25 — Commit all means all: pick stores in the confirm, whole-upload plan, tiles say why

QA: after Commit all, "Nov 24 Test Run" still read Partly committed. Expected: Commit all commits every form, reviewed or not. Checked on Staging: 39 of the 43 pages left had **no store** (none read, or a code not in the store list) and 4 were San Pablo Sep 16 to 30, whose page 9 was read as **2020**, so the board split it off its batch and Commit all never offered it. The 28 "issues" are sales sheets and blank backs, set aside on purpose.

- **Needs a store, inside Commit all.** Every store-less form is listed with a store search. A store is pre-filled only when the name read off the form clearly points at one registry store (rare words only, ties suggest nothing; `src/store-suggest.ts`, tested on real registry names), tagged "Suggested". Left empty, the form stays for later. On commit the picked stores are saved first (same path as Confirm store), the upload is re-read, and the new store forms commit in the same pass.
- **The plan covers the whole upload,** found by its batches (`batchFamily`), not by how the board grouped pages, so a misread year no longer drops a form. Already-committed batches are left out of the confirm.
- **Unchecked rows are included by default** (the box starts ticked; untick to leave them for review).
- **Tiles say why:** "Partly committed · 39 pages need a store". A page needs a store when it is still to review in a batch with no store (`needs_store` from `listUploads`, `needsStore` per tile).

## 2026-11-25 · v1.26.16 Commit all success screen, committed upload tiles (prod release)
Ships #783, cherry-picked onto `main`: the Commit all success step survives the page refresh (with a toast receipt and Open Reconcile), and Uploads tiles show how much of a drop is committed.

## 2026-11-25 — Commit all: a success screen you can see, and committed tiles

QA: after Commit all on "Nov 24 Test Run" (7 forms, 27 pages went in) it "didn't feel committed". Cause: the page refresh after the last form unmounted the button (nothing left to commit) and with it the dialog, and the refresh also reset the dialog to its confirm step. So the success step never showed.

- **The dialog stays mounted** (it hides only its button when nothing is left) and reads its forms when it opens, not on every refresh. Its success step lists each committed form with its rows, with **Open Reconcile** (on the month most of them count) and **Done**. Closing leaves a toast: "Committed 7 forms · N rows. Inventory and Reconcile have them now." with Open Reconcile.
- **Uploads tiles show it.** Once any page of a drop is committed, the tile's icon becomes a ring filling with the committed share of its pages (a solid check when every page is in) and the date line says **Partly committed** or **Committed**. The count pills stay as they were.
## 2026-11-25 · v1.26.15 Commit all in the upload's header (prod release)
Ships #776, cherry-picked onto `main`: Commit all sits beside Delete scan on every view of a grouped upload.

## 2026-11-25 — Commit all moves to the upload's header

Feedback: Commit all should sit in the header, beside Delete scan, whatever the view. It was only on the Per store view. It now shows on Per file, Per store and Per BA, and always covers the whole upload: it reads the unfiltered board, so a BA or form-version filter never changes what it commits. The board's own summary is back to just the counts.

## 2026-11-25 · v1.26.14 Per store board: the page row says what it is (prod release)
Ships only #758 (staging), cherry-picked onto `main`.

## 2026-11-25 — Per store board: the page row says what it is

Owner asked what the 1 to 5 numbers on a form card mean. They are the five pages of the inventory form (green = in this scan, faded = missing, red ring = scanned twice), but only a hover said so. A small caption now sits above the row: "Pages received" with "2 of 5", plus "· 1 scanned twice" when a page came through twice. The row's screen-reader label matches.

## 2026-11-25 · v1.26.13 Reconcile pickers, Commit all, scan toolbar (prod release)
Ships #756 (Reconcile Store/Month pickers, All stores by default), #770 (scan zoom controls moved off the page) and #769 (Commit all on grouped uploads), cherry-picked onto `main`. No schema change.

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

## 2026-11-25 — Reconcile: new Store and Month pickers, All stores by default

Feedback: the two native dropdowns looked plain, and the month list was a long run of "(no forms)". Hick's law: fewer, clearer choices first.

- **Store** is a searchable picker. All stores sits pinned on top and is now the **default** (user request; was the first store with a form). Next come the stores with a form this month, the ones that can be fully checked. Stores with sales only are folded behind "Show N stores with sales only" until you search, and search covers every store by name or code. A store-limited role still only sees its own stores; an unknown or out-of-scope code in the URL opens All stores.
- **Month** is a year-at-a-glance grid with one dot per month: sales and forms, forms with no sales yet, or sales with no forms. Months with no data are shown but can't be picked. When no month has both, the picker says so. Arrow keys move across months.
- Both views use the same month picker. `AuditResult.stores` now carries `counted`.

On Staging today, no month has both: October has forms for 2 stores but no POS sales, and November 2025 to September 2026 have sales but no committed forms (about 1,377 scanned pages wait in Needs review).
## 2026-11-25 · v1.26.12 Instagram handles open the profile (prod release)
Ships only the Instagram links (#771), cherry-picked onto `main`.

## 2026-11-25 · v1.26.12 Instagram handles open the profile (prod release)
Ships only the Instagram links, cherry-picked onto `main`.

## 2026-11-25 — Instagram handles are clickable: open the profile to message them

Owner: "walang contact in IG?" Every `@handle` in Ask Coop's tables (leads, overlap, matches) and in the Website CRM Instagram column now opens `instagram.com/<handle>` in a new tab, where the team messages them. Nothing is sent from Coop. `instagramUrl` (`src/instagram.ts`) only links a real handle (letters, digits, "." and "_", up to 30), so customer-typed text can never become another link.


## 2026-11-25 · v1.26.11 Ask Coop: Same person button right after the Name (prod hotfix)
The owner could not find the Same person button: it was the last of 14+ columns, off-screen to the right. It now sits right after Name. Ships only #762.

## 2026-11-25 — "Same person" links: Instagram + Booth on the Website CRM table, not a merge (RET-15 Slice B)

Owner: link a website customer to a booth lead from Ask Coop's matches table, and see the booth's Instagram and event beside the customer. **Decision: extra metadata, not a total merge.** The website row keeps its own name, email, orders, spend and vouchers (the CRM stays the source), so orders, spend, cohorts and repeat rate never change, and **Unlink** removes only the extra metadata. Only the person who linked can unlink (same delete-own rule as the contact log).
- **Matches table**: website CRM x event lead rows get a **Same person** button (saves a link, then "Linked ✓"); a row that already shares an email or mobile says "Already matched". Judged on the row's own fields, not its tier: a name plus Instagram can score "confirmed" with no shared email or mobile.
- **Website CRM Customers tab**: new **Instagram** and **Booth** columns after Vouchers used (and on the mobile card and the CSV). Exact matches (same email, or same mobile by last 10 digits) show with no link and win over a saved link. Linked ones carry a link icon and, for their author, Unlink.
- **Unknown is never "never"**: when the leads or the links cannot be read, the cells say "unknown", not "—". `getSpinLeads()` swallows a failed read into `[]`, so no leads at all is also treated as unread.
- The booth leads are matched on the server, so their contact data never reaches the browser; only the matched Instagram, campaign, prize and pet do.
- New table `customer_links` (`supabase/customer_links.sql`, RLS on, no policies); **not applied anywhere yet: the owner applies it**, staging first. Until then Same person says it is not set up. Data catalog updated.


## 2026-11-25 · v1.26.10 Ask Coop matches by source + Same person links (prod release)
Ships only the matches table layout (name first; Website CRM / Event leads columns), cherry-picked onto `main`.

## 2026-11-25 — Ask Coop matches table: name first, sides named by source

Owner: the matches table read "A: name … B: Instagram". It now leads with **Name** (the website or Lazada name first, then the booth's typed name, then the handle), then **Match**, **Score**, **Why**, and each side is labelled by where it came from: **Website CRM: name / email / mobile** and **Event leads: name / Instagram / email / mobile / event** (Lazada: name / mobile). The internal "Signals" and "seen in" columns are gone from the table (the model still gets the signals). Tables whose sides are not fixed (one person, one event) say "Record 1 / Record 2" with a "from" column.

## 2026-11-25 · v1.26.9 Per store board: one store picker at a time; confirmations stay on screen (prod release)
Ships only #749 (staging), cherry-picked onto `main`.

## 2026-11-25 — Per store board: one store picker at a time; confirmations stay on screen

QA (Nov 25): opening "Confirm store" on a second card left the first card's picker open too, so two search boxes showed at once. The board now keeps one open picker; opening another closes the first. Also, the store-confirm confirmation landed at the very bottom of a long scan board instead of on screen: an animated (transformed) page wrapper turns `position: fixed` into "bottom of the page". `ToastStack` now renders into `<body>` through a portal, so it stays at the bottom right of the visible screen however far down the reviewer is. The Uploads page had its own copy of the same stack and now uses the shared one, so its confirmations get the same fix.

## 2026-11-25 · v1.26.8 Event lead contacts: Collected from–to range (prod release)
Ships only #746 (staging #747), cherry-picked onto `main`.

## 2026-11-25 — Event lead contacts: "Collected" is a From–To range

Owner: the Collected filter picked one day only. It is now **Collected from … to …** (PH days, inclusive), with the same day list (only days that have leads); "First day" / "Last day" leave a side open, and the "to" list only offers days on or after "from". Pure `inDayRange` in `src/spin-leads-types.ts`, tested in `test/spin-leads-search.test.ts`.


## 2026-11-25 · v1.26.7 Per store board: confirming a store says it worked (prod release)
Ships only #741, cherry-picked onto `main`; both touched files are identical to staging. No database change.

## 2026-11-25 — Per store board: confirming a store says it worked

Confirming a store on a "Needs a store" card moved the card away with no word, so it looked like nothing happened. A confirmation now appears ("Store 473 · SM CITY-SAN PABLO 1 set for Gaisano Mall Digos (Sep 16 to 30, 2026)") with a Show button that filters the board to where the form went (its store, or One-off stores when it is that store's only form). The confirmation is a shared `ToastStack` with an optional action.

## 2026-11-25 · v1.26.6 Voucher families (*300) and Ask Coop matches without asking (prod release)
Ships only #742 (staging #743), cherry-picked onto `main`.

## 2026-11-25 — Voucher families: "*300" covers every ₱300-off code; Ask Coop runs matches without asking

Owner asked for "the other 300 off vouchers, not just GRAND300" against booth leads and their IG. `voucher` took one exact code, so Ask Coop fell back to a general overlap and only offered name/IG matching. `voucherMatch` (one rule for the Website CRM page and Ask Coop) now takes a family with `*` ("*300" = every code ending in 300: GRAND300, ZOOMY300, WEB300, EAST300, ZMY300, STRAT300 and the one-off ones) or a comma list; regex characters stay literal. The contacts topic tells Ask Coop to run overlap AND matches in the same turn for IG questions, never ask first. Measured on PROD: 10 codes end in 300, 121 customers used one; 604 of 744 booth leads gave only an Instagram handle, so name/IG matching is the main way to link them. Tests in `test/crm-voucher-filter.test.ts`.


## 2026-11-25 — v1.26.5 Nichido: #711, #713, #714, #726, #728, #736 from staging

Nichido-only release cut from `main` (v1.26.4) by cherry-picking the six Nichido PRs merged to staging since v1.25.2; every touched file is identical to staging. Left out on purpose: the Ask Coop / CRM commits (not Nichido) and `supabase/product_channel_alias.sql` (Coop archive, not Nichido). Database: `supabase/nichido/batch_parent.sql` (adds `upload_batches.parent_batch_id` + partial index, additive) applied to Nichido PROD before this deploy; prod had no store-split batches yet, so no backfill was needed. All other Nichido functions and columns already match staging (the only drift is s2's pending plain `sales` columns on prod).

## 2026-11-25 — Uploads: one tile per upload, even after its forms are sorted

Picking a store sorts an upload into one batch per store form, and the Uploads page showed one tile per batch, so the 98-page "Nov 24 Test Run" became 10 tiles with the same name, each badged Duplicate. A batch split off now records the upload it came from (`upload_batches.parent_batch_id`, migration `supabase/nichido/batch_parent.sql`, applied to Nichido Staging; the 9 existing split groups linked to their upload). The Uploads page groups by the original upload, and its scan page, Per store view, delete and delete preview cover every group split off it. Checked on staging data: one tile, 98 pages (70 to review, 28 issues).

## 2026-11-25 · Restock run: decisions on the right edge, roomier numbers

Review: the run table had empty space right of the Approve / Edit / Reject buttons while the data columns felt cramped. The Decision column now hugs its content and sits flush right (actions right-aligned), and the spare width goes to the product name and the gaps between the number columns. The "Warehouse short" chip on lines still to decide moved out of the Decision cell: a warning icon now sits before the Send number it explains (tooltip: Coop's number before the cap), so every row has the same compact actions. Covered lines keep a single chip ("Covered" or "Warehouse short"), with the detail in its tooltip. "Check data first" reasons still wrap, capped at 18rem. Checked at 1440px (longest product names fit except the very longest) and 390px.

## 2026-11-25 — Picking a store no longer fails on an impossible period date

Picking a store on the per-store board failed with "upload_batches update failed: date/time field value out of range: 2026-09-31". Picking a store re-sorts every form in the upload and saves each one's period; a BA who wrote "Sept 16 to 31" gives an end of September 31, which the database refuses, so the whole step stopped (39 pages under review on staging carry such an end date). Batch periods are now stored safely (`storableDate`): an end day past the month's last becomes the last day (Sept 31 -> Sept 30), anything else unusable is left blank for the reviewer.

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

## 2026-11-25 · v1.26.4 Ask Coop: our own hedging rules removed (prod release)
Ships only #737 (staging #738), cherry-picked onto `main`.

## 2026-11-25 — Ask Coop: our own hedging rules removed (owner decision)

Owner: Ask Coop's own caution got in the way ("exploratory, not a registered metric", "I won't retype them", "I checked only 20", "I don't match on similar names", consent reminders on every answer). These were Coop's prompt rules, not the model's. Removed:
- THINK-07 / EXP-03: no "Exploratory" opener and no "Basis" paragraph (the app already labels and shows the SQL); a gap is one short line at the end, not first.
- THINK-04 / THINK-06: answer first; a caveat only when it changes what the owner should do, one line, no boilerplate.
- The visible footnote "Note: some figures here could not be matched to the query rows" (still logged, never shown).
- Consent / "honour unsubscribes" notes on leads, drafts, overlap tables and CRM identity results.
- Contacts topic: code users vs booth leads (and their IG) go to `contacts` overlap + matches with `voucher`, never `run_query` or a batch of 20; "same email or mobile only" replaced by matches (name, email and IG patterns).
**Kept on purpose** (security and accuracy, not hedging): read-only database role, secret columns hidden, GET-only CRM, contact details only for the allowlisted emails, customer-typed text treated as data, numbers from tools and never summed in prose (EXP-04, a real wrong-total bug). Prompt stays within its cached budget.


## 2026-11-25 — Ask Coop matches: Instagram columns, and one piece of evidence scores once

The matches table now shows **A: Instagram** and **B: Instagram** next to email and mobile. A name inside a handle is no longer added on top of the same handle match (Karla Sy / karlasy60@ / @karla.sy scored 40 + 30 for one fact; now 40, plus any other clue such as the same pet).


## 2026-11-25 — Ask Coop matches people by name, email and IG patterns (RET-14)

Owner: "match by name and IG words or letters, or in the email". `contacts` mode matches gains two pattern clues: **same letters in an email or IG handle** (40: `karlasy60@gmail.com` and `@karla.sy` both read `karlasy`) and **a name written inside the other's email or handle** (30: "Karla Sy" in `karlasy60@`). Booth leads now bring their typed **name** into matching (it was ignored). Rules kept: only same email or mobile is "confirmed"; a clue never counts twice with an exact email or IG; handles under 5 letters and one-word or 2-letter names never match; new blocks are capped like the others. `voucher` now also scopes matches (website side = that code's users). Weights are starting points (`WEIGHTS` in `src/chat/contacts/match.ts`) for the owner to tune on labelled pairs. Tests `test/chat-contacts-match-handles.test.ts`.


## 2026-11-25 · v1.26.3 Ask Coop: code users who are also booth leads, with their Instagram (prod release)
Ships only #729 (staging #730), cherry-picked onto `main`.

## 2026-11-25 — Ask Coop: which code users are also booth leads, with their Instagram (RET-14)

Owner asked "are the GRAND300 customers also in the event leads, and can we merge their IG?". Ask Coop answered with the overlap of ALL website customers and booth leads (10 people) and could not show any Instagram: the `contacts` overlap had no code filter and its table had no Instagram column. Now `contacts` mode overlap takes `voucher` (website side = customers who used that code on any order, the same `voucherMatch` as the Website CRM page), and the people table carries **Instagram (booth)**, the handle the lead typed (`UnifiedContact.instagram`, booth only). "Merge" stays read-only: the handle shows next to the website record; nothing is written. Also confirmed: GRAND300 orders total ₱0.00 (the ₱300 covers the whole order), so "Spent ₱0" on those buyers is right, not a gap. Tests `test/chat-contacts-voucher-overlap.test.ts`.


## 2026-11-25 — Ask Coop tables page 10 rows at a time

Owner: 67 GRAND300 customers in one chat table is too much to read. A chat table over 10 rows now shows 10 per page with **Prev / Next** and "11–20 of 67" (`TABLE_PAGE_ROWS` in `components/analyst/chat-blocks.tsx`). Copy emails, Copy mobiles and Download CSV still take every row; the total row stays on every page because it sums all rows. Saved reports render tables the same way.


## 2026-11-25 · v1.26.2 Ask Coop: website orders readable again (prod hotfix)
Ships only #719 (CRM response cap 4 MB → 16 MB), cherry-picked onto `main`.

## 2026-11-25 — Ask Coop reads website orders again: CRM response cap 4 MB → 16 MB

PROD `/api/orders` reached 4,026,463 bytes on 2026-11-25 (every order carries its raw Shopify payload), over Ask Coop's 4,000,000-byte cap per CRM response (`CRM_LIMITS.maxResponseBytes`). Every answer that reads website orders failed with "the website CRM sent more data than Ask Coop reads at once": customer lists (GRAND300 buyers), order lists, the Website row of the channel report. The Website CRM page was unaffected (its reader has no cap). Cap raised to 16 MB (about 4x headroom, the read takes about 1.2 s). **Decision:** raise now; when orders near the new cap, page `/api/orders` with `cursor` + `fields` the way the Business Health Report already does, instead of raising it again.


## 2026-11-25 — Ask Coop lists the customers who used a discount code (RET-14)

Owner asked "who are the customers who ordered and used the voucher GRAND300" and Ask Coop answered with counts only: `crm_query` counts discount uses but returns no customers, and `list_crm_customers` had no code filter. `list_crm_customers` now takes `voucher` (a code used on ANY order, `any`, `none`, or `""`), the same `voucherMatch` as the Website CRM page's Voucher filter, so the answer is the customer list with name and email. No new tool (the count stays at the ceiling); the tool text routes "customers who used a code" to it. Tests `test/chat-crm-voucher.test.ts`.

## 2026-11-25 · v1.26.1 Customers: Voucher filter and voucher search (prod release)
Ships only RET-14 (staging #710, develop #709), cherry-picked onto `main`. No other staging change rides along.

## 2026-11-25 — Website CRM: Voucher filter and voucher search on the Customers tab (RET-14)

Owner asked to find customers by voucher right on the table. The Customers tab gets a **Voucher** filter next to Tier and Bought: **All**, **Used a voucher**, **Bought, no voucher**, then every code with buyers and its buyer count (`GRAND300 · 63`), most buyers first. A code matches on **any** order, not just the first (the RET-12 `codesUsed` keys), so a customer who used GRAND300 on a second order shows up. The search box now also matches voucher codes ("Search name, email or code"). Rules kept: a customer whose orders were not read, or who never ordered, is never "no voucher" (unknown is never "never"); birthday codes stay folded into "birthday voucher" and never reach the browser. The CSV header names the Voucher filter. Pure logic in `src/crm-compute.ts` (`voucherMatch`, `voucherOptions`; `codesUsedList` now reuses `voucherOptions`), tests `test/crm-voucher-filter.test.ts`. Verified locally against a fake CRM.

## 2026-11-25 · v1.26.0 Customers: last contacted, profile, CRM parity, cohorts, vouchers used (prod release)
Ships, on top of `main` (v1.25.2), only our own customer work from staging, cherry-picked (no merge of staging). Supersedes the unreleased v1.24.0 entry (PR #657, never merged; renumbered after main moved to v1.25.2):
- last contacted per customer (RET-07 7A), Instagram / Facebook / Viber channels (7B), membership emails as contacts (7C);
- the customer profile drawer and timeline (RET-08 8B + 8C);
- Website CRM parity with the storefront admin CRM (RET-09 8A);
- rule-based cohorts and Ask Coop cohort drafts (RET-10 9A + 9B);
- Vouchers used column + profile tile; Tier / To Platinum / Spend (year) hidden from the table (RET-11 8D);
- cohort field "Used code (any order)", built-in "Birthday voucher not used", spin voucher winners with no website order (RET-12, RET-13);
- Ask Coop with an org-scoped Anthropic key (`ANTHROPIC_WORKSPACE_ID`).

Nothing else from staging rides along: no uploads, Goldline or CI changes. **Decision (owner, 2026-11-23):** a PROD release carries only our own changes, cherry-picked.

**Done on PROD before this release (owner, 2026-11-25):** `supabase/customer_contacts.sql` (includes the 7B channels) and `supabase/customer_cohorts.sql` applied; `ANTHROPIC_WORKSPACE_ID` set in Vercel Production. The CRM's `GET /api/membership-events` 404 is still handled (membership emails left out with a note).

## 2026-11-25 · v1.25.2 Nichido: PO form tiles, uploads search, name-then-file fix

Release on `main` cut from v1.25.1 with four staging PRs, picked as is (the three files they touch were identical on prod and staging beforehand, so nothing else rides along). **No SQL:** Nichido prod already has `po_forms` and the `audit_counts` with shelf counts from the Nov 24 cutover (checked read-only: 3 functions, one active PO form with 243 products).

- **#702** PO form page: product lines fold, lines with something to decide first, more whitespace.
- **#705** PO form lines as tiles (ring + share on the form + what needs a look); a tile opens its products in a side panel.
- **#706** Uploads: search in the Files header, matching the upload's given name as well as the file name.
- **#707** Uploads: a file picked after typing the upload's name was dropped (live `FileList` cleared before React read it).

## 2026-11-24 · v1.25.1 Nichido: page check room, accessories commit, Form pages strip, kept-row ring

Prod hotfix after the first real scans on coop-cedar: the page check's 2,000-token room, plus #697, #698 and #699 from staging (entries below). No SQL.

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

## 2026-11-24 · Page check: room for a longer answer

On prod's first real scans (Nov 24), 2 of 163 pages were set aside as "doesn't look like a Nichido inventory form page" although they were normal V2 form pages; staging had read both. The page check (`classifyPage`) answers within 800 tokens, and both answers stopped at exactly 800: the cut-off reply couldn't be parsed, so the page fell back to "unknown". The limit is now 2,000. Only the rare long answer uses it, and output is billed as used. Pages set aside before this need **Re-read this page**.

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

## 2026-11-19 — CI: one-way mirror to GitLab

Adds `.github/workflows/mirror-gitlab.yml`, which pushes every branch and tag to `gitlab.stratpoint.dev/cedar-tree-brands/coop-observability-dashboard` on each push or delete, hourly via cron (`:17`) as a safety net, and on manual dispatch. A failed run posts to Google Chat (`GCHAT_WEBHOOK_URL`).

**Decisions.** GitLab Free has no pull mirroring, so GitHub pushes. The mirror is strict and one-way: GitHub is the source of truth, `--force` overwrites GitLab and `--prune` deletes refs removed here, so nobody should commit on GitLab. Only `refs/heads/*` and `refs/tags/*` are pushed (`refs/pull/*` is skipped). The credential is a GitLab project access token (Maintainer, `write_repository`) in the repo secret `GITLAB_MIRROR_TOKEN`, with the target URL in the repo variable `GITLAB_MIRROR_URL`. The token expires, so rotate it before then. GitLab's protected branches must let Maintainers push and allow force push. Before the first sync, a preflight confirmed the earlier GitLab import had no refs or commits missing from GitHub (it was only behind).

## Unreleased (2026-11-16): Shopee Sync also fills Traffic and Product Overview for a loaded week
- **Decision (owner):** Sync must do the whole weekly job, so a week never depends on the manual Monday export (Vince's run). Before, a closed week whose
  sales days were already loaded got only Ads and SKU from Sync; Traffic and Product Overview "stayed with the Monday import", so a skipped Monday lost them
  for good and nothing flagged it (seen on PROD for Nov 9-15).
- `src/shopee-sync/missing-reports.ts`: `REPORT_FILES` now holds all four weekly reports. Detection, the files sent to the worker and the Done check all read it.
  Traffic and Product Overview are stored per day (newest run wins), so they are requested until all 7 days are covered; Ads and SKU keep the
  exact-window rule (an overlapping window is never re-requested).
- Backend only: the card copy is unchanged for now (owner: card later). Plan: `knowledge/tasks/2026-11-16-sync-fills-all-weekly-files-plan.md`.

## v1.23.0 (2026-11-11): Website customers in Ask Coop and on the Website CRM page, plus Business Health Report Refresh sync (prod release)
Ships, on top of `main` (staging and main have diverged by ~550 commits):
- the customer retention and outreach work (#584 → staging #585), its two follow-up fixes (#595 → #596, #599 → #600);
- the Business Health Report changes (#592 + #593 → staging #594).

Nothing else from staging rides along: no uploads, review or goldline changes.

**Decision: port the Ask Coop tools the customer work builds on, as-is from staging.** `crm_query`, `shopify_query`, `compare_sku` and the contacts find / overlap / draft tools were on staging but never on `main`. They are taken file for file from staging at `57f1a71`, the customer work's base (one `chore(release): port …` commit). All of them read existing PROD tables or the PROD CRM Worker and fail soft:
- `compare_sku` logs and returns nothing if `product_channel_alias` is absent;
- the spin-lead read is `select('*')`, so a missing `consent_at` reads as empty.

What the owner gets:
- **Ask Coop:**
  - customers acquired per first-order month;
  - orders per customer;
  - the repeat buyer rate vs the 25% target, on a code-written line under the chart;
  - repeat promo and win-back lists with times contacted (listed whole);
  - cohorts by first-order discount code.
- **Website CRM page:** a Repeat buyers section, a Customers tab with orders, first and last order, emails sent, manual contacts and consent, and a "Log contact" dialog.
- **Business Health Report:** the GMV cards show bars plus the target line only; Website / Shopify sales sync on **Refresh** (admins), not on every reload.

PROD steps:
- **(1) Supabase PROD (co-worker's project):** apply `supabase/customer_contacts.sql`. Until then the Manual column reads "unavailable" and "Log contact" says the log is not set up. Nothing breaks.
- **(2) CRM Worker PROD (optional, speed only):** `npx wrangler d1 migrations apply zoomy-crm --remote --env production` (index `0012`).
- **(3)** No env changes.

Check after deploy: on `/customers/website-crm`, about 193 customers, a repeat rate of about 14.5% vs the 25% target, and Repeat promo / Win-back counts. In Ask Coop, ask "What is our repeat buyer rate vs the 25% target?": the line under the chart states the rate. On `/health-report`, Refresh updates the "Updated … ago" time.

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

- **Trade-offs:** POS and Marketplace keep their short timers (cheap Supabase reads); typed lines and closes stay uncached. The Website CRM page and its readers are unchanged. The cache key changed with the reader, so the first load after this deploy reads the Worker once; a later deploy that changes the reader does the same. Close month takes its GMV snapshot from the same cached Website read the page shows, so press Refresh before closing to include orders since the last sync. No snapshot table, cron or direct Shopify Admin call (YAGNI).

- **Trade-offs:** POS and Marketplace keep their short timers (cheap Supabase reads); typed lines and closes stay uncached. The Website CRM page and its readers are unchanged. The cache key changed with the reader, so the first load after this deploy reads the Worker once; a later deploy that changes the reader does the same. **Close month reads the Worker fresh** (`getGmvActuals(..., {fresh: true})`), so a frozen snapshot never holds Website numbers older than the close. No snapshot table, cron or direct Shopify Admin call (YAGNI).
- Plan: `knowledge/tasks/2026-11-11-bhr-manual-sync.md`; story: `BHR-09-manual-sync.md`.

## 2026-11-11 — Business Health Report: GMV card charts drop the solid actual line (BHR-08 follow-up)

- **Decision (owner, 2026-11-11):** on the GMV key cards the vertical bars already show each month's actual, so the solid actual line on top of them was double ink. The chart now shows **bars + the dashed target line** only. The dots on the bar tops stay (status colour, and red dots still open "Why?"); the current month keeps its dashed bar outline and hollow dot, without the dotted connector.
- Charts without bars (Cash, Rough runway) keep their actual line. Change: `Spark` in `components/analyst/health-report-view.tsx` draws the actual line only when `bars` is off.

## 2026-11-10 — Ask Coop reads website customers right, answers the repeat target, and lists who to contact; the Customers tab shows the same and logs manual contacts; cohorts by first-order code (RET-00 Stage 1, RET-02 Stage 2, RET-03 Stage 3, RET-04 Stage 4, RET-05 Stage 5, RET-06 Stage 6)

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

## v1.22.0 (2026-11-10): Business Health Report, GMV cards lead with this month so far (prod release)
Ships #571 (staging #572) to prod as a health-report-only change on top of `main` (staging and main have diverged). Every code file it touches was identical on `main` and `staging`, so the commit cherry-picked cleanly; only this CHANGELOG entry was rewritten.

Syl's feedback, backed by the owner: the report should also work as a tracking tool. Every key card led with the last finished month (October on 10 Nov), so the month in progress only showed as the MTD column deep in the grid.

- **Decision (owner, option B): the Total, Events, Website and Marketplace GMV cards lead with the current month so far**: `₱172k so far`, chip `29% of target`, sub `Nov 1–10 · target ₱600k for the month` (+ `· partial`). The Aug/Sep/Oct boxes are unchanged, so October keeps its final result (and its Why?) there. The Cash card is unchanged: cash is typed at month end, so it still leads with the last ended month.
- **Decision (owner): plain progress, no pace marker.** A bar of actual ÷ the full month's target (primary fill, capped at 100% wide), with `₱172k of ₱600k` and `₱428k to go · 20 days left` or `Target reached`. No "expected by today" tick and no ahead/behind call ("progress bar lang talaga ng overall target"). `role="progressbar"` with value, min, max and a text value.
- **The current month is never red or green** (the existing `metricStatus` rule): neutral chip, muted top rule, primary bar. Gap → `—`, `waiting`, no bar; no target → `no target`, no bar; partial → value and bar with `partial`, and the tip names what is missing (Total names the channels).
- **Chart:** a vertical bar per month for the actual, from 0 so lengths are honest, tinted by status (green/red at low opacity, grey when not judged), under the dashed target line and the solid actual line. The current month is a dashed outline bar and a hollow grey point joined by a dotted segment; its tooltip says "so far". Red dots (keyboard) and red bars (pointer) still open Why?. The Cash and Rough runway cards keep their old line-only chart (`bars={false}`).
- Pure `monthProgress()` in `src/plan-compute.ts` (PH day; today counts as done, so Nov 10 leaves 20 days), tested for day 1, last day, 28/30/31-day months, over target, no target, no actual. Copy in `src/plan-help.ts`. Plan: `knowledge/tasks/2026-11-10-bhr-current-month-progress.md`.

PROD steps: none (no env, no SQL). Check: on `/health-report`, the four GMV cards show this month so far with the progress bar, and Cash still leads with the last ended month.

## v1.21.1 (2026-11-09): Business Health Report, Website GMV is Shopify gross sales (prod release)
Ships #551 (staging #553) to prod as a Website-GMV-only change on top of `main` (staging and main have diverged). Every file it touches was identical on `main` and `develop`, so the commit cherry-picked cleanly.

- **Decision: Website GMV = Shopify "Gross sales"** = the sum of line price × quantity of every order, before discounts, returns, shipping and tax (the CRM's `/api/sales/summary` `gross`). Before, it summed `totalPrice` (after discounts, plus shipping and tax) and left out refunded, voided and expired orders.
- **Every order counts, like Shopify** (owner decision): refunded and cancelled orders stay in gross; Shopify takes returns out in net sales.
- **Read:** the paged CRM `/api/orders` read adds `lines=1`; only each line's `price` and `quantity` are kept. No CRM change.
- **Never silently low:** an order without usable lines makes its month partial (grey) with a note; if no order has lines at all, every month is a gap with a note.

PROD steps: none new. `CRM_API_URL` and `CRM_API_READ_TOKEN` must be set on the PROD Vercel project (as for v1.21.0). Check: one closed month's Website GMV on `/health-report` equals Shopify Analytics → Sales over time → Gross sales.

## v1.21.0 (2026-11-06): Business Health Report (prod release)
Ships the Business Health Report (`/health-report`) to prod, taken from `staging` as a health-report-only change on top of `main` (staging and main have diverged, so a full promotion would drop the prod-only releases; same pattern as v1.20.0). Staging PRs: #476 (BHR-01 to BHR-05), #487 (paged CRM read, BHR-06 sheet mirror), #497 (plan SQL as one file), #501 (BHR-07). The feature files are byte-identical to staging; shared files carry only the health-report hunks.

- **What it is.** Plan vs actual by calendar month. The All months grid mirrors the Business Plan sheet row for row (target line, then actual line), with GMV actuals read live (Events from POS orders, Website from the CRM, Marketplace from the Shopee and Lazada per-day sales), the workbook's input rows typed in place, and every formula row derived by the workbook's own formula. Admins close a month (gated on complete GMV and every typed line) and unlock it with a reason; every change is logged.
- **Who sees it.** A Zoomy data viewer and a Coop Admin (`requireHealthReportAccess`); a Goldline view is bounced. Only a Coop Admin or a Zoomy company admin can type, close or unlock; everyone else reads.
- **No plan figure in this public repo.** Targets are loaded privately from the workbook by `scripts/seed-plan-from-workbook.mjs`. Until they are loaded the page renders with empty targets and a banner.
- **Shared-file hunks, no other behaviour change:** nav item (Overview group, mobile More, and the Coop Admin view), `leafActive` moved to `src/nav-active.ts` with a `pathUnder` fix so `/health` and `/health-report` never light up together (prod's own `/stock` rule kept), the digest-week picker hidden on `/health-report`, `/health-report` added to Ask Coop's in-app link list and data catalog (plan tables + page), `isActiveCoopAdmin` / `canEditPlan` in `src/company.ts` (the admin actions now use `isActiveCoopAdmin`; same result, `fetchMemberships` already drops suspended rows), `getCrmOrdersForPlan` in `src/crm-data.ts` (a new reader; `getCrmOrders` is unchanged), the `--bhr-warn` token and the fill-in cell styles in `app/globals.css`, and the local stack applying `supabase/plan_report.sql`.

Apply on staging by hand: `supabase/plan_report.sql` only, and the same one file on PROD (step 1 below).

PROD steps (owner / co-worker; Claude never touches the PROD project):
1. Run `supabase/plan_report.sql` once in the PROD SQL editor. It is create-only (tables, RLS on with no policies, SECURITY DEFINER RPCs for service_role), no drops.
2. Load the targets. The loader refuses any URL that is not local or staging, by design; how targets reach PROD is an open owner decision.
3. Confirm `CRM_API_URL` and `CRM_API_READ_TOKEN` are set on the PROD Vercel project (the Website GMV row is a gap without them).
4. Redeploy PROD, then open `/health-report` as a Zoomy viewer and as a Coop Admin.

## v1.20.0 (2026-11-03): Shopee Sync button and card (prod release)
Ships the Shopee Sync to prod, taken from `staging` as a Shopee-only change on top of `main` (a full staging promotion would have dropped the prod releases v1.19.2 to v1.19.4, since the two branches diverged on 2026-10-05). The Sales page opens on All time and shows the Sync card; Sync works out the closed days that are missing, queues one job, and the cloud worker (separate repo `shopee-worker`) exports the Shopee files and sends each one to the server's import routes. The card shows progress and ends Done only when no closed day or week report is missing. Windows follow the owner's rule: a full missing Monday to Sunday week runs By Week (all five files), a shorter gap runs By Day (`sales_overview`). A closed week whose Ads or SKU file is missing is requested on its own. The daily limit counts only jobs a worker claimed. Needs `supabase/shopee_sync.sql` applied by hand on PROD first, and the worker and wake tokens in the prod env (`SHOPEE_SYNC_WORKER_TOKEN`, `SHOPEE_SYNC_WAKE_TOKEN`). Detail of each change is in the staging entries (SYN-09 to SYN-13). No other behaviour changes.

## 2026-11-03 — Promote multi-event to prod
Multi-event ships to production, hand-reconciled onto the already-shipped prod event/transaction redesign (a straight cherry-pick of the staging commits would have fought the redesign, so only the multi-event semantics were re-applied). The paired POS release and the Coop prod Supabase migration (`qkxbwzdxhwcbwgriwipi`) went out alongside this.

**Schedule overlapping / same-day events.** The event form's overlap check is now a neutral "runs alongside" note instead of a Save blocker; `upsertEventAction` drops the stale 23514 overlap-error path. Every event live today is pinned to the top of the Events list (there can be more than one), driven by `currentEventIds`.

**Attribute, filter and reassign by event.** Read-time attribution (`effectiveEventId`) only date-stamps a sale on an unambiguous single-event day; ambiguous days stay untagged for the POS to stamp explicitly. The Transactions tab gains an Event filter (event / untagged / all, server-side in `getPosOrdersPage`, shown only when the scope has 2+ events) and a per-sale `OrderEventBadge` that doubles as the reassign control on ambiguous days, via `reassignOrderEventAction` (the `set_pos_order_event` RPC, service_role). Revenue subtotal now handles the untagged (`event_id IS NULL`) filter so the Untagged view totals correctly.

Verified: full suite 3590 passing, production build clean.

## v1.19.4 (2026-11-03): faster navigation, cache the slow Goldline reads (prod release)
Ships the navigation perf fix to prod. The Overview (home) and SKU linking pages decrypted tens of thousands of sales rows on every load with no caching (~2.9 s each); they now reuse the same per-company sales cache and return in about 0.1 to 0.2 seconds on repeat navigation. Also adds instant loading skeletons to the pages that lacked one. Code only; no database change. Typechecked and the full test suite passes.

## 2026-11-03 — Faster navigation: cache the slow Goldline page reads, add loading skeletons
Navigating between pages took 4 to 5 seconds. Profiled against the real databases: two page readers decrypt tens of thousands of sales rows on every load with no caching. The Overview (home) reader measured ~2.9 s and the SKU linking page's Watsons month-by-month breakdown kept /stock/skus at ~2.9 s. By contrast the Stores page, which already caches its decrypted totals, was ~0.1 s, proving the fix.

**Cache the decrypting reads.** Added `cachedSalesView()` in `goldline-ref-data.ts`, mirroring the sales-totals cache: it keeps a reader's result per company, keyed to the committed sales files, so a sales upload refreshes it at once, and tagged so a catalog, store or upload edit expires it too. Wrapped the Overview reader (sales + catalog + store tags, since it shows product-line groupings and the live-store count) and the Watsons month-by-month read (sales tag only, so a catalog edit or a SKU linking decision does not needlessly drop it). Both now return in about 0.1 to 0.2 seconds on repeat navigation, a 25 to 30x drop. Only sales-derived reads that never touch the inventory counts are cached; the product page, action feed and inventory board read counts that change on a scan upload and need an inventory-version key first (tracked as a follow-up).

**Instant skeletons.** Added loading placeholders to the pages that lacked one (Business Health, Inventory, Flags, Offline Sales, Contacts, Reports, Repricer, Traffic, Settings, Lazada, Sales, Products, Website CRM, Admin, SKU linking), reusing the existing page skeleton. A navigation now shows an immediate placeholder, prefetched as the link comes into view, instead of the old page freezing while the server renders.

## v1.19.3 (2026-11-03): branded error, 404 and global-error pages (prod release)
Ships Coop-branded error screens to prod, replacing Next's bare "This page couldn't load" fallback (the same screen prod showed during the v1.19.1 timeout incident). Code only; no database change. Verified in the browser in light and dark, and typechecked.

## 2026-11-03 — Branded error pages replace the bare Vercel fallback
A crashed page used to fall through to Next's default global-error screen (black canvas, "This page couldn't load"), since the app carried no error boundaries. Added three on-brand screens in the Coop identity (bone canvas, forest-green accent, Inter wordmark + Newsreader serif): `app/error.tsx` catches page-level render/data errors and renders inside the dashboard shell so the nav stays usable; `app/not-found.tsx` is the 404; `app/global-error.tsx` replaces the root layout when it is the layout itself that fails, so it is fully self-contained (inlined styles, light/dark via `prefers-color-scheme`, system serif fallback) and no longer depends on `globals.css` or the fonts the dead layout would have loaded. Both boundaries use Next 16's `retry` prop (not the older `reset`) and surface the error digest in a subtle mono line.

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

## v1.16.0 (2026-10-28): Offline Sales transactions list shows a revenue subtotal
**Selective release** of the revenue-subtotal change from `staging` (cherry-pick of PR #332 / #333) and nothing else; the Goldline Nichido work on `staging` is not in it. Code only: no SQL file, no environment variable, no backfill script.
- **What:** `/offline-sales/orders` now shows a peso subtotal next to the count ("524 transactions match these filters · ₱214,320"), so the page reconciles against the POS Transactions screen in one place instead of needing the Sales range view. The subtotal is completed revenue (voided excluded) across the whole filtered set, not just the visible page: `getPosOrdersRevenue(filter)` runs the same filter predicates as the list, adds a hard `status != voided`, and sums `total` server-side (paged by PK via `fetchAllRows`). Set Status = Completed to match the POS count; the default All status counts voided too but the subtotal still excludes them (a Voided-only view totals ₱0).
- **Deploy:** nothing to run first. Verified: typecheck, 4098 tests, pagination guard.

## v1.15.0 (2026-10-26): Event lead contacts show the full name
**Selective release** of the spin-the-wheel name work from `develop` (PR #262) and nothing else; the Goldline Nichido work on `staging` is not in it. One SQL file, no environment variable, no backfill script.
- **Before deploy:** `supabase/spin_wheel_leads_name.sql` has run on PROD (`qkxb…wipi`, 2026-10-26), and zoomy-crm with `name` on `GET /api/spin-leads` is live.
- **After deploy:** press **Update leads** on `/customers/leads`. It reports how many names it filled on leads imported earlier, and the Name column appears.

## 2026-10-26 — Spin-the-wheel leads show the full name
- **Why:** the booth form now asks for the furparent's full name and no longer asks whether the pet is a picky eater.
- **What:** Event lead contacts gain a **Name** column after Contact. **Picky eater** stays, so older leads keep their answers; each column shows only when some lead has a value, and a lead without one shows "—".
- **Update leads** also fills the name on leads Coop imported before it stored names. It only fills an empty name and never changes any other column, so pressing it again is still safe. The CSV import reads a Name column too.
- **Needs:** zoomy-crm `feat/spin-leads-name` deployed (adds `name` to `GET /api/spin-leads`), and `supabase/spin_wheel_leads_name.sql` run on Staging, then PROD, **before** this deploys. Until it runs, Update leads stops with "Run supabase/spin_wheel_leads_name.sql first."
- Ask Coop's contacts tool is unchanged: it still does not see names.

## v1.14.0 (2026-10-23): Ask Coop can add and compare figures, and says where figures come from
**Selective release** of the Ask Coop calculation work from `develop` (PRs #250, #252, #254, #256). No SQL, no environment variable, no backfill.
- **Totals and arithmetic.** "Give me the total" no longer gets refused. `get_channel_report` returns an Online total and an All channels total computed in code (whole centavos), marked partial and naming what is left out when a channel is incomplete; Ask Coop may add, subtract, divide or average figures from this turn's tool results, shows the working and says "calculated", and still never estimates, forecasts or prorates, and never adds or averages AOV, ROAS, ACOS or percentages.
- **Verifier needs the working.** A calculated figure is only accepted when the result and its operands sit in one sentence with an operator or "calculated". The first version blessed about 20% of wrong counts by coincidence; this one 0% (lesson `verifier-must-see-the-working`).
- **Prompt must not contradict the tools.** A guardrail line said Shopee and Lazada figures come only from the digest, so a dated question was refused although the channel report returns them; fixed in every prompt variant and guarded by a test (lesson `prompt-must-not-contradict-the-tools`).
- **Honest sources and reasons.** A partial total states its revenue in the sentence; per-day figures say "saved daily rows"; a Website failure ends with a safe reason that names the HTTP status; the Sales and Customers pages trim the CRM URL and token like the chat does; `/api/chat/health` gains a `crm` section (host, token length, one probe each of metrics and orders).
- **Checked live on staging, 2026-10-23:** six questions and the teammate's "September chart, then give me total" case all passed (`knowledge/tasks/2026-10-23-ask-coop-staging-live-test.md`). No tool input schema changed; the strict schema size is the same as v1.13.0.
- **After deploy:** open `/api/chat/health` and read the `crm` section on PROD. Staging showed a CRM URL with stray whitespace and a token that belongs to a different worker; PROD may need its values checked.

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

## 2026-10-22 — Ask Coop can add and compare figures, honestly
A teammate asked "give me the total" after a September channel chart and Ask Coop refused ("I'm not allowed to add figures myself") because the old rule said never calculate and no tool returned a total. Three changes, cheapest first:
- **Totals in code.** `get_channel_report` now returns `meta.totals`: an "Online total" (Shopee, Lazada, Website) and "All channels" (adds Offline) computed in whole centavos, with AOV as total revenue over total orders (never an average of AOVs). A channel that is not complete is named as left out with its reason and makes the total `partial`; ad spend and ROAS are not totalled (no ad revenue to recompute ROAS from). The totals sit in `meta`, not in `rows`, so the auto-drawn chart cannot double-count. Only at granularity `total`. The tool's input schema did not change (strict-tool grammar budget).
- **Guardrail loosened, not removed.** The model may add, subtract, divide or average figures that are in this turn's tool results, must show the working in one line and say "calculated", prefers a tool's total, never mixes time bases or a partial channel into a total shown as complete, and still never estimates, forecasts or prorates. Rule THINK-03 and the config line were rewritten; the prompt grew by about 145 tokens (budget test 14,300 to 14,400).
- **Verifier.** `number-check` still only logs and never blocks, but a figure is now classed `derived` (not unmatched) only when **the working is in the answer**: the result and every operand sit in one sentence that has an arithmetic operator or the word "calculated". It must equal a sum, difference, average, ratio, share or percent change of figures that are in the tool results. Decision: a first version accepted any coincidental combination and, replayed on random wrong answers, blessed about 20% of wrong counts and 16% of wrong percents; the working-line rule brought both to 0% (lesson `verifier-must-see-the-working`). Averages are only for pesos and counts, never AOV, ROAS, ACOS or percentages (the prompt says so too). A wrong sum stays unmatched. Caps: 12 operands (a repeated figure counts once), subsets of 2 to 6, two rounds. Known limit: "₱100 + ₱100 = ₱200" is not verified because a repeated figure counts once; it is only logged. The Website total's note says its figures are live CRM orders while Shopee and Lazada come from saved rows and digests, so it is not like for like.
Defaults used for the two open questions, easy to change: "total" means all channels with complete figures, naming them; "calculated, with the working shown" is enough (no UI badge). Not yet checked with a live model (the local Anthropic key is capped until 2026-11-01): scripted golden cases only; a live staging question and a strict-bytes re-measure are required before any release to `main`.
## 2026-10-22 — v1.13.0: weekly Shopee import (daily sales, ads, products), import API, Sales page ad spend, ROAS and Shopee products (prod release)
Minor bump (SemVer): new, backward-compatible features. Selective release by cherry-pick (`-x`) from `staging`, on top of v1.12.1: the Shopee import work (#240, #241, #243, #245, #247) and the usage-limit message (#237). Nothing else that is unreleased on staging rides along (Goldline, Talk to Data and the Ask Coop trains stay on staging).
- **Exact daily Shopee sales, safe to repeat weekly.** The Sales Overview export loads through `npm run shopee:import` (plan, apply, undo, coverage, reconcile) or a bearer-token API (`/api/shopee/import/*`, `SHOPEE_IMPORT_TOKEN`). Every import is a row in `import_runs`; figures are append-only; the app reads the newest accepted import per day through the view `marketplace_daily_sales` (same columns as the empty table it replaces, so the Sales page and Ask Coop readers are unchanged). Days older than 28 days are frozen unless restated with a written reason.
- **Weekly ads, SKU, traffic and product funnel exports import the same way.** One file is one snapshot of its period; the app reads the newest accepted import per week or day. The original files (shop totals only, never a per-order export) are kept in the private bucket `shopee-imports`; if the bucket is missing the import still goes through.
- **Sales page:** the weekly view takes Shopee revenue, orders, units and AOV from the imported daily figures when the whole week is loaded, and shows both totals when they differ. The custom-dates view shows ad spend, ROAS and Shopee top products for dates that hold whole imported weeks, with a coverage note for the product list.
- **Not shown in the app yet:** traffic and the product funnel are stored and in the data catalog only.
- **Needs PROD SQL by hand before any of it shows data** (the app is soft without it and behaves as in v1.12.1): `supabase/shopee_import.sql`, then `supabase/shopee_weekly_reports.sql`, plus `SHOPEE_IMPORT_TOKEN` in the PROD environment. The co-worker's OK first: PROD is their project.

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

## 2026-10-21 — Ask Coop: an API spend cap says "account needs attention", not "try again"
When the provider refuses with a usage-limit 400 ("You have reached your specified API usage limits"), Ask Coop now shows the same account message as a low credit balance instead of the generic "Coop hit a problem answering that. Please try again." Found when two identical questions failed with the generic text and the cause could not be told apart from a code fault. No provider text is shown to the user.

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

## 2026-10-21 — Ask Coop: get_channel_report reads the saved per-day Shopee and Lazada sales
Ask Coop's channel report now merges the backend's `marketplace_daily_sales` rows with the stored digests' per-day figures, the same way the Sales range view does, so both give the same totals for the same dates. The read follows the digest pattern: its own one-relation guarded client (`chatDailyClient`, `src/chat/read/daily.ts`), the view `coop_chat_marketplace_daily` (`supabase/coop_chat_marketplace_daily.sql`, applied by hand, `coop_chat_ro` select only) in `ro_role` mode, the table with an explicit column list in `guarded_service` mode. Soft: a missing table or a failed read gives no rows and the report uses the digests alone. Decision: the table is never granted to the read role; only the view. Verified on the local Docker stack in both read modes.

## 2026-10-21 — Sales range: totals can come from the backend's per-day rows
`src/marketplace-daily-data.ts` reads `marketplace_daily_sales` (one row per PH day per Shopee or Lazada channel, written by every digest run; backend PR #47) and `src/daily-sales-digests.ts` shapes the rows, grouped by the run window that wrote them, as digests carrying `daily`. The Sales range view's rollup merges them with the stored digests unchanged (newest run wins per day, a day inside a run's window with no row is a zero), so a custom span is summed from rows where they exist. Ad spend, ROAS and top products still read whole digest windows. Soft by design: mock mode, a missing table or a failed read gives no rows and the page behaves exactly as before. Decision: Ask Coop does not read the table yet; its read guard only allows registry views, so that needs a `coop_chat_*` view and a hand-applied grant (parked). Verified against the local Docker Postgres, not a hosted project.
## 2026-10-21 — Ask Coop: one product's offline sales in one answer, bundles shared out
`lookup_product` takes `show: "sales"` with the owner's dates (`""` and `""` for all data): direct orders, units and revenue, units picked inside bundles with the bundle's price shared out, and the combined total, in one registered result instead of free SQL. Decision (owner rule, assumed until said otherwise): the bundle share is an **equal share per unit** (the bundle's price divided by all units in it, times this product's units); the list-price weighted share (the dashboard's `bundle_picks`) sits beside it in its own column. The older-sales caveat (bundle revenue with no pick detail) is kept. Clarify-first still applies to a misspelled product.

## 2026-10-21 — Ask Coop: website products for any dates
`list_crm_orders` takes `group_by: "product"`: the products sold on the website in the owner's dates, ranked by net line revenue (quantity x price minus the line discount), with distinct orders and units. Orders with no readable line items are counted and named, never guessed. The live system prompt now says to answer a sales question by calling the tool that holds the figure (offline `query_metric`, website `list_crm_orders`, Shopee and Lazada all-time `get_digest` window `all`) instead of offering to look. No new tool (20-tool limit unchanged), no database or env step.
## 2026-10-21 — v1.11.0: Ask Coop answers one product across all stored digests (prod release)
Minor bump (SemVer): new, backward-compatible feature. Selective release by cherry-pick from `develop`, on top of v1.10.0: only the Ask Coop product lookup (#229) ships. `get_digest` takes `window: "all"` plus a `product`, so Ask Coop answers "how many X did we sell on Shopee or Lazada, all time" in one turn, as an "at least" figure with the span and the number of windows named. No database or env step. Verified here on the branch: typecheck, unit tests; not yet seen live in Ask Coop. Per-change detail is in the entry below.
## 2026-10-21 — Ask Coop: one product on Shopee or Lazada across all stored digests
`get_digest` takes `window: "all"` plus a `product`. Ask Coop now answers "how many X did we sell on Shopee, all time" in one turn instead of offering to look at older windows. Each stored digest keeps only its own top 5 products per channel, so the answer is a labelled lower bound ("at least", span and windows named), never a total. Decision: the full per-day, per-SKU history needs data the digests do not hold (July to Sep 27 digests have no `daily` and no Shopee block in `bundle`); backfill is parked. No new tool (20-tool limit unchanged); the lookup reuses `spanTopProducts`.

## 2026-10-21 — v1.10.0: Sales page takes any dates, or all time, with change versus before, an Over time view and a quick chat (prod release)
Minor bump (SemVer): new, backward-compatible feature. Selective release by cherry-pick from `develop`, on top of v1.9.0: only the Sales work ships (the one-page Sales view, then the change versus the span before, Over time and quick chat); the other commits on `staging` are not part of it. `main` already had everything the change builds on (`period-rollup`, `digest-windows`, `chat/range`, `DigestDocument.daily`).

- **Any dates on the Sales page:** the top bar's "Custom dates" takes any day with data up to today, or "All time", and the same page (`/?channel=all&from=…&to=…` or `&span=all`) shows totals, Ad spend, ROAS and top products for that span. "Snap to whole weeks" appears when your dates cut a Monday to Sunday week and only moves them on a click. With no dates picked the page is the selected week, unchanged.
- **Honest ad figures:** ad spend, ROAS and top products exist once per export window, so a window counts only when every day it touches is inside your dates; each ad number says which windows it uses ("4 full windows"), and no full window shows "No data", not 0. Shopee's ad export has its own dates (often not the digest's), so figures are placed by those, never by the digest week.
- **`/sales-range` redirects** to the Sales page and keeps its dates; there is no separate page.
- **Change versus the span before (range mode):** each total shows its change against the span of the same length directly before it, dates named, only when the two spans are fairly comparable (same channels with complete figures, ad figures fully covering both, same channels with ROAS, span not reaching today); otherwise a plain reason. Ad spend change is grey.
- **Over time, inside Compare channels:** revenue, orders or AOV per week or month; bars the dates cut short, that reach today or lack a channel's complete figures are hatched, marked partial and explained on hover.
- **Quick chat:** a question box and four chips beside the graph open the existing Ask Coop drawer. No new AI endpoint.
- **Fix: the Ask Coop drawer named the selected week while dates were picked.** It now names the picked span, and the chat's page context says the Sales page is showing that span.
- *No database or env step.* Nothing to run by hand.
- *Verified:* on this branch (based on `main`): typecheck, 3256 unit tests, build; the weekly Sales page's server-rendered output is identical to an untouched `main` server (0 differing lines); range mode and the redirect respond. *Not verified:* real weekly digests on PROD (staging holds only three July digests), and the Sales page on the staging deploy by a person.
- *Catalog:* only the Sales entries of `src/chat/catalog/catalog.json` were updated here. The knowledge base is ahead of `main` (BoxMe tables, other pages), so `check.mjs` still reports the file as stale, as it did before this release.
- Per-change detail is in the entries below.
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

## 2026-10-14 — Top products / Top bundles: labelled shares replace the relative bars
- Removed the thin bars under each ranked row. They showed each item relative to #1, which wasn't explained anywhere and read as confusing "progress bars".
- Each row now shows a plain share under its value: "11% of revenue" (Revenue), "18% of units" (Units), and for bundles "13% of revenue" or "82% of bundle orders". Revenue shares use the Revenue KPI (bundles included), so they line up with the top of the page; slivers read "<1%".
## 2026-10-14 — Free items won: show which event each prize was given at
- Each prize card on `/offline-sales` now names its **event**, linking to that event's page; prizes with no event read "No event".
  - *How:* the prize's order event tag (`pos_orders.event_id`), else the event covering the order's date, the same read-time fill the Events page uses (`resolveOrderEvents`). Read-only, no schema change.
## 2026-10-19 — v1.9.0: Ask Coop asks before it guesses, and answers "how many do we have" in one call (prod release)
Minor bump (SemVer): new, backward-compatible Ask Coop features. Selective release by cherry-pick from `staging`, on top of v1.8.0 (the BoxMe release): v1.8.0 left the one-product stock lookup out because it needed this work, and it ships here. Verified on staging 2026-10-19 (see below).

- **Asks before it guesses:** a misspelled or ambiguous product ("yogrt cubs") gets "Did you mean **Freeze-Dried Yoghurt Cubes**?" with a tap button. A question with no dates, no channel or no comparison target gets one fixed question with tap buttons (`ask_owner`). Dates the offline data does not cover are asked about, not answered as ₱0.
- **Stock in one call:** "how many X do we have" is one `lookup_product` call (show `stock`), drawn as tiles: Event, Office, BoxMe available, Total, with reserved, incoming, damaged, next expiry and the BoxMe sync time in the notes.
- **Dates and comparisons:** a calendar month compares with the previous calendar month (September vs August 1 to 31, not Aug 2 to 31); offline sales gain a by-month series; a daily series over 92 days is shown by week, said first. A timeout after a chart is drawn no longer reads as a failure.
- **Fix:** the chat's stock view read zoomy-pos's `security_invoker` view, so as the read-only role every stock answer failed with `permission denied for table pos_products`. It now reads the base tables (`supabase/coop_chat_stock.sql`).
- *Database step (not part of this PR; by hand, the co-worker owns the prod project):* re-run the updated `supabase/coop_chat_stock.sql` **only if the stock views exist on prod**. First check `select reloptions from pg_class where relname = 'pos_inventory_by_location'`. It is one transaction and drops and recreates only `coop_chat_stock_by_location`. No env change; `coop_chat_boxme.sql` is v1.8.0's.
- *Verified:* on staging (real data, read-only role), "How many inventory do we have for the yogrt cubs" confirmed the product and drew the four tiles (Event 6, Office 0, BoxMe 1,038, Total 1,044). On this branch: typecheck, unit tests, build and the live tool-size probe. *Not verified:* the prod database and env.
- Per-change detail is in the entries below.

## 2026-10-19 — v1.8.0: BoxMe (Online) inventory and Ask Coop online stock (prod release)
Minor bump (SemVer): a new feature, no breaking change; one manual SQL file on prod (below), no new env vars.

- **What:** promotes only the BoxMe work from staging, by cherry-pick, because staging and main have diverged (a full staging → main merge conflicts in 35 files). Ships the BoxMe channel on `/inventory?channel=online` and the BoxMe card on `/inventory/[sku]` (see the 2026-10-08 entry), plus Ask Coop's BoxMe answers through `query_metric`: `stock_on_hand` dimensions `online`, `all_channels`, `expiring_online` and `stock_cover` dimension `online`, each saying the last good sync time and saying first when the sync is stale, failed or not connected.
- **Left out on purpose:** `lookup_product` show `stock` (one product's stock as stat tiles, with BoxMe added). It builds on the staging-only "Ask Coop asks before it guesses" work (`clarify.ts`, `product-resolve.ts`) and `ede079a`, so it waits for the next full release.
- **Database (prod):** the `boxme_*` tables already exist on prod (zoomy-observability's `supabase/boxme_inventory.sql`, applied 2026-10-19) and are filled by its `boxme-sync` GitHub workflow, which now has a production leg. Still to apply by hand on prod: `supabase/coop_chat_boxme.sql` (chat views for `coop_chat_ro`), so Ask Coop can read BoxMe. Until then the chat says BoxMe is not connected, never 0.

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

## 2026-10-16 — v1.7.3: "Merged" posts to Google Chat for pull requests into main (prod release)
Patch bump (SemVer): a CI fix, no app change, no schema or env change.

- **What was missing:** `pr-gchat-notify.yml` on `main` only had the "New PR" job. The "Merged" job (who pressed merge, the author, the branches and the merge commit) lives on `develop` and `staging`, so a pull request into `main` (every release PR) never posted a "Merged" message. A `pull_request` workflow runs from the base branch, which is why only `main` was affected.
- **Fix:** `main` now carries the same `pr-gchat-notify.yml` as `develop` and `staging` (the workflow also runs on `closed` and the `merged` job fires only for a merged pull request, not one closed unmerged).
- *Housekeeping (not code):* the Actions secret `GCHAT_WEBHOOK_URL` posts to the Google Chat space `AAQAybivOZg`; the old repo variable of the same name points to a different space. If messages seem missing, look in that space.

## 2026-10-16 — v1.7.2: deploy notifications only for this repo's own Vercel project (prod release)
Patch bump (SemVer): a CI fix on top of v1.7.1, no app change, no schema or env change.

- **What was wrong:** two Vercel projects deploy this repo right now, the old `coop-brand-os` and the new `coop-observability-dashboard`, so each push makes two deployments. With v1.7.1 matching `Production*` by prefix, both would notify, and the old project's message links to the old site (`coop-brand-… .vercel.app`).
- **Fix:** `deploy-gchat-notify.yml` skips an environment named after another project (`… – coop-brand-os`) and notifies only for `… – <this repo's name>`, or a name with no project suffix. One message per deploy, linking to the right site.
- *Housekeeping (not code):* disconnect the old Vercel project from this repo (Settings > Git) once the new project has every env var (ANTHROPIC_API_KEY, EXPLORE_*, CRM_*, CHAT_READ_MODE, GOLDLINE_ANTHROPIC_API_KEY). Until then the old project keeps deploying and is simply not notified.

## 2026-10-16 — v1.7.1: deploy notifications reach Google Chat again (prod release)
Patch bump (SemVer): a CI fix, no app change, no schema or env change.

- **What broke:** after the repo move the "Deploy notify (Google Chat)" workflow skipped every production and staging deploy. Vercel now names the production environment `Production – coop-observability-dashboard` (the project is a suffix) and reports a staging deploy as `Preview` with the commit SHA as its ref; the workflow matched `Production` / `Staging` / ref `staging` exactly. The last production notification was 2026-10-16 00:53 UTC; the staging runs (Oct 14 to 15) were all skipped.
- **Fix:** `deploy-gchat-notify.yml` accepts `Production*` and `Staging*` by prefix, and treats a `Preview` deploy as Staging only when its SHA is the head of `staging`. A pull request's own Preview posts nothing. The Google Chat post is unchanged and reads the Actions secret `GCHAT_WEBHOOK_URL`.
- **Why it ships to `main`:** a `deployment_status` workflow runs from the default branch, so production notifications change only once this is on `main`.
- *Housekeeping (not code):* a repo variable named `GCHAT_WEBHOOK_URL` holds the full webhook URL in plain text; the workflow uses the secret of the same name, so the variable should be deleted (and the webhook rotated if needed).

## 2026-10-15 — v1.7.0: Goldline (Nichido) on Coop, multi-role access, env switcher (prod release)
Minor bump (SemVer): new features. **Needs database and env steps on prod before the merge** (below). Ships to `main` as one cherry-picked release (74 commits from staging, squashed); per-feature detail is in the staging CHANGELOG entries from 2026-10-05 to 2026-10-13.

- **Goldline Cosmetics (NICHIDO) as a second, walled-off company.** `companies` / `company_users` tenancy; a data-blind Coop Admin; Zoomy-only pages and Ask Coop are fenced so a Goldline viewer never sees Zoomy data.
- **Goldline pages:** Overview, Stores, Inventory board (counts + forecast + warehouse supply), product page (month by month), Stock forecast, Action Feed, Store health, Uploads.
- **Uploads:** POS sales CSV, and handwritten inventory-form PDFs read by Claude Vision (pages 1 to 5, page auto-detect), a confidence-first review workbench, multi-file batches with an all-or-nothing commit (`gl_commit_batch`), and a scan reader that learns each writer's handwriting from reviewed pages (learns from prod's own reviews; nothing carries over from Staging).
- **Multi-role access:** a person can hold several roles and switch views (header switcher with company wordmarks); Users & Roles console for Coop Admins; starting view per user.
  - **Sign-in is now membership-driven.** `ALLOWED_EMAILS` is no longer read: only someone with an active row in `company_users` can sign in.
- **Environment switcher (Staging ↔ Production)** for Coop Admin role holders, `/admin/environments`, public `/api/health`; on Production, Suspend and Remove access require typing PRODUCTION.
- **Polish:** sign-out confirmation; shared `ModalShell` so Zoomy inventory dialogs animate in and out; `prefers-reduced-motion` honored app-wide; scan lightbox fade; Goldline phone layouts.
- *Not included (staging only):* multi-event and the BoxMe online stock channel.
- *Before merging (prod DB, co-worker's project), apply in order:* `companies.sql` (seeds Zoomy access from `pos_dashboard_users`), `goldline.sql` (+ private `goldline-uploads` bucket), `multi_role.sql`, `company_user_prefs.sql`, `goldline_inventory_snapshots.sql`, `goldline_upload_batches.sql`, `goldline_supply.sql` (no sample warehouse data), `goldline_perf_indexes.sql`, `seed_goldline_catalog.sql`, `company_user_audit_env.sql`, plus `goldline_prod_gaps.sql` (`gl_uploads.error_detail` + the `goldline-uploads` bucket, which existed on Staging but in no file). Then check every current `ALLOWED_EMAILS` address has a `company_users` row, seed the Goldline company + its user and a Coop Admin, and set `GOLDLINE_ANTHROPIC_API_KEY` on the prod Vercel project (PDF extraction; CSV works without it).
- *Decision:* Goldline reads its **own** key, `GOLDLINE_ANTHROPIC_API_KEY`, separate from Ask Coop's `ANTHROPIC_API_KEY`, with **no fallback**, so Goldline usage is never billed to Ask Coop's key (the two keys are kept separate on purpose). Without it, PDFs are stored for manual review instead of being read.
- *Decision:* promoted by cherry-pick, not by merging staging, so staging-only multi-event and BoxMe stay off prod. Hand-resolved conflicts: chat route keeps the CRM import plus the tenant guard; inventory table takes `ModalShell` without the BoxMe status refactor.

## 2026-10-15 — v1.6.1: Ask Coop answers again on prod (prod release)
Patch bump (SemVer): a bug fix to v1.6.0; no new feature, no schema or env change.

- **What broke:** on prod every Ask Coop question failed ("Coop hit a problem answering that"). The API answered 400 "the compiled grammar is too large" before any token: Explore and the four website CRM tools together put 18 strict tools in one request (the staging config sent 14 and worked). Found by logging the 400 message (#195).
- **Fix:** `list_crm_orders`, `list_crm_customers` and `list_crm_checkouts` are sent with `strict: false`; `get_crm_metrics` and every other tool stay strict. A key the model leaves out takes its default (limit 25, offset 0, filters "all", group_by "none"); the dates have no default; an unknown key (a url, a method) is still refused before any read; the CRM client is still GET-only.
- **Measured:** probes against the live API at `max_tokens: 1`: base 11 and Explore 14 pass, base plus the four CRM tools (15) and all 18 fail; with the three list tools non-strict all 18 pass. `test/chat-tools-grammar.integration.test.ts` repeats this (skipped without an API key): run it before a deploy that touches `metrics-registry.ts`, `tool-defs.ts` or `crm/tools.ts`, because a new metric or dimension grows `query_metric`'s enums and uses up the headroom.
- Also logged: `chat_error` carries the first 300 characters of a 400's message (#195).

## 2026-10-15 — v1.6.0: Ask Coop trains 1-4 (prod release)
Minor bump (SemVer): new, backward-compatible Ask Coop features. Unlike v1.5.0 this release **needs a database and env step before it works on prod** (see below); the dashboard still builds and runs without it, with Explore and the CRM tools off.

- **Train 1, fast path:** the chat gets the open page and describes pasted dashboard links from a page map; Explore reads stock; the prompt is honest about what it can and cannot see.
- **Train 2, digest periods and charts:** period comparisons from the digest, with charts first.
- **Train 3, direct reads:** Explore reads every `public` table and view except secrets, tenant (`gl_*`, `company_*`) and token tables.
- **Train 4, website CRM tools:** `get_crm_metrics`, `list_crm_orders`, `list_crm_customers`, `list_crm_checkouts` (GET only).
- *Before enabling on prod (not part of this PR):* apply `supabase/coop_chat_explore.sql`, `coop_chat_stock.sql`, `coop_chat_explore_direct.sql`, `coop_chat_default_views.sql` by hand (the co-worker owns the prod project), run the checks files, then set `EXPLORE_DATABASE_URL`, `EXPLORE_MODE`, `EXPLORE_ALLOWED_EMAILS`, `CRM_API_URL`, `CRM_API_READ_TOKEN` on Vercel and redeploy. Train 3 on prod also waits for zoomy-pos to revoke PUBLIC execute on its write RPCs.
- Per-train detail is in the entries below.

## 2026-10-14 — v1.5.0: Transactions and Offline Sales redesign (prod release)
Minor bump (SemVer): new, backward-compatible UI features; no schema, API or env changes. It also rolls up the feature releases that reached prod since v1.4.1 without a bump (#160 event-scoped "View all products", #169 "Update leads", #176 Events redesign). Ships to `main` as one cherry-picked release; staging has had each piece since 2026-10-13/14.

- **Transactions (`/offline-sales/orders`):** full width, sales grouped by day (Today / Yesterday / date), cleaner rows with icon Edit/Void, "N transactions" count and "Showing X to Y of Z" pagination (`PageInfo.total`).
- **Transactions filters:** Method, Date, Price and Status are compact dropdown triggers (Hick's law); applied filters show as removable pills with Clear all; Date has quick ranges (Today, Yesterday, Last 7 days, Last 30 days).
- **Offline Sales (`/offline-sales`):** full-width responsive 12-column grid (hero row of event, daily goal and KPIs; chart beside pet mix; lists three across), roomier spacing, KPIs as one segmented card, range and payment option in one toolbar.
- **Calmer list panels:** soft toggles and tinted status chips instead of solid fills (shared `SegmentedControl`, so other toggles soften too); Top products / Top bundles show "% of revenue / units / bundle orders"; Recent orders lead with what sold; Stock health bar; Stock alert lanes; Free items won as cards with "Show all".
- **Free items won** names the event each prize was given at (order event tag, else the event covering its date) and links to it.
- *Prod adaptation:* prod has no multi-event, so the Transactions **Event filter and per-sale event badge are not included** (staging-only, PR a99bb4c). Everything else matches staging.
- Copy: no en/em dashes in the touched labels ("Oct 10 to Oct 17", "₱100 to ₱500").

## 2026-10-13 — Events redesign (prod release)
Promotes this session's Events work from staging to prod by cherry-pick (develop commits 6cca2a6, 3da0413, 1313657, cb55d27). Multi-event (same-day events) is **not** part of this release, so two pieces were adapted to prod's one-event-per-date rule.
- **Tile grid** on `/offline-sales/events` with a **Tiles / Table** toggle (remembered per browser), full page width, and an always-visible pager ("Showing X to Y of Z", Per page 12 / 24 / 48).
- **Per-event page** `/offline-sales/events/[eventId]`: header, Edit, cash reconciliation and the full analytics (always expanded). Event-scoped rankings go back to it.
- **New / Edit event as a slide-over** with grouped fields, one date-range calendar, ₱ float presets and per-field errors.
- **Color-coded status pills**: Happening now green, Upcoming blue, Done neutral.
- *Prod adaptations:* the live event pinned to the top comes from `featuredEvent` (one current event), not multi-event's `currentEventIds`. In the form, overlapping dates show a blocking warning and disable Create (prod's `upsert_pos_event` rejects overlaps), instead of staging's "runs alongside" note.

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

## 2026-10-06 — Explore status and a live probe in /api/chat/health
- Feature: `GET /api/chat/health` gains an additive `explore` object so a hosted deployment shows why Explore is on or off. `enabled` and `reason` come from `resolveExploreAccess` for the signed-in person (reason codes only, never the URL or list); flags `EXPLORE_MODE` (`on`), `EXPLORE_DATABASE_URL` (`set`, `length`, `roleOk`, hostname-only `host`, `kind` pooler/direct/loopback/other), `EXPLORE_ALLOWED_EMAILS` and `ALLOWED_EMAILS` (`set`, `count`). When enabled, `probe` runs one fixed statement (`current_user`, `transaction_read_only`, a count of `coop_explore_orders`) through the same read-only cursor envelope as the chat, capped at 5 s, and reports `{ok, role, readOnly, ms}` or a short code (`connection_refused`, `auth_failed`, `timeout`, `undefined_table`, `permission_denied`, ...), never driver text. No probe for non-allowed users; nothing cached or logged.
- Decision: the probe lives in `src/chat/explore/probe.ts` (pure, injected runner) and the real driver is reached only through `explore-setup.ts` (`exploreHealth`), so the architecture rule that only `client.ts` imports `postgres` and only `explore-setup.ts` imports `client.ts` still holds. `ExploreDbError` now carries the driver code (`sqlstate`, never text) so the probe can tell a wrong password from a closed port. Runbook: "Explore status in /api/chat/health".
- Test: `chat-explore-probe.test.ts` (fake runner) and `chat-explore-probe.integration.test.ts` (local Docker only, loopback guard first).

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
