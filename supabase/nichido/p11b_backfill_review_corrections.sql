-- p11b · backfill review_corrections from pages committed before p11 (Nov 29).
--
-- Only pages that still hold their FIRST read: committed, never reopened (no `reopened`, no
-- `read_original` on the read). Their read (extractions.rows) against their committed counts
-- (inventory, by source_upload_id) gives the cell corrections; the store and BA too. Periods are
-- left out (the read keeps them as written), and a store or BA only counts when the page read one
-- (pages 2 to 5 don't print them). source = 'backfill', reviewer unknown. Rows the
-- reviewer added (no read row) aren't counted. Skips a page that already has corrections.
-- Run once per environment after p11; safe to re-run (it skips pages already logged).

with pages as (
  select e.company_id, e.upload_id, e.page, e.rows as read, u.form_version
  from public.extractions e
  join public.uploads u on u.id = e.upload_id
  where u.status = 'committed' and u.kind = 'inventory_pdf'
    and not (e.rows ? 'read_original')
    and (not (e.rows ? 'reopened') or e.rows -> 'reopened' = 'null'::jsonb)
    and not exists (select 1 from public.review_corrections rc where rc.upload_id = e.upload_id)
),
cells as (
  select p.company_id, p.upload_id, p.page, p.form_version, i.store_code, i.period_start, i.period_end, i.consultant,
         i.item_code, v.field, v.rv, v.cv, nullif(x ->> 'confidence', '')::numeric as conf, x ->> 'alt' as alt, i.created_at
  from pages p
  cross join lateral jsonb_array_elements(p.read -> 'rows') x
  join public.inventory i on i.source_upload_id = p.upload_id and i.item_code = x ->> 'item_code'
  cross join lateral (values
    ('stockroom', x ->> 'stockroom', i.stockroom::text),
    ('drawer', x ->> 'drawer', i.drawer::text),
    ('selling_area', x ->> 'selling_area', i.selling_area::text),
    ('delivery', x ->> 'delivery', i.delivery::text),
    ('ending_on_hand', x ->> 'ending_on_hand', i.ending_on_hand::text)
  ) v(field, rv, cv)
  where coalesce(x ->> 'added', 'false') <> 'true' and coalesce(v.rv, '') <> coalesce(v.cv, '')
),
heads as (
  select distinct on (p.upload_id) p.company_id, p.upload_id, p.page, p.form_version, i.store_code, i.period_start, i.period_end, i.consultant,
         nullif(trim(p.read ->> 'store_code'), '') as read_store, nullif(trim(p.read ->> 'consultant'), '') as read_ba, i.created_at
  from pages p join public.inventory i on i.source_upload_id = p.upload_id
  order by p.upload_id, i.created_at
)
insert into public.review_corrections (company_id, upload_id, page, form_version, store_code, period_start, period_end, consultant,
  item_code, field, read_value, committed_value, read_confidence, read_alt, reviewer, source, committed_at)
select company_id, upload_id, page, form_version, store_code, period_start, period_end, consultant,
       item_code, field, rv, cv, conf, alt, null, 'backfill', created_at
from cells
union all
select company_id, upload_id, page, form_version, store_code, period_start, period_end, consultant,
       null, 'store_code', read_store, store_code, null, null, null, 'backfill', created_at
from heads where read_store is not null and read_store is distinct from store_code
union all
select company_id, upload_id, page, form_version, store_code, period_start, period_end, consultant,
       null, 'consultant', read_ba, consultant, null, null, null, 'backfill', created_at
from heads where read_ba is not null and lower(regexp_replace(coalesce(read_ba, ''), '\s+', ' ', 'g')) is distinct from lower(regexp_replace(coalesce(consultant, ''), '\s+', ' ', 'g'));
