-- Order numbers become SNT-YYMMDD-XXXX: the day the order was placed in Malaysia, then a running
-- number that starts again at 0001 each day. Test orders follow the same pattern with TEST.
-- Orders already placed keep the number their customer was given.
-- Ordering keeps working on the previous version of the app while this is applied.

create table public.order_no_counter (
  prefix text not null,
  day date not null,
  last_no int not null,
  primary key (prefix, day)
);
alter table public.order_no_counter enable row level security;

-- Two orders at the same moment wait for each other here, so a number is never given twice, and an
-- order that fails to save gives its number back.
create function public.next_order_no(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_day date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_no int;
begin
  insert into public.order_no_counter as c (prefix, day, last_no) values (p_prefix, v_day, 1)
  on conflict (prefix, day) do update set last_no = c.last_no + 1
  returning last_no into v_no;
  -- lpad alone would cut 10000 down to 1000
  return p_prefix || '-' || to_char(v_day, 'YYMMDD') || '-' || lpad(v_no::text, greatest(4, length(v_no::text)), '0');
end $$;

revoke execute on function public.next_order_no(text) from public, anon, authenticated;

-- As before, with the new order number. The old sequences are no longer used.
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
  v_order_no := public.next_order_no(case when v_test then 'TEST' else coalesce(v_prefix, 'SNT') end);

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
