-- p11 · review_corrections: every value a reviewer changed from what the reader saw (Nov 29).
-- Plan: knowledge/tasks/2026-11-29-review-corrections-log.md.
--
-- One row per change, written at commit (single page and batch) by src/goldline-review-corrections-data.ts:
-- counts per cell, a product written in (added_row), the store, the period ends, the BA, and a band
-- price picked away from the printed one. A recommit (after reopen) replaces the page's rows. The
-- baseline is the page's FIRST read (extractions.rows.read_original once a reopen kept it). Collected
-- for a later per-BA learning mechanism (what each BA's handwriting looks like).
--
-- Additive: a new table, nothing else. Service role only (RLS on, no policies), like review_marks.
-- Apply on Nichido Staging first; prod in its own release.

create table if not exists public.review_corrections (
  id               uuid primary key default gen_random_uuid(),
  company_id       text not null references public.companies(id) on delete cascade,
  upload_id        uuid not null references public.uploads(id) on delete cascade,
  page             integer,                     -- the form's page (1 to 5)
  form_version     text,
  store_code       text,                        -- as committed
  period_start     date,
  period_end       date,
  consultant       text,                        -- the BA on the committed form (the key for learning per BA)
  item_code        text,                        -- null = a header field
  field            text not null check (field in (
                     'stockroom', 'drawer', 'selling_area', 'delivery', 'ending_on_hand', 'added_row',
                     'store_code', 'period_start', 'period_end', 'consultant', 'band_price')),
  read_value       text,                        -- what the reader saw
  committed_value  text,                        -- what was committed
  read_confidence  numeric,                     -- the reader's own confidence for the row
  read_alt         text,                        -- the reader's alternative reading ("Drawer could be 80")
  detail           jsonb,                       -- band_price: group, written price
  reviewer         text,
  source           text not null default 'commit' check (source in ('commit', 'backfill')),
  committed_at     timestamptz not null default now()
);

create index if not exists review_corrections_upload_idx on public.review_corrections (upload_id);
create index if not exists review_corrections_ba_idx on public.review_corrections (company_id, consultant, field);

alter table public.review_corrections enable row level security;
revoke all on public.review_corrections from anon, authenticated;
