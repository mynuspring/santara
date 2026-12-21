-- Phase 2: staff actions on orders. Every change writes order_event and audit_log in one transaction.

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
    when 'paid'            then array['in_production', 'ready', 'completed', 'cancelled']::public.order_status[]
    when 'paid_overbooked' then array['paid', 'in_production', 'ready', 'completed', 'cancelled']::public.order_status[]
    when 'in_production'   then array['ready', 'completed', 'cancelled']::public.order_status[]
    when 'ready'           then array['completed', 'in_production']::public.order_status[]
    when 'completed'       then array['ready']::public.order_status[]          -- undo a mistaken "collected"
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

-- Mark every paid / in-production order of a bake day as ready. Returns the ids that changed.
create or replace function public.staff_mark_day_ready(p_bake_day_id uuid, p_staff_id uuid)
returns setof uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  r jsonb;
begin
  for v_id in
    select id from public.orders
     where bake_day_id = p_bake_day_id and status in ('paid', 'in_production')
     order by order_no
  loop
    r := public.staff_set_order_status(v_id, 'ready', p_staff_id, 'Marked ready in bulk');
    if (r->>'ok')::boolean then
      return next v_id;
    end if;
  end loop;
end $$;

create or replace function public.staff_add_note(p_order_id uuid, p_staff_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.order_event (order_id, type, actor, data)
  values (p_order_id, 'note', 'staff:' || p_staff_id, jsonb_build_object('note', left(p_note, 1000)));
end $$;

revoke execute on function public.staff_set_order_status(uuid, public.order_status, uuid, text) from public, anon, authenticated;
revoke execute on function public.staff_mark_day_ready(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.staff_add_note(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.staff_set_order_status(uuid, public.order_status, uuid, text) to service_role;
grant execute on function public.staff_mark_day_ready(uuid, uuid) to service_role;
grant execute on function public.staff_add_note(uuid, uuid, text) to service_role;

create index if not exists orders_order_no_trgm_idx on public.orders (order_no text_pattern_ops);
create index if not exists customer_phone_pattern_idx on public.customer (phone_e164 text_pattern_ops);
