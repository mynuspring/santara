"use client";

import { useActionState } from "react";
import { signIn } from "@/app/admin/login/actions";
import { btn, cx, input } from "@/components/ui/styles";

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState(signIn, { email: "", message: notice });
  if (state.linkSent) {
    return (
      <p role="status" className="mt-3">
        If that email belongs to a Santara staff account, a sign-in link is on its way. Open it on this device.
      </p>
    );
  }
  return (
    <form action={action} className="mt-4 space-y-4">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-bold">
          Work email
        </label>
        <input id="email" name="email" type="email" required autoComplete="username" defaultValue={state.email} className={input} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-bold">
          Password
        </label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={input} />
      </div>
      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={cx(btn.base, btn.primary, "w-full")}>
        {pending ? "One moment…" : "Sign in"}
      </button>
      <div className="border-t border-line pt-4 text-sm">
        <p className="text-muted">Forgot your password? Ask the owner for a new one, or get a one-time link by email.</p>
        <button
          type="submit"
          name="method"
          value="link"
          formNoValidate
          disabled={pending}
          className="mt-2 min-h-11 font-bold text-primary underline"
        >
          Email me a sign-in link
        </button>
      </div>
    </form>
  );
}
