import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/staff";
import { sendSignInLink } from "./actions";
import { Logo } from "@/components/logo";
import { btn, card, cx, input } from "@/components/ui/styles";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  if (await getStaff()) redirect("/admin");
  const { sent, error } = await searchParams;

  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16">
      <Logo className="h-20 self-start" />
      <div className={cx(card, "mt-6 p-6")}>
        <h1 className="text-2xl">Staff sign in</h1>
        {sent ? (
          <p role="status" className="mt-3">
            If that email belongs to a Santara staff account, a sign-in link is on its way. Open it on this device.
          </p>
        ) : (
          <form action={sendSignInLink} className="mt-4 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-bold">
                Work email
              </label>
              <input id="email" name="email" type="email" required autoComplete="email" className={input} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error === "link" ? "That sign-in link has expired or was already used. Request a new one." : "Something went wrong. Please try again."}
              </p>
            )}
            <button type="submit" className={cx(btn.base, btn.primary, "w-full")}>
              Email me a sign-in link
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
