"use client";

import { btn, cx } from "@/components/ui/styles";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={cx(btn.base, btn.secondary, "min-h-9 px-4 text-sm")}>
      Print
    </button>
  );
}
