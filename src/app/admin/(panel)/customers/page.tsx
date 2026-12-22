import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { CUSTOMERS_PER_PAGE, listCustomers } from "@/lib/customer-data";
import { CUSTOMER_SORTS, CUSTOMER_VIEWS, oneOf } from "@/lib/customers";
import { formatRM } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { btn, cx, input } from "@/components/ui/styles";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; sort?: string; q?: string; page?: string }>;
}) {
  await requireStaff(["owner"]);
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const view = oneOf(CUSTOMER_VIEWS, sp.view, "buyers");
  const sort = oneOf(CUSTOMER_SORTS, sp.sort, "recent");
  const page = Math.min(Math.max(1, Math.floor(Number(sp.page)) || 1), 100_000);
  const { customers, total } = await listCustomers({ view, sort, q, page });
  const pages = Math.max(1, Math.ceil(total / CUSTOMERS_PER_PAGE));
  const pageHref = (n: number) => `/admin/customers?${new URLSearchParams({ view, sort, ...(q && { q }), page: String(n) })}`;

  return (
    <div>
      <h1 className="text-3xl">Customers</h1>
      <form className="mt-4 flex flex-wrap items-end gap-3" role="search">
        <label className="text-xs font-bold">
          Search
          <input name="q" defaultValue={q} placeholder="Name, phone or email" className={cx(input, "mt-1 w-64")} />
        </label>
        <label className="text-xs font-bold">
          Show
          <select name="view" defaultValue={view} className={cx(input, "mt-1 w-52")}>
            {Object.entries(CUSTOMER_VIEWS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold">
          Sort by
          <select name="sort" defaultValue={sort} className={cx(input, "mt-1 w-44")}>
            {Object.entries(CUSTOMER_SORTS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={cx(btn.base, btn.primary)}>
          Apply
        </button>
      </form>

      {customers.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          {total} {total === 1 ? "customer" : "customers"}
        </p>
      )}
      <div className="mt-2 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Total spent</th>
              <th className="px-4 py-3">Last purchase</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {customers.map((c) => (
              <tr key={c.id} className="align-top hover:bg-bg/60">
                <td className="px-4 py-3">
                  <Link href={`/admin/customers/${c.id}`} className="font-bold text-primary underline">
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  {c.phone}
                  {c.email && <span className="block text-xs text-muted">{c.email}</span>}
                </td>
                <td className="px-4 py-3 text-right">{c.orderCount}</td>
                <td className="px-4 py-3 text-right font-bold">{formatRM(c.spentCents)}</td>
                <td className="px-4 py-3">
                  {c.lastBoughtAt ? formatDate(c.lastBoughtAt) : <span className="text-muted">Never paid</span>}
                  {c.lastOrderNo && <span className="block text-xs text-muted">{c.lastOrderNo}</span>}
                </td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  {page > 1 ? (
                    <Link href={pageHref(1)} className="font-bold text-primary underline">
                      Back to the first page
                    </Link>
                  ) : q && view !== "all" ? (
                    <>
                      No match under “{CUSTOMER_VIEWS[view]}”.{" "}
                      <Link
                        href={`/admin/customers?${new URLSearchParams({ q, view: "all" })}`}
                        className="font-bold text-primary underline"
                      >
                        Search everyone
                      </Link>
                    </>
                  ) : q || view !== "buyers" ? (
                    "No customers match."
                  ) : (
                    "No customers yet. Everyone who pays for an order appears here."
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && customers.length > 0 && (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-sm">
          {page > 1 && (
            <Link href={pageHref(page - 1)} className="font-bold text-primary underline">
              ← Previous
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={pageHref(page + 1)} className="font-bold text-primary underline">
              Next →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
