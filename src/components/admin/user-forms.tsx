"use client";

import Link from "next/link";
import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { createUser, resetPassword, updateUser } from "@/app/admin/(panel)/users/actions";
import { changeOwnPassword } from "@/app/admin/(panel)/account/actions";
import { generatePassword, MIN_PASSWORD } from "@/lib/passwords";
import { ROLES, type StaffRole } from "@/lib/roles";
import { btn, cx, input } from "@/components/ui/styles";

const ROLE_KEYS = Object.keys(ROLES) as StaffRole[];

function Result({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null;
  return (
    <p role={state.ok ? "status" : "alert"} className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>
      {state.message}
    </p>
  );
}

/** Shown as plain text on purpose: the owner has to pass it on. */
function NewPassword({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-bold">
        Password (at least {MIN_PASSWORD} characters)
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          name="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={MIN_PASSWORD}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={cx(input, "font-mono")}
        />
        <button type="button" onClick={() => onChange(generatePassword())} className={cx(btn.base, btn.secondary, "shrink-0 px-4")}>
          Generate
        </button>
      </div>
    </div>
  );
}

export function CreateUserForm() {
  const [fields, setFields] = useState({ name: "", email: "", password: "" });
  const [role, setRole] = useState<StaffRole>("staff");
  const [added, setAdded] = useState<{ email: string; password: string } | null>(null);
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof createUser>> | null, form: FormData) => {
    const result = await createUser(prev, form);
    if (result.ok) {
      setAdded({ email: String(form.get("email")).trim().toLowerCase(), password: String(form.get("password")) });
      setFields({ name: "", email: "", password: "" });
      setRole("staff");
    } else {
      setAdded(null);
    }
    return result;
  }, null);
  const set = (key: keyof typeof fields) => (v: string) => setFields((f) => ({ ...f, [key]: v }));

  // Not <form action>: React resets the form afterwards, which would untick the chosen role.
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(() => action(form));
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-4 md:grid-cols-2">
      <label className="text-xs font-bold">
        Name
        <input
          name="name"
          value={fields.name}
          onChange={(e) => set("name")(e.target.value)}
          required
          maxLength={80}
          autoComplete="off"
          className={cx(input, "mt-1 font-normal")}
        />
      </label>
      <label className="text-xs font-bold">
        Email they sign in with
        <input
          name="email"
          type="email"
          value={fields.email}
          onChange={(e) => set("email")(e.target.value)}
          required
          autoComplete="off"
          className={cx(input, "mt-1 font-normal")}
        />
      </label>
      <fieldset className="md:col-span-2">
        <legend className="mb-1 text-xs font-bold">Role</legend>
        <div className="grid gap-2 md:grid-cols-2">
          {ROLE_KEYS.map((r) => (
            <label
              key={r}
              className={cx(
                "flex cursor-pointer gap-3 rounded-[var(--radius-input)] border p-3 text-sm",
                role === r ? "border-primary bg-primary/5" : "border-line",
              )}
            >
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="mt-1 accent-primary" />
              <span>
                <span className="block font-bold">{ROLES[r].label}</span>
                <span className="text-muted">{ROLES[r].summary}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <NewPassword value={fields.password} onChange={set("password")} />
      <div className="flex items-end">
        <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
          {pending ? "Adding…" : "Add user"}
        </button>
      </div>
      <div className="md:col-span-2">
        <Result state={state} />
        {added && (
          <dl className="mt-2 grid max-w-md grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-[var(--radius-input)] bg-leaf-soft p-3 text-sm">
            <dt className="font-bold">Email</dt>
            <dd className="break-all">{added.email}</dd>
            <dt className="font-bold">Password</dt>
            <dd className="break-all font-mono">{added.password}</dd>
            <dd className="col-span-2 text-xs text-muted">Copy the password now. It can&apos;t be shown again.</dd>
          </dl>
        )}
      </div>
    </form>
  );
}

export function EditUser({
  user,
  isSelf,
}: {
  user: { id: string; name: string; role: StaffRole; isActive: boolean };
  isSelf: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 text-sm font-bold text-primary underline">
        Edit<span className="sr-only"> {user.name}</span>
      </button>
    );
  }
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="grid gap-6 md:grid-cols-2">
        <DetailsForm key={`${user.name}|${user.role}|${user.isActive}`} user={user} isSelf={isSelf} />
        {isSelf ? (
          <p className="text-sm">
            Change your own password under{" "}
            <Link href="/admin/account" className="font-bold text-primary underline">
              My account
            </Link>
            .
          </p>
        ) : (
          <ResetPasswordForm id={user.id} />
        )}
      </div>
      <button type="button" onClick={() => setOpen(false)} className={cx(btn.base, btn.ghost, "mt-3 min-h-9 px-4")}>
        Close
      </button>
    </div>
  );
}

function DetailsForm({ user, isSelf }: { user: { id: string; name: string; role: StaffRole; isActive: boolean }; isSelf: boolean }) {
  const [state, action, pending] = useActionState(updateUser, null);
  return (
    <form action={action} className="grid content-start gap-3">
      <input type="hidden" name="id" value={user.id} />
      <label className="text-xs font-bold">
        Name
        <input name="name" defaultValue={user.name} required maxLength={80} className={cx(input, "mt-1 font-normal")} />
      </label>
      {isSelf ? (
        <>
          <input type="hidden" name="role" value={user.role} />
          <input type="hidden" name="access" value="on" />
        </>
      ) : (
        <>
          <label className="text-xs font-bold">
            Role
            <select name="role" defaultValue={user.role} className={cx(input, "mt-1 font-normal")}>
              {ROLE_KEYS.map((r) => (
                <option key={r} value={r}>
                  {ROLES[r].label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold">
            Access
            <select name="access" defaultValue={user.isActive ? "on" : "off"} className={cx(input, "mt-1 font-normal")}>
              <option value="on">Can sign in</option>
              <option value="off">Access off</option>
            </select>
          </label>
        </>
      )}
      <button type="submit" disabled={pending} className={cx(btn.base, btn.primary, "min-h-9 justify-self-start px-4")}>
        {pending ? "Saving…" : "Save"}
      </button>
      <Result state={state} />
    </form>
  );
}

function ResetPasswordForm({ id }: { id: string }) {
  const [password, setPassword] = useState("");
  const [state, action, pending] = useActionState(resetPassword, null);
  return (
    <form action={action} className="grid content-start gap-3">
      <input type="hidden" name="id" value={id} />
      <NewPassword value={password} onChange={setPassword} />
      <button type="submit" disabled={pending} className={cx(btn.base, btn.secondary, "min-h-9 justify-self-start px-4")}>
        {pending ? "Saving…" : "Set new password"}
      </button>
      <Result state={state} />
    </form>
  );
}

export function OwnPasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(changeOwnPassword, null);
  return (
    <form action={action} className="mt-3 grid gap-4">
      <input type="text" name="username" value={email} readOnly autoComplete="username" hidden />
      <label className="text-xs font-bold">
        New password (at least {MIN_PASSWORD} characters)
        <input
          name="password"
          type="password"
          required
          minLength={MIN_PASSWORD}
          autoComplete="new-password"
          className={cx(input, "mt-1 font-normal")}
        />
      </label>
      <label className="text-xs font-bold">
        Type it again
        <input name="confirm" type="password" required autoComplete="new-password" className={cx(input, "mt-1 font-normal")} />
      </label>
      <button type="submit" disabled={pending} className={cx(btn.base, btn.primary, "justify-self-start")}>
        {pending ? "Saving…" : "Save password"}
      </button>
      <Result state={state} />
    </form>
  );
}
