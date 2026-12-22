-- Database tests for staff order actions. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_day uuid;
  v_variant uuid;
  v_staff uuid;
  v_order uuid;
  v_order_no text;
  r jsonb;
  n int;
begin
  insert into staff_user (email, name, role) values ('test-staff@example.com', 'Test', 'staff') returning id into v_staff;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (current_date + 401, 100, now() + interval '1 day', 'open') returning id into v_day;
  select v.id into v_variant from product_variant v where v.size = 'full' limit 1;

  r := create_order(jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60123450000', 'name', 'Desk Test', 'view_token_hash', 'h',
    'subtotal_cents', 6800, 'total_cents', 6800, 'capacity_units', 2,
    'items', jsonb_build_array(jsonb_build_object(
      'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
      'qty', 1, 'unit_price_cents', 6800, 'line_total_cents', 6800, 'capacity_units', 2))));
  v_order := (r->>'order_id')::uuid;
  v_order_no := r->>'order_no';

  -- An unpaid order can't be marked collected
  r := staff_set_order_status(v_order, 'completed', v_staff);
  assert r->>'code' = 'BAD_TRANSITION', 'unpaid cannot be collected: ' || r::text;

  perform mark_order_paid(v_order_no, 'pr_staff_' || gen_random_uuid(), 6800, 'MYR', 'fpx', '{}');

  -- Orders can no longer be marked ready
  r := staff_set_order_status(v_order, 'ready', v_staff);
  assert r->>'code' = 'BAD_TRANSITION', 'ready is gone: ' || r::text;
  r := staff_set_order_status(v_order, 'in_production', v_staff);
  assert (r->>'ok')::boolean, 'preparing: ' || r::text;

  -- Collected sets collected_at; undo clears it
  r := staff_set_order_status(v_order, 'completed', v_staff, 'Rider Ali');
  assert (r->>'ok')::boolean, 'collected: ' || r::text;
  assert (select collected_at is not null from orders where id = v_order), 'collected_at set';
  r := staff_set_order_status(v_order, 'in_production', v_staff);
  assert (select collected_at is null from orders where id = v_order), 'undo clears collected_at';

  -- Every change is in order_event and audit_log
  assert (select count(*) from order_event where order_id = v_order and type = 'status_changed') = 3, 'events written';
  assert (select count(*) from audit_log where entity_id = v_order::text) = 3, 'audit written';

  -- Notes
  perform staff_add_note(v_order, v_staff, 'Customer called');
  assert exists (select 1 from order_event where order_id = v_order and type = 'note'), 'note written';

  raise notice 'All staff action tests passed';
end $$;

rollback;
