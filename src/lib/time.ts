export const TZ = "Asia/Kuala_Lumpur";

/** "Fri 26 Dec" for a YYYY-MM-DD bake date. */
export function formatBakeDate(date: string, opts: { year?: boolean } = {}): string {
  const d = new Date(`${date}T00:00:00+08:00`);
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(opts.year ? { year: "numeric" } : {}),
  }).format(d);
}

/** "Thu 25 Dec, 11:59pm" for a timestamp, shown in Malaysia time. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-MY", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  return `${day}, ${formatTime(d)}`;
}

/** "25 Dec 2026" for a timestamp, shown in Malaysia time. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-MY", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .replace(" ", "")
    .toLowerCase();
}

/** "10:00:00" -> "10am", "17:30" -> "5:30pm". */
export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")}${suffix}` : `${h12}${suffix}`;
}

/** "10am to 11am" */
export function formatHours(from: string, to: string): string {
  return `${formatClock(from)} to ${formatClock(to)}`;
}

/** Today's date in Malaysia as YYYY-MM-DD. */
export function todayMY(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
}

/** A Malaysian day as exact moments: from is included, to is not. */
export function dayRangeMY(from: string, to = from): { from: string; to: string } {
  return {
    from: new Date(`${from}T00:00:00+08:00`).toISOString(),
    to: new Date(`${addDays(to, 1)}T00:00:00+08:00`).toISOString(),
  };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
