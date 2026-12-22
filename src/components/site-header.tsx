import Link from "next/link";
import { btn, cx } from "@/components/ui/styles";

const LINKS = [
  { href: "/#story", label: "Our story" },
  { href: "/#how", label: "How it works" },
  { href: "/pick-up", label: "Pick-up" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-5 lg:px-8">
        <Link href="/" className="flex items-baseline gap-2.5" aria-label="Santara Bakehouse home">
          <span className="font-display text-[22px] tracking-[-0.02em] text-ink">Santara</span>
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.28em] text-muted sm:inline">Bakehouse</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="text-sm text-ink/70 transition hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <Link href="/order" className={cx(btn.base, btn.primary, "min-h-10 px-5 text-sm")}>
            Order now
          </Link>
          {/* Mobile menu: no JS needed. */}
          <details className="group relative md:hidden">
            <summary
              className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full hover:bg-ink/5 [&::-webkit-details-marker]:hidden"
              aria-label="Menu"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M4 9h16M4 15h16" className="group-open:hidden" />
                <path d="M6 6l12 12M18 6L6 18" className="hidden group-open:block" />
              </svg>
            </summary>
            <nav
              aria-label="Mobile"
              className="absolute right-0 top-12 w-52 rounded-[14px] border border-line bg-surface p-2 shadow-[0_12px_32px_rgb(43_29_20/8%)]"
            >
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-2.5 text-[15px] hover:bg-bg">
                  {l.label}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
