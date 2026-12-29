import "server-only";
import { netSalesCents } from "@/lib/pricing";
import { db } from "@/lib/supabase/server";
import { PAID_STATUSES } from "@/lib/admin-data";
import { customerSearch, summarisePurchases, type CustomerSort, type CustomerView } from "@/lib/customers";

export const CUSTOMERS_PER_PAGE = 50;

export interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  marketingOptIn: boolean;
  orderCount: number;
  spentCents: number;
  lastOrderNo: string | null;
  lastBoughtAt: string | null;
}

/** One page of the customer list. `total` counts every match, not just this page. */
export async function listCustomers(f: { view: CustomerView; sort: CustomerSort; q?: string; page: number }) {
  const { name, phone } = customerSearch(f.q);
  const { data, error } = await db().rpc("staff_list_customers", {
    p_view: f.view,
    p_name: name,
    p_phone: phone,
    p_sort: f.sort,
    p_limit: CUSTOMERS_PER_PAGE,
    p_offset: (f.page - 1) * CUSTOMERS_PER_PAGE,
  });
  if (error) throw new Error(error.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = data ?? [];
  const customers: CustomerRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone_e164,
    email: r.email,
    marketingOptIn: r.marketing_opt_in,
    orderCount: r.order_count,
    spentCents: r.spent_cents,
    lastOrderNo: r.last_order_no,
    lastBoughtAt: r.last_bought_at,
  }));
  return { customers, total: Number(rows[0]?.matching_count ?? 0) };
}

/** A customer with every order they placed, newest first, or null. */
export async function getCustomer(id: string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const [{ data: c, error }, { data: rows, error: e2 }] = await Promise.all([
    db().from("customer").select("id, name, phone_e164, email, marketing_opt_in").eq("id", id).maybeSingle(),
    db()
      .from("orders")
      .select(
        "order_no, status, total_cents, refunded_cents, sst_cents, created_at, paid_at, bake_day!inner (date), " +
          "order_item (product_name_snapshot, variant_label_snapshot, cut, option_label, qty)",
      )
      .eq("customer_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (error || e2) throw new Error((error ?? e2)!.message);
  if (!c) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const orders = (rows ?? []).map((o: any) => ({
    orderNo: o.order_no as string,
    status: o.status as string,
    // Fully refunded orders are not purchases
    paid: (PAID_STATUSES as readonly string[]).includes(o.status) && (o.refunded_cents === 0 || o.refunded_cents < o.total_cents),
    /** After refunds, without SST, like the customer list and Analytics */
    salesCents: netSalesCents(o),
    /** What they paid, after refunds */
    totalCents: (o.total_cents - o.refunded_cents) as number,
    refundedCents: o.refunded_cents as number,
    createdAt: o.created_at as string,
    boughtAt: (o.paid_at ?? o.created_at) as string,
    bakeDate: o.bake_day.date as string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: o.order_item.map((i: any) => ({
      productName: i.product_name_snapshot as string,
      details: [i.variant_label_snapshot, i.option_label, i.cut].filter(Boolean).join(" · "),
      qty: i.qty as number,
    })) as { productName: string; details: string; qty: number }[],
  }));
  return {
    id: c.id as string,
    name: c.name as string,
    phone: c.phone_e164 as string,
    email: c.email as string | null,
    marketingOptIn: c.marketing_opt_in as boolean,
    orders,
    summary: summarisePurchases(orders.map((o) => ({ ...o, totalCents: o.salesCents }))),
  };
}
