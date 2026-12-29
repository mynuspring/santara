/** The weekly default that fills in bake days, and the words that describe it. Pure: safe in the browser. */
import { formatClock, formatHours } from "@/lib/time";

export interface BakeDefaults {
  /** 1 = Monday ... 7 = Sunday */
  weekdays: number[];
  /** "10:00" */
  pickupStart: string;
  pickupEnd: string;
  slotMinutes: number;
  capacityUnits: number;
  cutoffDaysBefore: number;
  /** "23:59", Malaysia time */
  cutoffTime: string;
  bookingWeeks: number;
}

/** Used only when the settings can't be read. */
export const FALLBACK_DEFAULTS: BakeDefaults = {
  weekdays: [5, 6, 7],
  pickupStart: "10:00",
  pickupEnd: "17:00",
  slotMinutes: 60,
  capacityUnits: 1000,
  cutoffDaysBefore: 1,
  cutoffTime: "23:59",
  bookingWeeks: 5,
};

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const SLOT_CHOICES = [15, 20, 30, 45, 60, 90, 120];
export const WEEK_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8];

/** [5, 6, 7] -> "Friday to Sunday", [1, 3] -> "Monday and Wednesday". */
export function weekdayText(weekdays: number[]): string {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  if (days.length === 7) return "Every day";
  const name = (d: number) => WEEKDAYS[d - 1];
  // Three or more in a row, also across the weekend (Saturday to Monday), read as a range.
  const start = days.find((d) => !days.includes(d === 1 ? 7 : d - 1));
  if (days.length >= 3 && start !== undefined) {
    const run = days.map((_, i) => ((start - 1 + i) % 7) + 1);
    if (run.every((d) => days.includes(d))) return `${name(start)} to ${name(run[run.length - 1])}`;
  }
  const names = days.map(name);
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Friday to Sunday, 10am to 5pm" */
export function openingText(d: BakeDefaults): string {
  return `${weekdayText(d.weekdays)}, ${formatHours(d.pickupStart, d.pickupEnd)}`;
}

/** "11:59pm the day before", "8pm 2 days before" */
export function cutoffText(d: Pick<BakeDefaults, "cutoffDaysBefore" | "cutoffTime">): string {
  const when = d.cutoffDaysBefore === 1 ? "the day before" : `${d.cutoffDaysBefore} days before`;
  return `${formatClock(d.cutoffTime)} ${when}`;
}
