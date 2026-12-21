import { NextResponse } from "next/server";
import { getOrderForView } from "@/lib/order-view";
import { apiError } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Polled by the payment-return page. Needs the private view token. */
export async function GET(req: Request, ctx: { params: Promise<{ orderNo: string }> }) {
  const { orderNo } = await ctx.params;
  const token = new URL(req.url).searchParams.get("t");
  const order = await getOrderForView(orderNo, token);
  if (!order) return apiError(404, "NOT_FOUND", "Order not found.");
  return NextResponse.json(
    { orderNo: order.orderNo, status: order.displayStatus, paidAt: order.paidAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
