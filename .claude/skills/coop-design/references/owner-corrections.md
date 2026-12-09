# Owner corrections log

Each entry records what shipped, what the owner had to point out, and the rule that prevents it next time. Newest first. Add an entry the same session the owner corrects something.

## Patterns behind the misses

Read these first. Most individual corrections below are one of these:

1. **Built it to work, not to be understood.** Filters, pills, letters and tiles shipped with no colour and no hint (Inventory status filter, Reco A to D, Flags tiles, flag actions). → Every choice explains itself on hover and carries a status colour.
2. **Showed data the way the machine has it.** A spreadsheet drawn cell by cell, bare letters, internal kind names, unlabelled numbers ("Off by ₱556" next to two figures). → Render for a non-technical reader first; keep the raw form one click away.
3. **Made something clickable without showing it.** PO form product rows, the TOTAL tile that didn't look editable, a ▼ that was really a datalist. → Affordance is part of the feature: hover, cue, press, and real controls.
4. **Let each route draw its own chrome.** The Reconcile switcher moved and the page flickered; Restock tabs shifted the title; the PO form borrowed the Inventory skeleton. → Sibling views share one layout; every route has its own skeleton; measure positions.
5. **Silent waits and snaps.** Reopen went silent for seconds, commit flickered to a skeleton, removed rows teleported, toasts landed off screen. → Working state in place, a visible landing, rows that leave, toasts portalled.
6. **Used the browser's defaults.** Native select, datalist, date popup, `title` tooltips, `animate-pulse`. → Coop's own components every time.
7. **Too much text, too much above the table.** The 3-line restock note, the tall Document card, the eyebrow plus paragraph headers. → One line, explainer in the ?, main content above the fold.
8. **Tested the happy path only.** #916 shipped a follow-the-pick effect that snapped a manual page turn back; I only caught it while building #918. → Test combinations: pick, then navigate by hand; double click; Back and Forward.
9. **Checked one theme.** Light mode drifted (washed-out secondary text, amber failing AA, flat cards) while dark looked fine. → Screenshot both themes, measure contrast.
10. **Reached for the AI-template look.** A coloured side stripe on a rounded card (Dec 1, OCR deck) reads as machine-made. → Signal state with tint, dot, pill or icon; if a design could be any AI page, redo it.

## Log

### 2026-12-10
- **The Count › Decide › Ship › Receive strip looked different on each page** ("make their sizes, look, and measurements consistent"): a note beside one number, widths set by the hover label, a smaller copy on Overview. → A shared control has one size everywhere (each step 10.5rem × 32px, words left-aligned), extra notes go in the hover, never a "compact" variant for one page.
- **Clicking a step froze the old page** ("smooth… the same skeleton loaders… optimistic UI"). → A click lights the step at once and the shell shows the destination's own skeleton immediately (`startStepNav`, `step-pending.ts`); two views of one page (Restock Decide ↔ Ship) switch in place with `history.pushState`, no round trip.
- **Overview looked different from the approved PDF** (Dec 9). → After building from a mockup, put each built page beside its mockup at the same width and check them before calling it done; don't trust memory of the mockup.

### 2026-12-09
- **Title + ⓘ read as lazy, not modern** (owner: "it just turned into a (i) tooltip… look like modern systems, and aesthetic"). → Shortening copy isn't hiding it in an ⓘ: page titles use `PageHeader` (icon tile, title, one short subtitle, actions, live stat pills that filter). *Pattern 6.*
- **Inventory value strip read flat** (owner: "users won't get much of value by looking at this on first glance"). → A money figure gets a split bar of what it is made of (selling / low / not moving), placed above the job tiles. *Pattern 6.*
- **Uploads header and Add files carried paragraph subheadings** (owner: "too wordy… I don't like this kind of UI"). → Title plus ⓘ; the drop zone shows each file kind with where it goes. *Pattern 6.*
- **Restock line rows toggled the working on click** (owner: "clicking the whole tile… navigate the user to the behavior of clicking this icon"). → A row's click does what its main link does (the product's year of sales); secondary detail gets its own small toggle. *Pattern 3.*
- **Restock Run filter had no colours** (owner: "color code this as well"). → Every status filter carries dots + hints and `tint`; job colours match the chips (To decide = Review blue). *Pattern 1.*
- **Restock tabs froze on the old tab while the next loaded** (owner: "a skeleton loader when switching tabs… alongside the optimistic UI"). → Search-param tabs show the clicked tab's own skeleton at once under the same header (`TabPendingContext`). *Pattern 4.*
- **Inputs and Hit or miss were paragraphs and card rows** (owner: "too wordy… understand by just looking at it"). → Lead with one big figure and one proportion bar; reasons and definitions go behind a worded guide (`GuidePop`) and hovers. *Pattern 6.*
- **"Make run again" just spun** (owner: "the user won't know what's happening"). → A consequential action asks first with real numbers, shows a working strip with what it is doing, and lands in a toast with the result; failures say nothing was saved. *Pattern 5.*
- **Filters snapped** (owner: "a smooth animation, optimistic UI instead of just snapping"). → SegmentedControl's pill slides on click (house switcher motion) before the page updates. *Pattern 5.*
- **A redesign replaced tables people already read every day** (product page plan, Dec 9: "they are already used to this and I don't want them to learn again"). → Keep a familiar table's layout, columns and position; improve it in place: the date on its own line under the label, a subtitle that explains moves into the title's ⓘ, a button's reason ("Brings the shelf to 10…") into its hover, staying visible under it on a phone where nothing hovers. *Pattern 7.*
- **A UI mockup was presented before the design skills ran** (owner: "Did you also utilize our design skills here?"). → Run Impeccable (critique: design review + detector), Emil, Taste and UI/UX Pro Max on any mockup or UI before showing it, and say what each changed; house rules win where they disagree.
- **A stale figure read as current** ("Cover 6 days" from an Oct 15 count, shown Dec 9). → Any number from a count says when it was counted, and an estimate past its own run-out date says "Likely out, since about <date>, estimated". Never let old counts look like today. *Pattern 2.*
- **A figure worked out from the counts was labelled "sales report"** (product page Sep 11 for Chill Pill while Watsons sold 0). → Every number names its real source per month; a computed number opens its math on hover or tap ("48 + 0 − 37 = 11"), and the raw source sits beside it (Inventory says / Watsons says) with pills for the state (From counts, Watsons: none recorded, Delivery may not be counted yet). *Patterns 1, 2.*
- **The chart's ⓘ was a cream paragraph bubble.** → A themed legend card: one short line per mark, each with a swatch drawn like the chart. Long explainers are lists, never a paragraph in a tooltip.
- **A cell with a figure and a quiet line under it: the figure didn't stand out** ("add highlight to 19 and 22", Restock run and Inventory mockups). → The figure a cell exists for (last year's total, on hand, sold over 3 months) is semibold in full ink; its parts or context sit underneath, smaller and muted (`Figure` in `table-parts.tsx`). Two lines of the same weight read as one block. *Pattern 2.*
- **The item code under a product name was as loud as the name's first part** ("reduce the tint or the opacity of 24/7SEPUM"). → A code under a name goes a step quieter than other muted text (`CODE` in `table-parts.tsx`: 88% of `--muted-foreground` over the card, measured 4.7:1 light and 5.4:1 dark), so the eye goes name, then figures. *Pattern 7.*
- **The PO mockup dropped the printed form's header** (TO / FROM, BA, store, code, date, module, the Shipped pill and run) to make room for the order's Received on date. → A document keeps its printed layout; a new control goes in its own strip under the header, never in place of it. *Pattern 2.*
- **The floating Ask coop button sat on top of Settings** at the foot of the drawer. → Anything pinned over the nav (a floating button, a badge) gets its room reserved in the layout it covers (the rail keeps 72px clear at the bottom), so pinned items never stack. *Pattern 9.*

### 2026-12-03
- **SKU linking read as only the written-in list** ("may be mistaken for something only this"). The Dec 1 "Written on forms" list sat above the tiles and filled a 1440x900 screen with a closed card, so nobody saw the Watsons SKU jobs below (a false floor), and the drawer count included rows the tiles didn't. → A second job on a page is one more tile or tab beside the others, with its list in the shared list area; never a full list stacked above the page's main job. *Pattern 7.*
- **The Needs you cards only reacted on their small chip** ("apply hover animations"). → A card that names one job opens it from anywhere: it lifts 2px, its border and fill take the job's colour, and its chip lights as if hovered (`group/job` in `TodoChip`); the chip stays the one focusable link. *Pattern 3.*
- **The table-fix To do chips were quiet: a neutral pill with only a small coloured dot** ("make the whole button have a color, not just a small circle dot", Von Restorff). → A job is a filled button in its job's colour (text in the page background colour, 4.5:1 in both themes), so kinds of job read apart at a glance and the odd one out stands out. Done states (Committed, Handled) stay a tinted pill, never a button. *Pattern 1.*
- **Uploads lost its Committed green and its PDF / XLS tag** when the table was simplified. → Simplifying a table keeps the cues people scan by: a done state stays green, and the file-type tag stays beside the name. Removing repetition is not removing recognition.
- **UI/UX laws audit (owner-approved, 9 of 14):** a filled job on every row is wallpaper again. → Restock's row Approve is quiet, the store header approves in bulk, and only lines that need a look get a filled Check with the reason under the name. On All forms, an FYI flag ("Year auto-corrected") must not make a card loud: count only real problems, or nearly every card turns red (first build had 495 of 511 loud). Pages a person moves between share `GL_PAGE`, and every route has its own skeleton.

### 2026-12-01
- **Cards with a thick coloured bar down the left edge** (the OCR lessons deck: a red-striped "What came back" card, striped explainer cards and takeaway lines). The owner: "Let's stop with this kind of designs. It looks AI slop." → No side-stripe accent on any card, callout, quote or takeaway, in the apps, artifacts or decks. State is a tinted surface with a full hairline border, a dot, a pill or an icon. *New pattern 10.*
- **Reconcile's headline read "179 of 33,867 pairs need a step"** ("what does pairs mean, and why is it 33k+?"). 97% of the 33,867 were "Can't tell yet" lines from stores with no scanned form, so the ratio implied 33k lines were checked. "Pairs" was never explained. → A headline ratio's denominator only counts what the numerator could have been drawn from (here, checked lines). Any coined unit ("pair") is defined on hover, with a to-scale breakdown of where the rest went. *Patterns 1, 2.*
- **The "Can't tell yet" reason chips looked dated and didn't explain themselves.** → Each reason is one rounded group (icon, name, count badge, its fix behind a hairline), and every chip and fix has a hover card: what the reason means, how many lines, what the fix opens. *Pattern 1.*
- **A page opened from Flags had no BA field, so a misread BA ("Aia Nikta Trazona") could only be committed as read; Flags showed each page's raw read, a different spelling per page.** → Every field the commit saves is visible and editable on every route into the page, not only the main one. A name shown in a list is the one the page will save (committed, else the field's default), never the reader's raw text. *Patterns 2, 8.*
- **Switching to the BA scorecard tab kept showing All flags for seconds.** The tabs are one route with `?view=`, so `loading.tsx` never ran. → Tabs that change a search param stream their content in a `<Suspense key={view}>` with that view's own skeleton; the frame renders at once. *Pattern 5.*
- **"Run checks" had no explanation and its result was a grey line nobody noticed** ("I don't know yet what this button does"). → A tooltip that says what it checks and when to use it; "Checking…" while it runs; a green ✓ result beside the button. A repeat of the "every action says what it does" rule. *Patterns 1, 5.*
- **A BA's form on the scorecard had no scan**, so nobody could confirm a flag against the paper. → Any view that judges what was written shows the scan beside it, with the pointer on the row in focus (`FormScanPane`).
- **The scorecard header read "page 2 of 1"** (the form's page number over the count of saved pages), and a period written backwards ("October-16 / October-01") was committed as Oct 1 to 16 because the page sort orders dates low to high. → Never put two different counts in one "n of m"; name each ("form page 2 · the only page saved for this period"). Written order beats a sorted copy when they disagree.
- **Opening a Watsons .xlsx on Uploads downloaded it** (it was put in the scan pane). → Every file Coop stores is viewable in Coop in a viewer made for its type (sheets get a full-width, Excel-like view with search and paging); downloading is a button, never a side effect of looking.
- **Asked for "disregard a flag".** → Anything that overrides Coop's own check gets a ModalShell confirmation with the before and after in real numbers, a required reason, who and when kept, and a way back ("Count it again").
- **The sheet tabs in the Excel viewer were plain grey pills** ("make this color coded so it is easily recognizable"). I'd left them bare because they aren't statuses. → Tabs that name things (sheets, files) are colour-coded too, with their own categorical hues (`--sheet-1..4`), not the status trio: a dot on each, the open one tinted in its colour (`SegmentedControl tint`), and the same colour as a rule over the content so the open sheet stays named. A known sheet keeps its colour across files; the hint says what Coop does with it. *Pattern 1.*
- **SKU linking sat under More with no count**, so nobody knew it needed them ("put a number on it to attract eyes and warn users"). → A page where people have decisions waiting lives in the drawer's Check group with a live count. The count only includes decisions a person has to make, and it's the same number the page's own tiles add up to. Its colour matches the stakes: red when it blocks a commit (Flags), amber when it makes other pages less accurate (SKU linking), grey for a queue (Uploads). On the phone, a page under More gets its count in the sheet and a dot on More. *Patterns 1, 5.*

### 2026-11-30
- **Products written in that aren't in the catalog couldn't be added, and the ones the reader found were silently dropped at commit** ("Liquid Eyebrow Duo", 93 pieces for pull out, ₱27,632; Caramel, Sugar Rush). The commit skipped any row without an item code. → Keep them (written_in_counts), list them on SKU Linking to link or dismiss, value them in the totals check; and a "Pulled out" mark that still counts. *Pattern 2.*
- **v1.34.12 pointers jumped a row** (Honey Waffle pointed at Caramel Swirl; Tweezer at Twissor; Black at its heading). On faint, broken rules the trace missed lines, and snapping guessed rows by spacing, turning a reader box that was half a row high into a pointer a full row off. Tested on the arced pages only. → Snap only when the lines agree with the box; never move a pointer off its box. Test on scans with faint rules too, and assert the invariant over every row. *Pattern 8.*
- **Scan pointers didn't line up on curled, arced sheets** (the top of a table sloping 6 to 7 degrees, the bottom flat). One tilt angle per page can only draw straight diagonals, and on page 25 the angle itself was wrong (-1.79 degrees on a straight sheet), so 21% of rows on the 12 most skewed sheets pointed at another row by the Ending column. → Trace the printed lines and snap to them (99% one-row bands). *Pattern 2.*
- **The scan pointer for a handwritten added row ("Caramel") pointed at the bottom of the page**, though it was written under Electric Pink. Write-ins have no position, so the box estimate counted them as lines after the last printed row. → Never point confidently at a guess: no known spot, no pointer (say so). Ask the reader where a write-in sits. *Pattern 2.* (Repo copy updated with the fix PR.)
- **"Leave without committing?" showed after only picking a band price** (the pick is saved on the server at once). The guard counted the answered flag as an unsaved change. → Ask only for browser-only edits (counts, added rows, store, period, BA). *Pattern 2 (the UI's state didn't match the real state).*
- **An answered "Use ₱150" flag vanished from Needs review** once the pick reloaded the page, so the page's flags couldn't be seen any more. → Keep handled flags listed and marked resolved on the page. *Pattern 2.*
- **The scan progress strip was look-only** (peak-end P2). Each page was a 2px bar with a browser `title`, impossible to aim at and not clickable. → Every tile links to its page, with a styled tooltip, a full-height hit area and Mac-dock magnification on hover. *Patterns 3, 6.*
- **PO form drawn as printed looked scattered** (#918). I rendered the Excel sheet cell by cell, so the keywords, indents and `'86619` codes all showed. → Default to a Clean view grouped by family, abbreviations spelled out; As printed one click away. *Pattern 2.*
- **PO rows didn't look clickable** (#917). I built two-way picking without any hover cue. → Hover fill, an underlined pin, a sliding "Show on form" chip, press scale. *Pattern 3.*
- **Manual page turn snapped back to the picked product** (introduced by me in #916, fixed in #918). → Follow the pick only; test the combination. *Pattern 8.*
- **Wanted to see the actual PO form, side by side like the inventory review** (#916). The tile grid alone didn't show where a product sits on the form. → For review screens, put the source document beside the list, linked both ways.
- **Reconcile switcher sat lower on the PO form, and every switch flickered** (#915). → Route-group layout, a sliding interruptible pill, a skeleton per view. *Pattern 4.*
- **Inventory status filter plain text; users didn't know what each filter meant; Stores restock note too long; Stores page dated** (#914). → Dots and hints in SegmentedControl; one-line note; Overview-style stat tiles. *Patterns 1, 7.*
- **Light mode looked off next to dark** (#912). → AA-measured tokens, elevation in light. *Pattern 9.*
- **Stores month picker opened the browser's menu** (#910). → NativeSelect everywhere; no raw `<select>` left. *Pattern 6.*
- **Tabs snapped; asked for modern, animated tabs.** → UnderlineTabs with a gliding indicator; Restock views share one header.
- **Pagers sat left, centre or right depending on the page.** → PagerBar everywhere, with per page.
- **Picked a price or cleared a flag: the row cut off and the rows jumped.** → useLeaving: process, fade, fold, Undo. *Pattern 5.*
- **Flags confirmation appeared at the bottom of the page.** It was `fixed` inside a transformed wrapper. → Portal to `<body>` via ToastStack. *Pattern 5.*
- **Skeletons didn't match their pages and blinked.** → Per-page skeletons, sweep, 180ms delay. *Patterns 4, 6.*
- **Reconcile had an empty band under the filters; Back from a product didn't return to Reconcile; Restock's date opened a system popup.** → Two-column control row; a named return trip; DateField.
- **Store dropdown was a 325-row scroll.** → SearchableSelect. *Pattern 6.*
- **Flags rows: wanted more colour, hover explanations on every button, and Open page landing on the product.** → Colour echoes the answering button; tooltips with consequences; `?item=&row=`. *Patterns 1, 3.*
- **Flags tiles: Justin and his dad should know what each flag means.** → A hover card with a plain sentence and a real example. *Pattern 1.*
- **Overview "View all" stretched the neighbouring chart.** → Cards hold their height; the list scrolls inside.
- **Flags mixed handled and unhandled.** → To do first, Handled one switch away, categories named for the job.
- **Login looked dated.** → Two panes, the brand side drawn in Coop's style, errors that say why.

### 2026-11-29
- **Paper TOTAL didn't look editable; the Document card was so tall the rows never showed; the version wasn't shown; the "Flag – / 3" stepper made no sense.** → A real input with a pencil and a dashed empty state; compact top (rows on screen at 1440×900); a version pill; remove controls nobody understands. *Patterns 3, 7.*
- **"Off by ₱556" beside two unlabelled numbers was confusing.** → A titled question, labelled tiles, = / ≠, one status pill, and the fixes that close the gap. *Pattern 2.*
- **The typed total was lost after commit** (only ever local state). → Anything a user types is saved, and the UI says "Saved with the page".
- **The BA field looked like a dropdown but was a datalist; the store list was squeezed to the trigger's width; the picker's search didn't take focus.** → SearchableSelect, a panel at least 20rem wide, real focus on open. *Patterns 3, 6.*
- **A committed page still looked like it needed work** ("0 of 4 resolved", red tints). → State in the UI must match the real state. *Pattern 2.*
- **Reopen silent for seconds; reaching an old year took many chevron clicks; commit flickered to a skeleton.** → "Reopening…" with a sweep; month and year grids; a "Committed" handoff card that persists across navigation. *Pattern 5.*

### 2026-11-25 to 27
- **Back from a flag's page went to Uploads.** → Return to the exact Flags view, named for it. Colour per flag kind, with a "what to do" pill.
- **The All flags list was too long and its rows heavy.** → Square tiles first, a tile opens in place, paged, compact rows.
- **Reco A to D were bare letters.** → A dot, 1 to 3 words, a count, a hover card. *Pattern 1.*
- **Too much between the pickers and the table.** → Title plus ?, one control row, one quiet line; the table starts at 674px (was 965). *Pattern 7.*
- **Filters scrolled away deep in a long list.** → StickyBar.
- **A Flag button on every row was noise.** → Show on hover or focus, keep the space.
- **Rows teleported on removal** (Glide Studio reel). → Fade the row, slide the rest up, offer Undo.

### Earlier, standing rules
- **Em and en dashes kept appearing in copy** (Oct 7). → Never in UI text; grep before committing.
- **POS should feel native** (Nov 15). → System nav and sheets, press-in feedback, 44pt targets, haptics only on outcomes.
- **Motion audit** (Oct 13). → ModalShell, reduced motion everywhere; the attention loops are kept on purpose.
