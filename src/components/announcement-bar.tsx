import { connection } from "next/server";
import { listBakeDays } from "@/lib/bake-days";
import { formatBakeDate, formatDateTime } from "@/lib/time";
import { OUTLET } from "@/lib/outlet";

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

  const items = [
    next ? `Next bake day: ${formatBakeDate(next.date)}` : "New bake days open soon",
    next ? `Orders close ${formatDateTime(next.cutoffAt)}` : "Baked fresh to order",
    `Pick-up ${OUTLET.hoursText}`,
    "Riders welcome: send your Lalamove or Grab",
  ];

  return (
    <div className="ribbon overflow-hidden bg-primary text-[13px] font-semibold text-accent-soft">
      {/* Screen readers get the list once, not the visual loop. */}
      <ul className="sr-only">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <div aria-hidden="true" className="ribbon-track flex w-max py-2">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0">
            {[...items, ...items].map((t, i) => (
              <span key={i} className="flex items-center gap-6 px-3 whitespace-nowrap">
                {t}
                <svg viewBox="0 0 12 12" className="size-2.5 text-accent" fill="currentColor">
                  <path d="M6 0l1.6 4.4L12 6l-4.4 1.6L6 12 4.4 7.6 0 6l4.4-1.6z" />
                </svg>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
