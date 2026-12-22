"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  addOrderNote,
  markLabelsPrinted,
  markOrdersReady,
  resendReadySms,
  setBagCount,
  setOrderStatus,
} from "@/app/admin/order-actions";
import { btn, cx, input } from "@/components/ui/styles";

type To = "paid" | "in_production" | "ready" | "completed" | "cancelled";

const LABEL: Record<To, string> = {
  paid: "Confirm anyway",
  in_production: "Move to preparing",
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

/**
 * Wraps the "preparing" list: tick orders (checkboxes named orderId with form="ready-form"),
 * then mark them ready together. Asks once more before anything is sent.
 */
export function BulkReady({ smsOn, warning, children }: { smsOn: boolean; warning?: string; children: React.ReactNode }) {
  const [state, action, pending] = useActionState(markOrdersReady, null);
  const list = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [asking, setAsking] = useState(false);

  const boxes = () => [...(list.current?.querySelectorAll<HTMLInputElement>("input[name=orderId]") ?? [])];
  const recount = () => {
    const all = boxes();
    setTotal(all.length);
    setCount(all.filter((b) => b.checked).length);
    setAsking(false);
  };
  // Rows leave the list once they are ready, so count again whenever it changes.
  useEffect(recount, [children, state]);

  const orders = `${count} ${count === 1 ? "order" : "orders"}`;
  return (
    <div onChange={recount}>
      <form
        id="ready-form"
        action={action}
        className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]"
      >
        <label className="flex min-h-11 items-center gap-2 font-bold">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={total > 0 && count === total}
            onChange={(e) => {
              boxes().forEach((b) => (b.checked = e.target.checked));
            }}
          />
          Tick all
        </label>
        {asking ? (
          <>
            <span className="text-sm">
              {warning && <strong className="text-danger">{warning} </strong>}
              Mark {orders} ready{smsOn ? ` and message ${count === 1 ? "the customer" : "each customer"}` : ""}?
            </span>
            <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
              {pending ? "Working…" : smsOn ? "Yes, mark ready and message" : "Yes, mark ready"}
            </button>
            <button type="button" disabled={pending} onClick={() => setAsking(false)} className={cx(btn.base, btn.ghost)}>
              Not yet
            </button>
          </>
        ) : (
          <button type="button" disabled={count === 0} onClick={() => setAsking(true)} className={cx(btn.base, btn.primary)}>
            {count === 0 ? "Tick the bags that are ready" : `Mark ${orders} ready`}
          </button>
        )}
        <Result state={state} />
      </form>
      <div ref={list}>{children}</div>
    </div>
  );
}

function Result({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null;
  return (
    <span role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>
      {state.message}
    </span>
  );
}

/** Message one or more customers whose order is ready. */
export function SendSms({ orderIds, label, variant = "secondary" }: { orderIds: string[]; label: string; variant?: "primary" | "secondary" }) {
  const [state, action, pending] = useActionState(resendReadySms, null);
  return (
    <form action={action} className="inline-flex flex-col items-start gap-1">
      {orderIds.map((id) => (
        <input key={id} type="hidden" name="orderId" value={id} />
      ))}
      <button type="submit" disabled={pending} className={cx(btn.base, btn[variant], "min-h-11 px-4 text-sm")}>
        {pending ? "Sending…" : label}
      </button>
      <Result state={state} />
    </form>
  );
}

/** Minus and plus buttons for how many bags an order fills. */
export function BagCount({ orderId, bags }: { orderId: string; bags: number }) {
  const [state, action, pending] = useActionState(setBagCount, null);
  const step = "size-11 rounded-full border border-ink/15 bg-surface text-lg font-bold disabled:opacity-40";
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <button type="submit" name="bags" value={bags - 1} disabled={pending || bags <= 1} aria-label="One bag fewer" className={step}>
        −
      </button>
      <span className="min-w-14 text-center text-sm font-bold" aria-live="polite">
        {bags} {bags === 1 ? "bag" : "bags"}
      </span>
      <button type="submit" name="bags" value={bags + 1} disabled={pending || bags >= 20} aria-label="One more bag" className={step}>
        +
      </button>
      {state && !state.ok && <Result state={state} />}
    </form>
  );
}

/** Print the labels on the page, then confirm they came out. */
export function PrintLabels({ orderIds, labelCount }: { orderIds: string[]; labelCount: number }) {
  const [state, action, pending] = useActionState(markLabelsPrinted, null);
  const [printed, setPrinted] = useState(false);
  useEffect(() => {
    const done = () => setPrinted(true);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={labelCount === 0}
        onClick={() => window.print()}
        className={cx(btn.base, printed ? btn.secondary : btn.primary)}
      >
        {printed ? "Print again" : `Print ${labelCount} ${labelCount === 1 ? "label" : "labels"}`}
      </button>
      {orderIds.length > 0 && (
        <form action={action} className="flex flex-wrap items-center gap-3">
          {orderIds.map((id) => (
            <input key={id} type="hidden" name="orderId" value={id} />
          ))}
          <button type="submit" disabled={pending} className={cx(btn.base, printed ? btn.primary : btn.secondary)}>
            {pending ? "Saving…" : "Labels are on the bags"}
          </button>
        </form>
      )}
      <Result state={state} />
    </div>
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
