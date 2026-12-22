"use client";

import { useState } from "react";
import type { Channel } from "@/lib/messaging/types";
import { toE164 } from "@/lib/phone";
import { useDraft, type Details } from "./store";
import { btn, cx, input } from "@/components/ui/styles";

type Errors = Partial<Record<keyof Details, string>>;

export function validateDetails(d: Details): Errors {
  const e: Errors = {};
  if (!d.name.trim()) e.name = "Enter your name.";
  else if (d.name.length > 80) e.name = "Keep your name under 80 characters.";
  if (!toE164(d.phone)) e.phone = "Enter a valid mobile number, e.g. 012-345 6789.";
  if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = "Enter a valid email.";
  if (d.remarks.length > 300) e.remarks = "Keep remarks under 300 characters.";
  return e;
}

export function StepDetails({
  phoneCheck,
  onNext,
  onBack,
}: {
  phoneCheck: Channel | null;
  onNext: () => void;
  onBack: () => void;
}) {
  const { details, setDetails } = useDraft();
  const [touched, setTouched] = useState(false);
  const errors = validateDetails(details);
  const show = (k: keyof Details) => (touched ? errors[k] : undefined);

  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        setTouched(true);
        if (Object.keys(errors).length === 0) onNext();
        else document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="name" label="Your name" error={show("name")}>
          <input
            id="name"
            className={input}
            autoComplete="name"
            maxLength={80}
            value={details.name}
            onChange={(e) => setDetails({ name: e.target.value })}
            aria-invalid={!!show("name")}
            aria-describedby={show("name") ? "name-error" : undefined}
          />
        </Field>
        <Field
          id="phone"
          label="Mobile number"
          hint={
            phoneCheck
              ? `We ${phoneCheck === "whatsapp" ? "WhatsApp" : "text"} a code here before you pay, and contact you here about your order.`
              : "We contact you here about your order."
          }
          error={show("phone")}
        >
          <input
            id="phone"
            className={input}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="012-345 6789"
            value={details.phone}
            onChange={(e) => setDetails({ phone: e.target.value })}
            aria-invalid={!!show("phone")}
            aria-describedby={show("phone") ? "phone-error" : "phone-hint"}
          />
        </Field>
        <Field id="email" label="Email (optional)" hint="For your payment receipt." error={show("email")}>
          <input
            id="email"
            className={input}
            type="email"
            autoComplete="email"
            value={details.email}
            onChange={(e) => setDetails({ email: e.target.value })}
            aria-invalid={!!show("email")}
            aria-describedby={show("email") ? "email-error" : "email-hint"}
          />
        </Field>
      </div>

      <div className="mt-6">
        <Field id="remarks" label="Remarks (optional)" error={show("remarks")}>
          <textarea
            id="remarks"
            className={cx(input, "min-h-24 py-2")}
            maxLength={300}
            value={details.remarks}
            onChange={(e) => setDetails({ remarks: e.target.value })}
            aria-invalid={!!show("remarks")}
          />
        </Field>
      </div>

      <div className="mt-8 flex justify-between">
        <button type="button" onClick={onBack} className={cx(btn.base, btn.ghost)}>
          Back
        </button>
        <button type="submit" className={cx(btn.base, btn.primary)}>
          Review order
        </button>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
