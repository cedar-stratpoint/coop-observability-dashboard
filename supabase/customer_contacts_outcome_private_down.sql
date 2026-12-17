-- RET-21 undo: restores the RET-19 three-value outcome check. Refuses (and changes nothing) while any 'private_account' row exists,
-- because the old check would reject them. Re-assign or delete those rows first, then run this again.

begin;

do $$
begin
  if (select count(*) from public.customer_contacts where outcome = 'private_account') > 0 then
    raise exception 'Cannot undo RET-21: customer_contacts still has private_account rows.';
  end if;
end $$;

alter table public.customer_contacts drop constraint if exists customer_contacts_outcome_check;
alter table public.customer_contacts add constraint customer_contacts_outcome_check
  check (outcome is null or outcome in ('liked', 'replied', 'invalid_handle'));

commit;
