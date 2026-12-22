-- Menu sections, items sold in one size, and items that don't use baking capacity.
alter table public.product
  add column category text not null default 'fresh' check (category in ('fresh', 'spreads', 'snacks'));

-- 'single' is for anything sold one way only: a bottle, a pack, a whole cake.
alter table public.product_variant drop constraint product_variant_size_check;
alter table public.product_variant
  add constraint product_variant_size_check check (size in ('full', 'half', 'bundle', 'single'));

-- Spreads and snacks take none of a day's 500 cakes, so 0 units is allowed.
alter table public.product_variant drop constraint product_variant_capacity_units_check;
alter table public.product_variant
  add constraint product_variant_capacity_units_check check (capacity_units >= 0);
alter table public.orders drop constraint orders_capacity_units_check;
alter table public.orders add constraint orders_capacity_units_check check (capacity_units >= 0);
