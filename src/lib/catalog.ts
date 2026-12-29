import "server-only";
import { db } from "@/lib/supabase/server";
import { CATEGORIES, type CatalogProduct, type Category, type Size } from "@/lib/pricing";
import { todayMY } from "@/lib/time";

interface ProductRow {
  id: string;
  slug: string;
  category?: Category;
  name: string;
  short_desc: string;
  description: string;
  ingredients: string;
  allergens: string[];
  image_url: string | null;
  sst_applies: boolean;
  available_from: string | null;
  available_until: string | null;
  sort: number;
  product_variant: {
    id: string;
    size: Size;
    label: string;
    price_cents: number;
    capacity_units: number;
    cut_options: string[];
    is_active: boolean;
    sort: number;
  }[];
  product_option: {
    code: string;
    label: string;
    description: string;
    price_delta_cents: number;
    sort: number;
  }[];
}

const sectionIndex = (c: Category) => CATEGORIES.findIndex((x) => x.key === c);

/** Active products with their active variants and options, in menu order. */
export async function loadCatalog(): Promise<CatalogProduct[]> {
  const { data, error } = await db()
    .from("product")
    .select(
      // * and not a list, so the shop keeps working until the category column exists
      "*, " +
        "product_variant (id, size, label, price_cents, capacity_units, cut_options, is_active, sort), " +
        "product_option (code, label, description, price_delta_cents, sort)",
    )
    .eq("is_active", true)
    .order("sort");
  if (error) throw new Error(`loadCatalog: ${error.message}`);

  const today = todayMY();
  return ((data ?? []) as unknown as ProductRow[])
    .filter((p) => (!p.available_from || p.available_from <= today) && (!p.available_until || p.available_until >= today))
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      category: p.category ?? "fresh",
      name: p.name,
      shortDesc: p.short_desc,
      description: p.description,
      ingredients: p.ingredients,
      allergens: p.allergens,
      imageUrl: p.image_url,
      sstApplies: p.sst_applies,
      variants: p.product_variant
        .filter((v) => v.is_active)
        .sort((a, b) => a.sort - b.sort)
        .map((v) => ({
          id: v.id,
          size: v.size,
          label: v.label,
          priceCents: v.price_cents,
          capacityUnits: v.capacity_units,
          cutOptions: v.cut_options,
        })),
      options: p.product_option
        .sort((a, b) => a.sort - b.sort)
        .map((o) => ({
          code: o.code,
          label: o.label,
          description: o.description,
          priceDeltaCents: o.price_delta_cents,
        })),
    }))
    .filter((p) => p.variants.length > 0)
    .sort((a, b) => sectionIndex(a.category) - sectionIndex(b.category));
}
