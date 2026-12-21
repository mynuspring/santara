import Link from "next/link";
import { btn, cx } from "@/components/ui/styles";

const LINKS = [
  { href: "/#menu", label: "Menu" },
  { href: "/#occasions", label: "Occasions" },
  { href: "/#how", label: "How it works" },
  { href: "/pick-up", label: "Pick-up" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between rounded-full border border-line/80 bg-bg/80 pl-5 pr-2 shadow-[0_6px_24px_rgb(43_29_20/8%)] backdrop-blur-md">
        <Link href="/" className="flex items-center gap-2" aria-label="Santara Bakehouse home">
          <BananaMark className="size-6 text-accent" />
          <span className="font-display text-xl font-semibold text-ink">Santara</span>
          <span className="hidden text-[10px] font-bold uppercase tracking-[0.25em] text-primary sm:inline">
            Bakehouse
          </span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-full px-3 py-2 text-sm font-medium text-ink/80 hover:bg-ink/5 hover:text-ink">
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
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" className="group-open:hidden" />
                <path d="M6 6l12 12M18 6L6 18" className="hidden group-open:block" />
              </svg>
            </summary>
            <nav
              aria-label="Mobile"
              className="absolute right-0 top-12 w-56 rounded-[var(--radius-card)] border border-line bg-surface p-2 shadow-[var(--shadow-card)]"
            >
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-2.5 text-[15px] font-medium hover:bg-bg">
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

/** Small banana glyph used as the wordmark's icon until the real logo arrives. */
export function BananaMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M6 9c-1 9 5 17 15 17 3 0 5-1 6-2-9 0-15-6-17-15 0-1-1-2-2-2s-2 1-2 2z"
        fill="currentColor"
      />
      <path d="M8 7l-1-3h3z" fill="#7a3e1d" />
      <path d="M27 24c1 0 2-.5 2-1.5" stroke="#7a3e1d" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
