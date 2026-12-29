import Link from "next/link";
import { loadCatalog } from "@/lib/catalog";
import { listBakeDays, type BakeDay } from "@/lib/bake-days";
import type { CatalogProduct } from "@/lib/pricing";
import { formatBakeDate, formatDateTime, formatHours } from "@/lib/time";
import { OUTLET } from "@/lib/outlet";
import { getPublicSchedule } from "@/lib/bake-defaults";
import { cutoffText, openingText, weekdayText, type BakeDefaults } from "@/lib/schedule";
import { ProductArt } from "@/components/product-art";
import { FlavourArt, type Flavour } from "@/components/flavour-art";
import { btn, cx } from "@/components/ui/styles";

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
function availability(d: BakeDay): { label: string; dot: string } {
  const pct = d.capacityUnits > 0 ? d.remainingUnits / d.capacityUnits : 0;
  if (pct <= 0.15) return { label: "Last few", dot: "bg-danger" };
  if (pct <= 0.5) return { label: "Filling up", dot: "bg-accent" };
  return { label: "Available", dot: "bg-leaf" };
}

/** Ingredients, not items: the menu and prices live on /order, after a bake day is picked. */
const FLAVOURS: { key: Flavour; name: string; body: string }[] = [
  { key: "banana", name: "Banana", body: "Ripe, soft and sweet. It is where our loaves begin." },
  { key: "pandan", name: "Pandan", body: "The green leaf that scents so many Malaysian kitchens." },
  { key: "cempedak", name: "Cempedak", body: "Jackfruit's bolder cousin: golden, honeyed and impossible to ignore." },
  { key: "gula-melaka", name: "Gula melaka", body: "Dark palm sugar with a smoky, caramel depth." },
];

const faqTeaser = (s: BakeDefaults): [string, string][] => [
  ["Do you deliver?", "No, we're pick-up only. If you can't come, book your own Lalamove or Grab and give the rider your order number."],
  ["When do orders close?", `Usually at ${cutoffText(s)}, or earlier if the day sells out. The order page shows the cut-off for each day.`],
  ["How do I pay?", "Online when you order: FPX, cards, DuitNow QR and e-wallets through HitPay."],
];

const wrap = "mx-auto max-w-[1120px] px-5 lg:px-8";

export default async function Home() {
  const [products, days, schedule] = await Promise.all([
    safe<CatalogProduct[]>(loadCatalog(), []),
    safe<BakeDay[]>(listBakeDays(30), []),
    getPublicSchedule(),
  ]);
  const openDays = days.filter((d) => d.isOrderable).slice(0, 3);

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className={cx(wrap, "grid items-end gap-12 pb-20 pt-14 lg:grid-cols-12 lg:gap-16 lg:pb-28 lg:pt-24")}>
        <div className="lg:col-span-7">
          <p className="rise eyebrow">Baked to order · Kuala Lumpur</p>
          <h1
            className="rise mt-6 text-[44px] leading-[1.04] sm:text-[58px] lg:text-[72px]"
            style={{ ["--d" as string]: "80ms" }}
          >
            Banana loaves, <em>baked</em> the morning you collect them.
          </h1>
          <p className="rise mt-7 max-w-md text-[17px] leading-relaxed text-muted" style={{ ["--d" as string]: "160ms" }}>
            Santara is a bakehouse on Jalan Balai Polis, baking with the flavours Malaysia calls home.
            Every loaf is made for the person who ordered it.
          </p>
          <div className="rise mt-9 flex flex-wrap items-center gap-6" style={{ ["--d" as string]: "240ms" }}>
            <Link href="/order" className={cx(btn.base, btn.primary, "min-h-12 px-8")}>
              Choose your bake day
            </Link>
            <Link href="/#story" className="text-[15px] font-medium underline decoration-line underline-offset-[6px] hover:decoration-ink">
              Read our story
            </Link>
          </div>
        </div>

        <div className="rise lg:col-span-5" style={{ ["--d" as string]: "200ms" }}>
          <div className="overflow-hidden rounded-[20px]">
            <ProductArt slug={products[0]?.slug ?? "banana-butter-loaf"} imageUrl={products[0]?.imageUrl} className="aspect-[4/5] h-full w-full object-cover" />
          </div>
        </div>
      </section>

      {/* ---------- Our story ---------- */}
      <section id="story" className="scroll-mt-16 lg:scroll-mt-20 bg-ink text-bg" aria-labelledby="story-heading">
        <div className={cx(wrap, "grid gap-10 py-24 lg:grid-cols-12 lg:gap-16 lg:py-36")}>
          <h2 id="story-heading" className="text-4xl leading-[1.08] lg:col-span-7 lg:text-[60px]">
            Familiar flavours, given the time they deserve.
          </h2>
          <div className="space-y-5 text-[17px] leading-relaxed text-bg/80 lg:col-span-5 lg:pt-3">
            <p>
              Some tastes need no introduction here. Banana cake at tea time. The smell of pandan from the kitchen.
              Gula melaka, melting slowly.
            </p>
            <p>
              We bake them into loaves, buns and small treats, then keep the rest simple. You choose the day. We bake your
              loaf that morning. You take it home fresh.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Flavours ---------- */}
      <section className={cx(wrap, "py-24 lg:py-32")} aria-labelledby="flavours-heading">
        <h2 id="flavours-heading" className="max-w-2xl text-4xl leading-[1.1] lg:text-5xl">
          What our kitchen smells like
        </h2>
        <ul className="mt-12 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
          {FLAVOURS.map((f) => (
            <li key={f.key}>
              <FlavourArt flavour={f.key} className="aspect-[4/3] w-full rounded-[16px] sm:aspect-[3/4]" />
              <h3 className="mt-5 text-[26px] leading-tight">{f.name}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- Why baked to order ---------- */}
      <section className={cx(wrap, "grid gap-12 pb-24 lg:grid-cols-12 lg:gap-16 lg:pb-32 lg:pt-0")}>
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-[20px]">
            <ProductArt slug="chocolate-banana-loaf" className="aspect-square h-auto w-full object-cover" />
          </div>
        </div>
        <div className="self-center lg:col-span-7">
          <p className="eyebrow">Why baked to order</p>
          <h2 className="mt-4 text-4xl leading-[1.1] lg:text-5xl">
            Nothing waits on a shelf. <em>It waits for you.</em>
          </h2>
          <dl className="mt-10 divide-y divide-line border-y border-line">
            {[
              ["Baked on your day", "Your fresh bakes go in the oven on the bake day you choose, not days before."],
              ["Small, capped batches", "We limit how much we bake each day so every loaf gets the same care."],
              ["Ready when you arrive", "Boxed and labelled with your order number for a quick hand-over."],
            ].map(([t, b]) => (
              <div key={t} className="grid gap-1 py-5 sm:grid-cols-[200px_1fr] sm:gap-6">
                <dt className="font-medium">{t}</dt>
                <dd className="text-muted">{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how" className="scroll-mt-24 bg-surface py-24 lg:py-32">
        <div className={wrap}>
          <SectionHead eyebrow="How it works" title="Three steps to a fresh loaf" />
          <ol className="mt-14 grid gap-12 sm:grid-cols-3">
            {[
              ["Pick a bake day", `We bake ${weekdayText(schedule.weekdays).replace("Every", "every")}. Orders close at ${cutoffText(schedule)}.`],
              ["Choose your bakes", "Once you pick a day, the full menu opens. Pay securely by FPX, card or e-wallet."],
              ["Collect it fresh", `From ${OUTLET.name}, ${formatHours(schedule.pickupStart, schedule.pickupEnd)} on your bake day. Riders welcome.`],
            ].map(([title, body], i) => (
              <li key={title} className="border-t border-ink/80 pt-6">
                <span aria-hidden="true" className="text-xs tabular-nums tracking-[0.2em] text-muted">
                  0{i + 1}
                </span>
                <h3 className="mt-4 text-2xl">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Pick-up + FAQ ---------- */}
      <section className="border-t border-line">
        <div className={cx(wrap, "grid gap-14 py-24 lg:grid-cols-2 lg:gap-20 lg:py-32")}>
          <div>
            <p className="eyebrow">Pick-up only</p>
            <h2 className="mt-4 text-4xl leading-[1.1]">Collect from our outlet</h2>
            <p className="mt-5 max-w-md leading-relaxed text-muted">
              We don&apos;t deliver, but your rider can collect. Book a Lalamove or Grab and give them your order
              number.
            </p>
            <address className="mt-8 not-italic leading-relaxed">
              {OUTLET.addressLines.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
              <span className="mt-1 block text-muted">{openingText(schedule)}</span>
            </address>
            <div className="mt-6 flex flex-wrap gap-6 text-[15px] font-medium">
              <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-line underline-offset-[6px] hover:decoration-ink">
                Open in Maps
              </a>
              <Link href="/pick-up" className="underline decoration-line underline-offset-[6px] hover:decoration-ink">
                Pick-up details
              </Link>
            </div>
          </div>
          <div>
            <p className="eyebrow">Good to know</p>
            <div className="mt-6 divide-y divide-line border-y border-line">
              {faqTeaser(schedule).map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] [&::-webkit-details-marker]:hidden">
                    {q}
                    <span aria-hidden="true" className="text-xl font-light text-muted transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 pr-10 leading-relaxed text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Next bake days ---------- */}
      <section className={cx(wrap, "pb-4")} aria-labelledby="days-heading">
        <div className="grid gap-6 border-t border-line pt-8 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <h2 id="days-heading" className="eyebrow !font-sans">
              Next bake days
            </h2>
          </div>
          {openDays.length === 0 ? (
            <p className="text-muted lg:col-span-9">New bake days open soon. Check back shortly.</p>
          ) : (
            <ul className="grid gap-6 sm:grid-cols-3 lg:col-span-9">
              {openDays.map((d) => {
                const a = availability(d);
                return (
                  <li key={d.id}>
                    <Link href="/order" className="group block">
                      <p className="font-display text-2xl group-hover:text-primary">{formatBakeDate(d.date)}</p>
                      <p className="mt-1.5 flex items-center gap-2 text-sm text-muted">
                        <span className={cx("size-1.5 rounded-full", a.dot)} aria-hidden="true" />
                        {a.label} · order by {formatDateTime(d.cutoffAt)}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ---------- Closing ---------- */}
      <section className={cx(wrap, "py-24 text-center lg:py-32")}>
        <h2 className="mx-auto max-w-2xl text-4xl leading-[1.1] lg:text-[56px]">
          Your next bake day is <em>waiting.</em>
        </h2>
        <Link href="/order" className={cx(btn.base, btn.primary, "mt-10 min-h-12 px-8")}>
          Choose your bake day
        </Link>
      </section>
    </>
  );
}

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-4 text-4xl leading-[1.1] lg:text-5xl">{title}</h2>
      {body && <p className="mt-4 text-muted">{body}</p>}
    </div>
  );
}
