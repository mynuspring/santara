import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { shortLabel } from "@/lib/pricing";
import { listAdminBakeDays, listOrders, type AdminOrderRow } from "@/lib/admin-data";
import { smsEnabled } from "@/lib/ready-sms";
import { pickupStage, type PickupStage } from "@/lib/pickup";
import { waLink } from "@/lib/phone";
import { formatBakeDate, formatClock, formatDateTime, todayMY } from "@/lib/time";
import { StatusBadge, TestBadge } from "@/components/admin/status-badge";
import { BagCount, BulkReady, SendSms, StatusButton } from "@/components/admin/order-buttons";
import { btn, card, cx, input } from "@/components/ui/styles";

/** Marking hundreds of orders ready also texts each customer, which takes a while. */
export const maxDuration = 60;

const TABS: { stage: PickupStage; label: string; hint: string; empty: string }[] = [
  { stage: "label", label: "To label", hint: "Print the labels and stick one on each bag.", empty: "Every paid order has its label." },
  { stage: "preparing", label: "Preparing", hint: "Pack each bag, then tick it when it's ready.", empty: "Nothing is being prepared." },
  { stage: "ready", label: "Ready to pick up", hint: "Check the order number, then hand over the bag.", empty: "Nothing is waiting to be picked up." },
  { stage: "collected", label: "Collected", hint: "Done for the day.", empty: "Nothing collected yet." },
];

/**
 * Pick-up day: every paid order for one bake day, moving from label to preparing to
 * ready to collected. Defaults to today's bake day, or the next one.
 */
export default async function PickupDayPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; q?: string; stage?: string }>;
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
  const byNo = (a: AdminOrderRow, b: AdminOrderRow) => a.orderNo.localeCompare(b.orderNo);
  const groups: Record<PickupStage, AdminOrderRow[]> = { label: [], preparing: [], ready: [], collected: [], attention: [] };
  for (const o of all.sort(byNo)) groups[pickupStage(o)].push(o);

  const tab = TABS.find((t) => t.stage === sp.stage) ?? TABS.find((t) => groups[t.stage].length > 0) ?? TABS[0];
  const list = found ? found.sort(byNo) : groups[tab.stage];
  const smsOn = smsEnabled();
  const untexted = groups.ready.filter((o) => o.readySms?.status !== "sent");
  const bags = groups.label.reduce((s, o) => s + o.bagCount, 0);
  const hours = `${formatClock(day.pickupStart)} to ${formatClock(day.pickupEnd)}`;
  const href = (stage: string) => `/admin/collect?day=${day.id}&stage=${stage}`;

  const rows = (
    <ul className="mt-3 space-y-3">
      {list.map((o) => (
        <OrderRow key={o.id} o={o} smsOn={smsOn} hours={hours} tick={!found && tab.stage === "preparing"} />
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

      <nav aria-label="Steps" className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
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
      {!smsOn && (
        <p className="mt-3 rounded-[var(--radius-input)] bg-accent-soft px-4 py-3 text-sm">
          SMS is not set up yet, so marking an order ready does not text the customer. Use the WhatsApp button on each ready order
          until it is.
        </p>
      )}
      {smsOn && untexted.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-input)] bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>
            {untexted.length} ready {untexted.length === 1 ? "customer has" : "customers have"} not been texted.
          </span>
          <SendSms orderIds={untexted.map((o) => o.id)} label={`Text ${untexted.length === 1 ? "them" : `all ${untexted.length}`} now`} />
        </div>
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
        {!found && tab.stage === "label" && list.length > 0 && (
          <Link href={`/admin/bake-days/${day.id}/labels`} className={cx(btn.base, btn.primary)}>
            Print {bags} bag {bags === 1 ? "label" : "labels"}
          </Link>
        )}
        {!found && tab.stage === "preparing" && list.length > 0 && (
          <Link href={`/admin/bake-days/${day.id}/labels?show=all`} className="text-sm font-bold text-primary underline">
            Reprint labels
          </Link>
        )}
      </div>

      {!found && tab.stage === "preparing" && list.length > 0 ? (
        <div className="mt-3">
          <BulkReady smsOn={smsOn} warning={day.date !== today ? `Pick-up is ${formatBakeDate(day.date)}, not today.` : undefined}>
            {rows}
          </BulkReady>
        </div>
      ) : (
        rows
      )}
    </div>
  );
}

function OrderRow({ o, smsOn, hours, tick }: { o: AdminOrderRow; smsOn: boolean; hours: string; tick: boolean }) {
  const stage = pickupStage(o);
  const waText = `Hi ${o.customerName}, your Santara order ${o.orderNo} is ready to pick up: ${formatBakeDate(o.bakeDate)}, ${hours}, 17 Ground Floor, Jalan Balai Polis, Kuala Lumpur.`;
  return (
    <li className={cx(card, "flex flex-wrap items-center gap-4 p-4")}>
      {tick && (
        <input
          type="checkbox"
          name="orderId"
          value={o.id}
          form="ready-form"
          aria-label={`${o.orderNo} is ready`}
          className="size-7 shrink-0 accent-primary"
        />
      )}
      <div className="min-w-48 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/orders/${encodeURIComponent(o.orderNo)}`} className="font-display text-xl underline">
            {o.orderNo}
          </Link>
          <StatusBadge status={o.status} />
          {o.isTest && <TestBadge />}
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
        {stage === "ready" && <SmsState o={o} smsOn={smsOn} />}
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
        {stage !== "label" && o.bagCount > 1 && <p className="mt-1 font-bold">{o.bagCount} bags</p>}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {stage === "label" && <BagCount orderId={o.id} bags={o.bagCount} />}
        {stage === "preparing" && !tick && <StatusButton orderId={o.id} to="ready" variant="primary" />}
        {stage === "ready" && (
          <>
            {smsOn && o.readySms?.status === "sent" && <SendSms orderIds={[o.id]} label="Text again" />}
            {smsOn && o.readySms?.status !== "sent" && <SendSms orderIds={[o.id]} label="Send text" />}
            {o.readySms?.status !== "sent" && (
              <a href={waLink(o.customerPhone, waText)} target="_blank" rel="noopener noreferrer" className={cx(btn.base, btn.secondary, "px-4 text-sm")}>
                WhatsApp
              </a>
            )}
            <StatusButton orderId={o.id} to="completed" variant="primary" />
          </>
        )}
        {stage === "collected" && <StatusButton orderId={o.id} to="ready" compact label="Undo collected" />}
      </div>
    </li>
  );
}

function SmsState({ o, smsOn }: { o: AdminOrderRow; smsOn: boolean }) {
  const s = o.readySms;
  if (s?.status === "sent") return <p className="text-xs text-leaf">Texted {s.sentAt && formatDateTime(s.sentAt)}</p>;
  if (!smsOn) return <p className="text-xs text-muted">Not texted</p>;
  return (
    <p className="text-xs font-bold text-danger">
      Not texted{s?.status === "failed" && s.error ? `: ${s.error}` : ""}
    </p>
  );
}
