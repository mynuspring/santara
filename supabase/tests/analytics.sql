-- Database tests for analytics and refunds. Runs in a transaction and rolls back.
-- Uses dates in 2031, so nothing else in the database can fall inside the periods.
begin;

do $$
declare
  v_day uuid;
  v_full uuid; v_half uuid; v_jam uuid; v_loaf uuid;
  v_staff uuid;
  v_ids uuid[] := '{}';
  v_nos text[] := '{}';
  o record;
  r jsonb;
  t jsonb;
  x jsonb;
  a timestamptz := '2031-03-10 00:00+08';   -- a Monday
  b timestamptz := '2031-03-17 00:00+08';
  pa timestamptz := '2031-03-03 00:00+08';
begin
  insert into staff_user (email, name, role) values ('test-analytics@example.com', 'Test', 'owner') returning id into v_staff;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values ('2031-03-14', 100, now() + interval '1 day', 'open') returning id into v_day;
  select p.id into v_loaf from product p where p.slug = 'banana-butter-loaf';
  select id into v_full from product_variant where product_id = v_loaf and size = 'full';
  select id into v_half from product_variant where product_id = v_loaf and size = 'half';
  select v.id into v_jam from product_variant v join product p on p.id = v.product_id where p.slug = 'strawberry-rosella-jam';

  for o in
    select * from (values
      -- n, phone, paid at (Malaysia time), full loaves, half loaves, jars, test
      (1, '+60127770001', '2031-03-04 10:00+08', 1, 0, 0, false),  -- Aida, week before
      (2, '+60127770001', '2031-03-10 00:05+08', 1, 1, 1, false),  -- Aida returns, five past midnight on Monday
      (3, '+60127770002', '2031-03-11 09:00+08', 2, 0, 0, false),  -- Ben is new
      (4, '+60127770002', '2031-03-12 09:00+08', 0, 1, 1, false),  -- Ben again, same week
      (5, '+60127770003', '2031-03-12 20:00+08', 1, 0, 0, false),  -- Chong, cancelled below
      (6, '+60127770004', null,                  1, 0, 0, false),  -- Devi never pays
      (7, '+60127770005', '2031-03-12 21:00+08', 5, 0, 0, true),   -- test order
      (8, '+60127770006', '2031-03-09 23:59+08', 1, 0, 0, false)   -- Farid, a minute before the week starts
    ) as v(n, phone, paid, fulls, halves, jars, test) order by n
  loop
    r := create_order(jsonb_build_object(
      'bake_day_id', v_day, 'phone_e164', o.phone, 'name', 'Zz ' || o.n, 'view_token_hash', 'h', 'is_test', o.test,
      'subtotal_cents', o.fulls * 3890 + o.halves * 2000 + o.jars * 890,
      'total_cents', o.fulls * 3890 + o.halves * 2000 + o.jars * 890,
      'capacity_units', o.fulls * 2 + o.halves,
      'items', (select jsonb_agg(jsonb_build_object('variant_id', i.v, 'product_name', 'x', 'variant_label', 'x', 'size', 'full',
                  'qty', i.q, 'unit_price_cents', i.c, 'line_total_cents', i.c * i.q, 'capacity_units', 0))
                from (values (v_full, o.fulls, 3890), (v_half, o.halves, 2000), (v_jam, o.jars, 890)) i(v, q, c) where i.q > 0)));
    assert (r->>'ok')::boolean, r::text;
    v_ids := v_ids || (r->>'order_id')::uuid;
    v_nos := v_nos || (r->>'order_no');
    if o.paid is not null then
      if not o.test then
        perform mark_order_paid(r->>'order_no', 'pr_an_' || o.n || gen_random_uuid(),
          o.fulls * 3890 + o.halves * 2000 + o.jars * 890, 'MYR', case when o.n = 3 then 'fpx' else 'card' end, '{}');
      end if;
      update orders set paid_at = o.paid::timestamptz, created_at = o.paid::timestamptz where id = v_ids[o.n];
    else
      update orders set created_at = '2031-03-12 10:00+08', hold_expires_at = now() - interval '1 minute' where id = v_ids[o.n];
    end if;
  end loop;
  perform staff_set_order_status(v_ids[5], 'cancelled', v_staff, 'test');

  -- Refund rules
  assert not (staff_record_refund(v_ids[6], 100, v_staff)->>'ok')::boolean, 'unpaid order refused';
  assert not (staff_record_refund(v_ids[7], 100, v_staff)->>'ok')::boolean, 'test order refused';
  assert not (staff_record_refund(v_ids[3], 7781, v_staff)->>'ok')::boolean, 'more than the total refused';
  assert (staff_record_refund(v_ids[3], 780, v_staff)->>'ok')::boolean, 'part refund';
  assert (select status from orders where id = v_ids[3]) = 'paid', 'status unchanged by a part refund';
  assert exists (select 1 from audit_log where action = 'order.refund' and entity_id = v_ids[3]::text), 'audited';

  -- Sales: orders 2 (67.80), 3 (77.80 - 7.80) and 4 (28.90)
  t := analytics_sales(a, b, pa, a, 'day', '2031-03-10', '2031-03-16');
  x := t->'current';
  assert (x->>'sales_cents')::int = 6780 + 7000 + 2890, 'sales after refund: ' || x::text;
  assert (x->>'orders')::int = 3 and (x->>'items')::int = 3 + 2 + 2, 'orders and items: ' || x::text;
  assert (x->>'checkouts')::int = 5 and (x->>'checkouts_paid')::int = 4, 'checkouts: ' || x::text;
  assert (t->'previous'->>'sales_cents')::int = 3890 * 2, 'a minute before midnight is the week before';
  assert (t->'series'->0->>'bucket')::int = 0 and (t->'series'->0->>'sales_cents')::int = 6780, '00:05 Malaysia time is Monday';
  assert jsonb_array_length(t->'series') = 3;
  assert (t->'pickup_days'->0->>'orders')::int = 5, 'pick-up day counts every kept order: ' || (t->'pickup_days')::text;
  assert (select sum((m->>'sales_cents')::int) from jsonb_array_elements(t->'methods') m) = (x->>'sales_cents')::int, 'methods add up';
  assert (t->'cancelled'->>'orders')::int = 1 and (t->'cancelled'->>'total_cents')::int = 3890;
  assert t->'awaiting_refund'->0->>'order_no' = v_nos[5], 'cancelled order waits for its refund';
  assert (t->'refunds'->>'refunded_cents')::int = 780;
  perform staff_record_refund(v_ids[5], 3890, v_staff);
  t := analytics_sales(a, b, pa, a, 'day', '2031-03-10', '2031-03-16');
  assert jsonb_array_length(t->'awaiting_refund') = 0, 'refund recorded';

  -- Customers
  t := analytics_customers(a, b, pa, a, 'day');
  assert (t->'current'->>'new')::int = 1 and (t->'current'->>'returning')::int = 1, 'Ben new, Aida returning: ' || (t->'current')::text;
  assert (t->'current'->>'new_cents')::int + (t->'current'->>'returning_cents')::int = 6780 + 7000 + 2890, 'agrees with sales';
  assert (t->'previous'->>'new')::int = 2;
  assert (select sum((s->>'new')::int) from jsonb_array_elements(t->'series') s) = 1, 'chart agrees with the headline';
  assert t->'top'->0->>'name' = 'Zz 4', 'Ben spent the most';
  assert (select count(*) from jsonb_array_elements(t->'never_paid') n where n->>'name' = 'Zz 6') = 1, 'Devi never paid';
  assert (select count(*) from jsonb_array_elements(t->'never_paid') n where n->>'name' in ('Zz 5', 'Zz 7')) = 0, 'not cancelled or test';

  -- Products
  t := analytics_products(a, b, pa, a, 'day', v_loaf);
  assert (select sum((s->>'sales_cents')::int) from jsonb_array_elements(t->'rows') s where s->>'variant_id' is not null)
         = (t->>'net_cents')::int + (t->>'refunded_cents')::int, 'sizes add up to sales before part refunds';
  assert (select sum((s->>'sales_cents')::int) from jsonb_array_elements(t->'rows') s where s->>'variant_id' is null)
         = (t->>'net_cents')::int + (t->>'refunded_cents')::int, 'products add up too';
  select s into x from jsonb_array_elements(t->'rows') s where s->>'variant_id' = v_full::text;
  assert (x->>'qty')::int = 3 and (x->>'orders')::int = 2 and (x->>'prev_qty')::int = 2, 'full loaf: ' || x::text;
  select s into x from jsonb_array_elements(t->'rows') s where s->>'product_id' = v_loaf::text and s->>'variant_id' is null;
  assert (x->>'qty')::int = 5 and (x->>'orders')::int = 3, 'an order with both sizes counts once: ' || x::text;
  assert (t->'pairs'->0->>'orders')::int = 2, 'loaf and jam bought together twice';
  assert (select sum((s->>'qty')::int) from jsonb_array_elements(t->'item_series') s) = 5, 'item chart';

  -- A full refund takes the order out everywhere
  perform staff_record_refund(v_ids[4], 2890, v_staff);
  assert (analytics_sales_totals(a, b)->>'orders')::int = 2;
  assert (select order_count from staff_list_customers('all', null, '127770002')) = 1, 'customer list agrees';
  assert (select spent_cents from staff_list_customers('all', null, '127770002')) = 7000, 'customer list is after refunds';

  assert analytics_bucket('2032-01-01 00:00+08', '2031-11-15 00:00+08', 'month') = 2, 'months are Malaysian months';
end $$;

-- More than 1,000 orders in a period are all counted.
do $$
declare
  v_day uuid; v_customer uuid; v_variant uuid;
begin
  insert into bake_day (date, capacity_units, cutoff_at) values ('2032-03-12', 100, now()) returning id into v_day;
  insert into customer (phone_e164, name) values ('+60127779999', 'Zz many') returning id into v_customer;
  select id into v_variant from product_variant limit 1;
  with made as (
    insert into orders (order_no, view_token_hash, customer_id, bake_day_id, status, subtotal_cents, total_cents, capacity_units, paid_at)
    select 'ZZ-' || g, 'h', v_customer, v_day, 'completed', 1000, 1000, 1, '2032-03-01 00:00+08'::timestamptz + g * interval '5 minutes'
    from generate_series(1, 1500) g returning id)
  insert into order_item (order_id, variant_id, product_name_snapshot, variant_label_snapshot, size, qty, unit_price_cents, line_total_cents, capacity_units)
  select id, v_variant, 'x', 'x', 'full', 1, 1000, 1000, 1 from made;
  assert (analytics_sales_totals('2032-03-01 00:00+08', '2032-04-01 00:00+08')->>'sales_cents')::int = 1500000, '1,500 orders';
end $$;

rollback;
