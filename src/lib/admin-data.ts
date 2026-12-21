import "server-only";
import { db } from "@/lib/supabase/server";
import { addDays, formatBakeDate, formatClock, todayMY } from "@/lib/time";
import { orderReady } from "@/lib/messaging/templates";
export { productionTotals, type ProductionRow } from "@/lib/production";
import { holdMessage, releaseMessage, sendNotification } from "@/lib/notifications";

/** Statuses that count as a sale (capacity used, money received). */
export const PAID_STATUSES = ["paid", "paid_overbooked", "in_production", "ready", "completed", "partially_refunded"] as const;

export interface AdminBakeDay {
  id: string;
  date: string;
  status: string;
  cutoffAt: string;
  pickupStart: string;
  pickupEnd: string;
  capacityUnits: number;
  usedUnits: number;
  paidOrders: number;
  pendingOrders: number;
  revenueCents: number;
  note: string | null;
}

/** Bake days in a date range with sales figures. */
export async function listAdminBakeDays(from = addDays(todayMY(), -7), to = addDays(todayMY(), 90)): Promise<AdminBakeDay[]> {
  const { data: days, error } = await db()
    .from("bake_day")
    .select("id, date, status, cutoff_at, pickup_start, pickup_end, capacity_units, note")
    .gte("date", from)
    .lte("date", to)
    .order("date");
  if (error) throw new Error(error.message);
  if (!days?.length) return [];

  const { data: orders, error: e2 } = await db()
    .from("orders")
    .select("bake_day_id, status, capacity_units, total_cents, hold_expires_at")
    .in("bake_day_id", days.map((d) => d.id));
  if (e2) throw new Error(e2.message);

  const now = Date.now();
  return days.map((d) => {
    const mine = (orders ?? []).filter((o) => o.bake_day_id === d.id);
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
      capacityUnits: d.capacity_units,
      usedUnits: [...paid, ...held].reduce((s, o) => s + o.capacity_units, 0),
      paidOrders: paid.length,
      pendingOrders: held.length,
      revenueCents: paid.reduce((s, o) => s + o.total_cents, 0),
      note: d.note,
    };
  });
}

export interface AdminOrderRow {
  id: string;
  orderNo: string;
  status: string;
  bakeDate: string;
  customerName: string;
  customerPhone: string;
  collectorName: string | null;
  collectorPhone: string | null;
  totalCents: number;
  capacityUnits: number;
  createdAt: string;
  collectedAt: string | null;
  items: { productName: string; variantLabel: string; size: string; cut: string | null; optionLabel: string | null; qty: number }[];
}

const ORDER_SELECT =
  "id, order_no, status, total_cents, capacity_units, created_at, collected_at, collector_name, collector_phone, " +
  "customer!inner (name, phone_e164), bake_day!inner (date), " +
  "order_item (product_name_snapshot, variant_label_snapshot, size, cut, option_label, qty)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrder(o: any): AdminOrderRow {
  return {
    id: o.id,
    orderNo: o.order_no,
    status: o.status,
    bakeDate: o.bake_day.date,
    customerName: o.customer.name,
    customerPhone: o.customer.phone_e164,
    collectorName: o.collector_name,
    collectorPhone: o.collector_phone,
    totalCents: o.total_cents,
    capacityUnits: o.capacity_units,
    createdAt: o.created_at,
    collectedAt: o.collected_at,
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
  limit?: number;
}

/** Orders for the admin list and the collection desk. `q` matches order number, phone or name. */
export async function listOrders(f: OrderFilter): Promise<AdminOrderRow[]> {
  let query = db().from("orders").select(ORDER_SELECT).order("created_at", { ascending: false }).limit(f.limit ?? 200);
  if (f.bakeDayId) query = query.eq("bake_day_id", f.bakeDayId);
  if (f.status === "paid_all") query = query.in("status", [...PAID_STATUSES]);
  else if (f.status === "to_collect") query = query.in("status", ["paid", "paid_overbooked", "in_production", "ready"]);
  else if (f.status) query = query.eq("status", f.status);

  const q = f.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    if (/^snt/i.test(q) || /^\d{1,5}$/.test(q) || /^\d{4}-\d+$/.test(q)) {
      query = query.ilike("order_no", `%${q.replace(/[%_]/g, "")}%`);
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

export async function getAdminOrder(orderNo: string) {
  const { data, error } = await db()
    .from("orders")
    .select(
      "id, order_no, status, total_cents, subtotal_cents, discount_cents, capacity_units, created_at, collected_at, paid_at, " +
        "hold_expires_at, collector_name, collector_phone, remarks, " +
        "customer!inner (name, phone_e164, email), bake_day!inner (id, date, pickup_start, pickup_end), " +
        "order_item (product_name_snapshot, variant_label_snapshot, size, cut, option_label, qty, unit_price_cents, line_total_cents), " +
        "payment (provider_ref, amount_cents, method, status, created_at), " +
        "order_event (id, type, from_status, to_status, actor, data, created_at), " +
        "notification (template, recipient, status, attempts, error, sent_at)",
    )
    .eq("order_no", orderNo)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Queue and send the "ready for collection" WhatsApp for these orders.
 * It goes to the named collector, otherwise to the buyer. Once per order.
 */
export async function notifyReady(orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  const { data } = await db()
    .from("orders")
    .select("id, order_no, collector_name, collector_phone, customer (name, phone_e164), bake_day (date, pickup_start, pickup_end)")
    .in("id", orderIds);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const o of (data ?? []) as any[]) {
    const to = o.collector_phone ?? o.customer.phone_e164;
    const name = o.collector_name ?? o.customer.name;
    try {
      await holdMessage(
        o.id,
        orderReady(to, {
          name,
          orderNo: o.order_no,
          bakeDate: formatBakeDate(o.bake_day.date),
          pickupHours: `${formatClock(o.bake_day.pickup_start)} to ${formatClock(o.bake_day.pickup_end)}`,
        }),
      );
      const id = await releaseMessage(o.id, "order_ready");
      if (id) await sendNotification(id);
    } catch (err) {
      console.error(`[notifyReady] ${o.order_no}`, err);
    }
  }
}
