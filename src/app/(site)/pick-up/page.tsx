import type { Metadata } from "next";
import Link from "next/link";
import { OUTLET } from "@/lib/outlet";
import { getPublicSchedule } from "@/lib/bake-defaults";
import { cutoffText, openingText, type BakeDefaults } from "@/lib/schedule";
import { btn, card, cx } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Pick-up and riders",
  description: "Collect your Santara order in Kuala Lumpur or send a rider.",
};

const faq = (s: BakeDefaults): [string, string][] => [
  ["Do you deliver?", "No. Every order is collected from our outlet. If you can't come, book your own Lalamove or Grab rider to collect for you."],
  ["What does my rider need?", "Your order number (it starts with SNT). The rider shows it at the counter and we hand over the box."],
  ["When can I collect?", `On the bake day you chose, at the pick-up time on your order. We are usually open ${openingText(s).replace("Every", "every")}.`],
  ["Can someone else collect?", "Yes. Just give them your order number to show at the counter."],
  ["When do orders close?", `Usually at ${cutoffText(s)}, or earlier if the day sells out. The order page shows the cut-off for each day.`],
];

export default async function PickUpPage() {
  const schedule = await getPublicSchedule();
  return (
    <div className="mx-auto max-w-[900px] px-4 py-12 lg:px-6">
      <h1 className="text-4xl lg:text-5xl">Pick-up and riders</h1>
      <p className="mt-4 text-lg text-muted">
        Santara is pick-up only. Collect your order fresh on your bake day, or send a rider.
      </p>

      <div className={cx(card, "mt-8 p-6")}>
        <h2 className="text-2xl">{OUTLET.name}</h2>
        <address className="mt-2 not-italic">{OUTLET.address}</address>
        <p className="mt-1">{openingText(schedule)}. Hours can differ on special days.</p>
        {OUTLET.phone && <p className="mt-1">Phone: {OUTLET.phone}</p>}
        <div className="mt-5 flex flex-wrap gap-3">
          <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className={cx(btn.base, btn.secondary)}>
            Open in Maps
          </a>
          <Link href="/order" className={cx(btn.base, btn.primary)}>
            Order now
          </Link>
        </div>
      </div>

      <h2 className="mt-12 text-2xl">Questions</h2>
      <div className="mt-4 divide-y divide-line border-y border-line">
        {faq(schedule).map(([q, a]) => (
          <details key={q} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between font-bold">
              {q}
              <span aria-hidden="true" className="text-primary transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-muted">{a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
