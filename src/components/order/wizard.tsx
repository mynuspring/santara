"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { BakeDay } from "@/lib/bake-days";
import type { Channel } from "@/lib/messaging/types";
import { pickupSlots } from "@/lib/pickup";
import { quote, type CatalogProduct } from "@/lib/pricing";
import { useDraft, STEPS, type StepIndex } from "./store";
import { StepWhen } from "./step-when";
import { StepCakes } from "./step-cakes";
import { StepDetails, validateDetails } from "./step-details";
import { StepReview, type PlaceTestOrder } from "./step-review";
import { OrderSummary } from "./order-summary";
import { cx } from "@/components/ui/styles";

export interface WizardProps {
  products: CatalogProduct[];
  days: BakeDay[];
  /** How customers get a code to confirm their number before paying, or null when they need not */
  phoneCheck?: Channel | null;
  /** Set only on the owner's test page: places the order without paying */
  placeTestOrder?: PlaceTestOrder;
}

export function Wizard({ products, days, phoneCheck = null, placeTestOrder }: WizardProps) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 text-muted lg:px-6" aria-busy="true">
        One moment…
      </div>
    );
  }
  return <WizardInner products={products} days={days} phoneCheck={phoneCheck} placeTestOrder={placeTestOrder} />;
}

function WizardInner({ products, days, phoneCheck = null, placeTestOrder }: WizardProps) {
  const router = useRouter();
  const { step, setStep, bakeDayId, setBakeDay, pickupFrom, bag, details } = useDraft();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const day = days.find((d) => d.id === bakeDayId) ?? null;
  const slot = (day && pickupSlots(day.pickupStart, day.pickupEnd).find((s) => s.from === pickupFrom)) ?? null;
  const q = useMemo(() => quote(products, bag), [products, bag]);

  // A saved draft may point at a day that has since closed or sold out.
  useEffect(() => {
    if (bakeDayId && (!day || !day.isOrderable)) {
      setBakeDay(null);
      setStep(0);
      setNotice("The bake day in your saved order is no longer open. Please pick another day.");
    }
  }, [bakeDayId, day, setBakeDay, setStep]);

  // Keep the live calendar fresh while the page is open.
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 60_000);
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [router]);

  const canEnter = (s: StepIndex): boolean => {
    if (s >= 1 && (!day?.isOrderable || !slot)) return false;
    if (s >= 2 && (q.lines.length === 0 || q.issues.length > 0 || (day && q.capacityUnits > day.remainingUnits)))
      return false;
    if (s >= 3 && Object.keys(validateDetails(details)).length > 0) return false;
    return true;
  };

  const go = (s: StepIndex) => {
    if (!canEnter(s)) return;
    setNotice(null);
    setStep(s);
    requestAnimationFrame(() => {
      headingRef.current?.focus();
      headingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const current: StepIndex = canEnter(step) ? step : 0;

  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-32 pt-8 lg:px-6 lg:pb-16">
      <h1 className="text-3xl lg:text-4xl">Place your order</h1>

      <nav aria-label="Order steps" className="mt-6">
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((label, i) => {
            const done = i < current;
            const active = i === current;
            const enabled = i <= current || canEnter(i as StepIndex);
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => go(i as StepIndex)}
                  disabled={!enabled}
                  aria-current={active ? "step" : undefined}
                  className={cx(
                    "w-full border-t-4 pt-2 text-left text-xs font-bold uppercase tracking-wider transition sm:text-sm",
                    active ? "border-primary text-ink" : done ? "border-leaf text-ink" : "border-line text-muted",
                    enabled ? "cursor-pointer" : "cursor-default",
                  )}
                >
                  <span className="sr-only">Step {i + 1}: </span>
                  {label}
                  {done && <span className="sr-only"> (done)</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-8" aria-labelledby="step-heading">
          <h2 id="step-heading" ref={headingRef} tabIndex={-1} className="scroll-mt-24 text-2xl focus:outline-none focus-visible:outline-none">
            {["When would you like to collect?", "Choose your bakes", "Your details", "Review and pay"][current]}
          </h2>
          {notice && (
            <p role="status" className="mt-4 rounded-[var(--radius-input)] bg-accent-soft px-4 py-3 text-sm">
              {notice}
            </p>
          )}
          <div className="mt-6">
            {current === 0 && <StepWhen days={days} onNext={() => go(1)} />}
            {current === 1 && day && (
              <StepCakes products={products} day={day} quote={q} onNext={() => go(2)} onBack={() => go(0)} />
            )}
            {current === 2 && <StepDetails phoneCheck={phoneCheck} onNext={() => go(3)} onBack={() => go(1)} />}
            {current === 3 && day && slot && (
              <StepReview
                phoneCheck={phoneCheck}
                placeTestOrder={placeTestOrder}
                day={day}
                slot={slot}
                quote={q}
                onBack={() => go(2)}
                onRestart={(message) => {
                  setNotice(message);
                  setStep(0);
                  router.refresh();
                }}
                onPriceChanged={(message) => {
                  setNotice(message);
                  router.refresh();
                }}
              />
            )}
          </div>
        </section>

        <aside className="lg:col-span-4">
          <OrderSummary day={day} slot={slot} quote={q} onEdit={(s) => go(s)} />
        </aside>
      </div>
    </div>
  );
}
