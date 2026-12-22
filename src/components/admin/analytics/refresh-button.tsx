"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { btn, cx } from "@/components/ui/styles";

export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => router.refresh())}
      className={cx(btn.base, btn.secondary, "min-h-9 px-4 text-sm")}
    >
      {pending ? "Refreshing…" : "Refresh"}
    </button>
  );
}
