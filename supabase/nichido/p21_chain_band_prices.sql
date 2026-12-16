-- p21 (Dec 16): one answer per chain for a band's price.
--
-- Justin (Dec 14): when a store sticks a discount (Cheeky Blush ₱125 → ₱99), every Watsons store sells it at ₱99,
-- so confirming it once should answer the same flag on every form of that chain. Owner (Dec 16): applies to every
-- open form of the same chain and is remembered for new scans until the paper shows a different price; the printed
-- price can be the answer too; scoped by chain (Watsons today, Robinsons later), never across chains.
--
-- One row = "for this chain, a band printed at printed_price whose paper points at paper_price is valued at price".
-- Additive only. Apply on Nichido Staging first; prod only with the release.

create table if not exists public.chain_band_prices (
  company_id       text not null references public.companies(id) on delete cascade,
  chain            text not null check (chain in ('watsons', 'robinsons')),
  band_group       text not null check (char_length(band_group) between 1 and 200),
  paper_price      numeric(10, 2) not null check (paper_price > 0),   -- the price the paper points at (written or implied)
  printed_price    numeric(10, 2) check (printed_price is null or printed_price > 0),
  price            numeric(10, 2) not null check (price > 0),         -- the answer: the paper's price or the printed one
  decided_by       text,
  decided_at       timestamptz not null default now(),
  source_upload_id uuid references public.uploads(id) on delete set null,
  primary key (company_id, chain, band_group, paper_price)
);

alter table public.chain_band_prices enable row level security;
revoke all on public.chain_band_prices from anon, authenticated;
