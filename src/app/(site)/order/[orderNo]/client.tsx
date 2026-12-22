"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDraft } from "@/components/order/store";
import { btn, cx } from "@/components/ui/styles";

/**
 * Keeps the page up to date. While waiting for payment it checks every 5 seconds for about
 * 5 minutes; after that, once a minute while the page is on screen, until the order is collected.
 */
export function StatusPoller({ orderNo, token, status }: { orderNo: string; token: string; status: string }) {
  const router = useRouter();
  useEffect(() => {
    const paying = status === "pending_payment";
    let tries = 0;
    const check = async () => {
      if (document.hidden) return;
      tries++;
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderNo)}/status?t=${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (json.status && json.status !== status) {
          clearInterval(id);
          router.refresh();
        }
      } catch {
        /* keep trying */
      }
      if (paying && tries >= 60) clearInterval(id);
    };
    const id = setInterval(check, paying ? 5000 : 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [orderNo, token, status, router]);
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
