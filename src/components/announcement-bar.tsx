import { connection } from "next/server";
import { listBakeDays } from "@/lib/bake-days";
import { formatBakeDate, formatDateTime } from "@/lib/time";
import { getPublicSchedule } from "@/lib/bake-defaults";
import { openingText } from "@/lib/schedule";

/** Thin looping ribbon above the header with the next bake day and the pick-up basics. */
export async function AnnouncementBar() {
  // Live data: never bake this into a static page at build time.
  await connection();
  let next: { date: string; cutoffAt: string } | null = null;
  try {
    next = (await listBakeDays(30)).find((d) => d.isOrderable) ?? null;
  } catch (err) {
    console.error(err);
  }

  const schedule = await getPublicSchedule();
  const items = [
    next ? `Next bake day: ${formatBakeDate(next.date)}` : "New bake days open soon",
    next ? `Orders close ${formatDateTime(next.cutoffAt)}` : "Baked fresh to order",
    `Pick-up ${openingText(schedule)}`,
    "Riders welcome: send your Lalamove or Grab",
  ];

  return (
    <div className="ribbon overflow-hidden bg-ink text-[11px] font-medium uppercase tracking-[0.18em] text-[#f6ead9]/85">
      {/* Screen readers get the list once, not the visual loop. */}
      <ul className="sr-only">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <div aria-hidden="true" className="ribbon-track flex w-max py-2.5">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0">
            {[...items, ...items].map((t, i) => (
              <span key={i} className="flex items-center gap-10 px-5 whitespace-nowrap">
                {t}
                <span className="size-1 rounded-full bg-accent" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
