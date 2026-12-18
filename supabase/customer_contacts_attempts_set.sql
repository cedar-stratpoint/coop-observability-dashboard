-- RET-23: attempts set by hand. A customer_contacts row with `attempts_set` is the lead's attempts count as the team set it on
-- the Event leads page (channel 'other', no note, no outcome): a base count from that moment on, never a contact.
-- Written by src/customer-contacts-actions.ts (setAttempts), read by src/customer-contacts-data.ts. Nothing ever sends a contact.
--
-- ROLLOUT ORDER: run this in the Supabase SQL editor on Staging first, then PROD. Safe to re-run (one transaction).
-- Needs supabase/customer_contacts_outcome.sql applied first (the check below names `outcome`).
-- Until it runs, the dashboard still loads: the read falls back to the select without `attempts_set` (results still read), and
-- setting attempts says it is not set up and saves nothing.
-- After it runs: re-run supabase/coop_chat_explore.sql, then `select coop_explore_admin.reapply_all();`, so Ask Coop SQL sees the column.
-- Undo: supabase/customer_contacts_attempts_set_down.sql.

begin;

alter table public.customer_contacts add column if not exists attempts_set smallint;

alter table public.customer_contacts drop constraint if exists customer_contacts_attempts_set_check;
alter table public.customer_contacts add constraint customer_contacts_attempts_set_check
  check (attempts_set is null or (attempts_set between 0 and 20 and outcome is null));

-- RLS stays on with NO policies (customer_contacts.sql): service role only. Nothing to grant.

commit;
