-- p15 · Reconcile "Not on Reconcile yet" (owner QA, Dec 1). Additive: one read-only function.
--
-- Watsons SKUs that sold in a month but aren't linked to any product, with their units and the
-- number of stores, for the whole company or some stores. Reconcile only rows products, so these
-- sales can't show there until someone links them; this lists them, largest first, next to a
-- Link button. Same month rule as forecast_history (whole-month rows only), same decryption.
create or replace function public.reco_unlinked_skus(p_company text, p_month date, p_stores text[] default null)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $$
  with linked as (
    select distinct btrim(sku_code) as sku_code from products
    where company_id = p_company and nullif(btrim(sku_code), '') is not null
  ),
  key as materialized (select private.goldline_sales_key() as k),
  d as materialized (
    select s.store_code, s.sku_code,
           coalesce(nullif(split_part(private.goldline_sales_open(s.amounts_enc, k.k), '|', 3), '')::integer, 0) as units
    from sales s cross join key k
    where s.company_id = p_company
      and (p_stores is null or s.store_code = any(p_stores))
      and s.period_start = date_trunc('month', p_month)::date
      and s.period_end = (date_trunc('month', p_month) + interval '1 month - 1 day')::date
  ),
  un as (
    select d.sku_code, sum(d.units)::bigint as units, count(distinct d.store_code) filter (where d.units <> 0)::int as stores
    from d left join linked l on l.sku_code = d.sku_code
    where l.sku_code is null
    group by d.sku_code
    having sum(d.units) > 0
  )
  select jsonb_build_object(
    'units', (select coalesce(sum(units), 0) from d),
    'skus', coalesce((select jsonb_agg(jsonb_build_object('sku', sku_code, 'units', units, 'stores', stores) order by units desc, sku_code) from un), '[]'::jsonb)
  );
$$;
revoke all on function public.reco_unlinked_skus(text, date, text[]) from public, anon, authenticated;
grant execute on function public.reco_unlinked_skus(text, date, text[]) to service_role;
