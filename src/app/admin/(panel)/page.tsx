import Link from "next/link";
import { countTestOrders, listAdminBakeDays } from "@/lib/admin-data";
import { requireStaff } from "@/lib/staff";
import { db } from "@/lib/supabase/server";
import { formatRM } from "@/lib/money";
import { formatBakeDate, todayMY } from "@/lib/time";
import { unitsToFullCakes } from "@/lib/pricing";
import { StatusBadge } from "@/components/admin/status-badge";
import { card, cx } from "@/components/ui/styles";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const isOwner = (await requireStaff()).role === "owner";
  const { denied } = await searchParams;
  const today = todayMY();
  const days = (await listAdminBakeDays(today)).slice(0, 8);

  const [{ count: overbooked }, { count: failedMessages }, testOrders] = await Promise.all([
    db().from("orders").select("id", { count: "exact", head: true }).eq("status", "paid_overbooked"),
    db().from("notification").select("id", { count: "exact", head: true }).eq("status", "failed"),
    countTestOrders(),
  ]);

  return (
    <div>
      <h1 className="text-3xl">Dashboard</h1>
      {denied && (
        <p role="alert" className="mt-4 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
          Only the owner can open that page.
        </p>
      )}

      {(overbooked ?? 0) > 0 || (failedMessages ?? 0) > 0 ? (
        <ul className="mt-4 space-y-2">
          {(overbooked ?? 0) > 0 && (
            <li className="rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
              <Link href="/admin/orders?status=paid_overbooked" className="font-bold underline">
                {overbooked} paid {overbooked === 1 ? "order needs" : "orders need"} attention
              </Link>
              . The payment arrived after the bake day filled up.
            </li>
          )}
          {(failedMessages ?? 0) > 0 && (
            <li className="rounded-[var(--radius-input)] bg-accent-soft px-4 py-3 text-sm">
              {failedMessages} customer {failedMessages === 1 ? "message" : "messages"} could not be sent. Texts can be sent again from{" "}
              <Link href="/admin/collect" className="font-bold underline">Pick-up day</Link>.
            </li>
          )}
        </ul>
      ) : null}

      {testOrders > 0 && (
        <p className="mt-4 rounded-[var(--radius-input)] bg-accent-soft px-4 py-3 text-sm">
          {testOrders} test {testOrders === 1 ? "order is" : "orders are"} still here. The figures below leave{" "}
          {testOrders === 1 ? "it" : "them"} out.{" "}
          {isOwner && (
            <Link href="/admin/test-orders" className="font-bold underline">
              See test orders
            </Link>
          )}
        </p>
      )}

      <h2 className="mt-8 text-xl">Upcoming bake days</h2>
      {days.length === 0 ? (
        <p className="mt-2 text-muted">
          No upcoming bake days.{" "}
          {isOwner && <Link href="/admin/bake-days" className="font-bold text-primary underline">Add some</Link>}
        </p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {days.map((d) => {
            const pct = d.capacityUnits ? Math.min(100, Math.round((d.usedUnits / d.capacityUnits) * 100)) : 0;
            return (
              <li key={d.id} className={cx(card, "p-4")}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-xl">{formatBakeDate(d.date)}</p>
                  <StatusBadge status={d.status} />
                </div>
                <p className="mt-2 text-sm">
                  <strong>{unitsToFullCakes(d.usedUnits)}</strong> of {unitsToFullCakes(d.capacityUnits)} cakes sold
                </p>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-line"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${pct}% of capacity sold`}
                >
                  <div className="h-full bg-leaf" style={{ width: `${pct}%` }} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-1 text-xs text-muted">
                  <dt>Paid orders</dt>
                  <dd className="text-right font-bold text-ink">{d.paidOrders}</dd>
                  <dt>Awaiting payment</dt>
                  <dd className="text-right font-bold text-ink">{d.pendingOrders}</dd>
                  {isOwner && (
                    <>
                      <dt>Revenue</dt>
                      <dd className="text-right font-bold text-ink">{formatRM(d.revenueCents)}</dd>
                    </>
                  )}
                </dl>
                <div className="mt-3 flex flex-wrap gap-x-3 text-sm font-bold text-primary">
                  <Link href={`/admin/bake-days/${d.id}/production`} className="underline">
                    Baking list
                  </Link>
                  <Link href={`/admin/collect?day=${d.id}`} className="underline">
                    Pick-up day
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
