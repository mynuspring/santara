-- Database tests for the weekly default and special days. Runs in a transaction and rolls back.
begin;

do $$
declare
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_staff uuid;
  v_variant uuid;
  v_fri date;
  v_mon date;
  v_fri_id uuid;
  v_order jsonb;
  d jsonb := '{"open_weekdays": [5, 6], "default_capacity_units": 600, "cutoff_days_before": 1, "cutoff_local_time": "20:00",
               "pickup_start": "10:00", "pickup_end": "17:00", "slot_minutes": 30, "booking_weeks": 4}';
  sp jsonb := '{"open": true, "note": "Raya", "capacity_units": 200, "pickup_start": "12:00", "pickup_end": "15:00",
                "slot_minutes": 45, "cutoff_days_before": 2, "cutoff_local_time": "18:00"}';
  r jsonb;
begin
  insert into staff_user (email, name, role) values ('test-weekly@example.com', 'Test', 'owner') returning id into v_staff;
  select v.id into v_variant from product_variant v where v.size = 'full' limit 1;
  select x::date into v_fri from generate_series(v_today + 8, v_today + 14, interval '1 day') x where extract(isodow from x) = 5;
  v_mon := v_fri + 3;

  -- The default fills in the coming weeks and running it again changes nothing
  assert (select count(*) from bake_day where date > v_today + 1 and not is_special) between 13 and 15, 'five weeks of Fri to Sun';
  assert sync_bake_days() = '{"added": 0, "updated": 0, "removed": 0, "closed": 0}', 'nothing to do twice';

  -- New default: Sundays go, the rest follow
  r := staff_save_bake_defaults(d, v_staff);
  assert (r->>'ok')::boolean and (r->>'removed')::int > 0, r::text;
  assert not exists (select 1 from bake_day where date >= v_today and extract(isodow from date) not in (5, 6)), 'only Fri and Sat';
  assert not exists (select 1 from bake_day where date > v_today + 28), 'four weeks ahead';
  assert (select capacity_units = 600 and slot_minutes = 30 and cutoff_at = ((v_fri - 1) + time '20:00') at time zone 'Asia/Kuala_Lumpur'
          from bake_day where date = v_fri), 'Friday follows the default';
  assert not (staff_save_bake_defaults(d || '{"open_weekdays": []}', v_staff)->>'ok')::boolean, 'needs a weekday';
  assert not (staff_save_bake_defaults(d || '{"pickup_end": "09:00"}', v_staff)->>'ok')::boolean, 'hours in order';

  -- Half-hour pick-up times are accepted, others are not
  select id into v_fri_id from bake_day where date = v_fri;
  v_order := jsonb_build_object(
    'bake_day_id', v_fri_id, 'phone_e164', '+60123456001', 'name', 'Weekly', 'view_token_hash', 'h',
    'subtotal_cents', 6800, 'total_cents', 6800, 'capacity_units', 2,
    'items', jsonb_build_array(jsonb_build_object(
      'variant_id', v_variant, 'product_name', 'Cake', 'variant_label', 'Full', 'size', 'full',
      'qty', 1, 'unit_price_cents', 6800, 'line_total_cents', 6800, 'capacity_units', 2)));
  assert create_order(v_order || '{"pickup_from": "10:15"}')->>'code' = 'SLOT_UNAVAILABLE', 'quarter past is not a slot';
  assert create_order(v_order || '{"pickup_from": "17:00"}')->>'code' = 'SLOT_UNAVAILABLE', 'closing time is not a slot';
  r := create_order(v_order || '{"pickup_from": "10:30"}');
  assert (r->>'ok')::boolean, r::text;
  assert (select pickup_to = '11:00' from orders where order_no = r->>'order_no'), 'half an hour long';

  -- A weekday that stops being open closes days with orders instead of deleting them, and can come back
  r := staff_save_bake_defaults(d || '{"open_weekdays": [6]}', v_staff);
  assert (r->>'closed')::int = 1 and (select status = 'closed' from bake_day where id = v_fri_id), r::text;
  perform staff_save_bake_defaults(d, v_staff);
  assert (select status = 'open' from bake_day where id = v_fri_id), 'Friday is back';

  -- Special closure: orders are kept, counted, and the default leaves it alone
  r := staff_set_special_days(jsonb_build_object('from', v_fri, 'to', v_fri + 1, 'open', false, 'note', 'Holiday'), v_staff);
  assert (r->>'ok')::boolean and (r->>'days')::int = 2 and (r->>'orders')::int = 1, r::text;
  assert create_order(v_order)->>'code' = 'DAY_CLOSED', 'closed to orders';
  perform staff_save_bake_defaults(d || '{"default_capacity_units": 700}', v_staff);
  assert (select status = 'closed' and capacity_units = 600 from bake_day where id = v_fri_id), 'default does not touch special days';

  -- Special opening on a day that is normally closed, with its own hours
  r := staff_set_special_days(sp || jsonb_build_object('from', v_mon, 'to', v_mon), v_staff);
  assert (r->>'ok')::boolean, r::text;
  assert (select is_orderable and slot_minutes = 45 and pickup_start = '12:00' and capacity_units = 200
                 and cutoff_at = ((v_mon - 2) + time '18:00') at time zone 'Asia/Kuala_Lumpur'
          from list_bake_days(v_mon, v_mon)), 'special Monday';
  r := staff_set_special_days(sp || jsonb_build_object('from', v_today, 'to', v_mon), v_staff);
  assert not (r->>'ok')::boolean, 'a passed cut-off is refused';
  r := staff_set_special_days(sp || jsonb_build_object('from', v_fri, 'to', v_fri, 'capacity_units', 1), v_staff);
  assert not (r->>'ok')::boolean, 'capacity below sold is refused';

  -- Back to default: Friday opens again, Monday goes away
  r := staff_reset_bake_day(v_fri_id, v_staff);
  assert (select status = 'open' and not is_special and note is null and capacity_units = 700 from bake_day where id = v_fri_id), 'reset Friday';
  r := staff_reset_bake_day((select id from bake_day where date = v_mon), v_staff);
  assert (r->>'ok')::boolean and not exists (select 1 from bake_day where date = v_mon), 'reset Monday';

  -- A day added straight into the table is kept
  insert into bake_day (date) values (v_mon);
  perform sync_bake_days();
  assert exists (select 1 from bake_day where date = v_mon and is_special), 'added by hand';

  raise notice 'All weekly bake day tests passed';
end $$;

rollback;
