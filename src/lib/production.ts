/** Pure helpers for the baking list. */

export interface ProductionItem {
  productName: string;
  variantLabel: string;
  size: string;
  cut: string | null;
  optionLabel: string | null;
  qty: number;
}

export interface ProductionRow {
  productName: string;
  size: string;
  variantLabel: string;
  optionLabel: string | null;
  cut: string | null;
  qty: number;
}

/** Totals to bake for a day, from paid orders only, grouped by product, size, option and cut. */
export function productionTotals(orders: { items: ProductionItem[] }[]): ProductionRow[] {
  const map = new Map<string, ProductionRow>();
  for (const o of orders) {
    for (const i of o.items) {
      const key = [i.productName, i.size, i.optionLabel ?? "", i.cut ?? ""].join("|");
      const row = map.get(key) ?? {
        productName: i.productName,
        size: i.size,
        variantLabel: i.variantLabel,
        optionLabel: i.optionLabel,
        cut: i.cut,
        qty: 0,
      };
      row.qty += i.qty;
      map.set(key, row);
    }
  }
  const sizeOrder: Record<string, number> = { full: 0, half: 1, bundle: 2, single: 3 };
  return [...map.values()].sort(
    (a, b) =>
      a.productName.localeCompare(b.productName) ||
      (sizeOrder[a.size] ?? 9) - (sizeOrder[b.size] ?? 9) ||
      (a.optionLabel ?? "").localeCompare(b.optionLabel ?? "") ||
      (a.cut ?? "").localeCompare(b.cut ?? ""),
  );
}
