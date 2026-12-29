import "server-only";
import { db } from "@/lib/supabase/server";
import { QUIET_DAYS, type Period, type ProductRow } from "@/lib/analytics";

/** What the analytics functions in the database return. Money is in sen. */
export interface SalesTotals {
  /** After refunds, without SST */
  sales_cents: number;
  sst_cents: number;
  orders: number;
  items: number;
  checkouts: number;
  checkouts_paid: number;
}
interface SalesPoint {
  bucket: number;
  sales_cents: number;
  orders: number;
}
export interface SalesData {
  current: SalesTotals;
  previous: SalesTotals;
  series: SalesPoint[];
  previous_series: SalesPoint[];
  weekdays: { weekday: number; sales_cents: number; orders: number }[];
  hours: { hour: number; sales_cents: number; orders: number }[];
  pickup_days: { id: string; date: string; capacity_units: number; used_units: number; orders: number; sales_cents: number }[];
  methods: { method: string | null; sales_cents: number; orders: number }[];
  cancelled: { orders: number; total_cents: number; refunded_cents: number };
  refunds: { orders: number; refunded_cents: number };
  awaiting_refund: { order_no: string; paid_at: string; due_cents: number }[];
}

export interface CustomerTotals {
  new: number;
  returning: number;
  new_cents: number;
  returning_cents: number;
}
export interface CustomersData {
  current: CustomerTotals;
  previous: CustomerTotals;
  buyers_ever: number;
  repeat_ever: number;
  median_gap_days: number | null;
  series: { bucket: number; new: number; returning: number }[];
  top: { id: string; name: string; orders: number; spent_cents: number; last_at: string }[];
  quiet_count: number;
  quiet: { id: string; name: string; orders: number; spent_cents: number; last_at: string }[];
  never_paid_count: number;
  never_paid: { id: string; name: string; attempts: number; last_at: string }[];
}

export interface ProductsData {
  orders: number;
  net_cents: number;
  refunded_cents: number;
  discount_cents: number;
  rows: ProductRow[];
  pairs: { a: string; b: string; orders: number }[];
  item_series: { bucket: number; qty: number; sales_cents: number }[];
}

async function call<T>(fn: string, p: Period, extra: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db().rpc(fn, {
    p_from: p.from,
    p_to: p.to,
    p_prev_from: p.prevFrom,
    p_prev_to: p.prevTo,
    p_unit: p.unit,
    ...extra,
  });
  if (error) throw new Error(error.message);
  return data as T;
}

export const getSales = (p: Period) => call<SalesData>("analytics_sales", p, { p_days_from: p.fromDate, p_days_to: p.pickupTo });
export const getCustomers = (p: Period) => call<CustomersData>("analytics_customers", p, { p_quiet_days: QUIET_DAYS });
export const getProducts = (p: Period, item: string | null) => call<ProductsData>("analytics_products", p, { p_item: item });
