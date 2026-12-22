"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { audit, requireStaff } from "@/lib/staff";
import { addDays, todayMY } from "@/lib/time";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

/** Add bake days: a single date, or every Fri/Sat/Sun for the next N weeks. Existing dates are skipped. */
export async function addBakeDays(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const mode = form.get("mode");
  let dates: string[] = [];

  if (mode === "weekends") {
    const weeks = z.coerce.number().int().min(1).max(12).safeParse(form.get("weeks"));
    if (!weeks.success) return { ok: false, message: "Choose between 1 and 12 weeks." };
    const start = addDays(todayMY(), 1);
    for (let i = 0; i < weeks.data * 7; i++) {
      const d = addDays(start, i);
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 Sun, 5 Fri, 6 Sat
      if (dow === 5 || dow === 6 || dow === 0) dates.push(d);
    }
  } else {
    const d = dateSchema.safeParse(form.get("date"));
    if (!d.success) return { ok: false, message: d.error.issues[0].message };
    if (d.data <= todayMY()) return { ok: false, message: "Pick a date after today." };
    dates = [d.data];
  }

  const capacityCakes = z.coerce.number().int().min(1).max(5000).safeParse(form.get("capacity") || 500);
  if (!capacityCakes.success) return { ok: false, message: "Capacity must be between 1 and 5,000 cakes." };

  const { data: existing } = await db().from("bake_day").select("date").in("date", dates);
  const taken = new Set((existing ?? []).map((r) => r.date));
  const fresh = dates.filter((d) => !taken.has(d));
  if (fresh.length === 0) return { ok: true, message: "Those bake days already exist." };

  // Cut-off and pick-up hours come from settings via the database trigger.
  const { data, error } = await db()
    .from("bake_day")
    .insert(fresh.map((date) => ({ date, capacity_units: capacityCakes.data * 2, status: "open" })))
    .select("id, date");
  if (error) return { ok: false, message: error.message };

  await audit(staff, "bake_day.create", "bake_day", null, null, { dates: data?.map((d) => d.date), capacityCakes: capacityCakes.data });
  revalidatePath("/admin/bake-days");
  return { ok: true, message: `Added ${fresh.length} bake ${fresh.length === 1 ? "day" : "days"}.` };
}

const updateSchema = z.object({
  id: z.string().uuid(),
  capacity: z.coerce.number().int().min(0).max(5000),
  cutoff: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a cut-off date and time."),
  status: z.enum(["open", "closed", "cancelled"]),
  note: z.string().max(300).optional(),
});

/** Change a day's capacity (in cakes), cut-off (Malaysia time) or status. */
export async function updateBakeDay(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;

  const { data: before } = await db().from("bake_day").select("*").eq("id", v.id).single();
  if (!before) return { ok: false, message: "Bake day not found." };

  const used = await db().rpc("bake_day_used_units", { p_bake_day_id: v.id });
  const usedUnits = (used.data as number) ?? 0;
  if (v.capacity * 2 < usedUnits) {
    return { ok: false, message: `Capacity can't go below the ${Math.ceil(usedUnits / 2)} cakes already sold or held.` };
  }

  const after = {
    capacity_units: v.capacity * 2,
    cutoff_at: new Date(`${v.cutoff}:00+08:00`).toISOString(),
    status: v.status,
    note: v.note?.trim() || null,
  };
  const { error } = await db().from("bake_day").update(after).eq("id", v.id);
  if (error) return { ok: false, message: error.message };

  await audit(staff, "bake_day.update", "bake_day", v.id, before, after);
  revalidatePath("/admin/bake-days");
  revalidatePath("/admin");
  return { ok: true, message: "Saved." };
}
