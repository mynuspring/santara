import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { db } from "@/lib/supabase/server";
import { FALLBACK_DEFAULTS, type BakeDefaults } from "@/lib/schedule";

/** The weekly default from settings. Throws when it can't be read, so an admin form never shows made-up values. */
export async function getBakeDefaults(): Promise<BakeDefaults> {
  const { data, error } = await db().from("setting").select("key, value");
  if (error) throw new Error(`getBakeDefaults: ${error.message}`);
  const s = new Map((data ?? []).map((r) => [r.key as string, r.value]));
  const f = FALLBACK_DEFAULTS;
  return {
    weekdays: (s.get("open_weekdays") as number[] | undefined) ?? f.weekdays,
    pickupStart: String(s.get("pickup_start") ?? f.pickupStart).slice(0, 5),
    pickupEnd: String(s.get("pickup_end") ?? f.pickupEnd).slice(0, 5),
    slotMinutes: Number(s.get("slot_minutes") ?? f.slotMinutes),
    capacityUnits: Number(s.get("default_capacity_units") ?? f.capacityUnits),
    cutoffDaysBefore: Number(s.get("cutoff_days_before") ?? f.cutoffDaysBefore),
    cutoffTime: String(s.get("cutoff_local_time") ?? f.cutoffTime).slice(0, 5),
    bookingWeeks: Number(s.get("booking_weeks") ?? f.bookingWeeks),
  };
}

/** For wording on public pages: read once per request, and never a reason for a page to fail. */
export const getPublicSchedule = cache(async (): Promise<BakeDefaults> => {
  await connection(); // live data: never fixed into a static page at build time
  try {
    return await getBakeDefaults();
  } catch (err) {
    console.error(err);
    return FALLBACK_DEFAULTS;
  }
});
