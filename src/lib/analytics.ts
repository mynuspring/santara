/** Pure helpers for the Analytics page: periods, comparisons and chart columns. All days are Malaysian days. */
import { addDays, formatBakeDate, todayMY } from "@/lib/time";

export const PERIODS = {
  today: "Today",
  yesterday: "Yesterday",
  week: "This week",
  month: "Month to date",
  custom: "Custom",
} as const;
export type PeriodKey = keyof typeof PERIODS;

export const TABS = { sales: "Sales", customers: "Customers", products: "Products" } as const;
export type TabKey = keyof typeof TABS;

/** Customers with no paid order for this many days have "gone quiet". */
export const QUIET_DAYS = 60;
/** "Bought together" needs this many paid orders before it means anything. */
export const MIN_ORDERS_FOR_PAIRS = 30;

export type Unit = "hour" | "day" | "week" | "month";

export interface Column {
  /** Short text under the chart */
  label: string;
  /** Full text for the tooltip and table */
  title: string;
  /** First and last day covered */
  from: string;
  to: string;
}

export interface Period {
  key: PeriodKey;
  /** First and last day, YYYY-MM-DD */
  fromDate: string;
  toDate: string;
  /** Exact moments: from is included, to is not */
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  /** What the change is measured against, e.g. "last week, up to the same time" */
  comparedWith: string;
  unit: Unit;
  columns: Column[];
  /** Last column the comparison period reaches, or -1 when its columns don't line up with this period's */
  prevLast: number;
  /** Pick-up days to list. Runs to the end of the week or month, as those days are already selling. */
  pickupTo: string;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const EARLIEST = "2020-01-01";

const startOf = (date: string) => new Date(`${date}T00:00:00+08:00`).getTime();
const daysBetween = (a: string, b: string) => Math.round((startOf(b) - startOf(a)) / DAY);
const monthStart = (date: string) => `${date.slice(0, 8)}01`;
const addMonths = (first: string, n: number) => {
  const d = new Date(`${first}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
/** The Monday on or before a date. */
const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

function validDate(s: string | undefined): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;
}

/** Work out a period from the page address. Custom dates are put in order and never run past today. */
export function resolvePeriod(key: PeriodKey, now: Date, customFrom?: string, customTo?: string): Period {
  const today = todayMY(now);
  let fromDate = today;
  let toDate = today;
  let pickupTo = today;
  if (key === "yesterday") fromDate = toDate = pickupTo = addDays(today, -1);
  if (key === "week") {
    fromDate = mondayOf(today);
    pickupTo = addDays(fromDate, 6);
  }
  if (key === "month") {
    fromDate = monthStart(today);
    pickupTo = addDays(addMonths(fromDate, 1), -1);
  }
  if (key === "custom") {
    const clamp = (d: string) => (d > today ? today : d < EARLIEST ? EARLIEST : d);
    const a = clamp(validDate(customFrom) ? customFrom : validDate(customTo) ? customTo : today);
    const b = clamp(validDate(customTo) ? customTo : validDate(customFrom) ? customFrom : today);
    [fromDate, toDate] = a <= b ? [a, b] : [b, a];
    pickupTo = toDate;
  }

  const from = startOf(fromDate);
  const to = Math.min(startOf(addDays(toDate, 1)), now.getTime());
  const days = daysBetween(fromDate, toDate) + 1;

  let prevFrom: number;
  let prevTo: number;
  let comparedWith: string;
  if (key === "month") {
    prevFrom = startOf(addMonths(fromDate, -1));
    prevTo = Math.min(prevFrom + (to - from), from); // last month may be shorter
    comparedWith = "last month, up to the same date and time";
  } else {
    const shift = (key === "custom" ? days : 7) * DAY;
    prevFrom = from - shift;
    prevTo = to - shift;
    comparedWith = {
      today: `last ${weekday(today)}, up to the same time`,
      yesterday: `${weekday(fromDate)} the week before`,
      week: "last week, up to the same day and time",
      custom: days === 1 ? "the day before" : `the ${days} days before`,
    }[key];
  }

  const unit: Unit = key === "week" ? "day" : days === 1 ? "hour" : days <= 62 ? "day" : days <= 366 ? "week" : "month";
  const size = { hour: HOUR, day: DAY, week: 7 * DAY, month: 0 }[unit];
  return {
    key,
    fromDate,
    toDate,
    from: iso(from),
    to: iso(to),
    prevFrom: iso(prevFrom),
    prevTo: iso(prevTo),
    comparedWith,
    unit,
    columns: columnsFor(unit, fromDate, key === "week" ? pickupTo : toDate),
    prevLast: size ? Math.floor((prevTo - 1 - prevFrom) / size) : -1,
    pickupTo,
  };
}

const iso = (ms: number) => new Date(ms).toISOString();

function weekday(date: string): string {
  return new Intl.DateTimeFormat("en-MY", { timeZone: "UTC", weekday: "long" }).format(new Date(`${date}T00:00:00Z`));
}

function format(date: string, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-MY", { timeZone: "UTC", ...opts }).format(new Date(`${date}T00:00:00Z`));
}

export function hourLabel(h: number): string {
  return `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
}

function columnsFor(unit: Unit, from: string, to: string): Column[] {
  if (unit === "hour") {
    return Array.from({ length: 24 }, (_, h) => ({
      label: hourLabel(h),
      title: `${hourLabel(h)} to ${hourLabel((h + 1) % 24)}`,
      from,
      to: from,
    }));
  }
  const out: Column[] = [];
  if (unit === "month") {
    for (let m = monthStart(from); m <= to; m = addMonths(m, 1)) {
      const last = addDays(addMonths(m, 1), -1);
      out.push({
        label: format(m, { month: "short", year: "2-digit" }),
        title: format(m, { month: "long", year: "numeric" }),
        from: m < from ? from : m,
        to: last > to ? to : last,
      });
    }
    return out;
  }
  const step = unit === "week" ? 7 : 1;
  for (let d = from; d <= to; d = addDays(d, step)) {
    const end = addDays(d, step - 1) > to ? to : addDays(d, step - 1);
    out.push({
      label: format(d, { day: "numeric", month: "short" }),
      title: end === d ? formatBakeDate(d) : `${format(d, { day: "numeric", month: "short" })} to ${format(end, { day: "numeric", month: "short" })}`,
      from: d,
      to: end,
    });
  }
  return out;
}

/** "1 Dec 2026 to 22 Dec 2026", or one date. */
export function periodDates(p: Pick<Period, "fromDate" | "toDate">): string {
  const f = (d: string) => format(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return p.fromDate === p.toDate ? f(p.fromDate) : `${f(p.fromDate)} to ${f(p.toDate)}`;
}

/** Rows from the database only cover columns with sales; put them in place and fill the rest with 0. */
export function fillColumns<T extends { bucket: number }>(rows: T[], count: number, value: (r: T) => number): number[] {
  const out = new Array<number>(count).fill(0);
  for (const r of rows) if (r.bucket >= 0 && r.bucket < count) out[r.bucket] += value(r);
  return out;
}

/** The comparison line: a value for each column the earlier period reached, then nothing. */
export function fillPrevious<T extends { bucket: number }>(rows: T[], p: Pick<Period, "columns" | "prevLast">, value: (r: T) => number): (number | null)[] {
  return fillColumns(rows, p.columns.length, value).map((v, i) => (i <= p.prevLast ? v : null));
}

/** a / b, or null when there is nothing to divide by. */
export function ratio(a: number, b: number): number | null {
  return b === 0 ? null : a / b;
}

export function percent(r: number | null, digits = 0): string {
  return r === null ? "–" : `${(r * 100).toFixed(digits)}%`;
}

/** Round chart maximum with 2 to 5 even steps. `whole` keeps the steps to whole numbers. */
export function axisTicks(max: number, whole = false): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  if (whole) step = Math.max(1, Math.ceil(step));
  const n = Math.ceil(max / step - 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => Number((i * step).toFixed(6)));
}

export interface ProductRow {
  product_id: string;
  /** null on the row for a whole product */
  variant_id: string | null;
  name: string;
  label: string;
  size: string | null;
  category: string;
  on_menu: boolean;
  qty: number;
  sales_cents: number;
  orders: number;
  prev_qty: number;
  prev_sales_cents: number;
}

export const PRODUCT_SORTS = { name: "Item", qty: "Quantity", sales: "Sales", orders: "Orders", change: "Change" } as const;
export type ProductSort = keyof typeof PRODUCT_SORTS;

export const itemName = (r: Pick<ProductRow, "name" | "label">) => (r.label ? `${r.name}, ${r.label}` : r.name);

export function sortProducts(rows: ProductRow[], sort: ProductSort, ascending: boolean): ProductRow[] {
  const value = (r: ProductRow) =>
    ({ qty: r.qty, sales: r.sales_cents, orders: r.orders, change: r.sales_cents - r.prev_sales_cents, name: 0 })[sort];
  const dir = ascending ? 1 : -1;
  const byName = (a: ProductRow, b: ProductRow) => itemName(a).localeCompare(itemName(b));
  return [...rows].sort((a, b) => (sort === "name" ? dir * byName(a, b) : dir * (value(a) - value(b)) || byName(a, b)));
}

/** The items whose sales grew and fell the most against the comparison period. */
export function movers(rows: ProductRow[], count = 5) {
  const change = (r: ProductRow) => r.sales_cents - r.prev_sales_cents;
  const sorted = sortProducts(rows, "change", false);
  return {
    rising: sorted.filter((r) => change(r) > 0).slice(0, count),
    falling: sorted.filter((r) => change(r) < 0).reverse().slice(0, count),
  };
}
