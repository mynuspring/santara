-- Pick-up times, and a shorter counter workflow: new -> preparing -> collected.
--
-- Customers choose a one-hour pick-up time within the bake day's pick-up hours. The time is copied
-- onto the order, so changing a day's hours later never changes what a customer was promised.
-- Orders placed before this have no time and are collected any time in the day's hours.
-- The "ready to pick up" status is gone: nothing can move an order to it any more, and any order still
-- there goes back to preparing. The enum value itself stays, because old history rows use it.
-- Ordering keeps working on the previous version of the app while this is applied.

alter table public.orders
  add column pickup_from time,
  add column pickup_to time;

-- As before, plus the pick-up time (optional here; the app requires it).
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
  v_from time := nullif(p->>'pickup_from', '')::time;
  v_to time;
begin
  select * into v_day from public.bake_day where id = (p->>'bake_day_id')::uuid for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'DAY_NOT_FOUND', 'message', 'That bake day does not exist.');
  end if;
  if v_day.status <> 'open' or now() >= v_day.cutoff_at then
    return jsonb_build_object('ok', false, 'code', 'DAY_CLOSED', 'message', 'Orders for that bake day have closed.');
  end if;

  if v_from is not null then
    v_to := least(v_from + interval '1 hour', v_day.pickup_end);
    if v_from < v_day.pickup_start or v_from >= v_day.pickup_end
       or mod(extract(epoch from (v_from - v_day.pickup_start))::int, 3600) <> 0
       or (v_day.date + v_to) at time zone 'Asia/Kuala_Lumpur' <= now() then
      return jsonb_build_object('ok', false, 'code', 'SLOT_UNAVAILABLE', 'message', 'That pick-up time is not available.');
    end if;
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
    subtotal_cents, discount_cents, total_cents, capacity_units, hold_expires_at, source, is_test, paid_at,
    pickup_from, pickup_to
  ) values (
    v_order_no, p->>'view_token_hash', v_customer_id, v_day.id,
    case when v_test then 'paid' else 'pending_payment' end::public.order_status,
    nullif(p->>'collector_name', ''), nullif(p->>'collector_phone', ''), nullif(p->>'remarks', ''),
    (p->>'subtotal_cents')::int, coalesce((p->>'discount_cents')::int, 0), (p->>'total_cents')::int,
    v_units, case when v_test then null else v_hold_expires end, coalesce(p->>'source', 'web'),
    v_test, case when v_test then now() end,
    v_from, v_to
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

with moved as (
  update public.orders set status = 'in_production', updated_at = now() where status = 'ready' returning id
)
insert into public.order_event (order_id, type, from_status, to_status, actor, data)
select id, 'status_changed', 'ready', 'in_production', 'system', '{"note": "The ready step was removed"}' from moved;

drop function public.staff_mark_orders_ready(uuid[], uuid);
drop function public.staff_mark_day_ready(uuid, uuid);

-- As before without "ready"; undoing "collected" returns an order to preparing.
create or replace function public.staff_set_order_status(
  p_order_id uuid, p_to public.order_status, p_staff_id uuid, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_allowed public.order_status[];
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Order not found.');
  end if;

  v_allowed := case v_order.status
    when 'paid'            then array['in_production', 'completed', 'cancelled']::public.order_status[]
    when 'paid_overbooked' then array['paid', 'in_production', 'completed', 'cancelled']::public.order_status[]
    when 'in_production'   then array['completed', 'cancelled']::public.order_status[]
    when 'completed'       then array['in_production']::public.order_status[]  -- undo a mistaken "collected"
    when 'pending_payment' then array['cancelled']::public.order_status[]
    when 'expired'         then array['cancelled']::public.order_status[]
    else array[]::public.order_status[]
  end;

  if not (p_to = any (v_allowed)) then
    return jsonb_build_object('ok', false, 'code', 'BAD_TRANSITION',
      'message', format('Can''t change an order from %s to %s.', v_order.status, p_to));
  end if;

  update public.orders
     set status = p_to,
         collected_at = case when p_to = 'completed' then now() when v_order.status = 'completed' then null else collected_at end,
         hold_expires_at = case when p_to = 'cancelled' then null else hold_expires_at end,
         updated_at = now()
   where id = p_order_id;

  insert into public.order_event (order_id, type, from_status, to_status, actor, data)
  values (p_order_id, 'status_changed', v_order.status, p_to, 'staff:' || p_staff_id,
          case when p_note is null then '{}'::jsonb else jsonb_build_object('note', p_note) end);

  insert into public.audit_log (staff_user_id, action, entity, entity_id, before, after)
  values (p_staff_id, 'order.status', 'orders', p_order_id::text,
          jsonb_build_object('status', v_order.status), jsonb_build_object('status', p_to, 'note', p_note));

  return jsonb_build_object('ok', true, 'from', v_order.status, 'to', p_to);
end $$;

-- Mark the chosen orders collected. Orders already collected, cancelled or unpaid are skipped.
create or replace function public.staff_mark_orders_collected(p_order_ids uuid[], p_staff_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_count int := 0;
begin
  for v_id in
    select id from public.orders
     where id = any (p_order_ids) and status in ('paid', 'in_production')
     order by id for update
  loop
    if (public.staff_set_order_status(v_id, 'completed', p_staff_id, null)->>'ok')::boolean then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;

revoke execute on function public.staff_mark_orders_collected(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.staff_mark_orders_collected(uuid[], uuid) to service_role;
