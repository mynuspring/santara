import { requireStaff } from "@/lib/staff";
import { ROLES } from "@/lib/roles";
import { OwnPasswordForm } from "@/components/admin/user-forms";
import { card, cx } from "@/components/ui/styles";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const staff = await requireStaff();
  return (
    <div className="max-w-lg">
      <h1 className="text-3xl">My account</h1>
      <p className="mt-1 text-muted">
        {staff.name} · {staff.email} · {ROLES[staff.role].label}
      </p>
      <section className={cx(card, "mt-6 p-5")}>
        <h2 className="text-lg">Set a new password</h2>
        <OwnPasswordForm email={staff.email} />
      </section>
    </div>
  );
}
