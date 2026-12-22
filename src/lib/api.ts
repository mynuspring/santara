import { NextResponse } from "next/server";

export type ErrorCode =
  | "VALIDATION"
  | "DAY_NOT_FOUND"
  | "DAY_CLOSED"
  | "DAY_FULL"
  | "SLOT_UNAVAILABLE"
  | "PRICE_CHANGED"
  | "EMPTY_BAG"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "PAYMENT_FAILED"
  | "PHONE_UNVERIFIED"
  | "CODE_WRONG"
  | "CODE_EXPIRED"
  | "RATE_LIMITED"
  | "SEND_FAILED"
  | "INTERNAL";

/** One error shape for every endpoint: { error: { code, message, ...extra } } */
export function apiError(status: number, code: ErrorCode, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status });
}
