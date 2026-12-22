-- Analytics for the owner, and a note of how much of an order was refunded.
--
-- All figures are worked out here because the API returns at most 1,000 rows per request.
-- Every tab reads the same `sale` view, so their totals agree.
-- Additive for the running app: the previous version keeps working with this applied.

-- ---------------------------------------------------------------------------
-- Refunds. The money is returned in the HitPay dashboard; this only records the amount.
-- The order's status is left alone, so a part refund never stops an order being collected.
-- ---------------------------------------------------------------------------
alter table public.orders
  add column refunded_cents int not null default 0,
  add constraint orders_refunded_cents_check check (refunded_cents between 0 and total_cents);

create index orders_paid_at_idx on public.orders (paid_at) where not is_test;

-- Set the total refunded so far on a paid order (0 clears a mistake).
create or replace function public.staff_record_refund(p_order_id uuid, p_refunded_cents int, p_staff_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Order not found.');
  end if;
  if v_order.is_test or v_order.paid_at is null then
    return jsonb_build_object('ok', false, 'message', 'Only a paid order can have a refund.');
  end if;
  if p_refunded_cents is null or p_refunded_cents < 0 or p_refunded_cents > v_order.total_cents then
    return jsonb_build_object('ok', false, 'message', 'The refund can''t be more than the order total.');
  end if;
  if p_refunded_cents = v_order.refunded_cents then
    return jsonb_build_object('ok', true);
  end if;

  update public.orders set refunded_cents = p_refunded_cents, updated_at = now() where id = p_order_id;
  insert into public.order_event (order_id, type, actor, data)
  values (p_order_id, 'refund_recorded', 'staff:' || p_staff_id,
          jsonb_build_object('from_cents', v_order.refunded_cents, 'to_cents', p_refunded_cents));
  insert into public.audit_log (staff_user_id, action, entity, entity_id, before, after)
  values (p_staff_id, 'order.refund', 'orders', p_order_id::text,
          jsonb_build_object('refunded_cents', v_order.refunded_cents), jsonb_build_object('refunded_cents', p_refunded_cents));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------------
-- What counts as a sale: real orders that were paid and kept, dated by when they were paid.
-- The statuses match PAID_STATUSES in src/lib/admin-data.ts ("ready" is only on old orders).
-- ---------------------------------------------------------------------------
create view public.sale with (security_invoker = true) as
  select o.id, o.order_no, o.customer_id, o.bake_day_id,
         o.total_cents, o.discount_cents, o.refunded_cents,
         o.total_cents - o.refunded_cents as net_cents,
         coalesce(o.paid_at, o.created_at) as sold_at
  from public.orders o
  where not o.is_test
    and o.status in ('paid', 'paid_overbooked', 'in_production', 'ready', 'completed', 'partially_refunded')
    and (o.refunded_cents = 0 or o.refunded_cents < o.total_cents);
revoke all on public.sale from public, anon, authenticated;
grant select on public.sale to service_role;

-- Which column of a chart a moment falls in, counting from 0 at the start of the period.
create or replace function public.analytics_bucket(p_at timestamptz, p_from timestamptz, p_unit text) returns int
language sql stable set search_path = public as $$
  select case p_unit
    when 'hour' then floor(extract(epoch from p_at - p_from) / 3600)
    when 'day' then floor(extract(epoch from p_at - p_from) / 86400)
    when 'week' then floor(extract(epoch from p_at - p_from) / 604800)
    when 'month' then
      (extract(year from p_at at time zone 'Asia/Kuala_Lumpur') - extract(year from p_from at time zone 'Asia/Kuala_Lumpur')) * 12
      + extract(month from p_at at time zone 'Asia/Kuala_Lumpur') - extract(month from p_from at time zone 'Asia/Kuala_Lumpur')
  end::int;
$$;

-- Headline sales figures for one period. Periods include p_from and stop just before p_to.
create or replace function public.analytics_sales_totals(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sales_cents', (select coalesce(sum(net_cents), 0) from sale where sold_at >= p_from and sold_at < p_to),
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

create or replace function public.analytics_sales(
  p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text,
  p_days_from date, p_days_to date
) returns jsonb
language sql stable security definer set search_path = public as $$
  with cur as (
    select s.*, s.sold_at at time zone 'Asia/Kuala_Lumpur' as local_at
    from sale s where s.sold_at >= p_from and s.sold_at < p_to
  )
  select jsonb_build_object(
    'current', analytics_sales_totals(p_from, p_to),
    'previous', analytics_sales_totals(p_prev_from, p_prev_to),
    'series', (select coalesce(jsonb_agg(t order by t.bucket), '[]') from (
      select analytics_bucket(sold_at, p_from, p_unit) as bucket, sum(net_cents) as sales_cents, count(*) as orders
      from cur group by 1) t),
    'previous_series', (select coalesce(jsonb_agg(t order by t.bucket), '[]') from (
      select analytics_bucket(sold_at, p_prev_from, p_unit) as bucket, sum(net_cents) as sales_cents, count(*) as orders
      from sale where sold_at >= p_prev_from and sold_at < p_prev_to group by 1) t),
    'weekdays', (select coalesce(jsonb_agg(t), '[]') from (
      select extract(isodow from local_at)::int as weekday, sum(net_cents) as sales_cents, count(*) as orders
      from cur group by 1) t),
    'hours', (select coalesce(jsonb_agg(t), '[]') from (
      select extract(hour from local_at)::int as hour, sum(net_cents) as sales_cents, count(*) as orders
      from cur group by 1) t),
    -- By collection date, whenever the orders were paid.
    'pickup_days', (select coalesce(jsonb_agg(t order by t.date), '[]') from (
      select b.id, b.date, b.capacity_units, bake_day_used_units(b.id) as used_units,
             count(s.id) as orders, coalesce(sum(s.net_cents), 0) as sales_cents
      from bake_day b left join sale s on s.bake_day_id = b.id
      where b.date between p_days_from and p_days_to
        and (b.status <> 'cancelled' or s.id is not null)
      group by b.id) t),
    'methods', (select coalesce(jsonb_agg(t order by t.sales_cents desc), '[]') from (
      select pay.method, sum(cur.net_cents) as sales_cents, count(*) as orders
      from cur left join lateral (
        select p.method from payment p where p.order_id = cur.id and p.status = 'succeeded' order by p.created_at limit 1
      ) pay on true group by 1) t),
    'cancelled', (select jsonb_build_object(
        'orders', count(*), 'total_cents', coalesce(sum(total_cents), 0), 'refunded_cents', coalesce(sum(refunded_cents), 0))
      from orders where not is_test and status = 'cancelled' and paid_at >= p_from and paid_at < p_to),
    'refunds', (select jsonb_build_object('orders', count(*), 'refunded_cents', coalesce(sum(refunded_cents), 0))
      from orders where not is_test and status <> 'cancelled' and refunded_cents > 0 and paid_at >= p_from and paid_at < p_to),
    'awaiting_refund', (select coalesce(jsonb_agg(t order by t.paid_at), '[]') from (
      select order_no, paid_at, total_cents - refunded_cents as due_cents
      from orders where not is_test and status = 'cancelled' and refunded_cents < total_cents
        and paid_at >= p_from and paid_at < p_to
      order by paid_at limit 20) t)
  );
$$;

-- Buyers in one period. New = first ever sale is inside the period; returning = bought before it started.
create or replace function public.analytics_customer_totals(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  with buyers as (
    select s.customer_id, sum(s.net_cents) as cents,
           not exists (select 1 from sale b where b.customer_id = s.customer_id and b.sold_at < p_from) as is_new
    from sale s where s.sold_at >= p_from and s.sold_at < p_to
    group by s.customer_id
  )
  select jsonb_build_object(
    'new', count(*) filter (where is_new), 'returning', count(*) filter (where not is_new),
    'new_cents', coalesce(sum(cents) filter (where is_new), 0),
    'returning_cents', coalesce(sum(cents) filter (where not is_new), 0))
  from buyers;
$$;

create or replace function public.analytics_customers(
  p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text, p_quiet_days int default 60
) returns jsonb
language sql stable security definer set search_path = public as $$
  with per_customer as (
    select customer_id, count(*) as orders, sum(net_cents) as spent_cents, min(sold_at) as first_at, max(sold_at) as last_at
    from sale group by customer_id
  ), gaps as (
    select extract(epoch from sold_at - lag(sold_at) over (partition by customer_id order by sold_at)) / 86400 as days from sale
  ), quiet as (
    select customer_id, orders, spent_cents, last_at from per_customer where last_at < now() - make_interval(days => p_quiet_days)
  ), never as (
    select o.customer_id, count(*) as attempts, max(o.created_at) as last_at
    from orders o where not o.is_test
    group by o.customer_id
    having bool_and(o.paid_at is null)
       and not bool_or(o.status = 'pending_payment' and o.hold_expires_at > now())
  )
  select jsonb_build_object(
    'current', analytics_customer_totals(p_from, p_to),
    'previous', analytics_customer_totals(p_prev_from, p_prev_to),
    'buyers_ever', (select count(*) from per_customer),
    'repeat_ever', (select count(*) from per_customer where orders >= 2),
    'median_gap_days', (select percentile_cont(0.5) within group (order by days) from gaps where days is not null),
    -- A customer is new in the column of their first ever sale, and returning in later ones.
    'series', (select coalesce(jsonb_agg(t order by t.bucket), '[]') from (
      select bucket, count(*) filter (where is_first) as new, count(*) filter (where not is_first) as returning
      from (select analytics_bucket(s.sold_at, p_from, p_unit) as bucket, s.customer_id, bool_or(s.sold_at = c.first_at) as is_first
            from sale s join per_customer c using (customer_id)
            where s.sold_at >= p_from and s.sold_at < p_to group by 1, 2) b
      group by bucket) t),
    'top', (select coalesce(jsonb_agg(t order by t.spent_cents desc, t.last_at desc), '[]') from (
      select c.id, c.name, count(*) as orders, sum(s.net_cents) as spent_cents, max(s.sold_at) as last_at
      from sale s join customer c on c.id = s.customer_id
      where s.sold_at >= p_from and s.sold_at < p_to
      group by c.id order by sum(s.net_cents) desc, max(s.sold_at) desc limit 20) t),
    'quiet_count', (select count(*) from quiet),
    'quiet', (select coalesce(jsonb_agg(t order by t.spent_cents desc, t.last_at desc), '[]') from (
      select c.id, c.name, q.orders, q.spent_cents, q.last_at
      from quiet q join customer c on c.id = q.customer_id
      order by q.spent_cents desc, q.last_at desc limit 20) t),
    'never_paid_count', (select count(*) from never),
    'never_paid', (select coalesce(jsonb_agg(t order by t.last_at desc), '[]') from (
      select c.id, c.name, n.attempts, n.last_at
      from never n join customer c on c.id = n.customer_id
      order by n.last_at desc limit 20) t)
  );
$$;

-- Product figures. Items are shown under their current names; a renamed item keeps its history.
create or replace function public.analytics_products(
  p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text,
  p_item uuid default null       -- a product or one of its sizes, for its own chart
) returns jsonb
language sql stable security definer set search_path = public as $$
  with lines as (
    select i.order_id, i.variant_id, v.product_id, i.qty, i.line_total_cents, s.sold_at,
           s.sold_at >= p_from and s.sold_at < p_to as cur,
           s.sold_at >= p_prev_from and s.sold_at < p_prev_to as prev
    from sale s join order_item i on i.order_id = s.id join product_variant v on v.id = i.variant_id
    where (s.sold_at >= p_from and s.sold_at < p_to) or (s.sold_at >= p_prev_from and s.sold_at < p_prev_to)
  ), sums as (
    select product_id, variant_id,   -- variant_id is null on the row for the whole product
           coalesce(sum(qty) filter (where cur), 0) as qty,
           coalesce(sum(line_total_cents) filter (where cur), 0) as sales_cents,
           count(distinct order_id) filter (where cur) as orders,
           coalesce(sum(qty) filter (where prev), 0) as prev_qty,
           coalesce(sum(line_total_cents) filter (where prev), 0) as prev_sales_cents
    from lines group by grouping sets ((product_id, variant_id), (product_id))
  ), menu as (
    select p.id as product_id, v.id as variant_id, p.name, v.label, v.size, p.category, p.sort, v.sort as variant_sort,
           p.is_active and v.is_active
             and (p.available_from is null or p.available_from <= (now() at time zone 'Asia/Kuala_Lumpur')::date)
             and (p.available_until is null or p.available_until >= (now() at time zone 'Asia/Kuala_Lumpur')::date) as on_menu
    from product p join product_variant v on v.product_id = p.id
    union all
    select p.id, null, p.name, '', null, p.category, p.sort, 0,
           p.is_active and exists (select 1 from product_variant v where v.product_id = p.id and v.is_active)
             and (p.available_from is null or p.available_from <= (now() at time zone 'Asia/Kuala_Lumpur')::date)
             and (p.available_until is null or p.available_until >= (now() at time zone 'Asia/Kuala_Lumpur')::date)
    from product p
  ), in_order as (
    select distinct order_id, product_id from lines where cur
  )
  select jsonb_build_object(
    'orders', (select count(*) from sale where sold_at >= p_from and sold_at < p_to),
    'net_cents', (select coalesce(sum(net_cents), 0) from sale where sold_at >= p_from and sold_at < p_to),
    'refunded_cents', (select coalesce(sum(refunded_cents), 0) from sale where sold_at >= p_from and sold_at < p_to),
    'discount_cents', (select coalesce(sum(discount_cents), 0) from sale where sold_at >= p_from and sold_at < p_to),
    'rows', (select coalesce(jsonb_agg(t order by t.sort, t.name, t.variant_sort), '[]') from (
      select m.*, coalesce(s.qty, 0) as qty, coalesce(s.sales_cents, 0) as sales_cents, coalesce(s.orders, 0) as orders,
             coalesce(s.prev_qty, 0) as prev_qty, coalesce(s.prev_sales_cents, 0) as prev_sales_cents
      from menu m left join sums s on s.product_id = m.product_id and s.variant_id is not distinct from m.variant_id
      where m.on_menu or s.product_id is not null) t),
    'pairs', (select coalesce(jsonb_agg(t order by t.orders desc, t.a, t.b), '[]') from (
      select pa.name as a, pb.name as b, count(*) as orders
      from in_order x join in_order y on y.order_id = x.order_id and x.product_id < y.product_id
      join product pa on pa.id = x.product_id join product pb on pb.id = y.product_id
      group by pa.id, pb.id having count(*) >= 2
      order by count(*) desc, pa.name, pb.name limit 10) t),
    'item_series', (select coalesce(jsonb_agg(t order by t.bucket), '[]') from (
      select analytics_bucket(sold_at, p_from, p_unit) as bucket, sum(qty) as qty, sum(line_total_cents) as sales_cents
      from lines where cur and p_item in (variant_id, product_id) group by 1) t)
  );
$$;

-- ---------------------------------------------------------------------------
-- Customer list: as before, but spending is after refunds and a fully refunded order is not a purchase,
-- so it agrees with Analytics.
-- ---------------------------------------------------------------------------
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
    select s.customer_id,
           count(*)::int as order_count,
           sum(s.net_cents)::bigint as spent_cents,
           (array_agg(s.order_no order by s.sold_at desc))[1] as last_order_no,
           max(s.sold_at) as last_bought_at
    from public.sale s
    group by s.customer_id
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

-- Only the server (service role) may call these.
revoke execute on function public.staff_record_refund(uuid, int, uuid) from public, anon, authenticated;
revoke execute on function public.analytics_bucket(timestamptz, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.analytics_sales_totals(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.analytics_sales(timestamptz, timestamptz, timestamptz, timestamptz, text, date, date) from public, anon, authenticated;
revoke execute on function public.analytics_customer_totals(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.analytics_customers(timestamptz, timestamptz, timestamptz, timestamptz, text, int) from public, anon, authenticated;
revoke execute on function public.analytics_products(timestamptz, timestamptz, timestamptz, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.staff_record_refund(uuid, int, uuid) to service_role;
grant execute on function public.analytics_bucket(timestamptz, timestamptz, text) to service_role;
grant execute on function public.analytics_sales_totals(timestamptz, timestamptz) to service_role;
grant execute on function public.analytics_sales(timestamptz, timestamptz, timestamptz, timestamptz, text, date, date) to service_role;
grant execute on function public.analytics_customer_totals(timestamptz, timestamptz) to service_role;
grant execute on function public.analytics_customers(timestamptz, timestamptz, timestamptz, timestamptz, text, int) to service_role;
grant execute on function public.analytics_products(timestamptz, timestamptz, timestamptz, timestamptz, text, uuid) to service_role;
