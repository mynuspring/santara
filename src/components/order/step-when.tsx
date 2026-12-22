"use client";

import { useMemo, useState } from "react";
import type { BakeDay } from "@/lib/bake-days";
import { pickupSlots } from "@/lib/pickup";
import { unitsToFullCakes } from "@/lib/pricing";
import { formatBakeDate, formatDateTime, formatHours, todayMY } from "@/lib/time";
import { addMonths, compareMonths, monthGrid, monthLabel, monthOf, type MonthKey } from "@/lib/calendar";
import { OUTLET } from "@/lib/outlet";
import { useDraft } from "./store";
import { btn, cx } from "@/components/ui/styles";

const LOW_UNITS = 40; // show "N left" at 20 full cakes or fewer
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function dayState(d: BakeDay): "open" | "low" | "soldout" | "closed" {
  if (d.isOrderable) return d.remainingUnits <= LOW_UNITS ? "low" : "open";
  if (d.remainingUnits <= 0) return "soldout";
  return "closed";
}

export function StepWhen({ days, onNext }: { days: BakeDay[]; onNext: () => void }) {
  const { bakeDayId, setBakeDay, pickupFrom, setPickupFrom } = useDraft();
  const today = todayMY();
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const selected = days.find((d) => d.id === bakeDayId) ?? null;

  const slots = selected ? pickupSlots(selected.pickupStart, selected.pickupEnd) : [];
  const slot = slots.find((s) => s.from === pickupFrom);

  // Months the customer can browse: this month up to the last month with a bake day.
  const firstMonth = monthOf(today);
  const lastMonth = days.length ? monthOf(days[days.length - 1].date) : firstMonth;
  const firstOpen = days.find((d) => d.isOrderable);
  const [month, setMonth] = useState<MonthKey>(() =>
    monthOf(selected?.date ?? firstOpen?.date ?? today),
  );
  const canPrev = compareMonths(month, firstMonth) > 0;
  const canNext = compareMonths(month, lastMonth) < 0;
  const label = monthLabel(month);
  const weeks = monthGrid(month);
  const openThisMonth = days.some((d) => d.isOrderable && compareMonths(monthOf(d.date), month) === 0);

  return (
    <div>
      <p className="text-sm text-muted">
        Pick-up only at {OUTLET.name}, {OUTLET.address}.{" "}
        <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">
          Map
        </a>
      </p>

      <div className="mt-6 rounded-[20px] border border-line bg-surface px-4 py-6 sm:px-8 sm:py-8">
        {/* Month header */}
        <div className="flex items-center justify-between">
          <MonthButton dir="prev" disabled={!canPrev} onClick={() => setMonth(addMonths(month, -1))} />
          <div className="text-center" aria-live="polite">
            <p className="font-display text-3xl tracking-[-0.02em] sm:text-4xl">{label.month}</p>
            <p className="eyebrow mt-1">{label.year}</p>
          </div>
          <MonthButton dir="next" disabled={!canNext} onClick={() => setMonth(addMonths(month, 1))} />
        </div>

        {/* Grid */}
        <div role="radiogroup" aria-label={`Bake days in ${label.month} ${label.year}`} className="mt-8">
          <div className="grid grid-cols-7 text-center" aria-hidden="true">
            {WEEKDAYS.map((w, i) => (
              <span key={i} className="pb-3 text-[11px] font-semibold tracking-[0.2em] text-muted">
                {w}
              </span>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 gap-1 sm:gap-2">
              {week.map((date, di) => {
                if (!date) return <span key={di} />;
                const day = byDate.get(date);
                const dayNum = Number(date.slice(8));
                const isToday = date === today;

                if (!day) {
                  return (
                    <span
                      key={date}
                      className="flex aspect-square flex-col items-center justify-center text-[15px] text-ink/25 sm:aspect-[5/4]"
                      aria-hidden={!isToday}
                    >
                      <span className={cx(isToday && "font-semibold text-ink")}>{dayNum}</span>
                      {isToday && <span className="mt-1 h-px w-4 bg-ink" />}
                    </span>
                  );
                }

                const state = dayState(day);
                const selectable = state === "open" || state === "low";
                const isSelected = day.id === bakeDayId;
                const cakesLeft = unitsToFullCakes(day.remainingUnits);
                const note =
                  state === "soldout" ? "Sold out" : state === "closed" ? "Closed" : state === "low" ? `${cakesLeft} left` : "Open";
                return (
                  <button
                    key={date}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-disabled={!selectable}
                    aria-label={`${WEEKDAY_NAMES[di]} ${formatBakeDate(date)}, ${note === "Open" ? "open" : note}${
                      selectable ? `, order by ${formatDateTime(day.cutoffAt)}` : ""
                    }`}
                    onClick={() => selectable && setBakeDay(day.id)}
                    className={cx(
                      "relative flex aspect-square flex-col items-center justify-center rounded-[12px] transition duration-150 sm:aspect-[5/4]",
                      isSelected
                        ? "bg-primary text-white shadow-[0_8px_20px_rgb(122_62_29/25%)]"
                        : selectable
                          ? "bg-accent-soft/70 text-ink hover:bg-accent-soft hover:ring-1 hover:ring-primary/30"
                          : "cursor-not-allowed text-ink/35",
                    )}
                  >
                    <span className={cx("font-display text-lg leading-none sm:text-[22px]", !selectable && "line-through")}>
                      {dayNum}
                    </span>
                    {state === "open" ? (
                      <span aria-hidden="true" className={cx("mt-1.5 size-1 rounded-full", isSelected ? "bg-white/80" : "bg-primary/60")} />
                    ) : (
                      <span
                        className={cx(
                          "mt-1 text-[9px] font-semibold uppercase tracking-[0.12em] sm:text-[10px]",
                          isSelected ? "text-white/80" : state === "low" ? "text-primary" : "text-muted",
                        )}
                      >
                        {note}
                      </span>
                    )}
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-white ring-2 ring-surface"
                      >
                        <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M3.5 8.5l3 3 6-6.5" />
                        </svg>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {!openThisMonth && (
          <p className="mt-6 text-center text-sm text-muted">
            No open bake days this month.{" "}
            {canNext && (
              <button type="button" className="text-ink underline underline-offset-4" onClick={() => setMonth(addMonths(month, 1))}>
                See next month
              </button>
            )}
          </p>
        )}

        {/* Legend */}
        <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 border-t border-line pt-5 text-xs text-muted">
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-[4px] bg-accent-soft" aria-hidden="true" /> Bake day
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-[4px] bg-primary" aria-hidden="true" /> Your pick
          </span>
          <span className="flex items-center gap-2">
            <span className="h-px w-3 bg-ink" aria-hidden="true" /> Today
          </span>
        </div>
      </div>

      {/* Selected day summary */}
      <div className="mt-6 min-h-[52px]" aria-live="polite">
        {selected ? (
          <p className="text-[15px]">
            <span className="font-display text-xl">{formatBakeDate(selected.date)}</span>
            <span className="text-muted"> · order by {formatDateTime(selected.cutoffAt)}</span>
          </p>
        ) : (
          <p className="text-sm text-muted">Choose a highlighted day to see the menu. We bake Friday to Sunday.</p>
        )}
      </div>

      {selected && (
        <fieldset className="mt-4">
          <legend className="font-display text-xl">What time will you collect?</legend>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {slots.map((s) => (
              <label
                key={s.from}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-[12px] border border-line bg-surface px-2 text-center text-[15px] transition hover:border-primary/50 has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="pickup-time"
                  className="sr-only"
                  checked={s.from === slot?.from}
                  onChange={() => setPickupFrom(s.from)}
                />
                {formatHours(s.from, s.to)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-6 flex items-center justify-end gap-4">
        {selected && !slot && <p className="text-sm text-muted">Choose a pick-up time to continue.</p>}
        <button type="button" onClick={onNext} disabled={!selected || !slot} className={cx(btn.base, btn.primary)}>
          Continue to menu
        </button>
      </div>
    </div>
  );
}

function MonthButton({ dir, disabled, onClick }: { dir: "prev" | "next"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "prev" ? "Previous month" : "Next month"}
      className="flex size-11 items-center justify-center rounded-full border border-line text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-line"
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <path d={dir === "prev" ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"} />
      </svg>
    </button>
  );
}
