import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/staff";
import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/logo";
import { card, cx } from "@/components/ui/styles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getStaff()) redirect("/admin");
  const { error } = await searchParams;

  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16">
      <Logo className="h-20 self-start" />
      <div className={cx(card, "mt-6 p-6")}>
        <h1 className="text-2xl">Staff sign in</h1>
        <LoginForm
          notice={error === "link" ? "That sign-in link has expired or was already used. Sign in with your password or request a new link." : undefined}
        />
      </div>
    </main>
  );
}
