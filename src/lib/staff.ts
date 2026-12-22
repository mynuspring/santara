import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { authClient } from "@/lib/supabase/auth";
import { db } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/roles";

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
}

/**
 * The signed-in staff member, or null. A Supabase Auth user only counts as staff
 * when their email is in staff_user and active. The first sign-in links the two.
 * Looked up once per request, however many times it is called.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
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
});

/**
 * Use at the top of every admin page and action, not only the layout: a browser can ask for
 * a page without its layout. Redirects to sign-in when not allowed.
 */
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
