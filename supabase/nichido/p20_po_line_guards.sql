-- p20 · Guard purchase-order lines (Dec 10, found while writing the QA user stories).
--
-- Two ways a line could silently leave its purchase order:
--   • decide_recommendations pulled the PO line and cancelled its shipment for ANY decision, so Approve from a stale tab
--     (the line already approved and ordered in another tab) took it off the order with a normal "Approved" toast.
--     Now a line already in the asked-for state is left alone; if every asked-for line was, it raises 'already_decided'.
--     Undo, Edit to a new number and Reject still take an ordered line back off its PO, as before.
--   • cancel_shipment (Inventory's Cancel…) cancelled a shipment that a PO line points at and left the line on Orders
--     "to record". Now it refuses with 'on_po': a PO shipment is taken back on Restock (Undo), which removes both.
--     decide_recommendations deletes the PO line first, then cancels the shipment, so its own call passes the guard.
-- Function bodies only, no table changes. Re-runnable. Apply after p19.

create or replace function public.cancel_shipment(p_company text, p_id uuid, p_by text, p_today date default current_date)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  perform 1 from shipments where id = p_id and company_id = p_company and status = 'in_transit' for update;
  if not found then raise exception 'not_in_transit' using errcode = 'P0001'; end if;
  if exists (select 1 from po_lines where company_id = p_company and shipment_id = p_id) then
    raise exception 'on_po' using errcode = 'P0001';
  end if;
  update shipments set status = 'cancelled', cancelled_by = p_by, cancelled_at = now()
   where id = p_id and company_id = p_company and status = 'in_transit';
end;
$$;

create or replace function public.decide_recommendations(
  p_company text, p_ids uuid[], p_decision text, p_qty integer, p_remark text, p_by text, p_stores text[] default null
) returns integer
language plpgsql set search_path = public
as $$
declare
  v_remark text := nullif(btrim(coalesce(p_remark, '')), '');
  v_line   record;
  v_ids    uuid[];
  v_count  integer;
begin
  if p_decision not in ('approved', 'edited', 'rejected', 'pending') then raise exception 'bad_decision' using errcode = 'P0001'; end if;
  if p_decision in ('edited', 'rejected') and v_remark is null then raise exception 'remark_required' using errcode = 'P0001'; end if;
  if p_decision = 'edited' and (p_qty is null or p_qty < 0) then raise exception 'bad_qty' using errcode = 'P0001'; end if;
  if p_decision = 'edited' and coalesce(array_length(p_ids, 1), 0) <> 1 then raise exception 'edit_one' using errcode = 'P0001'; end if;

  -- Lines that would actually change. One already in the asked-for state (same decision and number) is left as is,
  -- so a stale tab can't pull it off its purchase order.
  select coalesce(array_agg(r.id), '{}') into v_ids
  from recommendations r
  where r.company_id = p_company
    and r.id = any(p_ids)
    and (p_stores is null or r.store_code = any(p_stores))
    and not (
         (p_decision = 'approved' and r.decision = 'approved' and r.final_qty = r.suggested)
      or (p_decision = 'edited'   and r.decision in ('approved', 'edited') and r.final_qty = p_qty)
      or (p_decision = 'rejected' and r.decision = 'rejected')
      or (p_decision = 'pending'  and r.decision = 'pending')
    );

  if coalesce(array_length(v_ids, 1), 0) = 0
     and exists (select 1 from recommendations r where r.company_id = p_company and r.id = any(p_ids)
                   and (p_stores is null or r.store_code = any(p_stores))) then
    raise exception 'already_decided' using errcode = 'P0001';
  end if;

  for v_line in
    select pl.* from po_lines pl
    where pl.company_id = p_company and pl.recommendation_id = any(v_ids)
      and (p_stores is null or pl.store_code = any(p_stores))
    for update
  loop
    if v_line.received_qty is not null then raise exception 'already_received' using errcode = 'P0001'; end if;
    delete from po_lines where id = v_line.id;  -- first, so cancel_shipment's on_po guard passes
    perform cancel_shipment(p_company, v_line.shipment_id, p_by, (now() at time zone 'Asia/Manila')::date);
  end loop;

  update recommendations r set
    decision   = case when p_decision = 'edited' and p_qty = r.suggested then 'approved' else p_decision end,
    final_qty  = case p_decision when 'approved' then r.suggested when 'edited' then p_qty when 'rejected' then 0 else null end,
    remark     = case when p_decision = 'pending' then null else v_remark end,
    decided_by = case when p_decision = 'pending' then null else p_by end,
    decided_at = case when p_decision = 'pending' then null else now() end
  where r.company_id = p_company
    and r.id = any(v_ids)
    and r.suggested > 0
    and r.holds = '{}'
    and (p_stores is null or r.store_code = any(p_stores));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
