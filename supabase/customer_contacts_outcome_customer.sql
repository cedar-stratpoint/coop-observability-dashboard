-- RET-24: the Customer contact result. A logged contact (customer_contacts) can now record that the person already bought
-- (outcome = 'customer'): the team tags a lead who became a customer. Unlike Wrong IG and Private IG it is not about a handle, so it
-- can sit on an email, an Instagram handle or a mobile.
-- Written by src/customer-contacts-actions.ts, read by src/customer-contacts-data.ts. It records what the team did; nothing ever sends a contact.
--
-- ROLLOUT ORDER: run this in the Supabase SQL editor on Staging first, then PROD. Safe to re-run (one transaction).
-- Needs supabase/customer_contacts_outcome_private.sql applied first (this widens the check it sets).
-- Until it runs, the dashboard still loads and every other result keeps saving; logging "Customer" says it is not set up and saves nothing.
-- Undo: supabase/customer_contacts_outcome_customer_down.sql.

begin;

alter table public.customer_contacts drop constraint if exists customer_contacts_outcome_check;
alter table public.customer_contacts add constraint customer_contacts_outcome_check
  check (outcome is null or outcome in ('liked', 'replied', 'invalid_handle', 'private_account', 'customer'));

-- RLS stays on with NO policies (customer_contacts.sql): service role only. Nothing to grant.

commit;
