-- p14 · Disregard a BA flag (owner QA, Dec 1).
--
-- An admin can disregard one of Coop's checks after looking at the form ("sold out, confirmed with
-- the store"): it stops counting on the BA scorecard. It reverses the Oct 26 "no dismiss" rule for
-- one flag at a time, so it is deliberate (a confirmation with a required reason) and recorded:
-- who, when and why. "Count it again" puts it back. Coop's check runs never reopen a disregarded
-- flag; a 'withdrawn' one (a reopened page) is a different thing and keeps its meaning.
--
-- Additive: widens the flags status check and adds three nullable columns. Apply on Nichido
-- Staging first; on Nichido prod in the release, with the owner's OK.

alter table public.flags drop constraint if exists flags_status_check;
alter table public.flags add constraint flags_status_check check (status in ('open', 'resolved', 'withdrawn', 'disregarded'));

alter table public.flags add column if not exists disregarded_by text;
alter table public.flags add column if not exists disregarded_at timestamptz;
alter table public.flags add column if not exists disregard_reason text;
-- The status a disregarded flag had ('open' or 'resolved'), so "Count it again" restores it.
alter table public.flags add column if not exists disregarded_from text;
