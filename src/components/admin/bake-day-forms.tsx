"use client";

import { useActionState, useState } from "react";
import { addBakeDays, updateBakeDay } from "@/app/admin/(panel)/bake-days/actions";
import { btn, cx, input } from "@/components/ui/styles";

export function AddBakeDaysForm() {
  const [state, action, pending] = useActionState(addBakeDays, null);
  const [mode, setMode] = useState<"weekends" | "single">("weekends");
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-4">
      <fieldset className="flex gap-2">
        <legend className="sr-only">What to add</legend>
        {(
          [
            ["weekends", "Every Fri–Sun"],
            ["single", "One date"],
          ] as const
        ).map(([v, label]) => (
          <label
            key={v}
            className={cx(
              "cursor-pointer rounded-full border px-3 py-1.5 text-sm",
              mode === v ? "border-primary bg-primary text-white" : "border-line",
            )}
          >
            <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} className="sr-only" />
            {label}
          </label>
        ))}
      </fieldset>
      {mode === "weekends" ? (
        <div>
          <label htmlFor="weeks" className="mb-1 block text-xs font-bold">
            For the next
          </label>
          <select id="weeks" name="weeks" defaultValue="4" className={cx(input, "w-32")}>
            {[1, 2, 3, 4, 6, 8, 12].map((w) => (
              <option key={w} value={w}>
                {w} {w === 1 ? "week" : "weeks"}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div>
          <label htmlFor="date" className="mb-1 block text-xs font-bold">
            Date
          </label>
          <input id="date" name="date" type="date" required className={cx(input, "w-44")} />
        </div>
      )}
      <div>
        <label htmlFor="capacity" className="mb-1 block text-xs font-bold">
          Capacity (cakes)
        </label>
        <input id="capacity" name="capacity" type="number" min={1} max={5000} defaultValue={500} className={cx(input, "w-28")} />
      </div>
      <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
        {pending ? "Adding…" : "Add"}
      </button>
      {state && (
        <p role="status" className={cx("w-full text-sm", state.ok ? "text-leaf" : "text-danger")}>
          {state.message}
        </p>
      )}
    </form>
  );
}

export function EditBakeDay({
  day,
}: {
  day: { id: string; label: string; capacityCakes: number; cutoffLocal: string; status: string; note: string };
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateBakeDay, null);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="font-bold text-primary underline">
        Edit<span className="sr-only"> {day.label}</span>
      </button>
    );
  }
  return (
    <form action={action} className="grid gap-2 text-left sm:min-w-[280px]">
      <input type="hidden" name="id" value={day.id} />
      <label className="text-xs font-bold">
        Capacity (cakes)
        <input name="capacity" type="number" min={0} max={5000} defaultValue={day.capacityCakes} className={cx(input, "mt-1")} />
      </label>
      <label className="text-xs font-bold">
        Orders close (MYT)
        <input name="cutoff" type="datetime-local" defaultValue={day.cutoffLocal} className={cx(input, "mt-1")} />
      </label>
      <label className="text-xs font-bold">
        Status
        <select name="status" defaultValue={["open", "closed", "cancelled"].includes(day.status) ? day.status : "closed"} className={cx(input, "mt-1")}>
          <option value="open">Open for orders</option>
          <option value="closed">Closed to new orders</option>
          <option value="cancelled">Cancelled (hidden from customers)</option>
        </select>
      </label>
      <label className="text-xs font-bold">
        Note
        <input name="note" defaultValue={day.note} maxLength={300} className={cx(input, "mt-1")} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={cx(btn.base, btn.primary, "min-h-9 px-4")}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={cx(btn.base, btn.ghost, "min-h-9 px-4")}>
          Close
        </button>
      </div>
      {state && <p role="status" className={cx("text-sm", state.ok ? "text-leaf" : "text-danger")}>{state.message}</p>}
    </form>
  );
}
