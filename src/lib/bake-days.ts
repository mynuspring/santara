import "server-only";
import { db } from "@/lib/supabase/server";
import { addDays, todayMY } from "@/lib/time";

export interface BakeDay {
  id: string;
  date: string;
  status: string;
  cutoffAt: string;
  pickupStart: string;
  pickupEnd: string;
  /** Length of each pick-up time */
  slotMinutes: number;
  capacityUnits: number;
  remainingUnits: number;
  isOrderable: boolean;
}

interface Row {
  id: string;
  date: string;
  status: string;
  cutoff_at: string;
  pickup_start: string;
  pickup_end: string;
  slot_minutes: number;
  capacity_units: number;
  remaining_units: number;
  is_orderable: boolean;
}

/** Bake days from today for the next `days` days, with live remaining capacity. */
export async function listBakeDays(days = 60): Promise<BakeDay[]> {
  const from = todayMY();
  const { data, error } = await db().rpc("list_bake_days", { p_from: from, p_to: addDays(from, days) });
  if (error) throw new Error(`listBakeDays: ${error.message}`);
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    date: r.date,
    status: r.status,
    cutoffAt: r.cutoff_at,
    pickupStart: r.pickup_start,
    pickupEnd: r.pickup_end,
    slotMinutes: r.slot_minutes,
    capacityUnits: r.capacity_units,
    remainingUnits: r.remaining_units,
    isOrderable: r.is_orderable,
  }));
}
