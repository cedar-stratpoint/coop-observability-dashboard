-- p18 · Placeholder warehouse counts don't limit anything (owner, 2026-12-10).
--
-- Every warehouse_stock row on Nichido is still the seeded placeholder (is_sample = true, a hash of the item code,
-- 0 to 399): nobody has entered real warehouse counts. Restock was capping real suggestions to those made-up
-- numbers (Cubao's 96 mascara became 70). Until a person enters a count (which sets is_sample = false):
--   • record_shipment ships without the "not enough stock" check and leaves the placeholder as it is;
--   • cancel_shipment doesn't add units back to a placeholder;
--   • decide_recommendations doesn't refuse an edit above a placeholder (over_warehouse).
-- The app side skips the cap for placeholder rows (goldline-restock.ts warehouseLimits). A real count turns
-- every check back on for that item. Additive behaviour change only; no table changes. Re-runnable.

create or replace function public.record_shipment(
  p_company text, p_store text, p_item text, p_qty integer, p_by text, p_today date default current_date
) returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_on_hand integer;
  v_sample  boolean;
  v_days    integer;
  v_id      uuid;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
  select on_hand, is_sample into v_on_hand, v_sample from warehouse_stock where company_id = p_company and item_code = p_item for update;
  if not coalesce(v_sample, false) and (v_on_hand is null or v_on_hand < p_qty) then
    raise exception 'not_enough_stock:%', coalesce(v_on_hand, 0) using errcode = 'P0001';
  end if;
  select coalesce(
    (select transit_days from store_transit where company_id = p_company and store_code = p_store),
    (select default_transit_days from supply_settings where company_id = p_company),
    3) into v_days;
  if not coalesce(v_sample, false) then
    update warehouse_stock set on_hand = on_hand - p_qty, updated_by = p_by, updated_at = now()
     where company_id = p_company and item_code = p_item;
  end if;
  insert into shipments (company_id, store_code, item_code, qty, shipped_on, arrives_on, created_by)
  values (p_company, p_store, p_item, p_qty, p_today, p_today + v_days, p_by)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cancel_shipment(p_company text, p_id uuid, p_by text, p_today date default current_date)
returns void
language plpgsql security invoker set search_path = public
as $$
declare
  v_item text;
  v_qty  integer;
  v_arr  date;
begin
  select arrives_on into v_arr from shipments where id = p_id and company_id = p_company and status = 'in_transit' for update;
  if v_arr is null then raise exception 'not_in_transit' using errcode = 'P0001'; end if;
  if v_arr <= p_today then raise exception 'already_arrived' using errcode = 'P0001'; end if;
  update shipments set status = 'cancelled', cancelled_by = p_by, cancelled_at = now()
   where id = p_id and company_id = p_company and status = 'in_transit'
  returning item_code, qty into v_item, v_qty;
  -- A placeholder count wasn't lowered when this shipped, so it isn't raised now.
  if exists (select 1 from warehouse_stock where company_id = p_company and item_code = v_item and is_sample) then return; end if;
  insert into warehouse_stock (company_id, item_code, on_hand, updated_by)
  values (p_company, v_item, v_qty, p_by)
  on conflict (company_id, item_code) do update set on_hand = warehouse_stock.on_hand + excluded.on_hand, updated_by = p_by, updated_at = now();
end;
$$;

-- decide_recommendations: patch its over_warehouse check in place (the function is long; this keeps the rest as is).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.decide_recommendations(text,uuid[],text,integer,text,text,text[])'::regprocedure);
  if position('not coalesce(w.is_sample, false)' in d) > 0 then return; end if; -- already patched
  d := replace(d, 'p_qty > coalesce(w.on_hand, 0)', 'p_qty > coalesce(w.on_hand, 0) and not coalesce(w.is_sample, false)');
  if position('not coalesce(w.is_sample, false)' in d) = 0 then raise exception 'p18: over_warehouse check not found'; end if;
  execute d;
end $$;
