import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminOrder } from "@/lib/admin-data";
import { requireStaff } from "@/lib/staff";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatDateTime, formatHours } from "@/lib/time";
import { waLink } from "@/lib/phone";
import { StatusBadge, TestBadge, statusLabel } from "@/components/admin/status-badge";
import { BagCount, CancelOrder, NoteForm, RefundForm, StatusButton } from "@/components/admin/order-buttons";
import { DeleteTestOrders } from "@/components/admin/delete-test-orders";
import { OrderTotals } from "@/components/order-totals";
import { card, cx } from "@/components/ui/styles";

const NEXT: Record<string, ("paid" | "in_production" | "completed")[]> = {
  paid: ["completed", "in_production"],
  paid_overbooked: ["paid", "completed"],
  in_production: ["completed"],
  completed: ["in_production"],
};

export default async function AdminOrderPage({ params }: { params: Promise<{ orderNo: string }> }) {
  const isOwner = (await requireStaff()).role === "owner";
  const { orderNo } = await params;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const o = (await getAdminOrder(decodeURIComponent(orderNo))) as any;
  if (!o) notFound();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const events = [...(o.order_event ?? [])].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  const cancellable = ["pending_payment", "expired", "paid", "paid_overbooked", "in_production"].includes(o.status);

  return (
    <div>
      <Link href="/admin/orders" className="text-sm font-bold text-primary underline">
        ← Orders
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">{o.order_no}</h1>
        <StatusBadge status={o.status} />
        {o.is_test && <TestBadge />}
      </div>
      {o.is_test && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-input)] bg-accent-soft px-4 py-3 text-sm">
          <span>This is a test order. No money was taken, and it is not counted in sales, capacity or customers.</span>
          {isOwner && <DeleteTestOrders orderId={o.id} />}
        </div>
      )}
      {o.status === "paid_overbooked" && (
        <p className="mt-3 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
          Paid after the hold expired, when the bake day was already full. Either confirm it anyway (bake one extra) or cancel
          it, refund it in HitPay and record the refund below.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className={cx(card, "p-5")}>
            <h2 className="text-lg">Items</h2>
            <table className="mt-3 w-full text-sm">
              <tbody className="divide-y divide-line">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {o.order_item.map((i: any, k: number) => (
                  <tr key={k}>
                    <td className="py-2">
                      {i.qty} × {i.product_name_snapshot}
                      <span className="block text-xs text-muted">
                        {[i.variant_label_snapshot, i.option_label, i.cut, o.sst_cents > 0 && !i.sst_applies && "No SST"].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td className="py-2 text-right">{formatRM(i.line_total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <OrderTotals subtotalCents={o.subtotal_cents} discountCents={o.discount_cents} sstPercent={Number(o.sst_percent)} sstCents={o.sst_cents} totalCents={o.total_cents} />
          </section>

          <section className={cx(card, "p-5")}>
            <h2 className="text-lg">Actions</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(NEXT[o.status] ?? [])
                .filter((to) => to !== "paid" || isOwner)
                .map((to, i) => (
                  <StatusButton
                    key={to}
                    orderId={o.id}
                    to={to}
                    variant={i === 0 ? "primary" : "secondary"}
                    label={o.status === "completed" ? "Undo collected" : undefined}
                  />
                ))}
              {!NEXT[o.status] && <p className="text-sm text-muted">No actions for a {statusLabel(o.status).toLowerCase()} order.</p>}
            </div>
            {isOwner && cancellable && (
              <div className="mt-4">
                <CancelOrder orderId={o.id} />
              </div>
            )}
          </section>

          <section className={cx(card, "p-5")}>
            <h2 className="text-lg">History</h2>
            <ol className="mt-3 space-y-2 text-sm">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {events.map((e: any) => (
                <li key={e.id} className="flex gap-3">
                  <span className="w-40 shrink-0 text-xs text-muted">{formatDateTime(e.created_at)}</span>
                  <span>
                    {e.type === "note"
                      ? `Note: ${e.data?.note}`
                      : e.type === "refund_recorded"
                        ? `Total refunded: ${formatRM(e.data.to_cents)}`
                      : e.to_status
                        ? `${e.from_status ? `${statusLabel(e.from_status)} → ` : ""}${statusLabel(e.to_status)}`
                        : e.type.replace(/_/g, " ")}
                    {e.type !== "note" && e.data?.note && <span className="block text-xs text-muted">{e.data.note}</span>}
                    <span className="block text-xs text-muted">{e.actor.startsWith("staff:") ? "Staff" : e.actor}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-4">
              <NoteForm orderId={o.id} />
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className={cx(card, "p-5 text-sm")}>
            <h2 className="text-lg">Pick-up</h2>
            <p className="mt-2 font-bold">{formatBakeDate(o.bake_day.date, { year: true })}</p>
            {o.pickup_from ? (
              <p className="font-bold">{formatHours(o.pickup_from, o.pickup_to)}</p>
            ) : (
              <p>{formatHours(o.bake_day.pickup_start, o.bake_day.pickup_end)} (no time chosen)</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
              {["paid", "in_production"].includes(o.status) ? (
                <BagCount orderId={o.id} bags={o.bag_count} />
              ) : (
                <span className="font-bold">
                  {o.bag_count} {o.bag_count === 1 ? "bag" : "bags"}
                </span>
              )}
              {["paid", "in_production"].includes(o.status) && (
                <Link
                  href={`/admin/bake-days/${o.bake_day.id}/labels?order=${encodeURIComponent(o.order_no)}`}
                  className="font-bold text-primary underline"
                >
                  {o.labels_printed_at ? "Print label again" : "Print label"}
                </Link>
              )}
            </div>
            {o.collected_at && <p className="mt-2">Collected {formatDateTime(o.collected_at)}</p>}
          </section>

          <section className={cx(card, "p-5 text-sm")}>
            <h2 className="text-lg">Customer</h2>
            <p className="mt-2 font-bold">{o.customer.name}</p>
            <a href={waLink(o.customer.phone_e164)} target="_blank" rel="noopener noreferrer" className="text-primary underline">
              {o.customer.phone_e164}
            </a>
            {o.customer.email && <p>{o.customer.email}</p>}
            {isOwner && (
              <Link href={`/admin/customers/${o.customer.id}`} className="mt-2 block font-bold text-primary underline">
                Purchase history
              </Link>
            )}
            {o.collector_name && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Collector</p>
                <p className="font-bold">{o.collector_name}</p>
                {o.collector_phone && (
                  <a href={waLink(o.collector_phone)} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    {o.collector_phone}
                  </a>
                )}
              </div>
            )}
            {o.remarks && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Remarks</p>
                <p>{o.remarks}</p>
              </div>
            )}
          </section>

          <section className={cx(card, "p-5 text-sm")}>
            <h2 className="text-lg">Payments</h2>
            {o.payment.length === 0 && <p className="mt-2 text-muted">{o.is_test ? "Test order: payment skipped." : "No payment attempts."}</p>}
            <ul className="mt-2 space-y-2">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {o.payment.map((p: any) => (
                <li key={p.provider_ref}>
                  <span className="font-bold">{formatRM(p.amount_cents)}</span> · {p.status}
                  {p.method && ` · ${p.method}`}
                  <span className="block break-all text-xs text-muted">HitPay {p.provider_ref}</span>
                </li>
              ))}
            </ul>
            {o.refunded_cents > 0 && <p className="mt-2 font-bold">Refunded {formatRM(o.refunded_cents)}</p>}
            {isOwner && o.paid_at && !o.is_test && (
              <div className="mt-4 border-t border-line pt-4">
                <RefundForm orderId={o.id} totalCents={o.total_cents} refundedCents={o.refunded_cents} />
              </div>
            )}
          </section>

          <section className={cx(card, "p-5 text-sm")}>
            <h2 className="text-lg">Messages</h2>
            {o.notification.length === 0 && <p className="mt-2 text-muted">None yet.</p>}
            <ul className="mt-2 space-y-2">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {o.notification.map((n: any) => (
                <li key={n.template}>
                  <span className="font-bold">{n.template.replace(/_/g, " ")}</span> · {n.status}
                  <span className="block text-xs text-muted">
                    to {n.recipient}
                    {n.sent_at && `, ${formatDateTime(n.sent_at)}`}
                    {n.error && `, ${n.error}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
