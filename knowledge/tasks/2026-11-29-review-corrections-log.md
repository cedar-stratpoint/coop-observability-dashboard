# Review corrections log (plan, Nov 29 2026)

Owner ask: when a reviewer changes what the reader saw (handwritten counts, a band price, the date,
the store code, the BA) is it logged? The goal is a later **learning mechanism**: what each BA's
handwriting looks like, so Coop reads it better.

## Where we are (audited on Nichido prod, Nov 29)

| What changed | Kept today |
|---|---|
| Counts | Before (`extractions.rows`, the read) and after (`inventory`). No who or when. **Reopen overwrites the read** with the committed values. |
| Store, period, BA | Before (the page's read header) and after (inventory). No who or when. |
| Band price pick | On the read (`bands[].use_price`) and the committed rows (`extra.unit_price`). The price mark keeps who and when it was cleared. |
| Review marks | Who and when, created and cleared. |
| SKU decisions | Full log (`sku_decision_log`). The only real edit log. |
| `read_logs` | Reading events only. |

Recoverable now: 49 committed pages still hold their first read, giving **19 corrected cells on 14
pages**. 7 reopened pages lost theirs.

## Decisions

1. **One table, `review_corrections`** (Nichido, additive, `p11`). One row per value the reviewer
   changed at commit:
   - where: `upload_id`, `page` (form page 1 to 5), `form_version`, `store_code`, `period_start`,
     `period_end`, `consultant` (the BA on the committed form: the key for learning per BA)
   - what: `item_code` (null for a header field), `field` (`stockroom`, `drawer`, `selling_area`,
     `delivery`, `ending_on_hand`, `added_row`, `store_code`, `period_start`, `period_end`,
     `consultant`, `band_price`), `read_value`, `committed_value` (text, as seen and as saved)
   - context: `read_confidence` (the reader's own number for that row), `read_alt` (its alternative
     reading, e.g. "Selling area could be 38"), `detail` (jsonb: band group, written price)
   - who and when: `reviewer`, `committed_at`, `source` (`commit` or `backfill`)
   - RLS on, no policies: service role only, like `review_marks`.
2. **Written at every commit** (single page and batch), after the counts are saved. A recommit
   (after reopen) replaces that page's rows. A logging failure never fails the commit.
3. **The read is never lost again:** reopen keeps the first read as `read_original` on the page's
   read before it restores the committed values; the diff always compares against it.
4. **Backfill** the 49 pages that still hold their first read (`source = 'backfill'`, reviewer
   unknown). SQL in `p11b`, staging then prod with the owner's OK.
5. **Not in this build (the learning itself):** per-BA digit confusion ("this BA's 4 reads as 9"),
   per-field error rates, and feeding a short per-BA hint to the reader (like the BA roster hint).
   It needs a few hundred corrections first; this log is what collects them.

## What a row looks like

```
upload 4ec00773 · page 5 · v2 · store 854 · Aug 1 to 15 · Vanessa Diumampo
item CS0164 · drawer · read "60" → committed "80" · confidence 0.45 · alt "Drawer could be 80"
reviewer lance… · 2026-11-29 18:41
```

## Rollout

1. `p11_review_corrections.sql` on Nichido Staging; build + tests; commit a staging page and check
   its rows; reopen and recommit to check `read_original`.
2. PR to staging, then the prod release with `p11` applied on Nichido prod first (owner OK).
3. `p11b` backfill on prod (owner OK).
