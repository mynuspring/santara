-- Database tests for bag labels, bulk collected and pick-up times. Runs in a transaction and rolls back.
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
  v_order jsonb;
  v_bad text;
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

  -- Collected in bulk: paid orders only, and a second press changes nothing
  n := staff_mark_orders_collected(v_ids, v_staff);
  assert n = 2, 'two collected, got ' || n;
  assert (select count(*) from orders where id = any (v_ids) and status = 'completed' and collected_at is not null) = 2;
  assert (select status from orders where id = v_unpaid) = 'pending_payment', 'unpaid never collected';
  assert staff_mark_orders_collected(v_ids, v_staff) = 0, 'second press changes nothing';

  -- Undo returns to preparing; collected orders keep their bags and labels
  r := staff_set_bag_count(v_paid, 3, v_staff);
  assert not (r->>'ok')::boolean, 'bags fixed once collected';
  r := staff_set_order_status(v_paid, 'in_production', v_staff);
  assert (select status = 'in_production' and collected_at is null from orders where id = v_paid), 'undo';

  -- Pick-up times: whole hours inside the day's hours, copied onto the order
  v_order := jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60123451009', 'name', 'Time Test', 'view_token_hash', 'h',
    'subtotal_cents', 0, 'total_cents', 0, 'capacity_units', 1, 'items', '[]'::jsonb);
  r := create_order(v_order || '{"pickup_from": "16:00"}');
  assert (select pickup_from = '16:00' and pickup_to = '17:00' from orders where id = (r->>'order_id')::uuid), 'time saved: ' || r::text;
  r := create_order(v_order);
  assert (select pickup_from is null from orders where id = (r->>'order_id')::uuid), 'time optional in the database';
  foreach v_bad in array array['09:00', '17:00', '10:30'] loop
    r := create_order(v_order || jsonb_build_object('pickup_from', v_bad));
    assert r->>'code' = 'SLOT_UNAVAILABLE', v_bad || ': ' || r::text;
  end loop;

  raise notice 'All pick-up workflow tests passed';
end $$;

rollback;
