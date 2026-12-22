"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/styles";

const LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/collect", label: "Pick-up day" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/bake-days", label: "Bake days" },
  { href: "/admin/products", label: "Cakes" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-wrap gap-1">
      {LINKS.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "rounded-full px-3 py-1.5 text-sm font-medium",
              active ? "bg-ink text-white" : "hover:bg-ink/5",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
