-- The real menu: every price as the owner gave it, and a snacks-only order on a full day.
begin;
do $$
declare
  v_got text;
  v_day uuid;
  v_jam uuid;
  r jsonb;
begin
  select string_agg(p.slug || ':' || v.size || ':' || v.price_cents || ':' || v.capacity_units, ' ' order by p.category, p.sort, v.sort)
    into v_got
  from product p join product_variant v on v.product_id = p.id
  where p.is_active and v.is_active;
  assert v_got = 'banana-butter-loaf:half:2000:1 banana-butter-loaf:full:3890:2 '
    'chocolate-banana-loaf:half:2250:1 chocolate-banana-loaf:full:4390:2 '
    'cempedak-loaf:half:3000:1 cempedak-loaf:full:5890:2 santara-trio:full:4890:2 '
    'pandan-coconut-bun:single:1290:2 pandan-chiffon-cake:single:1580:2 peanut-mochi:single:1390:2 '
    'mamas-pineapple-tarts:single:2290:0 onde-onde-gems:single:1990:0 pineapple-gems:single:1990:0 '
    'gula-melaka-brittles:single:2690:0 sea-salt-chocolate-cookies:single:2690:0 '
    'strawberry-rosella-jam:single:890:0 black-sesame-gula-melaka-spread:single:890:0', v_got;

  insert into bake_day (date, capacity_units, cutoff_at, status)
  values ('2031-03-01', 0, now() + interval '1 day', 'open') returning id into v_day;
  select v.id into v_jam from product_variant v join product p on p.id = v.product_id where p.slug = 'strawberry-rosella-jam';
  r := create_order(jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60123456789', 'name', 'Test', 'view_token_hash', 'x',
    'subtotal_cents', 890, 'total_cents', 890, 'capacity_units', 0,
    'items', jsonb_build_array(jsonb_build_object(
      'variant_id', v_jam, 'product_name', 'Jam', 'variant_label', 'Bottle', 'size', 'single',
      'qty', 1, 'unit_price_cents', 890, 'line_total_cents', 890, 'capacity_units', 0))));
  assert (r->>'ok')::boolean, r::text;
end $$;
rollback;
