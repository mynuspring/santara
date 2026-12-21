/** Shared class strings so buttons and cards look the same everywhere. */
export const btn = {
  base:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50",
  primary: "bg-primary text-white hover:bg-primary-dark active:scale-[0.98]",
  secondary: "border border-ink/15 bg-surface text-ink hover:border-ink/40",
  ghost: "text-primary hover:bg-primary/5",
};

export const card = "rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]";

export const input =
  "block w-full min-h-11 rounded-[var(--radius-input)] border border-line bg-surface px-3 text-base text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-accent aria-[invalid=true]:border-danger";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
