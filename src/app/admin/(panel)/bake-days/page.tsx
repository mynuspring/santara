import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { listAdminBakeDays } from "@/lib/admin-data";
import { formatBakeDate, formatDateTime } from "@/lib/time";
import { unitsToFullCakes } from "@/lib/pricing";
import { StatusBadge } from "@/components/admin/status-badge";
import { AddBakeDaysForm, EditBakeDay } from "@/components/admin/bake-day-forms";
import { card, cx } from "@/components/ui/styles";

export default async function BakeDaysPage() {
  await requireStaff(["owner"]);
  const days = await listAdminBakeDays();
  return (
    <div>
      <h1 className="text-3xl">Bake days</h1>
      <p className="mt-1 text-sm text-muted">
        Capacity is in full cakes (a half box counts as half a cake). Orders close at the cut-off, in Malaysia time.
      </p>

      <div className={cx(card, "mt-6 p-5")}>
        <h2 className="text-lg">Add bake days</h2>
        <AddBakeDaysForm />
      </div>

      <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Day</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Sold / capacity</th>
              <th className="px-4 py-3">Orders close</th>
              <th className="px-4 py-3">Lists</th>
              <th className="px-4 py-3">
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {days.map((d) => (
              <tr key={d.id} className="align-top">
                <td className="px-4 py-3 font-bold">
                  {formatBakeDate(d.date, { year: true })}
                  {d.note && <span className="block text-xs font-normal text-muted">{d.note}</span>}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={d.status} />
                </td>
                <td className="px-4 py-3">
                  {unitsToFullCakes(d.usedUnits)} / {unitsToFullCakes(d.capacityUnits)} cakes
                  {d.pendingOrders > 0 && <span className="block text-xs text-muted">{d.pendingOrders} awaiting payment</span>}
                </td>
                <td className="px-4 py-3">{formatDateTime(d.cutoffAt)}</td>
                <td className="px-4 py-3">
                  <Link href={`/admin/bake-days/${d.id}/production`} className="font-bold text-primary underline">
                    Baking list
                  </Link>
                </td>
                <td className="px-4 py-3 text-right">
                  <EditBakeDay
                    day={{
                      id: d.id,
                      label: formatBakeDate(d.date, { year: true }),
                      capacityCakes: unitsToFullCakes(d.capacityUnits),
                      cutoffLocal: toLocalInput(d.cutoffAt),
                      status: d.status,
                      note: d.note ?? "",
                    }}
                  />
                </td>
              </tr>
            ))}
            {days.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted">
                  No bake days yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** timestamptz -> "YYYY-MM-DDTHH:mm" in Malaysia time, for <input type="datetime-local">. */
function toLocalInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return d.toISOString().slice(0, 16);
}
