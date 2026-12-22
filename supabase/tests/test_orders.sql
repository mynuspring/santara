-- Database tests for test orders. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_day uuid;
  v_variant uuid;
  v_staff uuid;
  v_order orders%rowtype;
  v_real orders%rowtype;
  v_seq bigint;
  p jsonb;
  r jsonb;
  n int;
begin
  insert into staff_user (email, name, role) values ('test-owner@example.com', 'Test', 'owner') returning id into v_staff;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (current_date + 404, 10, now() + interval '1 day', 'open') returning id into v_day;
  select v.id into v_variant from product_variant v where v.size = 'full' limit 1;
  p := jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60128880001', 'name', 'Zzreal Buyer', 'view_token_hash', 'h',
    'subtotal_cents', 6800, 'total_cents', 6800, 'capacity_units', 2,
    'items', jsonb_build_array(jsonb_build_object(
      'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
      'qty', 1, 'unit_price_cents', 6800, 'line_total_cents', 6800, 'capacity_units', 2)));

  -- A normal order still waits for payment
  r := create_order(p);
  select * into v_real from orders where id = (r->>'order_id')::uuid;
  assert v_real.status = 'pending_payment' and not v_real.is_test and v_real.paid_at is null
    and v_real.hold_expires_at is not null and v_real.order_no like 'SNT-%', 'normal order unchanged';
  perform mark_order_paid(v_real.order_no, 'pr_test_' || gen_random_uuid(), 6800, 'MYR', 'fpx', '{}');
  select last_value into v_seq from order_no_seq;

  -- A test order with the same phone is paid at once, with its own number and customer
  r := create_order(p || jsonb_build_object('is_test', true, 'staff_id', v_staff, 'name', 'Zztest Owner'));
  select * into v_order from orders where id = (r->>'order_id')::uuid;
  assert v_order.status = 'paid' and v_order.is_test and v_order.paid_at is not null
    and v_order.hold_expires_at is null and v_order.order_no like 'TEST-%', 'test order is paid';
  assert v_order.customer_id <> v_real.customer_id, 'separate customer';
  assert (select name from customer where id = v_real.customer_id) = 'Zzreal Buyer', 'real customer not renamed';
  assert (select last_value from order_no_seq) = v_seq, 'no real order number used';
  assert not exists (select 1 from payment where order_id = v_order.id), 'no payment recorded';

  -- Not counted in capacity or customers
  assert bake_day_used_units(v_day) = 2, 'only the real order uses capacity';
  select count(*) into n from staff_list_customers('all', null, '128880001');
  assert n = 1, 'test customer is not listed';

  -- Goes through the same steps to collected
  assert staff_mark_labels_printed(array[v_order.id], v_staff) = 1;
  select count(*) into n from staff_mark_orders_ready(array[v_order.id], v_staff);
  assert n = 1, 'marked ready';
  r := staff_set_order_status(v_order.id, 'completed', v_staff);
  assert (r->>'ok')::boolean, 'collected';

  -- Deleting: never a real order, even when asked by id
  assert staff_delete_test_orders(v_staff, v_real.id) = 0, 'real order refused';
  assert staff_delete_test_orders(v_staff) >= 1, 'test orders deleted';
  assert not exists (select 1 from orders where is_test) and not exists (select 1 from customer where is_test), 'nothing left';
  assert exists (select 1 from orders where id = v_real.id), 'real order kept';
  assert exists (select 1 from audit_log where action = 'test_order.delete' and staff_user_id = v_staff), 'audited';

  assert not has_function_privilege('anon', 'staff_delete_test_orders(uuid,uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'staff_delete_test_orders(uuid,uuid)', 'execute');

  raise notice 'All test order tests passed';
end $$;

rollback;
