import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { PERIODS, PRODUCT_SORTS, TABS, periodDates, resolvePeriod } from "@/lib/analytics";
import { oneOf } from "@/lib/customers";
import { CATEGORIES } from "@/lib/pricing";
import { formatDateTime, todayMY } from "@/lib/time";
import { SalesTab } from "@/components/admin/analytics/sales-tab";
import { CustomersTab } from "@/components/admin/analytics/customers-tab";
import { ProductsTab } from "@/components/admin/analytics/products-tab";
import { RefreshButton } from "@/components/admin/analytics/refresh-button";
import { btn, cx, input } from "@/components/ui/styles";

const PARAMS = ["tab", "period", "from", "to", "view", "section", "sort", "dir", "best", "item"] as const;
const SECTIONS = { all: "", ...Object.fromEntries(CATEGORIES.map((c) => [c.key, c.title])) } as Record<
  "all" | (typeof CATEGORIES)[number]["key"],
  string
>;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff(["owner"]);
  const raw = await searchParams;
  const sp: Partial<Record<(typeof PARAMS)[number], string>> = {};
  for (const k of PARAMS) if (typeof raw[k] === "string" && raw[k]) sp[k] = raw[k];

  const now = new Date();
  const tab = oneOf(TABS, sp.tab, "sales");
  const period = resolvePeriod(oneOf(PERIODS, sp.period, "today"), now, sp.from, sp.to);

  /** This page's address with some choices changed; everything else, such as the period, is kept. */
  const href = (changes: Record<string, string | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...changes })) if (v) q.set(k, v);
    return `/admin/analytics?${q}`;
  };
  const pill = (on: boolean) => cx("rounded-full px-4 py-2 text-sm font-medium", on ? "bg-ink text-white" : "border border-line bg-surface hover:border-ink/40");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Analytics</h1>
        <div className="flex items-center gap-3 text-xs text-muted">
          As of {formatDateTime(now.toISOString())}
          <RefreshButton />
        </div>
      </div>

      <nav aria-label="Analytics sections" className="mt-4 flex gap-6 border-b border-line">
        {Object.entries(TABS).map(([key, label]) => (
          <Link
            key={key}
            href={href({ tab: key, item: null })}
            aria-current={key === tab ? "page" : undefined}
            className={cx("-mb-px border-b-2 pb-2 font-bold", key === tab ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink")}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-4 flex flex-wrap items-start gap-2" role="group" aria-label="Period">
        {Object.entries(PERIODS)
          .filter(([key]) => key !== "custom")
          .map(([key, label]) => (
            <Link
              key={key}
              href={href({ period: key, from: null, to: null })}
              scroll={false}
              aria-current={key === period.key ? "true" : undefined}
              className={pill(key === period.key)}
            >
              {label}
            </Link>
          ))}
        <details key={period.key} open={period.key === "custom"}>
          <summary className={cx(pill(period.key === "custom"), "inline-block cursor-pointer list-none")}>Choose dates</summary>
          <form className="mt-2 flex flex-wrap items-end gap-2">
            {Object.entries(sp)
              .filter(([k]) => !["period", "from", "to"].includes(k))
              .map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
            <input type="hidden" name="period" value="custom" />
            <label className="text-xs font-bold">
              From
              <input type="date" name="from" required max={todayMY(now)} defaultValue={period.fromDate} className={cx(input, "mt-1 w-40")} />
            </label>
            <label className="text-xs font-bold">
              To
              <input type="date" name="to" required max={todayMY(now)} defaultValue={period.toDate} className={cx(input, "mt-1 w-40")} />
            </label>
            <button type="submit" className={cx(btn.base, btn.primary)}>
              Show
            </button>
          </form>
        </details>
      </div>
      <p className="mt-3 text-sm">
        <strong>{periodDates(period)}</strong> <span className="text-muted">compared with {period.comparedWith}</span>
      </p>

      {tab === "sales" && <SalesTab period={period} />}
      {tab === "customers" && <CustomersTab period={period} />}
      {tab === "products" && (
        <ProductsTab
          period={period}
          href={href}
          options={{
            view: oneOf({ sku: "", product: "" }, sp.view, "sku"),
            section: oneOf(SECTIONS, sp.section, "all"),
            sort: oneOf(PRODUCT_SORTS, sp.sort, "sales"),
            ascending: sp.dir === "asc",
            best: oneOf({ sales: "", qty: "" }, sp.best, "sales"),
            item: sp.item && UUID.test(sp.item) ? sp.item : null,
          }}
        />
      )}
      <p className="mt-6 text-xs text-muted">
        Paid orders only, on the day they were paid, after recorded refunds and before HitPay fees. Test orders are never counted.
      </p>
    </div>
  );
}
