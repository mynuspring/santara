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

/** Honest availability label from live remaining capacity. */
function availability(d: BakeDay): { label: string; tone: string; pct: number } {
  const pct = d.capacityUnits > 0 ? Math.max(0, Math.min(1, d.remainingUnits / d.capacityUnits)) : 0;
  if (pct <= 0.15) return { label: "Last few", tone: "bg-danger", pct };
  if (pct <= 0.5) return { label: "Filling up", tone: "bg-accent", pct };
  return { label: "Plenty left", tone: "bg-leaf", pct };
}

const OCCASIONS = [
  {
    title: "Weekend tea",
    body: "A half box for the family, sliced and ready for the teapot.",
    bg: "bg-accent-soft",
    art: "classic-banana",
  },
  {
    title: "Office pantry",
    body: "Full boxes cut into squares, easy to share round the team.",
    bg: "bg-leaf-soft",
    art: "walnut-banana",
  },
  {
    title: "Visiting & gifting",
    body: "Turning up at someone's door? A warm box always says thank you.",
    bg: "bg-[#f2dccb]",
    art: "chocolate-banana",
  },
  {
    title: "Festive open house",
    body: "Order ahead for Raya, CNY or Christmas and collect on the day.",
    bg: "bg-[#f7e1c7]",
    art: "classic-banana",
  },
];

const FAQ_TEASER: [string, string][] = [
  ["Do you deliver?", "No, we're pick-up only. If you can't come, book your own Lalamove or Grab and give the rider your order number."],
  ["When do orders close?", "At 11:59pm the night before each bake day, or earlier if the day sells out."],
  ["How do I pay?", "Online when you order: FPX, cards, DuitNow QR and e-wallets through HitPay."],
];

export default async function Home() {
  const [products, days] = await Promise.all([
    safe<CatalogProduct[]>(loadCatalog(), []),
    safe<BakeDay[]>(listBakeDays(30), []),
  ]);
  const openDays = days.filter((d) => d.isOrderable).slice(0, 3);

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="grain pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-4 pb-16 pt-12 lg:grid-cols-12 lg:px-6 lg:pb-24 lg:pt-20">
          <div className="lg:col-span-6">
            <p className="rise inline-flex items-center gap-2 rounded-full border border-primary/20 bg-surface/70 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] text-primary">
              <span className="size-1.5 rounded-full bg-leaf" /> Baked to order · Kuala Lumpur
            </p>
            <h1 className="rise mt-6 text-[44px] leading-[0.98] sm:text-6xl lg:text-[76px]" style={{ ["--d" as string]: "80ms" }}>
              Banana cake, <em className="font-medium text-primary">baked</em> the morning you collect it.
            </h1>
            <p className="rise mt-6 max-w-lg text-lg text-muted" style={{ ["--d" as string]: "160ms" }}>
              Choose a bake day, pick your cakes and pay online. Collect warm from Jalan Balai Polis, Friday to
              Sunday, or send your own rider.
            </p>
            <div className="rise mt-8 flex flex-wrap gap-3" style={{ ["--d" as string]: "240ms" }}>
              <Link href="/order" className={cx(btn.base, btn.primary, "min-h-13 px-8 text-base")}>
                Choose your bake day
                <Arrow />
              </Link>
              <Link href="/#menu" className={cx(btn.base, btn.secondary, "min-h-13 px-8 text-base")}>
                See the menu
              </Link>
            </div>
            <dl className="rise mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6" style={{ ["--d" as string]: "320ms" }}>
              {[
                ["Fri–Sun", "Bake days"],
                ["10am–5pm", "Pick-up"],
                ["Order ahead", "Closes 11:59pm the night before"],
              ].map(([v, k]) => (
                <div key={k}>
                  <dt className="sr-only">{k}</dt>
                  <dd className="font-display text-xl text-ink">{v}</dd>
                  <dd className="mt-0.5 text-xs leading-snug text-muted">{k}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Cake + live bake-day tickets */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-[520px]">
              <div className="overflow-hidden rounded-[48%_52%_44%_56%/56%_44%_56%_44%] shadow-[0_30px_60px_rgb(122_62_29/18%)]">
                <ProductArt slug="classic-banana" imageUrl={products[0]?.imageUrl} className="aspect-square h-full w-full object-cover" />
              </div>
              <Stamp id="stamp-hero" className="absolute -left-4 -top-4 size-28 sm:-left-8 sm:size-32" />

              <div className={cx(card, "relative -mt-16 ml-auto w-[88%] rotate-[-1.5deg] p-5 sm:w-[78%]")}>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg">Next bake days</h2>
                  <Link href="/order" className="text-sm font-bold text-primary hover:underline">
                    Book one
                  </Link>
                </div>
                {openDays.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">New bake days open soon. Check back shortly.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {openDays.map((d) => {
                      const a = availability(d);
                      return (
                        <li key={d.id}>
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-bold">{formatBakeDate(d.date)}</span>
                            <span className="text-xs font-semibold text-muted">{a.label}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                            <div className={cx("h-full rounded-full", a.tone)} style={{ width: `${Math.max(6, a.pct * 100)}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-muted">Order by {formatDateTime(d.cutoffAt)}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Menu ---------- */}
      <section id="menu" className="mx-auto max-w-[1200px] scroll-mt-24 px-4 py-16 lg:px-6 lg:py-24">
        <SectionHead
          eyebrow="The menu"
          title={
            <>
              Banana cake, <em className="font-medium text-primary">done properly</em>
            </>
          }
          body="Full box 8 x 8 in, half box 4 x 8 in. Cut how you like."
          action={
            <Link href="/order" className={cx(btn.base, btn.primary)}>
              Start an order <Arrow />
            </Link>
          }
        />
        {products.length === 0 ? (
          <p className="mt-10 text-muted">The menu is being updated. Please check back soon.</p>
        ) : (
          <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => {
              const from = Math.min(...p.variants.map((v) => v.priceCents));
              return (
                <li key={p.id} className="group flex flex-col">
                  <Link href="/order" className="block overflow-hidden rounded-[var(--radius-sheet)] bg-surface">
                    <ProductArt
                      slug={p.slug}
                      imageUrl={p.imageUrl}
                      className="aspect-[4/3] h-auto w-full transition duration-500 group-hover:scale-[1.04]"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col px-1 pt-5">
                    <div className="flex items-start justify-between gap-4">
                      <h3 className="text-2xl">{p.name}</h3>
                      {Number.isFinite(from) && (
                        <p className="shrink-0 pt-1 text-sm text-muted">
                          from <span className="font-bold text-ink">{formatRM(from)}</span>
                        </p>
                      )}
                    </div>
                    <p className="mt-1.5 text-[15px] text-muted">{p.shortDesc}</p>
                    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Sizes">
                      {p.variants.map((v) => (
                        <li key={v.id} className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold">
                          {v.label} · {formatRM(v.priceCents)}
                        </li>
                      ))}
                    </ul>
                    {p.allergens.length > 0 && (
                      <p className="mt-3 text-xs text-muted">Contains: {p.allergens.join(", ")}</p>
                    )}
                    <Link
                      href="/order"
                      className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-bold text-primary hover:gap-2.5 transition-all"
                    >
                      Order this cake <Arrow />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---------- Occasions ---------- */}
      <section id="occasions" className="scroll-mt-24 bg-surface/70 py-16 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
          <SectionHead
            eyebrow="Made for"
            title={
              <>
                Every <em className="font-medium text-primary">kind</em> of get-together
              </>
            }
            body="Not sure how much to get? Start from the moment you're baking for."
          />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {OCCASIONS.map((o) => (
              <li key={o.title}>
                <Link
                  href="/order"
                  className={cx(
                    "liner-top group flex h-full flex-col overflow-hidden rounded-b-[var(--radius-sheet)] pt-5 transition hover:-translate-y-1",
                    o.bg,
                  )}
                >
                  <div className="mx-5 overflow-hidden rounded-[var(--radius-card)]">
                    <ProductArt slug={o.art} className="aspect-[5/4] h-auto w-full transition duration-500 group-hover:scale-105" />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-xl">{o.title}</h3>
                    <p className="mt-1.5 text-sm text-ink/70">{o.body}</p>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-bold text-primary">
                      Plan an order <Arrow />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how" className="mx-auto max-w-[1200px] scroll-mt-24 px-4 py-16 lg:px-6 lg:py-24">
        <SectionHead eyebrow="How it works" title="Three steps to a fresh box" />
        <ol className="mt-10 grid gap-10 sm:grid-cols-3">
          {[
            ["Pick a bake day", "We bake Fridays, Saturdays and Sundays. Orders close at 11:59pm the night before."],
            ["Choose your cakes", "Full or half boxes, cut how you like. Pay securely by FPX, card or e-wallet."],
            ["Collect it fresh", `From ${OUTLET.name}, 10am to 5pm on your bake day. Riders welcome.`],
          ].map(([title, body], i) => (
            <li key={title} className="relative border-t-2 border-ink pt-6">
              <span
                aria-hidden="true"
                className="font-display text-7xl leading-none text-transparent [-webkit-text-stroke:1.5px_var(--color-primary)]"
              >
                0{i + 1}
              </span>
              <h3 className="mt-4 text-2xl">{title}</h3>
              <p className="mt-2 text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Why baked to order ---------- */}
      <section className="px-3 sm:px-4">
        <div className="relative mx-auto grid max-w-[1240px] overflow-hidden rounded-[32px] bg-primary text-[#fbefdc] lg:grid-cols-2">
          <div aria-hidden="true" className="grain pointer-events-none absolute inset-0 opacity-30 mix-blend-overlay" />
          <div className="relative p-8 sm:p-12 lg:p-16">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Why baked to order</p>
            <h2 className="mt-4 text-4xl leading-tight text-white lg:text-5xl">
              Nothing waits on a shelf. <em className="font-medium text-accent">It waits for you.</em>
            </h2>
            <ul className="mt-8 space-y-5">
              {[
                ["Baked on your day", "Your cakes go in the oven on the bake day you choose, not days before."],
                ["Small, capped batches", "We limit how much we bake each day so every loaf gets the same care."],
                ["Ready when you arrive", "Boxed and labelled with your order number for a quick hand-over."],
              ].map(([t, b]) => (
                <li key={t} className="flex gap-4">
                  <span aria-hidden="true" className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
                    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M3 8.5l3 3 7-7" />
                    </svg>
                  </span>
                  <div>
                    <p className="font-bold text-white">{t}</p>
                    <p className="text-sm text-[#fbefdc]/80">{b}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative min-h-[280px]">
            <ProductArt slug="chocolate-banana" className="absolute inset-0 h-full w-full object-cover" />
          </div>
        </div>
      </section>

      {/* ---------- Pick-up + FAQ ---------- */}
      <section className="mx-auto grid max-w-[1200px] gap-10 px-4 py-16 lg:grid-cols-2 lg:px-6 lg:py-24">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Pick-up only</p>
          <h2 className="mt-3 text-4xl">Collect from our outlet</h2>
          <p className="mt-4 text-muted">
            We don&apos;t deliver, but your rider can collect. Book a Lalamove or Grab to pick up for you and give
            them your order number.
          </p>
          <div className={cx(card, "mt-6 p-6")}>
            <address className="not-italic">
              <strong className="block font-display text-xl">{OUTLET.name}</strong>
              <span className="mt-1 block text-muted">{OUTLET.address}</span>
            </address>
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
              <span className="size-2 rounded-full bg-leaf" aria-hidden="true" />
              {OUTLET.hoursText}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className={cx(btn.base, btn.secondary)}>
                Open in Maps
              </a>
              <Link href="/pick-up" className={cx(btn.base, btn.ghost)}>
                Pick-up details
              </Link>
            </div>
          </div>
        </div>
        <div>
          <h2 className="text-2xl lg:mt-9">Good to know</h2>
          <div className="mt-4 divide-y divide-line border-y border-line">
            {FAQ_TEASER.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line text-primary transition group-open:rotate-45 group-open:bg-primary group-open:text-white"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 pr-10 text-muted">{a}</p>
              </details>
            ))}
          </div>
          <Link href="/pick-up" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-primary">
            More questions <Arrow />
          </Link>
        </div>
      </section>

      {/* ---------- Closing CTA ---------- */}
      <section className="mx-auto max-w-[1200px] px-4 lg:px-6">
        <div className="relative overflow-hidden rounded-[32px] bg-accent px-6 py-14 text-center sm:px-12">
          <Stamp id="stamp-cta" className="absolute -right-6 -top-6 hidden size-32 opacity-90 sm:block" />
          <h2 className="mx-auto max-w-2xl text-4xl leading-tight lg:text-5xl">
            Your next bake day is <em className="font-medium text-primary">waiting.</em>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-ink/75">Save your spot on a bake day in under two minutes.</p>
          <Link href="/order" className={cx(btn.base, btn.primary, "mt-7 min-h-13 px-8 text-base")}>
            Choose your bake day <Arrow />
          </Link>
        </div>
      </section>
    </>
  );
}

function SectionHead({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string;
  title: React.ReactNode;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        <h2 className="mt-3 text-4xl leading-tight lg:text-5xl">{title}</h2>
        {body && <p className="mt-3 text-muted">{body}</p>}
      </div>
      {action}
    </div>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

/** Round "baked fresh" stamp with circular text. Decorative. */
function Stamp({ id, className = "" }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={cx("animate-[spin_30s_linear_infinite] motion-reduce:animate-none", className)} aria-hidden="true">
      <defs>
        <path id={id} d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" />
      </defs>
      <circle cx="60" cy="60" r="58" fill="#fff8ee" />
      <circle cx="60" cy="60" r="56" fill="none" stroke="#7a3e1d" strokeWidth="1" strokeDasharray="2 4" />
      <text fontSize="11.5" fontWeight="700" letterSpacing="3.2" fill="#7a3e1d" fontFamily="var(--font-sans)">
        <textPath href={`#${id}`}>BAKED FRESH · FRI · SAT · SUN ·</textPath>
      </text>
      <path d="M44 56c-1 10 6 18 17 18 3 0 5-1 6-2-10 0-16-6-18-15 0-1-1-2-2-2s-3 .5-3 1z" fill="#f2c14e" />
    </svg>
  );
}
