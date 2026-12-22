import "server-only";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { customerChannel, getSender, type Channel } from "@/lib/messaging";
import { phoneCode } from "@/lib/messaging/templates";
import { CODE_LENGTH, phoneCheckRequired } from "@/lib/phone-code";
import { hashToken, newViewToken, tokenMatches } from "@/lib/tokens";

/** Cookie that remembers a confirmed number in this browser: "<verification id>.<token>". */
export const PHONE_COOKIE = "santara_phone";
export const PHONE_COOKIE_DAYS = 30;

/** How codes are sent when customers must confirm their number, or null when they need not. */
export function phoneCheckChannel(): Channel | null {
  if (env.phoneVerification() !== "on") return null;
  const channel = customerChannel("phone_code");
  const on = phoneCheckRequired({
    flag: env.phoneVerification(),
    sender: (channel && getSender(channel, "phone_code")?.name) ?? null,
    live: env.isLiveSite(),
  });
  if (!on) console.error("[phone-verification] switched on, but neither WhatsApp nor SMS is set up, so orders are accepted without it");
  return on ? channel : null;
}

const hashCode = (id: string, code: string) => createHash("sha256").update(`${id}:${code}`).digest("hex");

export type SendCodeResult =
  | { ok: true; id: string; resendSeconds: number }
  | { ok: false; reason: "limited"; retrySeconds: number }
  | { ok: false; reason: "send_failed" };

export async function sendPhoneCode(phone: string, ip: string): Promise<SendCodeResult> {
  const channel = phoneCheckChannel();
  const sender = channel && getSender(channel, "phone_code");
  if (!sender) return { ok: false, reason: "send_failed" };

  const id = randomUUID();
  const code = String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
  const { data, error } = await db().rpc("start_phone_verification", {
    p_id: id,
    p_phone: phone,
    p_code_hash: hashCode(id, code),
    p_ip_hash: createHash("sha256").update(ip).digest("hex"),
  });
  if (error) throw new Error(`start_phone_verification: ${error.message}`);
  const res = data as
    | { ok: true; id: string; reused: boolean; resend_seconds: number }
    | { ok: false; retry_seconds: number };
  if (!res.ok) return { ok: false, reason: "limited", retrySeconds: res.retry_seconds };

  if (!res.reused) {
    try {
      // Sent directly rather than through the notification table, which would keep the code readable.
      await sender.send(phoneCode(channel, phone, code));
    } catch (err) {
      console.error("[phone-verification] code not sent", err);
      // Nothing arrived, so let the customer try again without waiting.
      await db().from("phone_verification").delete().eq("id", id);
      return { ok: false, reason: "send_failed" };
    }
  }
  return { ok: true, id: res.id, resendSeconds: res.resend_seconds };
}

/** Checks a code. When right, returns the cookie value that proves it. */
export async function checkPhoneCode(
  id: string,
  phone: string,
  code: string,
): Promise<{ result: "ok"; cookie: string } | { result: "wrong" } | { result: "expired" }> {
  const token = newViewToken();
  const { data, error } = await db().rpc("check_phone_verification", {
    p_id: id,
    p_phone: phone,
    p_code_hash: hashCode(id, code),
    p_token_hash: hashToken(token),
  });
  if (error) throw new Error(`check_phone_verification: ${error.message}`);
  return data === "ok" ? { result: "ok", cookie: `${id}.${token}` } : { result: data === "wrong" ? "wrong" : "expired" };
}

/** Whether the cookie proves that this browser confirmed this phone number. */
export async function phoneIsVerified(phone: string, cookie: string | undefined): Promise<boolean> {
  const [id, token] = (cookie ?? "").split(".");
  if (!token || !/^[0-9a-f-]{36}$/.test(id)) return false;
  const { data, error } = await db()
    .from("phone_verification")
    .select("token_hash")
    .eq("id", id)
    .eq("phone_e164", phone)
    .gt("verified_at", new Date(Date.now() - PHONE_COOKIE_DAYS * 86_400_000).toISOString())
    .maybeSingle();
  if (error) throw new Error(`phone_verification: ${error.message}`);
  return !!data?.token_hash && tokenMatches(token, data.token_hash);
}
