"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/staff";
import { sendReadySms, type ReadySmsResult } from "@/lib/ready-sms";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const statusSchema = z.object({
  orderId: z.string().uuid(),
  to: z.enum(["paid", "in_production", "ready", "completed", "cancelled"]),
  note: z.string().max(300).optional(),
});

/** Move one order along: baking, ready (messages the customer), collected, or cancelled (owner only). */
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

  const message =
    to === "ready"
      ? `Marked ready. ${smsSummary(await sendReadySms([orderId]))}`
      : { in_production: "Moved to preparing.", completed: "Marked collected.", cancelled: "Order cancelled.", paid: "Confirmed." }[to];
  revalidatePath("/admin", "layout");
  return { ok: true, message };
}

function smsSummary(r: ReadySmsResult): string {
  if (r.off) return "No message was sent, because automatic messages are not set up yet.";
  const parts = [];
  if (r.sent) parts.push(`${r.sent} ${r.sent === 1 ? "customer" : "customers"} messaged.`);
  if (r.failed) parts.push(`${r.failed} ${r.failed === 1 ? "message" : "messages"} failed: see the Ready list.`);
  return parts.join(" ") || "The customer was already messaged.";
}

const orderIdsSchema = z.array(z.string().uuid()).min(1).max(1000);

/** Mark the ticked orders ready to pick up and message each customer. */
export async function markOrdersReady(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const ids = orderIdsSchema.safeParse(form.getAll("orderId"));
  if (!ids.success) return { ok: false, message: "Tick at least one order." };
  const { data, error } = await db().rpc("staff_mark_orders_ready", { p_order_ids: ids.data, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  const changed = (data as string[]) ?? [];
  const sms = await sendReadySms(changed);
  revalidatePath("/admin", "layout");
  if (changed.length === 0) return { ok: true, message: "Those orders were already marked ready." };
  return { ok: true, message: `${changed.length} ${changed.length === 1 ? "order" : "orders"} ready. ${smsSummary(sms)}` };
}

/** Message customers whose order is ready but who have not been told, or send one again. */
export async function resendReadySms(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireStaff();
  const ids = orderIdsSchema.safeParse(form.getAll("orderId"));
  if (!ids.success) return { ok: false, message: "Invalid request." };
  const r = await sendReadySms(ids.data, { again: true });
  revalidatePath("/admin", "layout");
  if (!r.off && r.sent + r.failed === 0) return { ok: false, message: "Nothing to send, or a message is already on its way." };
  return { ok: !r.off && r.failed === 0, message: smsSummary(r) };
}

/** Staff confirm the labels came out of the printer; new orders move on to preparing. */
export async function markLabelsPrinted(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const ids = orderIdsSchema.safeParse(form.getAll("orderId"));
  if (!ids.success) return { ok: false, message: "Nothing to update." };
  const { data, error } = await db().rpc("staff_mark_labels_printed", { p_order_ids: ids.data, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `Labels done for ${data} ${data === 1 ? "order" : "orders"}.` };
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

export async function addOrderNote(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const parsed = z.object({ orderId: z.string().uuid(), note: z.string().trim().min(1).max(1000) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Write a note first." };
  const { error } = await db().rpc("staff_add_note", { p_order_id: parsed.data.orderId, p_staff_id: staff.id, p_note: parsed.data.note });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Note added." };
}
