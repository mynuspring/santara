import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { processQueue } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * Housekeeping, run by Vercel Cron (see vercel.json):
 * adds bake days from the weekly default as time moves on, marks unpaid orders past their hold as expired, and retries queued messages.
 * Capacity never depends on this job: expired holds stop counting on their own.
 */
export async function GET(req: Request) {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data: expired, error } = await db().rpc("expire_holds");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { data: bakeDays, error: syncError } = await db().rpc("sync_bake_days");
  if (syncError) console.error("[cron] sync_bake_days", syncError);
  const messages = await processQueue();
  return NextResponse.json({ expired, bakeDays, messages });
}
