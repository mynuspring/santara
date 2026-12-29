import Link from "next/link";
import { getSales } from "@/lib/analytics-data";
import { fillColumns, fillPrevious, hourLabel, percent, ratio, type Period } from "@/lib/analytics";
import { formatRM } from "@/lib/money";
import { unitsToFullCakes } from "@/lib/pricing";
import { formatBakeDate, formatDate } from "@/lib/time";
import { ColumnChart } from "./column-chart";
import { BarList, COLORS, Empty, Panel, Stat, Stats, Table, num, td, th } from "./parts";
import { cx } from "@/components/ui/styles";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAYS_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** Names for what HitPay sends; anything else is shown as sent. */
const METHODS: Record<string, string> = {
  fpx: "FPX online banking",
  card: "Card",
  touch_n_go: "Touch 'n Go",
  grabpay_direct: "GrabPay",
  grabpay: "GrabPay",
  duitnow: "DuitNow QR",
  shopee_pay: "ShopeePay",
};

const orders = (n: number) => `${n.toLocaleString("en-MY")} ${n === 1 ? "order" : "orders"}`;

export async function SalesTab({ period }: { period: Period }) {
  const d = await getSales(period);
  const { current: c, previous: p } = d;
  const hasPrev = p.orders > 0;
  const before = (v: number | null) => (hasPrev ? v : null);
  const sales = fillColumns(d.series, period.columns.length, (r) => r.sales_cents);
  const prev = fillPrevious(d.previous_series, period, (r) => r.sales_cents);
  const main = [{ name: "Sales", color: COLORS.main }];
  const byWeekday = new Map(d.weekdays.map((w) => [w.weekday, w.sales_cents]));
  const byHour = new Map(d.hours.map((h) => [h.hour, h.sales_cents]));
  const due = d.cancelled.total_cents - d.cancelled.refunded_cents;

  return (
    <>
      <Stats>
        <Stat label="Sales" kind="money" value={c.sales_cents} before={before(p.sales_cents)} />
        <Stat label="Paid orders" value={c.orders} before={before(p.orders)} />
        <Stat label="Average order" kind="money" value={ratio(c.sales_cents, c.orders)} before={before(ratio(p.sales_cents, p.orders))} />
        <Stat label="Items sold" value={c.items} before={before(p.items)} />
        <Stat
          label="Checkouts paid"
          kind="percent"
          value={ratio(c.checkouts_paid, c.checkouts)}
          before={before(ratio(p.checkouts_paid, p.checkouts))}
          hint={c.checkouts ? `${c.checkouts_paid} of ${c.checkouts} started` : undefined}
        />
      </Stats>

      <p className="mt-3 text-sm text-muted">
        SST collected: <strong className="text-ink">{formatRM(c.sst_cents)}</strong>, after refunds. It is not counted in the sales figures.
      </p>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <Panel
          title="Sales over time"
          className="lg:col-span-2"
          note={c.orders > 0 ? `Select a column to see ${period.unit === "hour" ? "that day’s" : "its"} orders.` : undefined}
        >
          {c.orders === 0 && !hasPrev ? (
            <Empty>No paid orders in this period.</Empty>
          ) : (
            <ColumnChart
              name="Sales over time"
              money
              series={main}
              prevName={period.prevLast >= 0 ? "Comparison period" : undefined}
              columns={period.columns.map((col, i) => ({
                label: col.label,
                title: col.title,
                values: [sales[i]],
                prev: prev[i],
                href: `/admin/orders?${new URLSearchParams({ paid_from: col.from, paid_to: col.to })}`,
              }))}
            />
          )}
        </Panel>

        <Panel title="Busiest days of the week" note="By the day customers paid.">
          {c.orders === 0 ? (
            <Empty>No paid orders in this period.</Empty>
          ) : (
            <ColumnChart
              name="Sales by day of the week"
              money
              series={main}
              columns={WEEKDAYS.map((label, i) => ({ label, title: WEEKDAYS_FULL[i], values: [byWeekday.get(i + 1) ?? 0] }))}
            />
          )}
        </Panel>
        <Panel title="Busiest hours of the day" note="By the time customers paid.">
          {c.orders === 0 ? (
            <Empty>No paid orders in this period.</Empty>
          ) : (
            <ColumnChart
              name="Sales by hour of the day"
              money
              series={main}
              columns={Array.from({ length: 24 }, (_, h) => ({
                label: hourLabel(h),
                title: `${hourLabel(h)} to ${hourLabel((h + 1) % 24)}`,
                values: [byHour.get(h) ?? 0],
              }))}
            />
          )}
        </Panel>

        <Panel
          title="Sales by pick-up day"
          className="lg:col-span-2"
          note="All orders for each pick-up day so far, whenever they were paid. How full a day is also counts orders being paid right now."
        >
          {d.pickup_days.length === 0 ? (
            <Empty>No pick-up days in this period.</Empty>
          ) : (
            <Table
              minWidth="min-w-[520px]"
              head={
                <tr>
                  <th className={th}>Pick-up day</th>
                  <th className={cx(th, "text-right")}>Paid orders</th>
                  <th className={cx(th, "text-right")}>Sales</th>
                  <th className={cx(th, "w-2/5")}>How full</th>
                </tr>
              }
            >
              {d.pickup_days.map((b) => {
                const full = ratio(b.used_units, b.capacity_units);
                return (
                  <tr key={b.id}>
                    <td className={td}>
                      <Link href={`/admin/orders?day=${b.id}`} className="font-bold text-primary underline">
                        {formatBakeDate(b.date)}
                      </Link>
                    </td>
                    <td className={cx(td, num)}>{b.orders}</td>
                    <td className={cx(td, num, "font-bold")}>{formatRM(b.sales_cents)}</td>
                    <td className={td}>
                      <span className="text-xs">
                        {percent(full)}, {unitsToFullCakes(b.used_units)} of {unitsToFullCakes(b.capacity_units)} cakes
                      </span>
                      <span aria-hidden className="mt-1 block h-2 rounded-r-[4px] bg-line/50">
                        <span
                          className="block h-full rounded-r-[4px]"
                          style={{ width: `${Math.min((full ?? 0) * 100, 100)}%`, background: COLORS.main }}
                        />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Panel>

        <Panel title="Payment method">
          {d.methods.length === 0 ? (
            <Empty>No paid orders in this period.</Empty>
          ) : (
            <BarList
              rows={d.methods.map((m) => ({
                key: m.method ?? "",
                label: (
                  <>
                    {m.method ? (METHODS[m.method] ?? m.method.replace(/_/g, " ")) : "Not reported"}{" "}
                    <span className="text-xs text-muted">{orders(m.orders)}</span>
                  </>
                ),
                value: m.sales_cents,
                text: formatRM(m.sales_cents),
              }))}
            />
          )}
        </Panel>

        <Panel title="Money not kept" note="Orders paid in this period. Neither is included in Sales.">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt>
                Cancelled after payment <span className="text-xs text-muted">{orders(d.cancelled.orders)}</span>
              </dt>
              <dd className="font-bold tabular-nums">{formatRM(d.cancelled.total_cents)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>
                Refunds on other orders <span className="text-xs text-muted">{orders(d.refunds.orders)}</span>
              </dt>
              <dd className="font-bold tabular-nums">{formatRM(d.refunds.refunded_cents)}</dd>
            </div>
          </dl>
          {due > 0 && (
            <div className="mt-4 rounded-[var(--radius-input)] bg-accent-soft px-4 py-3 text-sm">
              <p className="font-bold">{formatRM(due)} has no refund recorded</p>
              <p className="mt-1 text-xs">These cancelled orders were paid. Refund them in HitPay, then record it on the order.</p>
              <ul className="mt-2 space-y-1">
                {d.awaiting_refund.map((o) => (
                  <li key={o.order_no} className="flex justify-between gap-3">
                    <span>
                      <Link href={`/admin/orders/${encodeURIComponent(o.order_no)}`} className="font-bold text-primary underline">
                        {o.order_no}
                      </Link>{" "}
                      <span className="text-xs text-muted">paid {formatDate(o.paid_at)}</span>
                    </span>
                    <span className="tabular-nums">{formatRM(o.due_cents)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
