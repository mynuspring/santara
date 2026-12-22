-- Order to collection workflow: bag labels, bulk ready and the "ready" SMS.
--
-- How the existing statuses map to the counter:
--   paid           -> to label (label not printed yet)
--   in_production  -> preparing (label printed and on the bag)
--   ready          -> ready to pick up (SMS sent)
--   completed      -> collected
-- Additive only: the previous version of the app keeps working with these columns in place.

alter table public.orders
  add column bag_count int not null default 1 check (bag_count between 1 and 20),
  add column labels_printed_at timestamptz;

-- Staff confirm the labels came out of the printer. New orders move on to "preparing".
create or replace function public.staff_mark_labels_printed(p_order_ids uuid[], p_staff_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
  v_count int := 0;
begin
  for v_order in
    select * from public.orders
     where id = any (p_order_ids) and status in ('paid', 'in_production', 'ready')
     order by id for update
  loop
    update public.orders set labels_printed_at = now(), updated_at = now() where id = v_order.id;
    insert into public.order_event (order_id, type, actor, data)
    values (v_order.id, 'labels_printed', 'staff:' || p_staff_id, jsonb_build_object('bags', v_order.bag_count));
    if v_order.status = 'paid' then
      perform public.staff_set_order_status(v_order.id, 'in_production', p_staff_id, null);
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Change how many bags an order fills. Labels say "Bag 1 of 2", so they need printing again.
create or replace function public.staff_set_bag_count(p_order_id uuid, p_bags int, p_staff_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
begin
  if p_bags is null or p_bags not between 1 and 20 then
    return jsonb_build_object('ok', false, 'message', 'Bags must be between 1 and 20.');
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status not in ('paid', 'in_production') then
    return jsonb_build_object('ok', false, 'message', 'Bags can only be changed before the order is ready.');
  end if;
  if v_order.bag_count <> p_bags then
    update public.orders set bag_count = p_bags, labels_printed_at = null, updated_at = now() where id = p_order_id;
    insert into public.order_event (order_id, type, actor, data)
    values (p_order_id, 'bags_changed', 'staff:' || p_staff_id, jsonb_build_object('from', v_order.bag_count, 'to', p_bags));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Mark the chosen orders ready. Orders that already moved on are skipped. Returns the ids that changed,
-- so each customer is messaged once even if two people press the button.
create or replace function public.staff_mark_orders_ready(p_order_ids uuid[], p_staff_id uuid)
returns setof uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from public.orders
     where id = any (p_order_ids) and status in ('paid', 'in_production')
     order by id for update
  loop
    if (public.staff_set_order_status(v_id, 'ready', p_staff_id, null)->>'ok')::boolean then
      return next v_id;
    end if;
  end loop;
end $$;

revoke execute on function public.staff_mark_labels_printed(uuid[], uuid) from public, anon, authenticated;
revoke execute on function public.staff_set_bag_count(uuid, int, uuid) from public, anon, authenticated;
revoke execute on function public.staff_mark_orders_ready(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.staff_mark_labels_printed(uuid[], uuid) to service_role;
grant execute on function public.staff_set_bag_count(uuid, int, uuid) to service_role;
grant execute on function public.staff_mark_orders_ready(uuid[], uuid) to service_role;
