import Link from "next/link";
import { listAdminBakeDays, listOrders } from "@/lib/admin-data";
import { formatBakeDate, todayMY } from "@/lib/time";
import { StatusBadge } from "@/components/admin/status-badge";
import { MarkDayReady, StatusButton } from "@/components/admin/order-buttons";
import { btn, card, cx, input } from "@/components/ui/styles";

/**
 * Collection desk: find an order by number, phone or name, check who is collecting,
 * and mark it collected. Defaults to today's bake day, or the next one.
 */
export default async function CollectPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; q?: string; show?: string }>;
}) {
  const sp = await searchParams;
  const today = todayMY();
  const days = await listAdminBakeDays();
  const day = days.find((d) => d.id === sp.day) ?? days.find((d) => d.date >= today) ?? days[days.length - 1];

  if (!day) {
    return (
      <div>
        <h1 className="text-3xl">Collection desk</h1>
        <p className="mt-4 text-muted">No bake days yet.</p>
      </div>
    );
  }

  const showAll = sp.show === "all";
  const all = await listOrders({ bakeDayId: day.id, status: "paid_all", q: sp.q, limit: 2000 });
  const waiting = all.filter((o) => o.status !== "completed");
  const collected = all.filter((o) => o.status === "completed");
  const notReady = all.filter((o) => o.status === "paid" || o.status === "in_production").length;
  const list = (showAll ? all : waiting).sort((a, b) => a.orderNo.localeCompare(b.orderNo));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl">Collection desk</h1>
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
          <button type="submit" className={cx(btn.base, btn.secondary, "min-h-11")}>
            Go
          </button>
        </form>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Still to collect" value={waiting.length} />
        <Stat label="Collected" value={collected.length} />
        <Stat label="Not marked ready" value={notReady} />
      </div>

      <div className={cx(card, "mt-4 p-4")}>
        <MarkDayReady bakeDayId={day.id} count={notReady} />
        <p className="mt-2 text-xs text-muted">
          Sends each customer (or their named collector) a WhatsApp that their order is ready.
        </p>
      </div>

      <form className="mt-6 flex flex-wrap items-end gap-2" role="search">
        <input type="hidden" name="day" value={day.id} />
        <label className="flex-1 text-xs font-bold">
          Find an order
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            autoFocus
            placeholder="Order no. (e.g. 0042), phone or name"
            className={cx(input, "mt-1 min-h-12 text-lg")}
          />
        </label>
        <button type="submit" className={cx(btn.base, btn.primary, "min-h-12")}>
          Search
        </button>
        {sp.q && (
          <Link href={`/admin/collect?day=${day.id}`} className={cx(btn.base, btn.ghost, "min-h-12")}>
            Clear
          </Link>
        )}
      </form>

      <div className="mt-3 flex gap-3 text-sm">
        <Link
          href={`/admin/collect?day=${day.id}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}
          className={cx("font-bold", !showAll ? "text-ink" : "text-primary underline")}
          aria-current={!showAll ? "page" : undefined}
        >
          Waiting ({waiting.length})
        </Link>
        <Link
          href={`/admin/collect?day=${day.id}&show=all${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}
          className={cx("font-bold", showAll ? "text-ink" : "text-primary underline")}
          aria-current={showAll ? "page" : undefined}
        >
          All ({all.length})
        </Link>
      </div>

      <ul className="mt-3 space-y-3">
        {list.map((o) => (
          <li key={o.id} className={cx(card, "flex flex-wrap items-center gap-4 p-4")}>
            <div className="min-w-48 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/admin/orders/${encodeURIComponent(o.orderNo)}`} className="font-display text-xl underline">
                  {o.orderNo}
                </Link>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-1 text-sm">
                {o.customerName} · {o.customerPhone}
              </p>
              {o.collectorName && (
                <p className="text-sm font-bold text-primary">
                  Collector: {o.collectorName}
                  {o.collectorPhone && ` · ${o.collectorPhone}`}
                </p>
              )}
            </div>
            <ul className="min-w-48 flex-1 text-sm">
              {o.items.map((i, k) => (
                <li key={k}>
                  <strong>{i.qty} ×</strong> {i.productName} ({i.size === "full" ? "full" : "half"}
                  {i.optionLabel && `, ${i.optionLabel}`}
                  {i.cut && `, ${i.cut}`})
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              {o.status === "completed" ? (
                <StatusButton orderId={o.id} to="ready" compact label="Undo collected" />
              ) : (
                <StatusButton orderId={o.id} to="completed" variant="primary" />
              )}
            </div>
          </li>
        ))}
        {list.length === 0 && (
          <li className="py-8 text-center text-muted">{sp.q ? "No order matches that search on this day." : "Nothing waiting."}</li>
        )}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={cx(card, "p-4")}>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl">{value}</p>
    </div>
  );
}
