-- Test orders: the owner places an order without paying, to try the whole flow.
--
-- A test order is created already paid, so HitPay is never involved. It is kept apart from the
-- real business: its own TEST- numbers, its own customer record, and no share of the day's capacity.
-- Only the server can set is_test, and it does so only for a signed-in owner.
-- Additive for the running app: orders without is_test behave exactly as before.

alter table public.orders add column is_test boolean not null default false;
create index orders_test_idx on public.orders (created_at) where is_test;

-- The same phone number can have one real and one test customer, so testing with your own
-- number never renames or adds to a real customer.
alter table public.customer add column is_test boolean not null default false;
alter table public.customer drop constraint customer_phone_e164_key;
alter table public.customer add constraint customer_phone_e164_is_test_key unique (phone_e164, is_test);

create sequence public.test_order_no_seq start 1;
grant usage, select on sequence public.test_order_no_seq to service_role;

-- Test orders take none of the day's cakes.
create or replace function public.bake_day_used_units(p_bake_day_id uuid) returns int
language sql stable set search_path = public as $$
  select coalesce(sum(o.capacity_units), 0)::int
  from public.orders o
  where o.bake_day_id = p_bake_day_id
    and not o.is_test
    and (
      o.status in ('paid', 'paid_overbooked', 'in_production', 'ready', 'completed')
      or (o.status = 'pending_payment' and o.hold_expires_at > now())
    );
$$;

-- As before, plus is_test.
create or replace function public.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_day public.bake_day%rowtype;
  v_used int;
  v_units int := (p->>'capacity_units')::int;
  v_hold int;
  v_prefix text;
  v_customer_id uuid;
  v_order_id uuid;
  v_order_no text;
  v_hold_expires timestamptz;
  v_item jsonb;
  v_test boolean := coalesce((p->>'is_test')::boolean, false);
begin
  select * into v_day from public.bake_day where id = (p->>'bake_day_id')::uuid for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'DAY_NOT_FOUND', 'message', 'That bake day does not exist.');
  end if;
  if v_day.status <> 'open' or now() >= v_day.cutoff_at then
    return jsonb_build_object('ok', false, 'code', 'DAY_CLOSED', 'message', 'Orders for that bake day have closed.');
  end if;

  v_used := public.bake_day_used_units(v_day.id);
  if v_day.capacity_units - v_used < v_units then
    return jsonb_build_object('ok', false, 'code', 'DAY_FULL',
      'message', 'Not enough cakes left on that bake day.',
      'remaining_units', greatest(v_day.capacity_units - v_used, 0));
  end if;

  insert into public.customer (phone_e164, is_test, name, email, marketing_opt_in, last_order_at)
  values (p->>'phone_e164', v_test, p->>'name', nullif(p->>'email', ''), coalesce((p->>'marketing_opt_in')::boolean, false), now())
  on conflict (phone_e164, is_test) do update
    set name = excluded.name,
        email = coalesce(excluded.email, public.customer.email),
        marketing_opt_in = public.customer.marketing_opt_in or excluded.marketing_opt_in,
        last_order_at = now()
  returning id into v_customer_id;

  select (value #>> '{}')::int into v_hold from public.setting where key = 'hold_minutes';
  select value #>> '{}' into v_prefix from public.setting where key = 'order_no_prefix';
  v_hold_expires := now() + make_interval(mins => coalesce(v_hold, 20));
  v_order_no := case when v_test then 'TEST' else coalesce(v_prefix, 'SNT') end || '-'
             || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYMM') || '-'
             || lpad(case when v_test then nextval('public.test_order_no_seq')
                          else nextval('public.order_no_seq') end::text, 4, '0');

  insert into public.orders (
    order_no, view_token_hash, customer_id, bake_day_id, status,
    collector_name, collector_phone, remarks,
    subtotal_cents, discount_cents, total_cents, capacity_units, hold_expires_at, source, is_test, paid_at
  ) values (
    v_order_no, p->>'view_token_hash', v_customer_id, v_day.id,
    case when v_test then 'paid' else 'pending_payment' end::public.order_status,
    nullif(p->>'collector_name', ''), nullif(p->>'collector_phone', ''), nullif(p->>'remarks', ''),
    (p->>'subtotal_cents')::int, coalesce((p->>'discount_cents')::int, 0), (p->>'total_cents')::int,
    v_units, case when v_test then null else v_hold_expires end, coalesce(p->>'source', 'web'),
    v_test, case when v_test then now() end
  ) returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    insert into public.order_item (
      order_id, variant_id, product_name_snapshot, variant_label_snapshot, size, cut,
      option_code, option_label, qty, unit_price_cents, line_total_cents, capacity_units
    ) values (
      v_order_id, (v_item->>'variant_id')::uuid, v_item->>'product_name', v_item->>'variant_label',
      v_item->>'size', nullif(v_item->>'cut', ''), nullif(v_item->>'option_code', ''),
      nullif(v_item->>'option_label', ''), (v_item->>'qty')::int, (v_item->>'unit_price_cents')::int,
      (v_item->>'line_total_cents')::int, (v_item->>'capacity_units')::int
    );
  end loop;

  insert into public.order_event (order_id, type, to_status, actor, data)
  values (v_order_id, 'created', 'pending_payment', 'customer',
          jsonb_build_object('total_cents', (p->>'total_cents')::int, 'units', v_units));

  if v_test then
    insert into public.order_event (order_id, type, from_status, to_status, actor, data)
    values (v_order_id, 'paid', 'pending_payment', 'paid', coalesce('staff:' || (p->>'staff_id'), 'system'),
            jsonb_build_object('note', 'Test order: payment skipped'));
  end if;

  return jsonb_build_object('ok', true, 'order_id', v_order_id, 'order_no', v_order_no,
                            'hold_expires_at', v_hold_expires);
end $$;

-- As before, without test customers.
create or replace function public.staff_list_customers(
  p_view text default 'buyers',   -- buyers | repeat | unpaid | all
  p_name text default null,       -- part of a name or email
  p_phone text default null,      -- digits only, without a leading 0 or country code
  p_sort text default 'recent',   -- recent | spent | orders | name
  p_limit int default 50,
  p_offset int default 0
) returns table (
  id uuid, name text, phone_e164 text, email text, marketing_opt_in boolean,
  order_count int, spent_cents bigint, last_order_no text, last_bought_at timestamptz,
  matching_count bigint
)
language sql stable security definer set search_path = public as $$
  with bought as (
    select o.customer_id,
           count(*)::int as order_count,
           sum(o.total_cents)::bigint as spent_cents,
           (array_agg(o.order_no order by o.paid_at desc nulls last, o.created_at desc))[1] as last_order_no,
           max(coalesce(o.paid_at, o.created_at)) as last_bought_at
    from public.orders o
    where o.status in ('paid', 'paid_overbooked', 'in_production', 'ready', 'completed', 'partially_refunded')
    group by o.customer_id
  )
  select c.id, c.name, c.phone_e164, c.email, c.marketing_opt_in,
         coalesce(b.order_count, 0), coalesce(b.spent_cents, 0), b.last_order_no, b.last_bought_at,
         count(*) over ()
  from public.customer c
  left join bought b on b.customer_id = c.id
  where not c.is_test
    and case p_view
          when 'all' then true
          when 'repeat' then b.order_count >= 2
          when 'unpaid' then b.customer_id is null
          else b.customer_id is not null
        end
    and (p_name is null
         or strpos(lower(c.name), lower(p_name)) > 0
         or strpos(lower(coalesce(c.email, '')), lower(p_name)) > 0)
    and (p_phone is null or strpos(c.phone_e164, p_phone) > 0)
  order by
    case when p_sort = 'spent' then b.spent_cents end desc nulls last,
    case when p_sort = 'orders' then b.order_count end desc nulls last,
    case when p_sort = 'name' then lower(c.name) end,
    coalesce(b.last_bought_at, c.last_order_at, c.created_at) desc,
    c.id
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
$$;

-- Delete one test order, or all of them when p_order_id is null. Real orders are never touched.
create or replace function public.staff_delete_test_orders(p_staff_id uuid, p_order_id uuid default null)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_nos text[];
begin
  delete from public.payment
   where order_id in (select id from public.orders where is_test and (p_order_id is null or id = p_order_id));
  with gone as (
    delete from public.orders where is_test and (p_order_id is null or id = p_order_id) returning order_no
  )
  select coalesce(array_agg(order_no order by order_no), '{}') into v_nos from gone;
  delete from public.customer c
   where c.is_test and not exists (select 1 from public.orders o where o.customer_id = c.id);

  if cardinality(v_nos) > 0 then
    insert into public.audit_log (staff_user_id, action, entity, before)
    values (p_staff_id, 'test_order.delete', 'orders', jsonb_build_object('order_nos', v_nos));
  end if;
  return cardinality(v_nos);
end $$;

revoke execute on function public.staff_delete_test_orders(uuid, uuid) from public, anon, authenticated;
grant execute on function public.staff_delete_test_orders(uuid, uuid) to service_role;
