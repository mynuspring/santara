/** Pure month-grid helpers for the bake-day calendar. Dates are YYYY-MM-DD strings. */

export interface MonthKey {
  year: number;
  month: number; // 1-12
}

export function monthOf(date: string): MonthKey {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function addMonths(m: MonthKey, delta: number): MonthKey {
  const idx = m.year * 12 + (m.month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function compareMonths(a: MonthKey, b: MonthKey): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/**
 * Weeks for a month, Monday first. Each cell is a YYYY-MM-DD date or null
 * for padding before the 1st and after the last day.
 */
export function monthGrid(m: MonthKey): (string | null)[][] {
  const first = new Date(Date.UTC(m.year, m.month - 1, 1));
  const daysInMonth = new Date(Date.UTC(m.year, m.month, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${m.year}-${String(m.month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function monthLabel(m: MonthKey): { month: string; year: string } {
  const d = new Date(Date.UTC(m.year, m.month - 1, 1));
  return {
    month: new Intl.DateTimeFormat("en-MY", { month: "long", timeZone: "UTC" }).format(d),
    year: String(m.year),
  };
}
