import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { shortLabel } from "@/lib/pricing";
import { notFound } from "next/navigation";
import { db } from "@/lib/supabase/server";
import { listOrders, productionTotals } from "@/lib/admin-data";
import { formatBakeDate, formatClock, formatDateTime } from "@/lib/time";
import { PrintButton } from "@/components/admin/print-button";
import { card, cx } from "@/components/ui/styles";

/** Baking list and box labels for one bake day, from paid orders only. */
export default async function ProductionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; tests?: string }>;
}) {
  const isOwner = (await requireStaff()).role === "owner";
  const { id } = await params;
  const { view, tests } = await searchParams;
  const { data: day } = await db().from("bake_day").select("id, date, cutoff_at, pickup_start, pickup_end, status").eq("id", id).maybeSingle();
  if (!day) notFound();

  const paid = await listOrders({ bakeDayId: id, status: "paid_all", limit: 2000 });
  // Test orders must never be baked, so they are left out unless someone asks to see them.
  const testCount = paid.filter((o) => o.isTest).length;
  const withTests = tests === "1" && testCount > 0;
  const orders = paid
    .filter((o) => o.status !== "refunded" && (withTests || !o.isTest))
    .sort((a, b) => a.orderNo.localeCompare(b.orderNo));
  const totals = productionTotals(orders);
  const items = totals.reduce((s, t) => s + t.qty, 0);
  const cutoffPassed = new Date(day.cutoff_at) <= new Date();
  const labels = view === "labels";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={isOwner ? "/admin/bake-days" : "/admin"} className="text-sm font-bold text-primary underline">
          ← {isOwner ? "Bake days" : "Dashboard"}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/bake-days/${id}/production`}
            aria-current={!labels ? "page" : undefined}
            className={cx("rounded-full px-3 py-1.5 text-sm font-bold", !labels ? "bg-ink text-white" : "border border-line")}
          >
            Baking list
          </Link>
          <Link
            href={`/admin/bake-days/${id}/production?view=labels`}
            aria-current={labels ? "page" : undefined}
            className={cx("rounded-full px-3 py-1.5 text-sm font-bold", labels ? "bg-ink text-white" : "border border-line")}
          >
            Box labels
          </Link>
          <Link href={`/admin/bake-days/${id}/labels`} className="rounded-full border border-line px-3 py-1.5 text-sm font-bold">
            Bag labels
          </Link>
          <PrintButton />
        </div>
      </div>

      <h1 className="mt-4 text-3xl">
        {labels ? "Box labels" : "Baking list"} · {formatBakeDate(day.date, { year: true })}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {orders.length} paid orders · {items} items to pack.{" "}
        {cutoffPassed ? "Orders are closed, so this list is final." : `Orders close ${formatDateTime(day.cutoff_at)}; this list can still grow.`}
      </p>
      {testCount > 0 && (
        <p className={cx("mt-3 rounded-[var(--radius-input)] px-4 py-3 text-sm", withTests ? "bg-danger-soft text-danger" : "bg-accent-soft print:hidden")}>
          {withTests ? "Includes test orders. Do not bake from this list. " : `${testCount} test ${testCount === 1 ? "order is" : "orders are"} left out. `}
          <Link
            href={`/admin/bake-days/${id}/production?view=${labels ? "labels" : "list"}${withTests ? "" : "&tests=1"}`}
            className="font-bold underline print:hidden"
          >
            {withTests ? "Leave them out" : "Show with test orders"}
          </Link>
        </p>
      )}

      {!labels ? (
        <div className={cx(card, "mt-6 overflow-x-auto p-0 print:shadow-none")}>
          <table className="w-full text-sm">
            <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Option</th>
                <th className="px-4 py-3">Cut</th>
                <th className="px-4 py-3 text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {totals.map((t, i) => (
                <tr key={i}>
                  <td className="px-4 py-2 font-bold">{t.productName}</td>
                  <td className="px-4 py-2">{t.variantLabel || "–"}</td>
                  <td className="px-4 py-2">{t.optionLabel ?? "–"}</td>
                  <td className="px-4 py-2">{t.cut ?? "–"}</td>
                  <td className="px-4 py-2 text-right text-lg font-bold">{t.qty}</td>
                </tr>
              ))}
              {totals.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    No paid orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
          {orders.flatMap((o) =>
            o.items.flatMap((i) =>
              Array.from({ length: i.qty }, (_, n) => (
                <li
                  key={`${o.id}-${i.productName}-${i.size}-${i.cut}-${i.optionLabel}-${n}`}
                  className="break-inside-avoid rounded-[var(--radius-input)] border-2 border-dashed border-ink/40 bg-surface p-3 text-sm"
                >
                  <p className="font-display text-xl">{o.orderNo}</p>
                  {o.isTest && <p className="font-bold uppercase">Test, do not bake</p>}
                  <p className="font-bold">{o.collectorName ?? o.customerName}</p>
                  <p className="mt-1">
                    {i.productName}
                    {i.variantLabel && ` · ${shortLabel(i.variantLabel)}`}
                    {i.optionLabel && ` · ${i.optionLabel}`}
                    {i.cut && ` · ${i.cut}`}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {formatBakeDate(day.date)}, {formatClock(day.pickup_start)}–{formatClock(day.pickup_end)}
                  </p>
                </li>
              )),
            ),
          )}
          {orders.length === 0 && <li className="text-muted">No paid orders yet.</li>}
        </ul>
      )}
    </div>
  );
}
