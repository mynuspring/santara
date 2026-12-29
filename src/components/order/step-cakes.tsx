"use client";

import { useState } from "react";
import type { BakeDay } from "@/lib/bake-days";
import { byCategory, SST_PERCENT, shortLabel, unitsToFullCakes, type CatalogProduct, type Quote } from "@/lib/pricing";
import { formatRM } from "@/lib/money";
import { ProductArt } from "@/components/product-art";
import { useDraft } from "./store";
import { btn, card, cx } from "@/components/ui/styles";

interface Props {
  products: CatalogProduct[];
  day: BakeDay;
  quote: Quote;
  onNext: () => void;
  onBack: () => void;
}

export function StepCakes({ products, day, quote, onNext, onBack }: Props) {
  const { bag, setQty, removeLine } = useDraft();
  const over = quote.capacityUnits > day.remainingUnits;
  const sections = byCategory(products);

  return (
    <div>
      {products.some((p) => p.sstApplies) && (
        <p className="mb-6 text-sm text-muted">
          Prices are before {SST_PERCENT}% SST, which is added to your total{products.every((p) => p.sstApplies) ? "" : " except on items marked No SST"}.
        </p>
      )}
      {sections.map((s) => (
        <section key={s.key} aria-labelledby={`section-${s.key}`} className="mt-10 first:mt-0">
          <h3 id={`section-${s.key}`} className="mb-4 text-2xl">
            {s.title}
          </h3>
          <ul className="grid gap-4 sm:grid-cols-2">
            {s.products.map((p) => (
              <ProductConfigurator key={p.id} product={p} />
            ))}
          </ul>
        </section>
      ))}

      <div className="mt-8">
        <h3 className="text-xl">Your bag</h3>
        {bag.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing yet. Add something from the menu above.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
            {bag.map((line, i) => {
              const priced = quote.lines.find(
                (l) => l.variantId === line.variantId && l.cut === (line.cut ?? null) && l.optionCode === (line.optionCode ?? null),
              );
              const issue = quote.issues.find((x) => x.index === i);
              return (
                <li key={`${line.variantId}-${line.cut}-${line.optionCode}`} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{priced?.productName ?? "Unavailable item"}</p>
                    <p className="text-sm text-muted">
                      {[priced?.variantLabel, priced?.optionLabel, priced?.cut].filter(Boolean).join(" · ")}
                    </p>
                    {issue && <p className="text-sm text-danger">{issue.message}</p>}
                  </div>
                  <QtyStepper value={line.qty} onChange={(n) => setQty(i, n)} label={priced?.productName ?? "item"} />
                  <span className="w-20 text-right font-bold">{priced ? formatRM(priced.lineTotalCents) : ""}</span>
                  <button type="button" onClick={() => removeLine(i)} className="text-sm font-bold text-danger underline">
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {over && (
          <p role="alert" className="mt-3 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
            Only {unitsToFullCakes(day.remainingUnits)} fresh bakes (or {day.remainingUnits} half loaves) are left on this
            day. Please reduce your bag or pick another day.
          </p>
        )}
      </div>

      <div className="mt-8 flex justify-between">
        <button type="button" onClick={onBack} className={cx(btn.base, btn.ghost)}>
          Back
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={quote.lines.length === 0 || quote.issues.length > 0 || over}
          className={cx(btn.base, btn.primary)}
        >
          Continue to details
        </button>
      </div>
    </div>
  );
}

function ProductConfigurator({ product }: { product: CatalogProduct }) {
  const addLine = useDraft((s) => s.addLine);
  const [variantId, setVariantId] = useState(product.variants[0].id);
  const variant = product.variants.find((v) => v.id === variantId) ?? product.variants[0];
  const [cut, setCut] = useState<string | null>(null);
  const [optionCode, setOptionCode] = useState<string | null>(null);
  const [qty, setQtyLocal] = useState(1);
  const [added, setAdded] = useState(false);

  const needsCut = variant.cutOptions.length > 0;
  const needsOption = product.options.length > 0;
  const effectiveCut = needsCut ? (cut && variant.cutOptions.includes(cut) ? cut : variant.cutOptions[0]) : null;
  const effectiveOption = needsOption ? optionCode ?? product.options[0].code : null;
  const option = product.options.find((o) => o.code === effectiveOption);
  const unit = variant.priceCents + (option?.priceDeltaCents ?? 0);

  return (
    <li className={cx(card, "flex flex-col overflow-hidden")}>
      <ProductArt slug={product.slug} category={product.category} imageUrl={product.imageUrl} className="h-28 w-full object-cover" />
      <div className="flex flex-1 flex-col p-4">
        <h4 className="text-lg">{product.name}</h4>
        {product.shortDesc && <p className="text-sm text-muted">{product.shortDesc}</p>}
        {!product.sstApplies && <p className="text-xs font-bold text-leaf">No SST</p>}

        {product.variants.length === 1 ? (
          <p className="mt-2 text-sm text-muted">
            {[variant.label, formatRM(variant.priceCents)].filter(Boolean).join(" · ")}
          </p>
        ) : (
          <fieldset className="mt-3">
            <legend className="text-xs font-bold uppercase tracking-wider text-muted">Size</legend>
            <Chips
              name={`${product.slug}-size`}
              value={variant.id}
              onChange={setVariantId}
              options={product.variants.map((v) => ({ value: v.id, label: `${shortLabel(v.label)} · ${formatRM(v.priceCents)}` }))}
            />
          </fieldset>
        )}

        {needsOption && (
          <fieldset className="mt-3">
            <legend className="text-xs font-bold uppercase tracking-wider text-muted">Chocolate</legend>
            <Chips
              name={`${product.slug}-option`}
              value={effectiveOption!}
              onChange={setOptionCode}
              options={product.options.map((o) => ({ value: o.code, label: o.label }))}
            />
          </fieldset>
        )}

        {needsCut && (
          <fieldset className="mt-3">
            <legend className="text-xs font-bold uppercase tracking-wider text-muted">Cut</legend>
            <Chips
              name={`${product.slug}-cut`}
              value={effectiveCut!}
              onChange={setCut}
              options={variant.cutOptions.map((c) => ({ value: c, label: c }))}
            />
          </fieldset>
        )}

        {product.allergens.length > 0 && (
          <p className="mt-3 text-xs text-muted">Contains: {product.allergens.join(", ")}</p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <QtyStepper value={qty} onChange={setQtyLocal} label={product.name} />
          <button
            type="button"
            className={cx(btn.base, btn.primary, "px-4")}
            onClick={() => {
              addLine({ variantId: variant.id, qty, cut: effectiveCut, optionCode: effectiveOption });
              setAdded(true);
              setQtyLocal(1);
              setTimeout(() => setAdded(false), 1500);
            }}
          >
            {added ? "Added ✓" : `Add · ${formatRM(unit * qty)}`}
          </button>
        </div>
        <span role="status" className="sr-only">
          {added ? `${product.name} added to your bag` : ""}
        </span>
      </div>
    </li>
  );
}

function Chips({
  name,
  value,
  onChange,
  options,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {options.map((o) => (
        <label
          key={o.value}
          className={cx(
            "cursor-pointer rounded-full border px-3 py-1.5 text-sm transition has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent",
            value === o.value ? "border-primary bg-primary text-white" : "border-line bg-surface hover:border-primary/50",
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}

export function QtyStepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center rounded-full border border-line bg-surface">
      <button
        type="button"
        aria-label={`Fewer ${label}`}
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={value <= 1}
        className="size-10 rounded-full text-lg font-bold disabled:opacity-30"
      >
        −
      </button>
      <span aria-live="polite" className="w-8 text-center font-bold">
        {value}
      </span>
      <button
        type="button"
        aria-label={`More ${label}`}
        onClick={() => onChange(Math.min(50, value + 1))}
        disabled={value >= 50}
        className="size-10 rounded-full text-lg font-bold disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}
