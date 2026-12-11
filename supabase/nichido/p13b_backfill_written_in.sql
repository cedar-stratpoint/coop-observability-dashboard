-- p13b · Recover written-in products that earlier commits dropped (owner QA, Nov 30). A committed
-- page's saved read still has its code-less written-in rows; the page's own inventory rows give the
-- store, period and BA it was committed under. The counts are the reader's (any reviewer edit to
-- them was never saved), so each entry says it was recovered. Idempotent (on conflict do nothing).
-- Run after p13. Staging first; prod in the release pass with the owner's OK.

insert into public.written_in_counts (company_id, upload_id, name, name_key, store_code, period_start, period_end, consultant,
                                      stockroom, drawer, selling_area, delivery, ending_on_hand, unit_price, created_by)
select u.company_id, u.id,
       left(trim(r->>'printed_name'), 200),
       left(trim(regexp_replace(lower(trim(r->>'printed_name')), '[^a-z0-9]+', ' ', 'g')), 120),
       inv.store_code, inv.period_start, inv.period_end, inv.consultant,
       nullif(r->>'stockroom', '')::numeric::int, nullif(r->>'drawer', '')::numeric::int, nullif(r->>'selling_area', '')::numeric::int,
       nullif(r->>'delivery', '')::numeric::int, nullif(r->>'ending_on_hand', '')::numeric::int,
       nullif(r->>'unit_price', '')::numeric,
       'recovered from the read'
  from public.uploads u
  join public.extractions e on e.upload_id = u.id and e.company_id = u.company_id
 cross join lateral jsonb_array_elements(e.rows->'rows') r
  join lateral (select store_code, period_start, period_end, consultant
                  from public.inventory i
                 where i.company_id = u.company_id and i.source_upload_id = u.id
                 limit 1) inv on true
 where u.status = 'committed'
   and coalesce(r->>'item_code', '') = ''
   and coalesce(trim(r->>'printed_name'), '') <> ''
on conflict (company_id, upload_id, name_key) do nothing;
