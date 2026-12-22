import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { phoneSchema } from "@/lib/order-input";
import { phoneVerificationOn, sendPhoneCode } from "@/lib/phone-verification";

export const dynamic = "force-dynamic";

const schema = z.object({ phone: phoneSchema });

/** Texts a code to the customer's phone. */
export async function POST(req: Request) {
  if (!phoneVerificationOn()) return apiError(404, "NOT_FOUND", "Phone confirmation is not in use.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "VALIDATION", parsed.error.issues[0]?.message ?? "Invalid request");
  // Vercel sets this header itself, so visitors cannot fake it.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  try {
    const res = await sendPhoneCode(parsed.data.phone, ip);
    if (res.ok) return NextResponse.json({ id: res.id, resendSeconds: res.resendSeconds });
    if (res.reason === "limited") {
      const wait = res.retrySeconds <= 60 ? `${res.retrySeconds} seconds` : "an hour";
      return apiError(429, "RATE_LIMITED", `Too many codes were requested. Please try again in ${wait}.`, {
        retrySeconds: res.retrySeconds,
      });
    }
    return apiError(502, "SMS_FAILED", "We couldn't text that number. Check it is a working mobile number, then try again.");
  } catch (err) {
    console.error("[api/phone/code]", err);
    return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
  }
}
