# Flags: To do and Handled (Nov 30)

Owner ask: the Flags page shows every flag with no split between handled and not. Justin and his
dad should see what still needs them first, the handled ones only when asked (Hick's law), with
proper categories and a modern look.

## Decisions (owner, Nov 30)

- **Handled = closed or committed.** "Once a page is reviewed and committed, it should
  automatically be counted as handled." Review answers ("Looks right", "Use ₱150") count too.
  Coop's checks are raised on committed counts, so they are handled from the start and live in
  Handled; the BA scorecard is unchanged and still counts them.
- Reader and reviewer flags on a committed page: handled by the commit. Reopen brings them back.
- Notes and form changes on pages in review: a collapsed "Worth knowing" group in To do.
- Categories by what to do: Prices to pick (blocks commit) · Counts don't add up · Stock vs POS
  sales · Hard to read · Damage and other · Worth knowing.
- No SQL: worked out on every read (`handledHow` in `src/goldline-flag-lines.ts`).

## Numbers on prod (Nov 30, before release)

1,257 flags: To do 73 (68 band prices, 5 "take a look") + 389 worth knowing; Handled 795
(623 Coop checks, the rest closed or on committed pages).

## Build

- `src/goldline-flag-lines.ts`: `handledHow` / `HANDLED_LABEL`, filter `todo` / `handled`,
  export column "Handled".
- `src/goldline-flag-hub.ts`: views, `CATEGORY`, `categoryOf`, `blocksCommit`, `todoCounts`,
  tiles keyed by kind (`?kind=mark:price`, view in `?status=handled`).
- `components/analyst/flags-hub.tsx`: To do | Handled switch (sliding marker), category rows with a
  color rail, Worth knowing collapsed, handled rows say how ("Page committed", "Price picked").
- Drawer Flags count = To do without notes, red when something blocks a commit; a `gl-flags` cache
  tag drops it when a flag is cleared, reopened, raised, or a price is picked.
- Fixed on the way: Export CSV from the hub left out closed flags (no status was sent).
