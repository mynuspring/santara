"use client";

import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  addOrderNote,
  markLabelsPrinted,
  markOrdersCollected,
  recordRefund,
  setBagCount,
  setOrderStatus,
} from "@/app/admin/order-actions";
import { btn, cx, input } from "@/components/ui/styles";

type To = "paid" | "in_production" | "completed" | "cancelled";

const LABEL: Record<To, string> = {
  paid: "Confirm anyway",
  in_production: "Move to preparing",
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
        <p className="text-xs text-muted">This frees the capacity. If the order was paid, refund it in HitPay, then record the refund here.</p>
        <button type="submit" disabled={pending} className={cx(btn.base, btn.secondary, "min-h-9 text-danger")}>
          {pending ? "Cancelling…" : "Cancel order"}
        </button>
        {state && <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</p>}
      </form>
    </details>
  );
}

/** Note the total refunded on a paid order. The money itself is returned in HitPay. */
export function RefundForm({ orderId, totalCents, refundedCents }: { orderId: string; totalCents: number; refundedCents: number }) {
  const [state, action, pending] = useActionState(recordRefund, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <label className="block text-xs font-bold">
        Total refunded so far (RM)
        <input
          key={refundedCents}
          name="amount"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          max={(totalCents / 100).toFixed(2)}
          required
          defaultValue={refundedCents ? (refundedCents / 100).toFixed(2) : ""}
          className={cx(input, "mt-1 w-36")}
        />
      </label>
      <p className="text-xs text-muted">This only notes the amount for your sales figures. Make the refund itself in HitPay.</p>
      <button type="submit" disabled={pending} className={cx(btn.base, btn.secondary, "min-h-9 px-4 text-sm")}>
        {pending ? "Saving…" : "Record refund"}
      </button>
      {state && <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</p>}
    </form>
  );
}

/** Chosen orders travel to the labels page in its address, which has a length limit. */
const MAX_PRINT = 300;

/**
 * Wraps a list of orders: tick some (OrderTick), then print their bag labels or mark them
 * collected together. Collecting asks once more first; printing opens the labels page at `labelsHref`.
 */
export function BulkOrders({
  collect = true,
  labelsHref,
  warning,
  children,
}: {
  collect?: boolean;
  labelsHref?: string;
  warning?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(markOrdersCollected, null);
  const list = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [asking, setAsking] = useState(false);

  const boxes = () => [...(list.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox][name=orderId]") ?? [])];
  const recount = useCallback(() => {
    const all = boxes();
    setTotal(all.length);
    setCount(all.filter((b) => b.checked).length);
    setAsking(false);
  }, []);
  // Rows come and go as orders are collected or filtered, so count again whenever the list changes.
  useEffect(() => {
    recount();
    const observer = new MutationObserver(recount);
    observer.observe(list.current!, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [recount]);

  const printTicked = () => {
    const chosen = boxes().flatMap((b) => (b.checked && b.dataset.orderNo ? [b.dataset.orderNo] : []));
    router.push(`${labelsHref}?order=${chosen.map(encodeURIComponent).join(",")}`);
  };

  const orders = `${count} ${count === 1 ? "order" : "orders"}`;
  return (
    <div onChange={recount}>
      {/* Always present, so the result stays on screen after the last row is gone. */}
      <form
        id="bulk-form"
        action={action}
        // Enter on a tick box also submits: only the confirm button may.
        onSubmit={(e) => {
          if (!asking) e.preventDefault();
        }}
        className={cx(
          "sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)]",
          total === 0 && !state && "hidden",
        )}
      >
        {total > 0 && (
          <label className="flex min-h-11 items-center gap-2 font-bold">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={count === total}
              onChange={(e) => {
                boxes().forEach((b) => (b.checked = e.target.checked));
              }}
            />
            Tick all {total}
          </label>
        )}
        {total > 0 && !collect && count === 0 && <span className="text-sm text-muted">Tick orders to print only their labels.</span>}
        {total > 0 &&
          collect &&
          (asking ? (
            <>
              <span className="text-sm">
                {warning && <strong className="text-danger">{warning} </strong>}
                Mark {orders} collected?
              </span>
              <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
                {pending ? "Saving…" : "Yes, mark collected"}
              </button>
              <button type="button" disabled={pending} onClick={() => setAsking(false)} className={cx(btn.base, btn.ghost)}>
                Not yet
              </button>
            </>
          ) : (
            <button type="button" disabled={count === 0} onClick={() => setAsking(true)} className={cx(btn.base, btn.primary)}>
              {count === 0 ? "Tick the orders collected" : `Mark ${orders} collected`}
            </button>
          ))}
        {labelsHref && count > 0 && !asking && (
          <button
            type="button"
            disabled={count > MAX_PRINT}
            onClick={printTicked}
            className={cx(btn.base, collect ? btn.secondary : btn.primary)}
          >
            {count > MAX_PRINT ? `Print up to ${MAX_PRINT} orders at a time` : `Print labels for ${orders}`}
          </button>
        )}
        <Result state={state} />
      </form>
      <div ref={list}>{children}</div>
    </div>
  );
}

/** The tick box for one order inside BulkOrders. */
export function OrderTick({ orderId, orderNo }: { orderId: string; orderNo: string }) {
  return (
    <input
      type="checkbox"
      name="orderId"
      value={orderId}
      data-order-no={orderNo}
      form="bulk-form"
      aria-label={`Tick ${orderNo}`}
      className="size-7 shrink-0 accent-primary"
    />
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

/**
 * Print the labels on the page. Printing marks the orders as preparing by itself, also when
 * started from the browser's own print menu. Browsers don't say whether the print window was
 * cancelled, so the labels stay here to print again.
 */
export function PrintLabels({ orderIds, labelCount }: { orderIds: string[]; labelCount: number }) {
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const marked = useRef(false);

  const mark = useCallback(() => {
    if (marked.current || orderIds.length === 0) return;
    marked.current = true;
    start(async () => {
      const failed = { ok: false, message: "The labels were printed, but the orders were not updated." };
      const result = await markLabelsPrinted(orderIds).catch(() => failed);
      if (!result.ok) marked.current = false;
      setState(result);
    });
  }, [orderIds]);

  useEffect(() => {
    window.addEventListener("afterprint", mark);
    return () => window.removeEventListener("afterprint", mark);
  }, [mark]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={labelCount === 0}
        onClick={() => {
          window.print();
          setTimeout(mark, 1000); // some phones never report that printing finished
        }}
        className={cx(btn.base, state?.ok ? btn.secondary : btn.primary)}
      >
        {state?.ok ? "Print again" : `Print ${labelCount} ${labelCount === 1 ? "label" : "labels"}`}
      </button>
      {state && !state.ok && (
        <button type="button" disabled={pending} onClick={mark} className={cx(btn.base, btn.secondary)}>
          Mark as preparing
        </button>
      )}
      {pending ? <span className="text-sm text-muted">Updating orders…</span> : <Result state={state} />}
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
