"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDraft } from "@/components/order/store";
import { btn, cx } from "@/components/ui/styles";

/** Polls the status endpoint after the HitPay redirect until the webhook marks the order paid. */
export function StatusPoller({ orderNo, token }: { orderNo: string; token: string }) {
  const router = useRouter();
  useEffect(() => {
    let tries = 0;
    const id = setInterval(async () => {
      tries++;
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderNo)}/status?t=${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (json.status && json.status !== "pending_payment") {
          clearInterval(id);
          router.refresh();
        }
      } catch {
        /* keep trying */
      }
      if (tries >= 60) clearInterval(id); // stop after ~5 minutes
    }, 5000);
    return () => clearInterval(id);
  }, [orderNo, token, router]);
  return null;
}

/** Once an order is paid, the saved checkout draft is no longer needed. */
export function ClearDraft() {
  const reset = useDraft((s) => s.reset);
  useEffect(() => reset(), [reset]);
  return null;
}

export function RetryPayment({ orderNo, token }: { orderNo: string; token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-4">
      <button
        type="button"
        disabled={busy}
        className={cx(btn.base, btn.primary)}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch(`/api/orders/${encodeURIComponent(orderNo)}/pay?t=${encodeURIComponent(token)}`, {
            method: "POST",
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json.checkoutUrl) {
            window.location.assign(json.checkoutUrl);
            return;
          }
          setError(json?.error?.message ?? "Couldn't open the payment page. Please try again.");
          setBusy(false);
        }}
      >
        {busy ? "Opening payment…" : "Pay now"}
      </button>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
