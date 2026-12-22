/** Pure helpers for the customer list and purchase history. */

export const CUSTOMER_VIEWS = {
  buyers: "Has bought",
  repeat: "Bought more than once",
  unpaid: "No paid orders",
  all: "Everyone",
} as const;
export type CustomerView = keyof typeof CUSTOMER_VIEWS;

export const CUSTOMER_SORTS = {
  recent: "Most recent",
  spent: "Highest spend",
  orders: "Most orders",
  name: "Name",
} as const;
export type CustomerSort = keyof typeof CUSTOMER_SORTS;

/** `value` when it is one of the keys of `options`, otherwise `fallback`. */
export function oneOf<T extends string>(options: Record<T, string>, value: string | undefined, fallback: NoInfer<T>): T {
  return value !== undefined && Object.hasOwn(options, value) ? (value as T) : fallback;
}

/**
 * Split what staff typed into a phone or a name/email search.
 * "012-345 6789", "+60 12 345 6789" and "3456789" all find +60123456789.
 */
export function customerSearch(q: string | undefined): { name: string | null; phone: string | null } {
  const text = q?.trim() ?? "";
  if (!text) return { name: null, phone: null };
  const digits = text.replace(/\D/g, "").replace(/^(00|0)/, "");
  if (digits.length >= 3 && /^[+\d\s().-]+$/.test(text)) return { name: null, phone: digits };
  return { name: text, phone: null };
}

export interface PurchaseItem {
  productName: string;
  qty: number;
}

export interface Purchase {
  paid: boolean;
  totalCents: number;
  boughtAt: string;
  items: PurchaseItem[];
}

export interface PurchaseSummary {
  orderCount: number;
  spentCents: number;
  averageCents: number;
  firstBoughtAt: string | null;
  lastBoughtAt: string | null;
  /** Boxes bought per cake, most first. */
  cakes: PurchaseItem[];
}

/** Totals for one customer. Unpaid, cancelled and refunded orders are left out. */
export function summarisePurchases(purchases: Purchase[]): PurchaseSummary {
  const paid = purchases.filter((p) => p.paid);
  const spentCents = paid.reduce((s, p) => s + p.totalCents, 0);
  const dates = paid.map((p) => p.boughtAt).sort();
  const cakes = new Map<string, number>();
  for (const p of paid) for (const i of p.items) cakes.set(i.productName, (cakes.get(i.productName) ?? 0) + i.qty);
  return {
    orderCount: paid.length,
    spentCents,
    averageCents: paid.length ? Math.round(spentCents / paid.length) : 0,
    firstBoughtAt: dates[0] ?? null,
    lastBoughtAt: dates.at(-1) ?? null,
    cakes: [...cakes]
      .map(([productName, qty]) => ({ productName, qty }))
      .sort((a, b) => b.qty - a.qty || a.productName.localeCompare(b.productName)),
  };
}
