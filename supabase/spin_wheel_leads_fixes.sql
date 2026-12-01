-- RET-19: lead fixes and hand-added leads. `instagram_fixed` is the corrected Instagram handle the team found for a lead; it sits beside
-- the original `instagram`, never over it (the handle in use is instagram_fixed, else instagram). `fixed_by` / `fixed_at` record who and
-- when. `added_by` is the signed-in email of whoever added a lead by hand (null for booth leads). Written by the leads server actions,
-- read by src/spin-leads.ts. It records what the team did; nothing ever sends a contact.
--
-- ROLLOUT ORDER: run this in the Supabase SQL editor on Staging first, then PROD. Safe to re-run.
-- Until it runs, the dashboard still loads (reads see these as null) and saving a fix or adding a lead says it is not set up.

alter table public.spin_wheel_leads add column if not exists instagram_fixed text;
alter table public.spin_wheel_leads add column if not exists fixed_by text;
alter table public.spin_wheel_leads add column if not exists fixed_at timestamptz;
alter table public.spin_wheel_leads add column if not exists added_by text;

alter table public.spin_wheel_leads drop constraint if exists spin_wheel_leads_instagram_fixed_check;
alter table public.spin_wheel_leads add constraint spin_wheel_leads_instagram_fixed_check
  check (instagram_fixed is null or instagram_fixed ~ '^[a-z0-9._]{1,30}$');

create index if not exists spin_wheel_leads_instagram_fixed_idx
  on public.spin_wheel_leads (instagram_fixed) where instagram_fixed is not null;

-- RLS stays on with NO policies (spin_wheel_leads.sql): service role only. Nothing to grant.
