import Link from "next/link";
import { getCustomers } from "@/lib/analytics-data";
import { QUIET_DAYS, fillColumns, percent, ratio, type Period } from "@/lib/analytics";
import { formatRM } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { ColumnChart } from "./column-chart";
import { COLORS, Empty, Panel, Stat, Table, num, td, th } from "./parts";
import { cx } from "@/components/ui/styles";

function CustomerLink({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/admin/customers/${id}`} className="font-bold text-primary underline">
      {name}
    </Link>
  );
}

function Spenders({ rows }: { rows: { id: string; name: string; orders: number; spent_cents: number; last_at: string }[] }) {
  return (
    <Table
      minWidth="min-w-[400px]"
      head={
        <tr>
          <th className={th}>Customer</th>
          <th className={cx(th, "text-right")}>Orders</th>
          <th className={cx(th, "text-right")}>Spent</th>
          <th className={cx(th, "text-right")}>Last purchase</th>
        </tr>
      }
    >
      {rows.map((c) => (
        <tr key={c.id}>
          <td className={td}>
            <CustomerLink {...c} />
          </td>
          <td className={cx(td, num)}>{c.orders}</td>
          <td className={cx(td, num, "font-bold")}>{formatRM(c.spent_cents)}</td>
          <td className={cx(td, num)}>{formatDate(c.last_at)}</td>
        </tr>
      ))}
    </Table>
  );
}

const firstOf = (shown: number, count: number) => (count > shown ? ` Showing ${shown} of ${count}.` : "");

export async function CustomersTab({ period }: { period: Period }) {
  const d = await getCustomers(period);
  const { current: c, previous: p } = d;
  const buyers = c.new + c.returning;
  const prevBuyers = p.new + p.returning;
  const before = (v: number | null) => (prevBuyers > 0 ? v : null);
  const n = period.columns.length;
  const fresh = fillColumns(d.series, n, (r) => r.new);
  const back = fillColumns(d.series, n, (r) => r.returning);
  const gap = d.median_gap_days;
  const share = (v: number) => (buyers ? `${percent(v / buyers)} of customers who bought` : undefined);

  return (
    <>
      <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Customers who bought" value={buyers} before={before(prevBuyers)} />
        <Stat label="New customers" value={c.new} before={before(p.new)} hint={share(c.new)} />
        <Stat label="Returning customers" value={c.returning} before={before(p.returning)} hint={share(c.returning)} />
        <Stat label="Sales from new customers" kind="money" value={c.new_cents} before={before(p.new_cents)} />
        <Stat label="Sales from returning customers" kind="money" value={c.returning_cents} before={before(p.returning_cents)} />
        <Stat label="Average spend, new customers" kind="money" value={ratio(c.new_cents, c.new)} before={ratio(p.new_cents, p.new)} />
        <Stat
          label="Average spend, returning customers"
          kind="money"
          value={ratio(c.returning_cents, c.returning)}
          before={ratio(p.returning_cents, p.returning)}
        />
        <Stat
          label="Repeat rate, all time"
          kind="percent"
          value={ratio(d.repeat_ever, d.buyers_ever)}
          hint={d.buyers_ever ? `${d.repeat_ever} of ${d.buyers_ever} customers bought twice or more` : undefined}
        />
        <Stat
          label="Usual days between orders, all time"
          value={gap === null ? null : Math.round(gap)}
          hint={gap === null ? "Appears once someone orders twice" : "Half of repeat orders come sooner, half later"}
        />
      </dl>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <Panel
          title="New and returning customers over time"
          className="lg:col-span-2"
          note="A customer is new in the column of their first ever purchase, and returning in any later one."
        >
          {buyers === 0 ? (
            <Empty>No paid orders in this period.</Empty>
          ) : (
            <ColumnChart
              name="New and returning customers over time"
              series={[
                { name: "New", color: COLORS.main },
                { name: "Returning", color: COLORS.second },
              ]}
              columns={period.columns.map((col, i) => ({ label: col.label, title: col.title, values: [fresh[i], back[i]] }))}
            />
          )}
        </Panel>

        <Panel title="Top customers" note="The 20 highest spenders in this period.">
          {d.top.length === 0 ? <Empty>No paid orders in this period.</Empty> : <Spenders rows={d.top} />}
        </Panel>

        <div className="min-w-0 space-y-6">
          <Panel title="Gone quiet" note={`No paid order for ${QUIET_DAYS} days, highest past spend first.${firstOf(d.quiet.length, d.quiet_count)}`}>
            {d.quiet.length === 0 ? <Empty>Nobody has gone quiet.</Empty> : <Spenders rows={d.quiet} />}
          </Panel>
          <Panel
            title="Started but never paid"
            note={`Reached payment and have never paid for an order.${firstOf(d.never_paid.length, d.never_paid_count)}`}
          >
            {d.never_paid.length === 0 ? (
              <Empty>Nobody has left without paying.</Empty>
            ) : (
              <Table
                head={
                  <tr>
                    <th className={th}>Customer</th>
                    <th className={cx(th, "text-right")}>Tries</th>
                    <th className={cx(th, "text-right")}>Last try</th>
                  </tr>
                }
              >
                {d.never_paid.map((c) => (
                  <tr key={c.id}>
                    <td className={td}>
                      <CustomerLink {...c} />
                    </td>
                    <td className={cx(td, num)}>{c.attempts}</td>
                    <td className={cx(td, num)}>{formatDate(c.last_at)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>
      </div>
      <p className="mt-6 text-xs text-muted">
        “Gone quiet” and “Started but never paid” are as of now, whatever period is chosen. The order form doesn’t ask for marketing
        consent, so these are not mailing lists.
      </p>
    </>
  );
}
