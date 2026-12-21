"use server";

import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/auth";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";

/** Sends a magic link only to active staff emails, but answers the same either way. */
export async function sendSignInLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/admin/login?error=1");

  const { data: staff } = await db().from("staff_user").select("id").eq("email", email).eq("is_active", true).maybeSingle();
  if (staff) {
    const { error } = await (await authClient()).auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${env.siteUrl()}/admin/auth/callback`, shouldCreateUser: true },
    });
    if (error) console.error("[admin/login]", error.message);
  }
  redirect("/admin/login?sent=1");
}
