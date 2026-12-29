-- 6% SST, added on top of menu prices, with a switch on each product.
--
-- Orders keep their own copy of the rate, the amount and which lines were taxed, so changing a
-- product or the rate never alters a past order. Orders placed before this have no SST.
-- Additive for the running app: the previous version keeps working with this applied.

alter table public.product add column sst_applies boolean not null default true;

alter table public.orders
  add column sst_percent numeric(5, 2) not null default 0 check (sst_percent >= 0),
  add column sst_cents int not null default 0 check (sst_cents >= 0);

alter table public.order_item add column sst_applies boolean not null default false;

-- As before, plus the SST fields.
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
    v_to := case when v_day.pickup_end - v_from <= make_interval(mins => v_day.slot_minutes) then v_day.pickup_end
                 else v_from + make_interval(mins => v_day.slot_minutes) end;
    if v_from < v_day.pickup_start or v_from >= v_day.pickup_end
       or mod(extract(epoch from (v_from - v_day.pickup_start))::int, v_day.slot_minutes * 60) <> 0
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
  v_order_no := public.next_order_no(case when v_test then 'TEST' else coalesce(v_prefix, 'SNT') end, v_day.date);

  insert into public.orders (
    order_no, view_token_hash, customer_id, bake_day_id, status,
    collector_name, collector_phone, remarks,
    subtotal_cents, discount_cents, sst_percent, sst_cents, total_cents, capacity_units, hold_expires_at, source, is_test, paid_at,
    pickup_from, pickup_to
  ) values (
    v_order_no, p->>'view_token_hash', v_customer_id, v_day.id,
    case when v_test then 'paid' else 'pending_payment' end::public.order_status,
    nullif(p->>'collector_name', ''), nullif(p->>'collector_phone', ''), nullif(p->>'remarks', ''),
    (p->>'subtotal_cents')::int, coalesce((p->>'discount_cents')::int, 0),
    coalesce((p->>'sst_percent')::numeric, 0), coalesce((p->>'sst_cents')::int, 0), (p->>'total_cents')::int,
    v_units, case when v_test then null else v_hold_expires end, coalesce(p->>'source', 'web'),
    v_test, case when v_test then now() end,
    v_from, v_to
  ) returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    insert into public.order_item (
      order_id, variant_id, product_name_snapshot, variant_label_snapshot, size, cut,
      option_code, option_label, qty, unit_price_cents, line_total_cents, capacity_units, sst_applies
    ) values (
      v_order_id, (v_item->>'variant_id')::uuid, v_item->>'product_name', v_item->>'variant_label',
      v_item->>'size', nullif(v_item->>'cut', ''), nullif(v_item->>'option_code', ''),
      nullif(v_item->>'option_label', ''), (v_item->>'qty')::int, (v_item->>'unit_price_cents')::int,
      (v_item->>'line_total_cents')::int, (v_item->>'capacity_units')::int,
      coalesce((v_item->>'sst_applies')::boolean, false)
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

-- ---------------------------------------------------------------------------
-- Sales figures leave SST out: it is collected for the government, not earned.
-- A part refund is taken to return the same share of the SST.
-- net_cents and refunded_cents are now without SST; sst_cents is what was kept after refunds.
-- Every analytics function and the customer list read this view, so they all follow.
-- The rule matches netSalesCents() in src/lib/pricing.ts.
-- ---------------------------------------------------------------------------
create or replace view public.sale with (security_invoker = true) as
  select o.id, o.order_no, o.customer_id, o.bake_day_id,
         o.total_cents, o.discount_cents,
         o.refunded_cents - (o.sst_cents - k.sst_cents) as refunded_cents,
         o.total_cents - o.refunded_cents - k.sst_cents as net_cents,
         coalesce(o.paid_at, o.created_at) as sold_at,
         k.sst_cents
  from public.orders o
  cross join lateral (
    select coalesce(round(o.sst_cents::numeric * (o.total_cents - o.refunded_cents) / nullif(o.total_cents, 0)), 0)::int as sst_cents
  ) k
  where not o.is_test
    and o.status in ('paid', 'paid_overbooked', 'in_production', 'ready', 'completed', 'partially_refunded')
    and (o.refunded_cents = 0 or o.refunded_cents < o.total_cents);

-- As before, plus the SST collected.
create or replace function public.analytics_sales_totals(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sales_cents', (select coalesce(sum(net_cents), 0) from sale where sold_at >= p_from and sold_at < p_to),
    'sst_cents', (select coalesce(sum(sst_cents), 0) from sale where sold_at >= p_from and sold_at < p_to),
    'orders', (select count(*) from sale where sold_at >= p_from and sold_at < p_to),
    'items', (select coalesce(sum(i.qty), 0) from sale s join order_item i on i.order_id = s.id
               where s.sold_at >= p_from and s.sold_at < p_to),
    -- Orders still inside the payment window are neither paid nor abandoned yet.
    'checkouts', (select count(*) from orders where not is_test and created_at >= p_from and created_at < p_to
                    and not (status = 'pending_payment' and hold_expires_at > now())),
    'checkouts_paid', (select count(*) from orders where not is_test and created_at >= p_from and created_at < p_to
                         and paid_at is not null)
  );
$$;
