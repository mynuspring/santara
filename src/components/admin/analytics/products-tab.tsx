import Link from "next/link";
import { getProducts } from "@/lib/analytics-data";
import {
  MIN_ORDERS_FOR_PAIRS,
  PRODUCT_SORTS,
  fillColumns,
  itemName,
  movers,
  percent,
  ratio,
  sortProducts,
  type Period,
  type ProductRow,
  type ProductSort,
} from "@/lib/analytics";
import { formatRM } from "@/lib/money";
import { CATEGORIES, type Category } from "@/lib/pricing";
import { ColumnChart } from "./column-chart";
import { BarList, COLORS, Change, Empty, Panel, Table, num, td, th } from "./parts";
import { cx } from "@/components/ui/styles";

export interface ProductOptions {
  /** One row per size, or per product */
  view: "sku" | "product";
  section: Category | "all";
  sort: ProductSort;
  ascending: boolean;
  best: "sales" | "qty";
  item: string | null;
}

const rowId = (r: ProductRow) => r.variant_id ?? r.product_id;

function Choice({ options, current, href }: { options: [string, string][]; current: string; href: (key: string) => string }) {
  return (
    <span className="flex flex-wrap gap-1 text-sm">
      {options.map(([key, label]) => (
        <Link
          key={key}
          href={href(key)}
          scroll={false}
          aria-current={key === current ? "true" : undefined}
          className={cx("rounded-full px-3 py-1 font-medium", key === current ? "bg-ink text-white" : "border border-line hover:bg-ink/5")}
        >
          {label}
        </Link>
      ))}
    </span>
  );
}

function Movers({ title, rows }: { title: string; rows: ProductRow[] }) {
  return (
    <div>
      <h3 className="font-sans text-sm font-bold tracking-normal">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">None.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {rows.map((r) => (
            <li key={rowId(r)} className="flex justify-between gap-3">
              <span>{itemName(r)}</span>
              <span className="text-right text-xs">
                <Change now={r.sales_cents} before={r.prev_sales_cents} kind="money" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export async function ProductsTab({
  period,
  options: o,
  href,
}: {
  period: Period;
  options: ProductOptions;
  href: (changes: Record<string, string | null>) => string;
}) {
  const d = await getProducts(period, o.item);
  const skus = d.rows.filter((r) => r.variant_id !== null);
  const rows = o.view === "sku" ? skus : d.rows.filter((r) => r.variant_id === null);
  const gross = skus.reduce((s, r) => s + r.sales_cents, 0);
  const hasPrev = skus.some((r) => r.prev_qty > 0);
  const table = sortProducts(rows.filter((r) => o.section === "all" || r.category === o.section), o.sort, o.ascending);
  const item = d.rows.find((r) => rowId(r) === o.item);
  const n = period.columns.length;

  const best = sortProducts(rows, o.best, false).filter((r) => r.qty > 0).slice(0, 10);
  const { rising, falling } = movers(skus);
  const unsold = skus.filter((r) => r.on_menu && r.qty === 0);
  const sections = CATEGORIES.map((c) => ({ ...c, cents: skus.filter((r) => r.category === c.key).reduce((s, r) => s + r.sales_cents, 0) }));
  const halves = skus
    .filter((r) => r.size === "half")
    .flatMap((half) => {
      const full = skus.find((r) => r.product_id === half.product_id && r.size === "full");
      return full && full.qty + half.qty > 0 ? [{ name: half.name, full: full.qty, half: half.qty }] : [];
    });
  const none = <Empty>No paid orders in this period.</Empty>;

  const heading = (key: ProductSort, right = true) => {
    const on = o.sort === key;
    const ascending = on ? !o.ascending : key === "name";
    return (
      <th className={cx(th, right && "text-right")} aria-sort={on ? (o.ascending ? "ascending" : "descending") : undefined}>
        <Link href={href({ sort: key, dir: ascending ? "asc" : "desc" })} scroll={false} className={cx("underline", on && "font-bold text-ink")}>
          {PRODUCT_SORTS[key]}
          {on && <span aria-hidden> {o.ascending ? "↑" : "↓"}</span>}
        </Link>
      </th>
    );
  };

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
      {item && (
        <Panel title={itemName(item)} className="lg:col-span-2">
          <Link href={href({ item: null })} scroll={false} className="text-sm font-bold text-primary underline">
            Close
          </Link>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-6 font-sans text-sm font-bold tracking-normal">Sales</h3>
              <ColumnChart
                name={`Sales of ${itemName(item)}`}
                money
                series={[{ name: "Sales", color: COLORS.main }]}
                columns={fillColumns(d.item_series, n, (r) => r.sales_cents).map((v, i) => ({ ...period.columns[i], values: [v] }))}
              />
            </div>
            <div className="min-w-0">
              <h3 className="mb-6 font-sans text-sm font-bold tracking-normal">Quantity sold</h3>
              <ColumnChart
                name={`Quantity sold of ${itemName(item)}`}
                series={[{ name: "Sold", color: COLORS.main }]}
                columns={fillColumns(d.item_series, n, (r) => r.qty).map((v, i) => ({ ...period.columns[i], values: [v] }))}
              />
            </div>
          </div>
        </Panel>
      )}

      <Panel title="All products" className="lg:col-span-2" note="Select an item to see it over time.">
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Choice
            options={[["sku", "By size"], ["product", "By product"]]}
            current={o.view}
            href={(view) => href({ view, item: null })}
          />
          <Choice
            options={[["all", "All sections"], ...CATEGORIES.map((c): [string, string] => [c.key, c.title])]}
            current={o.section}
            href={(section) => href({ section })}
          />
        </div>
        <Table
          minWidth="min-w-[760px]"
          head={
            <tr>
              {heading("name", false)}
              {heading("qty")}
              {heading("sales")}
              <th className={cx(th, "text-right")}>Share of sales</th>
              {heading("orders")}
              {heading("change")}
            </tr>
          }
        >
          {table.map((r) => (
            <tr key={rowId(r)} className={cx("hover:bg-bg/60", rowId(r) === o.item && "bg-accent-soft/40")}>
              <td className={td}>
                <Link href={href({ item: rowId(r) })} className="font-bold text-primary underline">
                  {r.name}
                </Link>
                {r.label && <span className="block text-xs text-muted">{r.label}</span>}
                {!r.on_menu && <span className="block text-xs text-muted">Hidden</span>}
              </td>
              <td className={cx(td, num)}>{r.qty}</td>
              <td className={cx(td, num, "font-bold")}>{formatRM(r.sales_cents)}</td>
              <td className={cx(td, num)}>{percent(ratio(r.sales_cents, gross))}</td>
              <td className={cx(td, num)}>
                {r.orders} <span className="text-xs text-muted">({percent(ratio(r.orders, d.orders))})</span>
              </td>
              <td className={cx(td, num, "text-xs")}>
                {!hasPrev ? (
                  <span className="text-muted">No sales to compare</span>
                ) : (
                  <>
                    <Change now={r.sales_cents} before={r.prev_sales_cents} kind="money" />
                    {r.qty !== r.prev_qty && (
                      <span className="block text-muted">
                        {r.qty > r.prev_qty ? "+" : "−"}
                        {Math.abs(r.qty - r.prev_qty)} sold
                      </span>
                    )}
                  </>
                )}
              </td>
            </tr>
          ))}
          {table.length === 0 && (
            <tr>
              <td colSpan={6} className="py-6 text-center text-muted">
                Nothing in this section.
              </td>
            </tr>
          )}
        </Table>
        {d.refunded_cents + d.discount_cents > 0 && (
          <p className="mt-4 text-xs text-muted">
            Product sales add up to {formatRM(gross)}. The Sales tab shows {formatRM(d.net_cents)}, after
            {d.refunded_cents > 0 && ` ${formatRM(d.refunded_cents)} of part refunds`}
            {d.refunded_cents > 0 && d.discount_cents > 0 && " and"}
            {d.discount_cents > 0 && ` ${formatRM(d.discount_cents)} of discounts`}.
          </p>
        )}
      </Panel>

      <Panel title="Best sellers">
        <div className="mb-4">
          <Choice options={[["sales", "By sales"], ["qty", "By quantity"]]} current={o.best} href={(b) => href({ best: b })} />
        </div>
        {best.length === 0
          ? none
          : (
            <BarList
              rows={best.map((r) => ({
                key: rowId(r),
                label: itemName(r),
                value: o.best === "qty" ? r.qty : r.sales_cents,
                text: o.best === "qty" ? `${r.qty} sold` : formatRM(r.sales_cents),
              }))}
            />
          )}
      </Panel>

      <div className="min-w-0 space-y-6">
        <Panel title="Rising and falling" note={`Sales compared with ${period.comparedWith}.`}>
          {hasPrev ? (
            <div className="space-y-5">
              <Movers title="Up the most" rows={rising} />
              <Movers title="Down the most" rows={falling} />
            </div>
          ) : (
            <Empty>No sales to compare.</Empty>
          )}
        </Panel>
        <Panel title="Sales by menu section">
          {gross === 0
            ? none
            : (
              <BarList
                rows={sections.map((c) => ({
                  key: c.key,
                  label: c.title,
                  value: c.cents,
                  text: `${formatRM(c.cents)} (${percent(c.cents / gross)})`,
                }))}
              />
            )}
        </Panel>
      </div>

      <Panel title="Full or half loaf">
        {halves.length === 0 ? (
          <Empty>No loaves sold in this period.</Empty>
        ) : (
          <Table
            head={
              <tr>
                <th className={th}>Loaf</th>
                <th className={cx(th, "text-right")}>Full</th>
                <th className={cx(th, "text-right")}>Half</th>
              </tr>
            }
          >
            {halves.map((h) => (
              <tr key={h.name}>
                <td className={td}>{h.name}</td>
                {[h.full, h.half].map((v, i) => (
                  <td key={i} className={cx(td, num)}>
                    {v} <span className="text-xs text-muted">({percent(v / (h.full + h.half))})</span>
                  </td>
                ))}
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Bought together" note="Products that most often appear in the same order.">
        {d.orders < MIN_ORDERS_FOR_PAIRS ? (
          <Empty>
            Appears once there are {MIN_ORDERS_FOR_PAIRS} paid orders in the period. There {d.orders === 1 ? "is" : "are"} {d.orders} so far.
          </Empty>
        ) : d.pairs.length === 0 ? (
          <Empty>No two products were bought together more than once.</Empty>
        ) : (
          <BarList
            rows={d.pairs.map((p) => ({ key: `${p.a}|${p.b}`, label: `${p.a} + ${p.b}`, value: p.orders, text: `${p.orders} orders` }))}
          />
        )}
      </Panel>

      <Panel title="Not selling" className="lg:col-span-2" note="On the menu now, with no sales in this period.">
        {unsold.length === 0 ? (
          <Empty>Everything on the menu sold at least once.</Empty>
        ) : (
          <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {unsold.map((r) => (
              <li key={rowId(r)}>{itemName(r)}</li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
