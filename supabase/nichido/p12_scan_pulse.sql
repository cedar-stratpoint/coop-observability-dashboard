-- p12 · scan_pulse: the one-tap "How did this scan go?" on the Scan filed card (Nov 30).
-- Peak-end plan P4: the only direct measure of how a scan felt to review. One answer per
-- reviewer per scan drop (the upload's root batch); a second tap changes it. Additive only.
-- Apply to Nichido Staging first; prod later in the release pass.

create table if not exists public.scan_pulse (
  id          uuid primary key default gen_random_uuid(),
  company_id  text not null references public.companies(id) on delete cascade,
  drop_id     uuid not null,                 -- the scan's root upload batch (parent of split forms)
  reviewer    text not null,                 -- signed-in email
  answer      text not null check (answer in ('smooth', 'okay', 'rough')),
  pages       integer,                       -- the scan's size when answered, for context
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, drop_id, reviewer)
);
create index if not exists scan_pulse_company_idx on public.scan_pulse (company_id, created_at desc);

alter table public.scan_pulse enable row level security;
revoke all on public.scan_pulse from anon, authenticated;
