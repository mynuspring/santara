-- Database tests for order numbers. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_date date := current_date + 500;
  v_day uuid;
  v_next uuid;
  v_variant uuid;
  p jsonb;
begin
  delete from order_no_counter;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (v_date, 100, now() + interval '1 day', 'open') returning id into v_day;
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (v_date + 1, 100, now() + interval '1 day', 'open') returning id into v_next;
  select v.id into v_variant from product_variant v limit 1;
  p := jsonb_build_object(
    'bake_day_id', v_day, 'phone_e164', '+60128880009', 'name', 'Zznumber Buyer', 'view_token_hash', 'h',
    'subtotal_cents', 100, 'total_cents', 100, 'capacity_units', 1,
    'items', jsonb_build_array(jsonb_build_object(
      'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
      'qty', 1, 'unit_price_cents', 100, 'line_total_cents', 100, 'capacity_units', 1)));

  assert create_order(p)->>'order_no' = 'SNT-' || to_char(v_date, 'YYMMDD') || '-0001', 'dated by bake day';
  assert create_order(p || jsonb_build_object('bake_day_id', v_next))->>'order_no'
       = 'SNT-' || to_char(v_date + 1, 'YYMMDD') || '-0001', 'each bake day counts separately';
  assert create_order(p)->>'order_no' = 'SNT-' || to_char(v_date, 'YYMMDD') || '-0002', 'then counts up';
  assert create_order(p || '{"is_test": true}')->>'order_no'
       = 'TEST-' || to_char(v_date, 'YYMMDD') || '-0001', 'test orders count separately';

  -- A date already used by the old numbering (day placed) carries on, so no number repeats
  update order_no_counter set last_no = 57 where prefix = 'SNT' and day = v_date;
  assert create_order(p)->>'order_no' = 'SNT-' || to_char(v_date, 'YYMMDD') || '-0058', 'carries on';

  update order_no_counter set last_no = 9999 where prefix = 'SNT' and day = v_date;
  assert next_order_no('SNT', v_date) like '%-10000', 'past 9999 it grows instead of repeating';

  assert not has_function_privilege('anon', 'next_order_no(text,date)', 'execute');
  assert not has_function_privilege('authenticated', 'next_order_no(text,date)', 'execute');
  raise notice 'All order number tests passed';
end $$;

rollback;
