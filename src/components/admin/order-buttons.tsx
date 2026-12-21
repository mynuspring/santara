"use client";

import { useActionState } from "react";
import { addOrderNote, markDayReady, setOrderStatus } from "@/app/admin/order-actions";
import { btn, cx, input } from "@/components/ui/styles";

type To = "paid" | "in_production" | "ready" | "completed" | "cancelled";

const LABEL: Record<To, string> = {
  paid: "Confirm anyway",
  in_production: "Mark baking",
  ready: "Mark ready",
  completed: "Mark collected",
  cancelled: "Cancel order",
};

/** One status-change button for an order. */
export function StatusButton({
  orderId,
  to,
  variant = "secondary",
  compact = false,
  label,
}: {
  orderId: string;
  to: To;
  variant?: "primary" | "secondary";
  compact?: boolean;
  label?: string;
}) {
  const [state, action, pending] = useActionState(setOrderStatus, null);
  return (
    <form action={action} className="inline-flex flex-col items-start">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="to" value={to} />
      <button
        type="submit"
        disabled={pending}
        className={cx(btn.base, variant === "primary" ? btn.primary : btn.secondary, compact && "min-h-9 px-4 text-sm", to === "cancelled" && "text-danger")}
      >
        {pending ? "Saving…" : (label ?? LABEL[to])}
      </button>
      {state && !state.ok && <span role="alert" className="mt-1 text-xs text-danger">{state.message}</span>}
      {state?.ok && <span role="status" className="sr-only">{state.message}</span>}
    </form>
  );
}

export function CancelOrder({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(setOrderStatus, null);
  return (
    <details className="rounded-[var(--radius-input)] border border-line p-3">
      <summary className="cursor-pointer text-sm font-bold text-danger">Cancel this order (owner)</summary>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="to" value="cancelled" />
        <label className="block text-xs font-bold">
          Reason
          <input name="note" required maxLength={300} className={cx(input, "mt-1")} />
        </label>
        <p className="text-xs text-muted">This frees the capacity. Refunds are made in the HitPay dashboard for now.</p>
        <button type="submit" disabled={pending} className={cx(btn.base, btn.secondary, "min-h-9 text-danger")}>
          {pending ? "Cancelling…" : "Cancel order"}
        </button>
        {state && <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</p>}
      </form>
    </details>
  );
}

export function MarkDayReady({ bakeDayId, count }: { bakeDayId: string; count: number }) {
  const [state, action, pending] = useActionState(markDayReady, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="bakeDayId" value={bakeDayId} />
      <button type="submit" disabled={pending || count === 0} className={cx(btn.base, btn.primary)}>
        {pending ? "Sending…" : `Mark all ${count} ready and message`}
      </button>
      {state && <span role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</span>}
    </form>
  );
}

export function NoteForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(addOrderNote, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <label htmlFor="note" className="block text-xs font-bold">
        Internal note
      </label>
      <textarea id="note" name="note" maxLength={1000} className={cx(input, "min-h-20 py-2")} />
      <button type="submit" disabled={pending} className={cx(btn.base, btn.secondary, "min-h-9 px-4 text-sm")}>
        {pending ? "Saving…" : "Add note"}
      </button>
      {state && <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</p>}
    </form>
  );
}
