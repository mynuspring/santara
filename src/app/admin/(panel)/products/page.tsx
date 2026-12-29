import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { listAdminProducts } from "@/lib/admin-products";
import { formatRM } from "@/lib/money";
import { CATEGORIES, SST_PERCENT, shortLabel } from "@/lib/pricing";
import { btn, cx } from "@/components/ui/styles";

export const metadata = { title: "Menu" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireStaff(["owner"]);
  const [products, sp] = await Promise.all([listAdminProducts(), searchParams]);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Menu</h1>
          <p className="mt-1 text-sm text-muted">What customers see. Prices are before SST. Changes show in the shop straight away.</p>
        </div>
        <Link href="/admin/products/new" className={cx(btn.base, btn.primary)}>
          Add an item
        </Link>
      </div>
      {sp.deleted && (
        <p role="status" className="mt-4 text-sm text-leaf">
          Item deleted.
        </p>
      )}

      <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3">Section</th>
              <th className="px-4 py-3">Prices</th>
              <th className="px-4 py-3">SST</th>
              <th className="px-4 py-3">In shop</th>
              <th className="px-4 py-3">
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {products.map((p) => {
              const sold = p.variants.filter((v) => v.isActive);
              return (
                <tr key={p.id} className="align-middle">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
                      ) : (
                        <span aria-hidden="true" className="grid size-12 place-items-center rounded-lg bg-accent-soft text-xs text-muted">
                          No photo
                        </span>
                      )}
                      <div>
                        <p className="font-bold">{p.name}</p>
                        {p.options.length > 0 && (
                          <p className="text-xs text-muted">{p.options.map((o) => o.label).join(" / ")}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{CATEGORIES.find((c) => c.key === p.category)?.title}</td>
                  <td className="px-4 py-3">
                    {sold.map((v) => (
                      <span key={v.id} className="block">
                        {formatRM(v.priceCents)} {v.label && <span className="text-muted">{shortLabel(v.label)}</span>}
                      </span>
                    ))}
                    {sold.length === 0 && <span className="text-muted">Not sold</span>}
                  </td>
                  <td className="px-4 py-3">{p.sstApplies ? `${SST_PERCENT}%` : <span className="font-bold">No SST</span>}</td>
                  <td className="px-4 py-3">
                    {p.isActive ? (
                      <span className="rounded-full bg-leaf-soft px-2 py-0.5 text-xs font-bold text-leaf">Showing</span>
                    ) : (
                      <span className="rounded-full bg-ink/5 px-2 py-0.5 text-xs font-bold text-muted">Hidden</span>
                    )}
                    {(p.availableFrom || p.availableUntil) && (
                      <span className="block text-xs text-muted">
                        {p.availableFrom ?? "…"} to {p.availableUntil ?? "…"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/admin/products/${p.id}`} className="font-bold text-primary underline">
                      Edit<span className="sr-only"> {p.name}</span>
                    </Link>
                  </td>
                </tr>
              );
            })}
            {products.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted">
                  No items yet. Add your first one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
