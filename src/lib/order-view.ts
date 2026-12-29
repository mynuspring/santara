import "server-only";
import { db } from "@/lib/supabase/server";
import { tokenMatches } from "@/lib/tokens";

export interface OrderView {
  id: string;
  orderNo: string;
  status: string;
  /** pending_payment whose hold has run out is shown as expired */
  displayStatus: string;
  customerName: string;
  collectorName: string | null;
  isTest: boolean;
  remarks: string | null;
  subtotalCents: number;
  discountCents: number;
  sstPercent: number;
  sstCents: number;
  totalCents: number;
  holdExpiresAt: string | null;
  paidAt: string | null;
  /** The time the customer chose; null on orders placed before times were offered */
  pickup: { from: string; to: string } | null;
  bakeDay: { id: string; date: string; pickupStart: string; pickupEnd: string };
  items: {
    productName: string;
    variantLabel: string;
    cut: string | null;
    optionLabel: string | null;
    qty: number;
    lineTotalCents: number;
    sstApplies: boolean;
  }[];
}

/** Load an order for the customer status page. Returns null unless the view token matches. */
export async function getOrderForView(orderNo: string, token: string | null): Promise<OrderView | null> {
  const { data, error } = await db()
    .from("orders")
    .select(
      "id, order_no, view_token_hash, status, is_test, collector_name, remarks, subtotal_cents, discount_cents, sst_percent, sst_cents, total_cents, hold_expires_at, paid_at, pickup_from, pickup_to, " +
        "customer (name), bake_day (id, date, pickup_start, pickup_end), " +
        "order_item (product_name_snapshot, variant_label_snapshot, cut, option_label, qty, line_total_cents, sst_applies)",
    )
    .eq("order_no", orderNo)
    .maybeSingle();
  if (error) throw new Error(`getOrderForView: ${error.message}`);
  if (!data) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const o = data as any;
  if (!tokenMatches(token, o.view_token_hash)) return null;

  const holdOver = o.status === "pending_payment" && o.hold_expires_at && new Date(o.hold_expires_at) <= new Date();
  return {
    id: o.id,
    orderNo: o.order_no,
    status: o.status,
    displayStatus: holdOver ? "expired" : o.status,
    customerName: o.customer?.name ?? "",
    collectorName: o.collector_name,
    isTest: o.is_test,
    remarks: o.remarks,
    subtotalCents: o.subtotal_cents,
    discountCents: o.discount_cents,
    sstPercent: Number(o.sst_percent),
    sstCents: o.sst_cents,
    totalCents: o.total_cents,
    holdExpiresAt: o.hold_expires_at,
    paidAt: o.paid_at,
    pickup: o.pickup_from ? { from: o.pickup_from, to: o.pickup_to } : null,
    bakeDay: {
      id: o.bake_day.id,
      date: o.bake_day.date,
      pickupStart: o.bake_day.pickup_start,
      pickupEnd: o.bake_day.pickup_end,
    },
    items: (o.order_item ?? []).map((i: Record<string, unknown>) => ({
      productName: i.product_name_snapshot as string,
      variantLabel: i.variant_label_snapshot as string,
      cut: (i.cut as string) ?? null,
      optionLabel: (i.option_label as string) ?? null,
      qty: i.qty as number,
      lineTotalCents: i.line_total_cents as number,
      sstApplies: i.sst_applies as boolean,
    })),
  };
}
