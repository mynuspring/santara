"use client";

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { resetBakeDay, saveBakeDefaults, setSpecialDays, updateBakeDay, type ActionResult } from "@/app/admin/(panel)/bake-days/actions";
import { pickupSlots } from "@/lib/pickup";
import { SLOT_CHOICES, WEEKDAYS, WEEK_CHOICES, type BakeDefaults } from "@/lib/schedule";
import { formatHours } from "@/lib/time";
import { btn, cx, input } from "@/components/ui/styles";

interface Hours {
  pickupStart: string;
  pickupEnd: string;
  slot: string;
  capacity: string;
  cutoffDays: string;
  cutoffTime: string;
}

function hoursOf(d: BakeDefaults): Hours {
  return {
    pickupStart: d.pickupStart,
    pickupEnd: d.pickupEnd,
    slot: String(d.slotMinutes),
    capacity: String(d.capacityUnits / 2),
    cutoffDays: String(d.cutoffDaysBefore),
    cutoffTime: d.cutoffTime,
  };
}

function slotLabel(m: number): string {
  if (m < 60) return `${m} minutes`;
  return m === 60 ? "1 hour" : `${m / 60} hours`;
}

/** Submit without `<form action>`, which would put every drop-down back to its first value afterwards. */
const submitTo = (action: (form: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  startTransition(() => action(form));
};

const chip = (on: boolean) =>
  cx(
    "cursor-pointer rounded-full border px-4 py-2 text-sm has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
    on ? "border-primary bg-primary text-white" : "border-line hover:border-primary/50",
  );

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-bold">{label}</span>
      {children}
    </label>
  );
}

function Message({ state }: { state: ActionResult | null }) {
  return state && (
    <p role="status" className={cx("w-full text-sm", state.ok ? "text-leaf" : "text-danger")}>
      {state.message}
    </p>
  );
}

/** Pick-up times, capacity and cut-off: the same fields for the default and for a special opening. */
function HoursFields({ value, onChange }: { value: Hours; onChange: (patch: Partial<Hours>) => void }) {
  const set = (key: keyof Hours) => (e: { target: { value: string } }) => onChange({ [key]: e.target.value });
  const slots = value.pickupStart && value.pickupEnd ? pickupSlots(value.pickupStart, value.pickupEnd, Number(value.slot)) : [];
  return (
    <div>
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Pick-up from">
          <input name="pickupStart" type="time" required value={value.pickupStart} onChange={set("pickupStart")} className={cx(input, "w-36")} />
        </Field>
        <Field label="Pick-up until">
          <input name="pickupEnd" type="time" required value={value.pickupEnd} onChange={set("pickupEnd")} className={cx(input, "w-36")} />
        </Field>
        <Field label="A time slot every">
          <select name="slot" value={value.slot} onChange={set("slot")} className={cx(input, "w-36")}>
            {SLOT_CHOICES.map((m) => (
              <option key={m} value={m}>
                {slotLabel(m)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Capacity (cakes)">
          <input name="capacity" type="number" required min={1} max={5000} value={value.capacity} onChange={set("capacity")} className={cx(input, "w-28")} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-xs font-bold">Orders close</legend>
          <div className="flex items-center gap-2 text-sm">
            <select name="cutoffDays" aria-label="Days before" value={value.cutoffDays} onChange={set("cutoffDays")} className={cx(input, "w-40")}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "day" : "days"} before
                </option>
              ))}
            </select>
            at
            <input name="cutoffTime" type="time" required aria-label="Cut-off time" value={value.cutoffTime} onChange={set("cutoffTime")} className={cx(input, "w-36")} />
          </div>
        </fieldset>
      </div>
      <p className="mt-3 text-sm text-muted">
        {slots.length > 0
          ? `Customers choose from ${slots.length} pick-up ${slots.length === 1 ? "time" : "times"}: ${formatHours(slots[0].from, slots[0].to)}${
              slots.length > 1 ? `, up to ${formatHours(slots[slots.length - 1].from, slots[slots.length - 1].to)}` : ""
            }.`
          : "Pick-up must end after it starts."}
      </p>
    </div>
  );
}

export function WeeklyDefaultForm({ defaults }: { defaults: BakeDefaults }) {
  const [state, action, pending] = useActionState(saveBakeDefaults, null);
  const [weekdays, setWeekdays] = useState(defaults.weekdays);
  const [hours, setHours] = useState(() => hoursOf(defaults));
  const [weeks, setWeeks] = useState(String(defaults.bookingWeeks));
  return (
    <form onSubmit={submitTo(action)} className="mt-4 space-y-5">
      <fieldset>
        <legend className="mb-2 text-xs font-bold">Open every</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((name, i) => {
            const on = weekdays.includes(i + 1);
            return (
              <label key={name} className={chip(on)}>
                <input
                  type="checkbox"
                  name="weekdays"
                  value={i + 1}
                  checked={on}
                  onChange={() => setWeekdays(on ? weekdays.filter((d) => d !== i + 1) : [...weekdays, i + 1])}
                  className="sr-only"
                />
                {name}
              </label>
            );
          })}
        </div>
      </fieldset>
      <HoursFields value={hours} onChange={(patch) => setHours({ ...hours, ...patch })} />
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Customers can order up to">
          <select name="weeks" value={weeks} onChange={(e) => setWeeks(e.target.value)} className={cx(input, "w-44")}>
            {WEEK_CHOICES.map((w) => (
              <option key={w} value={w}>
                {w} {w === 1 ? "week" : "weeks"} ahead
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
          {pending ? "Saving…" : "Save default"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}

export function SpecialDaysForm({ defaults, today }: { defaults: BakeDefaults; today: string }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [hours, setHours] = useState(() => hoursOf(defaults));
  const [state, action, pending] = useActionState(async (prev: ActionResult | null, form: FormData) => {
    const result = await setSpecialDays(prev, form);
    if (result.ok) {
      setFrom("");
      setTo("");
      setNote("");
    }
    return result;
  }, null);
  return (
    <form onSubmit={submitTo(action)} className="mt-4 space-y-5">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Close or open</legend>
        {(
          [
            [false, "Close"],
            [true, "Open"],
          ] as const
        ).map(([v, label]) => (
          <label key={label} className={chip(open === v)}>
            <input type="radio" name="mode" value={v ? "open" : "closed"} checked={open === v} onChange={() => setOpen(v)} className="sr-only" />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Date">
          <input name="from" type="date" required min={today} value={from} onChange={(e) => setFrom(e.target.value)} className={cx(input, "w-44")} />
        </Field>
        <Field label="Until (optional)">
          <input name="to" type="date" min={from || today} value={to} onChange={(e) => setTo(e.target.value)} className={cx(input, "w-44")} />
        </Field>
        <Field label="Note for staff (optional)">
          <input name="note" maxLength={300} placeholder="Hari Raya" value={note} onChange={(e) => setNote(e.target.value)} className={cx(input, "w-64 max-w-full")} />
        </Field>
      </div>
      {open && <HoursFields value={hours} onChange={(patch) => setHours({ ...hours, ...patch })} />}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={cx(btn.base, btn.primary)}>
          {pending ? "Saving…" : open ? "Open these dates" : "Close these dates"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}

export function ResetBakeDay({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState(resetBakeDay, null);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="font-bold text-primary underline">
        {pending ? "Changing…" : "Use default"}
        <span className="sr-only"> for {label}</span>
      </button>
      {state && !state.ok && <Message state={state} />}
    </form>
  );
}

export interface EditableDay {
  id: string;
  label: string;
  capacityCakes: number;
  pickupStart: string;
  pickupEnd: string;
  slotMinutes: number;
  cutoffLocal: string;
  status: string;
  note: string;
}

/** Give it a key made from the day's values, so it closes and starts afresh once a change is saved. */
export function EditBakeDay({ day }: { day: EditableDay }) {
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
    <form onSubmit={submitTo(action)} className="grid gap-2 text-left sm:min-w-[280px]">
      <input type="hidden" name="id" value={day.id} />
      <Field label="Status">
        <select name="status" defaultValue={["open", "closed", "cancelled"].includes(day.status) ? day.status : "closed"} className={input}>
          <option value="open">Open for orders</option>
          <option value="closed">Closed to new orders</option>
          <option value="cancelled">Cancelled (hidden from customers)</option>
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Pick-up from">
          <input name="pickupStart" type="time" required defaultValue={day.pickupStart} className={input} />
        </Field>
        <Field label="Pick-up until">
          <input name="pickupEnd" type="time" required defaultValue={day.pickupEnd} className={input} />
        </Field>
        <Field label="A time slot every">
          <select name="slot" defaultValue={day.slotMinutes} className={input}>
            {SLOT_CHOICES.map((m) => (
              <option key={m} value={m}>
                {slotLabel(m)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Capacity (cakes)">
          <input name="capacity" type="number" required min={0} max={5000} defaultValue={day.capacityCakes} className={input} />
        </Field>
      </div>
      <Field label="Orders close (Malaysia time)">
        <input name="cutoff" type="datetime-local" required defaultValue={day.cutoffLocal} className={input} />
      </Field>
      <Field label="Note for staff">
        <input name="note" defaultValue={day.note} maxLength={300} className={input} />
      </Field>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={cx(btn.base, btn.primary, "min-h-9 px-4")}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={cx(btn.base, btn.ghost, "min-h-9 px-4")}>
          Cancel
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}
