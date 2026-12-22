import { requireStaff } from "@/lib/staff";
import { listStaffAccounts } from "@/lib/staff-accounts";
import { ROLES } from "@/lib/roles";
import { formatDateTime } from "@/lib/time";
import { CreateUserForm, EditUser } from "@/components/admin/user-forms";
import { card, cx } from "@/components/ui/styles";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await requireStaff(["owner"]);
  const users = await listStaffAccounts();
  return (
    <div>
      <h1 className="text-3xl">Users</h1>
      <p className="mt-1 text-sm text-muted">People who can sign in to this admin panel, and what each can do.</p>

      <section className={cx(card, "mt-6 p-5")}>
        <h2 className="text-lg">Add a user</h2>
        <CreateUserForm />
      </section>

      <ul className="mt-6 space-y-3">
        {users.map((u) => (
          <li key={u.id} className={cx(card, "p-5")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold">
                  {u.name}
                  {u.id === me.id && <span className="font-normal text-muted"> (you)</span>}
                </p>
                <p className="break-all text-sm text-muted">{u.email}</p>
                <p className="mt-1 text-xs text-muted">
                  {u.lastSignInAt ? `Last signed in ${formatDateTime(u.lastSignInAt)}` : "Has not signed in yet"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-full bg-accent-soft px-2 py-0.5">{ROLES[u.role].label}</span>
                {!u.isActive && <span className="rounded-full bg-danger-soft px-2 py-0.5 text-danger">Access off</span>}
              </div>
            </div>
            <EditUser user={{ id: u.id, name: u.name, role: u.role, isActive: u.isActive }} isSelf={u.id === me.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}
