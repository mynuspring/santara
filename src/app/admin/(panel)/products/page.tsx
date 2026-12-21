import Link from "next/link";
import { listAdminProducts } from "@/lib/admin-products";
import { formatRM } from "@/lib/money";
import { btn, cx } from "@/components/ui/styles";

export const metadata = { title: "Cakes" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [products, sp] = await Promise.all([listAdminProducts(), searchParams]);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Cakes</h1>
          <p className="mt-1 text-sm text-muted">The menu customers see. Changes show in the shop straight away.</p>
        </div>
        <Link href="/admin/products/new" className={cx(btn.base, btn.primary)}>
          Add a cake
        </Link>
      </div>
      {sp.deleted && (
        <p role="status" className="mt-4 text-sm text-leaf">
          Cake deleted.
        </p>
      )}

      <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="bg-bg text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Cake</th>
              <th className="px-4 py-3">Full box</th>
              <th className="px-4 py-3">Half box</th>
              <th className="px-4 py-3">In shop</th>
              <th className="px-4 py-3">
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {products.map((p) => {
              const full = p.variants.find((v) => v.size === "full");
              const half = p.variants.find((v) => v.size === "half");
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
                  <td className="px-4 py-3">{full?.isActive ? formatRM(full.priceCents) : <span className="text-muted">Not sold</span>}</td>
                  <td className="px-4 py-3">{half?.isActive ? formatRM(half.priceCents) : <span className="text-muted">Not sold</span>}</td>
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
                  No cakes yet. Add your first one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
