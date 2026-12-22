import "server-only";
import { db } from "@/lib/supabase/server";

export const PRODUCT_IMAGE_BUCKET = "product-images";

/** Capacity units per size: a full box takes 2 (one cake), a half box 1. */
export const SIZE_UNITS = { full: 2, half: 1 } as const;
export type AdminSize = keyof typeof SIZE_UNITS;

export interface AdminVariant {
  id: string;
  size: string;
  label: string;
  priceCents: number;
  cutOptions: string[];
  isActive: boolean;
}

export interface AdminOption {
  code: string;
  label: string;
  description: string;
  priceDeltaCents: number;
}

export interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  shortDesc: string;
  description: string;
  ingredients: string;
  allergens: string[];
  imageUrl: string | null;
  availableFrom: string | null;
  availableUntil: string | null;
  isActive: boolean;
  sort: number;
  variants: AdminVariant[];
  options: AdminOption[];
}

const SELECT =
  "id, slug, name, short_desc, description, ingredients, allergens, image_url, available_from, available_until, is_active, sort, " +
  "product_variant (id, size, label, price_cents, cut_options, is_active, sort), " +
  "product_option (code, label, description, price_delta_cents, sort)";

interface Row {
  id: string;
  slug: string;
  name: string;
  short_desc: string;
  description: string;
  ingredients: string;
  allergens: string[];
  image_url: string | null;
  available_from: string | null;
  available_until: string | null;
  is_active: boolean;
  sort: number;
  product_variant: { id: string; size: string; label: string; price_cents: number; cut_options: string[]; is_active: boolean; sort: number }[];
  product_option: { code: string; label: string; description: string; price_delta_cents: number; sort: number }[];
}

function toProduct(p: Row): AdminProduct {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    shortDesc: p.short_desc,
    description: p.description,
    ingredients: p.ingredients,
    allergens: p.allergens,
    imageUrl: p.image_url,
    availableFrom: p.available_from,
    availableUntil: p.available_until,
    isActive: p.is_active,
    sort: p.sort,
    variants: [...p.product_variant]
      .sort((a, b) => a.sort - b.sort)
      .map((v) => ({ id: v.id, size: v.size, label: v.label, priceCents: v.price_cents, cutOptions: v.cut_options, isActive: v.is_active })),
    options: [...p.product_option]
      .sort((a, b) => a.sort - b.sort)
      .map((o) => ({ code: o.code, label: o.label, description: o.description, priceDeltaCents: o.price_delta_cents })),
  };
}

/** Every product, hidden ones included, in menu order. */
export async function listAdminProducts(): Promise<AdminProduct[]> {
  const { data, error } = await db().from("product").select(SELECT).order("sort").order("name");
  if (error) throw new Error(`listAdminProducts: ${error.message}`);
  return ((data ?? []) as unknown as Row[]).map(toProduct);
}

export async function getAdminProduct(id: string): Promise<AdminProduct | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("product").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(`getAdminProduct: ${error.message}`);
  return data ? toProduct(data as unknown as Row) : null;
}

/** "Chocolate Banana Cake" -> "chocolate-banana-cake" */
export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "cake"
  );
}

/** "RM 68.50", "68.5", "68" -> 6850. Returns null when it isn't a price. */
export function parseRM(s: string): number | null {
  const clean = s.replace(/rm/i, "").replace(/,/g, "").trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** "a, b ,, c" -> ["a","b","c"] */
export function splitList(s: string): string[] {
  return s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}
