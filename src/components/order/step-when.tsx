"use client";

import type { BakeDay } from "@/lib/bake-days";
import { unitsToFullCakes } from "@/lib/pricing";
import { formatBakeDate, formatClock, formatDateTime } from "@/lib/time";
import { OUTLET } from "@/lib/outlet";
import { useDraft } from "./store";
import { btn, card, cx } from "@/components/ui/styles";

const LOW_UNITS = 40; // show "N cakes left" at 20 full cakes or fewer

export function dayState(d: BakeDay): "open" | "low" | "soldout" | "closed" {
  if (d.isOrderable) return d.remainingUnits <= LOW_UNITS ? "low" : "open";
  if (d.remainingUnits <= 0) return "soldout";
  return "closed";
}

export function StepWhen({ days, onNext }: { days: BakeDay[]; onNext: () => void }) {
  const { bakeDayId, setBakeDay } = useDraft();
  const visible = days.slice(0, 18);

  return (
    <div>
      <div className={cx(card, "flex flex-col gap-1 bg-leaf-soft p-4 text-sm sm:flex-row sm:items-center sm:justify-between")}>
        <div>
          <p className="font-bold">Pick-up only at {OUTLET.name}</p>
          <p className="text-muted">{OUTLET.address}</p>
        </div>
        <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline">
          Map
        </a>
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 text-muted">No bake days are open right now. New days are added every week.</p>
      ) : (
        <div role="radiogroup" aria-label="Bake day" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {visible.map((d) => {
            const state = dayState(d);
            const selectable = state === "open" || state === "low";
            const selected = d.id === bakeDayId;
            const cakesLeft = unitsToFullCakes(d.remainingUnits);
            const reason =
              state === "soldout" ? "Sold out" : state === "closed" ? "Orders closed" : state === "low" ? `${cakesLeft} cakes left` : "Open";
            return (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-disabled={!selectable}
                aria-label={`${formatBakeDate(d.date)}, ${reason}${selectable ? `, order by ${formatDateTime(d.cutoffAt)}` : ""}`}
                onClick={() => selectable && setBakeDay(d.id)}
                className={cx(
                  "relative flex flex-col items-start rounded-[var(--radius-card)] border-2 p-4 text-left transition duration-150",
                  selected
                    ? "border-primary bg-surface shadow-[var(--shadow-card)]"
                    : selectable
                      ? "border-line bg-surface hover:border-primary/50"
                      : "cursor-not-allowed border-line/60 bg-bg text-muted",
                )}
              >
                <span className="block font-display text-xl">{formatBakeDate(d.date)}</span>
                <span className="mt-1 block text-xs">
                  Collect {formatClock(d.pickupStart)} to {formatClock(d.pickupEnd)}
                </span>
                <span
                  className={cx(
                    "mt-3 inline-block rounded-full px-2 py-0.5 text-xs font-bold",
                    state === "open" && "bg-leaf-soft text-leaf",
                    state === "low" && "bg-accent-soft text-ink",
                    (state === "soldout" || state === "closed") && "bg-danger-soft text-danger",
                  )}
                >
                  {reason}
                </span>
                {selectable && (
                  <span className="mt-2 block text-xs text-muted">Order by {formatDateTime(d.cutoffAt)}</span>
                )}
                {selected && (
                  <span aria-hidden="true" className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-full bg-primary text-xs text-white">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-8 flex justify-end">
        <button type="button" onClick={onNext} disabled={!bakeDayId} className={cx(btn.base, btn.primary)}>
          Continue to cakes
        </button>
      </div>
    </div>
  );
}
