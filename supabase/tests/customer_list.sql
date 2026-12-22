-- Database tests for the customer list. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_day uuid;
  v_variant uuid;
  r jsonb;
  c record;
  n int;
  o record;
begin
  insert into bake_day (date, capacity_units, cutoff_at, status)
  values (current_date + 403, 100, now() + interval '1 day', 'open') returning id into v_day;
  select v.id into v_variant from product_variant v where v.size = 'full' limit 1;

  -- Aida buys twice and abandons a third order; Ben buys once, for more; Chong never pays; Devi is refunded.
  for o in
    select * from (values
      ('+60129990001', 'Zztest Aida', 'aida@zztest.example', 6800, true),
      ('+60129990001', 'Zztest Aida', '', 3600, true),
      ('+60129990001', 'Zztest Aida', '', 9900, false),
      ('+60129990002', 'Zztest Ben', '', 20000, true),
      ('+60129990003', 'Zztest Chong 100%', '', 6800, false),
      ('+60129990004', 'Zztest Devi', '', 6800, true)
    ) as t(phone, name, email, cents, pays)
  loop
    r := create_order(jsonb_build_object(
      'bake_day_id', v_day, 'phone_e164', o.phone, 'name', o.name, 'email', o.email, 'view_token_hash', 'h',
      'subtotal_cents', o.cents, 'total_cents', o.cents, 'capacity_units', 2,
      'items', jsonb_build_array(jsonb_build_object(
        'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
        'qty', 1, 'unit_price_cents', o.cents, 'line_total_cents', o.cents, 'capacity_units', 2))));
    assert (r->>'ok')::boolean, r::text;
    if o.pays then
      perform mark_order_paid(r->>'order_no', 'pr_cust_' || gen_random_uuid(), o.cents, 'MYR', 'fpx', '{}');
    end if;
  end loop;
  update orders set status = 'refunded' where customer_id = (select id from customer where phone_e164 = '+60129990004');

  -- Totals count paid orders only
  select * into c from staff_list_customers('all', 'zztest aida');
  assert c.order_count = 2 and c.spent_cents = 10400, 'Aida: 2 orders, RM 104';
  assert c.email = 'aida@zztest.example';
  assert c.last_order_no is not null and c.last_bought_at is not null;

  -- Views
  select count(*) into n from staff_list_customers('buyers', 'zztest');
  assert n = 2, 'buyers: Aida and Ben, got ' || n;
  select count(*) into n from staff_list_customers('repeat', 'zztest');
  assert n = 1, 'repeat: Aida, got ' || n;
  select count(*) into n from staff_list_customers('unpaid', 'zztest');
  assert n = 2, 'unpaid: Chong and Devi, got ' || n;
  select count(*) into n from staff_list_customers('all', 'zztest');
  assert n = 4, 'all four, got ' || n;

  -- Search: email, phone, and wildcard characters taken literally
  select count(*) into n from staff_list_customers('all', 'AIDA@zztest');
  assert n = 1, 'email search';
  select count(*) into n from staff_list_customers('all', null, '129990002');
  assert n = 1, 'phone search';
  select count(*) into n from staff_list_customers('all', 'zztest%');
  assert n = 0, 'percent sign is not a wildcard';

  -- Sorting and paging; matching_count is the whole result, not the page
  select * into c from staff_list_customers('all', 'zztest', null, 'spent') limit 1;
  assert c.name = 'Zztest Ben', 'highest spender first';
  select * into c from staff_list_customers('all', 'zztest', null, 'orders') limit 1;
  assert c.name = 'Zztest Aida', 'most orders first';
  select * into c from staff_list_customers('all', 'zztest', null, 'name', 1, 1);
  assert c.name = 'Zztest Ben' and c.matching_count = 4, 'second page of one';

  -- Only the server may read it
  assert not has_function_privilege('anon', 'staff_list_customers(text,text,text,text,int,int)', 'execute');
  assert not has_function_privilege('authenticated', 'staff_list_customers(text,text,text,text,int,int)', 'execute');

  raise notice 'All customer list tests passed';
end $$;

rollback;
