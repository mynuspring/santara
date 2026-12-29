-- Database tests for SST. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_day uuid; v_a uuid; v_b uuid; v_staff uuid;
  v_id uuid;
  r jsonb; x jsonb; t jsonb;
  a timestamptz := '2033-03-07 00:00+08';
  b timestamptz := '2033-03-14 00:00+08';
begin
  assert not exists (select 1 from product where not sst_applies), 'every product has SST by default';

  insert into staff_user (email, name, role) values ('test-sst@example.com', 'Test', 'owner') returning id into v_staff;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values ('2033-03-11', 100, now() + interval '1 day', 'open') returning id into v_day;
  select id into v_a from product_variant order by id limit 1;
  select id into v_b from product_variant order by id offset 1 limit 1;

  -- RM 100 taxed and RM 50 not taxed: RM 6 SST
  r := create_order(jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60127660001', 'name', 'Zz SST', 'view_token_hash', 'h',
    'subtotal_cents', 15000, 'sst_percent', 6, 'sst_cents', 600, 'total_cents', 15600, 'capacity_units', 2,
    'items', jsonb_build_array(
      jsonb_build_object('variant_id', v_a, 'product_name', 'Taxed', 'variant_label', 'x', 'size', 'full', 'qty', 1,
        'unit_price_cents', 10000, 'line_total_cents', 10000, 'capacity_units', 1, 'sst_applies', true),
      jsonb_build_object('variant_id', v_b, 'product_name', 'Not taxed', 'variant_label', 'x', 'size', 'full', 'qty', 1,
        'unit_price_cents', 5000, 'line_total_cents', 5000, 'capacity_units', 1, 'sst_applies', false))));
  assert (r->>'ok')::boolean, r::text;
  v_id := (r->>'order_id')::uuid;
  assert (select sst_percent = 6 and sst_cents = 600 and total_cents = 15600 from orders where id = v_id), 'SST kept on the order';
  assert (select array_agg(sst_applies order by product_name_snapshot) from order_item where order_id = v_id) = '{f,t}', 'and on its lines';

  perform mark_order_paid(r->>'order_no', 'pr_sst_' || gen_random_uuid(), 15600, 'MYR', 'fpx', '{}');
  update orders set paid_at = '2033-03-08 10:00+08' where id = v_id;
  assert (select status from orders where id = v_id) = 'paid', 'paid with the SST included';

  x := analytics_sales_totals(a, b);
  assert (x->>'sales_cents')::int = 15000 and (x->>'sst_cents')::int = 600, 'sales without SST: ' || x::text;
  assert (select spent_cents from staff_list_customers('all', null, '127660001')) = 15000, 'customer list agrees';

  -- Half refunded: half of the SST goes back too
  assert (staff_record_refund(v_id, 7800, v_staff)->>'ok')::boolean;
  x := analytics_sales_totals(a, b);
  assert (x->>'sales_cents')::int = 7500 and (x->>'sst_cents')::int = 300, 'after refund: ' || x::text;
  t := analytics_products(a, b, a - interval '7 days', a, 'day');
  assert (t->>'net_cents')::int + (t->>'refunded_cents')::int = 15000, 'product sales still add up';

  -- The full amount, SST included, can be refunded
  assert (staff_record_refund(v_id, 15600, v_staff)->>'ok')::boolean;
  assert (analytics_sales_totals(a, b)->>'orders')::int = 0;

  -- The version of the site before SST sends no SST fields
  r := create_order(jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60127660002', 'name', 'Zz old', 'view_token_hash', 'h',
    'subtotal_cents', 5000, 'total_cents', 5000, 'capacity_units', 1,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_b, 'product_name', 'x', 'variant_label', 'x', 'size', 'full',
      'qty', 1, 'unit_price_cents', 5000, 'line_total_cents', 5000, 'capacity_units', 1))));
  assert (select sst_cents = 0 and sst_percent = 0 from orders where id = (r->>'order_id')::uuid), 'no SST recorded';
end $$;

rollback;
