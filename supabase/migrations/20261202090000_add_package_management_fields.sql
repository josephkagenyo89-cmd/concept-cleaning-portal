-- Package management metadata and internal costing.
-- Existing package rows and item IDs are intentionally preserved.
alter table public.booking_engine_value_offers
  add column if not exists solution_category text,
  add column if not exists tier text;

alter table public.booking_engine_value_offers
  drop constraint if exists booking_engine_value_offers_tier_check;

alter table public.booking_engine_value_offers
  add constraint booking_engine_value_offers_tier_check
  check (tier is null or tier in ('essential', 'premium', 'ultimate'));

alter table public.booking_engine_package_items
  add column if not exists unit_cost numeric not null default 0;

create index if not exists booking_engine_value_offers_package_category_tier_idx
  on public.booking_engine_value_offers (solution_category, tier)
  where offer_type = 'package';
