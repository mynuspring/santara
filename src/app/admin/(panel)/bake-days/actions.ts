"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { audit, requireStaff } from "@/lib/staff";
import { SLOT_CHOICES } from "@/lib/schedule";

export interface ActionResult {
  ok: boolean;
  message: string;
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const time = (what: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d/, `Enter ${what}.`).transform((v) => v.slice(0, 5));
const slot = z.coerce.number().refine((n) => SLOT_CHOICES.includes(n), "Choose how long each pick-up time is.");
const capacity = (min: number) => z.coerce.number({ message: "Enter the capacity." }).int("Capacity must be a whole number of cakes.").min(min, "Capacity must be between 1 and 5,000 cakes.").max(5000, "Capacity must be between 1 and 5,000 cakes.");

const hoursFields = {
  pickupStart: time("the first pick-up time"),
  pickupEnd: time("when pick-up ends"),
  slot,
  capacity: capacity(1),
  cutoffDays: z.coerce.number().int().min(1).max(7),
  cutoffTime: time("the cut-off time"),
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function refresh() {
  // The opening days and cut-off are written on public pages too.
  revalidatePath("/", "layout");
}

const defaultsSchema = z.object({
  weekdays: z.array(z.coerce.number().int().min(1).max(7)).min(1, "Choose at least one day of the week."),
  weeks: z.coerce.number().int().min(1).max(8),
  ...hoursFields,
});

/** Save the weekly default and bring upcoming bake days in line with it. Special days are left alone. */
export async function saveBakeDefaults(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const parsed = defaultsSchema.safeParse({ ...Object.fromEntries(form), weekdays: form.getAll("weekdays") });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;

  const { data, error } = await db().rpc("staff_save_bake_defaults", {
    p: {
      open_weekdays: [...new Set(v.weekdays)].sort(),
      default_capacity_units: v.capacity * 2,
      cutoff_days_before: v.cutoffDays,
      cutoff_local_time: v.cutoffTime,
      pickup_start: v.pickupStart,
      pickup_end: v.pickupEnd,
      slot_minutes: v.slot,
      booking_weeks: v.weeks,
    },
    p_staff_id: staff.id,
  });
  if (error) return { ok: false, message: error.message };
  const r = data as { ok: true; added: number; updated: number; removed: number; closed: number } | { ok: false; message: string };
  if (!r.ok) return r;

  refresh();
  const parts = [
    r.added && `${plural(r.added, "day")} added`,
    r.updated && `${plural(r.updated, "day")} updated`,
    r.removed && `${plural(r.removed, "day")} removed`,
  ].filter(Boolean);
  const closed = r.closed
    ? ` ${plural(r.closed, "day")} with orders closed to new orders. Those orders are kept, so please contact the customers if you won't be open.`
    : "";
  return { ok: true, message: `Saved.${parts.length ? ` ${parts.join(", ")}.` : ""}${closed}` };
}

const specialSchema = z.object({
  from: date,
  to: z.union([date, z.literal("")]).optional(),
  note: z.string().max(300).optional(),
});

/** Open or close one date or a run of dates, whatever the weekly default says. */
export async function setSpecialDays(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const fields = Object.fromEntries(form);
  const open = fields.mode === "open";
  const base = specialSchema.safeParse(fields);
  if (!base.success) return { ok: false, message: base.error.issues[0].message };
  const { from, note } = base.data;
  const to = base.data.to || from;
  if (to < from) return { ok: false, message: "The last date must be on or after the first." };

  let hours = {};
  if (open) {
    const h = z.object(hoursFields).safeParse(fields);
    if (!h.success) return { ok: false, message: h.error.issues[0].message };
    hours = {
      capacity_units: h.data.capacity * 2,
      pickup_start: h.data.pickupStart,
      pickup_end: h.data.pickupEnd,
      slot_minutes: h.data.slot,
      cutoff_days_before: h.data.cutoffDays,
      cutoff_local_time: h.data.cutoffTime,
    };
  }

  const { data, error } = await db().rpc("staff_set_special_days", { p: { from, to, open, note: note ?? "", ...hours }, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  const r = data as { ok: true; days: number; orders: number } | { ok: false; message: string };
  if (!r.ok) return r;

  refresh();
  const orders = r.orders
    ? ` ${plural(r.orders, "order")} already placed for ${r.days === 1 ? "that day is" : "those days are"} kept, so please contact the customers.`
    : "";
  return { ok: true, message: `${plural(r.days, "day")} ${open ? "opened" : "closed"}.${orders}` };
}

/** Undo a special day: it follows the weekly default again. */
export async function resetBakeDay(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return { ok: false, message: "Bake day not found." };
  const { data, error } = await db().rpc("staff_reset_bake_day", { p_bake_day_id: id.data, p_staff_id: staff.id });
  if (error) return { ok: false, message: error.message };
  const r = data as { ok: boolean; message?: string };
  if (!r.ok) return { ok: false, message: r.message ?? "Could not change that day." };
  refresh();
  return { ok: true, message: "Back to default." };
}

const updateSchema = z.object({
  id: z.string().uuid(),
  capacity: capacity(0),
  pickupStart: hoursFields.pickupStart,
  pickupEnd: hoursFields.pickupEnd,
  slot,
  cutoff: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a cut-off date and time."),
  status: z.enum(["open", "closed", "cancelled"]),
  note: z.string().max(300).optional(),
});

/** Change one day. From then on it is a special day and no longer follows the weekly default. */
export async function updateBakeDay(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const staff = await requireStaff(["owner"]);
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;
  if (v.pickupStart >= v.pickupEnd) return { ok: false, message: "Pick-up must end after it starts." };

  const { data: before } = await db().from("bake_day").select("*").eq("id", v.id).single();
  if (!before) return { ok: false, message: "Bake day not found." };

  const used = await db().rpc("bake_day_used_units", { p_bake_day_id: v.id });
  const usedUnits = (used.data as number) ?? 0;
  if (v.capacity * 2 < usedUnits) {
    return { ok: false, message: `Capacity can't go below the ${Math.ceil(usedUnits / 2)} cakes already sold or held.` };
  }

  const after = {
    capacity_units: v.capacity * 2,
    pickup_start: v.pickupStart,
    pickup_end: v.pickupEnd,
    slot_minutes: v.slot,
    cutoff_at: new Date(`${v.cutoff}:00+08:00`).toISOString(),
    status: v.status,
    note: v.note?.trim() || null,
    is_special: true,
  };
  const { error } = await db().from("bake_day").update(after).eq("id", v.id);
  if (error) return { ok: false, message: error.message };

  await audit(staff, "bake_day.update", "bake_day", v.id, before, after);
  refresh();
  return { ok: true, message: "Saved." };
}
