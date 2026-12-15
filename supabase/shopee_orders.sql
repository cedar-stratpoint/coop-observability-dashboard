-- shopee_orders.sql: OWNED BY zoomy-observability-dashboard (Shopee Gross/Net from My Orders, src/shopee-import/orders.ts).
-- Run AFTER shopee_import.sql and shopee_sync.sql. Applied BY HAND in the archive project's SQL editor (local Docker first, then staging;
-- PROD with the co-worker's OK). Idempotent and additive. Service role only: RLS on, no policies.
-- Plan: knowledge/tasks/2026-12-10-shopee-net-on-sync-plan.md (P2, "Worker <-> dashboard contract (orders)").
--
-- A My Orders export is full of buyer data. NONE of it is stored: the importer keeps per-PH-day totals only, and the file itself is not
-- kept (no raw copy in the shopee-imports bucket). Same append-only rule as the other Shopee reports: every import is a row in import_runs,
-- its day totals are rows tagged with the import, nothing is updated or deleted, and the app reads a VIEW of the newest ACCEPTED import per
-- day. Every day of a file's period has a row (zeros included), so a later file can bring a day down to 0 orders.
-- marketplace_daily_sales (Business Insights) is NOT touched.

-- 1. import_runs accepts report_type 'orders'. The CHECK was declared inline (shopee_import.sql), so its name is Postgres's default
--    (import_runs_report_type_check); it is found by its definition rather than trusted by name, dropped, and re-added under that name.
do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.import_runs'::regclass and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%report_type%'
  loop
    execute format('alter table public.import_runs drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.import_runs add constraint import_runs_report_type_check
  check (report_type in ('sales_overview', 'product_overview', 'traffic', 'sku_detail', 'ads', 'orders'));

-- 1b. An orders file may be accepted again with the same bytes. Shopee's My Orders export has no real timestamp (docProps fixed to 2006), so
--     re-exporting an unchanged range is byte-identical; each re-export is a new accepted import and the newest wins per day (A, B, A ends on
--     A). The one-accepted-file-per-sha index therefore excludes orders; it is unchanged for every other report type.
drop index if exists public.import_runs_accepted_file_uq;
create unique index if not exists import_runs_accepted_file_uq on public.import_runs (report_type, channel, sha256)
  where status = 'accepted' and report_type <> 'orders';

-- 2. Per PH day (Order Creation Date) of one My Orders import. Money in pesos.
--    Counted orders = every order except Cancelled, Unpaid and a completed return/refund.
--    gross = Σ Product Subtotal; vouchers = Zoomy-funded (seller voucher + coin cashback by seller + seller bundle discount);
--    service_fee = Shopee's Service Fee; shipping = what Zoomy pays, max(0, estimated − rebate − buyer paid) per order;
--    net = gross − vouchers − service_fee − shipping (the payout). pending_fee_orders: counted orders whose Service Fee was still blank.
create table if not exists public.marketplace_order_day_observations (
  import_id           uuid          not null references public.import_runs (import_id),
  day                 date          not null,
  orders              integer       not null default 0,
  cancelled_orders    integer       not null default 0,
  units               integer       not null default 0,
  gross               numeric(12, 2) not null default 0,
  vouchers            numeric(12, 2) not null default 0,
  service_fee         numeric(12, 2) not null default 0,
  shipping            numeric(12, 2) not null default 0,
  net                 numeric(12, 2) not null default 0,
  pending_fee_orders  integer       not null default 0,
  primary key (import_id, day)
);

-- 3. Per day, the newest ACCEPTED import wins (the traffic pattern in shopee_weekly_reports.sql), ordered by accepted_at only: the importer never
--    sets exported_at for orders (the file has no real timestamp), and import_id breaks an exact tie.
create or replace view public.marketplace_orders_daily as
  select distinct on (o.day) o.day, o.orders, o.cancelled_orders, o.units, o.gross, o.vouchers, o.service_fee, o.shipping, o.net,
         o.pending_fee_orders, r.import_id, r.accepted_at as captured_at
  from public.marketplace_order_day_observations o
  join public.import_runs r using (import_id)
  where r.status = 'accepted' and r.channel = 'shopee' and r.report_type = 'orders'
  order by o.day, r.accepted_at desc, r.import_id desc;

alter table public.marketplace_order_day_observations enable row level security;
revoke all on public.marketplace_order_day_observations, public.marketplace_orders_daily from anon, authenticated;

-- 4. The Sync job's My Orders pieces: [{from, to}, ...] (≤ 30 days each, oldest first), computed ONCE when the job is first claimed and
--    never recomputed (midnight-safe). Null = not computed yet (or a job from before this change).
alter table public.shopee_sync_jobs add column if not exists orders_periods jsonb;

notify pgrst, 'reload schema';
