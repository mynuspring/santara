import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { ROLES } from "@/lib/roles";
import { AdminNav } from "@/components/admin/nav";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  return (
    <div className="flex min-h-screen flex-col bg-[#faf5ec] print:min-h-0 print:bg-white">
      <header className="border-b border-line bg-surface print:hidden">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-3">
            <Logo className="h-10" alt="Santara" /> <span className="font-sans text-xs font-bold uppercase tracking-widest text-primary">Admin</span>
          </Link>
          <AdminNav role={staff.role} />
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/admin/account" className="text-muted underline">
              {staff.name} · {ROLES[staff.role].label}
            </Link>
            <form action="/admin/signout" method="post">
              <button type="submit" className="font-bold text-primary underline">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
