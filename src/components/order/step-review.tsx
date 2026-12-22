"use client";

import { useState } from "react";
import type { BakeDay } from "@/lib/bake-days";
import type { Channel } from "@/lib/messaging/types";
import type { OrderInput } from "@/lib/order-input";
import type { PickupSlot } from "@/lib/pickup";
import type { Quote } from "@/lib/pricing";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatHours } from "@/lib/time";
import { OUTLET } from "@/lib/outlet";
import { PhoneCode } from "./phone-code";
import { useDraft } from "./store";
import { btn, card, cx } from "@/components/ui/styles";

interface OrderResponse {
  checkoutUrl?: string;
  error?: { code: string; message: string; statusUrl?: string };
}
export type PlaceTestOrder = (input: OrderInput) => Promise<OrderResponse>;

async function placeOrder(input: OrderInput): Promise<OrderResponse> {
  const res = await fetch("/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return res.json().catch(() => ({}));
}

interface Props {
  placeTestOrder?: PlaceTestOrder;
  day: BakeDay;
  slot: PickupSlot;
  quote: Quote;
  phoneCheck: Channel | null;
  onBack: () => void;
  onRestart: (message: string) => void;
  onPriceChanged: (message: string) => void;
}

export function StepReview({ placeTestOrder, day, slot, quote, phoneCheck, onBack, onRestart, onPriceChanged }: Props) {
  const { bag, details } = useDraft();
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmPhone, setConfirmPhone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setSubmitting(true);
    setError(null);
    try {
      const json = await (placeTestOrder ?? placeOrder)({
        bakeDayId: day.id,
        pickupFrom: slot.from,
        items: bag.map((b) => ({ variantId: b.variantId, qty: b.qty, cut: b.cut ?? null, optionCode: b.optionCode ?? null })),
        customer: { name: details.name, phone: details.phone, email: details.email },
        remarks: details.remarks,
        acceptTerms: true, // the button is disabled until the box is ticked
        clientTotalCents: quote.totalCents,
      });
      if (json.checkoutUrl) {
        // Keep the draft until payment is confirmed on the order page.
        window.location.assign(json.checkoutUrl);
        return;
      }
      const code = json.error?.code;
      const message = json.error?.message ?? "Something went wrong. Please try again.";
      if (code === "DAY_FULL" || code === "DAY_CLOSED" || code === "DAY_NOT_FOUND") {
        onRestart(`${message} Please pick another bake day.`);
      } else if (code === "SLOT_UNAVAILABLE") {
        onRestart(`${message} Please pick another time.`);
      } else if (code === "PHONE_UNVERIFIED") {
        setConfirmPhone(true);
      } else if (code === "PRICE_CHANGED") {
        onPriceChanged(message);
      } else if (code === "PAYMENT_FAILED" && json.error?.statusUrl) {
        window.location.assign(json.error.statusUrl);
        return;
      } else {
        setError(message);
      }
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    }
    setSubmitting(false);
  }

  return (
    <div>
      <div className={cx(card, "p-5")}>
        <h3 className="text-lg">Pick-up</h3>
        <p className="mt-1">
          <strong>{formatBakeDate(day.date, { year: true })}</strong>, {formatHours(slot.from, slot.to)}
        </p>
        <address className="mt-1 not-italic text-muted">
          {OUTLET.name}, {OUTLET.address}
        </address>
        <p className="mt-3 text-sm text-muted">
          Can&apos;t make it? Send a Lalamove or Grab rider with your order number. We don&apos;t deliver.
        </p>
      </div>

      <div className={cx(card, "mt-4 p-5")}>
        <h3 className="text-lg">Contact</h3>
        <p className="mt-1">{details.name}</p>
        <p className="text-muted">{details.phone}</p>
        {details.email && <p className="text-muted">{details.email}</p>}
        {details.remarks && <p className="mt-2 text-sm">Remarks: {details.remarks}</p>}
      </div>

      <label className="mt-6 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-5 accent-[var(--color-primary)]"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
        />
        <span className="text-sm">
          I understand this order is for collection at the outlet on the day and time above, and that changes or
          cancellations are handled by contacting Santara with my order number.
        </span>
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {confirmPhone ? (
        <PhoneCode
          channel={phoneCheck ?? "sms"}
          phone={details.phone}
          onChangeNumber={onBack}
          onVerified={() => {
            setConfirmPhone(false);
            void pay();
          }}
        />
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={onBack} className={cx(btn.base, btn.ghost)}>
              Back
            </button>
            <button
              type="button"
              onClick={pay}
              disabled={!accepted || submitting}
              aria-busy={submitting}
              className={cx(btn.base, btn.primary, "min-h-12 px-8 text-base")}
            >
              {placeTestOrder
                ? submitting
                  ? "Placing test order…"
                  : "Place test order, no payment"
                : submitting
                  ? "Opening payment…"
                  : `Pay ${formatRM(quote.totalCents)}`}
            </button>
          </div>
          <p className="mt-3 text-right text-xs text-muted">
            {placeTestOrder
              ? `A customer would pay ${formatRM(quote.totalCents)} on HitPay here.`
              : "Secure checkout by HitPay. FPX, cards, DuitNow QR and e-wallets."}
          </p>
        </>
      )}
    </div>
  );
}
