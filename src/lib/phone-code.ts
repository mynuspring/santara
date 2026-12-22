/** Pure helpers for the code sent to customers at checkout. */

export const CODE_LENGTH = 6;
export const CODE_MINUTES = 10;

/**
 * The code text. Malaysian networks want business texts to start with "RM0" and name the
 * brand, and block links and phone numbers. The code comes early so it shows in the phone's preview.
 */
export function codeSmsText(code: string): string {
  return `RM0 Santara Bakehouse: ${code} is your code to confirm your order. It works for ${CODE_MINUTES} minutes. Do not share it with anyone.`;
}

/** Just the digits, so "123 456" and pasted texts such as "123-456" work. */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export interface PhoneCheckSettings {
  /** PHONE_VERIFICATION */
  flag: string;
  /** Name of the WhatsApp or SMS sender, or null when none is set up */
  sender: string | null;
  /** The live website, as opposed to a preview or a developer's computer */
  live: boolean;
}

/**
 * Whether customers must confirm their number. It needs the switch on AND messages that
 * really go out: otherwise nobody could order.
 */
export function phoneCheckRequired(s: PhoneCheckSettings): boolean {
  if (s.flag !== "on" || !s.sender) return false;
  return !(s.live && s.sender === "console");
}
