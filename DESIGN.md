---
name: Coop BrandOS
description: The Coop dashboard (Zoomy and Nichido/Goldline). Operational, calm, read at a glance by non-technical owners.
colors:
  canvas: "#F6F2EC"
  canvas-dark: "#17150F"
  card: "#FFFFFF"
  card-dark: "#201D16"
  ink: "#1B1A16"
  ink-dark: "#EDE9E1"
  ink-muted: "#67625A"
  ink-muted-dark: "#A9A395"
  hairline: "#DAD2C5"
  hairline-dark: "rgb(255 255 255 / 10%)"
  muted-surface: "#F1ECE4"
  muted-surface-dark: "#262219"
  forest: "#3F6E56"
  forest-dark: "#7FB08E"
  forest-wash: "#E7EFE8"
  forest-wash-dark: "#24312A"
  clay: "#A8412B"
  clay-dark: "#D9765C"
  status-good: "#336C4F"
  status-good-dark: "#4FAE7C"
  status-warn: "#8F5E0B"
  status-warn-dark: "#D8A33E"
  status-crit: "#A8412B"
  status-crit-dark: "#E0876B"
  sage: "#BFD8C6"
  gold: "#C9A15A"
typography:
  heading:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
  figure:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    fontFeature: "tnum"
rounded:
  chip: "999px"
  control: "10px"
  card: "14px"
  panel: "20px"
spacing:
  page-x: "32px"
  page-x-phone: "16px"
  section: "24px"
  card: "16px"
  row: "12px"
components:
  button-primary:
    backgroundColor: "{colors.forest}"
    textColor: "#F7F5EF"
    rounded: "{rounded.control}"
    height: "36px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "28px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "16px"
  result-chip:
    backgroundColor: "color-mix(in oklab, {colors.status-good} 12%, transparent)"
    textColor: "{colors.status-good}"
    rounded: "{rounded.chip}"
    height: "28px"
  chart-hover-card:
    backgroundColor: "#171717"
    textColor: "#FAFAFA"
    rounded: "8px"
    padding: "8px 12px"
---

# Design System: Coop BrandOS

**This file is mandatory.** Every UI change in this repo follows it. Where it is specific, it wins over general design
taste. `test/design-system-guard.test.ts` enforces the rules it can check automatically; the rest are checked by the
pre-ship list at the end. A browsable copy with live previews and real screenshots is the "Coop BrandOS design
system" artifact (https://claude.ai/artifact/C5bbacmVcSbXtCuHtVzuBk); this file wins if they differ. When the owner corrects a UI, add the lesson here (or to the coop-design skill's corrections
log) in the same session, so nobody has to say it twice.

## Overview

**Creative North Star: "The Shop Ledger".** A calm, warm working surface that a shop owner reads at a glance: what
needs doing, what happened, what to do next. The readers are the owner and Nichido's Justin and his dad:
non-technical, on a laptop and sometimes a phone. Design for them, never for engineers.

Density is medium: tables carry real data, but every page leads with one headline, one main button and a handful of
figures. Colour carries meaning (state, step, category), never decoration. Motion explains change (something saved,
something left, something came back); it never performs.

**Key characteristics**
- Warm bone canvas, white cards that lift slightly, forest green as the one action colour.
- State colours (good, warn, crit) kept separate from the action colour.
- Every number has one source; every filter, pill and tile explains itself on hover.
- Every action shows working, then its result, then moves on, with Undo where it is honest.
- Light and dark, desktop and phone, are all first-class.

## Colors

Warm neutrals with a single forest-green accent. All colours are CSS variables in `app/globals.css` (`:root` and
`.dark`); use the variable, never the hex.

### Primary
- **Forest** (`--primary`, #3F6E56 / dark #7FB08E): the main button, links that act, the current step, focus rings.
  At most one solid forest button per view: the next job.
- **Forest wash** (`--accent`, #E7EFE8 / dark #24312A): hover surface for rows and menu items.
- **To-decide blue** (`--sheet-2`, #2F6496 / dark #6FA3D6): the one exception to forest. Actions that start or
  continue deciding (Start deciding, Review N) and the To decide filter dot are blue, from the approved Dec 9
  stock mockups. Don't "fix" them to green.

### Status (never used as decoration)
- **Good** (`--status-good`, #336C4F / dark #4FAE7C): done, healthy, saved, "✓ Cleared".
- **Warn** (`--status-warn`, #8F5E0B / dark #D8A33E): needs a look, missing data, "?".
- **Crit** (`--status-crit`, #A8412B / dark #E0876B): out of stock, blocked, destructive.
- Tinted backgrounds are always `color-mix(in oklab, var(--status-x) 12%, transparent)`, text in the full colour.

### Neutral
- **Canvas** (`--background`, #F6F2EC / dark #17150F): the page.
- **Card** (`--card`, #FFFFFF / dark #201D16): every grouped surface.
- **Ink** (`--foreground`, #1B1A16 / dark #EDE9E1): text and figures.
- **Muted ink** (`--muted-foreground`, #67625A / dark #A9A395): secondary text; 5.4:1 on canvas. Never lighter.
- **Hairline** (`--border`, #DAD2C5): dividers and card edges.

### Data
- Charts: `--chart-1..5`, `--sage` (soft bar fill), `--cat-1..4` (categories), `--sheet-1..4` (upload sheets),
  `--hit` / `--miss` (accuracy).
- Stock steps (`src/goldline-steps.ts`, the app's job colours): Count `--status-crit` (red, like Upload), Check
  `--sheet-3` (plum), Decide `--status-good` (green, like Approve), Ship `--status-warn` (amber, like Order),
  Receive `--sheet-2` (blue, like Review).

### Named rules
**The One Voice Rule.** Forest is the action colour (to-decide blue for deciding, above). A status colour on a button
means that button's outcome (a red Delete), nothing else.
**The Meaning Rule.** Every coloured dot, pill or tint means one thing and has a hint that says what.

## Typography

**Heading:** Newsreader 400 (`font-heading`), for page titles and card titles.
**Body and UI:** Inter 400/500/600 (`font-sans`).
**Figures:** Inter with `tabular-nums`, 600 for the figure that matters, so columns line up.

### Hierarchy
- **Page title** (Newsreader, 24px, `text-2xl font-semibold tracking-tight`): one per page, in `PageHeader`.
- **Subtitle** (Inter 14px, muted): one sentence saying what the page is for.
- **Card title** (Inter 16px 600 or Newsreader 18px).
- **Body** (Inter 14px, line-height 1.5); notes max ~70ch.
- **Label / meta** (Inter 12px 500, muted).
- **Chart text** (10 to 11px inside SVGs, tabular).

### Named rules
**The Plain Words Rule.** Short sentences, everyday words, one idea per line. Name things the way the owner does
("Send", "On the way", "Needs a BA"), never the database's words.
**The No Dash Rule.** No em or en dashes in UI text (guarded). Use a sentence, comma, colon, `·`, or "to" for
ranges ("Oct 6 to Oct 7"). A lone `—` meaning "no data" in a cell is fine.

## Layout

- **Page:** `GL_PAGE` (`src/goldline-ui.ts`): max width 112rem, 32px sides (16px on phones), 24px between sections.
- **Page anatomy** (every page, owner-approved Dec 10): `PageHeader` (icon, title, subtitle, one main button) →
  the step strip where the page is part of the stock flow → one row of figure pills → content. The main content is
  above the fold at 1440×900.
- **Stock flow:** Count › Check › Decide › Ship › Receive (`StepStrip`): one step per page, same size everywhere.
- **Tables:** in a card, sticky header row, `PagerBar` paging, row hover in forest wash, the whole row opens its
  item. Phones get stacked cards, not a squeezed table. Nothing scrolls sideways at the page level.
- **Breakpoints:** desktop 1440, laptop 1280, phone 390. Check all three.
- **Whitespace:** let `gap` do spacing; group related things close, separate groups clearly.

## Elevation & Depth

Mostly flat with tonal layering: white cards on a warm canvas, lifted by `--elev-1`
(`0 1px 2px -1px rgb(40 32 20 / .08), 0 2px 8px -3px rgb(40 32 20 / .06)`), which is off in dark mode (cards are
lighter than the canvas instead). Popovers, toasts and hover cards use `shadow-lg`. Dialogs use `ModalShell` with a
dimmed backdrop. No glassmorphism, no glows, no gradients on surfaces.

## Shapes

- Cards 14px (`rounded-xl`/`--radius`), panels and dialogs 20px, controls 10px, pills and chips fully round.
- Borders are 1px hairlines. **No coloured side stripes** on cards or callouts (guarded); state is a tint, dot,
  pill or icon.
- Icons: lucide, 14 to 16px in UI, `aria-hidden` when next to a label.

## Components

Reuse these. If a pattern is needed twice, make it shared (and add it here).

| Need | Use | Where |
|---|---|---|
| Page frame | `GL_PAGE` | `src/goldline-ui.ts` |
| Page header (icon, title, subtitle, main button, figure pills, strip slot) | `PageHeader`, `HeaderStat` | `components/analyst/page-header.tsx` |
| Stock steps | `StepStrip`, `startStepNav` | `components/analyst/step-strip.tsx`, `step-pending.ts` |
| Next job when a page is done (Upload › SKU linking › Reconcile › Flags › Inventory) | `NextStep`, `nextStep`, `refreshNavBadges` | `components/analyst/next-step.tsx`, `src/goldline-flow.ts` |
| A page's checks before approving (rows, groups, TOTAL, nothing open) | `ReadyStrip`, `pageReadiness` | `components/analyst/ready-strip.tsx`, `src/review-readiness.ts` |
| End of a sales upload, in place (figures count up, then the next job) | `SalesFiledPanel` (shares `FiledIllustration`, `Tally`, `useNextAfterFiled` with `ScanFiledHost`) | `components/analyst/sales-filed.tsx`, `scan-filed.tsx` |
| An action that also changed other records, with Undo | `useChainPriceToast` (pattern: say how far it went) | `components/analyst/chain-price-toast.tsx` |
| Filter row (dots, counts, hints) | `SegmentedControl` (pass `pill` on Nichido pages: the sliding-pill look; Zoomy keeps the boxed look) | `components/analyst/segmented-control.tsx` |
| Page tabs | `UnderlineTabs`, `TabPanel` | `components/analyst/underline-tabs.tsx` |
| Dropdown | `NativeSelect`, `FilterSelect` | `components/ui/native-select.tsx`, `filter-select.tsx` |
| Searchable picker | `SearchableSelect` | `components/analyst/searchable-select.tsx` |
| Date | `DateField` | `components/analyst/date-field.tsx` |
| Explainer beside a title | `InfoTip` / `InfoPop` | `components/analyst/info-tip.tsx` |
| Hover hint on a control | `Hint` (base-ui Tooltip) | `components/analyst/goldline-combo-chart.tsx` |
| Hand-drawn chart hover | `ChartHoverCard`, `ChartColumnBand` | `components/analyst/chart-hover-card.tsx` |
| Stock per event on hover (Coop) | `EventStockTip`, `eventStockLines` | `components/analyst/event-stock-tip.tsx`, `src/pos-event-stock.ts` |
| Pagination | `PagerBar`, `usePageSize` | `components/analyst/pager-bar.tsx` |
| Dialog | `ModalShell`, `useModalExit`; base-ui `Dialog` when it needs a focus trap (Sync items, Goldline supply) | `components/analyst/modal-shell.tsx`, `@base-ui/react/dialog` |
| Toast (with Undo) | `useToasts`, `ToastStack` | `components/analyst/toast-stack.tsx` |
| Action result | `ResultChip`, `SavingChip` | `components/analyst/result-chip.tsx` |
| Row working / landing / leaving / Undo | `useLeaving` (`begin`, `land`, `remove`, `restore`), `leaveRow`, `rowWorking`, `workMinimum`, `RowProgress` | `components/analyst/leaving.ts`, `row-progress.tsx` |
| Rows gliding after a change | `useSlideUp` (local change), `useSlideOnChange` (server data), `useHeldData` + `vtName` (grids) | `components/analyst/leaving.ts` |
| Row menu (⋯) | `RowMenu` | `components/analyst/table-parts.tsx` |
| Sticky context bar | `StickyBar` | `components/analyst/sticky-bar.tsx` |
| Back trips | `ReturnLink`, `useDrillIn` | `components/analyst/back-nav.tsx` |
| Skeletons | per page, `.skel-shell` / `.skel-bone` | `components/analyst/skeletons.tsx` |

### Buttons
- **Main** (forest, 36px): the one next job on the view. **Quiet** (outline or ghost, 28px): everything else.
- Press: scale 0.97 over 150ms. Hover: a visible change and a pointer. Never `transition-all` (guarded).
- A button says what it does ("Make DS Sta Rosa 2's order", not "Submit"); while working it says so ("Saving…").

### Jobs and states in figure pills
- A **state** (Out of stock, Running low, Counts missing) is a status dot. A **job** that sums up what to do
  (Send today) is forest, the action colour, and on Inventory carries a truck icon, so it never matches a state's
  colour (owner, Dec 10: Send today and Out of stock looked alike). Per-row action chips ("Send" on a row) stay
  in their urgency colour.

### Three things that must never look alike
- **Steps** (`.gl-step`): filled colour blocks; the current one solid; hover outlines and lifts.
- **Filters** (`SegmentedControl`, clickable `HeaderStat`): raised white, outlined, a pointer; pressed = selected.
- **Figures** (plain `HeaderStat`): flat grey, no border, no hover. If it can't be clicked, it can't look clickable.

### Hover cards and hints
- A hover card **never covers what it describes**. Charts: `ChartHoverCard` beside the hovered month (guarded),
  with `ChartColumnBand` on the month; hovering a bar shows the bar's value, a point shows the point's value.
- No bare `title=""` (guarded): use `Hint`, `InfoTip`, or a hover card. Phones can't hover, so anything essential
  is also on the page.

### Empty and loading states
- Every route has a skeleton that matches the page side by side (`.skel-*`, appears after 180ms).
- An empty chart still looks like its chart (ghost axes and bars) with one line on why ("Not enough history yet").
- An empty list says what would put something there, and offers that action.

## Motion

| What | Value |
|---|---|
| Ease (all UI) | `cubic-bezier(0.23, 1, 0.32, 1)` |
| Button press | scale 0.97, 150ms |
| Hover card / popover | 150ms fade (+ scale from 0.97 for popovers) |
| Tabs indicator | 300 to 320ms, transform + width |
| Modal | backdrop 150ms; enter 180ms from scale 0.96; exit 120ms |
| Row: working | dim + sweep, at least 450ms (`WORK_MIN_MS`) |
| Row: land | result at full strength, 380ms (`LAND_MS`) |
| Row: leave | fade 180ms, fold 300ms from 100ms (`LEAVE_MS` 400); rows below glide 260ms |
| Undo return | the row unfolds or fades in; the rest make room (260ms) |
| Skeleton | appears after 180ms, sweep every 1.8s |
| Work in progress on a line | the current item's slice of the bar: a green band sweeps left to right, 1.8s ease-in-out (`.sync-line-*`); a brighter still slice under reduced motion |

Reduced motion: no movement, fades stay, Undo stays. The few attention loops (Ask Coop shine, "Happening now" ping)
stay by owner choice.

## Patterns

**Save → result → leave → toast** (owner: "I like this animation and behavior"). Any action on a row or panel:
1. *Working*: the row dims and sweeps (`begin`), the button says "Saving…"; at least 450ms so it reads.
2. *Land*: `land(keys, 'Cleared')` puts a `ResultChip` where the action was, for 380ms.
3. *Leave*: if the row no longer belongs in this view, it fades and folds while the rows below glide up.
4. *Toast*: what happened, in words with names ("Matte Beige: rejected"), with **Undo** when it is cheap and
   honest. Undo brings the row back into place (`restore` / `useSlideOnChange`), not a jump.
Never an inline grey "Saved." line, never a silent refresh, never a row that teleports.

**A switched item stays put under a filter** until the filter or search changes, so a mis-tap can be undone.

**One source per number.** A figure shown in two places comes from one function (`stockJobs`, `stockOnHand`).

**The next job is obvious.** After finishing a step, the UI points to the next one (e.g. Make PO → "Go to Orders"
with the flow strip lit), with optimistic navigation and the destination's skeleton. On Uploads, SKU linking, Reconcile and
Flags, a page whose own to-do is 0 shows `NextStep` ("Next: SKU linking · 12 to link"), counted from the drawer's
numbers (Dec 15, Justin: "if you hadn't told me, I would not know").

**Tables never scroll sideways or lose a column off the edge** (owner, Dec 15: "I don't want it to be scrollable").
Text columns wrap (a `truncate max-w-*` line in a cell sets the column's minimum width: use `w-0 min-w-full
truncate`), narrow columns share a cell, and when the table still doesn't fit its pane, or its main column would drop
under ~200px, rows stack into labelled cards, measured on the pane, not the window (`useStackWhenNarrow` in
`review-rows.tsx`). Check at 1512, 1366 and 1280 with the drawer open.

**Rails and side panels scroll inside themselves** on a short screen; their toggle stays outside the scroll box, and
flyouts are fixed to the screen so the box can't clip them.

**What you just added is on the page before you look for it** (owner, Dec 16: new uploads only showed after a manual
refresh). Draw the new item from what the browser already knows, let the server's copy take over in the same spot,
and mark it once (`data-arrived`). A streamed route's `revalidateTag` does nothing unless it runs in `after()`.

**Controls people click repeatedly stay put** (owner, Dec 16: Move stock's +N buttons jumped up after the first click,
because a preview line appeared and the centred dialog re-centred). Reserve the space of any line that comes and goes
beneath them (one status line whose text changes) and give a button whose label grows a minimum width. Measure the
control's position before and after a few clicks.

**Interaction combinations, not just the happy path:** pick then page by hand, click twice fast, Back and Forward,
deep link, filter then page 2.

## Do's and Don'ts

**Do**
- Start from `PageHeader` → strip → figures → content, and reuse the components above.
- Give every dot, pill, tile and filter a hint; name every action by its outcome.
- Show working → result → leave → toast, with Undo where honest.
- Put hover cards beside the data; keep the hovered thing visible.
- Check 1440 light, 1440 dark and 390 dark; reduced motion for anything that moves.
- Log every owner correction the same session.

**Don't** (the guarded ones fail `npm test`)
- Em or en dashes in UI text. *(guarded)*
- Native `<select>`, `<input type="date">`, `<datalist>`, `confirm()`, `alert()`, `prompt()`. *(guarded)*
- Bare `title=""` tooltips. *(guarded)*
- `transition-all`. *(guarded)*
- Coloured side-stripe borders. *(guarded)*
- A chart hover card on top of the bar or line. *(guarded)*
- Steps, filters and figures that look the same.
- Placeholder or sample numbers shown as real (Nichido has no warehouse stock; never invent supply data).
- Decorative gradients, glows, emoji, or AI-template hero sections.

## Pre-ship checklist

1. Reused shared components; nothing in the guarded list (`npx vitest run test/design-system-guard.test.ts`).
2. Page anatomy followed; main content above the fold at 1440×900; one main button.
3. Steps vs filters vs figures distinct; clickable things look clickable and nothing else does.
4. Every action: working → result → leave → toast (+ Undo where honest).
5. Hover cards beside the data; hints on every dot, pill and filter.
6. Skeleton matches the page side by side; empty states explain and offer the action.
7. Screenshots: 1440 light, 1440 dark, 390 dark; no sideways scroll; reduced motion checked.
8. Interaction combinations tried (double click, Back/Forward, filter + page 2, deep link).
9. Copy in plain words, no dashes; numbers from one source.
10. Typecheck and tests green; CHANGELOG entry with the owner's ask and the decision.
