"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/staff";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const statusSchema = z.object({
  orderId: z.string().uuid(),
  to: z.enum(["paid", "in_production", "completed", "cancelled"]),
  note: z.string().max(300).optional(),
});

/** Move one order along: preparing, collected, or cancelled (owner only). */
export async function setOrderStatus(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = statusSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  const { orderId, to, note } = parsed.data;
  const staff = await requireStaff(to === "cancelled" || to === "paid" ? ["owner"] : ["owner", "staff"]);

  const { data, error } = await db().rpc("staff_set_order_status", {
    p_order_id: orderId,
    p_to: to,
    p_staff_id: staff.id,
    p_note: note?.trim() || null,
  });
  if (error) return { ok: false, message: error.message };
  const r = data as { ok: boolean; message?: string };
  if (!r.ok) return { ok: false, message: r.message ?? "Couldn't update the order." };

  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: { in_production: "Moved to preparing.", completed: "Marked collected.", cancelled: "Order cancelled.", paid: "Confirmed." }[to],
  };
}

const orderIdsSchema = z.array(z.string().uuid()).min(1).max(1000);

/** Mark the ticked orders collected. */
export async function markOrdersCollected(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const ids = orderIdsSchema.safeParse(form.getAll("orderId"));
  if (!ids.success) return { ok: false, message: "Tick between 1 and 1,000 orders." };
  const { data, error } = await db().rpc("staff_mark_orders_collected", { p_order_ids: ids.data, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  const skipped = ids.data.length - (data as number);
  return {
    ok: true,
    message: `${data} ${data === 1 ? "order" : "orders"} marked collected.${skipped ? ` ${skipped} had already changed.` : ""}`,
  };
}

/**
 * Runs by itself when labels are printed: new orders move on to preparing. It does not refresh the
 * labels page, so the same labels stay on screen in case the printer jams.
 */
export async function markLabelsPrinted(orderIds: string[]): Promise<ActionResult> {
  const staff = await requireStaff();
  const ids = orderIdsSchema.safeParse(orderIds);
  if (!ids.success) return { ok: false, message: "Nothing to update." };
  const { data, error } = await db().rpc("staff_mark_labels_printed", { p_order_ids: ids.data, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: `${data} ${data === 1 ? "order is" : "orders are"} now marked as printed and preparing.` };
}

export async function setBagCount(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const parsed = z
    .object({ orderId: z.string().uuid(), bags: z.coerce.number().int().min(1).max(20) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Bags must be between 1 and 20." };
  const { data, error } = await db().rpc("staff_set_bag_count", {
    p_order_id: parsed.data.orderId,
    p_bags: parsed.data.bags,
    p_staff_id: staff.id,
  });
  if (error) return { ok: false, message: error.message };
  const r = data as { ok: boolean; message?: string };
  revalidatePath("/admin", "layout");
  return { ok: r.ok, message: r.message ?? "Saved." };
}

/** Note how much has been refunded in HitPay (owner only). The amount is the total so far. */
export async function recordRefund(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const parsed = z
    .object({ orderId: z.string().uuid(), amount: z.string().trim().regex(/^\d{1,6}(\.\d{1,2})?$/) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Enter an amount such as 12.50." };
  const cents = Math.round(Number(parsed.data.amount) * 100);
  const { data, error } = await db().rpc("staff_record_refund", {
    p_order_id: parsed.data.orderId,
    p_refunded_cents: cents,
    p_staff_id: staff.id,
  });
  if (error) return { ok: false, message: error.message };
  const r = data as { ok: boolean; message?: string };
  if (r.ok) revalidatePath("/admin", "layout");
  return { ok: r.ok, message: r.message ?? "Refund saved." };
}

export async function addOrderNote(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const parsed = z.object({ orderId: z.string().uuid(), note: z.string().trim().min(1).max(1000) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Write a note first." };
  const { error } = await db().rpc("staff_add_note", { p_order_id: parsed.data.orderId, p_staff_id: staff.id, p_note: parsed.data.note });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Note added." };
}
