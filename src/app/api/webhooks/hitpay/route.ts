import { NextResponse } from "next/server";
import { amountToCents, verifyWebhookSignature, type PaymentRequestEvent } from "@/lib/hitpay";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { releaseMessage, sendNotification } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * HitPay event webhook (Dashboard > Developers > Webhooks, event payment_request.completed).
 * The only place an order becomes paid. Verified by HMAC, idempotent on the payment request id.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("hitpay-signature");
  if (!verifyWebhookSignature(raw, signature, env.hitpayWebhookSalt())) {
    console.warn("[webhooks/hitpay] invalid signature");
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const object = req.headers.get("hitpay-event-object");
  const type = req.headers.get("hitpay-event-type");
  let event: PaymentRequestEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  // Acknowledge events we don't act on so HitPay stops retrying them.
  if (object !== "payment_request" || type !== "completed" || event.status !== "completed") {
    return NextResponse.json({ ok: true, ignored: `${object}.${type}` });
  }
  if (!event.reference_number || !event.id) {
    return NextResponse.json({ ok: true, ignored: "no reference" });
  }

  const amountCents = amountToCents(event.amount);
  const method = event.payments?.[0]?.payment_type ?? null;
  const { data, error } = await db().rpc("mark_order_paid", {
    p_order_no: event.reference_number,
    p_provider_ref: event.id,
    p_amount_cents: Number.isNaN(amountCents) ? -1 : amountCents,
    p_currency: event.currency ?? "",
    p_method: method,
    p_raw: event,
  });
  if (error) {
    console.error("[webhooks/hitpay] mark_order_paid failed", error);
    return NextResponse.json({ error: "temporary failure" }, { status: 500 }); // HitPay retries
  }

  const result = data as { ok: boolean; code?: string; status?: string; notify?: boolean };
  if (!result.ok) {
    // Unknown order or amount mismatch: logged on the order; nothing to retry.
    console.error(`[webhooks/hitpay] ${result.code} for ${event.reference_number} (${event.id})`);
    return NextResponse.json({ ok: false, code: result.code });
  }
  if (result.status === "paid_overbooked") {
    console.error(`[webhooks/hitpay] ${event.reference_number} paid after its hold expired and the day is full`);
  }

  if (result.notify) {
    const { data: order } = await db().from("orders").select("id").eq("order_no", event.reference_number).single();
    if (order) {
      const id = await releaseMessage(order.id, "order_confirmed");
      if (id) await sendNotification(id); // failures stay queued for the cron retry
    }
  }
  return NextResponse.json({ ok: true, status: result.status });
}
