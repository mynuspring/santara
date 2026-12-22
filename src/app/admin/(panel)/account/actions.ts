"use server";

import { authClient } from "@/lib/supabase/auth";
import { audit, requireStaff } from "@/lib/staff";
import { passwordProblem } from "@/lib/passwords";

/** Set or change the signed-in user's own password. */
export async function changeOwnPassword(
  _prev: { ok: boolean; message: string } | null,
  form: FormData,
): Promise<{ ok: boolean; message: string }> {
  const staff = await requireStaff();
  const password = String(form.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { ok: false, message: problem };
  if (password !== form.get("confirm")) return { ok: false, message: "The two passwords don't match." };

  const { error } = await (await authClient()).auth.updateUser({ password });
  if (error?.code === "reauthentication_needed") {
    return { ok: false, message: "Sign out, sign in again, then change your password." };
  }
  if (error) return { ok: false, message: error.message };
  await audit(staff, "staff.password_change", "staff_user", staff.id, null, null);
  return { ok: true, message: "Password saved. Use it next time you sign in." };
}
