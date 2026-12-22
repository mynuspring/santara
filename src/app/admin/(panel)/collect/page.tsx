import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { shortLabel } from "@/lib/pricing";
import { listAdminBakeDays, listOrders, type AdminOrderRow } from "@/lib/admin-data";
import { byPickupTime, canCollect, needsLabel, pickupStage, type PickupStage } from "@/lib/pickup";
import { formatBakeDate, formatDateTime, formatHours, todayMY } from "@/lib/time";
import { StatusBadge, TestBadge } from "@/components/admin/status-badge";
import { BagCount, BulkOrders, OrderTick, StatusButton } from "@/components/admin/order-buttons";
import { btn, card, cx, input } from "@/components/ui/styles";

const TABS: { stage: PickupStage; label: string; hint: string; empty: string }[] = [
  { stage: "new", label: "New", hint: "Print all the labels, or tick orders to print only theirs. Printing moves those orders to Preparing.", empty: "No new orders waiting for a label." },
  { stage: "preparing", label: "Preparing", hint: "Hand over each bag, then tick it and mark it collected. You can tick many at once.", empty: "Nothing is being prepared." },
  { stage: "collected", label: "Collected", hint: "Done for the day.", empty: "Nothing collected yet." },
];

/**
 * Pick-up day: every paid order for one bake day, moving from new to preparing to
 * collected, in pick-up time order. Defaults to today's bake day, or the next one.
 */
export default async function PickupDayPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; q?: string; stage?: string; slot?: string }>;
}) {
  await requireStaff();
  const sp = await searchParams;
  const today = todayMY();
  const days = await listAdminBakeDays();
  const day = days.find((d) => d.id === sp.day) ?? days.find((d) => d.date >= today) ?? days[days.length - 1];

  if (!day) {
    return (
      <div>
        <h1 className="text-3xl">Pick-up day</h1>
        <p className="mt-4 text-muted">No bake days yet.</p>
      </div>
    );
  }

  const q = sp.q?.trim();
  const [all, found] = await Promise.all([
    listOrders({ bakeDayId: day.id, status: "paid_all", limit: 2000 }),
    q ? listOrders({ bakeDayId: day.id, status: "paid_all", q, limit: 200 }) : null,
  ]);
  const groups: Record<PickupStage, AdminOrderRow[]> = { new: [], preparing: [], collected: [], attention: [] };
  for (const o of all.sort(byPickupTime)) groups[pickupStage(o)].push(o);

  const tab = TABS.find((t) => t.stage === sp.stage) ?? TABS.find((t) => groups[t.stage].length > 0) ?? TABS[0];
  const hours = formatHours(day.pickupStart, day.pickupEnd);
  // Pick-up times that have orders in this step, to filter by.
  const slots = [...new Map(groups[tab.stage].flatMap((o) => (o.pickupFrom && o.pickupTo ? [[o.pickupFrom.slice(0, 5), o.pickupTo] as const] : [])))];
  const slot = !found && slots.some(([from]) => from === sp.slot) ? sp.slot : undefined;
  const list = found ? found.sort(byPickupTime) : groups[tab.stage].filter((o) => !slot || o.pickupFrom?.startsWith(slot));
  const unlabelled = all.filter(needsLabel);
  const bags = unlabelled.reduce((s, o) => s + o.bagCount, 0);
  const canTick = found !== null || tab.stage !== "collected";
  const href = (stage: string) => `/admin/collect?day=${day.id}&stage=${stage}`;

  const rows = (
    <ul className="mt-3 space-y-3">
      {list.map((o) => (
        <OrderRow key={o.id} o={o} tick={canTick && canCollect(o.status)} />
      ))}
      {list.length === 0 && (
        <li className="py-10 text-center text-muted">{q ? "No order matches that search on this day." : tab.empty}</li>
      )}
    </ul>
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Pick-up day</h1>
          <p className="mt-1 text-sm text-muted">
            {formatBakeDate(day.date, { year: true })}
            {day.date === today && " (today)"}, {hours}
          </p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-xs font-bold">
            Bake day
            <select name="day" defaultValue={day.id} className={cx(input, "mt-1 w-48")}>
              {days.map((d) => (
                <option key={d.id} value={d.id}>
                  {formatBakeDate(d.date, { year: true })}
                  {d.date === today ? " (today)" : ""}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={cx(btn.base, btn.secondary)}>
            Go
          </button>
        </form>
      </div>

      <nav aria-label="Steps" className="mt-5 grid grid-cols-3 gap-2">
        {TABS.map((t, i) => {
          const active = !found && t.stage === tab.stage;
          return (
            <Link
              key={t.stage}
              href={href(t.stage)}
              aria-current={active ? "page" : undefined}
              className={cx(
                "rounded-[var(--radius-card)] border p-4",
                active ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink/40",
              )}
            >
              <span className="block font-display text-3xl">{groups[t.stage].length}</span>
              <span className="mt-1 block text-sm font-bold">
                {i + 1}. {t.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {groups.attention.length > 0 && (
        <p className="mt-3 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
          <Link href={`/admin/orders?status=paid_overbooked&day=${day.id}`} className="font-bold underline">
            {groups.attention.length} paid {groups.attention.length === 1 ? "order needs" : "orders need"} the owner
          </Link>{" "}
          before it can be prepared.
        </p>
      )}
      <form className="mt-5 flex flex-wrap items-end gap-2" role="search">
        <input type="hidden" name="day" value={day.id} />
        <label className="flex-1 text-xs font-bold">
          Find an order
          <input
            name="q"
            defaultValue={q ?? ""}
            placeholder="Order no. (e.g. 0042), phone or name"
            className={cx(input, "mt-1 min-h-12 text-lg")}
          />
        </label>
        <button type="submit" className={cx(btn.base, btn.primary, "min-h-12")}>
          Search
        </button>
        {q && (
          <Link href={`/admin/collect?day=${day.id}`} className={cx(btn.base, btn.ghost, "min-h-12")}>
            Clear
          </Link>
        )}
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">{found ? `Results for "${q}"` : tab.label}</h2>
          {!found && list.length > 0 && <p className="text-sm text-muted">{tab.hint}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {!found && tab.stage !== "collected" && groups.preparing.length > 0 && (
            <Link href={`/admin/bake-days/${day.id}/labels?show=all`} className="text-sm font-bold text-primary underline">
              Reprint labels
            </Link>
          )}
          {!found && tab.stage !== "collected" && bags > 0 && (
            <Link href={`/admin/bake-days/${day.id}/labels`} className={cx(btn.base, btn.primary)}>
              Print {bags === 1 ? "1 bag label" : `all ${bags} bag labels`}
            </Link>
          )}
        </div>
      </div>

      {!found && slots.length > 0 && (
        <nav aria-label="Pick-up time" className="mt-3 flex flex-wrap gap-2">
          {[[undefined, ""] as const, ...slots].map(([from, to]) => {
            const active = from === slot;
            const n = from ? groups[tab.stage].filter((o) => o.pickupFrom?.startsWith(from)).length : groups[tab.stage].length;
            return (
              <Link
                key={from ?? "all"}
                href={href(tab.stage) + (from ? `&slot=${from}` : "")}
                aria-current={active ? "true" : undefined}
                className={cx(
                  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-bold",
                  active ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink/40",
                )}
              >
                {from ? formatHours(from, to) : "All times"} ({n})
              </Link>
            );
          })}
        </nav>
      )}

      {canTick ? (
        <div className="mt-3">
          <BulkOrders
            key={found ? "found" : tab.stage}
            collect={found !== null || tab.stage === "preparing"}
            labelsHref={`/admin/bake-days/${day.id}/labels`}
            warning={day.date !== today ? `Pick-up is ${formatBakeDate(day.date)}, not today.` : undefined}
          >
            {rows}
          </BulkOrders>
        </div>
      ) : (
        rows
      )}
    </div>
  );
}

function OrderRow({ o, tick }: { o: AdminOrderRow; tick: boolean }) {
  const stage = pickupStage(o);
  return (
    <li className={cx(card, "flex flex-wrap items-center gap-4 p-4")}>
      {tick && <OrderTick orderId={o.id} orderNo={o.orderNo} />}
      <div className="min-w-48 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/orders/${encodeURIComponent(o.orderNo)}`} className="font-display text-xl underline">
            {o.orderNo}
          </Link>
          <StatusBadge status={o.status} />
          {o.isTest && <TestBadge />}
        </div>
        {o.pickupFrom && o.pickupTo && <p className="mt-1 font-bold">{formatHours(o.pickupFrom, o.pickupTo)}</p>}
        <p className="mt-1 text-sm">
          {o.customerName} · {o.customerPhone}
        </p>
        {o.collectorName && (
          <p className="text-sm font-bold text-primary">
            Collector: {o.collectorName}
            {o.collectorPhone && ` · ${o.collectorPhone}`}
          </p>
        )}
        {stage === "collected" && o.collectedAt && <p className="text-xs text-muted">Collected {formatDateTime(o.collectedAt)}</p>}
      </div>
      <div className="min-w-48 flex-1 text-sm">
        <ul>
          {o.items.map((i, k) => (
            <li key={k}>
              <strong>{i.qty} ×</strong> {[i.productName, shortLabel(i.variantLabel), i.optionLabel, i.cut].filter(Boolean).join(", ")}
            </li>
          ))}
        </ul>
        {o.remarks && <p className="mt-1 italic">Note: {o.remarks}</p>}
        {stage !== "new" && o.bagCount > 1 && <p className="mt-1 font-bold">{o.bagCount} bags</p>}
        {stage === "preparing" && needsLabel(o) && <p className="mt-1 font-bold text-danger">Label not printed</p>}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {stage === "new" && <BagCount orderId={o.id} bags={o.bagCount} />}
        {stage === "preparing" && <StatusButton orderId={o.id} to="completed" compact />}
        {stage === "collected" && <StatusButton orderId={o.id} to="in_production" compact label="Undo collected" />}
      </div>
    </li>
  );
}
