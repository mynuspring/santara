-- Seed data for Santara Bakehouse: the menu and the next bake days.
-- Menu confirmed by the owner on 22 Dec 2026.
-- Safe to re-run: items and bake days that already exist are left alone, so
-- photos, prices and wording changed in the admin panel are never overwritten.

insert into public.product (slug, name, category, sort) values
  ('banana-butter-loaf',            'Banana Butter Loaf',              'fresh',   1),
  ('chocolate-banana-loaf',         'Chocolate Banana Loaf',           'fresh',   2),
  ('cempedak-loaf',                 'Cempedak Loaf',                   'fresh',   3),
  ('santara-trio',                  'Santara Trio',                    'fresh',   4),
  ('pandan-coconut-bun',            'Pandan Coconut Bun',              'fresh',   5),
  ('pandan-chiffon-cake',           'Pandan Chiffon Cake',             'fresh',   6),
  ('peanut-mochi',                  'Peanut Mochi',                    'fresh',   7),
  ('strawberry-rosella-jam',        'Strawberry Rosella Jam',          'spreads', 1),
  ('black-sesame-gula-melaka-spread', 'Black Sesame Gula Melaka Spread', 'spreads', 2),
  ('mamas-pineapple-tarts',         'Mama''s Pineapple Tarts',         'snacks',  1),
  ('onde-onde-gems',                'Onde Onde Gems',                  'snacks',  2),
  ('pineapple-gems',                'Pineapple Gems',                  'snacks',  3),
  ('gula-melaka-brittles',          'Gula Melaka Brittles',            'snacks',  4),
  ('sea-salt-chocolate-cookies',    'Sea Salt Chocolate Cookies',      'snacks',  5)
on conflict (slug) do nothing;

-- Fresh bakes use the day's capacity: 2 units each, a half loaf 1. Spreads and snacks use none.
-- An empty label means the item is sold one way and needs no size wording.
insert into public.product_variant (product_id, size, label, price_cents, capacity_units, sort)
select p.id, v.size, v.label, v.price_cents, v.units, v.sort
from public.product p
join (values
  ('banana-butter-loaf',    'half',   'Half loaf',  2000, 1, 1),
  ('banana-butter-loaf',    'full',   'Full loaf',  3890, 2, 2),
  ('chocolate-banana-loaf', 'half',   'Half loaf',  2250, 1, 1),
  ('chocolate-banana-loaf', 'full',   'Full loaf',  4390, 2, 2),
  ('cempedak-loaf',         'half',   'Half loaf',  3000, 1, 1),
  ('cempedak-loaf',         'full',   'Full loaf',  5890, 2, 2),
  ('santara-trio',          'full',   'Full loaf',  4890, 2, 1),
  ('pandan-coconut-bun',    'single', '3 pieces',   1290, 2, 1),
  ('pandan-chiffon-cake',   'single', '',           1580, 2, 1),
  ('peanut-mochi',          'single', '4 pieces',   1390, 2, 1),
  ('strawberry-rosella-jam',          'single', 'Bottle', 890, 0, 1),
  ('black-sesame-gula-melaka-spread', 'single', 'Bottle', 890, 0, 1),
  ('mamas-pineapple-tarts',      'single', 'Box',  2290, 0, 1),
  ('onde-onde-gems',             'single', '',     1990, 0, 1),
  ('pineapple-gems',             'single', '',     1990, 0, 1),
  ('gula-melaka-brittles',       'single', '',     2690, 0, 1),
  ('sea-salt-chocolate-cookies', 'single', '',     2690, 0, 1)
) as v(slug, size, label, price_cents, units, sort) on v.slug = p.slug
on conflict (product_id, size) do nothing;

-- Retire the sample menu used before launch. Hidden, not deleted: early orders point at it.
update public.product set is_active = false
where slug in ('classic-banana', 'chocolate-banana', 'walnut-banana') and is_active;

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
