-- Seed data for Santara Bakehouse.
-- PLACEHOLDER MENU: names and prices below are stand-ins until the owner confirms the real menu.
-- Safe to re-run: products upsert on slug, bake days skip dates that already exist.

insert into public.product (slug, name, short_desc, description, ingredients, allergens, sort) values
  ('classic-banana', 'Classic Banana Cake',
   'Soft, buttery and full of ripe banana.',
   'Our everyday banana cake, baked the morning you collect it.',
   'Ripe bananas, butter, eggs, flour, brown sugar, vanilla',
   array['egg', 'dairy', 'gluten'], 1),
  ('chocolate-banana', 'Chocolate Banana Cake',
   'Banana cake with a generous chocolate layer.',
   'Classic banana sponge with chocolate folded through and on top.',
   'Ripe bananas, butter, eggs, flour, brown sugar, chocolate',
   array['egg', 'dairy', 'gluten', 'soy'], 2),
  ('walnut-banana', 'Walnut Banana Cake',
   'Toasted walnuts and brown butter.',
   'Brown butter banana cake with toasted walnuts.',
   'Ripe bananas, brown butter, eggs, flour, brown sugar, walnuts',
   array['egg', 'dairy', 'gluten', 'tree nuts'], 3)
on conflict (slug) do update
  set name = excluded.name, short_desc = excluded.short_desc, description = excluded.description,
      ingredients = excluded.ingredients, allergens = excluded.allergens, sort = excluded.sort;

-- Full box = 2 capacity units, half box = 1.
insert into public.product_variant (product_id, size, label, price_cents, capacity_units, cut_options, sort)
select p.id, v.size, v.label, v.price_cents, v.units, v.cuts, v.sort
from public.product p
join (values
  ('classic-banana',   'full', 'Full box (8 x 8 in)', 6800, 2, array['16 pieces', '9 pieces', 'Uncut'], 1),
  ('classic-banana',   'half', 'Half box (4 x 8 in)', 3600, 1, array[]::text[], 2),
  ('chocolate-banana', 'full', 'Full box (8 x 8 in)', 7800, 2, array['16 pieces', '9 pieces', 'Uncut'], 1),
  ('chocolate-banana', 'half', 'Half box (4 x 8 in)', 4200, 1, array[]::text[], 2),
  ('walnut-banana',    'full', 'Full box (8 x 8 in)', 8500, 2, array['16 pieces', '9 pieces', 'Uncut'], 1),
  ('walnut-banana',    'half', 'Half box (4 x 8 in)', 4600, 1, array[]::text[], 2)
) as v(slug, size, label, price_cents, units, cuts, sort) on v.slug = p.slug
on conflict (product_id, size) do update
  set label = excluded.label, price_cents = excluded.price_cents,
      capacity_units = excluded.capacity_units, cut_options = excluded.cut_options, sort = excluded.sort;

insert into public.product_option (product_id, option_group, code, label, description, sort)
select p.id, 'chocolate', o.code, o.label, o.descr, o.sort
from public.product p
join (values
  ('chocolate-banana', 'milk', 'Milk chocolate', 'Sweeter and creamy', 1),
  ('chocolate-banana', 'dark', 'Dark chocolate', 'Less sweet, 70% cocoa', 2)
) as o(slug, code, label, descr, sort) on o.slug = p.slug
on conflict (product_id, option_group, code) do nothing;

-- The next 6 Fridays, Saturdays and Sundays (outlet pick-up days).
-- Capacity (1,000 units = 500 cakes), cut-off (11:59pm MYT the day before) and
-- pick-up hours (10am to 5pm) come from settings via the bake_day trigger.
insert into public.bake_day (date, status)
select d::date, 'open'
from generate_series(
  (now() at time zone 'Asia/Kuala_Lumpur')::date + 1,
  (now() at time zone 'Asia/Kuala_Lumpur')::date + 30,
  interval '1 day'
) as d
where extract(isodow from d) in (5, 6, 7)
order by d
limit 6
on conflict (date) do nothing;
