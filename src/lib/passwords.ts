export const MIN_PASSWORD = 10;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything longer

/** What is wrong with a new password, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for the password.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return "That password is too long.";
  if (password !== password.trim()) return "The password can't start or end with a space.";
  if (new Set(password).size < 4) return "That password is too easy to guess.";
  return null;
}

// No 0/O, 1/l/I: these get read out and typed by hand.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random password such as "kT7m-Xq4b-9RwZ". */
export function generatePassword(): string {
  const limit = 256 - (256 % ALPHABET.length); // skip bytes that would favour some letters
  let chars = "";
  while (chars.length < 12) {
    for (const b of crypto.getRandomValues(new Uint8Array(24))) {
      if (b < limit && chars.length < 12) chars += ALPHABET[b % ALPHABET.length];
    }
  }
  return chars.match(/.{4}/g)!.join("-");
}
