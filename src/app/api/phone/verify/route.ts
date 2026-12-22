import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { phoneSchema } from "@/lib/order-input";
import { CODE_LENGTH, cleanCode } from "@/lib/phone-code";
import { PHONE_COOKIE, PHONE_COOKIE_DAYS, checkPhoneCode, phoneVerificationOn } from "@/lib/phone-verification";

export const dynamic = "force-dynamic";

const schema = z.object({
  id: z.string().uuid(),
  phone: phoneSchema,
  code: z
    .string()
    .max(40)
    .transform(cleanCode)
    .refine((c) => c.length === CODE_LENGTH, `Enter the ${CODE_LENGTH}-digit code.`),
});

/** Checks the code and remembers the confirmed number in this browser. */
export async function POST(req: Request) {
  if (!phoneVerificationOn()) return apiError(404, "NOT_FOUND", "Phone confirmation is not in use.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "VALIDATION", parsed.error.issues[0]?.message ?? "Invalid request");
  try {
    const res = await checkPhoneCode(parsed.data.id, parsed.data.phone, parsed.data.code);
    if (res.result === "wrong") return apiError(400, "CODE_WRONG", "That code isn't right. Check the text and try again.");
    if (res.result === "expired") return apiError(400, "CODE_EXPIRED", "That code no longer works. Please send a new one.");
    const out = NextResponse.json({ ok: true });
    out.cookies.set(PHONE_COOKIE, res.cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/orders",
      maxAge: PHONE_COOKIE_DAYS * 86_400,
    });
    return out;
  } catch (err) {
    console.error("[api/phone/verify]", err);
    return apiError(500, "INTERNAL", "Something went wrong. Please try again.");
  }
}
