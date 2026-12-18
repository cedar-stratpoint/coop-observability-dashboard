-- RET-23 undo: drops the attempts_set column and its check. Refuses (and changes nothing) while any attempts_set row exists,
-- because dropping the column would turn those set-rows into plain contacts. Delete those rows first, then run this again.
-- Afterwards re-run supabase/coop_chat_explore.sql and `select coop_explore_admin.reapply_all();` so Ask Coop SQL drops the column too.

begin;

do $$
begin
  if (select count(*) from public.customer_contacts where attempts_set is not null) > 0 then
    raise exception 'Cannot undo RET-23: customer_contacts still has attempts_set rows.';
  end if;
end $$;

alter table public.customer_contacts drop constraint if exists customer_contacts_attempts_set_check;
alter table public.customer_contacts drop column if exists attempts_set;

commit;
