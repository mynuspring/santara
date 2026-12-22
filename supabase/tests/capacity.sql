-- Database tests for capacity, cut-off and payment rules. Runs in a transaction and rolls back.
-- Usage: psql -v ON_ERROR_STOP=1 -f supabase/tests/capacity.sql
begin;

do $$
declare
  v_day uuid;
  v_variant uuid;
  r jsonb;
  v_order_no text;
  v_order2 text;
  p jsonb;
  ref1 text := 'pr_test_' || gen_random_uuid();
  ref2 text := 'pr_test_' || gen_random_uuid();
  ref3 text := 'pr_test_' || gen_random_uuid();
begin
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (current_date + 400, 2, now() + interval '1 day', 'open') returning id into v_day;
  select v.id into v_variant from product_variant v where v.size = 'full' limit 1;

  p := jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60123456789', 'name', 'Test', 'view_token_hash', 'h',
    'subtotal_cents', 6800, 'total_cents', 6800, 'capacity_units', 2,
    'items', jsonb_build_array(jsonb_build_object(
      'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
      'qty', 1, 'unit_price_cents', 6800, 'line_total_cents', 6800, 'capacity_units', 2)));

  -- Default cut-off is 11:59pm MYT the day before
  insert into bake_day (date) values (date '2030-03-01');
  assert (select cutoff_at from bake_day where date = date '2030-03-01') = timestamptz '2030-02-28 23:59:00+08',
    'default cut-off should be 11:59pm MYT the day before';
  assert (select capacity_units from bake_day where date = date '2030-03-01') = 1000, 'default capacity 1000 units';

  -- First order takes the last 2 units
  r := create_order(p);
  assert (r->>'ok')::boolean, 'first order should succeed: ' || r::text;
  v_order_no := r->>'order_no';
  assert v_order_no ~ '^SNT-\d{6}-\d{4,}$', 'order number format';

  -- Second order is refused while the first is held
  r := create_order(p);
  assert r->>'code' = 'DAY_FULL', 'second order should be DAY_FULL: ' || r::text;

  -- Wrong amount is refused and leaves the order unpaid
  r := mark_order_paid(v_order_no, ref3, 100, 'MYR', 'fpx', '{}');
  assert r->>'code' = 'AMOUNT_MISMATCH', 'amount mismatch';
  assert (select status from orders where order_no = v_order_no) = 'pending_payment';

  -- Payment is applied once, replays are ignored
  r := mark_order_paid(v_order_no, ref1, 6800, 'myr', 'fpx', '{}');
  assert r->>'status' = 'paid' and (r->>'notify')::boolean, 'paid: ' || r::text;
  r := mark_order_paid(v_order_no, ref1, 6800, 'MYR', 'fpx', '{}');
  assert (r->>'already')::boolean and not (r->>'notify')::boolean, 'replay ignored';
  assert (select count(*) from payment p join orders o on o.id = p.order_id where o.order_no = v_order_no) = 1;

  -- An expired hold frees capacity
  update bake_day set capacity_units = 4 where id = v_day;
  r := create_order(p);
  v_order2 := r->>'order_no';
  update orders set hold_expires_at = now() - interval '1 minute' where order_no = v_order2;
  assert (select remaining_units from list_bake_days(current_date + 399, current_date + 401)) = 2, 'expired hold frees units';
  assert expire_holds() >= 1;
  assert (select status from orders where order_no = v_order2) = 'expired';

  -- Someone else takes the freed units; the late payment becomes paid_overbooked
  r := create_order(p);
  assert (r->>'ok')::boolean, 'third order fits after expiry';
  r := mark_order_paid(v_order2, ref2, 6800, 'MYR', 'card', '{}');
  assert r->>'status' = 'paid_overbooked', 'late payment on a full day: ' || r::text;

  -- Past cut-off is closed
  update bake_day set cutoff_at = now() - interval '1 second', capacity_units = 100 where id = v_day;
  r := create_order(p);
  assert r->>'code' = 'DAY_CLOSED', 'cut-off passed: ' || r::text;

  raise notice 'All database tests passed';
end $$;

rollback;
