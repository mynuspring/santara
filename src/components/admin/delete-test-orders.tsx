"use client";

import { useActionState, useState } from "react";
import { deleteTestOrders } from "@/app/admin/test-orders/actions";
import { btn, cx } from "@/components/ui/styles";

/** Deletes one test order, or all of them when no orderId is given. Asks once first. */
export function DeleteTestOrders({ orderId, count }: { orderId?: string; count?: number }) {
  const [state, action, pending] = useActionState(deleteTestOrders, null);
  const [asking, setAsking] = useState(false);
  const what = orderId ? "this test order" : `all ${count} test orders`;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      {orderId && <input type="hidden" name="orderId" value={orderId} />}
      {asking ? (
        <>
          <span className="text-sm">Delete {what} for good?</span>
          <button type="submit" disabled={pending} className={cx(btn.base, btn.primary, "px-4 text-sm")}>
            {pending ? "Deleting…" : "Yes, delete"}
          </button>
          <button type="button" disabled={pending} onClick={() => setAsking(false)} className={cx(btn.base, btn.ghost, "px-4 text-sm")}>
            Keep
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={cx(btn.base, btn.secondary, "px-4 text-sm text-danger")}>
          Delete {what}
        </button>
      )}
      {state && !state.ok && (
        <span role="alert" className="text-sm text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
