import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { getCustomer } from "@/lib/customer-data";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatDate } from "@/lib/time";
import { waLink } from "@/lib/phone";
import { StatusBadge } from "@/components/admin/status-badge";
import { card, cx } from "@/components/ui/styles";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff(["owner"]);
  const c = await getCustomer((await params).id);
  if (!c) notFound();
  const s = c.summary;
  const stats: [string, string][] = [
    ["Paid orders", String(s.orderCount)],
    ["Total spent, before SST", formatRM(s.spentCents)],
    ["Average order", s.orderCount ? formatRM(s.averageCents) : "–"],
    ["Last purchase", s.lastBoughtAt ? formatDate(s.lastBoughtAt) : "–"],
  ];

  return (
    <div>
      <Link href="/admin/customers" className="text-sm font-bold text-primary underline">
        ← Customers
      </Link>
      <h1 className="mt-2 text-3xl">{c.name}</h1>

      <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className={cx(card, "p-4")}>
            <dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt>
            <dd className="mt-1 text-xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        <section className={cx(card, "min-w-0 lg:col-span-2")}>
          <h2 className="p-5 pb-3 text-lg">Purchase history</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-3 py-3">Pick-up day</th>
                  <th className="px-3 py-3">Cakes</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {c.orders.map((o) => (
                  <tr key={o.orderNo} className="align-top hover:bg-bg/60">
                    <td className="whitespace-nowrap px-5 py-3">
                      <Link href={`/admin/orders/${encodeURIComponent(o.orderNo)}`} className="font-bold text-primary underline">
                        {o.orderNo}
                      </Link>
                      <span className="block text-xs text-muted">{formatDate(o.createdAt)}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">{formatBakeDate(o.bakeDate)}</td>
                    <td className="px-3 py-3">
                      {o.items.map((i, k) => (
                        <span key={k} className="block">
                          {i.qty} × {i.productName}
                          <span className="block text-xs text-muted">{i.details}</span>
                        </span>
                      ))}
                    </td>
                    <td className={cx("whitespace-nowrap px-3 py-3 text-right", o.paid ? "font-bold" : "text-muted")}>
                      {formatRM(o.totalCents)}
                      {o.refundedCents > 0 && (
                        <span className="block text-xs font-normal text-muted">after {formatRM(o.refundedCents)} refund</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
                {c.orders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-muted">
                      No orders.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {c.orders.some((o) => !o.paid) && (
            <p className="border-t border-line px-5 py-3 text-xs text-muted">
              Unpaid, cancelled and fully refunded orders are listed but not counted in the totals.
            </p>
          )}
        </section>

        <div className="space-y-6">
          <section className={cx(card, "p-5 text-sm")}>
            <h2 className="text-lg">Contact</h2>
            <p className="mt-2">
              <a href={waLink(c.phone)} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                {c.phone}
              </a>
            </p>
            {c.email && <p className="break-all">{c.email}</p>}
            <p className="mt-3 border-t border-line pt-3 text-muted">
              {c.marketingOptIn ? "Agreed to receive news and offers." : "No consent on record for news and offers."}
            </p>
          </section>

          {s.cakes.length > 0 && (
            <section className={cx(card, "p-5 text-sm")}>
              <h2 className="text-lg">Cakes bought</h2>
              <ul className="mt-2 space-y-1">
                {s.cakes.map((i) => (
                  <li key={i.productName} className="flex justify-between gap-3">
                    <span>{i.productName}</span>
                    <span className="whitespace-nowrap font-bold">
                      {i.qty} {i.qty === 1 ? "box" : "boxes"}
                    </span>
                  </li>
                ))}
              </ul>
              {s.firstBoughtAt && (
                <p className="mt-3 border-t border-line pt-3 text-muted">Customer since {formatDate(s.firstBoughtAt)}</p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
