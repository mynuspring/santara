import "server-only";
import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/auth";
import { db } from "@/lib/supabase/server";

export type StaffRole = "owner" | "staff";

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
}

/**
 * The signed-in staff member, or null. A Supabase Auth user only counts as staff
 * when their email is in staff_user and active. The first sign-in links the two.
 */
export async function getStaff(): Promise<Staff | null> {
  let email: string | undefined;
  let authId: string | undefined;
  try {
    const { data } = await (await authClient()).auth.getUser();
    email = data.user?.email?.toLowerCase();
    authId = data.user?.id;
  } catch {
    return null;
  }
  if (!email || !authId) return null;

  const { data: row } = await db()
    .from("staff_user")
    .select("id, name, email, role, is_active, auth_user_id")
    .eq("email", email)
    .maybeSingle();
  if (!row || !row.is_active) return null;
  if (row.auth_user_id && row.auth_user_id !== authId) return null;
  if (!row.auth_user_id) {
    await db().from("staff_user").update({ auth_user_id: authId }).eq("id", row.id);
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

/** Use at the top of every admin page and action. Redirects to sign-in when not allowed. */
export async function requireStaff(roles: StaffRole[] = ["owner", "staff"]): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
  if (!roles.includes(staff.role)) redirect("/admin?denied=1");
  return staff;
}

export async function audit(
  staff: Staff,
  action: string,
  entity: string,
  entityId: string | null,
  before: unknown,
  after: unknown,
): Promise<void> {
  const { error } = await db()
    .from("audit_log")
    .insert({ staff_user_id: staff.id, action, entity, entity_id: entityId, before, after });
  if (error) console.error("[audit]", error);
}
