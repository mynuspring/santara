/** Pure helpers for the pick-up day board, pick-up times and bag labels. */

export type PickupStage = "new" | "preparing" | "collected" | "attention";

/** Which step of the counter workflow a paid order is at. */
export function pickupStage(o: { status: string }): PickupStage {
  switch (o.status) {
    case "paid":
      return "new";
    case "in_production":
      return "preparing";
    case "completed":
      return "collected";
    default:
      return "attention"; // overbooked or part refunded: the owner decides
  }
}

/** Paid, not handed over, and no label printed since the order or its bag count last changed. */
export function needsLabel(o: { status: string; labelsPrintedAt: string | null }): boolean {
  return !o.labelsPrintedAt && (o.status === "paid" || o.status === "in_production");
}

/** Orders staff may mark collected. */
export function canCollect(status: string): boolean {
  return status === "paid" || status === "in_production";
}

export interface PickupSlot {
  from: string; // "10:00"
  to: string; // "11:00"
}

/** One-hour pick-up times within a day's hours; the last one is shorter if the hours don't divide evenly. */
export function pickupSlots(start: string, end: string): PickupSlot[] {
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const slots: PickupSlot[] = [];
  for (let m = mins(start); m < mins(end); m += 60) slots.push({ from: clock(m), to: clock(Math.min(m + 60, mins(end))) });
  return slots;
}

/** Earliest pick-up first, orders without a time last, then by order number. */
export function byPickupTime(a: { pickupFrom: string | null; orderNo: string }, b: { pickupFrom: string | null; orderNo: string }): number {
  return (a.pickupFrom ?? "99").localeCompare(b.pickupFrom ?? "99") || a.orderNo.localeCompare(b.orderNo);
}

/** Split a list into sheets of labels, leaving `skip` used labels blank on the first sheet. */
export function labelSheets<T>(labels: T[], perSheet: number, skip = 0): (T | null)[][] {
  if (labels.length === 0) return [];
  const cells: (T | null)[] = [...Array<null>(skip).fill(null), ...labels];
  const sheets: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += perSheet) sheets.push(cells.slice(i, i + perSheet));
  return sheets;
}
