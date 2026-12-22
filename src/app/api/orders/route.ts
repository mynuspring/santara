import { NextResponse, type NextRequest } from "next/server";
import { orderInputSchema } from "@/lib/order-input";
import { createOrder } from "@/lib/orders";
import { PHONE_COOKIE } from "@/lib/phone-verification";
import { apiError, type ErrorCode } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = orderInputSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return apiError(400, "VALIDATION", issue?.message ?? "Invalid request", { field: issue?.path.join(".") });
  }
  try {
    const result = await createOrder(parsed.data, { phoneCookie: req.cookies.get(PHONE_COOKIE)?.value });
    if (!result.ok) return apiError(result.status, result.code as ErrorCode, result.message, result.extra);
    return NextResponse.json(
      { orderNo: result.orderNo, checkoutUrl: result.checkoutUrl, statusUrl: result.statusUrl },
      { status: 201 },
    );
  } catch (err) {
    console.error("[api/orders]", err);
    return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
  }
}
