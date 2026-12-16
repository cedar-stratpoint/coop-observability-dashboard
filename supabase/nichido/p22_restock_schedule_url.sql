-- p22 · The scheduled Restock suggestions reach their own address (Dec 16).
--
-- p17 made the URL by swapping the path at the END of the pump's read-page URL. The stored URL also carries a
-- query string (the deployment's access bypass), so nothing matched, the job posted to read-page, and it answered
-- 400 "uploadId and company are required.": no suggestions for Dec 16 to 31. The swap now keeps whatever follows
-- the path, and a URL it doesn't recognise raises, so the cron log shows a failure instead of "succeeded".
-- Replaces the function only; the schedule and the vault secrets stay as they are. Re-runnable.

create or replace function public.goldline_restock_schedule()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_read text;
  v_url text;
  v_secret text;
  v_sent int := 0;
  r record;
begin
  select decrypted_secret into v_read from vault.decrypted_secrets where name = 'goldline_read_page_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'goldline_pump_secret' limit 1;
  if v_read is null or v_secret is null then
    return 0; -- not wired yet; nothing to do
  end if;
  v_url := regexp_replace(v_read, '/api/goldline/read-page/?(\?.*)?$', '/api/goldline/restock-run\1');
  if v_url = v_read then
    raise exception 'goldline_read_page_url does not end in /api/goldline/read-page; restock suggestions not requested';
  end if;

  for r in select distinct company_id from public.stores where company_id is not null loop
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object('company', r.company_id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-goldline-pump-secret', v_secret),
      timeout_milliseconds := 300000
    );
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;

revoke all on function public.goldline_restock_schedule() from public, anon, authenticated;
