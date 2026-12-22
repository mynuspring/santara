-- Customer list for the admin panel. Read only; additive.
-- Totals are worked out here because the API returns at most 1,000 rows per request,
-- which would silently undercount once there are more orders than that.
-- "Bought" means the order was paid and kept: the same statuses as PAID_STATUSES in src/lib/admin-data.ts.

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
  where case p_view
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

revoke execute on function public.staff_list_customers(text, text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.staff_list_customers(text, text, text, text, int, int) to service_role;
