-- RET-21: the Private IG contact result. A logged contact (customer_contacts) can now record that the person's Instagram account is
-- private (outcome = 'private_account'): the team sent a DM into their message requests. Like Wrong IG, it is about a handle.
-- Written by src/customer-contacts-actions.ts, read by src/customer-contacts-data.ts. It records what the team did; nothing ever sends a contact.
--
-- ROLLOUT ORDER: run this in the Supabase SQL editor on Staging first, then PROD. Safe to re-run (one transaction).
-- Needs supabase/customer_contacts_outcome.sql applied first (it adds `outcome` and the check this widens).
-- Until it runs, the dashboard still loads and every other result keeps saving; logging "Private IG" says it is not set up and saves nothing.
-- Undo: supabase/customer_contacts_outcome_private_down.sql.

begin;

alter table public.customer_contacts drop constraint if exists customer_contacts_outcome_check;
alter table public.customer_contacts add constraint customer_contacts_outcome_check
  check (outcome is null or outcome in ('liked', 'replied', 'invalid_handle', 'private_account'));

-- RLS stays on with NO policies (customer_contacts.sql): service role only. Nothing to grant.

commit;
