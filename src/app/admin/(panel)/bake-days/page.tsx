import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { listAdminBakeDays } from "@/lib/admin-data";
import { getBakeDefaults } from "@/lib/bake-defaults";
import { addDays, formatBakeDate, formatDateTime, formatHours, todayMY } from "@/lib/time";
import { unitsToFullCakes } from "@/lib/pricing";
import { StatusBadge } from "@/components/admin/status-badge";
import { EditBakeDay, ResetBakeDay, SpecialDaysForm, WeeklyDefaultForm, type EditableDay } from "@/components/admin/bake-day-forms";
import { card, cx } from "@/components/ui/styles";

export default async function BakeDaysPage() {
  await requireStaff(["owner"]);
  const today = todayMY();
  // A year ahead, so closures planned early are listed too.
  const [defaults, days] = await Promise.all([
    getBakeDefaults(),
    listAdminBakeDays(addDays(today, -7), addDays(today, 366), { withEmptyClosed: true }),
  ]);
  return (
    <div>
      <h1 className="text-3xl">Bake days</h1>
      <p className="mt-1 text-sm text-muted">
        Capacity is in full cakes (a half box counts as half a cake). Orders close at the cut-off, in Malaysia time.
      </p>

      <section className={cx(card, "mt-6 p-5")}>
        <h2 className="text-lg">Weekly default</h2>
        <p className="mt-1 text-sm text-muted">
          Bake days are added from this by themselves. Saving also updates the upcoming days, except special ones.
        </p>
        <WeeklyDefaultForm defaults={defaults} />
      </section>

      <section className={cx(card, "mt-6 p-5")}>
        <h2 className="text-lg">Special days</h2>
        <p className="mt-1 text-sm text-muted">Close on a holiday, or open on a day you normally don&apos;t. This replaces the default for those dates.</p>
        <SpecialDaysForm key={JSON.stringify(defaults)} defaults={defaults} today={today} />
      </section>

      <h2 className="mt-8 text-lg">Upcoming and recent days</h2>
      <div className="mt-3 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Day</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Sold / capacity</th>
              <th className="px-4 py-3">Pick-up</th>
              <th className="px-4 py-3">Orders close</th>
              <th className="px-4 py-3">Lists</th>
              <th className="px-4 py-3">
                <span className="sr-only">Change</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {days.map((d) => {
              const label = formatBakeDate(d.date, { year: true });
              const idle = d.status !== "open" && !d.hasOrders;
              const day: EditableDay = {
                id: d.id,
                label,
                capacityCakes: unitsToFullCakes(d.capacityUnits),
                pickupStart: d.pickupStart.slice(0, 5),
                pickupEnd: d.pickupEnd.slice(0, 5),
                slotMinutes: d.slotMinutes,
                cutoffLocal: toLocalInput(d.cutoffAt),
                status: d.status,
                note: d.note ?? "",
              };
              return (
                <tr key={d.id} className="align-top">
                  <td className="px-4 py-3 font-bold">
                    {label}
                    {d.note && <span className="block text-xs font-normal text-muted">{d.note}</span>}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={d.status} />
                    {d.isSpecial && d.date >= today && (
                      <span className="ml-1 inline-block rounded-full border border-line px-2 py-0.5 text-xs font-bold">Special</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {idle ? (
                      "–"
                    ) : (
                      <>
                        {unitsToFullCakes(d.usedUnits)} / {unitsToFullCakes(d.capacityUnits)} cakes
                        {d.pendingOrders > 0 && <span className="block text-xs text-muted">{d.pendingOrders} awaiting payment</span>}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {idle ? (
                      "–"
                    ) : (
                      <>
                        {formatHours(d.pickupStart, d.pickupEnd)}
                        <span className="block text-xs text-muted">every {d.slotMinutes} min</span>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3">{idle ? "–" : formatDateTime(d.cutoffAt)}</td>
                  <td className="px-4 py-3">
                    {!idle && (
                      <Link href={`/admin/bake-days/${d.id}/production`} className="font-bold text-primary underline">
                        Baking list
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-x-4 gap-y-2">
                      {d.isSpecial && d.date >= today && <ResetBakeDay id={d.id} label={label} />}
                      <EditBakeDay key={JSON.stringify(day)} day={day} />
                    </div>
                  </td>
                </tr>
              );
            })}
            {days.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-muted">
                  No bake days yet. Save the weekly default to add them.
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
