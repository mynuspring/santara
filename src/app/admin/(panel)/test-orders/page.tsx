import Link from "next/link";
import { countTestOrders, listOrders } from "@/lib/admin-data";
import { requireStaff } from "@/lib/staff";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatDateTime, formatHours } from "@/lib/time";
import { StatusBadge } from "@/components/admin/status-badge";
import { DeleteTestOrders } from "@/components/admin/delete-test-orders";
import { btn, card, cx } from "@/components/ui/styles";

/** Orders the owner placed without paying, to try the whole flow. */
export default async function TestOrdersPage() {
  await requireStaff(["owner"]);
  const [orders, count] = await Promise.all([listOrders({ test: true }), countTestOrders()]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Test orders</h1>
        <Link href="/admin/test-orders/new" className={cx(btn.base, btn.primary)}>
          Place a test order
        </Link>
      </div>
      <p className="mt-2 max-w-[65ch] text-sm text-muted">
        Order as a customer would, without paying, then take it through Pick-up day to Collected. Test orders are marked TEST and
        are not counted in sales, capacity, customers or the baking list. If messages are switched on, they go to the phone
        number you type, so use your own.
      </p>

      {orders.length === 0 ? (
        <p className="py-12 text-center text-muted">No test orders.</p>
      ) : (
        <>
          <ul className="mt-6 space-y-3">
            {orders.map((o) => (
              <li key={o.id} className={cx(card, "flex flex-wrap items-center justify-between gap-3 p-4")}>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/orders/${encodeURIComponent(o.orderNo)}`} className="font-display text-xl underline">
                      {o.orderNo}
                    </Link>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="mt-1 text-sm">
                    {o.customerName}, pick-up {formatBakeDate(o.bakeDate)}
                    {o.pickupFrom && o.pickupTo && `, ${formatHours(o.pickupFrom, o.pickupTo)}`}, {formatRM(o.totalCents)}
                  </p>
                  <p className="text-xs text-muted">Placed {formatDateTime(o.createdAt)}</p>
                </div>
                <DeleteTestOrders orderId={o.id} />
              </li>
            ))}
          </ul>
          {count > 1 && (
            <div className="mt-6 border-t border-line pt-4">
              <DeleteTestOrders count={count} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
