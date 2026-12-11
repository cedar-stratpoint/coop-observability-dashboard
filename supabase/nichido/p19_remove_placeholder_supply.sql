-- p19 · Remove the placeholder supply side (owner, 2026-12-10).
--
-- Coop tracks whether each store has enough stock to sustain itself, nothing more. The Oct 7 build seeded warehouse
-- stock, production days per line and delivery days per store as placeholders (is_sample); nobody ever entered real
-- figures and Nichido doesn't keep warehouse stock. p18 stopped placeholders from limiting anything; this removes the
-- supply side from the functions entirely:
--   • record_shipment: no warehouse check or decrement, no delivery-time estimate (arrives_on = the day it's sent;
--     the store's next count settles it, as before).
--   • cancel_shipment: allowed while the shipment is still in transit (there's no arrival estimate to wait for), and it
--     no longer adds units back to a warehouse.
--   • decide_recommendations: the over_warehouse check on an edit is gone.
-- The tables (warehouse_stock, line_lead_times, store_transit, supply_settings) stay, unused: nothing is deleted, so
-- this can be undone. Additive behaviour change only; no table changes. Re-runnable.

create or replace function public.record_shipment(
  p_company text, p_store text, p_item text, p_qty integer, p_by text, p_today date default current_date
) returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'bad_qty' using errcode = 'P0001'; end if;
  insert into shipments (company_id, store_code, item_code, qty, shipped_on, arrives_on, created_by)
  values (p_company, p_store, p_item, p_qty, p_today, p_today, p_by)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cancel_shipment(p_company text, p_id uuid, p_by text, p_today date default current_date)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  perform 1 from shipments where id = p_id and company_id = p_company and status = 'in_transit' for update;
  if not found then raise exception 'not_in_transit' using errcode = 'P0001'; end if;
  update shipments set status = 'cancelled', cancelled_by = p_by, cancelled_at = now()
   where id = p_id and company_id = p_company and status = 'in_transit';
end;
$$;

-- decide_recommendations: drop the over_warehouse block in place (the function is long; the rest stays as is).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.decide_recommendations(text,uuid[],text,integer,text,text,text[])'::regprocedure);
  if position('warehouse_stock' in d) = 0 then return; end if; -- already removed
  d := regexp_replace(
    d,
    'if p_decision = ''edited'' and exists \(\s*select 1 from recommendations r\s*left join warehouse_stock w.*?then raise exception ''over_warehouse'' using errcode = ''P0001''; end if;',
    '-- (p19: no warehouse check)',
    'g'
  );
  if position('warehouse_stock' in d) > 0 then raise exception 'p19: over_warehouse block not found'; end if;
  execute d;
end $$;
