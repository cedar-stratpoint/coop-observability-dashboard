---
name: coop-design
description: House UI/UX rules for the MobilePOS workspace (the Coop dashboard, including Nichido/Goldline, and the ZoomyPOS app), distilled from weeks of owner QA. Use BEFORE building or changing any UI there (pages, components, filters, tabs, tables, dialogs, loading states, motion, copy), together with emil-design-eng, impeccable, design-motion-principles, design-taste-frontend and ui-ux-pro-max. It lists the shared components to reuse, the motion and colour values the app already uses, the things the owner had to ask for (so they never have to ask again), and a pre-ship checklist.
---

# Coop house design

The owner reviews every UI change by hand, and most of their corrections fall into the same few areas. This skill holds what has already been decided, so new work starts from those decisions instead of rediscovering them in QA.

**The design system is `zoomy-observability-dashboard/DESIGN.md`** (Dec 10, owner: "so I won't have to tell you again and again"). It is the source for tokens, components, motion values, patterns and the checklist; `test/design-system-guard.test.ts` enforces the checkable rules. This skill keeps the house context and the corrections log; where they differ, DESIGN.md wins, and a new rule goes into DESIGN.md.

**How to use it**
1. Before writing UI in the dashboard, read `DESIGN.md`, then **Rules the owner had to ask for** below.
2. Build with the general design skills (Emil, Impeccable, motion principles) for taste. This skill decides anything house-specific.
3. Before opening a PR, run the **Pre-ship checklist**.
4. When the owner corrects something, add the lesson to `references/owner-corrections.md` and, if it is a new rule, to the list below. Same session, unasked.

**Two copies, kept identical:** `zoomy-observability-dashboard/.claude/skills/coop-design/` (shared with the team, changed by PR) and `~/.claude/skills/coop-design/` (the owner's machine, covers `zoomy-pos` too). When you change one, copy the change to the other in the same session.

The audience is the owner plus Nichido's Justin and his dad: non-technical people reading on a laptop and sometimes a phone. Write and design for them, not for engineers.

---

## Rules the owner had to ask for

Each of these came from an owner QA note. Treat them as defaults, not extras.

### Explain and colour every choice
- **No bare filter, pill, letter or tile.** Each one carries a status **dot** (`var(--status-good|warn|crit)`, grey for unknown) and a one-line **hint** on hover and focus that says what it shows. Use `SegmentedControl` options `{label, dot, count, hint}`. Tabs that name things rather than statuses (sheets in a file) are colour-coded too, with categorical hues (`--sheet-1..4`) and `tint` on the open one. A hover card for richer meaning should give one plain sentence and one real example from the user's own data (Flags tiles, Reco pills).
- **Hover timing:** about 350ms before the first tooltip or card (250ms for pills); moving along a row swaps them at once with no re-animation (one `Tooltip.Provider` per row, `data-[instant]:transition-none`).
- **Every action button says what it does** before it is pressed (a tooltip with the consequence: "Values this band at ₱180 a piece on this form…").
- **A job in a table is a filled button in its job's colour** (`TodoChip`: Upload red, Order amber, Review blue, Approve green), not a grey pill with a dot, so kinds of job read apart and the odd one out stands out (Von Restorff, Dec 3). Done states (Committed, Handled) are a green tinted pill, never a button. When the same job would sit on most rows (Restock's Approve), the row's chip goes quiet (`TodoChip quiet`, an outline in the job's ink), the filled one moves to the group ("Approve 26" on the store's header), and only the rows that need a look are filled (Dec 3 UI/UX laws audit).
- **Colour points at the next step.** Numbers in a reason sit in full ink; a value wears the colour of the button that answers it. Only one tinted surface per area (Von Restorff): the thing that needs the user.

- **Pages with decisions waiting carry a drawer count** (Uploads grey, Flags red, SKU linking amber). The count only includes what a person has to decide, it equals the page's own tiles, and its colour matches the stakes (red blocks a commit, amber skews other pages, grey is a queue).

### No AI-template decoration
- **No coloured side stripe.** Never put a thick accent bar down one edge of a card, callout, quote, alert or takeaway line (`border-left: 4px+ solid <colour>`, `border-right`, an inset box-shadow bar, a `::before` strip), least of all on a rounded card where the bar curves with the corner. The owner called it AI slop (Dec 1, OCR deck). Show state another way: a tinted surface with a matching full hairline border, a status dot or pill, an icon, or a coloured heading. A takeaway line needs no bar; weight and position carry it.
- The same goes for the rest of the template look it travels with: a gradient text headline, a glassmorphism card, an emoji as an icon, a uniform grid of identical icon-title-text cards. If it could be any AI-made page, redo it.

### Clickable things look clickable
- **Three kinds of pill, one shape, told apart by surface** (Dec 10, owner: "they look identical… some are not really pressable"): a **step** (goes to a page) is a filled block in its step's colour with no outline, and the step you're on is solid in its colour (a faint tint was not enough, Dec 10); a **filter** (narrows the list) is a raised card with a border and shadow (a brighter border in dark); a **figure that does nothing** is flat: grey fill, no border, no shadow. Never give a non-clickable figure the filter look.
- Any row or chip that does something gets a **hover fill**, a **cue** (an underline, or a small "← Show on form" chip that slides in over 200ms with the strong ease-out), and **press feedback** (`active:scale-[0.97 to 0.99]`). Use `pointer-fine:` so touch devices don't get sticky hovers. Hovering a nested control (a switch) must not light the row (`has-[[data-pick]:hover]`).
- **An indicator that stands for pages or items is a way to reach them.** A progress strip, a dot row or a mini-map links each mark to its page, with a styled tooltip ("Page 46 · Committed") and a hit area taller than the drawn bar. A dense strip magnifies like the Mac dock (`.dock` in `globals.css`).
- **A card that names one job is clickable as a whole** (Overview's Needs you, Dec 3): a pointer-only cover link under the chip, the card lifts and tints in the job's colour, and the chip lights with it (`group/job`). The chip stays the focusable, labelled link.
- Things that don't act stay still. Per-row actions that would repeat on every row show only on hover or focus, and keep their space so columns don't shift (Hick's law).

### Never the browser's own controls
- `<select>` → `NativeSelect` (`components/ui/native-select.tsx`); long lists (stores, BAs, anything over ~15 options) → `SearchableSelect` with type-to-filter. Date inputs → `DateField` (Coop's calendar, month and year grids). `<datalist>` → `SearchableSelect`. Anything explanatory → a styled tooltip or hover card, not a bare `title`. A `title` is fine only for incidental extras, like the full text of a truncated label.
- Browser `confirm()` / `alert()` → `ModalShell` with a confirmation that says what will change, using real numbers from the server.

### Chrome that doesn't move
- **Sibling views share one frame.** When several routes are views of one page (Reconcile By store / By product / PO form; Restock Run / Inputs / Hit or miss), put the title, the ? explainer and the switcher in a **route-group layout** (`app/x/(group)/layout.tsx`) so they stay mounted. Only the content below changes. Measure the switcher's position on every view; it must match to the pixel.
- **Switching views never flickers the page.** The indicator moves on click, before the route loads (optimistic `shown` state), as an interruptible CSS transition on `transform` + `width`. A quick second click retargets mid-flight without bouncing back. Content fades up with `.tab-panel-in`. Every route has its **own `loading.tsx`**; never let it fall back to a sibling's skeleton.
- **Tabs driven by a search param** (`/flags?view=ba`) never show `loading.tsx`: wrap the view in `<Suspense key={view} fallback={<ThatViewSkeleton/>}>` so the click shows the new view's skeleton at once (Dec 1).
- Use `UnderlineTabs` / `TabPanel` for a page's tabs and the pill switcher pattern (`components/analyst/recon-frame.tsx`) for view switchers.

### Loading, progress, landing
- **Skeletons are drawn from the real page**: same container width (`GL_PAGE`), header, columns and card heights. Compare them side by side with a screenshot. Use `.skel-bone` (one viewport-fixed sweep every 1.8s, never `animate-pulse`) inside `.skel-shell` (waits 180ms and then fades in, so fast pages never flash).
- **Any action that takes longer than about 300ms shows that it's working, in place**: the button text changes ("Reopening…"), a thin sweep runs along the row or banner (`RowProgress`), and controls lock. Then it **lands visibly** ("Committed ✓", a handoff card). Silence for a few seconds reads as broken.
- **Removing a row:** process, land, then leave (Dec 10, owner: "I like this animation and behavior"). `useLeaving`: the row dims and locks with a sweep for at least 450ms (`begin`/`workMinimum`), then **lands**: `land(keys, 'Cleared')` shows what happened at full strength for 380ms, then it fades over 180ms and its height folds (300ms, starting at 100ms) so the rows below glide up (table rows: `useSlideUp`). Offer Undo in a toast (6s) where it is cheap and honest; `restore` unfolds the row back into place instead of popping it in. In grids, use View Transitions (`viewTransition`, `vtName`, `useHeldData`). Uploads delete keeps its confirm dialog and has no Undo (owner decision).
- **Toasts** go through `ToastStack`, portalled to `<body>`: bottom right on desktop, bottom centre above the phone tab bar. Never render a `fixed` element inside an animated wrapper (a transform turns `fixed` into "bottom of the page").
- **Speed (Doherty, under 400ms):** load in parallel rather than as a waterfall, preload the obvious next page (`router.prefetch(next, {kind: 'full'})`), never rebuild a whole-company list to find two neighbours. Judge by server timings.

### Lists and tables
- **A table never scrolls sideways or loses a column off its edge** (Dec 15, owner: "I don't want it to be scrollable"). Let text wrap (`w-0 min-w-full truncate`, never a `truncate max-w-*` floor in a cell), merge narrow columns, and stack rows into labelled cards when the pane is too narrow (`useStackWhenNarrow`). Measure at 1512, 1366 and 1280 with the drawer open.
- **Pagination is `PagerBar` everywhere.** On the left: "1 to 20 of 148 flags" and Per page (10 / 20 / 50 / 100, default 20, remembered with `usePageSize`). On the right: the page numbers. Tile grids keep their own size (12) with no picker.
- **Numbers are tabular** (`tabular-nums`; all tables already are). Headline figures are compact (₱382.8M) with the exact value in `title` and `sr-only`.
- **The point of the page is above the fold** at 1440×900. Collapse headers to a title plus a ? (`InfoTip`) holding the explainer, keep one control row and one quiet context line, and measure where the table starts.
- **No full list above the page's main job** (SKU linking, Dec 3): a list that fills the screen in a closed card reads as the whole page (a false floor). A second job is one more tile or tab, and its list opens in the shared list area below.
- **Deep in a long list, keep the context**: a `StickyBar` appears once the filters scroll away, with zero height in the flow so nothing shifts.
- **Cards in a shared grid row hold their height**; a long list scrolls inside with a faded last row instead of stretching its neighbours.
- **Handled items stay where the user is working, marked resolved.** A page's flags stay in its Needs review list after they're answered, so the reviewer still sees what came in on that page. Only to-do lists elsewhere (counts, Flags To do) drop them.
- **Lists open on what needs doing** (To do before Handled, "Needs you" first) and say how much is left.

### Navigation
- **Leave guards ask only about changes that exist only in this browser** (an edited count, an added row, a changed store, period or BA). Never for actions already saved on the server (a price pick) or for review ticks kept in the draft. Test both: an action-only visit leaves silently, and a real edit asks.
- **A finished page points to the next job** (Dec 15, Justin: "I would not know"): `NextStep` in the header once the page's own to-do is 0, in the order Upload › SKU linking › Reconcile › Flags › Inventory (`src/goldline-flow.ts`). The drawer lists them in the same order and its rail scrolls on short screens.
- **Back returns to where you came from**, named for it ("Back to Price written", "Back to Reconcile"), with the same tile, page, scroll and the row marked (`ReturnLink`, `NamedReturnLink`, `useDrillIn`, `?from=`). Filters, page and open panels live in the URL (`replaceState`, never an extra Back step).
- **Every route into a page shows the same editable fields.** A page opened from Flags, a deep link or the scan list can correct everything its commit saves (the BA field was missing outside the Per file view, Dec 1). A name a list shows is the one the page will save, never the raw read.
- Links that point at a product carry it (`?item=CODE&row=N`), and the destination scrolls to it and outlines it once.
- When one panel follows a pick in another (a list driving a document view), **follow the pick, not every render**. A manual page turn or scroll afterwards must stay put (see the PO form `want` ref pattern in `components/analyst/po-paper.tsx`).

### Show data the way a person reads it
- **Nothing the reviewer sees may vanish on commit.** Every row a review shows lands somewhere a person can find it later. A product written in that isn't in the catalog is kept and listed on SKU Linking, never dropped because it has no code.
- **Pointers on a scan follow the paper's own printed lines**, not one angle for the page: sheets curl and arc. Use the traced lines (`usePageLines`, `rowBand`, `measuredAt`); a row snaps to the two printed lines around it. **A correction may tighten a pointer onto its row, never move it to another one**: snapping to traced lines only applies when the lines agree with the reader's box (a broken, faint rule must not turn half a row off into a full row off). **Never point confidently at a guess**: a row with no known spot gets no pointer and a short note in the scan's toolbar (nothing floats over the handwriting).
- **Don't render machine or print layouts raw** (a spreadsheet drawn cell by cell, OCR output, codes like `'86619`). Default to a **Clean** reading view (grouped, abbreviations spelled out, notes left out, original on hover) and keep **As printed** one click away for fidelity, with the choice remembered per viewer.
- Use plain names for systems and jobs: categories named for the job ("Prices to pick", "Counts don't add up"), not for internal kinds. Spell out internal letters (A to D became Retire / Accounting / Watsons audit / Add to form).
- **A ratio's denominator counts only what could be in the numerator.** "179 of 33,867" read as 33k checked when 97% couldn't be judged; say "179 of 568 checked pairs", and define any coined unit ("pair") in a hover card with a to-scale breakdown of the rest (Dec 1).
- **Short copy.** One line for a note; anything longer goes in the ? next to the title. Assume nobody reads a paragraph.
- **Empty and finished states are designed moments**, not grey text: a cleared state with what to do next, and an end card ("Scan filed") with real figures only. Animate the moment only when it actually happens while the user watches, never on arrival.

### Both themes, both sizes
- **Use the whole page.** Every page sits in `GL_PAGE` with `PageHeader`, including forms and Settings; lay sections out in a grid that fills the width (two columns at xl) instead of a narrow centred column (owner, Dec 10).
- **Check light and dark every time.** Text is at least 4.5:1. Use `var(--muted-foreground)` (light #67625A) and the status inks (light: good #336C4F, warn #8F5E0B, crit #A8412B); never a raw hex in a themed surface. Light mode lifts cards with `--elev-1`, and dark mode uses lighter fills. A **document** (a printed form or a scan) stays white with fixed inks in both themes.
- **Phone, 390 wide**: no sideways scroll (grid columns `minmax(0,1fr)`, `min-w-0` on flex and grid children), 16px gutters, and the phone tab bar is Uploads / Inventory / Flags / Reconcile / More.
- Lay out cards by their container, not the window (`@container`, `@lg:` / `@xl:`).

### Copy
- **No em or en dashes in user-facing text.** Use a new sentence, a comma, a colon, parentheses, `·` for inline separators, and "to" for ranges ("Oct 6 to Oct 7"). A lone `—` for "no value" in a cell is fine. Grep JSX and string literals before committing.
- Errors say why and what to do ("Coop can't read pages right now… Ask an admin to top it up"). Recovery is calm: amber, "Nothing is lost", one clear retry.
- Use real figures and warm tone; no invented claims ("time saved").

---

### Page anatomy and the stock flow (Dec 9 to 10, stock pages)
The owner approved this pattern for the Goldline stock pages after two rounds of "it doesn't look like the PDF". New
pages and redesigns follow it.
- **Every page reads top to bottom the same way**: `PageHeader` (icon tile, title, one-line subtitle) → the step strip
  (on stock pages) → one row of **figure pills** → the content card. Pills (dot, **bold number**, plain label; a warning
  is an amber pill) replace stat-tile rows and banners. Details go in an ⓘ or a hover, not in a second line.
- **One main button, and it is the next job** ("Start deciding · 137 lines", "Make purchase orders · 2 lines", "Approve 30
  as suggested", "Record shipment"). Everything else (settings, preview date) sits under ⋯.
- **The step strip: one step, one page.** Count (Uploads) › Check (Inventory) › Decide (Restock) › Ship (Restock, Ready
  to send) › Receive (Orders). The lit step is the job done on that page; pages that gather jobs (Overview, Action feed)
  light none. Every other step is a link that fills with its job colour and says "Go to X" on hover. A new stage of work
  becomes a step only if it has its own page and its own number to act on.
- **A shared control has one size everywhere.** Each step is 10.5rem × 32px with left-aligned words on every page; no
  page-specific "compact" variant, no extra note beside a number (it goes in the hover). Measure it on every page
  (bounding boxes) before calling it done.
- **One number, one source.** A count shown in two places (the strip, the drawer, Overview's Needs you, a page's pills)
  comes from one function (`stockJobs`, `stockOnHand`) and one formatter (`stockPeso`), so pages never disagree. When a
  cached shape gains a field, version its cache key (`['overview', 'v2']`) so the old shape is never served.
- **Optimistic navigation.** A click lights the target at once. Going to another page shows that page's own skeleton
  immediately (`startStepNav`, read by the shell); two views of one page switch in place with `history.pushState` (Next
  keeps `useSearchParams` in step), keeping the page's other filters. Never leave the old page frozen with no sign.
- **Lists open on the job and group it.** One store opens on what's left to decide, grouped "Check first" (each row says
  why) then "Ready as suggested", with the bulk action as the heading's button, not inside the table. Orders opens on
  "arrived, to record".
- **Actions show working, then land.** "Making 2 purchase orders…" then a card that links to the result; approving shows
  "Approved" on the row, fades it (30ms apart when many) and lands one toast that names the product, with Undo.
- **Plain words for jobs**: Send today, Running low, Make more soon, Has enough, Needs data, Buffer, "12 of 12 approved
  as suggested"; never internal ones (run, hit rate, commit block) where a person reads them. Greet the person by their
  first name, not the company.
- **Build to the mockup, then check against it.** After building from an approved mockup, screenshot each page at the
  mockup's width and put it beside the mockup, page by page (the Motion page too), and fix what differs before
  reporting done. Say plainly what is still different and why.

## Reuse, don't rebuild

The full, current list is in `DESIGN.md` → Components (including `ChartHoverCard`, `ResultChip`, `useSlideOnChange`, added Dec 10). Summary:

| Need | Use | Where |
|---|---|---|
| Page width and padding | `GL_PAGE` | `src/goldline-ui.ts` |
| Filter row with dots, counts, hints | `SegmentedControl` | `components/analyst/segmented-control.tsx` |
| Page tabs with a gliding indicator | `UnderlineTabs`, `TabPanel` | `components/analyst/underline-tabs.tsx` |
| View switcher across routes | `ReconFrame` pattern (route-group layout and a sliding pill) | `components/analyst/recon-frame.tsx` |
| Dropdown | `NativeSelect` (same API as `<select>`), `FilterSelect` | `components/ui/native-select.tsx`, `components/ui/filter-select.tsx` |
| Searchable picker | `SearchableSelect` (optional `suggest`) | `components/analyst/searchable-select.tsx` |
| Date | `DateField` | `components/analyst/date-field.tsx` |
| Explainer next to a title | `InfoTip` | `components/analyst/info-tip.tsx` |
| Pagination | `PagerBar`, `usePageSize` | `components/analyst/pager-bar.tsx` |
| Dialog | `ModalShell`, `useModalExit` | `components/analyst/modal-shell.tsx` |
| Toast with Undo | `ToastStack` | `components/analyst/toast-stack.tsx` |
| Row working, then leaving | `useLeaving`, `RowProgress`, `viewTransition`, `useHeldData` | `components/analyst/leaving.ts`, `components/analyst/row-progress.tsx` |
| Pinned context bar | `StickyBar`, `useStuckSentinel`, `TopButton` | `components/analyst/sticky-bar.tsx` |
| Back trips | `ReturnLink`, `NamedReturnLink`, `useDrillIn` | `components/analyst/back-nav.tsx` |
| Scan pointer that follows the paper | `usePageLines`, `scanPointBox(…, lines, x0)`, `rowBand`, `measuredAt`, `curveThrough` | `components/analyst/page-lines.ts`, `components/analyst/scan-rotation.ts`, `src/goldline-ruled-lines.ts` |
| Skeletons | per page, `.skel-shell` / `.skel-bone` | `components/analyst/skeletons.tsx`, `app/globals.css` |
| Page header (icon, title, subtitle, actions, pills, strip slot) | `PageHeader` | `components/analyst/page-header.tsx` |
| Count › Check › Decide › Ship › Receive | `StepStrip` (client, optimistic), `NextDecide`, `startStepNav` | `components/analyst/step-strip.tsx`, `components/analyst/step-pending.ts` |
| Stock counts shown in several places | `stockJobs`, `stockOnHand`, `STEPS` | `src/goldline-stock-jobs.ts`, `src/goldline-stock-value.ts`, `src/goldline-steps.ts` |
| Stock pesos (₱3.64M) | `stockPeso` | `src/goldline-ui.ts` |

If a pattern is needed twice, make it shared (the SegmentedControl hints decision: "the hint lives in the shared control, not per page, so any filter row can explain itself the same way").

---

## Motion values already in use

| What | Value |
|---|---|
| Ease (everything UI) | `cubic-bezier(0.23, 1, 0.32, 1)` |
| Button press | scale 0.97, 150ms; transition only color, background, border, shadow, opacity and transform (never `all`) |
| Tooltip or popover | 150ms opacity plus scale from 0.97, `origin-[var(--transform-origin)]` |
| Tabs and switcher indicator | 300 to 320ms, `transform` + `width`, a CSS transition (interruptible) |
| Tab content | `.tab-panel-in`, 280ms fade up |
| Modal | backdrop 150ms; enter 180ms from scale 0.96; exit 120ms |
| Row leave | process at least 450ms → fade 180ms → fold 300ms (starting at 100ms) |
| Grid reflow | View Transitions: groups 260ms, fades 180ms |
| Skeleton | appears after 180ms, sweep every 1.8s |
| Dock magnification | hovered flex-grow 3.4 and bar 18px, neighbours 2.1 / 13px, next 1.4 / 9px; 260ms on flex-grow and height; pointer devices only |
| End moments | about once per scan, at most ~1.2s, a click skips them, transform and opacity only |

Reduced motion: no movement; fades stay; Undo stays. The attention loops (the Ask Coop shine, the "Happening now" ping, the channel chip bounce) are kept by owner choice; don't propose removing them.

---

## ZoomyPOS (`zoomy-pos`)

- Use system navigation, stacks, tabs and sheets. **Nothing custom unless asked.**
- Feedback when the finger lands (press-in), not when it lifts. Anything you drag follows the finger 1:1.
- Tap targets are at least 44pt (on the PWA, `hitSlop` is ignored, so size the component itself).
- Haptics only on real outcomes (sale recorded, void, scan match, blocked action).
- It ships as a PWA, so native tabs, form sheets and iOS haptics are limited there. Say so when it matters.

---

## Pre-ship checklist

1. Reused the shared component instead of a one-off? No native `<select>`, date input, datalist or `confirm()`?
2. Every filter, pill and tile has a dot or colour and a hint? Every action says what it does?
3. Clickable things show hover, cue and press; non-clickable things don't?
4. Navigated between sibling views: the header and switcher stayed put (measured), there was no flicker, and the route has its own skeleton?
5. The skeleton matches the page side by side?
6. Slow actions show working, then a landing? Removals process, leave and offer Undo?
7. The main content is above the fold at 1440×900?
8. Headless Chrome screenshots: 1440 dark, 1440 light, 390 dark. No horizontal scroll; reduced motion checked for anything that moves.
9. **Interaction combinations, not just the happy path**: pick something, then turn the page by hand; click twice fast; Back and Forward; deep link; filter, then page 2.
10. No coloured side-stripe borders on cards, callouts or quotes (grep `border-left:` / `border-l-[0-9]`); state is shown by tint, dot, pill or icon.
11. Copy: grep for `—` and `–` in strings; one line per note; plain words.
12. Typecheck and tests green; a CHANGELOG entry with the owner's ask and the decision.
13. Read `references/owner-corrections.md` once more: does this change repeat an old miss?
14. Built from a mockup? Screenshot each page beside its mockup at the same width and fix every difference; shared controls (step strip, pills) measured the same on every page; numbers that show twice come from one source.
