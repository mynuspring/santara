/**
 * Pure pricing. Used by the server (source of truth) and by the client
 * (to show a live summary). Money is integer sen.
 */

export type Size = "full" | "half" | "bundle" | "single";

/** Menu sections, in the order customers see them. */
export const CATEGORIES = [
  { key: "fresh", title: "Freshly Baked" },
  { key: "spreads", title: "Spreads" },
  { key: "snacks", title: "Cookies & Snacks" },
] as const;
export type Category = (typeof CATEGORIES)[number]["key"];

/** Capacity units an item takes from a bake day: only fresh bakes count towards the daily limit. */
export function capacityUnitsFor(category: Category, size: Size): number {
  if (category !== "fresh") return 0;
  return size === "half" ? 1 : 2;
}

/** Products grouped into menu sections, leaving out empty ones. */
export function byCategory<T extends { category: Category }>(products: T[]) {
  return CATEGORIES.map((c) => ({ ...c, products: products.filter((p) => p.category === c.key) })).filter(
    (c) => c.products.length > 0,
  );
}

/** "Full box (8 x 8 in)" -> "Full box", for tight spaces. */
export function shortLabel(label: string): string {
  return label.split(" (")[0];
}

/** Sales and Service Tax, added on top of menu prices. Each product can be switched to no SST. */
export const SST_PERCENT = 6;

/** SST on the total of the taxed lines, rounded once to the nearest sen. */
export function sstOn(taxedCents: number, percent = SST_PERCENT): number {
  return Math.round((taxedCents * percent) / 100);
}

/** What an order is worth to the shop: after refunds and without SST. Matches the `sale` view in the database. */
export function netSalesCents(o: { total_cents: number; refunded_cents: number; sst_cents: number }): number {
  const kept = o.total_cents - o.refunded_cents;
  return kept - (o.total_cents > 0 ? Math.round((o.sst_cents * kept) / o.total_cents) : 0);
}

export interface CatalogOption {
  code: string;
  label: string;
  description: string;
  priceDeltaCents: number;
}

export interface CatalogVariant {
  id: string;
  size: Size;
  label: string;
  priceCents: number;
  capacityUnits: number;
  cutOptions: string[];
}

export interface CatalogProduct {
  id: string;
  slug: string;
  category: Category;
  name: string;
  shortDesc: string;
  description: string;
  ingredients: string;
  allergens: string[];
  imageUrl: string | null;
  sstApplies: boolean;
  variants: CatalogVariant[];
  options: CatalogOption[];
}

export interface BagLine {
  variantId: string;
  qty: number;
  cut?: string | null;
  optionCode?: string | null;
}

export interface PricedLine {
  variantId: string;
  productName: string;
  variantLabel: string;
  size: Size;
  cut: string | null;
  optionCode: string | null;
  optionLabel: string | null;
  qty: number;
  unitPriceCents: number;
  /** Before SST */
  lineTotalCents: number;
  sstApplies: boolean;
  capacityUnits: number;
}

export interface QuoteIssue {
  index: number;
  code: "UNKNOWN_ITEM" | "BAD_QTY" | "CUT_REQUIRED" | "BAD_CUT" | "OPTION_REQUIRED" | "BAD_OPTION";
  message: string;
}

export interface Quote {
  lines: PricedLine[];
  subtotalCents: number;
  discountCents: number;
  sstPercent: number;
  sstCents: number;
  totalCents: number;
  capacityUnits: number;
  itemCount: number;
  issues: QuoteIssue[];
}

export const MAX_QTY_PER_LINE = 50;
export const MAX_LINES = 20;

export function quote(catalog: CatalogProduct[], bag: BagLine[]): Quote {
  const lines: PricedLine[] = [];
  const issues: QuoteIssue[] = [];

  const byVariant = new Map<string, { product: CatalogProduct; variant: CatalogVariant }>();
  for (const product of catalog) {
    for (const variant of product.variants) byVariant.set(variant.id, { product, variant });
  }

  bag.slice(0, MAX_LINES).forEach((line, index) => {
    const hit = byVariant.get(line.variantId);
    if (!hit) {
      issues.push({ index, code: "UNKNOWN_ITEM", message: "This item is no longer available." });
      return;
    }
    const { product, variant } = hit;
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY_PER_LINE) {
      issues.push({ index, code: "BAD_QTY", message: `Choose between 1 and ${MAX_QTY_PER_LINE}.` });
      return;
    }

    let cut: string | null = null;
    if (variant.cutOptions.length > 0) {
      if (!line.cut) {
        issues.push({ index, code: "CUT_REQUIRED", message: "Choose how to cut it." });
        return;
      }
      if (!variant.cutOptions.includes(line.cut)) {
        issues.push({ index, code: "BAD_CUT", message: "That cut isn't offered for this size." });
        return;
      }
      cut = line.cut;
    }

    let option: CatalogOption | null = null;
    if (product.options.length > 0) {
      if (!line.optionCode) {
        issues.push({ index, code: "OPTION_REQUIRED", message: "Choose a chocolate." });
        return;
      }
      option = product.options.find((o) => o.code === line.optionCode) ?? null;
      if (!option) {
        issues.push({ index, code: "BAD_OPTION", message: "That option isn't offered for this item." });
        return;
      }
    }

    const unit = variant.priceCents + (option?.priceDeltaCents ?? 0);
    lines.push({
      variantId: variant.id,
      productName: product.name,
      variantLabel: variant.label,
      size: variant.size,
      cut,
      optionCode: option?.code ?? null,
      optionLabel: option?.label ?? null,
      qty: line.qty,
      unitPriceCents: unit,
      lineTotalCents: unit * line.qty,
      sstApplies: product.sstApplies,
      capacityUnits: variant.capacityUnits * line.qty,
    });
  });

  const subtotalCents = lines.reduce((s, l) => s + l.lineTotalCents, 0);
  const capacityUnits = lines.reduce((s, l) => s + l.capacityUnits, 0);
  const itemCount = lines.reduce((s, l) => s + l.qty, 0);
  const discountCents = 0;
  const sstCents = sstOn(lines.filter((l) => l.sstApplies).reduce((s, l) => s + l.lineTotalCents, 0));

  return {
    lines,
    subtotalCents,
    discountCents,
    sstPercent: SST_PERCENT,
    sstCents,
    totalCents: subtotalCents - discountCents + sstCents,
    capacityUnits,
    itemCount,
    issues,
  };
}

/** Units are halves of a full cake: 1,000 units = 500 full cakes. */
export function unitsToFullCakes(units: number): number {
  return Math.floor(units / 2);
}
