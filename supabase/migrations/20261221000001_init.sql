-- Santara Bakehouse: Phase 1 schema
-- Money is integer sen (*_cents). Times are timestamptz (UTC), shown in Asia/Kuala_Lumpur.
-- Capacity is counted in cake units: full box = 2, half box = 1, bundle = 1.
-- Fulfilment is pick-up only at the outlet. There are no delivery tables.
-- Every table has RLS on and no policies: only the server (service role) reads or writes.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
create table public.setting (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.setting (key, value) values
  ('default_capacity_units', '1000'),                 -- 500 full cakes
  ('cutoff_days_before', '1'),                        -- orders close the day before
  ('cutoff_local_time', '"23:59"'),                   -- at 11:59pm MYT
  ('hold_minutes', '20'),                             -- unpaid orders hold capacity this long
  ('pickup_start', '"10:00"'),
  ('pickup_end', '"17:00"'),
  ('order_no_prefix', '"SNT"');

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table public.product (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  short_desc text not null default '',
  description text not null default '',
  ingredients text not null default '',
  allergens text[] not null default '{}',
  image_url text,
  available_from date,
  available_until date,
  is_active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.product_variant (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.product(id) on delete cascade,
  size text not null check (size in ('full', 'half', 'bundle')),
  label text not null,
  price_cents int not null check (price_cents >= 0),
  capacity_units int not null check (capacity_units > 0),
  cut_options text[] not null default '{}',
  is_active boolean not null default true,
  sort int not null default 0,
  unique (product_id, size)
);

create table public.product_option (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.product(id) on delete cascade,
  option_group text not null default 'chocolate',
  code text not null,
  label text not null,
  description text not null default '',
  price_delta_cents int not null default 0,
  sort int not null default 0,
  unique (product_id, option_group, code)
);

-- ---------------------------------------------------------------------------
-- Bake days
-- ---------------------------------------------------------------------------
create type public.bake_day_status as enum ('draft', 'open', 'closed', 'baking', 'done', 'cancelled');

create table public.bake_day (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  capacity_units int not null check (capacity_units >= 0),
  cutoff_at timestamptz not null,
  pickup_start time not null,
  pickup_end time not null,
  status public.bake_day_status not null default 'open',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Fill capacity, cut-off and pick-up hours from settings when not given.
create or replace function public.bake_day_defaults() returns trigger
language plpgsql as $$
declare
  v_days int;
  v_time time;
begin
  if new.capacity_units is null then
    select (value #>> '{}')::int into new.capacity_units from public.setting where key = 'default_capacity_units';
  end if;
  if new.cutoff_at is null then
    select (value #>> '{}')::int into v_days from public.setting where key = 'cutoff_days_before';
    select (value #>> '{}')::time into v_time from public.setting where key = 'cutoff_local_time';
    new.cutoff_at := ((new.date - coalesce(v_days, 1))::timestamp + coalesce(v_time, time '23:59'))
                     at time zone 'Asia/Kuala_Lumpur';
  end if;
  if new.pickup_start is null then
    select (value #>> '{}')::time into new.pickup_start from public.setting where key = 'pickup_start';
  end if;
  if new.pickup_end is null then
    select (value #>> '{}')::time into new.pickup_end from public.setting where key = 'pickup_end';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger bake_day_defaults before insert or update on public.bake_day
for each row execute function public.bake_day_defaults();

-- ---------------------------------------------------------------------------
-- Customers and orders
-- ---------------------------------------------------------------------------
create table public.customer (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text not null unique,
  name text not null,
  email text,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  last_order_at timestamptz
);

create type public.order_status as enum (
  'pending_payment', 'paid', 'paid_overbooked', 'in_production', 'ready',
  'completed', 'expired', 'cancelled', 'refunded', 'partially_refunded'
);

create sequence public.order_no_seq start 1;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  view_token_hash text not null,
  customer_id uuid not null references public.customer(id),
  bake_day_id uuid not null references public.bake_day(id),
  status public.order_status not null default 'pending_payment',
  collector_name text,
  collector_phone text,
  remarks text,
  subtotal_cents int not null check (subtotal_cents >= 0),
  discount_cents int not null default 0 check (discount_cents >= 0),
  total_cents int not null check (total_cents >= 0),
  capacity_units int not null check (capacity_units > 0),
  hold_expires_at timestamptz,
  paid_at timestamptz,
  collected_at timestamptz,
  source text not null default 'web',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_bake_day_status_idx on public.orders (bake_day_id, status);
create index orders_customer_idx on public.orders (customer_id);

create table public.order_item (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid not null references public.product_variant(id),
  product_name_snapshot text not null,
  variant_label_snapshot text not null,
  size text not null,
  cut text,
  option_code text,
  option_label text,
  qty int not null check (qty > 0),
  unit_price_cents int not null,
  line_total_cents int not null,
  capacity_units int not null
);
create index order_item_order_idx on public.order_item (order_id);

create table public.payment (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  provider text not null default 'hitpay',
  provider_ref text unique,
  amount_cents int not null,
  currency text not null default 'MYR',
  method text,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'expired')),
  checkout_url text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_order_idx on public.payment (order_id);

create table public.order_event (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  type text not null,
  from_status public.order_status,
  to_status public.order_status,
  actor text not null default 'system',
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index order_event_order_idx on public.order_event (order_id);

create table public.notification (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  channel text not null default 'whatsapp',
  template text not null,
  recipient text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts int not null default 0,
  provider_ref text,
  error text,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, template)
);

-- Staff and audit (used by the Phase 2 admin)
create table public.staff_user (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  email text not null unique,
  name text not null,
  role text not null check (role in ('owner', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  staff_user_id uuid references public.staff_user(id),
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security: on everywhere, no policies. Server uses the service role.
-- ---------------------------------------------------------------------------
alter table public.setting enable row level security;
alter table public.product enable row level security;
alter table public.product_variant enable row level security;
alter table public.product_option enable row level security;
alter table public.bake_day enable row level security;
alter table public.customer enable row level security;
alter table public.orders enable row level security;
alter table public.order_item enable row level security;
alter table public.payment enable row level security;
alter table public.order_event enable row level security;
alter table public.notification enable row level security;
alter table public.staff_user enable row level security;
alter table public.audit_log enable row level security;

-- ---------------------------------------------------------------------------
-- Capacity
-- Units in use = paid-or-later orders + pending orders whose hold has not expired.
-- ---------------------------------------------------------------------------
create or replace function public.bake_day_used_units(p_bake_day_id uuid) returns int
language sql stable as $$
  select coalesce(sum(o.capacity_units), 0)::int
  from public.orders o
  where o.bake_day_id = p_bake_day_id
    and (
      o.status in ('paid', 'paid_overbooked', 'in_production', 'ready', 'completed')
      or (o.status = 'pending_payment' and o.hold_expires_at > now())
    );
$$;

-- Bake days customers can see, with remaining units and whether they take orders now.
create or replace function public.list_bake_days(p_from date, p_to date)
returns table (
  id uuid, date date, status public.bake_day_status, cutoff_at timestamptz,
  pickup_start time, pickup_end time, capacity_units int, remaining_units int, is_orderable boolean
)
language sql stable as $$
  select b.id, b.date, b.status, b.cutoff_at, b.pickup_start, b.pickup_end, b.capacity_units,
         greatest(b.capacity_units - public.bake_day_used_units(b.id), 0) as remaining_units,
         (b.status = 'open' and now() < b.cutoff_at
          and b.capacity_units - public.bake_day_used_units(b.id) > 0) as is_orderable
  from public.bake_day b
  where b.date between p_from and p_to
    and b.status in ('open', 'closed', 'baking', 'done')
  order by b.date;
$$;

-- ---------------------------------------------------------------------------
-- create_order: called by the server after it has priced the bag from the catalog.
-- Locks the bake day row so two buyers cannot take the last cake.
-- Returns {ok:true, order_id, order_no, hold_expires_at} or {ok:false, code, message, remaining_units}.
-- ---------------------------------------------------------------------------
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

  insert into public.customer (phone_e164, name, email, marketing_opt_in, last_order_at)
  values (p->>'phone_e164', p->>'name', nullif(p->>'email', ''), coalesce((p->>'marketing_opt_in')::boolean, false), now())
  on conflict (phone_e164) do update
    set name = excluded.name,
        email = coalesce(excluded.email, public.customer.email),
        marketing_opt_in = public.customer.marketing_opt_in or excluded.marketing_opt_in,
        last_order_at = now()
  returning id into v_customer_id;

  select (value #>> '{}')::int into v_hold from public.setting where key = 'hold_minutes';
  select value #>> '{}' into v_prefix from public.setting where key = 'order_no_prefix';
  v_hold_expires := now() + make_interval(mins => coalesce(v_hold, 20));
  v_order_no := coalesce(v_prefix, 'SNT') || '-'
             || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYMM') || '-'
             || lpad(nextval('public.order_no_seq')::text, 4, '0');

  insert into public.orders (
    order_no, view_token_hash, customer_id, bake_day_id, status,
    collector_name, collector_phone, remarks,
    subtotal_cents, discount_cents, total_cents, capacity_units, hold_expires_at, source
  ) values (
    v_order_no, p->>'view_token_hash', v_customer_id, v_day.id, 'pending_payment',
    nullif(p->>'collector_name', ''), nullif(p->>'collector_phone', ''), nullif(p->>'remarks', ''),
    (p->>'subtotal_cents')::int, coalesce((p->>'discount_cents')::int, 0), (p->>'total_cents')::int,
    v_units, v_hold_expires, coalesce(p->>'source', 'web')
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

  return jsonb_build_object('ok', true, 'order_id', v_order_id, 'order_no', v_order_no,
                            'hold_expires_at', v_hold_expires);
end $$;

-- ---------------------------------------------------------------------------
-- mark_order_paid: called only from the verified HitPay webhook. Idempotent.
-- If the hold had expired and the day is now full, the order becomes paid_overbooked
-- so the owner can decide, instead of silently confirming.
-- Returns {ok, status, already, notify}.
-- ---------------------------------------------------------------------------
create or replace function public.mark_order_paid(
  p_order_no text, p_provider_ref text, p_amount_cents int, p_currency text, p_method text, p_raw jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_day public.bake_day%rowtype;
  v_new public.order_status;
  v_used int;
begin
  select * into v_order from public.orders where order_no = p_order_no for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'ORDER_NOT_FOUND');
  end if;

  if exists (select 1 from public.payment where provider_ref = p_provider_ref and status = 'succeeded') then
    return jsonb_build_object('ok', true, 'already', true, 'status', v_order.status, 'notify', false);
  end if;

  if p_amount_cents <> v_order.total_cents or upper(p_currency) <> 'MYR' then
    insert into public.order_event (order_id, type, actor, data)
    values (v_order.id, 'payment_mismatch', 'system',
            jsonb_build_object('amount_cents', p_amount_cents, 'currency', p_currency, 'provider_ref', p_provider_ref));
    return jsonb_build_object('ok', false, 'code', 'AMOUNT_MISMATCH');
  end if;

  insert into public.payment (order_id, provider, provider_ref, amount_cents, currency, method, status, raw)
  values (v_order.id, 'hitpay', p_provider_ref, p_amount_cents, upper(p_currency), p_method, 'succeeded', p_raw)
  on conflict (provider_ref) do update
    set status = 'succeeded', method = excluded.method, raw = excluded.raw, updated_at = now();

  if v_order.status = 'pending_payment' then
    v_new := 'paid';
  elsif v_order.status in ('expired', 'cancelled') then
    select * into v_day from public.bake_day where id = v_order.bake_day_id for update;
    v_used := public.bake_day_used_units(v_day.id);
    if v_day.capacity_units - v_used >= v_order.capacity_units then
      v_new := 'paid';
    else
      v_new := 'paid_overbooked';
    end if;
  else
    -- Already paid through another payment attempt; record the payment only.
    insert into public.order_event (order_id, type, actor, data)
    values (v_order.id, 'duplicate_payment', 'system', jsonb_build_object('provider_ref', p_provider_ref));
    return jsonb_build_object('ok', true, 'already', true, 'status', v_order.status, 'notify', false);
  end if;

  update public.orders
     set status = v_new, paid_at = now(), hold_expires_at = null, updated_at = now()
   where id = v_order.id;

  insert into public.order_event (order_id, type, from_status, to_status, actor, data)
  values (v_order.id, 'paid', v_order.status, v_new, 'system',
          jsonb_build_object('provider_ref', p_provider_ref, 'method', p_method));

  return jsonb_build_object('ok', true, 'already', false, 'status', v_new, 'notify', v_new = 'paid');
end $$;

-- ---------------------------------------------------------------------------
-- expire_holds: tidy-up. Capacity already ignores expired holds, so this only
-- moves the status so admins and customers see "expired".
-- ---------------------------------------------------------------------------
create or replace function public.expire_holds() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  with expired as (
    update public.orders
       set status = 'expired', updated_at = now()
     where status = 'pending_payment' and hold_expires_at <= now()
     returning id
  ), ev as (
    insert into public.order_event (order_id, type, from_status, to_status, actor)
    select id, 'hold_expired', 'pending_payment', 'expired', 'system' from expired
    returning 1
  )
  select count(*) into v_count from ev;
  return v_count;
end $$;

-- Only the server (service role) may call these functions.
revoke execute on function public.create_order(jsonb) from public, anon, authenticated;
revoke execute on function public.mark_order_paid(text, text, int, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.expire_holds() from public, anon, authenticated;
revoke execute on function public.list_bake_days(date, date) from public, anon, authenticated;
revoke execute on function public.bake_day_used_units(uuid) from public, anon, authenticated;
grant execute on function public.create_order(jsonb) to service_role;
grant execute on function public.mark_order_paid(text, text, int, text, text, jsonb) to service_role;
grant execute on function public.expire_holds() to service_role;
grant execute on function public.list_bake_days(date, date) to service_role;
grant execute on function public.bake_day_used_units(uuid) to service_role;
