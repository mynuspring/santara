import Link from "next/link";
import { loadCatalog } from "@/lib/catalog";
import { listBakeDays, type BakeDay } from "@/lib/bake-days";
import type { CatalogProduct } from "@/lib/pricing";
import { formatRM } from "@/lib/money";
import { formatBakeDate, formatDateTime } from "@/lib/time";
import { OUTLET } from "@/lib/outlet";
import { ProductArt } from "@/components/product-art";
import { btn, card, cx } from "@/components/ui/styles";

export const dynamic = "force-dynamic";

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch (err) {
    console.error(err);
    return fallback;
  }
}

export default async function Home() {
  const [products, days] = await Promise.all([
    safe<CatalogProduct[]>(loadCatalog(), []),
    safe<BakeDay[]>(listBakeDays(30), []),
  ]);
  const openDays = days.filter((d) => d.isOrderable).slice(0, 3);

  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 pb-12 pt-10 lg:grid-cols-12 lg:px-6 lg:pt-16">
        <div className="lg:col-span-7">
          <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-bold uppercase tracking-widest text-ink">
            Baked to order · Kuala Lumpur
          </p>
          <h1 className="mt-5 text-4xl leading-[1.05] sm:text-5xl lg:text-[56px]">
            Banana cake, baked the morning you collect it.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Pick a bake day, choose your cakes and pay online. Collect from our outlet on Jalan Balai Polis,
            Friday to Sunday, or send your own rider.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/order" className={cx(btn.base, btn.primary, "min-h-12 px-7 text-base")}>
              Choose your bake day
            </Link>
            <Link href="/#menu" className={cx(btn.base, btn.secondary, "min-h-12 px-7 text-base")}>
              See the menu
            </Link>
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className={cx(card, "overflow-hidden p-0")}>
            <ProductArt slug="classic-banana" className="h-auto w-full" />
            <div className="p-5">
              <h2 className="text-xl">Next bake days</h2>
              {openDays.length === 0 ? (
                <p className="mt-2 text-sm text-muted">New bake days open soon. Check back shortly.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {openDays.map((d) => (
                    <li key={d.id} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="font-bold">{formatBakeDate(d.date)}</span>
                      <span className="text-muted">Order by {formatDateTime(d.cutoffAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-line bg-surface/60">
        <ol className="mx-auto grid max-w-[1200px] gap-6 px-4 py-10 sm:grid-cols-3 lg:px-6">
          {[
            ["Pick a bake day", "We bake on Fridays, Saturdays and Sundays. Orders close at 11:59pm the night before."],
            ["Choose your cakes", "Full or half boxes, cut how you like. Pay securely by FPX, card or e-wallet."],
            ["Collect it fresh", `From ${OUTLET.name}, 10am to 5pm on your bake day. Riders welcome.`],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-4">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-display text-lg text-white"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="text-lg">{title}</h3>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Menu */}
      <section id="menu" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-14 lg:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl lg:text-4xl">The menu</h2>
            <p className="mt-2 text-muted">Full box 8 x 8 in, half box 4 x 8 in.</p>
          </div>
          <Link href="/order" className={cx(btn.base, btn.primary)}>
            Start an order
          </Link>
        </div>
        {products.length === 0 ? (
          <p className="mt-8 text-muted">The menu is being updated. Please check back soon.</p>
        ) : (
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <li key={p.id} className={cx(card, "flex flex-col overflow-hidden")}>
                <ProductArt slug={p.slug} imageUrl={p.imageUrl} className="h-auto w-full" />
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-xl">{p.name}</h3>
                  <p className="mt-1 text-sm text-muted">{p.shortDesc}</p>
                  <dl className="mt-4 space-y-1 text-sm">
                    {p.variants.map((v) => (
                      <div key={v.id} className="flex justify-between">
                        <dt>{v.label}</dt>
                        <dd className="font-bold">{formatRM(v.priceCents)}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-4 text-xs text-muted">Contains: {p.allergens.join(", ")}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Pick-up */}
      <section className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className={cx(card, "grid gap-6 bg-leaf-soft p-6 sm:grid-cols-2 lg:p-10")}>
          <div>
            <h2 className="text-3xl">Collect from our outlet</h2>
            <p className="mt-3 text-muted">
              We don&apos;t deliver, but your rider can collect. Book a Lalamove or Grab to pick up for you and
              give them your order number.
            </p>
          </div>
          <div className="text-sm">
            <address className="not-italic">
              <strong className="block text-base">{OUTLET.name}</strong>
              {OUTLET.address}
            </address>
            <p className="mt-2">{OUTLET.hoursText}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className={cx(btn.base, btn.secondary)}>
                Open in Maps
              </a>
              <Link href="/pick-up" className={cx(btn.base, btn.ghost)}>
                Pick-up details
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
