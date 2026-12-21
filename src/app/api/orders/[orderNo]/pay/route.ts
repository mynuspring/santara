import { NextResponse } from "next/server";
import { getOrderForView } from "@/lib/order-view";
import { startPayment, statusPath } from "@/lib/orders";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { apiError } from "@/lib/api";

export const dynamic = "force-dynamic";

/** New HitPay payment request for an unpaid order whose capacity hold is still valid. */
export async function POST(req: Request, ctx: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await ctx.params;
  const token = new URL(req.url).searchParams.get("t");
  const order = await getOrderForView(orderNo, token);
  if (!order || !token) return apiError(404, "NOT_FOUND", "Order not found.");
  if (order.displayStatus !== "pending_payment") {
    return apiError(409, "DAY_CLOSED", "This order can no longer be paid. Please place a new order.");
  }

  const { data: c } = await db()
    .from("orders")
    .select("customer (name, email, phone_e164)")
    .eq("id", order.id)
    .single();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const customer = (c as any)?.customer;
  try {
    const checkoutUrl = await startPayment({
      orderId: order.id,
      orderNo: order.orderNo,
      totalCents: order.totalCents,
      name: customer?.name ?? order.customerName,
      email: customer?.email ?? undefined,
      phone: customer?.phone_e164,
      redirectUrl: `${env.siteUrl()}${statusPath(order.orderNo, token)}`,
    });
    return NextResponse.json({ checkoutUrl });
  } catch (err) {
    console.error("[api/orders/pay]", err);
    return apiError(502, "PAYMENT_FAILED", "Couldn't open the payment page. Please try again.");
  }
}
