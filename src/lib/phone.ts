/**
 * Normalise a phone number to E.164. Malaysian local numbers ("012-345 6789")
 * become +60. Numbers typed with a country code ("+65 ...", "60...") are kept.
 * Returns null when the result is not a plausible mobile number.
 */
export function toE164(input: string, defaultCountry = "60"): string | null {
  const trimmed = input.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = defaultCountry + digits.slice(1);
  } else if (!digits.startsWith(defaultCountry)) {
    digits = defaultCountry + digits;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  // Malaysian mobiles: +60 1x, 9-10 digits after the 60
  if (digits.startsWith("60")) {
    const rest = digits.slice(2);
    if (!/^1\d{8,9}$/.test(rest)) return null;
  }
  return `+${digits}`;
}

/** wa.me link for a number in E.164, with optional prefilled text. */
export function waLink(e164: string, text?: string): string {
  const n = e164.replace(/\D/g, "");
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
