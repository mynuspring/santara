"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/staff";
import { notifyReady } from "@/lib/admin-data";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const statusSchema = z.object({
  orderId: z.string().uuid(),
  to: z.enum(["paid", "in_production", "ready", "completed", "cancelled"]),
  note: z.string().max(300).optional(),
});

/** Move one order along: baking, ready (sends the WhatsApp), collected, or cancelled (owner only). */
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

  if (to === "ready") await notifyReady([orderId]);
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: { in_production: "Marked as baking.", ready: "Marked ready. Collection message sent.", completed: "Marked collected.", cancelled: "Order cancelled.", paid: "Confirmed." }[to],
  };
}

export async function markDayReady(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff();
  const id = z.string().uuid().safeParse(form.get("bakeDayId"));
  if (!id.success) return { ok: false, message: "Invalid request." };
  const { data, error } = await db().rpc("staff_mark_day_ready", { p_bake_day_id: id.data, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  const ids = (data as string[]) ?? [];
  await notifyReady(ids);
  revalidatePath("/admin", "layout");
  return { ok: true, message: ids.length ? `${ids.length} orders marked ready and messaged.` : "No paid orders left to mark ready." };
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
