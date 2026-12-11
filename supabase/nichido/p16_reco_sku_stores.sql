-- p16 · Reconcile link preview (Dec 1, P3 of "Not on Reconcile yet"). Additive: one read-only function.
--
-- One Watsons SKU's units per store for a month (whole-month rows, same decryption as
-- forecast_history), so hovering "Link to X" can say which Reconcile rows would change.
create or replace function public.reco_sku_stores(p_company text, p_month date, p_sku text)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $$
  with key as materialized (select private.goldline_sales_key() as k),
  d as (
    select s.store_code,
           coalesce(nullif(split_part(private.goldline_sales_open(s.amounts_enc, k.k), '|', 3), '')::integer, 0) as units
    from sales s cross join key k
    where s.company_id = p_company
      and btrim(s.sku_code) = btrim(p_sku)
      and s.period_start = date_trunc('month', p_month)::date
      and s.period_end = (date_trunc('month', p_month) + interval '1 month - 1 day')::date
  )
  select coalesce(jsonb_object_agg(store_code, units), '{}'::jsonb)
  from (select store_code, sum(units)::int as units from d group by store_code having sum(units) <> 0) x;
$$;
revoke all on function public.reco_sku_stores(text, date, text) from public, anon, authenticated;
grant execute on function public.reco_sku_stores(text, date, text) to service_role;
