import Link from "next/link";
import { btn, cx } from "@/components/ui/styles";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 lg:px-6">
        <Link href="/" className="flex items-baseline gap-2" aria-label="Santara Bakehouse home">
          <span className="font-display text-2xl font-semibold text-ink">Santara</span>
          <span className="hidden text-xs font-bold uppercase tracking-[0.2em] text-primary sm:inline">Bakehouse</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-3">
          <Link href="/#menu" className="hidden rounded-full px-3 py-2 text-sm font-medium hover:bg-ink/5 sm:block">
            Menu
          </Link>
          <Link href="/pick-up" className="rounded-full px-3 py-2 text-sm font-medium hover:bg-ink/5">
            Pick-up
          </Link>
          <Link href="/order" className={cx(btn.base, btn.primary, "min-h-10 px-5 text-sm")}>
            Order now
          </Link>
        </nav>
      </div>
    </header>
  );
}
