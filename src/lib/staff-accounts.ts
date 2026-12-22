import "server-only";
import { db } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/roles";

export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  lastSignInAt: string | null;
}

export async function listStaffAccounts(): Promise<StaffAccount[]> {
  const [{ data, error }, signIns] = await Promise.all([
    db().from("staff_user").select("id, name, email, role, is_active, auth_user_id").order("created_at"),
    lastSignIns(),
  ]);
  if (error) throw new Error(error.message);
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    isActive: r.is_active,
    lastSignInAt: signIns.get(r.auth_user_id) ?? null,
  }));
}

/** Auth user id -> last sign-in. Only staff have Auth users, so one page is plenty. */
async function lastSignIns(): Promise<Map<string, string>> {
  const { data, error } = await db().auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) {
    console.error("[staff-accounts]", error.message);
    return new Map();
  }
  return new Map(data.users.flatMap((u) => (u.last_sign_in_at ? [[u.id, u.last_sign_in_at] as const] : [])));
}

/**
 * Give an email a password sign-in, creating the Supabase Auth user when there is none.
 * Setting a password this way signs that user out everywhere. `created` says whether the
 * Auth user is new, so a caller can undo it.
 */
export async function setLoginPassword(
  email: string,
  password: string,
  authUserId?: string | null,
): Promise<{ authUserId: string; created: boolean } | { error: string }> {
  const admin = db().auth.admin;
  let id = authUserId ?? null;
  if (!id) {
    const { data, error } = await admin.createUser({ email, password, email_confirm: true });
    if (data.user) return { authUserId: data.user.id, created: true };
    if (error?.code !== "email_exists") return { error: error?.message ?? "Couldn't create the sign-in." };
    // Already known to Auth, e.g. from an earlier email link. This looks it up; no email is sent.
    const found = await admin.generateLink({ type: "magiclink", email });
    if (!found.data.user) return { error: found.error?.message ?? "Couldn't find the sign-in." };
    id = found.data.user.id;
  }
  const { error } = await admin.updateUserById(id, { password, email_confirm: true });
  return error ? { error: error.message } : { authUserId: id, created: false };
}

const MAX_FAILURES = 10;
export const LOCK_MINUTES = 15;

/** True after too many wrong passwords for one account. The email link still works. */
export async function isSignInLocked(staffId: string): Promise<boolean> {
  const since = new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString();
  const { count, error } = await db()
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("action", "staff.sign_in_failed")
    .eq("entity_id", staffId)
    .gte("created_at", since);
  if (error) console.error("[staff-accounts]", error.message);
  return (count ?? 0) >= MAX_FAILURES;
}

export async function recordFailedSignIn(staffId: string): Promise<void> {
  const { error } = await db().from("audit_log").insert({ action: "staff.sign_in_failed", entity: "staff_user", entity_id: staffId });
  if (error) console.error("[staff-accounts]", error.message);
}
