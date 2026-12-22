import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { listAdminBakeDays, listOrders } from "@/lib/admin-data";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatDateTime, formatHours } from "@/lib/time";
import { canCollect } from "@/lib/pickup";
import { BulkCollect, OrderTick } from "@/components/admin/order-buttons";
import { StatusBadge, TestBadge, statusLabel } from "@/components/admin/status-badge";
import { shortLabel } from "@/lib/pricing";
import { btn, cx, input } from "@/components/ui/styles";

const STATUSES = ["paid_all", "pending_payment", "paid", "paid_overbooked", "in_production", "completed", "expired", "cancelled"];

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; status?: string; q?: string; paid_from?: string; paid_to?: string }>;
}) {
  const isOwner = (await requireStaff()).role === "owner";
  const sp = await searchParams;
  const status = sp.status ?? "paid_all";
  const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
  // Links from Analytics open the orders paid on certain days.
  const paidBetween = isDate(sp.paid_from) && isDate(sp.paid_to) ? { from: sp.paid_from!, to: sp.paid_to! } : undefined;
  const [days, orders] = await Promise.all([
    listAdminBakeDays(),
    listOrders({ bakeDayId: sp.day || undefined, status: status === "all" ? undefined : status, q: sp.q, paidBetween }),
  ]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Orders</h1>
        {isOwner && (
          <Link href="/admin/test-orders" className="text-sm font-bold text-primary underline">
            Test orders
          </Link>
        )}
      </div>
      <form className="mt-4 flex flex-wrap items-end gap-3" role="search">
        <label className="text-xs font-bold">
          Bake day
          <select name="day" defaultValue={sp.day ?? ""} className={cx(input, "mt-1 w-48")}>
            <option value="">All days</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>
                {formatBakeDate(d.date, { year: true })}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Status
          <select name="status" defaultValue={status} className={cx(input, "mt-1 w-48")}>
            <option value="all">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "paid_all" ? "All paid" : statusLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Search
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Order no., phone or name" className={cx(input, "mt-1 w-64")} />
        </label>
        <button type="submit" className={cx(btn.base, btn.primary)}>
          Filter
        </button>
        {paidBetween && (
          <>
            <input type="hidden" name="paid_from" value={paidBetween.from} />
            <input type="hidden" name="paid_to" value={paidBetween.to} />
          </>
        )}
      </form>
      {paidBetween && (
        <p className="mt-4 text-sm">
          Paid on <strong>{formatBakeDate(paidBetween.from, { year: true })}</strong>
          {paidBetween.to !== paidBetween.from && (
            <>
              {" "}
              to <strong>{formatBakeDate(paidBetween.to, { year: true })}</strong>
            </>
          )}
          .{" "}
          <Link href="/admin/orders" className="font-bold text-primary underline">
            Show all orders
          </Link>
        </p>
      )}

      <p className="mt-4 text-sm text-muted">
        {orders.length} {orders.length === 1 ? "order" : "orders"}
        {orders.length === 200 && " (showing the latest 200)"}
      </p>
      <div className="mt-2">
        <BulkCollect>
      <div className="mt-2 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="w-12 py-3 pl-4">
                <span className="sr-only">Tick</span>
              </th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Pick-up</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {orders.map((o) => (
              <tr key={o.id} className="align-top hover:bg-bg/60">
                <td className="py-3 pl-4">{canCollect(o.status) && <OrderTick orderId={o.id} orderNo={o.orderNo} />}</td>
                <td className="px-4 py-3">
                  <Link href={`/admin/orders/${encodeURIComponent(o.orderNo)}`} className="font-bold text-primary underline">
                    {o.orderNo}
                  </Link>
                  <span className="block text-xs text-muted">{formatDateTime(o.createdAt)}</span>
                </td>
                <td className="px-4 py-3">
                  {formatBakeDate(o.bakeDate)}
                  {o.pickupFrom && o.pickupTo && <span className="block text-xs text-muted">{formatHours(o.pickupFrom, o.pickupTo)}</span>}
                </td>
                <td className="px-4 py-3">
                  {o.customerName}
                  <span className="block text-xs text-muted">{o.customerPhone}</span>
                  {o.collectorName && <span className="block text-xs">Collector: {o.collectorName}</span>}
                </td>
                <td className="px-4 py-3">
                  {o.items.map((i, k) => (
                    <span key={k} className="block">
                      {i.qty} × {i.productName}{i.variantLabel && ` (${shortLabel(i.variantLabel)})`}
                    </span>
                  ))}
                </td>
                <td className="px-4 py-3 text-right font-bold">
                  {formatRM(o.totalCents)}
                  {o.refundedCents > 0 && (
                    <span className="block text-xs font-normal text-muted">{formatRM(o.refundedCents)} refunded</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={o.status} />
                  {o.isTest && (
                    <span className="mt-1 block">
                      <TestBadge />
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  No orders match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </BulkCollect>
      </div>
    </div>
  );
}
