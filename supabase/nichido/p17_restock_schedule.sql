-- p17 · Restock suggestions on a schedule (Dec 9 first-glance plan, D1: "Make run" becomes automatic).
--
-- On the 1st and 16th at 09:30 Manila (01:30 UTC) pg_cron asks the dashboard to make each company's
-- suggestions for the new half month. It reuses the scan pump's two vault secrets, so there is nothing
-- new to set: the URL is the pump's read-page URL with its path swapped for /api/goldline/restock-run,
-- and the same shared secret goes in x-goldline-pump-secret. No secrets in vault = no-op.
-- Requires pg_cron + pg_net + supabase_vault (present on Nichido Staging). Additive; re-runnable.

create or replace function public.goldline_restock_schedule()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
  v_sent int := 0;
  r record;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'goldline_read_page_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'goldline_pump_secret' limit 1;
  if v_url is null or v_secret is null then
    return 0; -- not wired yet; nothing to do
  end if;
  v_url := regexp_replace(v_url, '/api/goldline/read-page/?$', '/api/goldline/restock-run');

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

do $$
begin
  perform cron.unschedule('goldline-restock-run');
exception when others then
  null; -- job didn't exist yet
end $$;
select cron.schedule('goldline-restock-run', '30 1 1,16 * *', 'select public.goldline_restock_schedule();');
