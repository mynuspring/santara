import { NextResponse } from "next/server";
import { listBakeDays } from "@/lib/bake-days";

export const dynamic = "force-dynamic";

export async function GET() {
  const days = await listBakeDays();
  return NextResponse.json({ days }, { headers: { "Cache-Control": "no-store" } });
}
