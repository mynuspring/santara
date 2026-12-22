import Link from "next/link";
import { OUTLET } from "@/lib/outlet";

export function SiteFooter() {
  return (
    <footer className="overflow-hidden border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1120px] gap-10 px-5 pb-8 pt-16 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="lg:col-span-2">
          <p className="font-display text-2xl">Santara Bakehouse</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            Banana loaves and local bakes, made to order, collected fresh from our Kuala Lumpur kitchen.
          </p>
        </div>
        <div className="text-sm">
          <p className="eyebrow">Visit</p>
          <address className="mt-4 not-italic leading-relaxed">
            {OUTLET.addressLines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
            <span className="block text-muted">{OUTLET.hoursText}</span>
          </address>
          <a href={OUTLET.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline decoration-line underline-offset-4 hover:decoration-ink">
            Get directions
          </a>
        </div>
        <div className="text-sm">
          <p className="eyebrow">Order</p>
          <ul className="mt-4 space-y-2">
            {[
              ["/order", "Pick your bake day"],
              ["/#story", "Our story"],
              ["/pick-up", "Pick-up and riders"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="hover:underline hover:underline-offset-4">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs leading-relaxed text-muted">Secure payment by HitPay: FPX, cards, DuitNow QR, e-wallets.</p>
        </div>
      </div>
      {/* Oversized wordmark as a quiet sign-off. */}
      <p
        aria-hidden="true"
        className="mx-auto max-w-[1120px] select-none px-5 font-display text-[24vw] leading-[0.78] tracking-[-0.04em] text-ink/[0.05] lg:px-8 lg:text-[240px]"
      >
        Santara
      </p>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1120px] px-5 py-5 text-xs text-muted lg:px-8">© {new Date().getFullYear()} Santara Bakehouse</p>
      </div>
    </footer>
  );
}
