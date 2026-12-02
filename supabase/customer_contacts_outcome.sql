-- RET-19: the Contact Result. A logged contact (customer_contacts) records what came back: liked (no reply), replied, or a wrong /
-- unfindable Instagram handle (invalid_handle). null = no reply yet. `replied` stays and is written as (outcome = 'replied') so older
-- readers keep working. Written by src/customer-contacts-actions.ts, read by src/customer-contacts-data.ts. It records what the
-- team did; nothing ever sends a contact.
--
-- ROLLOUT ORDER: run this in the Supabase SQL editor on Staging first, then PROD. Safe to re-run.
-- Needs supabase/customer_contacts_lead_keys.sql applied first (it adds `replied`).
-- Until it runs, the dashboard still loads (reads fall back to replied -> 'replied'), logging "Replied" or no result keeps working,
-- and logging "Liked" or "Wrong IG" says it is not set up.

alter table public.customer_contacts add column if not exists outcome text;

alter table public.customer_contacts drop constraint if exists customer_contacts_outcome_check;
alter table public.customer_contacts add constraint customer_contacts_outcome_check
  check (outcome is null or outcome in ('liked', 'replied', 'invalid_handle'));

-- Rows logged before this column: "they replied" becomes the 'replied' result.
update public.customer_contacts set outcome = 'replied' where replied and outcome is null;

-- RLS stays on with NO policies (customer_contacts.sql): service role only. Nothing to grant.
