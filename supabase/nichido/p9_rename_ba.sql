-- p9 · Rename a BA everywhere (Nov 29). Handwriting reads one BA many ways ("Vanessa Diomampo" as
-- Diampo, Dumampo, Diamampo ...) and the roster kept whichever spelling was committed first; a
-- reviewer's correction was then swapped back to it at commit. This renames a roster BA and the name
-- on every count and check saved under it, in one transaction, so the scorecard and reports follow.
-- Used by the BAs page "Fix spelling" and by a reviewer's typed name at commit.
--
-- Additive: one function. Apply on Nichido Staging first; on Nichido prod in the release, with the
-- owner's OK.

create or replace function public.rename_ba(
  p_company text,
  p_from    text,
  p_to      text
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id     uuid;
  v_to     text := regexp_replace(btrim(coalesce(p_to, '')), '\s+', ' ', 'g');
  v_counts integer;
  v_checks integer;
begin
  if length(v_to) < 2 or length(v_to) > 80 then raise exception 'name_invalid' using errcode = 'P0001'; end if;
  select id into v_id from bas where company_id = p_company and name = p_from for update;
  if v_id is null then raise exception 'ba_not_found' using errcode = 'P0002'; end if;
  if exists (
    select 1 from bas
    where company_id = p_company and id <> v_id
      and lower(regexp_replace(replace(name, '.', ' '), '\s+', ' ', 'g')) = lower(regexp_replace(replace(v_to, '.', ' '), '\s+', ' ', 'g'))
  ) then
    raise exception 'ba_exists' using errcode = 'P0001';
  end if;

  update bas set name = v_to where id = v_id;
  update inventory set consultant = v_to where company_id = p_company and consultant = p_from;
  get diagnostics v_counts = row_count;
  update flags set consultant = v_to where company_id = p_company and consultant = p_from;
  get diagnostics v_checks = row_count;
  return jsonb_build_object('name', v_to, 'counts', v_counts, 'checks', v_checks);
end;
$$;

revoke all on function public.rename_ba(text, text, text) from public, anon, authenticated;
grant execute on function public.rename_ba(text, text, text) to service_role;
