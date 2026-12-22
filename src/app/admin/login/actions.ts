"use server";

import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/auth";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { isSignInLocked, LOCK_MINUTES, recordFailedSignIn } from "@/lib/staff-accounts";

export interface SignInState {
  message?: string;
  email: string;
  linkSent?: boolean;
}

function readEmail(form: FormData): string | null {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

async function activeStaff(email: string) {
  const { data } = await db().from("staff_user").select("id, auth_user_id").eq("email", email).eq("is_active", true).maybeSingle();
  return data;
}

/** Password sign-in, or an email link when that button was pressed. */
export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = readEmail(form);
  if (!email) return { email: String(form.get("email") ?? ""), message: "Enter your work email." };
  if (form.get("method") === "link") return sendSignInLink(email);

  const password = String(form.get("password") ?? "");
  if (!password) return { email, message: "Enter your password." };

  // One answer for every failure, so this page never reveals which emails are staff.
  const refused: SignInState = {
    email,
    message: `That email and password don't match an active account. After 10 wrong tries, wait ${LOCK_MINUTES} minutes.`,
  };
  const staff = await activeStaff(email);
  if (!staff || (await isSignInLocked(staff.id))) return refused;

  const auth = (await authClient()).auth;
  const { data, error } = await auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "invalid_credentials") {
      await recordFailedSignIn(staff.id);
      return refused;
    }
    console.error("[admin/login]", error.message);
    return { email, message: "Sign-in isn't working right now. Please try again in a few minutes." };
  }
  if (staff.auth_user_id && staff.auth_user_id !== data.user.id) {
    await auth.signOut();
    return refused;
  }
  redirect("/admin");
}

/** Sends a magic link only to active staff emails, but answers the same either way. */
async function sendSignInLink(email: string): Promise<SignInState> {
  if (await activeStaff(email)) {
    const { error } = await (await authClient()).auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${env.siteUrl()}/admin/auth/callback`, shouldCreateUser: true },
    });
    if (error) console.error("[admin/login]", error.message);
  }
  return { email, linkSent: true };
}
