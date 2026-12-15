-- UNDO of supabase/shopee_orders.sql (Shopee Gross/Net from My Orders, v1.46.0). One transaction: all or nothing.
-- Run ONLY after rolling the dashboard back below v1.46.0 (that code reads orders_periods and the view).
-- Deletes the My Orders day totals and every 'orders' import run; nothing else is touched.
begin;

-- 1. The view and the per-day table (all My Orders data).
drop view if exists public.marketplace_orders_daily;
drop table if exists public.marketplace_order_day_observations;

-- 2. The orders import runs, so the old check constraint can come back.
delete from public.import_runs where report_type = 'orders';

-- 3. report_type check without 'orders' (as before).
alter table public.import_runs drop constraint if exists import_runs_report_type_check;
alter table public.import_runs add constraint import_runs_report_type_check
  check (report_type in ('sales_overview', 'product_overview', 'traffic', 'sku_detail', 'ads'));

-- 4. One accepted file per sha for every report type again (as before).
drop index if exists public.import_runs_accepted_file_uq;
create unique index import_runs_accepted_file_uq on public.import_runs (report_type, channel, sha256)
  where status = 'accepted';

-- 5. The Sync job column.
alter table public.shopee_sync_jobs drop column if exists orders_periods;

commit;

notify pgrst, 'reload schema';
