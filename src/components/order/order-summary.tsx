"use client";

import { useState } from "react";
import type { BakeDay } from "@/lib/bake-days";
import type { PickupSlot } from "@/lib/pickup";
import { shortLabel, type Quote } from "@/lib/pricing";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatHours } from "@/lib/time";
import type { StepIndex } from "./store";
import { OrderTotals } from "@/components/order-totals";
import { card, cx } from "@/components/ui/styles";

interface Props {
  day: BakeDay | null;
  slot: PickupSlot | null;
  quote: Quote;
  onEdit: (s: StepIndex) => void;
}

export function OrderSummary({ day, slot, quote, onEdit }: Props) {
  const [open, setOpen] = useState(false);
  const body = <SummaryBody day={day} slot={slot} quote={quote} onEdit={onEdit} />;

  return (
    <>
      {/* Desktop: sticky panel */}
      <div className={cx(card, "sticky top-24 hidden p-5 lg:block")}>
        <h2 className="text-xl">Your order</h2>
        {body}
      </div>

      {/* Mobile: bottom bar with a drawer */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface shadow-[0_-8px_24px_rgb(43_29_20/8%)] lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="summary-drawer"
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-14 w-full items-center justify-between px-4"
        >
          <span className="text-sm">
            {day ? formatBakeDate(day.date) : "No day yet"} · {quote.itemCount} {quote.itemCount === 1 ? "item" : "items"}
          </span>
          <span className="flex items-center gap-2 font-bold">
            {formatRM(quote.totalCents)}
            <span aria-hidden="true" className={cx("transition", open && "rotate-180")}>
              ▴
            </span>
          </span>
        </button>
        {open && (
          <div id="summary-drawer" className="max-h-[60vh] overflow-y-auto border-t border-line px-4 pb-6">
            {body}
          </div>
        )}
      </div>
    </>
  );
}

function SummaryBody({ day, slot, quote, onEdit }: Props) {
  return (
    <>
      <dl className="mt-3 text-sm">
        <Row label="Bake day" onEdit={() => onEdit(0)}>
          {day ? formatBakeDate(day.date, { year: true }) : "Not chosen"}
        </Row>
        <Row label="Pick-up time" onEdit={day ? () => onEdit(0) : undefined}>
          {slot ? formatHours(slot.from, slot.to) : "Not chosen"}
        </Row>
        <Row label="Get it">Pick-up at the outlet</Row>
        <Row label="Items" onEdit={day ? () => onEdit(1) : undefined}>
          {quote.lines.length === 0 ? (
            "None yet"
          ) : (
            <ul className="space-y-1">
              {quote.lines.map((l, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    {l.qty} × {l.productName}
                    <span className="block text-xs text-muted">
                      {[shortLabel(l.variantLabel), l.optionLabel, l.cut, quote.sstCents > 0 && !l.sstApplies && "No SST"].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span>{formatRM(l.lineTotalCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Row>
      </dl>
      <OrderTotals {...quote} />
      <p className="mt-1 text-xs text-muted">No delivery fee. Pick-up is free.</p>
    </>
  );
}

function Row({ label, children, onEdit }: { label: string; children: React.ReactNode; onEdit?: () => void }) {
  return (
    <div className="border-b border-line py-3">
      <div className="flex items-center justify-between">
        <dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt>
        {onEdit && (
          <button type="button" onClick={onEdit} className="text-xs font-bold text-primary underline">
            Edit<span className="sr-only"> {label.toLowerCase()}</span>
          </button>
        )}
      </div>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
