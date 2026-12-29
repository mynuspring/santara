import "server-only";
import { netSalesCents } from "@/lib/pricing";
import { db } from "@/lib/supabase/server";
import { orderNoPattern } from "@/lib/order-no";
import { addDays, dayRangeMY, todayMY } from "@/lib/time";
export { productionTotals, type ProductionRow } from "@/lib/production";

/** Statuses that count as a sale (capacity used, money received). */
export const PAID_STATUSES = ["paid", "paid_overbooked", "in_production", "completed", "partially_refunded"] as const;

export interface AdminBakeDay {
  id: string;
  date: string;
  status: string;
  cutoffAt: string;
  pickupStart: string;
  pickupEnd: string;
  slotMinutes: number;
  /** Set by hand, so it doesn't follow the weekly default */
  isSpecial: boolean;
  capacityUnits: number;
  usedUnits: number;
  paidOrders: number;
  pendingOrders: number;
  /** Any order at all, test orders included */
  hasOrders: boolean;
  /** After refunds, without SST */
  revenueCents: number;
  note: string | null;
}

/** Bake days in a date range with sales figures. Closed days nobody ordered for are left out unless asked for. */
export async function listAdminBakeDays(
  from = addDays(todayMY(), -7),
  to = addDays(todayMY(), 90),
  opts: { withEmptyClosed?: boolean } = {},
): Promise<AdminBakeDay[]> {
  const { data: days, error } = await db()
    .from("bake_day")
    .select("id, date, status, cutoff_at, pickup_start, pickup_end, slot_minutes, is_special, capacity_units, note")
    .gte("date", from)
    .lte("date", to)
    .order("date");
  if (error) throw new Error(error.message);
  if (!days?.length) return [];

  const { data: orders, error: e2 } = await db()
    .from("orders")
    .select("bake_day_id, status, capacity_units, total_cents, refunded_cents, sst_cents, hold_expires_at, is_test")
    .in("bake_day_id", days.map((d) => d.id));
  if (e2) throw new Error(e2.message);

  const now = Date.now();
  const list = days.map((d) => {
    const all = (orders ?? []).filter((o) => o.bake_day_id === d.id);
    const mine = all.filter((o) => !o.is_test);
    const paid = mine.filter((o) => (PAID_STATUSES as readonly string[]).includes(o.status));
    const held = mine.filter(
      (o) => o.status === "pending_payment" && o.hold_expires_at && new Date(o.hold_expires_at).getTime() > now,
    );
    return {
      id: d.id,
      date: d.date,
      status: d.status,
      cutoffAt: d.cutoff_at,
      pickupStart: d.pickup_start,
      pickupEnd: d.pickup_end,
      slotMinutes: d.slot_minutes,
      isSpecial: d.is_special,
      capacityUnits: d.capacity_units,
      usedUnits: [...paid, ...held].reduce((s, o) => s + o.capacity_units, 0),
      paidOrders: paid.length,
      pendingOrders: held.length,
      hasOrders: all.length > 0,
      revenueCents: paid.reduce((s, o) => s + netSalesCents(o), 0),
      note: d.note,
    };
  });
  return opts.withEmptyClosed ? list : list.filter((d) => d.hasOrders || !["closed", "cancelled"].includes(d.status));
}

export interface AdminOrderRow {
  id: string;
  orderNo: string;
  /** Placed by the owner without paying; never counted as a sale */
  isTest: boolean;
  status: string;
  bakeDate: string;
  /** The time the customer chose; null on orders placed before times were offered */
  pickupFrom: string | null;
  pickupTo: string | null;
  customerName: string;
  customerPhone: string;
  collectorName: string | null;
  collectorPhone: string | null;
  totalCents: number;
  refundedCents: number;
  capacityUnits: number;
  createdAt: string;
  collectedAt: string | null;
  remarks: string | null;
  bagCount: number;
  labelsPrintedAt: string | null;
  items: { productName: string; variantLabel: string; size: string; cut: string | null; optionLabel: string | null; qty: number }[];
}

const ORDER_SELECT =
  "id, order_no, is_test, status, total_cents, refunded_cents, capacity_units, created_at, collected_at, collector_name, collector_phone, remarks, " +
  "pickup_from, pickup_to, bag_count, labels_printed_at, " +
  "customer!inner (name, phone_e164), bake_day!inner (date), " +
  "order_item (product_name_snapshot, variant_label_snapshot, size, cut, option_label, qty)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrder(o: any): AdminOrderRow {
  return {
    id: o.id,
    orderNo: o.order_no,
    isTest: o.is_test,
    status: o.status,
    bakeDate: o.bake_day.date,
    pickupFrom: o.pickup_from,
    pickupTo: o.pickup_to,
    customerName: o.customer.name,
    customerPhone: o.customer.phone_e164,
    collectorName: o.collector_name,
    collectorPhone: o.collector_phone,
    totalCents: o.total_cents,
    refundedCents: o.refunded_cents,
    capacityUnits: o.capacity_units,
    createdAt: o.created_at,
    collectedAt: o.collected_at,
    remarks: o.remarks,
    bagCount: o.bag_count,
    labelsPrintedAt: o.labels_printed_at,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (o.order_item ?? []).map((i: any) => ({
      productName: i.product_name_snapshot,
      variantLabel: i.variant_label_snapshot,
      size: i.size,
      cut: i.cut,
      optionLabel: i.option_label,
      qty: i.qty,
    })),
  };
}

export interface OrderFilter {
  bakeDayId?: string;
  status?: string;
  q?: string;
  /** true: only test orders; false: only real ones; left out: both */
  test?: boolean;
  /** Only sales paid between these two Malaysian days, inclusive */
  paidBetween?: { from: string; to: string };
  limit?: number;
}

/** Orders for the admin list and the collection desk. `q` matches order number, phone or name. */
export async function listOrders(f: OrderFilter): Promise<AdminOrderRow[]> {
  let query = db().from("orders").select(ORDER_SELECT).order("created_at", { ascending: false }).limit(f.limit ?? 200);
  if (f.bakeDayId) query = query.eq("bake_day_id", f.bakeDayId);
  if (f.status === "paid_all") query = query.in("status", [...PAID_STATUSES]);
  else if (f.status === "to_collect") query = query.in("status", ["paid", "paid_overbooked", "in_production"]);
  else if (f.status) query = query.eq("status", f.status);

  if (f.test !== undefined) query = query.eq("is_test", f.test);

  if (f.paidBetween) {
    const { from, to } = dayRangeMY(f.paidBetween.from, f.paidBetween.to);
    query = query.eq("is_test", false).gte("paid_at", from).lt("paid_at", to);
  }

  const q = f.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const orderNo = orderNoPattern(q);
    if (orderNo) {
      query = query.ilike("order_no", orderNo);
    } else if (digits.length >= 6) {
      // match the last digits of the phone, however it was typed
      query = query.like("customer.phone_e164", `%${digits.slice(-8)}`);
    } else {
      query = query.ilike("customer.name", `%${q.replace(/[%_]/g, "")}%`);
    }
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapOrder);
}

/** How many test orders exist, so staff are reminded to clear them. */
export async function countTestOrders(): Promise<number> {
  const { count, error } = await db().from("orders").select("id", { count: "exact", head: true }).eq("is_test", true);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function getAdminOrder(orderNo: string) {
  const { data, error } = await db()
    .from("orders")
    .select(
      "id, order_no, is_test, status, total_cents, refunded_cents, subtotal_cents, discount_cents, sst_percent, sst_cents, capacity_units, created_at, collected_at, paid_at, " +
        "hold_expires_at, collector_name, collector_phone, remarks, pickup_from, pickup_to, bag_count, labels_printed_at, " +
        "customer!inner (id, name, phone_e164, email), bake_day!inner (id, date, pickup_start, pickup_end), " +
        "order_item (product_name_snapshot, variant_label_snapshot, size, cut, option_label, qty, unit_price_cents, line_total_cents, sst_applies), " +
        "payment (provider_ref, amount_cents, method, status, created_at), " +
        "order_event (id, type, from_status, to_status, actor, data, created_at), " +
        "notification (template, recipient, status, attempts, error, sent_at)",
    )
    .eq("order_no", orderNo)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
