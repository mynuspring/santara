import Link from "next/link";
import { OUTLET } from "@/lib/outlet";
import { BananaMark } from "@/components/site-header";

export function SiteFooter() {
  return (
    <footer className="mt-20 overflow-hidden bg-ink text-[#f6ead9]">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 pb-10 pt-14 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
        <div className="lg:col-span-2">
          <p className="flex items-center gap-2 font-display text-2xl">
            <BananaMark className="size-7 text-accent" /> Santara Bakehouse
          </p>
          <p className="mt-3 max-w-sm text-sm text-[#f6ead9]/75">
            Banana cakes baked to order, collected fresh from our Kuala Lumpur kitchen.
          </p>
          <Link
            href="/order"
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-bold text-ink transition hover:bg-accent-soft"
          >
            Order for the weekend
          </Link>
        </div>
        <div className="text-sm">
          <p className="font-bold uppercase tracking-[0.2em] text-accent">Visit</p>
          <address className="mt-3 not-italic text-[#f6ead9]/85">
            {OUTLET.addressLines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </address>
          <p className="mt-2 text-[#f6ead9]/85">{OUTLET.hoursText}</p>
          <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block underline-offset-4 hover:underline">
            Get directions
          </a>
        </div>
        <div className="text-sm">
          <p className="font-bold uppercase tracking-[0.2em] text-accent">Order</p>
          <ul className="mt-3 space-y-2 text-[#f6ead9]/85">
            <li>
              <Link href="/order" className="underline-offset-4 hover:underline">
                Pick your bake day
              </Link>
            </li>
            <li>
              <Link href="/#menu" className="underline-offset-4 hover:underline">
                The menu
              </Link>
            </li>
            <li>
              <Link href="/pick-up" className="underline-offset-4 hover:underline">
                Pick-up and riders
              </Link>
            </li>
          </ul>
          <p className="mt-4 text-xs text-[#f6ead9]/60">Secure payment by HitPay: FPX, cards, DuitNow QR, e-wallets.</p>
        </div>
      </div>
      {/* Oversized wordmark as a sign-off. */}
      <p
        aria-hidden="true"
        className="mx-auto max-w-[1200px] select-none px-4 font-display text-[22vw] leading-[0.8] text-[#f6ead9]/[0.06] lg:px-6 lg:text-[220px]"
      >
        Santara
      </p>
      <div className="border-t border-[#f6ead9]/10">
        <p className="mx-auto max-w-[1200px] px-4 py-5 text-xs text-[#f6ead9]/50 lg:px-6">
          © {new Date().getFullYear()} Santara Bakehouse
        </p>
      </div>
    </footer>
  );
}
