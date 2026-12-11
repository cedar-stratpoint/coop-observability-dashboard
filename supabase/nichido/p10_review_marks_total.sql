-- p10 · review_marks: a "Paper total doesn't match" kind (owner QA, Nov 29).
--
-- A committed page whose TOTAL written on the form (extractions.rows.form_total, typed by the
-- reviewer) is more than ₱1 from Coop's value of its committed counts gets ONE page-level mark
-- (item_code null, kind 'total', source 'reviewer'), with both totals in `reason`, so it shows in
-- the Flags hub. Coop sets and clears it (src/goldline-total-mark.ts). A review mark never counts
-- against the BA. Additive: widens the kind check, nothing else.
--
-- Apply on Nichido Staging first; prod in its own release.

alter table public.review_marks drop constraint if exists review_marks_kind_check;
alter table public.review_marks add constraint review_marks_kind_check
  check (kind in ('illegible', 'note', 'damage', 'column_changed', 'added_row', 'other', 'price', 'total'));
