import type { Metadata } from "next";
import Link from "next/link";
import { OUTLET } from "@/lib/outlet";
import { btn, card, cx } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Pick-up and riders",
  description: "Collect your Santara banana cakes in Kuala Lumpur, Friday to Sunday 10am to 5pm, or send a rider.",
};

const FAQ = [
  ["Do you deliver?", "No. Every order is collected from our outlet. If you can't come, book your own Lalamove or Grab rider to collect for you."],
  ["What does my rider need?", "Your order number (it starts with SNT). The rider shows it at the counter and we hand over the box."],
  ["When can I collect?", "On the bake day you chose, between 10am and 5pm. We are open Friday to Sunday only."],
  ["Can someone else collect?", "Yes. Add their name and phone number when you order, or just give them your order number."],
  ["When do orders close?", "At 11:59pm the night before each bake day, or earlier if the day sells out."],
];

export default function PickUpPage() {
  return (
    <div className="mx-auto max-w-[900px] px-4 py-12 lg:px-6">
      <h1 className="text-4xl lg:text-5xl">Pick-up and riders</h1>
      <p className="mt-4 text-lg text-muted">
        Santara is pick-up only. Collect your cakes fresh on your bake day, or send a rider.
      </p>

      <div className={cx(card, "mt-8 p-6")}>
        <h2 className="text-2xl">{OUTLET.name}</h2>
        <address className="mt-2 not-italic">{OUTLET.address}</address>
        <p className="mt-1">{OUTLET.hoursText}. Closed Monday to Thursday.</p>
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
        {FAQ.map(([q, a]) => (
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
