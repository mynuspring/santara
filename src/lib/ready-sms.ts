import "server-only";
import { db } from "@/lib/supabase/server";
import { customerChannel } from "@/lib/messaging";
import { orderReady } from "@/lib/messaging/templates";
import { holdMessage, releaseMessage, requeueMessage, sendNotification } from "@/lib/notifications";
import { formatBakeDate, formatClock, todayMY } from "@/lib/time";

export interface ReadySmsResult {
  sent: number;
  failed: number;
  /** true when neither WhatsApp nor SMS is set up, so nothing was sent */
  off: boolean;
}

const CONCURRENCY = 10;
/** Strive keeps one set of values per customer, so a quick second message could overwrite the first. */
const SAME_CUSTOMER_GAP_MS = 5_000;
const LOOKUP_BATCH = 100; // ids travel in the request address, so keep each lookup short

export function smsEnabled(): boolean {
  return customerChannel("order_ready") !== null;
}

/**
 * Tell customers by WhatsApp or SMS that their orders are ready. The message goes to the person who ordered,
 * because they arrange the collection (themselves, a friend or a rider).
 * Each order is messaged once, unless staff press "Send again" (`again`).
 */
export async function sendReadySms(orderIds: string[], opts: { again?: boolean } = {}): Promise<ReadySmsResult> {
  const result: ReadySmsResult = { sent: 0, failed: 0, off: false };
  const channel = customerChannel("order_ready");
  if (!channel) return { ...result, off: true };
  if (orderIds.length === 0) return result;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const orders: any[] = [];
  for (let i = 0; i < orderIds.length; i += LOOKUP_BATCH) {
    const { data, error } = await db()
      .from("orders")
      .select("id, order_no, customer (name, phone_e164), bake_day (date, pickup_start, pickup_end)")
      .in("id", orderIds.slice(i, i + LOOKUP_BATCH))
      .eq("status", "ready");
    if (error) {
      console.error("[ready-sms] could not load orders", error);
      result.failed += Math.min(LOOKUP_BATCH, orderIds.length - i);
      continue;
    }
    orders.push(...(data ?? []));
  }

  const today = todayMY();
  const byPhone = new Map<string, typeof orders>();
  for (const o of orders) byPhone.set(o.customer.phone_e164, [...(byPhone.get(o.customer.phone_e164) ?? []), o]);
  const next = byPhone.values();
  const sendAll = async (sameCustomer: typeof orders) => {
    for (const [i, o] of sameCustomer.entries()) {
      if (i > 0 && channel === "whatsapp") await new Promise((r) => setTimeout(r, SAME_CUSTOMER_GAP_MS));
      try {
        const message = orderReady(channel, o.customer.phone_e164, {
          name: o.customer.name,
          orderNo: o.order_no,
          when: o.bake_day.date === today ? "today" : formatBakeDate(o.bake_day.date),
          pickupHours: `${formatClock(o.bake_day.pickup_start)} to ${formatClock(o.bake_day.pickup_end)}`,
        });
        await holdMessage(o.id, message);
        const id = opts.again ? await requeueMessage(o.id, message) : await releaseMessage(o.id, message.template);
        if (!id) continue; // already messaged, or being sent right now
        if ((await sendNotification(id)) === "sent") result.sent++;
        else result.failed++;
      } catch (err) {
        console.error(`[ready-sms] ${o.order_no}`, err);
        result.failed++;
      }
    }
  };
  const worker = async () => {
    for (const sameCustomer of next) await sendAll(sameCustomer);
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return result;
}
