"use client";

import { useActionState, useState } from "react";
import { deleteProduct, saveProduct } from "@/app/admin/(panel)/products/actions";
import type { AdminProduct, AdminSize } from "@/lib/admin-products";
import { CATEGORIES, SST_PERCENT } from "@/lib/pricing";
import { btn, card, cx, input } from "@/components/ui/styles";

const OPTION_ROWS = 8;
const label = "mb-1 block text-sm font-bold";
const hint = "mt-1 text-xs text-muted";

function rm(cents: number | undefined): string {
  return cents === undefined ? "" : (cents / 100).toFixed(2);
}

export function ProductForm({ product }: { product: AdminProduct | null }) {
  const [state, action, pending] = useActionState(saveProduct, null);
  const full = product?.variants.find((v) => v.size === "full");
  const half = product?.variants.find((v) => v.size === "half");
  const single = product?.variants.find((v) => v.size === "single");
  const [optionCount, setOptionCount] = useState(Math.max(product?.options.length ?? 0, 1));

  return (
    <form action={action} className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
      <input type="hidden" name="id" value={product?.id ?? ""} />

      <div className="grid gap-6">
        <section className={cx(card, "grid gap-4 p-5")}>
          <h2 className="text-lg">About the item</h2>
          <div>
            <label htmlFor="name" className={label}>Name</label>
            <input id="name" name="name" required maxLength={80} defaultValue={product?.name} className={input} />
          </div>
          <div>
            <label htmlFor="category" className={label}>Menu section</label>
            <select id="category" name="category" defaultValue={product?.category ?? "fresh"} className={input}>
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>{c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="shortDesc" className={label}>One-line description</label>
            <input id="shortDesc" name="shortDesc" maxLength={140} defaultValue={product?.shortDesc} className={input} />
            <p className={hint}>Shown under the name on the menu.</p>
          </div>
          <div>
            <label htmlFor="description" className={label}>Full description</label>
            <textarea id="description" name="description" rows={3} maxLength={1000} defaultValue={product?.description} className={cx(input, "py-2")} />
          </div>
          <div>
            <label htmlFor="ingredients" className={label}>Ingredients</label>
            <textarea id="ingredients" name="ingredients" rows={2} maxLength={500} defaultValue={product?.ingredients} className={cx(input, "py-2")} />
          </div>
          <div>
            <label htmlFor="allergens" className={label}>Allergens</label>
            <input id="allergens" name="allergens" defaultValue={product?.allergens.join(", ")} placeholder="egg, dairy, gluten" className={input} />
            <p className={hint}>Separate with commas.</p>
          </div>
        </section>

        <section className={cx(card, "grid gap-4 p-5")}>
          <div>
            <h2 className="text-lg">Sizes and prices</h2>
            <p className={hint}>In Freshly Baked, each item uses one cake of the day&apos;s capacity and a half size uses half. Spreads and snacks use none.</p>
          </div>
          <SizeRow size="half" title="Half" v={half} defaultLabel="Half loaf" />
          <SizeRow size="full" title="Full" v={full} defaultLabel="Full loaf" withCuts />
          <SizeRow size="single" title="One size" v={single} defaultLabel="" note="For anything sold one way, such as a bottle, a box or 3 pieces. The label can be empty." />
        </section>

        <section className={cx(card, "grid gap-4 p-5")}>
          <div>
            <h2 className="text-lg">Choices (optional)</h2>
            <p className={hint}>
              For example milk or dark chocolate. When an item has choices, customers must pick one. Leave the name empty to
              remove a choice.
            </p>
          </div>
          {Array.from({ length: optionCount }, (_, i) => {
            const o = product?.options[i];
            return (
              <fieldset key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_1.4fr_110px]">
                <legend className="sr-only">Choice {i + 1}</legend>
                <input type="hidden" name={`opt${i}.code`} defaultValue={o?.code} />
                <label className="text-xs font-bold">
                  Name
                  <input name={`opt${i}.label`} defaultValue={o?.label} maxLength={60} className={cx(input, "mt-1")} />
                </label>
                <label className="text-xs font-bold">
                  Short note
                  <input name={`opt${i}.description`} defaultValue={o?.description} maxLength={120} className={cx(input, "mt-1")} />
                </label>
                <label className="text-xs font-bold">
                  Extra (RM)
                  <input name={`opt${i}.delta`} inputMode="decimal" defaultValue={o ? rm(o.priceDeltaCents) : ""} placeholder="0.00" className={cx(input, "mt-1")} />
                </label>
              </fieldset>
            );
          })}
          {optionCount < OPTION_ROWS && (
            <button type="button" onClick={() => setOptionCount((n) => n + 1)} className={cx(btn.base, btn.secondary, "min-h-9 justify-self-start px-4 text-sm")}>
              Add a choice
            </button>
          )}
        </section>
      </div>

      <div className="grid content-start gap-6">
        <section className={cx(card, "grid gap-4 p-5")}>
          <h2 className="text-lg">Shop settings</h2>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" name="isActive" defaultChecked={product?.isActive ?? true} className="size-4 accent-[var(--color-primary)]" />
            Show in the shop
          </label>
          <div>
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="sstApplies" defaultChecked={product?.sstApplies ?? true} className="size-4 accent-[var(--color-primary)]" />
              Charge {SST_PERCENT}% SST
            </label>
            <p className={hint}>Added on top of the price at checkout, for every size. Untick for an item without SST.</p>
          </div>
          <div>
            <label htmlFor="sort" className={label}>Menu position</label>
            <input id="sort" name="sort" type="number" min={0} max={999} defaultValue={product?.sort ?? 10} className={cx(input, "w-28")} />
            <p className={hint}>Lower numbers show first.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="availableFrom" className={label}>Available from</label>
              <input id="availableFrom" name="availableFrom" type="date" defaultValue={product?.availableFrom ?? ""} className={input} />
            </div>
            <div>
              <label htmlFor="availableUntil" className={label}>Until</label>
              <input id="availableUntil" name="availableUntil" type="date" defaultValue={product?.availableUntil ?? ""} className={input} />
            </div>
          </div>
          <p className={hint}>Leave the dates empty for an item that&apos;s always on the menu.</p>
        </section>

        <section className={cx(card, "grid gap-3 p-5")}>
          <h2 className="text-lg">Photo</h2>
          {product?.imageUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.imageUrl} alt="" className="aspect-[8/5] w-full rounded-xl object-cover" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="removeImage" className="size-4" /> Remove this photo
              </label>
            </>
          )}
          <input name="image" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload a photo" className="text-sm" />
          <p className={hint}>JPG, PNG or WebP, up to 4 MB. A landscape photo looks best.</p>
        </section>

        <div className="grid gap-2">
          <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
            {pending ? "Saving…" : product ? "Save changes" : "Add item"}
          </button>
          {state && (
            <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>
              {state.message}
            </p>
          )}
        </div>
      </div>
    </form>
  );
}

function SizeRow({
  size,
  title,
  v,
  defaultLabel,
  withCuts,
  note,
}: {
  size: AdminSize;
  title: string;
  v: AdminProduct["variants"][number] | undefined;
  defaultLabel: string;
  withCuts?: boolean;
  note?: string;
}) {
  const [on, setOn] = useState(v?.isActive ?? false);
  return (
    <fieldset className="grid gap-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-bold">{title}</legend>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name={`${size}.enabled`} checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4" />
        Sell this size
      </label>
      {note && <p className="text-xs text-muted">{note}</p>}
      <div className={cx("grid gap-3 sm:grid-cols-[1fr_140px]", !on && "opacity-50")}>
        <label className="text-xs font-bold">
          Label
          <input name={`${size}.label`} defaultValue={v?.label ?? defaultLabel} maxLength={60} className={cx(input, "mt-1")} />
        </label>
        <label className="text-xs font-bold">
          Price (RM)
          <input name={`${size}.price`} inputMode="decimal" defaultValue={rm(v?.priceCents)} placeholder="20.00" className={cx(input, "mt-1")} />
        </label>
        {withCuts && (
          <label className="text-xs font-bold sm:col-span-2">
            Cutting choices
            <input name={`${size}.cuts`} defaultValue={(v?.cutOptions ?? []).join(", ")} className={cx(input, "mt-1")} />
            <span className="mt-1 block font-normal text-muted">Separate with commas. Leave empty for no cutting choice.</span>
          </label>
        )}
      </div>
    </fieldset>
  );
}

export function DeleteProduct({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(deleteProduct, null);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="grid gap-2">
      {!confirm ? (
        <button type="button" onClick={() => setConfirm(true)} className="justify-self-start text-sm font-bold text-danger underline">
          Delete this item
        </button>
      ) : (
        <form action={action} className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm">
          <input type="hidden" name="id" value={id} />
          <span>Delete {name}? This can&apos;t be undone.</span>
          <button type="submit" disabled={pending} className={cx(btn.base, "min-h-9 bg-danger px-4 text-white")}>
            {pending ? "Deleting…" : "Yes, delete"}
          </button>
          <button type="button" onClick={() => setConfirm(false)} className={cx(btn.base, btn.ghost, "min-h-9 px-4")}>
            Keep it
          </button>
        </form>
      )}
      {state && <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</p>}
    </div>
  );
}
