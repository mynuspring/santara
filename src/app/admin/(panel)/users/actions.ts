"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { audit, requireStaff } from "@/lib/staff";
import { setLoginPassword } from "@/lib/staff-accounts";
import { passwordProblem } from "@/lib/passwords";
import { ROLES } from "@/lib/roles";

export interface UserResult {
  ok: boolean;
  message: string;
}

const name = z.string().trim().min(1, "Enter a name.").max(80, "That name is too long.");
const role = z.enum(["owner", "staff"], "Choose a role.");

const createSchema = z.object({
  name,
  email: z.string().trim().toLowerCase().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email."),
  role,
  password: z.string(),
});

/** Create a staff user who can sign in straight away with this password. No email is sent. */
export async function createUser(_prev: UserResult | null, form: FormData): Promise<UserResult> {
  const owner = await requireStaff(["owner"]);
  const parsed = createSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;
  const problem = passwordProblem(v.password);
  if (problem) return { ok: false, message: problem };

  const taken = { ok: false, message: "There is already a user with that email." };
  const { data: existing } = await db().from("staff_user").select("id").eq("email", v.email).maybeSingle();
  if (existing) return taken;

  const login = await setLoginPassword(v.email, v.password);
  if ("error" in login) return { ok: false, message: login.error };

  const { data: row, error } = await db()
    .from("staff_user")
    .insert({ name: v.name, email: v.email, role: v.role, auth_user_id: login.authUserId })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return taken;
    if (login.created) await db().auth.admin.deleteUser(login.authUserId);
    return { ok: false, message: error.message };
  }

  await audit(owner, "staff.create", "staff_user", row.id, null, { name: v.name, email: v.email, role: v.role });
  revalidatePath("/admin/users");
  return { ok: true, message: `${v.name} can now sign in as ${ROLES[v.role].label}. Give them the email and password.` };
}

const updateSchema = z.object({ id: z.string().uuid(), name, role, access: z.enum(["on", "off"]) });

/** Change a user's name, role or access. Access off takes effect on their next click. */
export async function updateUser(_prev: UserResult | null, form: FormData): Promise<UserResult> {
  const owner = await requireStaff(["owner"]);
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const v = parsed.data;

  const { data: before } = await db().from("staff_user").select("name, role, is_active").eq("id", v.id).maybeSingle();
  if (!before) return { ok: false, message: "That user no longer exists." };
  const after = { name: v.name, role: v.role, is_active: v.access === "on" };
  // Owners can't demote or lock themselves out, so there is always at least one owner.
  if (v.id === owner.id && (after.role !== "owner" || !after.is_active)) {
    return { ok: false, message: "You can't remove your own owner access." };
  }

  const { error } = await db().from("staff_user").update(after).eq("id", v.id);
  if (error) return { ok: false, message: error.message };
  await audit(owner, "staff.update", "staff_user", v.id, before, after);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved." };
}

/** Give another user a new password. They are signed out everywhere. */
export async function resetPassword(_prev: UserResult | null, form: FormData): Promise<UserResult> {
  const owner = await requireStaff(["owner"]);
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return { ok: false, message: "Invalid request." };
  if (id.data === owner.id) return { ok: false, message: "Change your own password under My account." };
  const password = String(form.get("password") ?? "");
  const problem = passwordProblem(password);
  if (problem) return { ok: false, message: problem };

  const { data: user } = await db().from("staff_user").select("name, email, auth_user_id").eq("id", id.data).maybeSingle();
  if (!user) return { ok: false, message: "That user no longer exists." };
  const login = await setLoginPassword(user.email, password, user.auth_user_id);
  if ("error" in login) return { ok: false, message: login.error };
  if (!user.auth_user_id) {
    const { error } = await db().from("staff_user").update({ auth_user_id: login.authUserId }).eq("id", id.data);
    if (error) return { ok: false, message: error.message };
  }
  await audit(owner, "staff.password_reset", "staff_user", id.data, null, null);
  return { ok: true, message: `New password set. Give it to ${user.name}; the old one no longer works.` };
}
