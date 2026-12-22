"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { orderInputSchema, type OrderInput } from "@/lib/order-input";
import { createOrder } from "@/lib/orders";
import { requireStaff } from "@/lib/staff";
import { db } from "@/lib/supabase/server";

/** Place an order without paying. Owner only; the public POST /api/orders has no way to do this. */
export async function placeTestOrder(input: OrderInput) {
  const staff = await requireStaff(["owner"]);
  const parsed = orderInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: { code: "VALIDATION", message: parsed.error.issues[0]?.message ?? "Invalid request" } };
  }
  try {
    const result = await createOrder(parsed.data, { testBy: staff.id });
    if (!result.ok) return { error: { code: result.code, message: result.message } };
    // A path, not the full address, so a preview site stays on the preview.
    const { pathname, search } = new URL(result.statusUrl);
    return { checkoutUrl: pathname + search };
  } catch (err) {
    console.error("[admin/test-orders]", err);
    return { error: { code: "INTERNAL", message: "Something went wrong. Please try again." } };
  }
}

/** Delete one test order, or every test order when no orderId is sent. Real orders are never touched. */
export async function deleteTestOrders(_prev: { ok: boolean; message: string } | null, form: FormData) {
  const staff = await requireStaff(["owner"]);
  const id = z.string().uuid().optional().safeParse(form.get("orderId") ?? undefined);
  if (!id.success) return { ok: false, message: "Invalid request." };
  const { data, error } = await db().rpc("staff_delete_test_orders", { p_staff_id: staff.id, p_order_id: id.data ?? null });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${data} test ${data === 1 ? "order" : "orders"} deleted.` };
}
