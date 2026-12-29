-- Bake days fill themselves in from a weekly default, and special days override it.
--
-- bake_day stays the one place everything reads from. Rows with is_special = false follow the default:
-- sync_bake_days() adds them ahead of time and keeps them up to date. Rows with is_special = true were
-- set by hand (a special opening, a closure, or an edited day) and are never touched by the sync.
-- Ordering keeps working on the previous version of the app while this is applied.

insert into public.setting (key, value) values
  ('open_weekdays', '[5, 6, 7]'),   -- 1 = Monday ... 7 = Sunday
  ('slot_minutes', '60'),           -- length of each pick-up time
  ('booking_weeks', '5')            -- how far ahead days open for orders
on conflict (key) do nothing;

alter table public.bake_day
  add column slot_minutes int check (slot_minutes between 5 and 480),
  add column is_special boolean not null default true;  -- a day added by hand is never changed by the sync

-- Fill capacity, cut-off, pick-up hours and interval from settings when not given.
create or replace function public.bake_day_defaults() returns trigger
language plpgsql set search_path = public as $$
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
  if new.slot_minutes is null then
    select (value #>> '{}')::int into new.slot_minutes from public.setting where key = 'slot_minutes';
    new.slot_minutes := coalesce(new.slot_minutes, 60);
  end if;
  new.updated_at := now();
  return new;
end $$;

update public.bake_day set slot_minutes = 60;
alter table public.bake_day alter column slot_minutes set not null;

-- Existing days that look exactly like the default follow it from now on; anything adjusted stays as it is.
update public.bake_day b set is_special = false
where b.status = 'open' and b.note is null and extract(isodow from b.date) in (5, 6, 7)
  and b.capacity_units = (select (value #>> '{}')::int from public.setting where key = 'default_capacity_units')
  and b.pickup_start = (select (value #>> '{}')::time from public.setting where key = 'pickup_start')
  and b.pickup_end = (select (value #>> '{}')::time from public.setting where key = 'pickup_end')
  and b.cutoff_at = (((b.date - (select (value #>> '{}')::int from public.setting where key = 'cutoff_days_before'))::timestamp
        + (select (value #>> '{}')::time from public.setting where key = 'cutoff_local_time')) at time zone 'Asia/Kuala_Lumpur');

-- ---------------------------------------------------------------------------
-- sync_bake_days: make upcoming days match the weekly default. Safe to run any time.
-- Days with orders are never deleted: when their weekday stops being open they close to new orders.
-- ---------------------------------------------------------------------------
create function public.sync_bake_days() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
  v_weekdays int[];
  v_capacity int;
  v_cut_days int;
  v_cut_time time;
  v_start time;
  v_end time;
  v_slot int;
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_last date;
  v_row record;
  v_added int := 0;
  v_updated int := 0;
  v_removed int := 0;
  v_closed int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('sync_bake_days'));

  select jsonb_object_agg(key, value) into s from public.setting;
  select array_agg(d::int) into v_weekdays from jsonb_array_elements_text(s->'open_weekdays') d;
  v_capacity := (s->>'default_capacity_units')::int;
  v_cut_days := (s->>'cutoff_days_before')::int;
  v_cut_time := (s->>'cutoff_local_time')::time;
  v_start := (s->>'pickup_start')::time;
  v_end := (s->>'pickup_end')::time;
  v_slot := (s->>'slot_minutes')::int;
  v_last := v_today + 7 * (s->>'booking_weeks')::int;

  -- Days that no longer belong. The row lock waits for an order being placed on that day.
  for v_row in
    select id, date, status from public.bake_day
    where not is_special and date >= v_today and status in ('open', 'closed')
      and (extract(isodow from date)::int <> all (v_weekdays) or date > v_last)
    order by date for update
  loop
    if not exists (select 1 from public.orders where bake_day_id = v_row.id) then
      delete from public.bake_day where id = v_row.id;
      v_removed := v_removed + 1;
    elsif v_row.status = 'open' and extract(isodow from v_row.date)::int <> all (v_weekdays) then
      update public.bake_day set status = 'closed' where id = v_row.id;
      v_closed := v_closed + 1;
    end if;
  end loop;

  with changed as (
    update public.bake_day b
       set status = 'open', capacity_units = v_capacity, pickup_start = v_start, pickup_end = v_end,
           slot_minutes = v_slot,
           cutoff_at = ((b.date - v_cut_days)::timestamp + v_cut_time) at time zone 'Asia/Kuala_Lumpur'
     where not b.is_special and b.date >= v_today and b.status in ('open', 'closed')
       and extract(isodow from b.date)::int = any (v_weekdays)
       and (b.status, b.capacity_units, b.pickup_start, b.pickup_end, b.slot_minutes, b.cutoff_at)
           is distinct from
           ('open'::public.bake_day_status, v_capacity, v_start, v_end, v_slot,
            ((b.date - v_cut_days)::timestamp + v_cut_time) at time zone 'Asia/Kuala_Lumpur')
    returning 1
  )
  select count(*) into v_updated from changed;

  -- New days, leaving out any whose cut-off has already passed.
  with added as (
    insert into public.bake_day (date, status, is_special)
    select d::date, 'open', false
    from generate_series(v_today, v_last, interval '1 day') d
    where extract(isodow from d)::int = any (v_weekdays)
      and ((d::date - v_cut_days)::timestamp + v_cut_time) at time zone 'Asia/Kuala_Lumpur' > now()
    on conflict (date) do nothing
    returning 1
  )
  select count(*) into v_added from added;

  return jsonb_build_object('added', v_added, 'updated', v_updated, 'removed', v_removed, 'closed', v_closed);
end $$;

-- Save the weekly default and apply it to upcoming days, together or not at all.
create function public.staff_save_bake_defaults(p jsonb, p_staff_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_keys text[] := array['open_weekdays', 'default_capacity_units', 'cutoff_days_before', 'cutoff_local_time',
                         'pickup_start', 'pickup_end', 'slot_minutes', 'booking_weeks'];
  v_before jsonb;
  v_result jsonb;
begin
  if not (p ?& v_keys) then
    return jsonb_build_object('ok', false, 'message', 'Fill in every field.');
  end if;
  if jsonb_array_length(p->'open_weekdays') = 0 then
    return jsonb_build_object('ok', false, 'message', 'Choose at least one day of the week.');
  end if;
  if (p->>'pickup_start')::time >= (p->>'pickup_end')::time then
    return jsonb_build_object('ok', false, 'message', 'Pick-up must end after it starts.');
  end if;

  select jsonb_object_agg(key, value) into v_before from public.setting where key = any (v_keys);
  insert into public.setting (key, value, updated_at)
  select k, p->k, now() from unnest(v_keys) k
  on conflict (key) do update set value = excluded.value, updated_at = now();

  v_result := public.sync_bake_days();
  insert into public.audit_log (staff_user_id, action, entity, before, after)
  values (p_staff_id, 'bake_day.defaults', 'setting', v_before, p || jsonb_build_object('result', v_result));
  return jsonb_build_object('ok', true) || v_result;
end $$;

-- Open or close every date from p.from to p.to, whatever the weekly default says.
-- Closing keeps the orders already placed; their number is returned so staff can contact customers.
create function public.staff_set_special_days(p jsonb, p_staff_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_from date := (p->>'from')::date;
  v_to date := (p->>'to')::date;
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_open boolean := (p->>'open')::boolean;
  v_note text := nullif(trim(p->>'note'), '');
  v_capacity int := (p->>'capacity_units')::int;
  v_date date;
  v_cutoff timestamptz;
  v_id uuid;
  v_orders int := 0;
begin
  if v_from < v_today or v_to < v_from or v_to - v_from > 60 or v_to > v_today + 366 then
    return jsonb_build_object('ok', false, 'message', 'Choose dates from today, up to 61 days at a time and within a year.');
  end if;
  if v_open and (p->>'pickup_start')::time >= (p->>'pickup_end')::time then
    return jsonb_build_object('ok', false, 'message', 'Pick-up must end after it starts.');
  end if;
  perform pg_advisory_xact_lock(hashtext('sync_bake_days'));

  -- Check every date before changing any.
  if v_open then
    for v_date in select d::date from generate_series(v_from, v_to, interval '1 day') d loop
      v_cutoff := ((v_date - (p->>'cutoff_days_before')::int)::timestamp + (p->>'cutoff_local_time')::time)
                  at time zone 'Asia/Kuala_Lumpur';
      if v_cutoff <= now() then
        return jsonb_build_object('ok', false, 'message',
          format('Orders for %s would already be closed. Choose a later date or cut-off.', to_char(v_date, 'FMDD Mon YYYY')));
      end if;
      select id into v_id from public.bake_day where date = v_date for update;
      if found and public.bake_day_used_units(v_id) > v_capacity then
        return jsonb_build_object('ok', false, 'message',
          format('%s already has %s cakes sold or held, more than that capacity.',
                 to_char(v_date, 'FMDD Mon YYYY'), ceil(public.bake_day_used_units(v_id) / 2.0)));
      end if;
    end loop;
  end if;

  for v_date in select d::date from generate_series(v_from, v_to, interval '1 day') d loop
    if v_open then
      insert into public.bake_day (date, status, is_special, note, capacity_units, pickup_start, pickup_end, slot_minutes, cutoff_at)
      values (v_date, 'open', true, v_note, v_capacity, (p->>'pickup_start')::time, (p->>'pickup_end')::time,
              (p->>'slot_minutes')::int,
              ((v_date - (p->>'cutoff_days_before')::int)::timestamp + (p->>'cutoff_local_time')::time) at time zone 'Asia/Kuala_Lumpur')
      on conflict (date) do update
        set status = 'open', is_special = true, note = excluded.note, capacity_units = excluded.capacity_units,
            pickup_start = excluded.pickup_start, pickup_end = excluded.pickup_end,
            slot_minutes = excluded.slot_minutes, cutoff_at = excluded.cutoff_at;
    else
      insert into public.bake_day (date, status, is_special, note) values (v_date, 'closed', true, v_note)
      on conflict (date) do update set status = 'closed', is_special = true, note = excluded.note
      returning id into v_id;
      v_orders := v_orders + (select count(*) from public.orders o where o.bake_day_id = v_id and not o.is_test
        and (o.status in ('paid', 'paid_overbooked', 'in_production', 'partially_refunded')
             or (o.status = 'pending_payment' and o.hold_expires_at > now())));
    end if;
  end loop;

  insert into public.audit_log (staff_user_id, action, entity, after)
  values (p_staff_id, 'bake_day.special', 'bake_day', p);
  return jsonb_build_object('ok', true, 'days', v_to - v_from + 1, 'orders', v_orders);
end $$;

-- Undo a special day: it follows the weekly default again (and goes away if that weekday is not open).
create function public.staff_reset_bake_day(p_bake_day_id uuid, p_staff_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_before public.bake_day%rowtype;
begin
  perform pg_advisory_xact_lock(hashtext('sync_bake_days'));
  select * into v_before from public.bake_day where id = p_bake_day_id for update;
  if not found or v_before.date < (now() at time zone 'Asia/Kuala_Lumpur')::date then
    return jsonb_build_object('ok', false, 'message', 'That day can''t be changed any more.');
  end if;
  update public.bake_day set is_special = false, note = null, status = 'open' where id = p_bake_day_id;
  perform public.sync_bake_days();
  insert into public.audit_log (staff_user_id, action, entity, entity_id, before)
  values (p_staff_id, 'bake_day.reset', 'bake_day', p_bake_day_id::text, to_jsonb(v_before));
  return jsonb_build_object('ok', true);
end $$;

-- As before, plus the length of each pick-up time.
drop function public.list_bake_days(date, date);
create function public.list_bake_days(p_from date, p_to date)
returns table (
  id uuid, date date, status public.bake_day_status, cutoff_at timestamptz,
  pickup_start time, pickup_end time, slot_minutes int, capacity_units int, remaining_units int, is_orderable boolean
)
language sql stable set search_path = public as $$
  select b.id, b.date, b.status, b.cutoff_at, b.pickup_start, b.pickup_end, b.slot_minutes, b.capacity_units,
         greatest(b.capacity_units - public.bake_day_used_units(b.id), 0) as remaining_units,
         (b.status = 'open' and now() < b.cutoff_at
          and b.capacity_units - public.bake_day_used_units(b.id) > 0) as is_orderable
  from public.bake_day b
  where b.date between p_from and p_to
    and b.status in ('open', 'closed', 'baking', 'done')
  order by b.date;
$$;

revoke execute on function public.sync_bake_days() from public, anon, authenticated;
revoke execute on function public.staff_save_bake_defaults(jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.staff_set_special_days(jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.staff_reset_bake_day(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.list_bake_days(date, date) from public, anon, authenticated;
grant execute on function public.sync_bake_days() to service_role;
grant execute on function public.staff_save_bake_defaults(jsonb, uuid) to service_role;
grant execute on function public.staff_set_special_days(jsonb, uuid) to service_role;
grant execute on function public.staff_reset_bake_day(uuid, uuid) to service_role;
grant execute on function public.list_bake_days(date, date) to service_role;

-- As before, using the day's own pick-up interval instead of one hour.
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

-- Fill in the coming weeks now; the nightly job keeps it going.
select public.sync_bake_days();
