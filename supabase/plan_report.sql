-- Business Health Report (plan vs actual): tables (BHR-01) and the write RPCs (typed lines BHR-03; close and unlock BHR-04; target edit as a new plan version BHR-05).
-- Run by hand per environment in the Supabase SQL editor. This is the only plan SQL file. The targets are loaded privately by scripts/seed-plan-from-workbook.mjs (the repo is public and holds no plan figure). Idempotent.
-- Design: knowledge/best-practices/plan-versions-and-locked-actuals.md. Money is stored in pesos.
-- RLS is ON with NO policies on every table: only the service role (Coop server-side) gets through. Never add an anon policy.
-- ONE transaction (BHR-11): psql -f and the SQL editor apply it all or nothing, so the live app never sees a dropped function before its new
-- signature exists, and a new SECURITY DEFINER function is never executable by PUBLIC before its revoke runs. Re-runnable as a whole.
begin;

-- A plan version is an append-only snapshot: a target edit inserts a new version, nothing is updated in place.
create table if not exists public.plan_versions (
  id          bigint generated always as identity primary key,
  label       text not null unique,
  reason      text,
  created_by  text,
  created_at  timestamptz not null default now(),
  meta        jsonb                              -- BHR-11: what the person typed when Coop worked the inputs out for them (see plan_edit_targets)
);

-- Targets for one version, one row per (month, metric). `value` is pesos for money, a ratio for percentages (0.65 = 65%), a plain number otherwise.
create table if not exists public.plan_targets (
  plan_version bigint not null references public.plan_versions(id) on delete restrict,
  month        date   not null,                 -- first day of the month
  metric       text   not null,
  value        numeric not null,
  note         text,
  primary key (plan_version, month, metric),
  check (month = date_trunc('month', month)::date)
);

-- Typed monthly lines (BHR-03): the workbook's input rows (overhead, COGS, fees, fulfilment, event costs, ad spends, stock bought, funding, one-time payments, ROAS). Empty until an admin types them.
create table if not exists public.plan_actuals (
  month       date not null,
  metric      text not null,
  amount_php  numeric not null,
  updated_by  text,
  updated_at  timestamptz not null default now(),
  primary key (month, metric),
  check (month = date_trunc('month', month)::date)
);

-- A closed month is a row, not a flag (BHR-04). It remembers the plan version it closed under and a snapshot of the GMV actuals,
-- because GMV is computed at read time. The version cannot be deleted while a closed month points at it.
create table if not exists public.plan_month_closes (
  month         date primary key,
  plan_version  bigint not null references public.plan_versions(id) on delete restrict,
  closed_by     text not null,
  closed_at     timestamptz not null default now(),
  gmv_snapshot  jsonb not null default '{}'::jsonb,
  check (month = date_trunc('month', month)::date)
);

-- Change log (BHR-03/04): written in the same transaction as the change, by the RPCs.
create table if not exists public.plan_actuals_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      text not null,
  month      date,
  metric     text,
  action     text not null,
  old_value  numeric,
  new_value  numeric,
  reason     text,
  meta       jsonb                               -- BHR-11: what the person typed when Coop worked this input out for them (see plan_set_actual)
);
create index if not exists plan_actuals_log_month_idx on public.plan_actuals_log (month, at desc);
-- BHR-11: the meta columns on a database that already had the tables (create table if not exists does not add a column).
alter table public.plan_versions    add column if not exists meta jsonb;
alter table public.plan_actuals_log add column if not exists meta jsonb;

alter table public.plan_versions      enable row level security;
alter table public.plan_targets       enable row level security;
alter table public.plan_actuals       enable row level security;
alter table public.plan_month_closes  enable row level security;
alter table public.plan_actuals_log   enable row level security;

-- Belt and braces on top of RLS: the anon and authenticated roles get no table privilege at all.
revoke all on public.plan_versions, public.plan_targets, public.plan_actuals, public.plan_month_closes, public.plan_actuals_log from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- BHR-03: save one typed monthly line. ONE function = ONE transaction: the change and its change-log row commit together or not at all.
-- SECURITY DEFINER and callable only by the service role: the server action (src/plan-actions.ts) re-reads the caller's memberships first.
-- Compare-and-set: the caller passes the value it last saw (p_expected, null = the cell was empty). Under a per-month advisory lock the
-- current value is compared; a different one means someone else saved first -> 'stale_value', nothing written. The lock also means a log
-- row can never carry a stale old value, however two admins interleave (BHR-04 close and unlock take the same lock).
-- p_amount null clears the cell (missing again). Only the workbook's INPUT rows are saved here: the 21 typed lines, one per sheet row (BHR-06: the itemised rows
-- salaries..rnd = rows 33-38, marketplace/website/events_cogs = rows 52-54, content_socials / other_spend = rows 69 / 70; their totals overhead, cogs and
-- content_other are computed in the app and rejected here as invalid_line), bridge_funding = row 87,
-- liability_settlement = row 88, freight_onetime = row 89, inv_purchases_paid = the stock bought rows 41 / 82, platform_fees, fulfilment, event_costs,
-- ad_marketplace, ad_website, event_marketing), in pesos, never negative, plus the optional ROAS (a multiple; workbook row 9 is an input).
-- Cash, CAC, active customers and inventory coverage are formulas in the workbook, so they are DERIVED in the app and rejected here (invalid_line).
-- opening_cash (the bank balance at the start of the first plan month; the workbook has no such cell) is the one value that may be negative and is only accepted for the first plan month; derived cash starts from it.
-- opening_inventory (workbook row 44, pesos) and opening_customers (row 120, a count) are also first-month-only and never negative; typed by an admin (the workbook's opening values are plan assumptions, BHR-06).
-- ROAS and opening cash are not required to close a month (plan_close_month counts the 21 lines), but a close locks them and an unlock logs them. CREATE OR REPLACE makes re-running this file safe. Errors are plain message codes the action maps to words.
-- BHR-10 overrides (owner design 2026-12-03): the three SYNCED GMV channels may be typed over for a month: gmv_marketplace, gmv_website, gmv_events (rows 48-50).
-- The metric id says it is an override (no extra column); the app applies it over the synced value. Same month lock, compare-and-set and log; p_amount null clears it
-- (Reset, logged 'clear'). Never negative. Computed lines (Total GMV, COGS, CM1-CM3, ad spend, overhead, EBITDA) are never typed over. Overrides never count towards a close.
-- BHR-11: p_meta (optional, a json object) is what the person typed when Coop worked this input out for them (they typed a computed actual, e.g. CM1,
-- and picked this line to absorb it): {line, side, month, value}. Stored on the log row only, never read by a rule. Postgres cannot add a parameter in
-- place, so the five-argument version is dropped first; the default keeps a five-argument call (the app before BHR-11) working.
-- BHR-15 (Syl, Dec 4 ask 5: Offline net after rent, Ditas, drivers, samples): Event costs (row 61) is broken into 4 typed lines, event_rent (booth / venue
-- rent), event_manpower (Ditas & manpower), event_drivers and event_samples (₱). They are NOT among the 21 lines that close a month: event_costs stays the
-- stored, required line, and this function keeps it equal to the 4 lines. After a save of one of them, in the same transaction and under the same lock:
-- all 4 stored -> event_costs = their sum (upserted, logged 'edit'); some but not all -> event_costs is deleted (logged 'clear': the month waits for the
-- rest); none -> event_costs is left alone (a month typed as one total keeps it). Roll-up log rows carry a reason, so History says why the total moved.
-- A month that has any of the 4 lines no longer takes event_costs typed directly ('event_costs_split'); a month with none still does (Undo / Revert of a
-- total typed before the split). Months typed before BHR-15 have no part rows, so their stored total stands and nothing changes for them.
drop function if exists public.plan_set_actual(date, text, numeric, numeric, text);
create or replace function public.plan_set_actual(p_month date, p_metric text, p_amount numeric, p_expected numeric, p_by text, p_meta jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cur numeric;
  had boolean;
  ts  timestamptz := now();
  -- Every typed input of the sheet's actual side (src/plan-sheet.ts TYPED_ROW, OVERRIDE_ROW and opening cash; test/plan-save.test.ts keeps them equal).
  line_ids constant text[] := array['salaries','rent','accounting','tech','growth_consultant','rnd','marketplace_cogs','website_cogs','events_cogs','content_socials','other_spend','platform_fees','fulfilment','event_costs','ad_marketplace','ad_website','event_marketing','roas','bridge_funding','liability_settlement','freight_onetime','inv_purchases_paid','opening_cash','opening_inventory','opening_customers','gmv_marketplace','gmv_website','gmv_events','event_rent','event_manpower','event_drivers','event_samples'];
  -- BHR-15: the 4 lines Event costs is the sum of (src/plan-compute.ts EVENT_COST_PARTS).
  event_parts constant text[] := array['event_rent','event_manpower','event_drivers','event_samples'];
  n_parts int;
  parts_sum numeric;
  ec numeric;
  ec_had boolean;
begin
  if p_metric is null or not (p_metric = any (line_ids)) then raise exception 'invalid_line'; end if;
  if p_meta is not null and jsonb_typeof(p_meta) <> 'object' then raise exception 'invalid_meta'; end if;
  if p_month is null or p_month <> date_trunc('month', p_month)::date then raise exception 'invalid_month'; end if;
  -- every line is a cost, a payment or an inflow: never negative. The one exception is the opening cash, a bank balance that can be overdrawn.
  if p_amount is not null and p_amount < 0 and p_metric <> 'opening_cash' then raise exception 'negative_cost'; end if;
  -- The opening cash is the balance at the start of the FIRST plan month, so it lives on that month only.
  if p_metric in ('opening_cash','opening_inventory','opening_customers') and p_month is distinct from (select min(month) from plan_targets) then raise exception 'invalid_line'; end if;

  perform pg_advisory_xact_lock(hashtext('plan_month:' || p_month::text));
  if exists (select 1 from plan_month_closes where month = p_month) then raise exception 'month_closed'; end if;
  -- BHR-15: once a month has any of the 4 event cost lines, its Event costs follows them and is not typed directly.
  if p_metric = 'event_costs' and exists (select 1 from plan_actuals where month = p_month and metric = any (event_parts)) then raise exception 'event_costs_split'; end if;

  select amount_php into cur from plan_actuals where month = p_month and metric = p_metric;
  had := found;
  if cur is distinct from p_expected then raise exception 'stale_value'; end if;
  if (not had and p_amount is null) or (had and cur = p_amount) then
    return jsonb_build_object('changed', false, 'amount', cur);
  end if;

  if p_amount is null then
    delete from plan_actuals where month = p_month and metric = p_metric;
  else
    insert into plan_actuals (month, metric, amount_php, updated_by, updated_at) values (p_month, p_metric, p_amount, p_by, ts)
    on conflict (month, metric) do update set amount_php = excluded.amount_php, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  insert into plan_actuals_log (at, actor, month, metric, action, old_value, new_value, meta) values (ts, p_by, p_month, p_metric, case when p_amount is null then 'clear' else 'edit' end, cur, p_amount, p_meta);

  -- BHR-15: Event costs follows its 4 lines (src/plan-compute.ts rollUpEventCosts mirrors this for the page).
  if p_metric = any (event_parts) then
    select count(*), sum(amount_php) into n_parts, parts_sum from plan_actuals where month = p_month and metric = any (event_parts);
    select amount_php into ec from plan_actuals where month = p_month and metric = 'event_costs';
    ec_had := found;
    if n_parts = 4 then
      if not ec_had or ec <> parts_sum then
        insert into plan_actuals (month, metric, amount_php, updated_by, updated_at) values (p_month, 'event_costs', parts_sum, p_by, ts)
        on conflict (month, metric) do update set amount_php = excluded.amount_php, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
        insert into plan_actuals_log (at, actor, month, metric, action, old_value, new_value, reason) values (ts, p_by, p_month, 'event_costs', 'edit', ec, parts_sum, 'Sum of the 4 event cost lines');
      end if;
    elsif n_parts > 0 and ec_had then
      delete from plan_actuals where month = p_month and metric = 'event_costs';
      insert into plan_actuals_log (at, actor, month, metric, action, old_value, new_value, reason) values (ts, p_by, p_month, 'event_costs', 'clear', ec, null, 'Waiting for all 4 event cost lines');
    end if;
  end if;
  return jsonb_build_object('changed', true, 'amount', p_amount, 'updated_at', ts);
end;
$$;
revoke all on function public.plan_set_actual(date, text, numeric, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.plan_set_actual(date, text, numeric, numeric, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- BHR-04: close a month, and unlock it with a reason. Same rules as plan_set_actual: one function = one transaction, the same per-month
-- advisory lock (so a close, an unlock and an edit of one month never interleave and no log row carries a stale value), service role only.
-- p_gmv is the month's GMV actuals the server action computed at close time ({gmv_events: {value, state}, ...}); it is stored with the close so
-- a closed month reads its GMV from the snapshot, never live. Closing needs all 21 typed lines (the itemised rows, never their totals) to hold a value (a typed 0 counts). A re-close takes a
-- new snapshot and records the plan version current THEN. A close also needs every earlier plan month closed first ('earlier_month_open') and the month to be over (Manila) and all three GMV channels complete in p_gmv ('month_not_over', 'gmv_incomplete'). The month's lines are locked because plan_set_actual rejects a closed month.
create or replace function public.plan_close_month(p_month date, p_by text, p_gmv jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v bigint;
  n int;
  ts timestamptz := now();
begin
  if p_month is null or p_month <> date_trunc('month', p_month)::date then raise exception 'invalid_month'; end if;
  if p_gmv is null or jsonb_typeof(p_gmv) <> 'object' then raise exception 'invalid_snapshot'; end if;
  -- Close gate: the month must be OVER in Manila time (the current month and the future cannot be closed), and the snapshot the server action took must show all three
  -- GMV channels complete (state 'ok' with a number): a partial or empty channel would freeze an understated month.
  if p_month >= date_trunc('month', (now() at time zone 'Asia/Manila'))::date then raise exception 'month_not_over'; end if;
  if exists (
    select 1 from unnest(array['gmv_events','gmv_website','gmv_marketplace']) as ch
    where coalesce(p_gmv->ch->>'state', '') <> 'ok' or jsonb_typeof(p_gmv->ch->'value') is distinct from 'number'
  ) then raise exception 'gmv_incomplete'; end if;
  perform pg_advisory_xact_lock(hashtext('plan_month:' || p_month::text));
  if exists (select 1 from plan_month_closes where month = p_month) then raise exception 'already_closed'; end if;
  -- Oldest first: cash chains month to month, so no plan month before this one may still be open. Any earlier plan month is already over, so "earlier and not closed" is the whole test.
  if exists (select 1 from plan_targets t where t.month < p_month and not exists (select 1 from plan_month_closes c where c.month = t.month)) then raise exception 'earlier_month_open'; end if;
  select count(*) into n from plan_actuals
    where month = p_month and metric in ('salaries','rent','accounting','tech','growth_consultant','rnd','marketplace_cogs','website_cogs','events_cogs','content_socials','other_spend','bridge_funding','liability_settlement','freight_onetime','inv_purchases_paid','platform_fees','fulfilment','event_costs','ad_marketplace','ad_website','event_marketing');
  if n < 21 then raise exception 'month_incomplete'; end if;
  select max(id) into v from plan_versions;
  if v is null then raise exception 'no_plan_version'; end if;
  insert into plan_month_closes (month, plan_version, closed_by, closed_at, gmv_snapshot) values (p_month, v, p_by, ts, p_gmv);
  insert into plan_actuals_log (at, actor, month, action) values (ts, p_by, p_month, 'close');
  return jsonb_build_object('plan_version', v, 'closed_at', ts);
end;
$$;
revoke all on function public.plan_close_month(date, text, jsonb) from public, anon, authenticated;
grant execute on function public.plan_close_month(date, text, jsonb) to service_role;

-- Unlock needs a reason (blank is rejected). The close row is deleted and the log row written in the same transaction: if the log cannot be
-- written the month stays closed. The month then needs Close month again.
create or replace function public.plan_unlock_month(p_month date, p_reason text, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare ts timestamptz := now();
begin
  if p_reason is null or btrim(p_reason) = '' then raise exception 'reason_required'; end if;
  perform pg_advisory_xact_lock(hashtext('plan_month:' || p_month::text));
  if not exists (select 1 from plan_month_closes where month = p_month) then raise exception 'not_closed'; end if;
  insert into plan_actuals_log (at, actor, month, action, reason) values (ts, p_by, p_month, 'unlock', btrim(p_reason));
  delete from plan_month_closes where month = p_month;
  return jsonb_build_object('unlocked_at', ts);
end;
$$;
revoke all on function public.plan_unlock_month(date, text, text) from public, anon, authenticated;
grant execute on function public.plan_unlock_month(date, text, text) to service_role;


-- ---------------------------------------------------------------------------------------------------------------------------------
-- BHR-05 / BHR-10 Slice D / BHR-11: change targets as a NEW plan version. Append-only: the newest version is copied, the changed cells written, and
-- the result inserted as a new version (who, when, reason, meta). Old versions and their targets are never touched, so a closed month keeps being
-- judged against the version recorded at its close. p_changes is a json array of {month, metric, value} (pesos for money, a ratio for percentages).
-- BHR-11: the server action (src/plan-actions.ts editTargetsAction) is the only caller. It loads the newest version, applies the person's input
-- change(s), works every formula target out again with the workbook's formulas (src/plan-model.ts recomputeTargets) and sends the inputs plus every
-- target that moved, so a version always agrees with its own formulas. The client's numbers are never trusted: it sends inputs only.
-- Rules, all raised as plain codes: a reason is required; the caller must have seen the newest version (p_expected_version, else 'stale_version');
-- any sheet target may be written (target_ids = src/plan-sheet.ts SHEET_TARGET_IDS; anything else is 'unknown_target'); a monthly target must be a
-- plan month and never a closed one ('month_closed'; past open months are allowed, BHR-11); a setting (setting_ids: one value for the whole plan,
-- stored in every month) is written to every OPEN month of the new version whatever the month sent (closed months keep theirs); p_meta (optional, a
-- json object) is what the person typed when Coop worked the inputs out for them, kept on the version for History. A cell the newest version has no
-- row for is inserted. One global advisory lock serialises two editors. Postgres cannot add a parameter in place, so the four-argument version is
-- dropped first; the default keeps a four-argument call (the app before BHR-11) working.
drop function if exists public.plan_edit_targets(jsonb, text, text, bigint);
create or replace function public.plan_edit_targets(p_changes jsonb, p_reason text, p_by text, p_expected_version bigint, p_meta jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target_ids constant text[] := array['r8','roas','r10','r12','r13','r14','r16','r17','r18','r19','r20','r24','r25','r26','r28','r29','r30','r31','r33','r34','r35','r36','r37','r38','overhead','inv_purchases','r44','coverage','r46','gmv_marketplace','gmv_website','gmv_events','gmv_total','r52','r53','r54','cogs','cm1','cm1_pct','r58','platform_fees','fulfilment','event_costs','cm2','cm2_pct','r64','r65','ad_marketplace','ad_website','event_marketing','r69','r70','r71','cm3','cm3_pct','r74','ebitda','ebitda_pct','r77','r78','r81','r82','r83','r84','r85','r86','bridge_funding','liability_settlement','freight_onetime','cash','r91','r94','r95','cac','r98','r99','r100','r101','r102','r103','r105','r106','r107','r108','r109','r110','r111','customers','r114','r115','repeat_rate','aov','r120','r121','r122','r123','r124','r125'];
  setting_ids constant text[] := array['r44','coverage','r98','r99','r100','r101','r102','r105','r106','r109','repeat_rate','aov','r120'];
  cur_ver bigint;
  new_ver bigint;
  ts timestamptz := now();
  c jsonb;
  m date;
  mt text;
  val numeric;
  n int := 0;
begin
  if p_reason is null or btrim(p_reason) = '' then raise exception 'reason_required'; end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) = 0 then raise exception 'no_changes'; end if;
  if p_meta is not null and jsonb_typeof(p_meta) <> 'object' then raise exception 'invalid_meta'; end if;

  perform pg_advisory_xact_lock(hashtext('plan_versions'));
  select max(id) into cur_ver from plan_versions;
  if cur_ver is null then raise exception 'no_plan_version'; end if;
  if p_expected_version is distinct from cur_ver then raise exception 'stale_version'; end if;

  -- Validate every change before writing anything.
  for c in select * from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(c) <> 'object' or jsonb_typeof(c->'value') <> 'number' then raise exception 'invalid_change'; end if;
    mt := c->>'metric';
    val := (c->>'value')::numeric;
    begin m := (c->>'month')::date; exception when others then raise exception 'invalid_month'; end;
    if m is null or m <> date_trunc('month', m)::date then raise exception 'invalid_month'; end if;
    if mt is null or not (mt = any (target_ids)) then raise exception 'unknown_target'; end if;
    if not (mt = any (setting_ids)) then
      if not exists (select 1 from plan_targets where plan_version = cur_ver and month = m) then raise exception 'unknown_target'; end if;
      if exists (select 1 from plan_month_closes where month = m) then raise exception 'month_closed'; end if;
    end if;
    if abs(val) > 1e12 then raise exception 'invalid_change'; end if;
    n := n + 1;
  end loop;

  new_ver := nextval(pg_get_serial_sequence('public.plan_versions', 'id'));
  insert into plan_versions (id, label, reason, created_by, created_at, meta)
    overriding system value
    values (new_ver, 'v' || new_ver || ' ' || to_char(ts at time zone 'Asia/Manila', 'YYYY-MM-DD'), btrim(p_reason), p_by, ts, p_meta);
  insert into plan_targets (plan_version, month, metric, value, note)
    select new_ver, month, metric, value, note from plan_targets where plan_version = cur_ver;
  for c in select * from jsonb_array_elements(p_changes) loop
    insert into plan_targets (plan_version, month, metric, value)
      select new_ver, pm.month, c->>'metric', (c->>'value')::numeric
      from (select distinct month from plan_targets where plan_version = cur_ver) pm
      where (case when c->>'metric' = any (setting_ids) then true else pm.month = (c->>'month')::date end)
        and not exists (select 1 from plan_month_closes x where x.month = pm.month)
    on conflict (plan_version, month, metric) do update set value = excluded.value;
  end loop;
  return jsonb_build_object('plan_version', new_ver, 'changes', n, 'created_at', ts);
end;
$$;
revoke all on function public.plan_edit_targets(jsonb, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.plan_edit_targets(jsonb, text, text, bigint, jsonb) to service_role;

-- BHR-10 Slice D: what each plan version changed, for the History drawer (BHR-11: plus the version's meta, at the end: a view only gains columns at the end). One row per target cell whose value differs from the version just before
-- it (a version IS the change: who, when, why). Read-only, derived, nothing stored. security_invoker: it reads with the caller's rights, so the RLS
-- on plan_versions / plan_targets (no policies) still keeps everyone but the service role out.
create or replace view public.plan_target_changes with (security_invoker = true) as
select v.id as plan_version, v.label, v.reason, v.created_by, v.created_at, t.month, t.metric, p.value as old_value, t.value as new_value, v.meta
from public.plan_versions v
cross join lateral (select max(w.id) as id from public.plan_versions w where w.id < v.id) prev
join public.plan_targets t on t.plan_version = v.id
join public.plan_targets p on p.plan_version = prev.id and p.month = t.month and p.metric = t.metric
where p.value is distinct from t.value;
revoke all on public.plan_target_changes from public, anon, authenticated;
grant select on public.plan_target_changes to service_role;

commit;
