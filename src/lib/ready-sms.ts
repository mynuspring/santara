import "server-only";
import { db } from "@/lib/supabase/server";
import { getSender } from "@/lib/messaging";
import { orderReady } from "@/lib/messaging/templates";
import { holdMessage, releaseMessage, requeueMessage, sendNotification } from "@/lib/notifications";
import { formatBakeDate, formatClock, todayMY } from "@/lib/time";

export interface ReadySmsResult {
  sent: number;
  failed: number;
  /** true when no SMS provider is set up, so nothing was sent */
  off: boolean;
}

const CONCURRENCY = 10;
const LOOKUP_BATCH = 100; // ids travel in the request address, so keep each lookup short

export function smsEnabled(): boolean {
  return getSender("sms") !== null;
}

/**
 * Text customers that their orders are ready. The text goes to the person who ordered,
 * because they arrange the collection (themselves, a friend or a rider).
 * Each order is texted once, unless staff press "Send again" (`again`).
 */
export async function sendReadySms(orderIds: string[], opts: { again?: boolean } = {}): Promise<ReadySmsResult> {
  const result: ReadySmsResult = { sent: 0, failed: 0, off: !smsEnabled() };
  if (result.off || orderIds.length === 0) return result;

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
  const next = orders.values();
  const worker = async () => {
    for (const o of next) {
      try {
        const message = orderReady(o.customer.phone_e164, {
          name: o.customer.name,
          orderNo: o.order_no,
          when: o.bake_day.date === today ? "today" : formatBakeDate(o.bake_day.date),
          pickupHours: `${formatClock(o.bake_day.pickup_start)} to ${formatClock(o.bake_day.pickup_end)}`,
        });
        await holdMessage(o.id, message);
        const id = opts.again ? await requeueMessage(o.id, message) : await releaseMessage(o.id, message.template);
        if (!id) continue; // already texted, or being sent right now
        if ((await sendNotification(id)) === "sent") result.sent++;
        else result.failed++;
      } catch (err) {
        console.error(`[ready-sms] ${o.order_no}`, err);
        result.failed++;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return result;
}
