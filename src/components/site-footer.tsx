import Link from "next/link";
import { OUTLET } from "@/lib/outlet";

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-ink text-[#f6ead9]">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-12 sm:grid-cols-3 lg:px-6">
        <div>
          <p className="font-display text-2xl">Santara Bakehouse</p>
          <p className="mt-2 max-w-xs text-sm text-[#f6ead9]/75">
            Banana cakes baked to order, collected fresh from our Kuala Lumpur kitchen.
          </p>
        </div>
        <div className="text-sm">
          <p className="font-bold uppercase tracking-widest text-accent">Pick-up</p>
          <address className="mt-2 not-italic text-[#f6ead9]/85">
            {OUTLET.addressLines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </address>
          <p className="mt-2 text-[#f6ead9]/85">{OUTLET.hoursText}</p>
        </div>
        <div className="text-sm">
          <p className="font-bold uppercase tracking-widest text-accent">Order</p>
          <ul className="mt-2 space-y-1 text-[#f6ead9]/85">
            <li>
              <Link href="/order" className="hover:underline">
                Pick your bake day
              </Link>
            </li>
            <li>
              <Link href="/pick-up" className="hover:underline">
                Pick-up and riders
              </Link>
            </li>
          </ul>
          <p className="mt-4 text-xs text-[#f6ead9]/60">
            Secure payment by HitPay: FPX, cards, DuitNow QR, e-wallets.
          </p>
        </div>
      </div>
    </footer>
  );
}
