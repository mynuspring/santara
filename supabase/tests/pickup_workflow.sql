-- Database tests for bag labels and bulk ready. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_day uuid;
  v_variant uuid;
  v_staff uuid;
  v_ids uuid[] := '{}';
  v_paid uuid;
  v_unpaid uuid;
  r jsonb;
  n int;
begin
  insert into staff_user (email, name, role) values ('test-pickup@example.com', 'Test', 'staff') returning id into v_staff;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (current_date + 402, 100, now() + interval '1 day', 'open') returning id into v_day;
  select v.id into v_variant from product_variant v where v.size = 'full' limit 1;

  for i in 1..3 loop
    r := create_order(jsonb_build_object(
      'bake_day_id', v_day, 'phone_e164', '+6012345100' || i, 'name', 'Bag Test', 'view_token_hash', 'h',
      'subtotal_cents', 6800, 'total_cents', 6800, 'capacity_units', 2,
      'items', jsonb_build_array(jsonb_build_object(
        'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
        'qty', 1, 'unit_price_cents', 6800, 'line_total_cents', 6800, 'capacity_units', 2))));
    v_ids := v_ids || (r->>'order_id')::uuid;
    if i < 3 then
      perform mark_order_paid(r->>'order_no', 'pr_bag_' || gen_random_uuid(), 6800, 'MYR', 'fpx', '{}');
    end if;
  end loop;
  v_paid := v_ids[1];
  v_unpaid := v_ids[3];

  -- Labels: paid orders move to preparing, unpaid orders are left alone
  n := staff_mark_labels_printed(v_ids, v_staff);
  assert n = 2, 'two labels, got ' || n;
  assert (select status = 'in_production' and labels_printed_at is not null from orders where id = v_paid);
  assert (select status = 'pending_payment' and labels_printed_at is null from orders where id = v_unpaid);

  -- Changing the bag count asks for new labels; the same count does not
  r := staff_set_bag_count(v_paid, 1, v_staff);
  assert (select labels_printed_at is not null from orders where id = v_paid), 'same count keeps labels';
  r := staff_set_bag_count(v_paid, 2, v_staff);
  assert (select bag_count = 2 and labels_printed_at is null from orders where id = v_paid), 'new count clears labels';
  r := staff_set_bag_count(v_paid, 0, v_staff);
  assert not (r->>'ok')::boolean, 'zero bags refused';

  -- Ready: each order is returned once, so nobody is messaged twice
  select count(*) into n from staff_mark_orders_ready(v_ids, v_staff);
  assert n = 2, 'two ready, got ' || n;
  select count(*) into n from staff_mark_orders_ready(v_ids, v_staff);
  assert n = 0, 'second press changes nothing';
  assert (select status from orders where id = v_unpaid) = 'pending_payment', 'unpaid never ready';

  -- Reprinting a ready order's label does not move it back
  perform staff_mark_labels_printed(array[v_paid], v_staff);
  assert (select status from orders where id = v_paid) = 'ready', 'reprint keeps ready';
  r := staff_set_bag_count(v_paid, 3, v_staff);
  assert not (r->>'ok')::boolean, 'bags fixed once ready';

  raise notice 'All pick-up workflow tests passed';
end $$;

rollback;
