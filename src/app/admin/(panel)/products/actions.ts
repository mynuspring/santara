"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { capacityUnitsFor, CATEGORIES, type Category } from "@/lib/pricing";
import { audit, requireStaff } from "@/lib/staff";
import {
  getAdminProduct,
  parseRM,
  PRODUCT_IMAGE_BUCKET,
  ADMIN_SIZES,
  slugify,
  splitList,
  type AdminSize,
} from "@/lib/admin-products";

export interface ProductResult {
  ok: boolean;
  message: string;
}

const MAX_OPTIONS = 8;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const dateOrEmpty = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);

const baseSchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  name: z.string().trim().min(1, "Give the item a name.").max(80),
  category: z.enum(CATEGORIES.map((c) => c.key) as [Category, ...Category[]]),
  shortDesc: z.string().trim().max(140, "Keep the one-line description under 140 characters."),
  description: z.string().trim().max(1000),
  ingredients: z.string().trim().max(500),
  allergens: z.string().max(200),
  availableFrom: dateOrEmpty,
  availableUntil: dateOrEmpty,
  sort: z.coerce.number().int().min(0).max(999),
});

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

function revalidateMenu() {
  revalidatePath("/admin/products");
  revalidatePath("/", "layout");
}

/** Create or update a menu item with its sizes, choices and photo. */
export async function saveProduct(_prev: ProductResult | null, form: FormData): Promise<ProductResult> {
  const staff = await requireStaff(["owner"]);

  const parsed = baseSchema.safeParse({
    id: str(form, "id"),
    name: str(form, "name"),
    category: str(form, "category"),
    shortDesc: str(form, "shortDesc"),
    description: str(form, "description"),
    ingredients: str(form, "ingredients"),
    allergens: str(form, "allergens"),
    availableFrom: str(form, "availableFrom"),
    availableUntil: str(form, "availableUntil"),
    sort: str(form, "sort") || "0",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;
  if (v.availableFrom && v.availableUntil && v.availableFrom > v.availableUntil) {
    return { ok: false, message: "The 'available until' date must be after the 'available from' date." };
  }

  const before = v.id ? await getAdminProduct(v.id) : null;
  if (v.id && !before) return { ok: false, message: "That item no longer exists." };

  // Sizes
  const variants: { size: AdminSize; label: string; price_cents: number; cut_options: string[]; is_active: boolean; sort: number }[] = [];
  for (const [i, size] of ADMIN_SIZES.entries()) {
    const enabled = form.get(`${size}.enabled`) === "on";
    const label = str(form, `${size}.label`).trim();
    const priceText = str(form, `${size}.price`).trim();
    if (!enabled && !priceText && !before?.variants.some((x) => x.size === size)) continue;
    const price = parseRM(priceText);
    const name = size === "single" ? "single size" : `${size} size`;
    if (enabled && (price === null || price <= 0)) return { ok: false, message: `Enter a price for the ${name}.` };
    if (enabled && !label && size !== "single") return { ok: false, message: `Enter a label for the ${name}.` };
    if (price !== null && price > 1_000_000) return { ok: false, message: `The ${name} price looks too high.` };
    variants.push({
      size,
      label: label || { full: "Full loaf", half: "Half loaf", single: "" }[size],
      price_cents: price ?? 0,
      cut_options: size === "full" ? splitList(str(form, `${size}.cuts`)).slice(0, 8) : [],
      is_active: enabled,
      sort: i,
    });
  }
  if (!variants.some((x) => x.is_active)) return { ok: false, message: "Turn on at least one size with a price." };

  // Choices (e.g. milk or dark chocolate)
  const options: { option_group: string; code: string; label: string; description: string; price_delta_cents: number; sort: number }[] = [];
  for (let i = 0; i < MAX_OPTIONS; i++) {
    const label = str(form, `opt${i}.label`).trim();
    if (!label) continue;
    const deltaText = str(form, `opt${i}.delta`).trim();
    const delta = deltaText ? parseRM(deltaText) : 0;
    if (delta === null) return { ok: false, message: `Check the extra price for "${label}".` };
    let code = str(form, `opt${i}.code`).trim() || slugify(label);
    while (options.some((o) => o.code === code)) code = `${code}-2`;
    options.push({
      option_group: "choice",
      code: code.slice(0, 40),
      label: label.slice(0, 60),
      description: str(form, `opt${i}.description`).trim().slice(0, 120),
      price_delta_cents: delta,
      sort: options.length,
    });
  }

  // Photo
  let imageUrl = before?.imageUrl ?? null;
  const file = form.get("image");
  if (form.get("removeImage") === "on") imageUrl = null;
  if (file instanceof File && file.size > 0) {
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return { ok: false, message: "Upload a JPG, PNG or WebP photo." };
    if (file.size > MAX_IMAGE_BYTES) return { ok: false, message: "The photo must be 4 MB or smaller." };
    const path = `${slugify(v.name)}-${Date.now()}.${ext}`;
    const up = await db().storage.from(PRODUCT_IMAGE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) return { ok: false, message: `Photo upload failed: ${up.error.message}` };
    imageUrl = db().storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
  }

  const row = {
    name: v.name,
    category: v.category,
    short_desc: v.shortDesc,
    description: v.description,
    ingredients: v.ingredients,
    allergens: splitList(v.allergens).map((a) => a.toLowerCase()).slice(0, 12),
    image_url: imageUrl,
    available_from: v.availableFrom || null,
    available_until: v.availableUntil || null,
    is_active: form.get("isActive") === "on",
    sst_applies: form.get("sstApplies") === "on",
    sort: v.sort,
  };

  let productId = v.id;
  if (!productId) {
    let slug = slugify(v.name);
    const { data: clash } = await db().from("product").select("slug").like("slug", `${slug}%`);
    const taken = new Set((clash ?? []).map((r) => r.slug));
    for (let n = 2; taken.has(slug); n++) slug = `${slugify(v.name)}-${n}`;
    const { data, error } = await db().from("product").insert({ ...row, slug }).select("id").single();
    if (error) return { ok: false, message: error.message };
    productId = data.id as string;
  } else {
    const { error } = await db().from("product").update(row).eq("id", productId);
    if (error) return { ok: false, message: error.message };
  }

  // Sizes: upsert by (product, size). A size that is switched off is hidden, not
  // deleted, because past orders point at it.
  const { error: vErr } = await db()
    .from("product_variant")
    .upsert(
      variants.map((x) => ({ ...x, product_id: productId, capacity_units: capacityUnitsFor(v.category, x.size) })),
      { onConflict: "product_id,size" },
    );
  if (vErr) return { ok: false, message: `Saved the item but not its sizes: ${vErr.message}` };

  // Choices: orders keep their own copy of the choice, so replace them wholesale.
  const { error: dErr } = await db().from("product_option").delete().eq("product_id", productId);
  if (dErr) return { ok: false, message: `Saved the item but not its choices: ${dErr.message}` };
  if (options.length > 0) {
    const { error: oErr } = await db()
      .from("product_option")
      .insert(options.map((o) => ({ ...o, product_id: productId })));
    if (oErr) return { ok: false, message: `Saved the item but not its choices: ${oErr.message}` };
  }

  // Tidy up a replaced or removed photo.
  if (before?.imageUrl && before.imageUrl !== imageUrl) await removeImage(before.imageUrl);

  await audit(staff, v.id ? "product.update" : "product.create", "product", productId, before, { ...row, variants, options });
  revalidateMenu();
  if (!v.id) redirect(`/admin/products/${productId}?created=1`);
  return { ok: true, message: "Saved. The shop shows the change straight away." };
}

/**
 * Delete a menu item. Owner only. An item that has ever been ordered is hidden instead,
 * so past orders, baking lists and reports stay intact.
 */
export async function deleteProduct(_prev: ProductResult | null, form: FormData): Promise<ProductResult> {
  const staff = await requireStaff(["owner"]);
  const id = str(form, "id");
  const before = await getAdminProduct(id);
  if (!before) return { ok: false, message: "That item no longer exists." };

  const variantIds = before.variants.map((x) => x.id);
  let ordered = 0;
  if (variantIds.length > 0) {
    const { count, error } = await db()
      .from("order_item")
      .select("id", { count: "exact", head: true })
      .in("variant_id", variantIds);
    if (error) return { ok: false, message: error.message };
    ordered = count ?? 0;
  }

  if (ordered > 0) {
    const { error } = await db().from("product").update({ is_active: false }).eq("id", id);
    if (error) return { ok: false, message: error.message };
    await audit(staff, "product.hide", "product", id, before, { is_active: false, reason: "has orders" });
    revalidateMenu();
    return {
      ok: true,
      message: "This item has past orders, so it was hidden from the shop instead of deleted. You can show it again any time.",
    };
  }

  const { error } = await db().from("product").delete().eq("id", id);
  if (error) return { ok: false, message: error.message };
  if (before.imageUrl) await removeImage(before.imageUrl);
  await audit(staff, "product.delete", "product", id, before, null);
  revalidateMenu();
  redirect("/admin/products?deleted=1");
}

async function removeImage(url: string) {
  const marker = `/object/public/${PRODUCT_IMAGE_BUCKET}/`;
  const i = url.indexOf(marker);
  if (i === -1) return;
  const { error } = await db().storage.from(PRODUCT_IMAGE_BUCKET).remove([decodeURIComponent(url.slice(i + marker.length))]);
  if (error) console.error("[product image cleanup]", error.message);
}
