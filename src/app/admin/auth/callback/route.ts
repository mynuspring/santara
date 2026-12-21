import { NextResponse } from "next/server";
import { authClient } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

/** Magic-link landing: exchange the one-time code for a session cookie. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await (await authClient()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/admin", url.origin));
  }
  return NextResponse.redirect(new URL("/admin/login?error=link", url.origin));
}
